# Messaging Platform

REST API for a simplified multi-tenant messaging platform. External providers
push delivery-status webhook events (`SENT`, `DELIVERED`, `READ`, `FAILED`) for
messages created through the API. The service deduplicates retried events,
enforces monotonic status progression, and isolates tenants.

- **Stack:** Node.js + TypeScript + Express + Prisma (`@prisma/adapter-pg`
  driver adapter, `prisma-client` generator → `generated/prisma`)
- **Persistence:** PostgreSQL. Migrations live in `prisma/migrations/` and are
  applied with `prisma migrate dev` / `prisma migrate deploy`.

## Project structure

```
messaging-platform/
├── src/
│   ├── config/         # env.ts, prisma.ts (driver adapter client)
│   ├── constants/      # messages.ts (statuses, transition ranks)
│   ├── middlewares/    # error, not-found, tenant resolution
│   ├── utils/          # handle.ts (async wrapper), error-handler.ts
│   ├── modules/        # domain modules: routes + controller + service +
│   │   ├── message/    #   validation + types each
│   │   ├── webhook/
│   │   └── health/
│   ├── routes/         # index.ts — mounts all module routers
│   ├── app.ts          # express app factory
│   └── server.ts       # entrypoint
├── tests/              # jest + supertest suites
├── prisma.config.ts     # Prisma 7 config: schema path, migrations, datasource url
├── prisma/
│   ├── schema.prisma
│   └── migrations/
├── generated/prisma/    # prisma-client generator output (gitignored)
├── .env.example
├── package.json
├── tsconfig.json
└── README.md
```

## Setup

Requires a running PostgreSQL instance. In pgAdmin (or `psql`), create a
database named `messaging_platform`, then:

```bash
npm install
cp .env.example .env          # set DATABASE_URL to your Postgres credentials
npx prisma migrate dev        # applies prisma/migrations to your database
npm run build                 # or: npm run dev (ts-node-dev)
npm start                     # http://localhost:3000
```

`DATABASE_URL` format:
`postgresql://<user>:<password>@<host>:<port>/<database>`

For production/staging use `npx prisma migrate deploy` instead of `migrate dev`.

## Test

Tests run against a separate database `messaging_platform_test`
(configured in `tests/env.ts` and `tests/globalSetup.ts` — create it first):

```bash
npm test                      # jest --runInBand
```

## API

All errors share one shape: `{ "error": { "code": <httpStatus>, "message": "...", "details"?: ... } }`.

### `POST /api/v1/messages`

Create a message (initial status `QUEUED`).

```bash
curl -X POST localhost:3000/api/v1/messages \
  -H 'content-type: application/json' \
  -d '{"tenantId":"tenant-a","conversationId":"conv-100","to":"+919876543210","text":"Your order has shipped"}'
```

→ `201`
```json
{ "data": { "id": "msg_...", "tenantId": "tenant-a", "conversationId": "conv-100",
            "to": "+919876543210", "status": "QUEUED", "createdAt": "..." } }
```

Validation: `tenantId`/`conversationId` 1–100 chars, `to` E.164-ish
(`+?[1-9]\d{6,14}`), `text` 1–4096 chars → `400` on violations.

### `GET /api/v1/conversations/:conversationId/messages?limit=20&cursor=...`

Chronological history, keyset-paginated on `(createdAt, id)` ascending.
`limit` 1–100 (default 20). Response `pagination.nextCursor` is `null` on the
last page; pass it back as `cursor` for the next page.

```bash
curl "localhost:3000/api/v1/conversations/conv-100/messages?limit=2" \
  -H 'x-tenant-id: tenant-a'
```

→ `200` `{ "data": [ {message...} ], "pagination": { "limit": 2, "nextCursor": "..." } }`

### `GET /api/v1/messages/:messageId`

Returns the message with `status`, `statusChangedAt`, `createdAt`, `updatedAt`.
Cross-tenant reads return `404` (existence is not leaked).

### `POST /api/v1/webhooks/provider`

Provider delivery event. Body:

```json
{ "eventId": "evt-001", "messageId": "msg_...", "status": "DELIVERED",
  "occurredAt": "2026-10-16T08:30:00.000Z" }
```

Responses:

| Case | Status | `data.outcome` |
|---|---|---|
| Forward transition applied | `202` | `APPLIED` |
| Same status re-reported | `202` | `NOOP` |
| Stale/out-of-order (would regress) | `202` | `IGNORED_STALE` (+ `reason`) |
| Duplicate `eventId` | `200` | `duplicate: true` |
| Unknown `messageId` | `404` | — |
| Invalid payload | `400` | — |

### `GET /health`

`{ "status": "ok", "uptime": ..., "db": "up", "timestamp": "..." }` — `503` if
the DB check fails. No secrets exposed.

## Design notes

### Idempotency
`WebhookEvent.eventId` is the primary key — a unique constraint, not a
check-then-insert. Provider retries hit the fast-path `findUnique` and return
`duplicate: true` without touching the message; the constraint is re-checked
inside the transaction to close the race. Every received event is persisted
*before* its effect is applied (same transaction), satisfying
"persist work item before ack".

### Status transitions (`src/modules/webhook/webhook.service.ts` + `src/constants/messages.ts`)
Rank-based monotonic progression:

```
QUEUED(0) → SENT(1) → DELIVERED(2) → READ(3)
```

- `FAILED` applies from any non-terminal status and is terminal.
- `READ` and `FAILED` are terminal — nothing transitions out.
- Same-status events are `NOOP`; lower-rank or post-terminal events are
  recorded as `IGNORED_STALE` so out-of-order delivery can never move a
  message backwards, while the event remains auditable.

### Tenant isolation
There is no real auth in this exercise: `x-tenant-id` is assumed to be set by
a trusted gateway and *represents* the authenticated tenant.
`REQUIRE_TENANT_HEADER=true` makes it mandatory (else `401`). When false
(local dev), `POST /messages` falls back to the body's `tenantId`, and if the
header is present it must match the body (`403` otherwise). All reads filter
by tenant; cross-tenant message reads return `404`.

### Trade-offs & limitations
- **In-process, synchronous webhook processing.** No broker/queue: if the
  process crashes after commit but before the HTTP response, the provider
  retry lands on the idempotent duplicate path, so no business effect is lost
  — but there is no automatic retry/backoff for *processing* failures. A
  production deployment would enqueue events to a broker (SQS/Kafka/RabbitMQ)
  with a worker, exponential backoff, and a dead-letter queue.
- **Status writes are last-write-wins within the transaction.** Simultaneous
  webhooks for the same message can race on Postgres; for stronger guarantees
  add `SELECT ... FOR UPDATE` or an optimistic version column.
- **`occurredAt` is trusted** from the provider for `statusChangedAt`; event
  ordering uses arrival order + the rank machine, not `occurredAt`.

### Production scaling (stretch)
At high throughput: move ingestion to a stateless API that only validates +
enqueues; workers consume from a partitioned broker keyed by `messageId` (so
status updates for one message stay ordered); Postgres with row-level
`FOR UPDATE` or a version column for concurrent updates; structured logs +
correlation IDs (`eventId`/`messageId`) and metrics on volume/failures.

## Environment variables

See `.env.example`. Key ones: `DATABASE_URL` (Postgres connection string),
`PORT`, `LOG_LEVEL`, `CORS_ORIGINS`, `REQUIRE_TENANT_HEADER`.

## Sample curl flow

```bash
# 1. create
MSG=$(curl -s -X POST localhost:3000/api/v1/messages -H 'content-type: application/json' \
  -d '{"tenantId":"tenant-a","conversationId":"conv-100","to":"+919876543210","text":"hi"}' \
  | python3 -c 'import sys,json;print(json.load(sys.stdin)["data"]["id"])')

# 2. webhook progression
curl -X POST localhost:3000/api/v1/webhooks/provider -H 'content-type: application/json' \
  -d "{\"eventId\":\"evt-1\",\"messageId\":\"$MSG\",\"status\":\"SENT\",\"occurredAt\":\"2026-11-26T10:00:00Z\"}"
curl -X POST localhost:3000/api/v1/webhooks/provider -H 'content-type: application/json' \
  -d "{\"eventId\":\"evt-2\",\"messageId\":\"$MSG\",\"status\":\"DELIVERED\",\"occurredAt\":\"2026-11-26T10:05:00Z\"}"

# 3. resend evt-1 (simulating a provider retry) -> duplicate:true
curl -X POST localhost:3000/api/v1/webhooks/provider -H 'content-type: application/json' \
  -d "{\"eventId\":\"evt-1\",\"messageId\":\"$MSG\",\"status\":\"SENT\",\"occurredAt\":\"2026-11-26T10:00:00Z\"}"

# 4. inspect
curl localhost:3000/api/v1/messages/$MSG -H 'x-tenant-id: tenant-a'
```
