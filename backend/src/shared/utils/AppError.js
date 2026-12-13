/**
 * Application error carrying HTTP status, API error code, and optional field errors.
 */
class AppError extends Error {
  constructor(status, code, message, errors) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    if (errors !== undefined) {
      this.errors = errors;
    }
  }
}

module.exports = AppError;
