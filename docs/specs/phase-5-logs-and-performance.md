# SPEC — Phase 5: logs and performance

Issue: #6 · Delivered in two PRs: **5a** (observability) and **5b** (performance).

## Goal

That a problem in production can be **found** (logs that can be searched and correlated) and that reading messages stays fast with real volume (measured index, cursor pagination, time limits).

## 5a — Observability

| Topic           | Decision                                                                                                                                                                                                                                 |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Format          | **JSON** logs with `nestjs-pino`: one line per event, fields that can be filtered in Application Insights or Log Analytics (phase 6)                                                                                                     |
| Correlation ID  | Every request carries an id: `X-Request-Id` is kept if it comes from a proxy (Front Door), otherwise one is generated. It goes in every log of that request and comes back in the response                                               |
| Sensitive data  | `Authorization`, cookies, `pin` and `password` are redacted. A full body is never logged                                                                                                                                                 |
| Levels          | `error`: something failed that requires action. `warn`: something anomalous but handled (locked account, invalid session). `info`: business events and one line per request. `debug`: only for diagnosing. Configurable with `LOG_LEVEL` |
| Noise           | `/health` is not logged: the load balancer calls it every few seconds                                                                                                                                                                    |
| Security events | `auth.login_succeeded`, `auth.login_failed` (with an internal reason, never in the response), `auth.account_locked`, `auth.logout`. The basis for improvement M2 detection                                                               |

### Acceptance criteria — 5a

1. Every response carries `X-Request-Id`; if the request already had a valid one, it is kept.
2. The logs of a request share that id.
3. A failed login leaves a `warn` log with the internal reason (unknown code, inactive, locked, wrong PIN) without the PIN, while the response stays the same generic 401.
4. No log contains the token, the PIN or the password.
5. There is a diagnostics guide for the production scenarios in the plan.

## 5b — Performance

| Topic       | Decision                                                                                                                                                    |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Index       | `messages (department_id, created_at DESC, id DESC)`: covers the filter and the order of the channel read. Created `CONCURRENTLY` so writes are not blocked |
| Measurement | `EXPLAIN (ANALYZE, BUFFERS)` before and after with generated volume, results in `docs/performance/`                                                         |
| Pagination  | By **cursor** (`before`), not `OFFSET`: the cost does not grow with the page and messages are not skipped or repeated if new ones arrive while paginating   |
| Limits      | Configurable `statement_timeout` and pool size: a slow query does not hold a connection indefinitely                                                        |
| Web         | `useInfiniteQuery` with "Load older messages"                                                                                                               |

### Acceptance criteria — 5b

1. `GET /messages` responds `{ items, nextCursor }`; with `before=<cursor>` it returns the previous page without repeating or skipping messages, even if new messages arrive between pages.
2. An invalid cursor responds 400.
3. The query plan uses the index (no `Sort` or `Seq Scan` on `messages`), documented before and after.
4. A query that exceeds `statement_timeout` is cut off and responds 503; it does not leave the request hanging.
5. The web app loads older messages without losing the ones arriving in real time.

## Out of scope

- Metrics and distributed tracing (OpenTelemetry): phase 6 with Application Insights.
- Read replica or cache: the index handles the expected volume; to be revisited with real metrics.
