import { existsSync } from 'node:fs';
import { DataSource } from 'typeorm';
import { validateEnv } from '../config/env';
import { buildTypeOrmOptions } from './typeorm.options';

// Entry point for the TypeORM CLI (migrations). The app does not use it.
if (existsSync('.env')) {
  process.loadEnvFile('.env');
}

const env = validateEnv(process.env);

// No statement_timeout: a migration (e.g. creating an index on a large table)
// can take minutes and must not be cancelled halfway. The 5 s limit is for
// app requests, not maintenance operations.
export default new DataSource(
  buildTypeOrmOptions(env.DATABASE_URL, { poolMax: 2, statementTimeoutMs: 0 }),
);
