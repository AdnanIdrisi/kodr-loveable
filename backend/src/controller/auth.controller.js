import {
  createUser, findUserByEmail, findUserByIdWithRefreshToken,
  updateRefreshToken, clearRefreshToken, findUserById
} from '../DAO/user.dao.js';
import { env } from '../config/env.js';
import { issueTokens, verifyToken } from '../utils/jwt.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const cookieOptions = Object.freeze({
  httpOnly: true,
  secure: env.nodeEnv === 'production',
  sameSite: 'strict',
  path: '/api/v1/auth',
});
const cookieLifetime = 7 * 24 * 60 * 60 * 1000;

function toPublicUser(user) {
  return { id: user.id, name: user.name, email: user.email, createdAt: user.createdAt };
}

async function createSession(res, user, expectedToken) {
  const tokens = issueTokens(user);
  const updated = await updateRefreshToken(user.id, tokens.refreshToken, expectedToken);
  if (!updated) throw new AppError(401, 'Invalid session');
  res.cookie('refreshToken', tokens.refreshToken, { ...cookieOptions, maxAge: cookieLifetime });
  return { user: toPublicUser(updated), accessToken: tokens.accessToken };
}

/**
 * Register an account and create its authenticated session.
 * @type {import('express').RequestHandler}
 * @throws {Error} For duplicate emails or database failures.
 */
export const register = asyncHandler(async (req, res) => {
  const { name, email, password } = req.body;
  const user = await createUser({ name, email, password });
  sendSuccess(res, 201, 'Account created', await createSession(res, user));
});

/**
 * Authenticate credentials with a non-disclosing failure message.
 * @type {import('express').RequestHandler}
 * @throws {AppError} For invalid credentials.
 */
export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const user = await findUserByEmail(email);
  if (!user || !(await user.comparePassword(password))) {
    throw new AppError(401, 'Invalid credentials');
  }
  sendSuccess(res, 200, 'Login successful', await createSession(res, user));
});

/**
 * Atomically rotate the current persisted cookie session and access token.
 * @type {import('express').RequestHandler}
 * @throws {AppError} For missing, stale, or revoked sessions.
 */
export const refresh = asyncHandler(async (req, res) => {
  const token = req.cookies.refreshToken;
  if (!token) throw new AppError(401, 'Authentication required');
  const payload = verifyToken(token, 'refresh');
  const user = await findUserByIdWithRefreshToken(payload.id);
  if (!user || user.refreshToken !== token) throw new AppError(401, 'Invalid session');
  sendSuccess(res, 200, 'Session refreshed', await createSession(res, user, token));
});

/**
 * Invalidate the submitted refresh session and clear its cookie.
 * @type {import('express').RequestHandler}
 * @throws {Error} For database failures; expired cookies are explicitly cleared.
 */
export const logout = asyncHandler(async (req, res) => {
  const token = req.cookies.refreshToken;
  if (token) {
    let payload;
    try {
      payload = verifyToken(token, 'refresh');
    } catch (error) {
      if (!(error instanceof AppError) &&
        ![ 'JsonWebTokenError', 'TokenExpiredError', 'NotBeforeError' ].includes(error.name)) throw error;
      res.clearCookie('refreshToken', cookieOptions);
      throw error;
    }
    await clearRefreshToken(payload.id, token);
  }
  res.clearCookie('refreshToken', cookieOptions);
  sendSuccess(res, 200, 'Logged out', {});
});

/**
 * Return the authenticated user's public profile.
 * @type {import('express').RequestHandler}
 */
export const me = asyncHandler(async (req, res) => {
  sendSuccess(res, 200, 'Profile loaded', { user: toPublicUser(await findUserById(req.user.id)) });
});
