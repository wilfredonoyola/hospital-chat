# Phase 5 — Message index and cursor pagination

Measured on local PostgreSQL 17 (Docker), with ~300,000 messages generated with [`volume.sql`](volume.sql): 180,000 in Emergency, 100,000 in ICU and 20,000 in Pediatrics, spread over 90 days. Each query was run three times and the last run was taken (warm cache).

## Summary

| Query                                     | Before (no index)                                       | After (with index)                   |
| ----------------------------------------- | ------------------------------------------------------- | ------------------------------------ |
| Newest channel page (51 rows with author) | **60.1 ms**, 4,477 blocks, `Parallel Seq Scan` + `Sort` | **0.26 ms**, 35 blocks, `Index Scan` |
| Page at position 10,000 with `OFFSET`     | —                                                       | 1.8 ms, 77 blocks                    |
| Page at position 10,000 with a **cursor** | —                                                       | **0.15 ms**, 6 blocks                |

The index makes reading the channel about **230 times faster** and reads **128 times fewer** blocks. The cursor keeps the cost constant no matter how far back the page is; `OFFSET` grows linearly, because it reads and discards every previous row.

## The query

```sql
SELECT m.id, m.department_id, m.body, m.priority, m.created_at, u.id, u.full_name, u.role
  FROM messages m JOIN users u ON u.id = m.author_id
 WHERE m.department_id = $1
 ORDER BY m.created_at DESC, m.id DESC
 LIMIT 51;  -- 50 + 1 to know whether there is an older page
```

## Before: no index

```
Limit (actual time=59.362..60.005 rows=51 loops=1)
  Buffers: shared hit=4477
  ->  Gather Merge (actual time=59.361..59.997 rows=51 loops=1)
        Workers Launched: 2
        ->  Sort (actual time=53.978..53.982 rows=45 loops=3)
              Sort Key: m.created_at DESC, m.id DESC
              Sort Method: top-N heapsort
              ->  Hash Join (actual time=0.124..36.581 rows=60010 loops=3)
                    ->  Parallel Seq Scan on messages m (actual time=0.008..17.516 rows=60010 loops=3)
                          Filter: (department_id = (InitPlan 1).col1)
                          Rows Removed by Filter: 40000
Execution Time: 60.100 ms
```

**Reading:** Postgres scans **the whole table** in parallel (3 processes), keeps the 180,000 Emergency rows, joins them with `users` and **sorts** them to return 51. The cost grows with the size of the department, not the size of the page, and it takes three processes per request.

## After: `messages (department_id, created_at DESC, id DESC)`

```
Limit (actual time=0.056..0.197 rows=51 loops=1)
  Buffers: shared hit=35
  ->  Nested Loop (actual time=0.055..0.191 rows=51 loops=1)
        ->  Index Scan using messages_department_created_idx on messages m (actual time=0.042..0.151 rows=51 loops=1)
              Index Cond: (department_id = (InitPlan 1).col1)
        ->  Memoize (Hits: 49  Misses: 2)
              ->  Index Scan using users_pkey on users u (rows=1 loops=2)
Execution Time: 0.262 ms
```

**Reading:** the index is already sorted the way the query asks. Postgres reads the department's first 51 entries and stops: no `Sort`, no table scan. The author is looked up by primary key and `Memoize` avoids repeating the lookup for the same author.

## Why this index

- **Columns in query order:** first the equality (`department_id`), then the order (`created_at DESC, id DESC`). The other way round it would not help filter by department.
- **`id` as a tie-breaker:** two messages can have the same timestamp; without `id`, their order is not stable and the cursor could skip or repeat one.
- **`CREATE INDEX CONCURRENTLY`:** built without blocking writes. In production the chat keeps receiving messages in the meantime. It takes longer to build and cannot run inside a transaction.
- **The migrations CLI runs without `statement_timeout`**, so an index on a large table is not cancelled halfway.

## Why a cursor and not `OFFSET`

|                                      | `OFFSET`                                 | Cursor (`before`)         |
| ------------------------------------ | ---------------------------------------- | ------------------------- |
| Cost of page N                       | Grows with N (reads and discards N rows) | Constant                  |
| If new messages arrive between pages | Messages get repeated                    | No repeats or skips       |
| Jump to page 37                      | Possible                                 | No (not needed in a chat) |

The e2e test `walks the channel backwards without repeating or skipping, even when new messages arrive` verifies it. With `OFFSET`, the message that arrived in between would shift the second page and repeat one.

## What was discarded

- **Index on `department_id` only:** it filters, but all of the department's rows would still need sorting.
- **Covering index (`INCLUDE (body, ...)`)**: would avoid reading the table, but it duplicates message text in the index. At 35 blocks per page it is not needed.
- **Partitioning `messages` by date:** useful with hundreds of millions of rows or to drop whole months; today it is complexity without benefit.

## How to reproduce it

```bash
docker compose exec -T db psql -U hospital_chat -d hospital_chat < docs/performance/volume.sql
# EXPLAIN (ANALYZE, BUFFERS) of the query above; then:
npm run migration:run -w @hospital-chat/api
# and repeat the EXPLAIN
```
