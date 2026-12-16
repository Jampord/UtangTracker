import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import * as schema from '@/db/schema';
import type { Db } from '@/db/types';

export async function createTestDb(): Promise<Db> {
  const client = new PGlite();
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: 'drizzle' });
  return db as unknown as Db;
}

export async function createTestUser(
  db: Db,
  overrides: { name?: string; email?: string } = {},
): Promise<{ id: string; name: string; email: string }> {
  const id = crypto.randomUUID();
  const name = overrides.name ?? 'Test User';
  const email = overrides.email ?? `user-${id}@test.local`;
  await db.insert(schema.user).values({ id, name, email });
  return { id, name, email };
}
