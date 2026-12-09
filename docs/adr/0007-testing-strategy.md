# 0007. Testing strategy

- Status: accepted
- Date: 2026-11-13

## Context

Every PR already brings its own tests (CONTRIBUTING). What was missing was writing down **what** is tested at each level, what is not, how time and external services are isolated, how coverage is measured without turning it into an empty number, and how the contract between the API and its clients is protected.

## Decision

### Levels

| Level                      | Tool                                           | What it tests                                                                         | Examples                                                                                            | How many                         |
| -------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | -------------------------------- |
| Unit (API)                 | Jest                                           | Rules and decisions without a database: pure functions and services with test doubles | `validateNewMessage`, PIN policy, cursor, `AuthService` with fake clock and hasher, guards, filters | Many, milliseconds               |
| Integration / e2e (API)    | Jest + supertest + real Postgres and Socket.IO | Behavior over HTTP and the socket, with the real database                             | Each SPEC's acceptance criteria, `CHECK`, migrations, plan with index, `statement_timeout`          | One per criterion                |
| Components and hooks (web) | Vitest + Testing Library                       | What the user sees and does, and the hooks' logic                                     | Login, composer, urgent messages, socket cache, optimistic sending, `SessionGuard`                  | Per behavior                     |
| Real browser               | Headless Chrome (manual today)                 | What jsdom cannot: layout, scroll, the full flow                                      | Scroll that does not jump, real-time urgent message without duplicates                              | Few; Playwright in CI in phase 8 |
| Contract                   | TypeScript + `packages/shared`                 | That the API and the clients speak the same language                                  | See below                                                                                           | —                                |

It is not a strict pyramid: in an API whose value lies in talking correctly to Postgres, e2e tests against the real database give more confidence per test than unit tests with a mocked ORM. Unit tests are reserved for logic with many cases (rules, policies, cursor), where one e2e per case would be slow and noisy.

### What is not tested

- **Getters, logic-free DTOs, entities, Nest modules, configuration**: they are tested implicitly when compiling and when booting the app in the e2e tests.
- **The framework**: that NestJS calls a guard or that React re-renders.
- **Implementation details**: components are tested by what they show and do (Testing Library), not by their internal state. That way a refactor does not break tests: the 13 message e2e tests passed unchanged when phase 2 was simplified, and the web tests passed unchanged when reorganizing by feature.
- **ORM mocks**: a TypeORM mock does not catch a badly written `CHECK` or an unused index. Whatever depends on the database is tested against the database.

### Time and external services

- **Time**: injected (`Clock`). The 15-minute lockout is tested by moving a fake clock, not by waiting.
- **Costly or slow services** (argon2, later brokers and notifications): injected as abstract classes (`PasswordHasher`) and replaced in unit tests by fake implementations, not loose mocks.
- **Browser and network in the web app**: `fetch` and `socket.io-client` are simulated; the contract of what they return is the one in `packages/shared`.

### Coverage: a floor, not a target

- It is measured over what has logic: in the API, with the **e2e** tests (they cover services, controllers and guards against the real database); in the web app, `features/` and `lib/`.
- CI fails if it drops below the **floor**, set slightly below what was measured when it was introduced. It works as a ratchet: it goes up when coverage goes up, and is never lowered to make a PR pass.
- Current floors: **API (e2e) 95% of lines and 85% of branches** (measured: 97.5% and 87.4%); **web 65% of lines** (measured: 67.7%).
- 100% is not pursued: the remaining uncovered lines are composition (`ChatScreen`, `Channel`) or need a real browser (`MessageList` scroll).
- The first measurement paid off: it found `SessionGuard` (route protection) and optimistic sending without tests, and tests were added.

### API ↔ clients contract

- Controllers return the `packages/shared` types (`UserProfile`, `LoginResponse`, `MessagePage`, `MessageView`) and the web app consumes them. An incompatible change **breaks the build** of the API or the web app.
- `contract.spec.ts` checks at typecheck time that the API's roles and priorities are exactly the contract's, in both directions.
- **Pact (consumer-driven contracts)** is discarded while the API and clients live in the same repository and deploy together. It is adopted if the mobile app or a third party consumes the API from another repository with its own deployment cycle.

### Parallel e2e

Each Jest worker uses its own database (`hospital_chat_test_<worker>`), created in `globalSetup`. A worker's files run serially and only empty their own database; workers run in parallel without clashing. A transaction-per-test with rollback was discarded: the concurrency, `statement_timeout`, migration and socket tests need real transactions and connections.

## Alternatives considered

| Option                                                  | For                                                       | Against                                                      |
| ------------------------------------------------------- | --------------------------------------------------------- | ------------------------------------------------------------ |
| This strategy (chosen)                                  | High confidence where it matters; tests survive refactors | E2E tests are slower than unit tests                         |
| Classic pyramid (lots of unit tests mocking everything) | Extremely fast                                            | ORM and HTTP mocks that pass while production fails          |
| High coverage target (90–100%)                          | An easy number to report                                  | Encourages testing getters and details; tests become brittle |
| A single database for all e2e tests (`--runInBand`)     | Simple                                                    | Does not scale: CI gets longer with every new file           |

## Consequences

- New business rules arrive with unit tests; new endpoints, with one e2e per SPEC criterion.
- Raising the coverage floor is part of the PR that raises coverage.
- Locally, only the tests related to the change are run; CI runs the full suite.
