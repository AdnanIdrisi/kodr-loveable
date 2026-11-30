import { StrictMode } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { MemoryRouter } from 'react-router';
import { App } from '../../../app/App.jsx';
import authReducer from '../state/auth.slice.js';

const user = { id: '123', name: 'Alex Morgan', email: 'alex@example.com', createdAt: '2026-01-01T00:00:00.000Z' };
const session = { user, accessToken: 'access-token' };
const ok = (data) => ({ ok: true, status: 200, json: async () => ({ success: true, message: 'Success', data }) });
const fail = (status, message, errors = []) => ({ ok: false, status, json: async () => ({ success: false, message, errors }) });

function mount(path, fetch) {
  vi.stubGlobal('fetch', fetch);
  const store = configureStore({ reducer: { auth: authReducer } });
  render(<StrictMode><Provider store={store}><MemoryRouter initialEntries={[path]}><App /></MemoryRouter></Provider></StrictMode>);
  return store;
}

describe('authentication pages through all four feature layers', () => {
  it('protects workspace, supports password visibility, signs in, and signs out', async () => {
    const fetch = vi.fn().mockResolvedValueOnce(fail(401, 'Authentication required'))
      .mockResolvedValueOnce(ok(session)).mockResolvedValueOnce(ok({}));
    const store = mount('/workspace', fetch);
    const interaction = userEvent.setup();
    await screen.findByRole('heading', { name: 'Welcome back.' });
    await interaction.type(screen.getByLabelText('Email address'), user.email);
    await interaction.type(screen.getByLabelText('Password'), 'Password123');
    await interaction.click(screen.getByRole('button', { name: 'Show password' }));
    expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'text');
    await interaction.click(screen.getByRole('button', { name: 'Sign in' }));
    await screen.findByRole('heading', { name: 'A fresh canvas, Alex.' });
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(JSON.parse(fetch.mock.calls[1][1].body)).toEqual({ email: user.email, password: 'Password123' });
    expect(store.getState().auth.accessToken).toBe('access-token');
    await interaction.click(screen.getByRole('button', { name: 'Sign out' }));
    await screen.findByRole('heading', { name: 'Welcome back.' });
    expect(store.getState().auth.user).toBeNull();
  });

  it('shows server validation fields, then registers and enters the workspace', async () => {
    const fetch = vi.fn().mockResolvedValueOnce(fail(401, 'Authentication required'))
      .mockResolvedValueOnce(fail(409, 'An account with this email already exists', [{ field: 'email', message: 'This email is already in use' }]))
      .mockResolvedValueOnce(ok(session));
    mount('/register', fetch);
    const interaction = userEvent.setup();
    await screen.findByRole('heading', { name: 'Make room for your ideas.' });
    await interaction.type(screen.getByLabelText('Your name'), user.name);
    await interaction.type(screen.getByLabelText('Email address'), user.email);
    await interaction.type(screen.getByLabelText('Password'), 'Password123');
    await interaction.click(screen.getByRole('button', { name: 'Create account' }));
    await screen.findByRole('alert');
    expect(screen.getByText('This email is already in use')).toBeVisible();
    expect(screen.getByLabelText('Email address')).toHaveAttribute('aria-invalid', 'true');
    await interaction.click(screen.getByRole('button', { name: 'Create account' }));
    await screen.findByRole('heading', { name: 'A fresh canvas, Alex.' });
    expect(fetch.mock.calls[2][0]).toBe('/api/v1/auth/register');
  });

  it('restores a cookie session on direct navigation with no local storage tokens', async () => {
    const storage = { setItem: vi.fn(), getItem: vi.fn(), removeItem: vi.fn() };
    vi.stubGlobal('localStorage', storage);
    const fetch = vi.fn().mockResolvedValueOnce(ok(session));
    mount('/workspace', fetch);
    await screen.findByRole('heading', { name: 'A fresh canvas, Alex.' });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0][1].credentials).toBe('same-origin');
    expect(storage.setItem).not.toHaveBeenCalled();
  });

  it('surfaces invalid credentials without leaving the form', async () => {
    const fetch = vi.fn().mockResolvedValueOnce(fail(401, 'Authentication required'))
      .mockResolvedValueOnce(fail(401, 'Invalid credentials'));
    mount('/login', fetch);
    const interaction = userEvent.setup();
    await screen.findByRole('heading', { name: 'Welcome back.' });
    await interaction.type(screen.getByLabelText('Email address'), user.email);
    await interaction.type(screen.getByLabelText('Password'), 'wrongpassword');
    await interaction.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid credentials');
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled();
  });

  it('shows a retry screen for an unavailable server rather than claiming to be signed out', async () => {
    const fetch = vi.fn().mockRejectedValueOnce(new Error('Offline')).mockResolvedValueOnce(ok(session));
    mount('/workspace', fetch);
    const interaction = userEvent.setup();
    expect(await screen.findByRole('alert')).toHaveTextContent('Unable to reach the server');
    await interaction.click(screen.getByRole('button', { name: 'Try again' }));
    await screen.findByRole('heading', { name: 'A fresh canvas, Alex.' });
  });
});
