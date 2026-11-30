/**
 * Send the standard success envelope.
 * @template T
 * @param {import('express').Response} res Express response.
 * @param {number} statusCode HTTP status.
 * @param {string} message Public message.
 * @param {T} data Response data.
 * @returns {import('express').Response} Sent response.
 */
export function sendSuccess(res, statusCode, message, data) {
  /** @type {import('../types/api.js').ApiSuccess<T>} */
  const body = { success: true, message, data };
  return res.status(statusCode).json(body);
}
