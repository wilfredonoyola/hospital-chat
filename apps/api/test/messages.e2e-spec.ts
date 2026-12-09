import {
  createDepartment,
  createStaff,
  createTestApp,
  loginStaff,
  resetDatabase,
  TestContext,
} from './helpers';

describe('Messages (e2e)', () => {
  let ctx: TestContext;
  let emergency: string;
  let icu: string;
  let ana: string;
  let carla: string;
  let luis: string;

  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
  const channel = (departmentId: string) => `/departments/${departmentId}/messages`;

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  beforeEach(async () => {
    await resetDatabase(ctx.db);
    emergency = await createDepartment(ctx.db, 'Emergency');
    icu = await createDepartment(ctx.db, 'ICU');
    await createStaff(ctx.db, { code: 'ENF001', pin: '2580', departmentIds: [emergency] });
    await createStaff(ctx.db, {
      code: 'SUP001',
      pin: '7391',
      role: 'SUPERVISOR',
      departmentIds: [emergency],
    });
    await createStaff(ctx.db, { code: 'ENF002', pin: '4826', departmentIds: [icu] });
    [ana, carla, luis] = await Promise.all([
      loginStaff(ctx, 'ENF001', '2580'),
      loginStaff(ctx, 'SUP001', '7391'),
      loginStaff(ctx, 'ENF002', '4826'),
    ]);
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  it('criterion 1: a member sends a message and sees it with their name and role', async () => {
    const sent = await ctx
      .http()
      .post(channel(emergency))
      .set(auth(ana))
      .send({ body: '  Bed 4 requests pain relief  ' })
      .expect(201);

    expect(sent.body).toMatchObject({
      departmentId: emergency,
      body: 'Bed 4 requests pain relief',
      priority: 'NORMAL',
    });

    const list = await ctx.http().get(channel(emergency)).set(auth(carla)).expect(200);
    expect((list.body as { items: unknown[] }).items).toEqual([
      expect.objectContaining({
        id: (sent.body as { id: string }).id,
        body: 'Bed 4 requests pain relief',
        author: expect.objectContaining({ fullName: 'Person ENF001', role: 'STAFF' }),
      }),
    ]);
  });

  it('criterion 2: the curious employee cannot read or write in another department', async () => {
    await ctx.http().post(channel(emergency)).set(auth(ana)).send({ body: 'clinical data' });

    const read = await ctx.http().get(channel(emergency)).set(auth(luis)).expect(403);
    await ctx.http().post(channel(emergency)).set(auth(luis)).send({ body: 'hello' }).expect(403);

    expect(JSON.stringify(read.body)).not.toMatch(/clinical data/);
  });

  it('criterion 2: a nonexistent department responds like a foreign one (does not reveal whether it exists)', async () => {
    const missing = await ctx
      .http()
      .get(channel('00000000-0000-4000-8000-000000000000'))
      .set(auth(ana))
      .expect(403);
    const foreign = await ctx.http().get(channel(icu)).set(auth(ana)).expect(403);

    expect(missing.body).toEqual(foreign.body);
  });

  it('criterion 3: a deactivated department accepts no reads or writes', async () => {
    await ctx.db.query('UPDATE departments SET is_active = false WHERE id = $1', [emergency]);

    await ctx.http().get(channel(emergency)).set(auth(ana)).expect(403);
    await ctx.http().post(channel(emergency)).set(auth(ana)).send({ body: 'hello' }).expect(403);
  });

  it('criterion 4: STAFF cannot send urgent messages; SUPERVISOR can', async () => {
    const denied = await ctx
      .http()
      .post(channel(emergency))
      .set(auth(ana))
      .send({ body: 'Code blue', priority: 'URGENT' })
      .expect(403);
    expect(denied.body).toMatchObject({
      message: 'Only a supervisor can send urgent messages',
    });

    await ctx
      .http()
      .post(channel(emergency))
      .set(auth(carla))
      .send({ body: 'Code blue in room 3', priority: 'URGENT' })
      .expect(201);
  });

  it('criterion 5: newest to oldest, honoring limit', async () => {
    for (const body of ['one', 'two', 'three']) {
      await ctx.http().post(channel(emergency)).set(auth(ana)).send({ body }).expect(201);
    }

    const response = await ctx
      .http()
      .get(`${channel(emergency)}?limit=2`)
      .set(auth(ana))
      .expect(200);

    expect((response.body as { items: Array<{ body: string }> }).items.map((m) => m.body)).toEqual([
      'three',
      'two',
    ]);
  });

  it.each([
    ['empty text', { body: '   ' }],
    ['nonexistent priority', { body: 'hello', priority: 'CRITICAL' }],
    ['extra field', { body: 'hello', authorId: '00000000-0000-4000-8000-000000000000' }],
    ['text that is not a string', { body: 123 }],
  ])('responds 400 with %s', async (_case, payload) => {
    await ctx.http().post(channel(emergency)).set(auth(ana)).send(payload).expect(400);
  });

  it('the author comes from the token, not the body: nobody writes on behalf of someone else', async () => {
    const response = await ctx
      .http()
      .post(channel(emergency))
      .set(auth(ana))
      .send({ body: 'hello' })
      .expect(201);

    const [{ staff_code }] = await ctx.db.query<Array<{ staff_code: string }>>(
      'SELECT u.staff_code FROM messages m JOIN users u ON u.id = m.author_id WHERE m.id = $1',
      [(response.body as { id: string }).id],
    );
    expect(staff_code).toBe('ENF001');
  });

  it('out-of-range limit responds 400', async () => {
    await ctx
      .http()
      .get(`${channel(emergency)}?limit=500`)
      .set(auth(ana))
      .expect(400);
  });

  it('criterion 6: the database rejects an empty message even if inserted via SQL', async () => {
    const [{ id }] = await ctx.db.query<Array<{ id: string }>>(
      `SELECT id FROM users WHERE staff_code = 'ENF001'`,
    );

    await expect(
      ctx.db.query(`INSERT INTO messages (department_id, author_id, body) VALUES ($1, $2, '  ')`, [
        emergency,
        id,
      ]),
    ).rejects.toMatchObject({ driverError: { constraint: 'messages_body_length' } });
  });

  describe('cursor pagination (phase 5b)', () => {
    type Page = { items: Array<{ body: string }>; nextCursor: string | null };
    const read = async (query: string) =>
      (
        await ctx
          .http()
          .get(`${channel(emergency)}${query}`)
          .set(auth(ana))
          .expect(200)
      ).body as Page;

    it('walks the channel backwards without repeating or skipping, even when new messages arrive', async () => {
      for (let i = 1; i <= 7; i++) {
        await ctx
          .http()
          .post(channel(emergency))
          .set(auth(ana))
          .send({ body: `m${i}` });
      }

      const first = await read('?limit=3');
      // A new message arrives while the user paginates: with OFFSET, "m4" would repeat.
      await ctx.http().post(channel(emergency)).set(auth(carla)).send({ body: 'new' });
      const second = await read(`?limit=3&before=${first.nextCursor}`);
      const third = await read(`?limit=3&before=${second.nextCursor}`);

      expect(first.items.map((m) => m.body)).toEqual(['m7', 'm6', 'm5']);
      expect(second.items.map((m) => m.body)).toEqual(['m4', 'm3', 'm2']);
      expect(third.items.map((m) => m.body)).toEqual(['m1']);
      expect(third.nextCursor).toBeNull();
    });

    it('with no more messages, nextCursor is null', async () => {
      await ctx.http().post(channel(emergency)).set(auth(ana)).send({ body: 'only one' });

      expect(await read('?limit=5')).toMatchObject({ nextCursor: null });
    });

    it('an invalid cursor responds 400', async () => {
      await ctx
        .http()
        .get(`${channel(emergency)}?before=this-is-not-a-cursor`)
        .set(auth(ana))
        .expect(400);
    });
  });
});
