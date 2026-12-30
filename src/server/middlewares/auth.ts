import { env } from '#lib/config/env.server';
import type { Handle } from '@sveltejs/kit/hooks';
import { redirect } from '@sveltejs/kit';
import { errorResponse } from './cors';
import { AppError, Status } from '#server/exceptions/AppError';
import { validateSession, getUsersCount } from '#server/services/authService';

const PUBLIC_ROUTES = new Set([
  '/api/auth',
  '/api/auth/register',
  '/api/health',
  '/api/config/branding'
]);

// Decide on the matched route: the raw URL can be encoded or locale-prefixed and still reach /api.
function requiresAuth(routeId: string | null): boolean {
  if (env.DISABLE_AUTH || !routeId?.startsWith('/api/')) {
    return false;
  }

  return !PUBLIC_ROUTES.has(routeId);
}

// Checked here because a client can skip the layout's load and request only a page's data.
function requiresPageAuth(routeId: string | null): boolean {
  return !env.DISABLE_AUTH && !!routeId?.startsWith('/(app)/');
}

export const handleAuth: Handle = async ({ event, resolve }) => {
  if (requiresPageAuth(event.route.id)) {
    const token = event.cookies.get('session');
    const session = token ? await validateSession(token).catch(() => null) : null;
    if (!session?.user) {
      redirect(307, '/login');
    }
    event.locals.user = session.user;
    return resolve(event);
  }

  if (!requiresAuth(event.route.id)) {
    return resolve(event);
  }

  const usersStatus = await getUsersCount();
  if (!usersStatus.hasUsers) {
    return errorResponse(
      'No users found. Please create a user account first.',
      Status.BAD_REQUEST,
      event.request
    );
  }

  const authHeader = event.request.headers.get('Authorization');
  const sessionToken = authHeader?.replace('Bearer ', '') || event.cookies.get('session');

  if (!sessionToken) {
    return errorResponse(
      'Session token is required. Please login first.',
      Status.UNAUTHORIZED,
      event.request
    );
  }

  try {
    const { user } = await validateSession(sessionToken);

    if (!user) {
      return errorResponse(
        'Invalid or expired session. Please login again.',
        Status.UNAUTHORIZED,
        event.request
      );
    }

    event.locals.user = user;
  } catch (error) {
    const isAppError = error instanceof AppError;

    return errorResponse(
      isAppError ? error.message : 'Authentication failed',
      isAppError ? error.status : Status.INTERNAL_SERVER_ERROR,
      event.request,
      error as Error
    );
  }

  return resolve(event);
};
