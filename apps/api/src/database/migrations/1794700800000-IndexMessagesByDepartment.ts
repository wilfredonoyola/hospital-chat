import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Index for reading a department channel: filters by department_id and is
 * already sorted the way the query asks (created_at DESC, id DESC), so Postgres
 * reads only the page rows instead of scanning and sorting the department.
 * Before/after measurement: docs/performance/phase-5-message-index.md
 *
 * CONCURRENTLY: does not block writes while building (in production the
 * table keeps receiving messages). It cannot run inside a transaction,
 * hence transaction = false.
 */
export class IndexMessagesByDepartment1794700800000 implements MigrationInterface {
  name = 'IndexMessagesByDepartment1794700800000';
  transaction = false as const;

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE INDEX CONCURRENTLY IF NOT EXISTS messages_department_created_idx
         ON messages (department_id, created_at DESC, id DESC)`,
    );
  }

  /**
   * No CONCURRENTLY: TypeORM always wraps the revert in a transaction
   * (it ignores transaction = false when reverting) and DROP INDEX CONCURRENTLY
   * cannot run inside one. Dropping an index is almost instant; the lock is
   * brief. If the table were under heavy load, revert by hand with
   * DROP INDEX CONCURRENTLY and delete the row from the migrations table.
   */
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS messages_department_created_idx`);
  }
}
