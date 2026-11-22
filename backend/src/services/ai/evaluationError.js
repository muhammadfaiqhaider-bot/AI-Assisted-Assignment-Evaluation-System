class EvaluationError extends Error {
  constructor(code, message, retryable = false) {
    super(message);
    this.name = 'EvaluationError';
    this.code = code;
    this.retryable = retryable;
  }
}

module.exports = EvaluationError;
