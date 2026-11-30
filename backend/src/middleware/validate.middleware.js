import { validationResult } from 'express-validator';
import { AppError } from '../utils/AppError.js';

/**
 * Reject field-specific validation errors before reaching controllers.
 * @param {import('express').Request} req Request.
 * @param {import('express').Response} res Response.
 * @param {import('express').NextFunction} next Next middleware.
 * @returns {void}
 * @throws {AppError} For invalid registration data.
 */
export function validate(req, res, next) {
  const result = validationResult(req);
  if (!result.isEmpty()) {
    throw new AppError(422, 'Validation failed',
      result.array({ onlyFirstError: true }).map((error) => ({
        field: error.path, message: error.msg,
      })));
  }
  next();
}

/**
 * Reject malformed login data without revealing the invalid field.
 * @param {import('express').Request} req Request.
 * @param {import('express').Response} res Response.
 * @param {import('express').NextFunction} next Next middleware.
 * @returns {void}
 * @throws {AppError} For invalid credentials.
 */
export function validateLogin(req, res, next) {
  if (!validationResult(req).isEmpty()) throw new AppError(401, 'Invalid credentials');
  next();
}
