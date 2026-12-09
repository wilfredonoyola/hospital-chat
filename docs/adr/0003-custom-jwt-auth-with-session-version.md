# 0003. Authentication with a custom JWT, without Passport, and a session version in the database

- Status: accepted
- Date: 2026-11-12

## Context

Two kinds of users with different credentials: staff with code + PIN on shared PCs, and administrators with email + password. We need to be able to **cut access instantly**: when someone is deactivated, when an admin resets a PIN because they suspect theft, or when someone signs out on a shared PC. A pure JWT cannot be revoked before it expires. See [docs/threats.md](../threats.md), A4 and A5.

## Decision

1. **JWT signed with HS256**, with the algorithm and issuer pinned on verification. 30-minute lifetime.
2. **Custom guard** (`JwtAuthGuard`, about 40 lines) registered as a global guard, without Passport.
3. The token carries `sub` and `ver` (session version), **not the role**. On every request the guard reads `is_active`, `role` and `token_version` from the database by primary key. If the version does not match, the token is revoked.
4. Logout, deactivation and PIN reset increment `token_version`: all of that person's tokens stop working on the next request.

## Alternatives considered

| Option                                      | For                                                                                | Against                                                                                                                                                                 |
| ------------------------------------------- | ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| JWT + version in the database (chosen)      | Immediate revocation; the current role is always the database's; a single PK query | One query per request: the API is no longer 100% stateless                                                                                                              |
| Pure (stateless) JWT                        | Zero queries; scales trivially                                                     | Cannot be revoked: a stolen token is valid until it expires; a role change takes time to apply                                                                          |
| Token blacklist (Redis)                     | Revokes individual tokens                                                          | Extra infrastructure; every revoked token must be stored until it expires                                                                                               |
| Server sessions (cookie + sessions table)   | Natural revocation; no JWT                                                         | Requires CSRF protection; worse fit with the mobile app and with WebSockets from several clients                                                                        |
| Access + refresh token with rotation        | Very short access token without asking for the PIN often                           | More complexity; on a shared PC we actually want to ask for the PIN again                                                                                               |
| Passport (`passport-jwt`, `passport-local`) | Well-known standard; many strategies (OAuth, SAML)                                 | For a custom JWT it is a layer of indirection (strategies, `validate`, serialization) that hides what is validated; it adds nothing until there is an external provider |

## Consequences

- One PK query per request, under 1 ms. At scale, `token_version` is cached in Redis with invalidation on change, without changing the contract.
- If corporate SSO (Entra ID) arrives, Passport or `@azure/msal-node` comes in **only for the admin login**. The guard keeps validating our own JWT, so the rest of the API does not change.
- Revocation is per person, not per device: logout closes the session on every device. For a hospital with shared PCs that is what we want; if the mobile app needs per-device sessions, a sessions table is added.
