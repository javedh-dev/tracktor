import { expect, it, vi } from 'vitest';
import { sessionCookieOptions } from '#server/utils/session-cookie';

vi.mock('#server/services/authService', () => ({
  loginUser: vi.fn(async () => ({ sessionToken: 'test-token', user: { id: 'user' } })),
  logoutUser: vi.fn()
}));
vi.mock('#lib/config/env.server', () => ({ env: { HTTP_MODE: 'http' } }));
vi.mock('#server/utils/session', () => ({
  validateSessionToken: vi.fn(async (token: string) => ({ session: { id: `id-of-${token}` } }))
}));
vi.mock('#server/config/logger', () => ({ default: { error: vi.fn() } }));
import { POST, DELETE } from '../routes/api/auth/+server';
import { logoutUser } from '#server/services/authService';

it.each([
  ['http', false],
  ['https', true]
])('selects secure cookies for mode %s', (mode, secure) => {
  expect(sessionCookieOptions(mode)).toEqual({
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    secure,
    maxAge: 2592000
  });
});

it('applies the same policy on the actual login and logout routes', async () => {
  const cookies = { set: vi.fn(), get: vi.fn(() => undefined) };
  // adapter-node's default URL for a plain-HTTP install (#305)
  const url = new URL('https://192.168.1.10:3000/api/auth');
  await POST({
    url,
    cookies,
    getClientAddress: () => '127.0.0.1',
    request: new Request(url, {
      method: 'POST',
      body: JSON.stringify({ username: 'owner', password: 'password' })
    })
  } as any);
  expect(cookies.set).toHaveBeenLastCalledWith(
    'session',
    'test-token',
    expect.objectContaining({ secure: false, httpOnly: true, maxAge: 2592000 })
  );
  await DELETE({ url, request: new Request(url), cookies } as any);
  expect(cookies.set).toHaveBeenLastCalledWith(
    'session',
    '',
    expect.objectContaining({
      path: '/',
      secure: false,
      httpOnly: true,
      sameSite: 'lax',
      maxAge: 0
    })
  );
});

it('revokes a bearer token on logout', async () => {
  await DELETE({
    request: new Request('http://localhost', { headers: { Authorization: 'Bearer abc' } }),
    cookies: { set: vi.fn(), get: vi.fn(() => undefined) }
  } as never);
  expect(logoutUser).toHaveBeenCalledWith('id-of-abc');
});
