# 0005. Access token in sessionStorage, with a short session and inactivity sign-out

- Status: accepted
- Date: 2026-11-12

## Context

The web app runs on shared PCs at nursing stations (threat A4). The browser needs the JWT for two things: HTTP requests to the API and the chat socket handshake. The API and the web app may live on different domains (App Service in phase 6).

## Decision

- The token is stored in **`sessionStorage`**: it is cleared when the tab closes, does not survive a browser restart and is not shared between tabs.
- **Inactivity sign-out** on the client (10 minutes by default), on top of the short token lifetime on the server (30 minutes).
- Any 401 closes the local session; the socket closes it if the server invalidates it.
- XSS defense: React escapes all text (messages are displayed, not interpreted; there is a test for that) and `dangerouslySetInnerHTML` is not used.

## Alternatives considered

| Option                                                                      | For                                                                         | Against                                                                                                                              |
| --------------------------------------------------------------------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `sessionStorage` + short session + inactivity (chosen)                      | Simple; works the same for HTTP and the socket; cleared when the tab closes | An XSS can read the token while the tab is open                                                                                      |
| `localStorage`                                                              | Survives closing the browser                                                | On a shared PC that is exactly what we do not want; same XSS risk                                                                    |
| `httpOnly` + `SameSite` cookie issued by the API                            | JavaScript cannot read the token: an XSS does not steal it                  | Requires CSRF protection, same site or a BFF for different domains; the socket must authenticate by cookie; more pieces to configure |
| BFF in Next.js (the Next server handles the cookie and forwards to the API) | The browser never sees the token                                            | Next becomes a proxy for every call and for the socket; more latency and another layer to operate                                    |
| Token in memory only                                                        | Not even persisted in the tab                                               | Reloading the page signs you out; a bad experience on long shifts                                                                    |

## Consequences

- The main remaining risk is **XSS**: an injected script could read the token while the session is open. It is mitigated by React escaping, the short token lifetime and revocation through `token_version`.
- **Before production** I would add a strict Content Security Policy (with nonces) in Next.js, which blocks injected scripts even if an XSS hole appears.
- If the hospital requires that the token never be accessible from JavaScript, the path is an `httpOnly` cookie with the API and the web app under the same site (for example, `chat.hospital.com` and `api.chat.hospital.com`), without changing the rest of the client: only `apiFetch` and the socket handshake.
