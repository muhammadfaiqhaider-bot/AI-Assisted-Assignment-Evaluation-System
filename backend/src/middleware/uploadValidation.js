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

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function findZipEntries(buffer) {
  let eocdOffset = -1;
  for (let index = buffer.length - 22; index >= 0; index -= 1) {
    if (
      buffer.length - index >= 22
      && buffer.readUInt32LE(index) === 0x06054b50
    ) {
      eocdOffset = index;
      break;
    }
  }
  if (eocdOffset < 0) {
    throw new HttpError(400, 'INVALID_FILE_SIGNATURE', 'DOCX archive is missing an end record.');
  }

  const diskNumber = buffer.readUInt16LE(eocdOffset + 4);
  const centralDiskNumber = buffer.readUInt16LE(eocdOffset + 6);
  const entryCount = buffer.readUInt16LE(eocdOffset + 10);
  const totalEntryCount = buffer.readUInt16LE(eocdOffset + 8);
  const centralSize = buffer.readUInt32LE(eocdOffset + 12);
  const centralOffset = buffer.readUInt32LE(eocdOffset + 16);

  if (
    diskNumber !== 0
    || centralDiskNumber !== 0
    || entryCount !== totalEntryCount
    || entryCount === 0xffff
    || entryCount > MAX_DOCX_ENTRY_COUNT
    || centralOffset + centralSize > eocdOffset
  ) {
    throw new HttpError(400, 'INVALID_FILE_SIGNATURE', 'DOCX central directory is invalid.');
  }

  const entries = new Map();
  let offset = centralOffset;

  for (let index = 0; index < entryCount; index += 1) {
    if (offset + 46 > buffer.length || buffer.readUInt32LE(offset) !== 0x02014b50) {
      throw new HttpError(400, 'INVALID_FILE_SIGNATURE', 'DOCX central directory entry is invalid.');
    }

    const generalFlag = buffer.readUInt16LE(offset + 8);
    const compressionMethod = buffer.readUInt16LE(offset + 10);
    const expectedCrc = buffer.readUInt32LE(offset + 16);
    const compressedSize = buffer.readUInt32LE(offset + 20);
    const uncompressedSize = buffer.readUInt32LE(offset + 24);
    const nameLength = buffer.readUInt16LE(offset + 28);
    const extraLength = buffer.readUInt16LE(offset + 30);
    const commentLength = buffer.readUInt16LE(offset + 32);
    const localOffset = buffer.readUInt32LE(offset + 42);

    if (generalFlag & 0x1) {
      throw new HttpError(400, 'INVALID_FILE_SIGNATURE', 'Encrypted DOCX archives are not accepted.');
    }
    if (compressionMethod !== 0 && compressionMethod !== 8) {
      throw new HttpError(400, 'INVALID_FILE_SIGNATURE', 'Unsupported DOCX archive compression.');
    }
    if (uncompressedSize > MAX_DOCX_ENTRY_SIZE || compressedSize > MAX_FILE_SIZE) {
      throw new HttpError(400, 'INVALID_FILE_SIGNATURE', 'DOCX archive entry is too large.');
    }

    const nameStart = offset + 46;
    if (nameStart + nameLength + extraLength + commentLength > centralOffset + centralSize) {
      throw new HttpError(400, 'INVALID_FILE_SIGNATURE', 'DOCX central directory entry is truncated.');
    }
    const name = buffer.subarray(nameStart, nameStart + nameLength).toString('utf8');

    if (
      localOffset + 30 > buffer.length
      || buffer.readUInt32LE(localOffset) !== 0x04034b50
    ) {
      throw new HttpError(400, 'INVALID_FILE_SIGNATURE', 'DOCX local archive header is invalid.');
    }
    const localNameLength = buffer.readUInt16LE(localOffset + 26);
    const localExtraLength = buffer.readUInt16LE(localOffset + 28);
    const localNameStart = localOffset + 30;
    const localName = buffer.subarray(
      localNameStart,
      localNameStart + localNameLength,
    ).toString('utf8');
    if (localName !== name) {
      throw new HttpError(400, 'INVALID_FILE_SIGNATURE', 'DOCX archive names do not match.');
    }

    const dataStart = localNameStart + localNameLength + localExtraLength;
    if (dataStart + compressedSize > buffer.length) {
      throw new HttpError(400, 'INVALID_FILE_SIGNATURE', 'DOCX archive is truncated.');
    }

    let content = null;
    if (name === '[Content_Types].xml' || name === 'word/document.xml') {
      const compressed = buffer.subarray(dataStart, dataStart + compressedSize);
      content = compressionMethod === 8
        ? inflateRawSync(compressed, { maxOutputLength: MAX_DOCX_ENTRY_SIZE })
        : compressed;
      if (content.length !== uncompressedSize || crc32(content) !== expectedCrc) {
        throw new HttpError(400, 'INVALID_FILE_SIGNATURE', 'DOCX archive entry failed validation.');
      }
    }

    entries.set(name, content);
    offset = nameStart + nameLength + extraLength + commentLength;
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
  // Browsers send multipart filenames as UTF-8; the parser default is Latin-1.
  defParamCharset: 'utf8',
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
    || /[\/\\\u0000-\u001f\u007f-\u009f]/.test(file.originalname)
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
