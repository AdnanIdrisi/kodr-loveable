import { describe, it, expect, vi } from 'vitest';
import { configureStore } from '@reduxjs/toolkit';
import reducer from './auth.slice.js';
import { restoreSession, signIn, signOut, loadProfile } from './auth.thunks.js';
import { authApi } from '../api/auth.api.js';

vi.mock('../api/auth.api.js', () => ({
  authApi: { refresh: vi.fn(), login: vi.fn(), logout: vi.fn(), me: vi.fn() },
}));

const user = { id: '123', name: 'Alex', email: 'alex@example.com', createdAt: '2026-01-01' };
const session = { user, accessToken: 'access-token' };
function store() { return configureStore({ reducer: { auth: reducer } }); }

describe('authentication state orchestration', () => {
  it('treats missing sessions as anonymous but surfaces network failures', async () => {
    const state = store();
    authApi.refresh.mockRejectedValueOnce({ status: 401, message: 'Authentication required' });
    await state.dispatch(restoreSession());
    expect(state.getState().auth.sessionStatus).toBe('anonymous');
    const failed = store();
    authApi.refresh.mockRejectedValueOnce({ message: 'Server unavailable' });
    await failed.dispatch(restoreSession());
    expect(failed.getState().auth.sessionStatus).toBe('error');
    expect(failed.getState().auth.error.message).toBe('Server unavailable');
  });

  it('deduplicates overlapping bootstrap calls, including React StrictMode', async () => {
    const state = store();
    let resolve;
    authApi.refresh.mockReturnValueOnce(new Promise((done) => { resolve = done; }));
    const first = state.dispatch(restoreSession());
    await state.dispatch(restoreSession());
    expect(authApi.refresh).toHaveBeenCalledTimes(1);
    resolve(session);
    await first;
    expect(state.getState().auth.user).toEqual(user);
  });

  it('refreshes an expired bearer token and retries the profile request', async () => {
    const state = store();
    authApi.login.mockResolvedValueOnce(session);
    await state.dispatch(signIn({ email: user.email, password: 'Password123' }));
    authApi.me.mockRejectedValueOnce({ status: 401 }).mockResolvedValueOnce({ user });
    authApi.refresh.mockResolvedValueOnce({ user, accessToken: 'rotated-access' });
    await state.dispatch(loadProfile());
    expect(authApi.me).toHaveBeenNthCalledWith(1, 'access-token');
    expect(authApi.me).toHaveBeenNthCalledWith(2, 'rotated-access');
    expect(state.getState().auth.accessToken).toBe('rotated-access');
  });

  it('retains the session after a logout network failure and clears it only on success', async () => {
    const state = store();
    authApi.login.mockResolvedValueOnce(session);
    await state.dispatch(signIn({}));
    authApi.logout.mockRejectedValueOnce({ message: 'Offline' });
    await state.dispatch(signOut());
    expect(state.getState().auth.user).toEqual(user);
    expect(state.getState().auth.error.message).toBe('Offline');
    authApi.logout.mockResolvedValueOnce({});
    await state.dispatch(signOut());
    expect(state.getState().auth.user).toBeNull();
    expect(state.getState().auth.accessToken).toBeNull();
  });

  it('invalidates local authentication when refresh has been revoked', async () => {
    const state = store();
    authApi.login.mockResolvedValueOnce(session);
    await state.dispatch(signIn({}));
    authApi.me.mockRejectedValueOnce({ status: 401 });
    authApi.refresh.mockRejectedValueOnce({ status: 401, message: 'Invalid session' });
    await state.dispatch(loadProfile());
    expect(state.getState().auth.sessionStatus).toBe('anonymous');
    expect(state.getState().auth.error.message).toMatch(/expired/);
  });
});
