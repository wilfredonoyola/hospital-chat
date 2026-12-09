import { join } from 'node:path';
import type { DataSourceOptions } from 'typeorm';

export interface DatabaseLimits {
  /** Pool connection cap per API instance. */
  poolMax: number;
  /** A query that takes longer is cancelled on the server (it does not hold the connection). */
  statementTimeoutMs: number;
}

const DEFAULT_LIMITS: DatabaseLimits = { poolMax: 10, statementTimeoutMs: 5000 };

/**
 * Options shared by the app (TypeOrmModule) and the migrations CLI
 * (data-source.ts), so both see exactly the same entities.
 *
 * `synchronize` is always off: the schema only changes through migrations
 * reviewed in a Pull Request.
 */
export function buildTypeOrmOptions(
  databaseUrl: string,
  limits: DatabaseLimits = DEFAULT_LIMITS,
): DataSourceOptions {
  return {
    type: 'postgres',
    url: databaseUrl,
    entities: [join(__dirname, '..', '**', '*.entity.{ts,js}')],
    migrations: [join(__dirname, 'migrations', '*.{ts,js}')],
    synchronize: false,
    migrationsRun: false,
    // Each migration in its own transaction: allows non-transactional migrations
    // (CREATE INDEX CONCURRENTLY) and a failure does not revert the previous ones.
    migrationsTransactionMode: 'each',
    extra: {
      max: limits.poolMax,
      statement_timeout: limits.statementTimeoutMs,
      // Waiting for a free connection cannot be infinite either.
      connectionTimeoutMillis: limits.statementTimeoutMs,
    },
  };
}
