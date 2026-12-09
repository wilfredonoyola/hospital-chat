import { buildTypeOrmOptions } from './typeorm.options';

describe('buildTypeOrmOptions', () => {
  const options = buildTypeOrmOptions('postgres://user:pass@localhost:5432/db');

  // If someone turns on synchronize "to try something", TypeORM could drop
  // columns in production. This test stops it in the PR.
  it('never synchronizes the schema or runs migrations on startup', () => {
    expect(options.synchronize).toBe(false);
    expect(options.migrationsRun).toBe(false);
  });

  it('limits the pool and query time, and runs each migration in its own transaction', () => {
    const limited = buildTypeOrmOptions('postgres://u:p@localhost/db', {
      poolMax: 4,
      statementTimeoutMs: 1500,
    });

    expect(limited.extra).toMatchObject({ max: 4, statement_timeout: 1500 });
    expect(limited.migrationsTransactionMode).toBe('each');
  });

  it('finds entities and migrations in both .ts (CLI) and .js (build)', () => {
    expect(options.entities).toEqual([expect.stringMatching(/\*\.entity\.\{ts,js\}$/)]);
    expect(options.migrations).toEqual([expect.stringMatching(/migrations[/\\]\*\.\{ts,js\}$/)]);
  });
});
