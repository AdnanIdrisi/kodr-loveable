export class ApiError extends Error {
  constructor(message, status = 0, errors = []) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.errors = errors;
  }
}

function isPublicUser(user) {
  return user && typeof user.id === 'string' && typeof user.name === 'string' &&
    typeof user.email === 'string' && typeof user.createdAt === 'string' &&
    Number.isFinite(Date.parse(user.createdAt));
}

async function request(path, { method = 'POST', body, accessToken } = {}) {
  let response;
  try {
    response = await fetch(`/api/v1/auth/${path}`, {
      method,
      credentials: 'same-origin',
      headers: {
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  } catch (error) {
    throw new ApiError(`Unable to reach the server. Check your connection and try again. (${error.message})`);
  }
  let envelope;
  try {
    envelope = await response.json();
  } catch {
    throw new ApiError('The server returned an unreadable response. Please try again.', response.status);
  }
  if (!envelope || typeof envelope.success !== 'boolean' || typeof envelope.message !== 'string') {
    throw new ApiError('The server returned an unexpected response.', response.status);
  }
  if (!response.ok || !envelope.success) {
    if (!Array.isArray(envelope.errors) || !envelope.errors.every((error) =>
      error && typeof error.field === 'string' && typeof error.message === 'string')) {
      throw new ApiError('The server returned an unexpected error.', response.status);
    }
    throw new ApiError(envelope.message, response.status, envelope.errors);
  }
  if (!Object.hasOwn(envelope, 'data')) throw new ApiError('The server response is missing data.', response.status);
  if (path !== 'logout' && (!isPublicUser(envelope.data?.user) ||
      (path !== 'me' && (typeof envelope.data.accessToken !== 'string' || !envelope.data.accessToken)))) {
    throw new ApiError('The server returned incomplete account data. Please try again.', response.status);
  }
  return envelope.data;
}

export const authApi = {
  register: (input) => request('register', { body: input }),
  login: (input) => request('login', { body: input }),
  refresh: () => request('refresh'),
  logout: () => request('logout'),
  me: (accessToken) => request('me', { method: 'GET', accessToken }),
};
