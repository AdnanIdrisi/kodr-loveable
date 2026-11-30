import { findUserById } from '../DAO/user.dao.js';
import { verifyToken } from '../utils/jwt.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

/**
 * Verify bearer authentication and attach the public database user.
 * @type {import('express').RequestHandler}
 * @throws {AppError} For missing authentication or a deleted user.
 */
export const authenticate = asyncHandler(async (req, res, next) => {
  const match = /^Bearer ([^\s]+)$/i.exec(req.get('authorization') || '');
  if (!match) throw new AppError(401, 'Authentication required');
  const payload = verifyToken(match[1], 'access');
  const user = await findUserById(payload.id);
  if (!user) throw new AppError(401, 'Invalid session');
  req.user = user;
  next();
});
