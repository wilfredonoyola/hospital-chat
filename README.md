# Hospital Chat

Internal messaging for hospital staff: each department (Emergency, ICU, Pharmacy…) has its own channel, staff sign in with a code and a PIN from any shared workstation, and urgent messages are highlighted and trigger notifications.

This is a lab project: it is built as if it were going to production (feature branches, Pull Requests, CI, ADRs and specs before code) to show how I work as a senior full stack developer with NestJS and React/Next.js.

## Stack

| Part         | Technology                                    | Folder            |
| ------------ | --------------------------------------------- | ----------------- |
| API          | NestJS, TypeORM, PostgreSQL                   | `apps/api`        |
| Web          | Next.js (App Router), TanStack Query, Zustand | `apps/web`        |
| Shared types | TypeScript                                    | `packages/shared` |
| Mobile       | Expo (React Native)                           | `apps/mobile`     |

## Quick start

Requirements: Node 24 (`nvm use`) and Docker.

```bash
docker compose up -d db                       # PostgreSQL 17 (also creates the test database)
npm install
cp apps/api/.env.example apps/api/.env        # change JWT_SECRET and ADMIN_PASSWORD
npm run migration:run -w @hospital-chat/api
npm run seed -w @hospital-chat/api            # idempotent: safe to repeat
npm run dev:api                               # http://localhost:3001
cp apps/web/.env.example apps/web/.env.local
npm run dev:web                               # http://localhost:3000
```

### Local access

These are all development values: they only exist on your machine and are useless in production.

| What               | Where                                                           | User / password                                                                          |
| ------------------ | --------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Web                | http://localhost:3000                                           | Demo users (below)                                                                       |
| API                | http://localhost:3001                                           | JWT token from `POST /auth/staff/login` or `/auth/admin/login`                           |
| Swagger            | http://localhost:3001/docs                                      | —                                                                                        |
| Health check       | http://localhost:3001/health                                    | —                                                                                        |
| PostgreSQL         | `localhost:5432`, database `hospital_chat`                      | `hospital_chat` / `hospital_chat`                                                        |
| Test database      | `localhost:5432`, database `hospital_chat_test`                 | `hospital_chat` / `hospital_chat`                                                        |
| Adminer (optional) | http://localhost:8080, server `db`                              | `hospital_chat` / `hospital_chat`                                                        |
| psql               | `docker compose exec db psql -U hospital_chat -d hospital_chat` | —                                                                                        |
| App admin          | `POST /auth/admin/login`                                        | `admin@hospital.local` / `change-this-password` (or the `ADMIN_PASSWORD` in your `.env`) |

Start Adminer with `docker compose --profile tools up -d adminer`. Tables and example queries: [docs/database.md](docs/database.md).

If you already had the Postgres volume from before, create the test database once:
`docker compose exec db createdb -U hospital_chat hospital_chat_test`

### Demo users

Created by the seed outside production. What each one can do and cases to try: [docs/demo-users.md](docs/demo-users.md).

| Who            | Role         | Credentials                   | Departments     |
| -------------- | ------------ | ----------------------------- | --------------- |
| Administrator  | `ADMIN`      | see "Local access" (API only) | —               |
| Carla Rivas    | `SUPERVISOR` | `SUP001` / `7391`             | Emergency, ICU  |
| Ana Martínez   | `STAFF`      | `ENF001` / `2580`             | Emergency       |
| Luis Hernández | `STAFF`      | `ENF002` / `4826`             | ICU, Pediatrics |
| Sofía Campos   | `STAFF`      | `FAR001` / `6153`             | Pharmacy        |

```bash
curl -X POST localhost:3001/auth/staff/login \
  -H 'Content-Type: application/json' -d '{"staffCode":"ENF001","pin":"2580"}'
```

Send an urgent message as the supervisor (the department id comes from `GET /auth/me`):

```bash
curl -X POST localhost:3001/departments/<departmentId>/messages \
  -H "Authorization: Bearer <token>" -H 'Content-Type: application/json' \
  -d '{"body":"Code blue in room 3","priority":"URGENT"}'
```

### Tests

```bash
npm test             # unit tests, no database
npm run test:e2e     # e2e against a real Postgres (hospital_chat_test database)
```

## Documentation

- [Threat model](docs/threats.md)
- [Production diagnostics](docs/operations/diagnostics.md)
- [Performance: message index and cursor](docs/performance/phase-5-message-index.md)
- [Designs for phases 6 to 9](docs/design)
- [Specs per phase](docs/specs)
- [Architecture decisions (ADR)](docs/adr)

## Roadmap

Each phase ships in its own branch and Pull Request, with its `SPEC.md` and ADRs for the important decisions.

**Scope: MVP.** Phases 1 to 5 are built, tested and measured. Phases 6 to 9 are [designed](docs/design) but not implemented: they would be built when there is a real trigger (users, deployment, another client).

| Phase | What it includes                                                                                                   | Status                  |
| ----- | ------------------------------------------------------------------------------------------------------------------ | ----------------------- |
| 1     | Foundation and authentication: code + PIN for staff, email + password for admin, JWT, roles, rate limit, audit log | Done                    |
| 2     | Department messages with business rules; hexagonal and CQRS documented as an evolution (ADR 0004)                  | Done                    |
| 3     | Testing strategy: ADR, minimum coverage as a CI gate, contract tests (each phase brings its own tests)             | Done                    |
| 4     | Next.js web app with real-time chat (Socket.IO)                                                                    | Done                    |
| 5     | Structured logs, correlation ID, indexes and cursor pagination                                                     | Done                    |
| 6     | Azure deployment and attachments with Blob Storage (SAS)                                                           | [Designed](docs/design) |
| 7     | Events with RabbitMQ, Kafka and Azure Service Bus; retry, circuit breaker, DLQ                                     | [Designed](docs/design) |
| 8     | Full CI/CD: security scanning, Docker and deployment                                                               | [Designed](docs/design) |
| 9     | Mobile app with Expo                                                                                               | [Designed](docs/design) |

## How we work

See [CONTRIBUTING.md](CONTRIBUTING.md) and the architecture decisions in [`docs/adr`](docs/adr).
