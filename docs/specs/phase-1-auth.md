# SPEC — Phase 1: foundation and authentication

Issue: #2 · Threats: [docs/threats.md](../threats.md)

## Goal

Staff sign in with their code and PIN and see their departments; the administrator signs in with email and password and manages departments and staff. Everything else in the API is closed by default.

## Roles and credentials

| Role         | Credential       | Who creates it                                                                       |
| ------------ | ---------------- | ------------------------------------------------------------------------------------ |
| `ADMIN`      | email + password | Only the seed, from environment variables. The API does not create or promote admins |
| `SUPERVISOR` | code + PIN       | An admin, via the API. In phase 2 they will be able to send urgent messages          |
| `STAFF`      | code + PIN       | An admin, via the API                                                                |

- Code: 3 to 12 characters, uppercase letters and numbers (`ENF001`). Unique.
- PIN: 4 to 6 digits. All-identical (`0000`) and sequences (`1234`, `4321`) are rejected.
- Admin password: at least 12 characters.

## Data model

- `departments`: case-insensitive unique name, description, active.
- `users`: name, role, email or code, password or PIN hash (`select: false`), active, failed attempts, locked until, session version.
  - `CHECK`: an admin has email and password and nothing else; staff have code and PIN and nothing else.
- `department_members`: user ↔ department (many to many).
- `audit_logs`: actor, action, entity, id, metadata (jsonb), IP, date.

## Endpoints

| Method | Route                        | Access               | What it does                                           |
| ------ | ---------------------------- | -------------------- | ------------------------------------------------------ |
| POST   | `/auth/staff/login`          | Public, rate limited | Code + PIN → token                                     |
| POST   | `/auth/admin/login`          | Public, rate limited | Email + password → token                               |
| GET    | `/auth/me`                   | Authenticated        | Current user with their departments                    |
| POST   | `/auth/logout`               | Authenticated        | Invalidates all of the user's tokens                   |
| GET    | `/admin/departments`         | Admin                | List departments                                       |
| POST   | `/admin/departments`         | Admin                | Create a department                                    |
| PATCH  | `/admin/departments/:id`     | Admin                | Rename, describe, activate or deactivate               |
| GET    | `/admin/users`               | Admin                | List staff with their departments                      |
| POST   | `/admin/users`               | Admin                | Create a supervisor or staff member with departments   |
| PATCH  | `/admin/users/:id`           | Admin                | Name, role (`SUPERVISOR`/`STAFF`), active, departments |
| POST   | `/admin/users/:id/reset-pin` | Admin                | New PIN; unlocks and invalidates their sessions        |
| GET    | `/admin/audit-logs`          | Admin                | Latest administration actions                          |
| GET    | `/health`                    | Public               | Already exists                                         |

## Acceptance criteria

1. Without a token, any endpoint that is not `@Public()` responds **401**.
2. A `STAFF` or `SUPERVISOR` on `/admin/*` gets **403**.
3. Unknown code, inactive account, locked account and wrong PIN respond **the same 401 with the same message**.
4. On the fifth wrong PIN the account is locked for 15 minutes; a successful login resets the counter.
5. More than 10 login attempts per minute from the same IP respond **429**.
6. Deactivating someone, resetting their PIN or logging out invalidates their tokens: the next request responds **401**.
7. Sending a field that is not in the DTO responds **400**. An `ADMIN` cannot be created or promoted via the API.
8. A duplicate staff code or department name responds **409**; a nonexistent department on assignment responds **400**.
9. The database rejects a user whose credential does not match their role, even if inserted directly via SQL.
10. No response includes hashes.
11. Every admin action is recorded in `audit_logs` in the same transaction as the change.
12. `npm run seed` can be run several times without duplicating anything.
13. Migrations can be reverted (`down`).

## Out of scope

- Refresh tokens: with 30-minute sessions on shared PCs, re-entering the PIN is the desired behavior. To be revisited if the mobile client (phase 9) needs it.
- Admin password recovery by email: the admin is managed through environment variables.
- Corporate SSO (Entra ID) and second factor.
- Deleting users: they are deactivated, so the audit log and message history are not broken.

## Open questions

- How would the admin migrate to Entra ID without breaking current users? Proposal: add `auth_provider` and `external_id`, accept both methods during the transition and retire the local password at the end. To be decided if the project reaches production.
