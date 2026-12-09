import type { TestContext } from './helpers';

/**
 * Separate file: it needs a low statement_timeout, and the configuration is
 * validated when AppModule loads (like the rate limit test).
 */
describe('statement_timeout (e2e)', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    process.env.DB_STATEMENT_TIMEOUT_MS = '200';
    const { createTestApp } = await import('./helpers');
    ctx = await createTestApp();
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  it('a query over the limit is cancelled in the database instead of holding the connection', async () => {
    const started = Date.now();

    await expect(ctx.db.query('SELECT pg_sleep(2)')).rejects.toMatchObject({
      driverError: { code: '57014' },
    });
    expect(Date.now() - started).toBeLessThan(1500);
  });

  it('the connection is free for the next request', async () => {
    await ctx.http().get('/health').expect(200);
  });
});
