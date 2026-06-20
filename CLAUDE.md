# CLAUDE.md

@AGENTS.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev          # Start dev server (Next.js + Socket.io) on http://localhost:3010
npm run build        # Production Next.js build
npm run typecheck    # tsc --noEmit
npm run lint         # ESLint, zero warnings allowed
npm run format       # Prettier write
npm test             # Vitest unit tests (run once)
npm run test:watch   # Vitest in watch mode
npm run test:e2e     # Playwright end-to-end tests

# Run a single test file
npx vitest run tests/unit/matching.test.ts

# Database
npm run db:migrate   # prisma migrate dev (creates migration + applies)
npm run db:push      # prisma db push (no migration file — dev only)
npm run db:generate  # regenerate Prisma client after schema changes
npm run db:seed      # tsx prisma/seed.ts
npm run db:studio    # Prisma Studio UI
```

After any `prisma/schema.prisma` change, always run `npm run db:generate` before building.

## Architecture

### Server entry point

`server.ts` is the custom Node.js server — it boots Next.js, attaches Socket.io, initializes pg-boss, and imports the worker module in-process. Everything runs in a single process: no separate worker service needed in dev.

### Four authenticated portals + one public flow

| Portal | Route prefix | Auth role | Layout file |
|--------|-------------|-----------|-------------|
| Patient portal | `/patient` | `patient` | `src/app/patient/(dashboard)/layout.tsx` |
| Provider portal | `/provider` | `provider` | `src/app/provider/(dashboard)/layout.tsx` |
| Doctor portal | `/doctor` | `doctor` | `src/app/doctor/(dashboard)/layout.tsx` |
| Admin / Ops | `/admin` | `ops` | `src/app/admin/(dashboard)/layout.tsx` |
| Public intake | `/intake`, `/intake/confirm` | none | none |

All four authenticated portals share the same shell: dark sidebar + `BottomNav` (mobile). Pages use a slate hero header (`pb-20`) with content cards pulled up via `-mt-12`.

### Auth (`src/lib/auth.ts`)

NextAuth v5 with four separate `Credentials` providers (`ops`, `provider`, `patient`, `doctor`). JWT sessions (8-hour TTL). The provider JWT carries `providerId` and the doctor JWT carries `doctorId` so API routes can resolve identity without a DB lookup. The session type is extended in `src/types/next-auth.d.ts`.

### Database — two PostGIS fields

`Case.patientLocation` and `Provider.location` are `Unsupported("geometry(Point,4326)")`. They cannot be written via normal Prisma calls — always use `db.$executeRaw` with `ST_MakePoint`/`ST_SetSRID` for writes, and `db.$queryRaw` with `ST_DWithin`/`ST_Distance` for spatial queries. See `src/workers/matcher.ts` for the canonical pattern.

### Async pipeline (pg-boss)

Jobs flow through five queues:

```
Case created → [matching] → matches stored → [outreach] → provider responds
    → [notification] → patient notified → [followup] (delayed, post-close)
[expiry] cron runs every 5 min via boss.schedule('expiry', '*/5 * * * *')
```

Queue names: `matching`, `outreach`, `notification`, `followup`, `expiry`. Workers are in `src/workers/`. Enqueue helpers are in `src/lib/queue.ts`. All queues have `retryLimit: 3` with backoff. `matching` uses `singletonKey` to deduplicate re-triggers.

### Outreach cascade (`src/lib/outreachCascade.ts`)

`notifyNextProvider(caseId)` finds the next uncontacted ranked match and pre-creates an `OutreachLog` with `status: 'sent'` before enqueuing the outreach job. This lets the confirm-page status poll show "currently notifying X" immediately. The outreach worker detects the pre-created log by `externalMsgId === null` and reuses its tokens.

Cascade is triggered from two places: the status-poll API (`GET /api/cases/:id/status`) when it detects an expired token, and the expiry cron as a safety net.

### Provider portal and OutreachLogs

The provider portal (`/api/provider/me`) surfaces cases **only through `OutreachLog` records**. A case that lacks an outreach log for a given provider is invisible to them. This means any code path that assigns a provider (e.g., admin direct-assign) must create or update an `OutreachLog` with `status: 'accepted'` for that provider, and mark other `sent` logs as `filled`.

### Runtime settings (`src/lib/settings.ts`)

All configurable values (notification channels, outreach expiry, label JSON) live in `system_settings` (key/value table). `getSettings()` reads them all; `SETTING_DEFAULTS` provides fallbacks. Client components fetch `/api/labels` for the label subset. Authenticated layouts inject labels via `LabelsProvider` → `useLabels()` hook.

### Scoring engine (`src/engines/matching.ts`)

Pure functions: `scoreProvider()` and `rankProviders()`. No DB calls. Formula: `distance(50%) + service_overlap(30%) + availability_recency(20%)`. Top 10 results stored in `CaseMatch`. The worker (`src/workers/matcher.ts`) handles geocoding and the raw PostGIS query.

### Schemas / validation

Zod schemas in `src/schemas/`. Used in both API routes (server) and intake form (client). `src/types/index.ts` holds all shared TypeScript types — API response shapes, job payloads, socket event payloads.

### Dev mode detection

Twilio/SendGrid workers check for placeholder credentials (`TWILIO_ACCOUNT_SID` starting with `AC` vs `placeholder`) and log to console instead of sending real messages. Google Maps geocoding falls back to a hardcoded ZIP→coords table when the API key is a placeholder.

## Key conventions

- All Prisma model fields use `@map("snake_case")` — JS properties are camelCase, DB columns are snake_case.
- `CaseNote.parentId` is a self-referential FK for patient reply threading. Notes with `followUp: true` are the only ones patients can reply to.
- `OutreachLog.channel` is a plain string (`'sms' | 'email' | 'admin'`), not an enum in the schema.
- Socket.io events are emitted to room `'ops'` only — the admin dashboard listens; provider/patient portals poll.
- Unit tests live in `tests/unit/` and cover engines and lib utilities only — `src/app/**` and `src/components/**` are excluded from coverage.
