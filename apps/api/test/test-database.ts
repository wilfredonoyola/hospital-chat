/** Test database: TEST_DATABASE_URL in CI; the docker compose one locally. Never the development one. */
export const BASE_TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  'postgres://hospital_chat:hospital_chat@localhost:5432/hospital_chat_test';

/** hospital_chat_test → hospital_chat_test_<worker>. */
export function testDatabaseUrlForWorker(worker: number | string): string {
  const url = new URL(BASE_TEST_DATABASE_URL);
  url.pathname = `${url.pathname}_${worker}`;
  return url.toString();
}
