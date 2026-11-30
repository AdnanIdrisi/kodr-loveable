import { AppError } from '../utils/AppError.js';
import { env } from '../config/env.js';

/**
 * Serialize all failures using the shared envelope without leaking unknown errors.
 * @param {Error} error Raised error.
 * @param {import('express').Request} req Request.
 * @param {import('express').Response} res Response.
 * @param {import('express').NextFunction} next Next handler if headers were sent.
 * @returns {import('express').Response|void} Failure response.
 */
export function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);
  let operational = error instanceof AppError ? error : null;
  if (error.code === 11000) {
    const field = Object.keys(error.keyPattern || {})[0] || 'email';
    operational = new AppError(409, 'An account with this email already exists',
      [{ field, message: 'This email is already in use' }]);
  } else if (error.name === 'CastError') {
    operational = new AppError(400, 'Invalid value',
      [{ field: error.path, message: 'Invalid value' }]);
  } else if (['JsonWebTokenError', 'TokenExpiredError', 'NotBeforeError'].includes(error.name)) {
    operational = new AppError(401, 'Invalid or expired session');
  } else if (error.type === 'entity.parse.failed') {
    operational = new AppError(400, 'Invalid JSON body');
  } else if (error.type === 'entity.too.large') {
    operational = new AppError(413, 'Request body too large');
  }
  if (!operational) console.error('Unhandled request error:', error);
  /** @type {import('../types/api.js').ApiError} */
  const body = {
    success: false,
    message: operational?.message || 'Internal server error',
    errors: operational?.errors || [],
  };
  if (env.nodeEnv !== 'production') body.stack = error.stack;
  return res.status(operational?.statusCode || 500).json(body);
}
