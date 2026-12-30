import { expect, it, vi } from 'vitest';
import { createClient } from '@libsql/client';
import { drizzle } from 'drizzle-orm/libsql';
import * as schema from '#server/db/schema';
import { readFile } from 'node:fs/promises';

const state = vi.hoisted(() => ({ db: undefined as any }));
vi.mock('#server/db/index', () => ({
  get db() {
    return state.db;
  }
}));
import {
  createUser,
  loginUser,
  updateUserProfile,
  validateSession
} from '#server/services/authService';

it('logs out every other session when the password changes', async () => {
  const client = createClient({ url: ':memory:' });
  await client.executeMultiple(
    await readFile('src/server/db/migrations/20251213112213_add_user_auth.sql', 'utf8')
  );
  state.db = drizzle(client, { schema, casing: 'snake_case' });

  const { userId } = await createUser('owner', 'old-password');
  const current = (await loginUser('owner', 'old-password')).sessionToken;
  const other = (await loginUser('owner', 'old-password')).sessionToken;

  await updateUserProfile(userId, { username: 'renamed' }, current);
  expect((await validateSession(other)).user).not.toBeNull();

  await updateUserProfile(
    userId,
    { currentPassword: 'old-password', newPassword: 'new-password' },
    current
  );
  expect((await validateSession(other)).user).toBeNull();
  expect((await validateSession(current)).user).not.toBeNull();
  client.close();
});
