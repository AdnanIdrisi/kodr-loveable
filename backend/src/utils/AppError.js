export class AppError extends Error {
  /**
   * Construct an operational HTTP error.
   * @param {number} statusCode HTTP status.
   * @param {string} message Public message.
   * @param {import('../types/api.js').ApiFieldError[]} [errors] Validation details.
   */
  constructor(statusCode, message, errors = []) {
    super(message);
    this.statusCode = statusCode;
    this.errors = errors;
    this.isOperational = true;
  }
}
