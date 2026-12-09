# How to contribute

## Flow

1. Every change starts from an issue.
2. Branch from `main` with the change-type prefix:
   - `feat/` new functionality (`feat/phase-1-auth`)
   - `fix/` bug fix
   - `chore/` tooling, dependencies, configuration
   - `docs/` documentation only
   - `refactor/` internal change without changing behavior
3. Before the code, a short `SPEC.md` in the module folder or in `docs/specs/` (Spec-Driven Development): what gets built, what is left out, acceptance criteria.
4. If there is an architecture decision, an ADR in `docs/adr/` (copy `0000-template.md`).
5. Tests go in the same PR as the code they test. A feature PR without tests is not merged (see [Tests](#tests)).
6. Pull Request to `main` with the full template, including the **What I did not do and why** section: stating what was left out on purpose is worth as much as what was done. CI must pass.
7. Merge with **squash**: one commit per PR on `main`, with the PR title.

`main` is protected: no direct pushes.

## Tests

| Type                    | Where                              | What it covers                                                              |
| ----------------------- | ---------------------------------- | --------------------------------------------------------------------------- |
| Unit                    | `*.spec.ts` next to the code       | Business rules with fake dependencies (no database, no network)             |
| Integration / e2e (API) | `apps/api/test/*.e2e-spec.ts`      | Endpoints against a real Postgres: guards, database constraints, migrations |
| Components (web)        | `*.test.tsx` next to the component | Visible behavior with Testing Library; mocked API with MSW                  |
| E2E (web)               | `apps/web/e2e`                     | Only the critical flows, with Playwright                                    |

We do not test getters, logic-free DTOs or the framework itself. Time and external services are injected so they can be replaced in tests. The full strategy, minimum coverage and the API ↔ clients contract are in [ADR 0007](docs/adr/0007-testing-strategy.md).

Locally, run only the tests related to the change; CI runs the full suite:

```bash
npm test -w @hospital-chat/api -- --findRelatedTests <files> --maxWorkers=1
npm run test:e2e -w @hospital-chat/api -- --maxWorkers=1 test/<file>.e2e-spec.ts
npx vitest run <file> # in apps/web
```

## Commits

[Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/) in English:

```
feat(auth): staff login with code and PIN
fix(messages): do not duplicate messages when the socket reconnects
chore(ci): run tests on every Pull Request
```

## Before opening the PR

```bash
npm run lint
npm run typecheck
npm test
```
