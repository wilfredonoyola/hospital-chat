import { DataSource } from 'typeorm';
import { BASE_TEST_DATABASE_URL, testDatabaseUrlForWorker } from './test-database';

/**
 * Creates one test database per Jest worker (hospital_chat_test_1, _2, …).
 * This way e2e tests run in parallel without clashing: each file only empties
 * and fills its worker's database. Each test app applies migrations on
 * startup, so a new database gets ready on its own.
 */
export default async function globalSetup(globalConfig: { maxWorkers: number }): Promise<void> {
  const maintenance = new URL(BASE_TEST_DATABASE_URL);
  maintenance.pathname = '/postgres';
  const db = await new DataSource({ type: 'postgres', url: maintenance.toString() }).initialize();
  try {
    for (let worker = 1; worker <= globalConfig.maxWorkers; worker++) {
      const name = new URL(testDatabaseUrlForWorker(worker)).pathname.slice(1);
      const exists = await db.query<unknown[]>('SELECT 1 FROM pg_database WHERE datname = $1', [
        name,
      ]);
      if (exists.length === 0) {
        // The name comes from our own configuration, not from external input.
        await db.query(`CREATE DATABASE "${name}"`);
      }
    }
  } finally {
    await db.destroy();
  }
}
