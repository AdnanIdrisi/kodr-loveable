import { User } from '../models/user.model.js';

/**
 * Create a user; the model hashes the password before persisting.
 * @param {import('../types/user.js').RegisterInput} input Registration data.
 * @returns {Promise<import('mongoose').Document>} The created user.
 */
export async function createUser(input) {
  return User.create(input);
}

/**
 * Look up credentials using a normalized email.
 * @param {string} email Normalized email.
 * @returns {Promise<import('mongoose').Document|null>} User including password.
 */
export async function findUserByEmail(email) {
  return User.findOne({ email }).select('+password');
}

/**
 * Look up public user fields by ID.
 * @param {string} id User ID.
 * @returns {Promise<import('mongoose').Document|null>} User without secrets.
 */
export async function findUserById(id) {
  return User.findById(id);
}

/**
 * Look up the persisted session for a user.
 * @param {string} id User ID.
 * @returns {Promise<import('mongoose').Document|null>} User including refresh token.
 */
export async function findUserByIdWithRefreshToken(id) {
  return User.findById(id).select('+refreshToken');
}

/**
 * Persist a session, atomically comparing the previous token during rotation.
 * @param {string} id User ID.
 * @param {string} token New refresh token.
 * @param {string} [expectedToken] Previous refresh token for compare-and-swap.
 * @returns {Promise<import('mongoose').Document|null>} Updated user or lost-race null.
 */
export async function updateRefreshToken(id, token, expectedToken) {
  const filter = { _id: id };
  if (expectedToken !== undefined) filter.refreshToken = expectedToken;
  return User.findOneAndUpdate(filter, { refreshToken: token }, { new: true });
}

/**
 * Invalidate only the session identified by the submitted token.
 * @param {string} id User ID.
 * @param {string} token Current refresh token.
 * @returns {Promise<import('mongoose').Document|null>} Updated user or null.
 */
export async function clearRefreshToken(id, token) {
  return User.findOneAndUpdate({ _id: id, refreshToken: token }, { refreshToken: null }, { new: true });
}
