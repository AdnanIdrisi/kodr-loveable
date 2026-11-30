import { AppError } from '../utils/AppError.js';

/**
 * Reject unmatched routes through centralized error handling.
 * @type {import('express').RequestHandler}
 * @throws {AppError} Always, with HTTP 404.
 */
export function notFound() {
  throw new AppError(404, 'Route not found');
}
