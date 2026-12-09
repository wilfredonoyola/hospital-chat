# Phase 6 — Azure deployment (design)

Status: **designed, not implemented**. The lab is closed as an MVP; this is what would be built to take it to production. Issue: #7

## Architecture

```
                Users (nursing stations, phones)
                                  │ HTTPS
                     ┌────────────▼────────────┐
                     │ Azure Front Door + WAF  │  TLS, WAF, per-IP rate limit, X-Request-Id
                     └──────┬───────────┬──────┘
          chat.hospital.com │           │ api.chat.hospital.com
              ┌─────────────▼──┐     ┌──▼──────────────────┐
              │ App Service    │     │ App Service (API)    │  WebSockets enabled
              │ (Next.js web)  │     │ NestJS + Socket.IO   │  staging/production slots
              └────────────────┘     └──┬──────┬──────┬────┘
                                        │      │      │  managed identity (no secrets in code)
                     ┌──────────────────▼┐  ┌──▼───┐  ┌▼──────────────────┐
                     │ PostgreSQL        │  │ Key  │  │ Blob Storage       │
                     │ Flexible Server   │  │ Vault│  │ (private attachments)
                     └───────────────────┘  └──────┘  └────────────────────┘
                     Application Insights + Log Analytics (phase 5 JSON logs, metrics, alerts)
```

## Decisions

| Topic                     | Decision                                                                                          | Why / discarded alternative                                                                                                                                                                                  |
| ------------------------- | ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Compute                   | **App Service** (Linux) for API and web                                                           | Less operations than AKS; deployment slots and scaling included. AKS is justified with many services or advanced networking needs. Container Apps is a valid alternative if we move to containers in phase 8 |
| Database                  | **PostgreSQL Flexible Server**, `sslmode=require`, zone-redundant high availability in production | Managed Postgres with backups and PITR. `pg_stat_statements` is enabled for the diagnostics guide                                                                                                            |
| Secrets                   | **Key Vault** referenced from App Settings (`@Microsoft.KeyVault(...)`) with managed identity     | No secrets in the repo or the pipeline. `JWT_SECRET` and the database password are rotated in Key Vault without redeploying code                                                                             |
| Blob and Key Vault access | App Service **managed identity**                                                                  | No storage account keys in the configuration                                                                                                                                                                 |
| Observability             | Application Insights + Log Analytics                                                              | The JSON logs and `X-Request-Id` from phase 5 are ready to be filtered; the queries in `docs/operations/diagnostics.md` are KQL                                                                              |
| Edge                      | Front Door + WAF                                                                                  | TLS, WAF (OWASP) and per-IP rate limit before the API; forwards `X-Request-Id`. `TRUST_PROXY=1` in the API                                                                                                   |

## Real time with several instances

Socket.IO keeps rooms in each instance's memory: with two instances, a message emitted on A does not reach sockets connected to B.

- **Chosen option: Azure Web PubSub for Socket.IO.** A managed service compatible with Socket.IO; the API no longer holds the connections.
- Alternative: Redis adapter (Azure Cache for Redis) in `CorsIoAdapter`. More control, one more piece to operate.
- The client uses only `websocket` as transport, so session affinity (ARR affinity) is not needed.

## Attachments with Blob Storage (SAS)

The file does not go through the API.

1. The web app calls `POST /departments/:id/attachments` with name, type and size.
2. The API validates department membership, allowed type (images, PDF) and maximum size; it creates the record as `pending` and responds with a **write SAS** that lives 5 minutes, for that single blob, signed with a _user delegation key_ (managed identity, no account key).
3. The browser uploads directly to the private container.
4. A Blob event (Event Grid) or a client confirmation marks the attachment as uploaded; the real size and the type by content (not by extension) are verified before showing it.
5. To download, the API validates membership and responds with a **read SAS** that lasts a few minutes.

**Why not route the file through the API:** it ties up API memory and connections for the whole upload, and it scales worse. **How to validate type and size if the client uploads directly:** the SAS is limited to one specific blob and a short time; size and type are verified after the upload, and an unverified attachment is not shown. Malware scanning (Defender for Storage) is enabled on the container.

## httpOnly cookie and "real" Next.js

This is the trigger for ADR 0006: with the API and the web app under the same site (`chat.hospital.com` and `api.chat.hospital.com`), the token moves to an `httpOnly; Secure; SameSite=Lax` cookie, `proxy.ts` protects routes on the server and a Content Security Policy with nonces is added (ADR 0005). The 5 steps are in ADR 0006.

## Zero-downtime deployment and rollback

- **Slots**: deploy to `staging`, run the smoke test against `staging` and **swap** to production. The swap waits for `/health` to respond on the new instances.
- **Rollback**: swap back. It takes seconds because the previous version is still warm in the other slot.
- **The rollback limit is the database**: if the migration already ran, the previous code must work with the new schema. That is why migrations follow **expand/contract**.

### Expand/contract migrations (example with this project)

Renaming `users.full_name` to `display_name` without downtime:

1. **Expand** (deployment 1): add `display_name`; the code writes to both and reads from `full_name`.
2. **Migrate data**: copy `full_name` → `display_name` in small batches (not one `UPDATE` of the whole table in a single transaction).
3. **Switch reads** (deployment 2): the code reads from `display_name`.
4. **Contract** (deployment 3, days later): stop writing `full_name` and drop the column.

At every step, the previous version of the code keeps working: rollback by swap is safe. The phase 5 index already followed this idea (`CREATE INDEX CONCURRENTLY`, without blocking writes).

## Cost

No number is set without the Azure pricing calculator and the chosen region. What weighs the most, in order:

1. **PostgreSQL Flexible Server** with high availability (doubles the database compute).
2. **App Service** on a plan that supports slots (Standard or higher), with at least 2 instances in production.
3. **Front Door** with WAF.
4. **Web PubSub** depending on concurrent connections.
5. Log Analytics depending on log volume (controlled with `LOG_LEVEL` and retention).

**To start cheap:** a single plan for web and API, a database without high availability in staging, short log retention. **With 10 times more users**, what changes most is Web PubSub (connections), the App Service instances and the database size; the phase 5 index and cursor pagination keep the database from growing in the same proportion.

## Out of scope for the MVP

Infrastructure as code (Bicep or Terraform) for all of the above, the Azure account and the domain.
