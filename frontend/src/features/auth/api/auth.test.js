import { it, expect, vi } from 'vitest';
import { authApi } from './auth.api.js';

it('rejects success-shaped responses with incomplete authentication data', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
    ok: true, status: 200,
    json: async () => ({ success: true, message: 'Login successful', data: {} }),
  }));
  await expect(authApi.login({})).rejects.toThrow('incomplete account data');
});

it('surfaces unreadable proxy responses rather than silently signing out', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
    ok: false, status: 502, json: async () => { throw new SyntaxError('Unexpected HTML'); },
  }));
  await expect(authApi.refresh()).rejects.toMatchObject({ status: 502, message: expect.stringContaining('unreadable') });
});
