import type { TestContext } from './helpers';

/**
 * Separate file: it needs a low limit and the configuration is validated once
 * when AppModule loads. Jest isolates modules per file, so the limit is set
 * here before importing the app.
 */
describe('criterion 5: login rate limit (e2e)', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    process.env.LOGIN_RATE_LIMIT_PER_MINUTE = '3';
    const { createTestApp } = await import('./helpers');
    ctx = await createTestApp();
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  it('responds 429 when exceeding the per-IP limit; each login endpoint has its own counter', async () => {
    const attempt = () =>
      ctx.http().post('/auth/staff/login').send({ staffCode: 'ENF001', pin: '9999' });

    for (let i = 0; i < 3; i++) await attempt().expect(401);
    await attempt().expect(429);
    await ctx
      .http()
      .post('/auth/admin/login')
      .send({ email: 'admin@hospital.test', password: 'x' })
      .expect(401);
  });

  it('does not limit the rest of the API', async () => {
    for (let i = 0; i < 5; i++) await ctx.http().get('/health').expect(200);
  });
});
