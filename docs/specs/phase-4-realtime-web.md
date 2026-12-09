# SPEC — Phase 4: web app and real-time chat

Issue: #5 · Delivered in two PRs: **4a** (real-time API and shared types) and **4b** (Next.js web app).

## Goal

Staff sign in with their code and PIN from the nursing-station browser, see their departments and chat in real time. Urgent messages stand out.

## Design decisions

| Topic                 | Decision                                                                                                                               | Why                                                                                                     |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Writing               | Always over **HTTP** (`POST /departments/:id/messages`)                                                                                | A single write path with clear validation, error codes and retries. The socket does not duplicate rules |
| Receiving             | **Socket.IO** only to push new messages (`message:new`)                                                                                | The socket is a notification; if it is lost, the HTTP read is the source of truth                       |
| Rooms                 | One room per department (`department:<id>`). To join, the server checks membership with the same `MessagesService` HTTP uses           | The curious-employee rule applies equally over the socket                                               |
| Socket authentication | The same JWT, in the handshake. The session is revalidated when joining a department and the socket disconnects when the token expires | A revoked token cannot join new rooms                                                                   |
| Reconnection          | On reconnect, the web app re-requests messages over HTTP                                                                               | Whatever arrived while disconnected is not lost                                                         |
| Duplicates            | The web app deduplicates by message `id`                                                                                               | The same message can arrive through the HTTP response and through the socket                            |
| Contract              | `packages/shared` with the types that travel over the network, as a declaration file (`.d.ts`)                                         | API and web share the contract without extra build steps                                                |
| Web state             | TanStack Query for server data; Zustand for the session, active department and drafts                                                  | Each kind of state in the tool that handles it best                                                     |
| Token in the web app  | `sessionStorage` (cleared when the tab closes) and inactivity sign-out                                                                 | Shared PCs (threat A4). See the XSS risk in the phase 4b ADR                                            |

## Socket.IO events (`/chat` namespace)

| Direction       | Event              | Data               | Response                                   |
| --------------- | ------------------ | ------------------ | ------------------------------------------ |
| Client → server | `department:join`  | `{ departmentId }` | `{ ok: true }` or `{ ok: false, message }` |
| Client → server | `department:leave` | `{ departmentId }` | `{ ok: true }`                             |
| Server → client | `message:new`      | `MessageView`      | —                                          |

## Acceptance criteria — 4a (API)

1. A socket without a token, or with an invalid or revoked token, is disconnected.
2. A member joins their department's room and receives `message:new` when someone sends over HTTP.
3. Joining another department responds `{ ok: false }` and does not receive its messages.
4. The `POST /messages` response and the `message:new` event have the same shape (`MessageView`, with the author).
5. The `packages/shared` types are the ones the API and the web app use.

## Acceptance criteria — 4b (web)

1. Sign-in with code and PIN; an error shows a clear message without saying what failed.
2. List of the user's departments; choosing one shows its messages.
3. A message sent from another session appears without reloading.
4. An urgent message is obvious at a glance; only the supervisor sees the option to send one.
5. Each department's draft is kept when switching departments.
6. After a period of inactivity, the session closes on its own.
7. When the tab is closed, the session does not survive.

## Out of scope

- **`/admin` panel in the web app**: a separate PR; the administration API already exists.
- **Several API instances**: Socket.IO needs a shared adapter (Redis or Azure Web PubSub) to emit across instances. Solved in phase 6.
- **Browser E2E with Playwright**: evaluated in phase 8 (downloads ~500 MB of browsers).
- **Push notifications and sound for urgent messages**: phase 7.
