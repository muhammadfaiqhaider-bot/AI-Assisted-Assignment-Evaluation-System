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
  const code = error.type === 'entity.parse.failed'
    ? 'INVALID_JSON'
    : error.code || 'INVALID_REQUEST';
  const message = error.type === 'entity.parse.failed'
    ? 'Request body must contain valid JSON.'
    : error.message;

  if (!isExpectedError) {
    console.error('Request failed:', error.message);
  }

  res.status(statusCode).json({
    error: {
      code: isExpectedError ? code : 'INTERNAL_SERVER_ERROR',
      message: isExpectedError ? message : 'An unexpected error occurred.',
    },
  });
}

module.exports = errorHandler;
