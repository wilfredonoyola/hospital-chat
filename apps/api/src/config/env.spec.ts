import { validateEnv } from './env';

describe('validateEnv', () => {
  const base = {
    DATABASE_URL: 'postgres://user:pass@localhost:5432/db',
    JWT_SECRET: 'x'.repeat(32),
  };

  it('applies default values', () => {
    const env = validateEnv(base);

    expect(env.NODE_ENV).toBe('development');
    expect(env.PORT).toBe(3001);
    expect(env.CORS_ORIGINS).toEqual(['http://localhost:3000']);
    expect(env.JWT_TTL_SECONDS).toBe(1800);
    expect(env.LOGIN_MAX_ATTEMPTS).toBe(5);
    expect(env.TRUST_PROXY).toBe(0);
  });

  it('converts numbers and splits CORS origins', () => {
    const env = validateEnv({
      ...base,
      PORT: '8080',
      CORS_ORIGINS: 'https://a.example, https://b.example',
    });

    expect(env.PORT).toBe(8080);
    expect(env.CORS_ORIGINS).toEqual(['https://a.example', 'https://b.example']);
  });

  it('fails at startup if DATABASE_URL is missing or not Postgres', () => {
    expect(() => validateEnv({ JWT_SECRET: base.JWT_SECRET })).toThrow(/DATABASE_URL/);
    expect(() => validateEnv({ ...base, DATABASE_URL: 'mysql://localhost/db' })).toThrow(
      /DATABASE_URL/,
    );
  });

  it('rejects a short JWT_SECRET: a weak secret allows forging tokens', () => {
    expect(() => validateEnv({ ...base, JWT_SECRET: 'secret' })).toThrow(/JWT_SECRET/);
  });
});
