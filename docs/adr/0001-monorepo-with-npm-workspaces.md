# 0001. Monorepo with npm workspaces

- Status: accepted
- Date: 2026-11-12

## Context

The system has an API (NestJS), a web app (Next.js) and later a mobile app (Expo). All three speak the same language: users, departments, messages, priorities. If each defines its types separately, a change in the API breaks the client without anyone noticing until production.

## Decision

A single repository with npm workspaces: `apps/api`, `apps/web`, `apps/mobile` and `packages/shared` for shared types and contracts. A single `package-lock.json` and a single CI.

## Alternatives considered

| Option                                 | For                                                        | Against                                                                                                   |
| -------------------------------------- | ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| npm workspaces (chosen)                | Ships with Node, zero extra tools, enough for 3–4 packages | No task cache or dependency-graph execution                                                               |
| Turborepo / Nx                         | Local and remote cache, only runs what changed             | One more tool to learn and configure; the benefit shows up with many packages or a slow CI                |
| pnpm workspaces                        | Faster installs and less disk, strict dependencies         | Another tool on the team's machines and in CI                                                             |
| Separate repos + published npm package | Independent deployments and permissions                    | Versioning and publishing `shared` on every change; cross-cutting changes require several coordinated PRs |

## Consequences

- A PR can change the contract, the API and the client at once, and CI validates all three together.
- If CI goes over about 10 minutes or the number of packages grows, the next step is Turborepo on top of the same workspaces, without moving folders.
- If a different team takes ownership of an app, it can be extracted with its history (`git subtree split`).
