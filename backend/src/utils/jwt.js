import { randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { AppError } from './AppError.js';

const options = { algorithm: 'HS256', issuer: 'kodr', audience: 'kodr-web' };

/**
 * Issue unique access and refresh tokens, including for same-second rotations.
 * @param {{ id: string, email: string }} user Token subject.
 * @returns {import('../types/user.js').TokenPair} Issued tokens.
 */
export function issueTokens(user) {
  const payload = { id: user.id, email: user.email };
  return {
    accessToken: jwt.sign(payload, env.accessTokenSecret, {
      ...options, expiresIn: '15m', jwtid: randomUUID(),
    }),
    refreshToken: jwt.sign(payload, env.refreshTokenSecret, {
      ...options, expiresIn: '7d', jwtid: randomUUID(),
    }),
  };
}

/**
 * Verify token signature, expiry, audience, and payload shape.
 * @param {string} token Encoded JWT.
 * @param {'access'|'refresh'} kind Expected token type.
 * @returns {{ id: string, email: string }} Verified claims.
 * @throws {Error} For invalid or expired tokens.
 */
export function verifyToken(token, kind) {
  const payload = jwt.verify(token, kind === 'access' ? env.accessTokenSecret : env.refreshTokenSecret, {
    algorithms: ['HS256'], issuer: options.issuer, audience: options.audience,
  });
  if (typeof payload !== 'object' || !/^[a-f0-9]{24}$/i.test(payload.id || '') ||
      typeof payload.email !== 'string') {
    throw new AppError(401, 'Invalid session');
  }
  return payload;
}
