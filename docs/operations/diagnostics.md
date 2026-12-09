# Production diagnostics

How to investigate a problem that does not reproduce locally. The example queries are for Log Analytics (KQL) once deployed to Azure (phase 6); locally, the same fields are filtered with `jq` over the API output.

## Method

1. **Contain the impact.** Before understanding, limit the damage: revert the last deployment (slot swap), disable the feature or scale out. Diagnose with the service stable.
2. **Measure.** Logs, metrics and slow queries. No guessing: since when? who is affected? which endpoint? what changed at that moment?
3. **Isolate the cause.** Narrow it down to the request, the query or the component. The correlation id leads from a user report to everything that happened in that request.
4. **Fix.** The minimal change that addresses the cause, not the symptom.
5. **Prevent it from happening again.** A test that reproduces it, an alert that would have caught it earlier and, if it affected users, a blameless postmortem.

## What the system already provides

| Tool                                                                                                             | Where                     |
| ---------------------------------------------------------------------------------------------------------------- | ------------------------- |
| Correlation id on every response (`X-Request-Id`) and in all logs of that request (`req.id`)                     | `src/common/logging.ts`   |
| One line per request with method, URL, status and duration (`responseTime`)                                      | pino-http                 |
| Security events: `auth.login_failed` (with reason), `auth.account_locked`, `auth.login_succeeded`, `auth.logout` | `AuthService`             |
| Health check with a database ping                                                                                | `GET /health`             |
| Translated database errors (409/400) and everything else logged as `error` without exposing SQL to the client    | `DatabaseExceptionFilter` |

```bash
# Locally: readable logs
npm run dev:api | npx pino-pretty
# Everything about one request
npm run dev:api | jq 'select(.req.id == "<id>")'
```

## Scenarios

### A user reports "I got an error"

Ask them for the `X-Request-Id` (the web app can show it in the error message) or the approximate time.

```kusto
AppTraces | where Properties.req.id == "<id>" | order by TimeGenerated asc
```

### The database is slow

1. Is it the database or the app? Compare request `responseTime` with query duration.
2. `pg_stat_statements`: the queries with the highest `total_exec_time` and `mean_exec_time` (on Azure Flexible Server it is enabled as an extension).
3. `EXPLAIN (ANALYZE, BUFFERS)` on the culprit query: look for `Seq Scan` on large tables, on-disk `Sort` and row estimates far from the real ones (stale statistics: `ANALYZE`).
4. Server metrics: CPU, IOPS, connections. If connections are maxed out, the problem may be the pool, not the queries.

A real example in this project: reading messages without an index (phase 5b, `docs/performance/`).

### An endpoint has intermittent timeouts

"Intermittent" is usually contention, not slow code:

- **Connection pool exhausted**: traffic spikes or long transactions holding connections. Symptom: latency rising for every endpoint at once.
- **Locks**: a migration or a long transaction locks rows. `pg_stat_activity` with `wait_event_type = 'Lock'` and `pg_locks`.
- **Slow external dependency** (phase 7): hence the circuit breaker and explicit timeouts.
- **One sick instance** out of several: group latency by `cloud_RoleInstance`.

Defense already in place: configurable `statement_timeout` and pool size (phase 5b), and short transactions (the argon2 hash is computed outside the transaction).

### An endpoint overloads the database

1. Identify it: requests per endpoint and queries per endpoint (N+1?). Reading messages fetches the author in the same query precisely to avoid N+1.
2. Contain: rate limit per user or IP, or temporarily disable it.
3. Fix: an index, cursor pagination instead of `OFFSET`, a cache if the data allows it.

### Deadlocks in production

Postgres detects them and aborts one of the transactions (`40P01 deadlock detected`), and logs it with the queries involved.

- **Typical cause**: two transactions locking the same rows in a different order.
- **Fix**: always touch rows in the same order, shorter transactions, or a single atomic statement (like the failed-attempts counter in phase 1).
- **Mitigation**: retry the whole transaction on `40P01` or `40001`, with a limit.

### Many failed sign-ins or locked accounts

```kusto
AppTraces
| where Properties.event in ("auth.login_failed", "auth.account_locked")
| summarize attempts = count() by bin(TimeGenerated, 5m), tostring(Properties.reason)
```

Many `unknown_identifier` from a few IPs means code enumeration; many `account_locked` within a few minutes, a targeted lockout attack (improvement M1 in the threat model). Both deserve an alert.

## Log levels

| Level   | When                                        | Example                                    |
| ------- | ------------------------------------------- | ------------------------------------------ |
| `error` | Something failed that requires action       | 5xx response, unexpected database error    |
| `warn`  | Something anomalous but handled             | Failed login, locked account, 4xx response |
| `info`  | Business events and one line per request    | Successful login, completed request        |
| `debug` | Only for diagnosing, disabled in production | Socket disconnected and the reason         |

In production, `LOG_LEVEL=info`. To diagnose, raise it to `debug` temporarily with an environment variable, without redeploying code.
