import { createTestApp, TestContext } from './helpers';

describe('GET /health (e2e, Postgres real)', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  it('responds 200 without a token with the database up', async () => {
    const response = await ctx.http().get('/health').expect(200);

    expect(response.body).toMatchObject({
      status: 'ok',
      info: { database: { status: 'up' } },
    });
  });

  it('applies helmet security headers', async () => {
    const response = await ctx.http().get('/health');

    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['strict-transport-security']).toBeDefined();
    expect(response.headers['x-powered-by']).toBeUndefined();
  });

  it('only allows CORS for configured origins', async () => {
    const allowed = await ctx.http().get('/health').set('Origin', 'http://localhost:3000');
    const blocked = await ctx.http().get('/health').set('Origin', 'https://malicious-site.example');

    expect(allowed.headers['access-control-allow-origin']).toBe('http://localhost:3000');
    expect(blocked.headers['access-control-allow-origin']).toBeUndefined();
  });
});

describe('Correlation ID (e2e)', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  it('every response carries X-Request-Id, errors included', async () => {
    const ok = await ctx.http().get('/health');
    const unauthorized = await ctx.http().get('/auth/me');

    expect(ok.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
    expect(unauthorized.status).toBe(401);
    expect(unauthorized.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
    expect(ok.headers['x-request-id']).not.toBe(unauthorized.headers['x-request-id']);
  });

  it('keeps the id sent by a proxy (Front Door) and discards an invalid one', async () => {
    const forwarded = await ctx.http().get('/health').set('X-Request-Id', 'front-door-abc12345');
    const invalid = await ctx.http().get('/health').set('X-Request-Id', 'not valid {}');

    expect(forwarded.headers['x-request-id']).toBe('front-door-abc12345');
    expect(invalid.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
  });
});
