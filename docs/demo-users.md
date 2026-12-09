# Demo users and access

Fictional data created by `npm run seed` **only outside production** (`apps/api/src/seed.ts`). Used to try the app locally and to show the access rules in a demo.

> In production the seed only creates the administrator, with the password from `.env`. None of the PINs in this table exist there.

## Credentials

| User           | Role         | How they sign in            | Credentials                                                    | Departments     |
| -------------- | ------------ | --------------------------- | -------------------------------------------------------------- | --------------- |
| Administrator  | `ADMIN`      | Email + password (API only) | `admin@hospital.local` / `ADMIN_PASSWORD` from `apps/api/.env` | —               |
| Carla Rivas    | `SUPERVISOR` | Code + PIN (web and API)    | `SUP001` / `7391`                                              | Emergency, ICU  |
| Ana Martínez   | `STAFF`      | Code + PIN (web and API)    | `ENF001` / `2580`                                              | Emergency       |
| Luis Hernández | `STAFF`      | Code + PIN (web and API)    | `ENF002` / `4826`                                              | ICU, Pediatrics |
| Sofía Campos   | `STAFF`      | Code + PIN (web and API)    | `FAR001` / `6153`                                              | Pharmacy        |

The admin password is not documented: each environment sets its own in `apps/api/.env` (the `.env.example` value is only an example and must be changed).

The Laboratory and Pediatrics departments exist; Laboratory has no demo members.

## What each one can do

| Action                                    | Admin | Carla (SUP) | Ana / Luis / Sofía (STAFF) |
| ----------------------------------------- | :---: | :---------: | :------------------------: |
| Sign in to the web app (code + PIN)       |  No   |     Yes     |            Yes             |
| Read and write in **their** departments   |  No¹  |     Yes     |            Yes             |
| Read or write in another department       |  No   |     No      |             No             |
| Send **urgent** messages                  |  No   |     Yes     |             No             |
| Manage users (`/admin/users`, PIN reset)  |  Yes  |     No      |             No             |
| Manage departments (`/admin/departments`) |  Yes  |     No      |             No             |
| View the audit log (`/admin/audit-logs`)  |  Yes  |     No      |             No             |

¹ The admin belongs to no department; they administer, they do not chat.

## Cases to try

| Case                               | With whom                             | Expected result                                                    |
| ---------------------------------- | ------------------------------------- | ------------------------------------------------------------------ |
| Real-time chat between two people  | Carla and Ana in Emergency            | The message shows up in the other window without reloading         |
| Urgent message                     | Carla                                 | It is highlighted with the "Urgent" badge                          |
| Urgent without permission          | Ana, `priority: "URGENT"` via the API | `403`                                                              |
| Another department                 | Sofía requests Emergency messages     | `403`                                                              |
| Shared department                  | Carla and Luis in ICU                 | Both see the same conversation                                     |
| Admin endpoint without being admin | Any STAFF → `GET /admin/users`        | `403`                                                              |
| Lockout after attempts             | `ENF001` with a wrong PIN 5 times     | Account locked 15 min (`LOGIN_MAX_ATTEMPTS`, `LOGIN_LOCK_MINUTES`) |

To try two users at once in the web app, use two browsers or a private window: the session lives in `sessionStorage`, one per tab.

If you locked a demo account, wait the 15 minutes or reset it from the local database:

```sql
UPDATE users SET failed_login_attempts = 0, locked_until = NULL WHERE staff_code = 'ENF001';
```
