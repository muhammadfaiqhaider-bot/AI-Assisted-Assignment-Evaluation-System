const fs = require('node:fs/promises');
const { createHash } = require('node:crypto');

const MAX_EXTRACTED_TEXT_LENGTH = 200000;
const MAX_DOCUMENT_SIZE = 10 * 1024 * 1024;
const MIME_TYPES = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);

class DocumentExtractionError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'DocumentExtractionError';
    this.code = code;
  }
}

function normalizeText(text, maxLength) {
  if (typeof text !== 'string') {
    throw new DocumentExtractionError(
      'UNSUPPORTED_EXTRACTED_CONTENT',
      'The document parser returned unsupported content.',
    );
  }

  const normalized = text
    .normalize('NFC')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  if (!normalized) {
    throw new DocumentExtractionError(
      'DOCUMENT_NO_TEXT',
      'No selectable text was found. Scanned documents require manual grading.',
    );
  }
  if (normalized.length > maxLength) {
    throw new DocumentExtractionError(
      'DOCUMENT_TEXT_TOO_LARGE',
      'Extracted document text exceeds the supported evaluation limit.',
    );
  }

  return normalized;
}

async function extractPdf(buffer) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(buffer),
    useSystemFonts: true,
    isEvalSupported: false,
    stopAtErrors: true,
  });

  try {
    const document = await loadingTask.promise;
    const pages = [];

    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      const page = await document.getPage(pageNumber);
      const content = await page.getTextContent();
      pages.push(content.items.map((item) => item.str).filter(Boolean).join(' '));
      page.cleanup();
    }

    return pages.join('\n\n');
  } finally {
    await loadingTask.destroy();
  }
}

async function extractDocx(buffer) {
  const mammoth = require('mammoth');
  const result = await mammoth.extractRawText({ buffer });
  return result.value;
}

async function extractDoc(buffer) {
  const WordExtractor = require('word-extractor');
  const extractor = new WordExtractor();
  const document = await extractor.extract(buffer);
  return document.getBody();
}

function createDocumentExtractor(options = {}) {
  const parsers = {
    'application/pdf': options.extractPdf || extractPdf,
    'application/msword': options.extractDoc || extractDoc,
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
      options.extractDocx || extractDocx,
  };
  const maxTextLength = options.maxTextLength || MAX_EXTRACTED_TEXT_LENGTH;
  const logger = options.logger || console;

  return async function extractDocumentText({ buffer, mimeType, originalFilename }) {
    if (!Buffer.isBuffer(buffer) || buffer.length === 0 || buffer.length > MAX_DOCUMENT_SIZE) {
      throw new DocumentExtractionError(
        'DOCUMENT_UNREADABLE',
        'The stored document is empty or outside the supported file size.',
      );
    }

    if (!MIME_TYPES.has(mimeType)) {
      throw new DocumentExtractionError(
        'UNSUPPORTED_DOCUMENT_TYPE',
        'The stored document type is not supported for evaluation.',
      );
    }

    const expectedExtensions = {
      'application/pdf': '.pdf',
      'application/msword': '.doc',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx',
    };
    if (
      typeof originalFilename !== 'string'
      || !originalFilename.toLowerCase().endsWith(expectedExtensions[mimeType])
    ) {
      throw new DocumentExtractionError(
        'UNSUPPORTED_DOCUMENT_TYPE',
        'The stored document filename and type do not match.',
      );
    }

    let text;
    try {
      text = await parsers[mimeType](buffer);
    } catch (error) {
      if (error instanceof DocumentExtractionError) {
        throw error;
      }

      // Internal diagnostics only: the parser's own message, never document text.
      const detail = String((error && error.message) || error).slice(0, 300);
      logger.error(
        `Document extraction failed for ${mimeType}: ${(error && error.name) || 'Error'}: ${detail}`,
      );

      if (error && (error.code === 'MODULE_NOT_FOUND' || error.code === 'ERR_MODULE_NOT_FOUND')) {
        throw new DocumentExtractionError(
          'EXTRACTION_DEPENDENCY_MISSING',
          'Document extraction is not installed on the server. Reinstall the backend dependencies, then retry the evaluation.',
        );
      }

      throw new DocumentExtractionError(
        'DOCUMENT_UNREADABLE',
        'The document could not be read for evaluation.',
      );
    }

    return normalizeText(text, maxTextLength);
  };
}

async function readPrivateSubmission(storagePath, expectedSize, expectedHash) {
  const buffer = await fs.readFile(storagePath);
  if (
    buffer.length !== expectedSize
    || createHash('sha256').update(buffer).digest('hex') !== expectedHash
  ) {
    throw new DocumentExtractionError(
      'SUBMISSION_FILE_INTEGRITY',
      'The stored submission file is missing or failed its integrity check.',
    );
  }

  return buffer;
}

const extractDocumentText = createDocumentExtractor();

const REQUIRED_EXTRACTION_MODULES = [
  'pdfjs-dist/legacy/build/pdf.mjs',
  'mammoth',
  'word-extractor',
];

function verifyExtractionDependencies(resolve = require.resolve) {
  const missing = REQUIRED_EXTRACTION_MODULES.filter((moduleName) => {
    try {
      resolve(moduleName);
      return false;
    } catch {
      return true;
    }
  });
  if (missing.length) {
    throw new Error(
      `Required document-extraction packages are not installed: ${missing.join(', ')}. `
      + 'Run "npm ci" in the backend folder and start the server again.',
    );
  }
}

module.exports = {
  DocumentExtractionError,
  MAX_EXTRACTED_TEXT_LENGTH,
  createDocumentExtractor,
  extractDocumentText,
  normalizeText,
  readPrivateSubmission,
  verifyExtractionDependencies,
};
