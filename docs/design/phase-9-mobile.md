# Phase 9 — Mobile app with Expo (design)

Status: **designed, not implemented**. Issue: #10

## Goal

Staff should receive **urgent messages on their phone** even when they are away from the station, and be able to read and reply in their departments.

## Decisions

| Topic              | Decision                                                                                           | Why                                                                                                                                                                                                            |
| ------------------ | -------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Framework          | **Expo** (React Native) in `apps/mobile` in the monorepo                                           | Same language, same types (`packages/shared`) and same patterns (TanStack Query, Zustand) as the web app. EAS for builds and updates                                                                           |
| Token              | **`expo-secure-store`** (Keychain on iOS, Keystore on Android)                                     | The equivalent of what the web cannot have: storage encrypted by the OS. Never `AsyncStorage` for the token                                                                                                    |
| Session            | **Per-device** session with a rotating _refresh token_                                             | ADR 0003 anticipated it: on a personal phone you do not want to ask for the PIN every 30 minutes, unlike a shared PC. A sessions table is added to revoke one device without signing out the others            |
| Unlock             | Biometrics (`expo-local-authentication`) to reopen the app                                         | Fast, and no typing the PIN in public                                                                                                                                                                          |
| Urgent messages    | **Push notifications** (Expo Notifications → APNs/FCM) triggered by the phase 7 worker             | With the app closed there is no socket; the notification is the only reliable channel. The content carries no clinical data: only "Urgent in Emergency", and the details show when the authenticated app opens |
| Real time          | Socket while the app is in the foreground; when coming back from the background, re-read over HTTP | The OS suspends sockets in the background; the web reconnection pattern already does this                                                                                                                      |
| Reuse              | `messages-cache.ts` and the types move to `packages/shared` (or a `chat-core` package)             | Deduplication, optimistic sending and ordering are the same logic; they are already tested                                                                                                                     |
| What is not reused | UI components                                                                                      | React Native does not render HTML; the view is rewritten, not the logic                                                                                                                                        |

## Risks

- **Clinical data on a personal device**: if the phone is lost, the session is revoked from the admin panel (per-device session) and the app does not store messages on disk, only in memory.
- **Notifications that do not arrive** (do not disturb, denied permissions): for critical urgent messages, the phase 7 worker can escalate to SMS or a call if nobody acknowledges within N minutes.
- **App stores**: internal distribution (TestFlight, Google Play testing or the hospital's MDM) avoids publishing a clinical app on the public store.

## Out of scope for the MVP

The app, the refresh token, the per-device sessions table and push notifications.
