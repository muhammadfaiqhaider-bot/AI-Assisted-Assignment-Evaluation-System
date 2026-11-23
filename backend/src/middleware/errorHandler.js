function errorHandler(error, req, res, next) {
  if (res.headersSent) {
    return next(error);
  }

  const statusCode = Number.isInteger(error.statusCode)
    ? error.statusCode
    : Number.isInteger(error.status) && error.status >= 400 && error.status < 500
      ? error.status
      : 500;
  const isExpectedError = statusCode < 500;
  let code = error.code || 'INVALID_REQUEST';
  let message = error.message;
  if (error.type === 'entity.parse.failed') {
    code = 'INVALID_JSON';
    message = 'Request body must contain valid JSON.';
  } else if (error.type === 'entity.too.large') {
    code = 'PAYLOAD_TOO_LARGE';
    message = 'The request is too large. Shorten the text and try again.';
  }

  if (!isExpectedError) {
    console.error(
      `Request failed: ${req.method} ${req.originalUrl.split('?')[0]}:`,
      error.stack || error.message,
    );
  }

  res.status(statusCode).json({
    error: {
      code: isExpectedError ? code : 'INTERNAL_SERVER_ERROR',
      message: isExpectedError ? message : 'An unexpected error occurred.',
    },
  });
}

module.exports = errorHandler;
