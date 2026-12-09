# Phase 8 — Full CI/CD (design)

Status: **designed, partially implemented**. Current CI already runs format, lint, types, unit tests, parallel e2e with coverage and build on every PR, and `main` is protected. What is below is missing. Issue: #9

## Pipeline

```
PR ──► CI (today) ─────────────────────────────► review ──► squash merge to main
       format · lint · types · unit · e2e + coverage · build
       + CodeQL · vulnerable dependencies · Playwright (new)

main ──► build images ──► push to ACR ──► deploy to staging slot ──► smoke ──► swap to production
         (tag = SHA)                      (migrations first)          │
                                                                      └─ fails → no swap
```

## What gets added

| Step                     | Tool                                                                                     | Why                                                                                                         |
| ------------------------ | ---------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Static security analysis | **CodeQL** (GitHub Advanced Security, free on public repos)                              | Detects injection, XSS, secrets and insecure patterns in TypeScript                                         |
| Vulnerable dependencies  | **Dependabot** (alerts and update PRs) + `npm audit --omit=dev --audit-level=high` in CI | Fails the PR if a production dependency with a high vulnerability comes in                                  |
| Secrets in code          | GitHub _secret scanning_ + _push protection_                                             | Blocks a push that contains a key                                                                           |
| Browser E2E              | **Playwright** with Chromium, against API and web started in the job                     | Automates the smoke test done by hand today (login, real-time urgent message, scroll, drafts between users) |
| Images                   | Multi-stage Docker, one per app                                                          | See below                                                                                                   |
| Registry                 | Azure Container Registry, tag = commit SHA                                               | Every deployment traces back to a commit; rollback means deploying the previous image                       |
| Pipeline credentials     | GitHub Actions **OIDC (federated credentials)** to Azure                                 | No long-lived secrets stored in GitHub                                                                      |
| Deployment               | `staging` slot → smoke test → **swap** (phase 6)                                         | No downtime; rollback in seconds                                                                            |
| Migrations               | Their own job before deploy, with the CLI (no `statement_timeout`)                       | They follow expand/contract: the previous code works with the new schema                                    |

## API Dockerfile (multi-stage)

```dockerfile
FROM node:24-alpine AS deps
WORKDIR /repo
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY packages/shared/package.json packages/shared/
RUN npm ci --workspace @hospital-chat/api --include-workspace-root

FROM deps AS build
COPY . .
RUN npm run build -w @hospital-chat/api && npm prune --omit=dev

FROM node:24-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /repo/node_modules ./node_modules
COPY --from=build /repo/apps/api/dist ./dist
USER node
EXPOSE 3001
HEALTHCHECK CMD wget -qO- http://localhost:3001/health || exit 1
CMD ["node", "dist/main.js"]
```

- **Multi-stage:** the final image carries no TypeScript, build tools or dev dependencies.
- **`USER node`:** does not run as root.
- **`npm ci`** with the lockfile: reproducible builds.
- The web app uses Next.js `output: 'standalone'` for an equally small image.

## Git and Pull Requests (already in place)

- `main` protected: no direct push, required CI, branch up to date, resolved conversations, linear history.
- `feat/`, `fix/`, `chore/`, `docs/`, `refactor/` branches; Conventional Commits; **squash merge**.
- PR template with _What I did not do and why_ and _Risks and how to revert_.
- **Lesson from the project:** stacked PRs plus squash merge create conflicts in the second PR. They are resolved by bringing in `main` and, for the lockfile, regenerating it with `npm install`, never by hand.

## Out of scope for the MVP

Implementing CodeQL, Playwright, the Dockerfiles and the deployment (the latter depends on phase 6).
