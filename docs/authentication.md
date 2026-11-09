# Authentication

Tracktor uses username/password authentication with session management for secure access.

## Features

- **Username/Password Authentication**: Secure login credentials
- **Session Management**: HTTP-only secure session cookies
- **User Registration**: First time account creation through web interface
- **Password Hashing**: Bcrypt-based password security
- **Session Expiration**: Automatic expiration after 30 days of inactivity

## Creating User Accounts

Registration is available only until the first account exists. The API enforces
this restriction with an atomic database insert; hiding the registration page is
not the security boundary. Concurrent setup requests cannot create a second user.
Existing accounts are not deleted or altered by this restriction.

### Local account recovery

Do not reopen public registration on an initialized instance. To recover the owner
account, stop Tracktor, make a backup of the SQLite database, and update that user's
`password_hash` locally with a bcrypt hash generated using the application's
installed `bcrypt` package. Remove that user's rows from `sessions`, then restart
Tracktor and sign in. Keep the database and password hash private. This preserves
the owner's user ID and vehicle data without exposing a public setup window.

If reinitialization is required, create a separate instance with a new empty data
directory, restrict it to localhost, create the owner account, and then restore
the vehicle data through the supported import flow. Preserve the original data
directory until recovery is verified. There is intentionally no remote switch
that reopens registration while accounts exist.

### Web Interface

1. Navigate to the login page
2. If no users exist, a registration form will be displayed
3. Enter username and password
4. Click "Create Account"
   ˝

## API Endpoints

### Login

```http
POST /api/auth
Content-Type: application/json

{
  "username": "your_username",
  "password": "your_password"
}
```

### Logout

```http
DELETE /api/auth
```

### Check Authentication Status

```http
GET /api/auth
```

## Session Management

Session cookies always use `HttpOnly`, `SameSite=Lax`, and path `/`. They use
`Secure` when the adapter request URL is HTTPS or `HTTP_MODE=https` is configured.
Local HTTP development uses a non-Secure cookie unless HTTPS mode is forced.
Login creates a new random token; logout invalidates its database session and
expires the cookie with matching scope and security attributes. The browser cookie
lasts 30 days. Database sessions renew for 30 days when fewer than 15 days remain;
an expired browser cookie still requires a new login.

Behind HTTPS termination, set `ORIGIN=https://tracktor.example` and
`HTTP_MODE=https`. Alternatively, configure adapter-node's `PROTOCOL_HEADER` and
`HOST_HEADER` only when a trusted proxy overwrites those headers and direct access
to the backend is blocked. Tracktor does not trust raw forwarded headers itself.
See the [adapter-node documentation](https://svelte.dev/docs/kit/adapter-node#Environment-variables).
An HTTPS session cookie cannot be used through a plain HTTP access path.

- Sessions stored in database and linked to user accounts
- HTTP-only secure cookies (in production)
- Automatic session refresh when approaching expiration
- Sessions invalidated on logout

## Security

### Login attempt limits

The login endpoint reserves attempts before checking passwords, including concurrent
requests. After five attempts for one username or 30 attempts from one address,
further requests receive a generic HTTP 429 response with `Retry-After`. Backoff
grows from one second to a maximum of 60 seconds; counters expire after 15 minutes.
A successful login clears the username counter but retains the IP counter to resist
password spraying. Unknown and existing usernames share the same limit policy.

Counters are process-local and reset on restart. They are bounded to 10,000 entries;
new keys are temporarily rejected when full instead of evicting active lockouts.
For multiple instances, add a shared rate limiter at the reverse proxy. A persistent
distributed backend is not included in this change.

The address comes from adapter-node's `getClientAddress()`. Behind a trusted proxy,
configure `ADDRESS_HEADER` and `XFF_DEPTH` for the actual proxy chain, overwrite the
forwarded address header, and block direct backend access. Do not trust arbitrary
client-supplied forwarding headers. See the
[adapter-node documentation](https://svelte.dev/docs/kit/adapter-node#Environment-variables).

- **Password Hashing**: Bcrypt with salt rounds
- **Session Tokens**: Cryptographically secure tokens
- **Automatic Cleanup**: Expired sessions removed automatically
- **CSRF Protection**: Built-in session cookie protection

## Configuration

**Environment Variable**: `TRACKTOR_DISABLE_AUTH`

- Set to `true` to disable authentication (not recommended for production)
- Default: `false`

## Troubleshooting

**Login Issues**:

- Verify user account exists
- Confirm username and password are correct
- Clear browser cookies if experiencing session issues

### Session Expired

- Sessions expire after 30 days of inactivity
- Simply log in again to create a new session

### API Access Issues

- Ensure you're including session cookies in your API requests
- Check that your session hasn't expired
- Verify the API endpoint URLs are correct

## Fleet accounts

Existing accounts retain administrator access when fleet permissions are installed.
New managed accounts default to the `driver` role. Only the first local account can
be registered publicly; later accounts are created by an administrator.
Administrators can deactivate accounts, reset local passwords, and assign vehicles.
A disabled account cannot log in, and its existing sessions are invalidated.
The final active administrator cannot be disabled or demoted.

Schema changes use additive migrations. Historical Drizzle snapshots predate some
applied migrations; `scripts/generate-schema-migration.mjs <baseline-ref> <name>`
generates a narrow schema diff against the baseline source without rewriting history.
Back up the SQLite database and uploads before upgrading. Database rollback requires
restoring that backup together with the matching application version.
