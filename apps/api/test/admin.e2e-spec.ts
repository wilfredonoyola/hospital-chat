import {
  createAdmin,
  createDepartment,
  createTestApp,
  loginAdmin,
  loginStaff,
  resetDatabase,
  TestContext,
} from './helpers';

const ADMIN = { email: 'admin@hospital.test', password: 'long-test-password' };

describe('Administration (e2e)', () => {
  let ctx: TestContext;
  let adminId: string;
  let adminToken: string;
  let emergenciasId: string;
  let uciId: string;

  const asAdmin = () => ({ Authorization: `Bearer ${adminToken}` });
  const newStaff = (overrides: Record<string, unknown> = {}) => ({
    fullName: 'Ana Martínez',
    role: 'STAFF',
    staffCode: 'enf001',
    pin: '2580',
    departmentIds: [emergenciasId],
    ...overrides,
  });

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  beforeEach(async () => {
    await resetDatabase(ctx.db);
    emergenciasId = await createDepartment(ctx.db, 'Emergency');
    uciId = await createDepartment(ctx.db, 'ICU');
    adminId = await createAdmin(ctx.db, ADMIN.email, ADMIN.password);
    adminToken = await loginAdmin(ctx, ADMIN.email, ADMIN.password);
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  describe('staff', () => {
    it('creates a person with their departments who can sign in with their PIN', async () => {
      const response = await ctx
        .http()
        .post('/admin/users')
        .set(asAdmin())
        .send(newStaff({ departmentIds: [emergenciasId, uciId] }))
        .expect(201);

      expect(response.body).toMatchObject({
        fullName: 'Ana Martínez',
        role: 'STAFF',
        staffCode: 'ENF001',
        isActive: true,
        departments: [
          { id: emergenciasId, name: 'Emergency' },
          { id: uciId, name: 'ICU' },
        ],
      });
      expect(JSON.stringify(response.body)).not.toMatch(/pin|hash/i);
      await loginStaff(ctx, 'ENF001', '2580');
    });

    it('criterion 7: an ADMIN cannot be created through the API', async () => {
      const response = await ctx
        .http()
        .post('/admin/users')
        .set(asAdmin())
        .send(newStaff({ role: 'ADMIN' }))
        .expect(400);

      expect(JSON.stringify(response.body)).toMatch(/SUPERVISOR or STAFF/);
    });

    it('criterion 7: rejects fields not in the DTO (mass assignment)', async () => {
      await ctx
        .http()
        .post('/admin/users')
        .set(asAdmin())
        .send(newStaff({ isAdmin: true }))
        .expect(400);
      await ctx
        .http()
        .post('/admin/users')
        .set(asAdmin())
        .send(newStaff({ email: 'intruder@hospital.test' }))
        .expect(400);
    });

    it.each(['1234', '0000', '12'])('rejects the weak PIN %s', async (pin) => {
      await ctx.http().post('/admin/users').set(asAdmin()).send(newStaff({ pin })).expect(400);
    });

    it('criterion 8: duplicate code responds 409', async () => {
      await ctx.http().post('/admin/users').set(asAdmin()).send(newStaff()).expect(201);

      const response = await ctx
        .http()
        .post('/admin/users')
        .set(asAdmin())
        .send(newStaff({ fullName: 'Another person', staffCode: 'ENF001' }))
        .expect(409);

      expect(response.body).toMatchObject({ message: 'A person with that code already exists' });
    });

    it('criterion 8: nonexistent department responds 400 and leaves nothing half-done', async () => {
      const response = await ctx
        .http()
        .post('/admin/users')
        .set(asAdmin())
        .send(newStaff({ departmentIds: ['00000000-0000-4000-8000-000000000000'] }))
        .expect(400);

      expect(response.body).toMatchObject({
        message: 'One of the given departments does not exist',
      });
      // The transaction rolled back: no user and no audit entry.
      const [{ users, logs }] = await ctx.db.query<Array<{ users: number; logs: number }>>(
        `SELECT (SELECT count(*)::int FROM users WHERE role <> 'ADMIN') AS users,
                (SELECT count(*)::int FROM audit_logs) AS logs`,
      );
      expect({ users, logs }).toEqual({ users: 0, logs: 0 });
    });

    it('criterion 6: deactivating someone cuts their session instantly', async () => {
      const { body } = await ctx.http().post('/admin/users').set(asAdmin()).send(newStaff());
      const staffToken = await loginStaff(ctx, 'ENF001', '2580');

      await ctx
        .http()
        .patch(`/admin/users/${(body as { id: string }).id}`)
        .set(asAdmin())
        .send({ isActive: false })
        .expect(200);

      await ctx.http().get('/auth/me').set('Authorization', `Bearer ${staffToken}`).expect(401);
    });

    it('criterion 6: resetting the PIN unlocks the account and closes its sessions', async () => {
      const { body } = await ctx.http().post('/admin/users').set(asAdmin()).send(newStaff());
      const userId = (body as { id: string }).id;
      const staffToken = await loginStaff(ctx, 'ENF001', '2580');
      await ctx.db.query(
        `UPDATE users SET locked_until = now() + interval '10 minutes', failed_login_attempts = 3
          WHERE id = $1`,
        [userId],
      );

      await ctx
        .http()
        .post(`/admin/users/${userId}/reset-pin`)
        .set(asAdmin())
        .send({ pin: '7391' })
        .expect(204);

      await ctx.http().get('/auth/me').set('Authorization', `Bearer ${staffToken}`).expect(401);
      await loginStaff(ctx, 'ENF001', '7391');
    });

    it('changes the role and replaces the departments', async () => {
      const { body } = await ctx.http().post('/admin/users').set(asAdmin()).send(newStaff());

      const response = await ctx
        .http()
        .patch(`/admin/users/${(body as { id: string }).id}`)
        .set(asAdmin())
        .send({ role: 'SUPERVISOR', departmentIds: [uciId] })
        .expect(200);

      expect(response.body).toMatchObject({
        role: 'SUPERVISOR',
        departments: [{ id: uciId, name: 'ICU' }],
      });
    });

    it('does not allow managing an administrator through the API', async () => {
      await ctx
        .http()
        .patch(`/admin/users/${adminId}`)
        .set(asAdmin())
        .send({ isActive: false })
        .expect(404);
      await ctx
        .http()
        .post(`/admin/users/${adminId}/reset-pin`)
        .set(asAdmin())
        .send({ pin: '7391' })
        .expect(404);
    });

    it('a malformed id responds 400, not 500', async () => {
      await ctx.http().patch('/admin/users/not-a-uuid').set(asAdmin()).send({}).expect(400);
    });

    it('the list includes no administrators or hashes', async () => {
      await ctx.http().post('/admin/users').set(asAdmin()).send(newStaff());

      const response = await ctx.http().get('/admin/users').set(asAdmin()).expect(200);

      expect(response.body).toHaveLength(1);
      expect(JSON.stringify(response.body)).not.toMatch(/hash|admin@/i);
    });
  });

  describe('departments', () => {
    it('creates, renames and deactivates a department', async () => {
      const created = await ctx
        .http()
        .post('/admin/departments')
        .set(asAdmin())
        .send({ name: '  Pharmacy  ', description: 'Medications' })
        .expect(201);
      const id = (created.body as { id: string }).id;
      expect(created.body).toMatchObject({ name: 'Pharmacy', isActive: true });

      const updated = await ctx
        .http()
        .patch(`/admin/departments/${id}`)
        .set(asAdmin())
        .send({ name: 'Central pharmacy', isActive: false })
        .expect(200);
      expect(updated.body).toMatchObject({ name: 'Central pharmacy', isActive: false });
    });

    it('criterion 8: case-insensitive duplicate name responds 409', async () => {
      const response = await ctx
        .http()
        .post('/admin/departments')
        .set(asAdmin())
        .send({ name: 'emergency' })
        .expect(409);

      expect(response.body).toMatchObject({
        message: 'A department with that name already exists',
      });
    });
  });

  describe('audit', () => {
    it('criterion 11: records each action with actor and IP, without the PIN', async () => {
      const { body } = await ctx.http().post('/admin/users').set(asAdmin()).send(newStaff());
      const userId = (body as { id: string }).id;
      await ctx
        .http()
        .post(`/admin/users/${userId}/reset-pin`)
        .set(asAdmin())
        .send({ pin: '7391' });
      await ctx.http().patch(`/admin/users/${userId}`).set(asAdmin()).send({ fullName: 'Ana M.' });

      const response = await ctx.http().get('/admin/audit-logs').set(asAdmin()).expect(200);
      const logs = response.body as Array<Record<string, unknown>>;

      expect(logs.map((log) => log.action)).toEqual([
        'user.updated',
        'user.pin_reset',
        'user.created',
      ]);
      expect(logs.every((log) => log.actorId === adminId && log.entityId === userId)).toBe(true);
      expect(logs[0]).toMatchObject({
        metadata: { fullName: { from: 'Ana Martínez', to: 'Ana M.' } },
      });
      expect(logs.every((log) => typeof log.ip === 'string')).toBe(true);
      expect(JSON.stringify(logs)).not.toMatch(/2580|7391|argon2/);
    });

    it('a change with no differences does not pollute the audit log', async () => {
      const { body } = await ctx.http().post('/admin/users').set(asAdmin()).send(newStaff());

      await ctx
        .http()
        .patch(`/admin/users/${(body as { id: string }).id}`)
        .set(asAdmin())
        .send({ fullName: 'Ana Martínez', departmentIds: [emergenciasId] })
        .expect(200);

      const [{ count }] = await ctx.db.query<Array<{ count: number }>>(
        'SELECT count(*)::int AS count FROM audit_logs',
      );
      expect(count).toBe(1);
    });
  });
});
