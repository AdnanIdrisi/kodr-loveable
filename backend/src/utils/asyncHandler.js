/**
 * Forward asynchronous route errors to centralized error handling.
 * @param {import('express').RequestHandler} handler Route handler.
 * @returns {import('express').RequestHandler} Wrapped handler.
 */
export function asyncHandler(handler) {
  return (req, res, next) => Promise.resolve().then(() => handler(req, res, next)).catch(next);
}
