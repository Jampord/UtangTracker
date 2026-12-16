import { attachDatabasePool } from '@vercel/functions';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { getEnv } from '@/env';
import * as schema from './schema';
import type { Db } from './types';

const pool = new Pool({ connectionString: getEnv().DATABASE_URL });
pool.on('error', (err) => console.error('pg pool error', err));
attachDatabasePool(pool);

export const db: Db = drizzle(pool, { schema });
