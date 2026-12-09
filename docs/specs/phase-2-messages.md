# SPEC — Phase 2: department messages

Issue: #3 · Decision: [ADR 0004](../adr/0004-messages-with-standard-nestjs.md)

## Goal

Staff write and read messages in their departments' channels. A supervisor can mark a message as urgent. Nobody reads or writes in a department they do not belong to.

## Business rules

| #   | Rule                                                                  | Where it lives                             |
| --- | --------------------------------------------------------------------- | ------------------------------------------ |
| R1  | Only members of an **active** department can read or write in it      | `MessagesService`, not the controller      |
| R2  | Only a `SUPERVISOR` can send `URGENT` messages; `STAFF` send `NORMAL` | `message-rules.ts` (pure function)         |
| R3  | The text is trimmed and must be 1 to 2000 characters                  | `message-rules.ts` and a `CHECK` in the DB |
| R4  | The server sets the message timestamp, not the client                 | Service, with the injected clock           |
| R5  | An admin does not write in the chat: they belong to no department     | Consequence of R1                          |

R1 closes the **"curious employee"** threat that was out of scope in phase 1 ([threats](../threats.md)).

## Endpoints

| Method | Route                                          | Access            | What it does                                                                          |
| ------ | ---------------------------------------------- | ----------------- | ------------------------------------------------------------------------------------- |
| POST   | `/departments/:departmentId/messages`          | Department member | Sends `{ body, priority? }`. `priority` defaults to `NORMAL`                          |
| GET    | `/departments/:departmentId/messages?limit=50` | Department member | Latest messages, newest first, with the author's name and role. `limit` from 1 to 100 |

## Errors

| Case                                                                         | HTTP                                 |
| ---------------------------------------------------------------------------- | ------------------------------------ |
| Not a member of the department, or the department is inactive or nonexistent | 403, same message in all three cases |
| `STAFF` tries to send `URGENT`                                               | 403                                  |
| Empty text or over 2000 characters, invalid priority, extra field            | 400                                  |

## Acceptance criteria

1. A member sends a message and sees it when reading the channel, with their name and role.
2. Someone from another department gets 403 on read and on write.
3. A deactivated department stops accepting reads and writes (403).
4. `STAFF` + `URGENT` → 403; `SUPERVISOR` + `URGENT` → 201.
5. Messages come out newest to oldest, honoring `limit`.
6. The database rejects an empty message even if inserted via SQL.
7. Message rules are tested without a database (pure function).
8. The migration can be reverted.

## Out of scope

- **Real time (Socket.IO)**: phase 4. The send command already returns the created message; the gateway will emit it.
- **Cursor pagination and a `messages(department_id, created_at)` index**: phase 5. Left without an index on purpose to measure with `EXPLAIN ANALYZE` before and after.
- **Editing or deleting messages**: in a clinical context, what was said stays said; if needed, it would be a visible correction, not a deletion.
- **Domain events** (urgent message → notification): phase 7.
