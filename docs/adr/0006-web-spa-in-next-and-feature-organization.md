# 0006. The web app is an SPA inside Next.js, organized by feature; evolution to an httpOnly cookie and proxy.ts

- Status: accepted
- Date: 2026-11-13
- Related to: [0005](0005-token-in-sessionstorage.md)

## Context

Per ADR 0005 the token lives in `sessionStorage`, which does not exist on the server. As a result, every authenticated screen renders only on the client (`ssr: false`) and route protection happens in the browser. In practice the web app is an SPA inside Next.js: it does not take advantage of Server Components, `proxy.ts` or server rendering.

Also, the first version organized files by type (`components/`, `lib/`), and `ChatScreen` piled up session, profile, socket, inactivity and layout.

## Decision

**Organization by feature**, with boundaries checked by the linter:

```
src/
  app/        thin routes; the only layer that composes features (e.g. SessionGuard + ChatScreen)
  features/
    auth/     login, SessionGuard, inactivity sign-out
    chat/     screen, channel, messages, composer, socket, cache
  lib/        cross-cutting: HTTP client, session, logout
```

- A feature does not import from another; `lib/` imports from no feature. `no-restricted-imports` in ESLint enforces it.
- Atomic design (atoms/molecules/organisms) is **not** used: it suits a design system shared across products; in an app it creates classification debates and separates components from the logic they use. If repeated generic pieces show up, they go into `ui/`.

**The SPA stays** as long as the token is in `sessionStorage`.

## Alternatives considered

| Option                                                          | For                                                                                                             | Against                                                                                                          |
| --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| SPA in Next + organization by feature (chosen)                  | Consistent with ADR 0005; each change touches one folder; boundaries are checked                                | Does not use the Next server                                                                                     |
| "Real" Next: `httpOnly` cookie + `proxy.ts` + Server Components | Routes protected on the server (no flicker); rendered initial load; the token is not accessible from JavaScript | Requires the API and web app under the same site, socket authentication by cookie and CSRF protection            |
| Vite + React (pure SPA)                                         | Simpler if the server will never be used                                                                        | The plan includes an admin panel and deployment where the Next server does add value; migrating later costs more |
| Organization by type (`components/`, `hooks/`, `lib/`)          | Familiar                                                                                                        | A change to one feature touches many folders; nobody knows what can be deleted                                   |
| Atomic design                                                   | Useful for a design system                                                                                      | See above                                                                                                        |

## When and how to move to "real" Next

Trigger: the phase 6 deployment, when the API and the web app share a site (for example `chat.hospital.com` and `api.chat.hospital.com`), or if the hospital requires that the token not be accessible from JavaScript.

1. The API issues the token in an `httpOnly; Secure; SameSite=Lax` cookie and accepts that cookie in addition to the header.
2. Next's `proxy.ts` redirects to `/login` without a valid cookie, before rendering.
3. `/chat` loads the profile and first messages in a Server Component; the socket and sending stay on the client.
4. The socket authenticates with the handshake cookie.
5. `SessionGuard` and `ssr: false` are removed. The features do not change shape: only `lib/api.ts`, `lib/session-store.ts` and the `app/` layer.

## Consequences

- A chat change touches `features/chat/`; the admin panel will have its own `features/admin/`.
- Boundaries break in the linter, not in code review.
- The migration to an `httpOnly` cookie is confined to `lib/` and `app/`.
