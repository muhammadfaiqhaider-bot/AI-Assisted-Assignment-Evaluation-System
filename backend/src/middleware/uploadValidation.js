const multer = require('multer');
const { inflateRawSync } = require('node:zlib');
const HttpError = require('./httpError');

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const MAX_DOCX_ENTRY_COUNT = 500;
const MAX_DOCX_ENTRY_SIZE = 5 * 1024 * 1024;

function getExtension(filename) {
  if (typeof filename !== 'string') {
    return '';
  }
  const match = /\.([^.]+)$/.exec(filename);
  return match ? match[1].toLowerCase() : '';
}

function validatePdf(buffer) {
  return buffer.subarray(0, 1024).toString('latin1').startsWith('%PDF-');
}

function validateDoc(buffer) {
  return buffer.length >= 8
    && buffer.subarray(0, 8).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]));
}

function findZipEntries(buffer) {
  const entries = new Map();
  let offset = 0;

  while (offset + 30 <= buffer.length) {
    if (buffer.readUInt32LE(offset) !== 0x04034b50) {
      break;
    }
    const generalFlag = buffer.readUInt16LE(offset + 6);
    const compressionMethod = buffer.readUInt16LE(offset + 8);
    const compressedSize = buffer.readUInt32LE(offset + 18);
    const uncompressedSize = buffer.readUInt32LE(offset + 22);
    const nameLength = buffer.readUInt16LE(offset + 26);
    const extraLength = buffer.readUInt16LE(offset + 28);
    if (generalFlag & 0x1) {
      throw new HttpError(400, 'INVALID_FILE_SIGNATURE', 'Encrypted DOCX archives are not accepted.');
    }
    if (compressionMethod !== 0 && compressionMethod !== 8) {
      throw new HttpError(400, 'INVALID_FILE_SIGNATURE', 'Unsupported DOCX archive compression.');
    }
    if (entries.size >= MAX_DOCX_ENTRY_COUNT) {
      throw new HttpError(400, 'INVALID_FILE_SIGNATURE', 'DOCX archive contains too many entries.');
    }

    const nameStart = offset + 30;
    const dataStart = nameStart + nameLength + extraLength;
    const name = buffer.subarray(nameStart, nameStart + nameLength).toString('utf8');
    if (uncompressedSize > MAX_DOCX_ENTRY_SIZE || compressedSize > MAX_FILE_SIZE) {
      throw new HttpError(400, 'INVALID_FILE_SIGNATURE', 'DOCX archive entry is too large.');
    }
    if (dataStart + compressedSize > buffer.length) {
      throw new HttpError(400, 'INVALID_FILE_SIGNATURE', 'DOCX archive is truncated.');
    }

    let content = null;
    if (name === '[Content_Types].xml' || name === 'word/document.xml') {
      const compressed = buffer.subarray(dataStart, dataStart + compressedSize);
      content = compressionMethod === 8
        ? inflateRawSync(compressed, { maxOutputLength: MAX_DOCX_ENTRY_SIZE })
        : compressed;
    }
    entries.set(name, content);
    offset = dataStart + compressedSize;
  }

  return entries;
}

function validateDocx(buffer) {
  if (buffer.length < 4 || buffer.subarray(0, 4).toString('hex') !== '504b0304') {
    return false;
  }

  try {
    const entries = findZipEntries(buffer);
    if (!entries.has('[Content_Types].xml') || !entries.has('word/document.xml')) {
      return false;
    }

    const contentTypes = entries.get('[Content_Types].xml');
    const documentXml = entries.get('word/document.xml');
    return contentTypes
      && documentXml
      && contentTypes.toString('utf8').includes('wordprocessingml')
      && documentXml.toString('utf8').includes('<w:document');
  } catch (error) {
    if (error instanceof HttpError) {
      throw error;
    }
    return false;
  }
}

const multerUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE,
    files: 1,
  },
  fileFilter: (req, file, callback) => {
    const extension = getExtension(file.originalname);
    if (!['pdf', 'doc', 'docx'].includes(extension)) {
      callback(new HttpError(
        400,
        'UNSUPPORTED_FILE_TYPE',
        'Only PDF, DOC and DOCX files are accepted.',
      ));
      return;
    }
    callback(null, true);
  },
}).single('file');

function uploadSubmissionFile(req, res, next) {
  multerUpload(req, res, (error) => {
    if (!error) {
      next();
      return;
    }
    if (error.code === 'LIMIT_FILE_SIZE') {
      next(new HttpError(
        413,
        'FILE_TOO_LARGE',
        'The uploaded file exceeds the 10 MB limit.',
      ));
      return;
    }
    if (error.code === 'LIMIT_UNEXPECTED_FILE' || error.code === 'LIMIT_FILE_COUNT') {
      next(new HttpError(
        400,
        'INVALID_REQUEST',
        'Exactly one submission file is required.',
      ));
      return;
    }
    if (error instanceof HttpError) {
      next(error);
      return;
    }
    next(new HttpError(
      400,
      'INVALID_REQUEST',
      'The submission upload is invalid.',
    ));
  });
}

function validateUploadedFile(file) {
  if (!file || !file.buffer) {
    throw new HttpError(400, 'INVALID_REQUEST', 'Exactly one submission file is required.');
  }
  if (!file.buffer.length) {
    throw new HttpError(400, 'EMPTY_FILE', 'The uploaded file is empty.');
  }
  if (file.size > MAX_FILE_SIZE) {
    throw new HttpError(400, 'FILE_TOO_LARGE', 'The uploaded file exceeds the 10 MB limit.');
  }
  if (
    typeof file.originalname !== 'string'
    || !file.originalname.trim()
    || file.originalname.length > 255
    || /[\/\\\u0000-\u001f]/.test(file.originalname)
  ) {
    throw new HttpError(
      400,
      'INVALID_REQUEST',
      'The uploaded filename is invalid.',
    );
  }

  const extension = getExtension(file.originalname);
  const mimeTypes = {
    pdf: 'application/pdf',
    doc: 'application/msword',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  };

  if (!mimeTypes[extension]) {
    throw new HttpError(
      400,
      'UNSUPPORTED_FILE_TYPE',
      'Only PDF, DOC and DOCX files are accepted.',
    );
  }

  if (file.mimetype !== mimeTypes[extension]) {
    throw new HttpError(
      400,
      'MIME_TYPE_MISMATCH',
      'The uploaded MIME type does not match the file type.',
    );
  }

  let validSignature = false;
  if (extension === 'pdf') {
    validSignature = validatePdf(file.buffer);
  } else if (extension === 'doc') {
    validSignature = validateDoc(file.buffer);
  } else if (extension === 'docx') {
    validSignature = validateDocx(file.buffer);
  }

  if (!validSignature) {
    throw new HttpError(
      400,
      'INVALID_FILE_SIGNATURE',
      'The uploaded file has an invalid or malformed signature.',
    );
  }

  return {
    extension,
    mimeType: mimeTypes[extension],
  };
}

module.exports = {
  MAX_FILE_SIZE,
  getExtension,
  uploadSubmissionFile,
  validateDoc,
  validateDocx,
  validatePdf,
  validateUploadedFile,
};
