import { isLocalAuthEnabled, isOidcEnabled } from '#server/services/oidcClient';
import type { RequestHandler } from './$types';
import { error, json } from '@sveltejs/kit';
import * as authService from '#server/services/authService';
import { env } from '#lib/config/env.server';
import { jsonResponse, withRouteErrorHandling } from '#server/utils/route-handler';
import { loginAttempts } from '#server/services/login-attempts';
import { sessionCookieOptions } from '#server/utils/session-cookie';

// POST /api/auth - Login with username/password
export const POST: RequestHandler = async (event) => {
  return withRouteErrorHandling('Auth POST error:', async () => {
    const body = await event.request.json();

    // Validate request body
    if (
      typeof body.username !== 'string' ||
      !body.username ||
      body.username.length > 256 ||
      typeof body.password !== 'string' ||
      !body.password
    ) {
      throw error(400, 'Username and password are required');
    }

    const retryAfter = loginAttempts.reserve(event.getClientAddress(), body.username);
    if (retryAfter) {
      return json(
        { success: false, message: 'Too many login attempts. Please try again later.' },
        { status: 429, headers: { 'Retry-After': String(retryAfter) } }
      );
    }

    const result = await authService.loginUser(body.username, body.password);
    loginAttempts.succeed(body.username);

    // Set session cookie
    if (result.sessionToken) {
      // 30 days; HTTPS is inferred from the trusted adapter URL or explicitly configured.
      event.cookies.set(
        'session',
        result.sessionToken,
        sessionCookieOptions(event.url, env.HTTP_MODE)
      );
    }

    return jsonResponse(result);
  });
};

// GET /api/auth - Get authentication status and validate session
export const GET: RequestHandler = async (event) => {
  return withRouteErrorHandling('Auth GET error:', async () => {
    const result = await authService.getUsersCount();
    const isAuthDisabled = env.DISABLE_AUTH;

    // Check if user has a valid session
    const sessionToken = event.cookies.get('session');
    let user = null;

    if (sessionToken) {
      try {
        const sessionResult = await authService.validateSession(sessionToken);
        user = sessionResult.user;
      } catch (err) {
        // Session is invalid, but don't throw error - just return null user
        console.error('Invalid session during auth check:', err);
      }
    }

    return jsonResponse({
      ...result,
      isAuthDisabled,
      localAuthEnabled: isLocalAuthEnabled(),
      oidcEnabled: isOidcEnabled(),
      user,
      isAuthenticated: isAuthDisabled || !!user
    });
  });
};

// DELETE /api/auth - Logout
export const DELETE: RequestHandler = async (event) => {
  return withRouteErrorHandling('Auth DELETE error:', async () => {
    const sessionToken = event.cookies.get('session');

    if (sessionToken) {
      // Get session ID from token for logout
      const { validateSessionToken } = await import('#server/utils/session');
      const { session } = await validateSessionToken(sessionToken);

      if (session) {
        await authService.logoutUser(session.id);
      }
    }

    // Clear session cookie with proper options
    // Expire immediately using the same cookie scope and security attributes as login.
    event.cookies.set('session', '', sessionCookieOptions(event.url, env.HTTP_MODE, true));

    return jsonResponse(undefined, 'Logout successful');
  });
};
