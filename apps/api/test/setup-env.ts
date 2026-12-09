import { testDatabaseUrlForWorker } from './test-database';

// Fixed environment for e2e: does not read .env, so the result is the same on
// any machine and in CI, and it never points to the development database.
process.env.NODE_ENV = 'test';
// Each Jest worker has its own database (see global-setup.ts).
process.env.DATABASE_URL = testDatabaseUrlForWorker(process.env.JEST_WORKER_ID ?? 1);
process.env.JWT_SECRET = 'e2e-secret-that-only-exists-in-the-tests-0123456789';
process.env.CORS_ORIGINS = 'http://localhost:3000';
// Tests verify behavior, not logs; use LOG_LEVEL=debug when diagnosing an e2e.
process.env.LOG_LEVEL ??= 'silent';
// High so tests do not hit the rate limit; the rate limit test boots its
// own app with a low limit.
process.env.LOGIN_RATE_LIMIT_PER_MINUTE ??= '1000';
