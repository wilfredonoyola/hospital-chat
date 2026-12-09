# Phase 7 — Events: compare RabbitMQ, Kafka and Service Bus, and pick one (design)

Status: **designed, not implemented**. Issue: #8

## The case

When a supervisor sends an **urgent** message, someone has to be notified outside the chat (push to a phone, SMS or the hospital paging system). That notification is slow and can fail; it must not make the `POST /messages` response slow or make it fail.

```
POST /messages ──► save message + event (outbox) in one transaction ──► 201
                                   │
                   relay ──► broker ──► notifications worker ──► external provider
                                                │                    (circuit breaker)
                                                └─► retries with backoff ─► DLQ
```

## Do we need a broker?

Before picking one: **is a direct call enough?** If the notification were fast, reliable and its failure acceptable, it would be done inline. Not here: the external provider is slow, it fails, and an urgent message **cannot be lost**. The broker decouples response time and provides retries and persistence.

## Comparison for this case

|                 | RabbitMQ                                            | Kafka                                                                  | Azure Service Bus                                                               |
| --------------- | --------------------------------------------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Model           | Queues and exchanges; the message is deleted on ack | Partitioned log; the message stays and each consumer tracks its offset | Managed queues and topics                                                       |
| Retries and DLQ | DLX (dead-letter exchange), configurable            | Not native: built with retry topics                                    | **Native**: retries with a delivery counter and a DLQ per queue                 |
| Replay history  | No                                                  | **Yes**: reset the offset                                              | No (except what is still in the queue)                                          |
| Ordering        | Per queue                                           | Per partition (key = department)                                       | Per session (key = department)                                                  |
| Duplicates      | The consumer must be idempotent                     | Same                                                                   | **Duplicate detection** by id within a time window, plus an idempotent consumer |
| Operations      | You have to run it (cluster, quorum queues)         | The heaviest (or managed Event Hubs / Confluent)                       | **Managed**                                                                     |
| Fits when       | Tasks with retries, flexible routing, on-premise    | High-volume streaming, several consumers that replay, event sourcing   | Business messaging on Azure with little operations                              |

## Decision

**Azure Service Bus** (`urgent-notifications` queue).

- The system already lives in Azure (phase 6): no extra infrastructure to operate.
- Retries, DLQ, duplicate detection and scheduled messages are included: that is almost everything this case needs.
- Volume is low (urgent messages in a hospital, not millions of events per second).

**When I would change my mind:**

- **Kafka** (or Event Hubs with its API) if several consumers appear that need to **replay** events (analytics, a rebuildable audit trail, a read model that gets recalculated) or volume becomes streaming-scale.
- **RabbitMQ** if the hospital requires everything **on-premise**.

The domain does not depend on the choice: an `EventPublisher` port with one adapter per broker (`BROKER=servicebus|rabbitmq|kafka`), as compared in the plan.

## Patterns

| Pattern                                       | What for                                                               | How                                                                                                                                                                                                                                                  |
| --------------------------------------------- | ---------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Outbox**                                    | Not losing the event if the broker is down at the moment of the `POST` | The message and a row in `outbox` are saved in **the same transaction**. A relay reads `outbox` and publishes; it marks the row published when the broker confirms. Without an outbox, "save then publish" can save and not publish (or the reverse) |
| **Idempotent consumer**                       | The broker delivers _at least once_: the same event can arrive twice   | `processed_events (event_id PRIMARY KEY)` table: inserted in the same transaction as the effect; if it already exists, it is ignored. The event id is the message id                                                                                 |
| **Retry with exponential backoff and jitter** | Transient provider failures                                            | 1 s, 2 s, 4 s… with randomness so everything does not retry at once; capped attempts                                                                                                                                                                 |
| **Dead-letter queue**                         | Something that always fails must not block the queue                   | After N attempts it goes to the DLQ, with an alert. It is reviewed and reprocessed by hand                                                                                                                                                           |
| **Circuit breaker** (`opossum`)               | If the provider is down, do not hammer it or pile up waiting threads   | After several consecutive failures the circuit opens and fails fast for a while; then it lets one trial through                                                                                                                                      |
| **Timeout** on the external call              | A hung call holds the worker                                           | Always explicit, shorter than the message lock duration in the queue                                                                                                                                                                                 |

## Pros and cons compared with REST

- **For:** the API responds fast; the worker scales separately; a provider outage does not take down the chat; retries and the DLQ leave a trail.
- **Against:** eventual consistency (the notification arrives later); more pieces to operate and observe; debugging requires following the event across services (the phase 5 `X-Request-Id` travels as a message property).

## Why split it into a microservice?

The notifications worker has a different load and failure profile than the API: it scales by queue depth, not by HTTP requests, and it can go down without affecting the chat. It is deployed separately, but it **shares the repository** (monorepo, ADR 0001) and the event contract in `packages/shared`. No other pieces are split off until they have that kind of lifecycle difference.

## Out of scope for the MVP

Implementing the outbox, the relay, the worker and the three adapters, and running RabbitMQ and Kafka in Docker for the comparison exercise.
