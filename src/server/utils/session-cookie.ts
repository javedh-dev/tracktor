const SESSION_MAX_AGE = 60 * 60 * 24 * 30;

// Not derived from the request URL: adapter-node reports https unless ORIGIN or PROTOCOL_HEADER is set.
export function sessionCookieOptions(httpMode: string, logout = false) {
  return {
    path: '/',
    httpOnly: true,
    secure: httpMode === 'https',
    sameSite: 'lax' as const,
    maxAge: logout ? 0 : SESSION_MAX_AGE
  };
}
