import { requireLocalAuth } from './oidcClient';
import { credentialsSchema, usernameSchema, passwordSchema } from '#lib/domain/auth';
import bcrypt from 'bcrypt';
import { AppError } from '../exceptions/AppError';
import { Status } from '../exceptions/AppError';
import * as schema from '../db/schema/index';
import { db } from '../db/index';
import { eq, sql } from 'drizzle-orm';
import {
  generateSessionToken,
  createSession,
  validateSessionToken,
  invalidateSession,
  type User
} from '../utils/session';
import { requireRecord } from './service-response.helper';

const BCRYPT_SALT_ROUNDS = 10;

async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_SALT_ROUNDS);
}

export const createUser = async (username: string, password: string) => {
  requireLocalAuth();
  if ((await getUsersCount()).hasUsers) {
    throw new AppError('Registration is closed after initial setup', Status.FORBIDDEN);
  }
  const data = credentialsSchema.parse({ username, password });
  const passwordHash = await hashPassword(data.password);
  const userId = crypto.randomUUID();

  // A single statement also closes the race between concurrent first-user requests.
  const result = await db.run(sql`
    INSERT INTO ${schema.usersTable} (id, username, password_hash, role)
    SELECT ${userId}, ${data.username}, ${passwordHash}, 'admin'
    WHERE NOT EXISTS (SELECT 1 FROM ${schema.usersTable})
  `);
  if (result.rowsAffected !== 1) {
    throw new AppError('Registration is closed after initial setup', Status.FORBIDDEN);
  }

  return { userId, username: data.username };
};

export const createOrUpdateUser = async (username: string, password: string): Promise<void> => {
  const existingUser = await db.query.usersTable.findFirst({
    where: (users, { eq }) => eq(users.username, username)
  });

  const passwordHash = await hashPassword(password);

  if (!existingUser) {
    const userId = crypto.randomUUID();

    await db.insert(schema.usersTable).values({
      id: userId,
      username: username,
      passwordHash,
      role: 'admin'
    });
  } else {
    await db
      .update(schema.usersTable)
      .set({ passwordHash })
      .where(eq(schema.usersTable.username, username));
  }
};

export const loginUser = async (username: string, password: string) => {
  requireLocalAuth();
  const user = requireRecord(
    await db.query.usersTable.findFirst({
      where: (users, { eq }) => eq(users.username, username)
    }),
    'Invalid username or password',
    Status.UNAUTHORIZED
  );

  const match = user.isActive && (await bcrypt.compare(password, user.passwordHash));
  if (!match) {
    throw new AppError('Invalid username or password', Status.UNAUTHORIZED);
  }

  const sessionToken = generateSessionToken();
  const session = await createSession(sessionToken, user.id);

  return {
    sessionToken,
    user: {
      id: user.id,
      username: user.username,
      role: user.role,
      isActive: user.isActive,
      hasLocalPassword: !!user.passwordHash
    }
  };
};

export const logoutUser = async (sessionId: string) => {
  await invalidateSession(sessionId);
  return undefined;
};

export const validateSession = async (sessionToken: string): Promise<{ user: User | null }> => {
  const result = await validateSessionToken(sessionToken);
  return { user: result.user };
};

export const getUsersCount = async () => {
  const [user] = await db.select({ id: schema.usersTable.id }).from(schema.usersTable).limit(1);
  return {
    count: user ? 1 : 0,
    hasUsers: !!user
  };
};

export const updateUserProfile = async (
  userId: string,
  data: { username?: string; currentPassword?: string; newPassword?: string }
) => {
  const user = requireRecord(
    await db.query.usersTable.findFirst({
      where: (users, { eq }) => eq(users.id, userId)
    }),
    'User not found'
  );

  const updates: { username?: string; passwordHash?: string } = {};

  // Handle username update
  if (data.username && data.username !== user.username) {
    const existingUser = await db.query.usersTable.findFirst({
      where: (users, { eq }) => eq(users.username, data.username!)
    });

    if (existingUser) {
      throw new AppError('Username already exists', Status.BAD_REQUEST);
    }

    updates.username = usernameSchema.parse(data.username);
  }

  // Handle password update
  if (data.newPassword) {
    requireLocalAuth();
    if (!user.passwordHash)
      throw new AppError(
        'This account has no local password. Use SSO or contact an administrator.',
        Status.FORBIDDEN
      );
    if (!data.currentPassword) {
      throw new AppError('Current password is required to change password', Status.BAD_REQUEST);
    }

    const match = await bcrypt.compare(data.currentPassword, user.passwordHash);
    if (!match) {
      throw new AppError('Current password is incorrect', Status.UNAUTHORIZED);
    }

    updates.passwordHash = await hashPassword(passwordSchema.parse(data.newPassword));
  }

  if (Object.keys(updates).length === 0) {
    return { id: user.id, username: user.username };
  }

  await db.update(schema.usersTable).set(updates).where(eq(schema.usersTable.id, userId));

  if (updates.passwordHash)
    await db.delete(schema.sessionsTable).where(eq(schema.sessionsTable.userId, userId));
  return { id: user.id, username: updates.username || user.username };
};
