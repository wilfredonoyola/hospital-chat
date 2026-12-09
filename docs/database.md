# Exploring the database locally

Postgres runs in Docker (`docker compose up -d db`). There are two ways in.

## Option 1: in the browser (Adminer)

```bash
docker compose --profile tools up -d adminer
```

Open http://localhost:8080 and sign in with:

| Field    | Value           |
| -------- | --------------- |
| System   | PostgreSQL      |
| Server   | `db`            |
| Username | `hospital_chat` |
| Password | `hospital_chat` |
| Database | `hospital_chat` |

- **View tables:** click a table (`users`, `messages`…) → "Select data" to see rows, "Show structure" for columns, indexes and foreign keys.
- **Run SQL:** left menu → "SQL command", paste the query and "Execute".
- **Stop it:** `docker compose stop adminer`.

Adminer uses the `tools` profile, so `docker compose up` does not start it, and its port only listens on `127.0.0.1`.

Server `db` (not `localhost`) because Adminer runs inside the Docker network. From a client installed on your Mac (DBeaver, TablePlus, pgAdmin) use `localhost:5432` with the same credentials.

## Option 2: in the terminal (psql)

```bash
docker compose exec db psql -U hospital_chat -d hospital_chat
```

| Command       | What for                            |
| ------------- | ----------------------------------- |
| `\dt`         | Lists the tables                    |
| `\d messages` | Columns, indexes and FKs of a table |
| `\x`          | Expanded view (long rows)           |
| `\timing`     | Shows how long each query takes     |
| `\q`          | Quit                                |

## Tables

| Table                | What it stores                                                |
| -------------------- | ------------------------------------------------------------- |
| `departments`        | Hospital departments (Emergency, ICU…)                        |
| `users`              | Staff and admin. Role, code + PIN hash or email + hash        |
| `department_members` | Who belongs to which department (PK `user_id, department_id`) |
| `messages`           | Messages per department, with `priority` `NORMAL` or `URGENT` |
| `audit_logs`         | Administration actions (who, what, when)                      |

PINs and passwords are stored as argon2id hashes: they cannot be read or "decrypted".

## Example queries

Messages per department, including those with none (`LEFT JOIN` + `GROUP BY`):

```sql
SELECT d.name, count(m.id) AS messages
FROM departments d
LEFT JOIN messages m ON m.department_id = d.id
GROUP BY d.name
ORDER BY messages DESC;
```

Who sent urgent messages and how many:

```sql
SELECT u.full_name, count(*) AS urgent
FROM users u
JOIN messages m ON m.author_id = u.id
WHERE m.priority = 'URGENT'
GROUP BY u.full_name;
```

Each user's departments in a single row (`string_agg`):

```sql
SELECT u.full_name, string_agg(d.name, ', ' ORDER BY d.name) AS departments
FROM users u
JOIN department_members dm ON dm.user_id = u.id
JOIN departments d ON d.id = dm.department_id
GROUP BY u.full_name;
```

Staff who have never written (`NOT EXISTS`):

```sql
SELECT u.full_name
FROM users u
WHERE u.role <> 'ADMIN'
  AND NOT EXISTS (SELECT 1 FROM messages m WHERE m.author_id = u.id);
```

Latest message in each department (`JOIN LATERAL`):

```sql
SELECT d.name, m.body, m.created_at
FROM departments d
JOIN LATERAL (
  SELECT body, created_at
  FROM messages
  WHERE department_id = d.id
  ORDER BY created_at DESC
  LIMIT 1
) m ON true;
```

## Does it use the index?

Prefix a query with `EXPLAIN ANALYZE`. `Index Scan` uses an index; `Seq Scan` scans the whole table.

```sql
EXPLAIN ANALYZE
SELECT id, body FROM messages
WHERE department_id = (SELECT id FROM departments WHERE name = 'Emergency')
ORDER BY created_at DESC, id DESC
LIMIT 50;
```

With few rows Postgres may prefer `Seq Scan` because it is cheaper; the `(department_id, created_at DESC, id DESC)` index shows its value with volume. See [performance/phase-5-message-index.md](performance/phase-5-message-index.md).
