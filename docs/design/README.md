# Designs for phases 6 to 9

The lab is closed as an **MVP**: phases 1 to 5 are built, tested and measured. Phases 6 to 9 are **designed, not implemented**: each document says what would be built, why, what is discarded, what the risks are and what would trigger it.

The reason is the same as in the rest of the project (ADR 0004, ADR 0006): build when there is a real trigger, not before. Deploying to Azure, running brokers or publishing a mobile app without real users adds cost and operations without teaching anything these designs do not cover.

| Phase | Document                             | Core decision                                                                                                                                                          |
| ----- | ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 6     | [Azure deployment](phase-6-azure.md) | App Service + PostgreSQL Flexible + Key Vault with managed identity; attachments with short-lived SAS; slots and expand/contract migrations to deploy without downtime |
| 7     | [Events](phase-7-events.md)          | Azure Service Bus to notify urgent messages, with outbox, idempotent consumer, retry, DLQ and circuit breaker; Kafka only if events need to be replayed                |
| 8     | [CI/CD](phase-8-cicd.md)             | CodeQL, Dependabot, Playwright, multi-stage images and OIDC deployment to a staging slot                                                                               |
| 9     | [Mobile app](phase-9-mobile.md)      | Expo with the token in `expo-secure-store`, per-device session and push for urgent messages                                                                            |
