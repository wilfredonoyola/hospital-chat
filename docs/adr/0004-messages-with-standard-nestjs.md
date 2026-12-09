# 0004. Messages with the standard NestJS structure; hexagonal and CQRS only if the system grows

- Status: accepted
- Date: 2026-11-12

## Context

Messages is the only module with business rules: who can read and write in a department, who can mark a message as urgent, what a valid message is. Later it will have a second entry point (the phase 4 socket) and read requirements (pagination and indexes in phase 5).

It was first built with **hexagonal architecture and CQRS** (PR #14, branch `feat/fase-2-mensajes`): pure domain, ports, adapters, command bus and query bus. It worked and was well tested, but for three rules and two endpoints it was 17 files, and most of them only translated from one layer to another.

## Decision

Standard NestJS structure, with **a single extraction**:

```
messages/
  message.entity.ts       TypeORM entity
  message-rules.ts        message rules in a pure function (tested without a database)
  messages.service.ts     department membership (R1), saving and reading
  messages.controller.ts  HTTP
  messages.dto.ts
  messages.module.ts
```

- The **message rules** (valid text, urgent only for supervisors) are in a pure function: they change the most and are the most valuable to test in isolation.
- **Department membership** is in the service, not the controller, so the phase 4 socket can reuse it.
- The **read** uses explicit SQL with the author joined in the same query (no N+1).

## Alternatives considered

| Option                                     | For                                                                                  | Against                                                                                        |
| ------------------------------------------ | ------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------- |
| Standard NestJS + extracted rules (chosen) | 7 files, any Nest dev understands it in minutes, rules are tested without a database | The service depends on TypeORM; changing ORM touches the service                               |
| Hexagonal + CQRS (built in PR #14)         | Framework-independent domain; reads and writes evolve separately; in-memory adapters | 17 files for 3 rules; lots of translation code between layers; harder to follow for a newcomer |
| Everything in the controller               | The bare minimum                                                                     | Rules cannot be reused from the socket or tested in isolation                                  |

## When we would move to hexagonal and CQRS

The PR #14 version remains as a reference. It is adopted in this module when **any** of these triggers is met, not before:

1. **Several entry points that share rules, and it already hurts**: HTTP, socket, queue worker and jobs calling the same logic, with the temptation to duplicate it.
2. **The rules grow**: message states, urgent escalation, mandatory read receipts, per-shift rules.
3. **Reads need their own model**: a read replica, a materialized view or a search engine; that is where CQRS separates the read path without touching writes.
4. **The infrastructure has to change or be duplicated**: another database, or testing against an in-memory adapter for speed.

The move would be incremental: first extract `Message` as a domain class (today it is rules in a function), then the write and read ports, and finally the command and query bus if there are several entry points.

## Consequences

- The module reads top to bottom in minutes and follows the conventions any NestJS dev knows.
- Rules have unit tests without a database; full behavior is covered by the e2e tests. The e2e tests are **the same** as in the hexagonal version and pass unchanged: the HTTP contract did not change.
- If a trigger is met, the migration is thought through and there is a reference implementation.
