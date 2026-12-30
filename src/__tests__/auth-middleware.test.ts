import { expect, it, vi } from 'vitest';

vi.mock('#lib/config/env.server', () => ({ env: {}, serverEnv: { CORS_ORIGINS: ['*'] } }));
vi.mock('#server/services/authService', () => ({
  getUsersCount: vi.fn(async () => ({ hasUsers: true })),
  validateSession: vi.fn()
}));
import { handleAuth } from '#server/middlewares/auth';

const status = async (path: string, routeId: string | null) => {
  const response = await handleAuth({
    event: {
      url: new URL(path, 'http://localhost'),
      route: { id: routeId },
      request: new Request('http://localhost'),
      cookies: { get: () => undefined },
      locals: {}
    },
    resolve: async () => new Response()
  } as never);
  return response.status;
};

it.each(['/api/vehicles', '/%61pi/vehicles', '/de/api/vehicles'])(
  'requires a session for %s',
  async (path) => expect(await status(path, '/api/vehicles')).toBe(401)
);

it('leaves public routes and pages open', async () => {
  expect(await status('/api/auth', '/api/auth')).toBe(200);
  expect(await status('/login', '/(auth)/login')).toBe(200);
});

it('redirects anonymous requests for app pages, including their data', async () => {
  await expect(
    status('/garage/1/__data.json?x-sveltekit-invalidated=001', '/(app)/garage/[id]')
  ).rejects.toMatchObject({ status: 307, location: '/login' });
});
