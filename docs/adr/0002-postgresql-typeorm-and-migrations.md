# 0002. PostgreSQL with TypeORM and schema changes only through migrations

- Status: accepted
- Date: 2026-11-12

## Context

The data is relational by nature: users belong to departments, messages belong to a department and an author, admin actions are audited. Some rules cannot depend on code alone (each role with its own credential, unique staff codes). The production target is Azure, which offers managed PostgreSQL Flexible Server.

## Decision

PostgreSQL 17 with TypeORM. `synchronize` is off in every environment: the schema only changes through versioned migrations, reviewed in PRs and reversible (`down`). Critical rules also live in the database as `CHECK`, `UNIQUE` and foreign keys.

## Alternatives considered

| Option              | For                                                                                                                                             | Against                                                                                                                      |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| TypeORM (chosen)    | Official integration with NestJS (`@nestjs/typeorm`), decorators consistent with Nest's style, migrations included, familiar to most Nest teams | Weaker query typing than Prisma or Drizzle; N+1 has to be watched by hand                                                    |
| Prisma              | Excellent typing and DX, declarative migrations                                                                                                 | Separately generated client; `CHECK` and advanced SQL need manual migrations anyway; less fit with Nest dependency injection |
| Drizzle             | Explicit SQL and strong typing, very lightweight                                                                                                | Smaller Nest ecosystem, fewer established conventions for a large team                                                       |
| MongoDB             | Flexible schema                                                                                                                                 | The data is relational and we need referential integrity and simple transactions                                             |
| `synchronize: true` | Fast for prototyping                                                                                                                            | Can drop columns in production; the schema stops being reviewable                                                            |

## Consequences

- Every schema change is a file in `apps/api/src/database/migrations` that is reviewed like any other code.
- Database constraint violations (unique, foreign key, check) are translated into clear HTTP errors (409, 400) instead of 500.
- The messages domain layer (phase 2) does not depend on TypeORM: it is accessed through a port, and TypeORM remains a replaceable adapter.
