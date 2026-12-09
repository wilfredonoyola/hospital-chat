import {
  createDepartment,
  createStaff,
  createTestApp,
  resetDatabase,
  TestContext,
} from './helpers';

/** Rules that live in the database: enforced even if the code has a bug. */
describe('Database constraints and migrations (e2e)', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  describe('criterion 9: each role has exactly its own credential', () => {
    it.each([
      [
        'an admin with a PIN',
        `INSERT INTO users (full_name, role, email, password_hash, staff_code, pin_hash)
         VALUES ('X', 'ADMIN', 'x@h.test', 'hash', 'ADM001', 'hash')`,
      ],
      [
        'an admin without a password',
        `INSERT INTO users (full_name, role, email) VALUES ('X', 'ADMIN', 'x@h.test')`,
      ],
      [
        'staff with email and password',
        `INSERT INTO users (full_name, role, email, password_hash)
         VALUES ('X', 'STAFF', 'x@h.test', 'hash')`,
      ],
      [
        'staff without a PIN',
        `INSERT INTO users (full_name, role, staff_code) VALUES ('X', 'STAFF', 'ENF009')`,
      ],
    ])('rejects %s', async (_case, sql) => {
      await expect(ctx.db.query(sql)).rejects.toMatchObject({
        driverError: { constraint: 'users_credentials_match_role' },
      });
    });

    it('rejects a code with lowercase letters or symbols', async () => {
      await expect(
        ctx.db.query(
          `INSERT INTO users (full_name, role, staff_code, pin_hash) VALUES ('X', 'STAFF', 'enf-1', 'h')`,
        ),
      ).rejects.toMatchObject({ driverError: { constraint: 'users_staff_code_format' } });
    });

    it('rejects an email with uppercase letters (avoids case duplicates)', async () => {
      await expect(
        ctx.db.query(
          `INSERT INTO users (full_name, role, email, password_hash) VALUES ('X', 'ADMIN', 'A@h.test', 'h')`,
        ),
      ).rejects.toMatchObject({ driverError: { constraint: 'users_email_lowercase' } });
    });
  });

  it('all migrations revert in order and apply again', async () => {
    await resetDatabase(ctx.db);
    const userTables = () =>
      ctx.db
        .query<Array<{ table_name: string }>>(
          `SELECT table_name FROM information_schema.tables
            WHERE table_schema = 'public' AND table_name <> 'migrations' ORDER BY table_name`,
        )
        .then((rows) => rows.map((row) => row.table_name));

    for (let i = 0; i < ctx.db.migrations.length; i++) {
      // Same as the CLI (migrationsTransactionMode: 'each').
      await ctx.db.undoLastMigration({ transaction: 'each' });
    }
    expect(await userTables()).toEqual([]);

    await ctx.db.runMigrations();
    expect(await userTables()).toEqual([
      'audit_logs',
      'department_members',
      'departments',
      'messages',
      'users',
    ]);
  });

  it('reading the channel uses the index: no table scan or sort', async () => {
    // With an empty table the planner picks anything: volume is needed.
    await resetDatabase(ctx.db);
    const departmentId = await createDepartment(ctx.db, 'Emergency');
    const otherId = await createDepartment(ctx.db, 'ICU');
    const authorId = await createStaff(ctx.db, { code: 'ENF001', pin: '2580' });
    await ctx.db.query(
      `INSERT INTO messages (department_id, author_id, body, created_at)
       SELECT CASE WHEN g % 2 = 0 THEN $1::uuid ELSE $2::uuid END, $3, 'm' || g,
              now() - g * interval '1 second'
         FROM generate_series(1, 20000) g`,
      [departmentId, otherId, authorId],
    );
    await ctx.db.query('ANALYZE messages');

    const [{ 'QUERY PLAN': plan }] = await ctx.db.query<Array<{ 'QUERY PLAN': unknown }>>(
      `EXPLAIN (FORMAT JSON)
       SELECT id FROM messages
        WHERE department_id = $1
        ORDER BY created_at DESC, id DESC LIMIT 51`,
      [departmentId],
    );
    const text = JSON.stringify(plan);

    expect(text).toContain('messages_department_created_idx');
    expect(text).not.toContain('"Node Type":"Sort"');
  });
});
