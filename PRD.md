# PRD: UPIC Emergency Dental Matching Platform

**Version:** 2.1  
**Date:** 2026-06-19  
**Status:** Implemented (reflects actual codebase)  
**Owner:** UPIC Product

---

## Table of Contents

1. [Business Problem](#1-business-problem)
2. [Users & Roles](#2-users--roles)
3. [Goals](#3-goals)
4. [Scope](#4-scope)
5. [System Architecture](#5-system-architecture)
6. [Technology Stack](#6-technology-stack)
7. [Routes & Pages](#7-routes--pages)
8. [API Reference](#8-api-reference)
9. [Data Models](#9-data-models)
10. [Case Lifecycle](#10-case-lifecycle)
11. [Matching Engine](#11-matching-engine)
12. [Risk Engine](#12-risk-engine)
13. [Outreach & Notification System](#13-outreach--notification-system)
14. [Admin Settings System](#14-admin-settings-system)
15. [Auth System](#15-auth-system)
16. [Worker Architecture](#16-worker-architecture)
17. [Real-Time (WebSocket)](#17-real-time-websocket)
18. [External Integrations](#18-external-integrations)
19. [Non-Functional Requirements](#19-non-functional-requirements)
20. [Functional Requirements](#20-functional-requirements)
21. [Acceptance Criteria](#21-acceptance-criteria)

---

## 1. Business Problem

Patients experiencing dental emergencies (acute pain, infection, broken teeth, bleeding) have no fast, reliable path to emergency care outside of hospital ERs. ER visits for dental issues cost 5–10× more and provide no dental treatment.

Dental offices that accept emergency walk-ins lack a reliable inbound demand channel.

**UPIC's solution:** A real-time emergency dental dispatch layer — a patient intake form, a rules-based matching engine, a provider outreach cascade, and an ops dashboard for human oversight. The platform validates whether:
- Patients complete a structured intake form under stress
- Providers toggle availability and respond to outreach within 30 minutes
- Cases can be matched and handed off within the target 30-minute SLA

---

## 2. Users & Roles

### 2.1 Patient (Consumer)

- Submits the intake form at `/intake`
- Selects from matched providers on `/intake` (step 2) or `/intake/confirm`
- Tracks case status and receives provider contact via SMS + email
- No login required

### 2.2 Provider

- Logs in at `/provider/login` (email + password)
- Views assigned cases, availability status, and outreach history on `/provider`
- Manages profile info and login credentials at `/provider/settings`
- Toggles availability via tokenized URL `/provider/toggle/:token` (no login required)
- Responds to outreach via tokenized accept/decline links (no login required)
- Updates case status (`contacted`, `appointment_scheduled`) via `/provider/cases`

### 2.3 Ops / Admin

- Logs in at `/admin/login` (email + password)
- Monitors full case queue at `/admin` across all statuses
- Reviews case detail, match results, outreach log, notes, and status history
- Can manually trigger matching, send outreach, assign providers, close/reopen cases, add notes
- Manages provider directory at `/admin/providers`
- Manages ops user accounts at `/admin/users`

---

## 3. Goals

| # | Goal | Metric | Target |
|---|------|--------|--------|
| G1 | Prove patient demand | Cases submitted/day | ≥5/day |
| G2 | Provider engagement | Acceptance rate | ≥60% within 30 min |
| G3 | SLA compliance | Time submission → handoff | ≤30 min for ≥80% of cases |
| G4 | Intake completion | Form completion rate | ≥70% of sessions |
| G5 | Ops efficiency | Manual interventions/case | ≤1 on average |
| G6 | Consumer clarity | Post-handoff confusion | ≤10% generate follow-up contacts |

---

## 4. Scope

### In Scope (Implemented)

- Patient intake form with multi-step provider selection
- Provider preview (match preview before case creation via `/api/cases/preview`)
- Case record creation with auto-tagging (urgency, risk level, issue categories)
- Provider directory with admin-managed profiles
- PostGIS-powered geospatial matching engine
- Provider outreach via SMS (Twilio) + email (SendGrid) with tokenized accept/decline links
- Outreach cascade — auto-contacts next ranked provider on decline or expiry
- Consumer notification with provider contact details on acceptance
- 24-hour post-handoff follow-up (SMS + email)
- Ops dashboard with real-time WebSocket updates
- Provider portal with case management and settings
- Ops user account management
- AWS S3 photo upload for patient intake
- Admin settings — runtime-configurable notification channels, outreach timing, and service/issue label CRUD

### Out of Scope

- Insurance verification or billing
- Online appointment scheduling / calendar sync
- Tele-dentistry or video consultation
- Native mobile app
- Multi-language support
- HIPAA BAA enforcement (MVP operates below PHI threshold by design)

---

## 5. System Architecture

```
┌──────────────────────────────────────────────────────────────────────┐
│                         CLIENTS                                       │
│   Patient (/intake)   Provider (/provider)   Ops (/admin)            │
└─────────────────────────────┬────────────────────────────────────────┘
                              │ HTTPS
                              ▼
┌──────────────────────────────────────────────────────────────────────┐
│              Next.js 16 App Router + Custom server.ts                 │
│  ┌─────────────┐  ┌──────────────────┐  ┌─────────────────────────┐  │
│  │   /intake   │  │  /provider (JWT) │  │  /admin (JWT)           │  │
│  └─────────────┘  └──────────────────┘  └─────────────────────────┘  │
│  ┌────────────────────────────────────────────────────────────────┐   │
│  │                  API Routes (/api/*)                           │   │
│  │  cases | providers | dashboard | outreach | webhooks          │   │
│  └────────────────────────────────────────────────────────────────┘   │
└────────────────┬───────────────────────────────┬─────────────────────┘
                 │                               │
                 ▼                               ▼
┌───────────────────────┐           ┌────────────────────────────────┐
│  PostgreSQL + PostGIS │           │      pg-boss Job Queue          │
│  (Prisma ORM)         │           │  ┌──────────┐  ┌────────────┐  │
└───────────────────────┘           │  │ Matcher  │  │ Outreach   │  │
                                    │  ├──────────┤  ├────────────┤  │
┌───────────────────────┐           │  │ Notifier │  │ Follow-up  │  │
│      AWS S3           │           │  ├──────────┤  └────────────┘  │
│  (photo uploads)      │           │  │ Expiry   │                   │
└───────────────────────┘           │  │ Cron     │                   │
                                    │  └──────────┘                   │
┌───────────────────────┐           └──────────┬─────────────────────┘
│  Socket.io Server     │                      │
│  (real-time ops UI)   │            ┌─────────┴──────────┐
└───────────────────────┘            │  Twilio  │ SendGrid │
                                     └──────────┴──────────┘
```

---

## 6. Technology Stack

| Layer | Technology |
|-------|-----------|
| Framework | Next.js 16 (App Router), React 19 |
| Server | Custom `server.ts` (tsx) with Socket.io integration |
| Database | PostgreSQL + PostGIS extension |
| ORM | Prisma 5 |
| Job Queue | pg-boss 12 (persistent, Postgres-backed) |
| Auth | NextAuth.js v5 — Credentials provider, JWT sessions |
| Password hashing | bcryptjs (cost factor 12) |
| Real-time | Socket.io 4 |
| SMS | Twilio Programmable Messaging |
| Email | SendGrid |
| Object Storage | AWS S3 (`@aws-sdk/client-s3`) |
| Geocoding | Google Maps Geocoding API (ZIP → lat/lng) |
| Validation | Zod |
| Styling | Tailwind CSS 3 |
| Language | TypeScript 5 |
| Runtime | Node.js ≥20 |

---

## 7. Routes & Pages

### Patient

| Route | Description |
|-------|-------------|
| `/` | Landing page — links to intake |
| `/intake` | Step 1: intake form; Step 2: provider selection with distance + service filters |
| `/intake/confirm` | Real-time case status tracker; provider selection for returning patients; provider contact on acceptance |
| `/outreach/accepted` | Provider accept confirmation page |
| `/outreach/declined` | Provider decline confirmation page |
| `/outreach/expired` | Token-expired page |

### Provider

| Route | Description |
|-------|-------------|
| `/provider/login` | Provider login (email + password) |
| `/provider` | Dashboard — availability toggle, stats, recent case activity, read-only practice info |
| `/provider/cases` | List of assigned cases; update status (contacted, appointment_scheduled) |
| `/provider/settings` | Edit practice info + manage login credentials (change password / email) |
| `/provider/toggle/:token` | Token-gated availability toggle (no login required) |

### Admin / Ops

| Route | Description |
|-------|-------------|
| `/admin/login` | Ops login |
| `/admin` | Case queue — tabbed by status; real-time WebSocket updates; case slide-over with full detail |
| `/admin/cases/:id` | Full-page case detail (patient info, matches with filters, outreach log, status history) |
| `/admin/providers` | Provider directory — create, view, edit, deactivate providers |
| `/admin/users` | Ops user management — create, edit, deactivate ops accounts |
| `/admin/settings` | System settings — notification channels per event, outreach timing, service label CRUD, issue category label CRUD |

---

## 8. API Reference

### Patient-Facing (Public)

| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/cases` | Create case; optional `selected_provider_id` triggers immediate outreach |
| POST | `/api/cases/preview` | Preview matched providers for a ZIP + issue without creating a case |
| GET | `/api/cases/:id/status` | Poll case status + provider selection state for confirm page; triggers outreach cascade immediately when expired token detected |
| POST | `/api/cases/:id/photo` | Upload case photo (multipart/form-data; JPEG/PNG ≤5 MB → AWS S3) |
| POST | `/api/cases/:id/select-provider` | Patient selects provider post-creation; enqueues outreach |
| GET | `/api/labels` | Fetch live service labels, issue labels, and `outreach_expiry_minutes` (used by intake/confirm pages) |

### Outreach Tokens (Public, token-gated)

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/outreach/accept/:token` | Provider accepts case (single-use, TTL = `outreach_expiry_minutes`) |
| GET | `/api/outreach/decline/:token` | Provider declines case; cascades to next ranked provider |
| GET/POST | `/api/providers/availability/:token` | Provider availability toggle page + update |

### Provider Portal (JWT auth — role: provider)

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/provider/me` | Fetch own profile + outreach logs |
| PATCH | `/api/provider/me` | Update own practice profile (cannot change `active`) |
| POST | `/api/provider/me/credentials` | Change password or login email (requires current password) |
| GET/PATCH | `/api/provider/availability` | Get/set own availability + notes |
| POST | `/api/provider/cases/:caseId/respond` | Accept or decline a case from provider portal |
| POST | `/api/provider/cases/:caseId/update-status` | Update case status to `contacted` or `appointment_scheduled` |

### Ops Dashboard (JWT auth — role: ops)

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/dashboard/cases` | List cases with status/urgency filters + pagination |
| GET | `/api/dashboard/cases/:id` | Full case detail (patient, matches, outreach logs, status history) |
| PATCH | `/api/dashboard/cases/:id` | Update case — close, duplicate, reopen, assign provider |
| POST | `/api/dashboard/cases/:id/match` | Re-trigger matching for a case |
| POST | `/api/dashboard/cases/:id/outreach` | Send outreach to specific provider IDs (max 5) |
| GET/POST | `/api/dashboard/cases/:id/notes` | List / add case notes |
| GET | `/api/dashboard/providers` | List all providers with pagination + filters |
| POST | `/api/dashboard/providers` | Create new provider |
| GET/PUT/DELETE | `/api/dashboard/providers/:id` | Get / update / soft-delete provider |
| GET | `/api/dashboard/users` | List ops users |
| POST | `/api/dashboard/users` | Create ops user |
| GET/PUT/DELETE | `/api/dashboard/users/:id` | Get / update / deactivate ops user |
| GET | `/api/dashboard/stats` | Dashboard summary stats (today's cases, SLA, provider availability) |
| GET | `/api/admin/settings` | Fetch all system settings + defaults (ops auth) |
| PATCH | `/api/admin/settings` | Update one or more system settings (ops auth) |

### Webhooks

| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/webhooks/twilio` | Inbound SMS webhook — captures follow-up YES/NO replies |

---

## 9. Data Models

### Case

| Field | Type | Notes |
|-------|------|-------|
| id | UUID | Primary key |
| caseNumber | String | Unique, e.g. `UPIC-000042` |
| status | String | See case lifecycle §10 |
| urgency | String | `urgent` \| `same_day` \| `next_day` |
| riskLevel | String | `critical` \| `high` \| `medium` \| `low` |
| issueCategories | String[] | `tooth_pain`, `swelling_infection`, `broken_tooth`, `bleeding`, `other` |
| issueOtherText | String? | Required when `other` selected |
| patientFirst/Last | String | |
| patientPhone | String | E.164 format |
| patientEmail | String | |
| patientZip | String | 5-digit |
| patientLocation | geometry(Point,4326) | PostGIS; geocoded from ZIP |
| insuranceText | String? | Free text |
| photoUrl | String? | AWS S3 URL |
| acceptedProviderId | UUID? | FK → Provider |
| opsNotes | String? | Ops internal notes |
| handedOffAt | DateTime? | |
| closedAt | DateTime? | |

### Provider

| Field | Type | Notes |
|-------|------|-------|
| id | UUID | |
| practiceName | String | |
| dentistFirst/Last | String | |
| phone | String | E.164 |
| email | String | |
| addressStreet/City/State/Zip | String | |
| location | geometry(Point,4326) | PostGIS; geocoded from address |
| serviceRadiusMiles | Int | 1–100 |
| emergencyServices | String[] | `tooth_pain`, `swelling_infection`, `broken_tooth`, `bleeding`, `extraction`, `root_canal`, `other_emergency` |
| availabilityNotes | String? | |
| acceptsNewPatients | Boolean | |
| available | Boolean | Live toggle state |
| availableUpdatedAt | DateTime? | Timestamp of last toggle |
| availabilityToken | String | Unique 32-byte token for toggle URL |
| active | Boolean | Soft-delete flag |

### User (Ops + Provider logins)

| Field | Type | Notes |
|-------|------|-------|
| id | UUID | |
| email | String | Unique login email |
| passwordHash | String | bcrypt, cost 12 |
| name | String | |
| role | String | `ops` \| `provider` |
| active | Boolean | |
| providerId | UUID? | FK → Provider (providers only) |

### CaseMatch

| Field | Type | Notes |
|-------|------|-------|
| caseId | UUID | FK → Case |
| providerId | UUID | FK → Provider |
| rank | Int | 1 = best match |
| score | Decimal | Composite score (0–100) |
| distanceMiles | Decimal | |
| matchedServices | String[] | Intersection of provider services + case issues |
| rationale | JSON | Score breakdown + filter pass/fail |

### OutreachLog

| Field | Type | Notes |
|-------|------|-------|
| caseId / providerId | UUID | |
| channel | String | `sms` \| `email` |
| status | String | `sent` \| `delivered` \| `accepted` \| `declined` \| `expired` \| `filled` \| `failed` |
| acceptToken / declineToken | String | 32-byte random tokens |
| tokenExpiresAt | DateTime | `outreach_expiry_minutes` from creation (default 15 min) |
| externalMsgId | String? | Twilio SID or SendGrid message ID |
| sentAt / respondedAt | DateTime | |

### SystemSetting

| Key | Type | Default | Notes |
|-----|------|---------|-------|
| `notify_contacted_channels` | `both`\|`sms`\|`email`\|`none` | `both` | Patient notification when provider contacts them |
| `notify_appointment_scheduled_channels` | `both`\|`sms`\|`email`\|`none` | `both` | Patient notification on appointment scheduled |
| `notify_appointment_rescheduled_channels` | `both`\|`sms`\|`email`\|`none` | `both` | Patient notification on reschedule |
| `notify_case_closed_channels` | `both`\|`sms`\|`email`\|`none` | `both` | Patient notification on case closed |
| `outreach_channels` | `both`\|`sms`\|`email` | `both` | Channel(s) used for provider outreach |
| `outreach_expiry_minutes` | number (5–120) | `15` | Token TTL + cascade trigger window |
| `followup_delay_hours` | number (1–168) | `24` | Delay before 24-hr follow-up job fires |
| `service_labels` | JSON string | 7 defaults | `Record<slug, displayLabel>` for emergency services |
| `issue_labels` | JSON string | 5 defaults | `Record<slug, displayLabel>` for issue categories |

Stored as key/value rows in `system_settings` table. All values are strings; numeric types are coerced. Managed via `/admin/settings` UI or `PATCH /api/admin/settings`.

### Other Models

- **CaseStatusHistory** — full audit trail of every status transition (from, to, changedBy, note)
- **CaseNote** — ops notes thread (body, author)
- **ConsumerNotification** — patient SMS/email notification records
- **FollowUpResponse** — 24-hr follow-up delivery + patient reply capture

---

## 10. Case Lifecycle

```
new_unassigned
    │
    ├─ (matching engine runs) ──► no_match           [ops alerted]
    │
    └─► matched_outreach_pending
            │
            ├─ (all declined) ──────────────────────► no_acceptance  [ops alerted]
            │
            ├─ (30-min expiry, cascade exhausted) ──► outreach_expired [ops alerted]
            │
            └─► provider_accepted
                    │
                    └─► handed_off
                            │
                            ├─► contacted              [provider updates]
                            │
                            └─► appointment_scheduled  [provider updates]

Any status ──► closed       [ops action]
Any status ──► duplicate    [ops action]
closed/duplicate ──► new_unassigned  [ops reopen]
```

**Status descriptions:**

| Status | Trigger |
|--------|---------|
| `new_unassigned` | Case created; matching queued |
| `matched_outreach_pending` | Matches found; outreach in progress |
| `no_match` | Zero eligible providers found |
| `no_acceptance` | All ranked providers declined |
| `outreach_expired` | 30-min window elapsed with no acceptance |
| `provider_accepted` | Provider clicked accept link |
| `handed_off` | Patient notified; provider contact details sent |
| `contacted` | Provider updated: patient contacted |
| `appointment_scheduled` | Provider updated: appointment confirmed |
| `closed` | Ops manually closed |
| `duplicate` | Ops marked as duplicate submission |

---

## 11. Matching Engine

**File:** `src/engines/matching.ts`

### Filter Criteria (all must pass)

1. `provider.active = true`
2. `provider.available = true`
3. `ST_DWithin(provider.location, case.patient_location, service_radius_miles × 1609.344)` — PostGIS geography distance
4. At least one `provider.emergency_services` value matches at least one `case.issue_categories` value

### Scoring Formula

```
score = (distance_score × 0.50) + (service_overlap_score × 0.30) + (recency_score × 0.20)

distance_score      = max(0, 100 − (distance_miles / service_radius_miles) × 100)
service_overlap_score = (matched_service_count / total_case_issue_count) × 100
recency_score       = max(0, 100 − (hours_since_toggle / 8) × 100)
```

### Output

- Top 10 providers ranked by score (stored in `case_matches`)
- Each match stores: rank, score, distance, matched services, full rationale JSON
- Tiebreak (within 0.5 pts): most recently toggled available first

### Dev Fallback

When Google Maps API key is a placeholder, a hardcoded ZIP→coords table is used (`90210`, `90046`, `90067`, `12345`) so matching works locally without credentials.

---

## 12. Risk Engine

**File:** `src/engines/risk.ts`

Assigns `riskLevel` at case creation from urgency + highest-severity issue.

```
risk_score = urgency_weight + issue_weight

urgency_weight:   urgent=50, same_day=25, next_day=10
issue_weight (highest applies): swelling_infection=30, bleeding=25, tooth_pain=15, broken_tooth=10, other=5

risk_level: ≥70 → critical, ≥45 → high, ≥25 → medium, <25 → low
```

---

## 13. Outreach & Notification System

### Patient-Initiated Outreach Flow

1. Patient submits intake form at `/intake`
2. `/api/cases/preview` returns matched providers (no case created yet)
3. Patient selects a provider
4. `/api/cases` creates case with `selected_provider_id`; enqueues `match` job
5. Matcher runs → stores matches → transitions to `matched_outreach_pending`
6. Patient confirmed their selection → `/api/cases/:id/select-provider` enqueues `outreach` job
7. Outreach worker sends SMS (primary) + email (fallback) to selected provider
8. Provider accepts → case → `provider_accepted` → notifier worker fires
9. Notifier sends patient SMS + email with provider contact → case → `handed_off`
10. 24-hr follow-up enqueued

### Cascade Logic (`src/lib/outreachCascade.ts`)

On decline or expiry, `notifyNextProvider()`:
- Finds next ranked match not yet contacted
- Pre-creates `outreachLog` (tokens reserved)
- Enqueues `outreach` job for that provider

If no more providers remain → case → `no_acceptance` or `outreach_expired`

### Outreach Message Content

- **SMS:** ZIP, urgency label, issue summary, accept URL, decline URL, expiry notice (duration from `outreach_expiry_minutes` setting)
- **Email:** Styled HTML + plain text; same content; teal-branded UPIC template; expiry duration also dynamic
- Issue and service labels in messages use live values from `issue_labels` / `service_labels` settings
- Patient's last name, phone, and email are **never** included in provider outreach (privacy)

### Token Security

- Accept/decline tokens: 32-byte cryptographically random (`crypto.randomUUID()`-based)
- Single-use; TTL = `outreach_expiry_minutes` (default 15 min, configurable 5–120 min)
- Availability toggle tokens: permanent per provider, revocable by admin

### Cascade Triggering

Cascade (marking logs expired + contacting next provider) is triggered by **two independent mechanisms**:

1. **Status poll** (`GET /api/cases/:id/status`): when the patient's confirm page polls and detects a `sent` log with `tokenExpiresAt ≤ now`, it atomically marks it `expired` and fires `notifyNextProvider` as a fire-and-forget side effect. Race-safe: uses `updateMany` with row count check so only the first concurrent caller triggers the cascade.
2. **Expiry cron** (every 5 min): safety net — finds any remaining stalled cases, handles closure when all providers are exhausted (`outreach_expired` / `no_acceptance`).

---

## 14. Admin Settings System

**Files:** `src/lib/settings.ts`, `src/app/admin/(dashboard)/settings/page.tsx`, `src/app/api/admin/settings/route.ts`, `src/lib/labelsContext.tsx`, `src/lib/labelDefaults.ts`, `src/app/api/labels/route.ts`

### Overview

All runtime-configurable values are stored in the `system_settings` table as key/value string rows and accessed via `getSettings()` (server) or `/api/labels` (client). Changes take effect on the next request with no redeploy.

### Settings UI Tabs (`/admin/settings`)

| Tab | Controls |
|-----|----------|
| **Notifications** | Per-event patient notification channel (`both` / `sms` / `email` / `none`) for 4 events: Provider Contacted, Appointment Scheduled, Appointment Rescheduled, Case Closed. Also outreach channel for provider outreach (`both` / `sms` / `email`). |
| **Outreach** | `outreach_expiry_minutes` (5–120, quick-picks: 15/30/60/90 min) and `followup_delay_hours` (1–168, quick-picks: 12/24/48/72 h) |
| **Services** | Full CRUD for emergency service labels — add (slug auto-generated from label), rename, delete |
| **Issues** | Full CRUD for issue category labels — same pattern |

### Label Distribution

Labels are consumed in three contexts:

| Context | Mechanism |
|---------|-----------|
| Admin + Provider dashboards (authenticated) | `getSettings()` in server layout → `LabelsProvider` React context → `useLabels()` hook; also carries `outreachExpiryMinutes` |
| Patient intake / confirm (no auth layout) | Fetch `GET /api/labels` on mount; defaults pre-loaded from `labelDefaults.ts` for instant render |
| Outreach worker (server background job) | `getSettings()` called per job run; labels embedded in SMS/email bodies |

### Extending Labels

Service and issue labels are stored as `Record<slug, displayLabel>` JSON strings. Adding or removing a label modifies only the JSON — no schema migration required. The `IssueCategory` and `EmergencyService` TypeScript types are `string` (not enum literals) to accommodate dynamic values.

---

## 15. Auth System

**File:** `src/lib/auth.ts` (NextAuth.js v5)

Two credential providers:

| Provider ID | Role | Guard |
|-------------|------|-------|
| `ops` | Ops staff | `role = 'ops'`, `active = true` |
| `provider` | Dental provider | `role = 'provider'`, `active = true`, `providerId` not null |

- **Session strategy:** JWT, 8-hour TTL
- **Cookie:** `HttpOnly`, `Secure` (production), `SameSite=Strict`
- **Password:** bcrypt hash, cost factor 12
- **JWT payload:** `id`, `role`, `providerId` (providers only)
- **Provider credential management:** `POST /api/provider/me/credentials` — change password or email, requires current password verification

---

## 16. Worker Architecture

All workers run via **pg-boss** (Postgres-backed job queue). Registered in `src/workers/index.ts`.

| Worker | Queue | Trigger | Responsibility |
|--------|-------|---------|----------------|
| `matcher` | `match` | Case creation or manual ops trigger | Geocode ZIP, PostGIS candidate query, score + rank, store matches, transition status |
| `outreach` | `outreach` | After patient provider selection or cascade | Send SMS + email to provider(s) with tokenized accept/decline links |
| `notifier` | `notify` | After provider accepts | Send patient SMS + email with provider contact; transition to `handed_off`; enqueue follow-up |
| `followup` | `followup` (delayed 24h) | After `handed_off` | Send 24-hr follow-up SMS + email; capture response stub |
| `expiryCron` | `expiry-cron` (every 5 min) | Scheduled | Mark expired outreach logs; cascade to next provider; close stalled cases |

All workers include:
- Idempotency guards (skip if already processed)
- Dev-mode credential detection (logs to console instead of sending real SMS/email)
- Structured JSON logging (`level`, `event`, `caseId`, `jobId`)

---

## 17. Real-Time (WebSocket)

**File:** `src/lib/socket.ts`, `src/components/dashboard/RealTimeProvider.tsx`

- Socket.io server mounted on the custom Node.js server
- Ops dashboard clients join room `ops` on connect
- Events emitted by workers and API handlers:

| Event | Payload | Trigger |
|-------|---------|---------|
| `case.matched` | `{ caseId, matchCount }` | Matcher completes |
| `case.no_match` | `{ caseId }` | Zero matches found |
| `case.no_acceptance` | `{ caseId, caseNumber }` | All providers declined |
| `case.outreach_expired` | `{ caseId, caseNumber }` | 30-min SLA expired |
| `case.handed_off` | `{ caseId, caseNumber, providerName }` | Patient notified |
| `case.status_changed` | `{ caseId, fromStatus, toStatus }` | Any status transition |

---

## 18. External Integrations

### Twilio (SMS)

- **Outreach:** Sends accept/decline links to providers
- **Patient notification:** Sends provider contact details on acceptance
- **Follow-up:** Sends 24-hr care confirmation request
- **Inbound webhook:** `POST /api/webhooks/twilio` captures patient YES/NO replies
- **Dev mode:** Detected via placeholder `TWILIO_ACCOUNT_SID`; messages logged to console only

### SendGrid (Email)

- **Outreach:** HTML + plain text with branded template; accept/decline buttons
- **Patient notification:** Styled email with provider card, phone, address
- **Follow-up:** YES/NO email with mailto links
- **Dev mode:** Detected via placeholder `SENDGRID_API_KEY`; messages logged only

### AWS S3 (Object Storage)

- Patient photo uploads (JPEG/PNG, max 5 MB)
- Public URL: `https://{AWS_S3_BUCKET}.s3.{AWS_REGION}.amazonaws.com/photos/{caseId}/{uuid}.{ext}`
- Cache-Control: `public, max-age=31536000, immutable`
- Env vars: `AWS_REGION`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_S3_BUCKET`

### Google Maps Geocoding API

- Converts patient ZIP codes and provider addresses to `(lat, lng)` for PostGIS
- Falls back to hardcoded ZIP table in dev mode when key is placeholder
- **File:** `src/lib/geocoding.ts`

### PostgreSQL + PostGIS

- `ST_DWithin` for radius-based provider candidate queries (geography type, meters)
- `ST_Distance` for exact distance calculation in miles
- `ST_MakePoint` / `ST_SetSRID` for storing geocoded locations
- GIST indexes on `providers.location` and `cases.patient_location`

---

## 19. Non-Functional Requirements

### Performance

| Requirement | Target |
|-------------|--------|
| Intake form TTI (4G mobile) | ≤2 seconds |
| Case creation API P95 latency | ≤500 ms |
| Matching engine (trigger → matches stored) | ≤10 seconds |
| Outreach dispatch (match → first SMS) | ≤30 seconds |
| Consumer notification (acceptance → patient SMS) | ≤60 seconds |
| Dashboard first paint | ≤3 seconds |
| WebSocket event → UI update | ≤5 seconds |

### Security

- TLS 1.2+ in transit; AES-256 at rest
- Accept/decline tokens: 256-bit entropy, single-use, TTL = `outreach_expiry_minutes` (default 15 min)
- Availability tokens: permanent per provider, revocable by admin
- JWT sessions: `HttpOnly`, `Secure`, `SameSite=Strict`, 8-hr TTL
- Rate limiting on intake: 5 submissions per IP per hour (`src/lib/rateLimit.ts`)
- No patient last name, phone, or email in outreach messages

### Accessibility

- WCAG 2.1 AA on intake form
- All fields labeled; errors via `aria-describedby`
- Keyboard-navigable; contrast ratio ≥4.5:1

### Browser Support

- Patient intake: Chrome/Safari/Firefox latest 2; iOS Safari 15+; Android Chrome 100+
- Ops dashboard: Chrome/Firefox/Edge desktop

### Availability

- Patient intake: 99.5% uptime
- Ops dashboard: 99% during business hours (8 AM–8 PM local)

---

## 20. Functional Requirements

### FR-1: Patient Intake

- **FR-1.1** Intake form collects: ZIP (5-digit), issue categories (≥1 of 5 options), urgency (3 options), first/last name, phone (US, E.164 normalized), email, optional photo (JPEG/PNG ≤5 MB), optional insurance text
- **FR-1.2** Form shows matched providers before case creation via `/api/cases/preview`
- **FR-1.3** Provider list shows distance + service filters (distance pills: All/≤5mi/≤10mi/≤20mi; service chips)
- **FR-1.4** Case created with `selected_provider_id` triggers immediate outreach to that provider
- **FR-1.5** If no providers found at preview, case created directly and ops follows up
- **FR-1.6** Patient redirected to `/intake/confirm` to track status
- **FR-1.7** Confirm page polls every 15 seconds; shows live outreach status, provider contact on acceptance
- **FR-1.8** Rate limited to 5 submissions per IP per hour

### FR-2: Provider Directory

- **FR-2.1** Ops creates providers with full profile; system geocodes address to PostGIS point
- **FR-2.2** Provider availability toggleable via tokenized URL (no login); note supported (max 200 chars)
- **FR-2.3** Provider logs in to portal; edits own practice info and login credentials
- **FR-2.4** Provider can update case status to `contacted` or `appointment_scheduled`
- **FR-2.5** Ops can soft-delete (deactivate) providers; deactivated providers excluded from all matching

### FR-3: Matching

- **FR-3.1** Matching triggered automatically on case creation and manually by ops
- **FR-3.2** Filter: active, available, within service radius, at least one service overlap
- **FR-3.3** Score: distance (50%) + service overlap (30%) + availability recency (20%)
- **FR-3.4** Top 10 matches stored with rationale; case transitions to `matched_outreach_pending`
- **FR-3.5** Zero matches → `no_match` + ops WebSocket alert

### FR-4: Outreach

- **FR-4.1** Outreach sent simultaneously to selected provider(s) via SMS (primary) + email (fallback); channel controlled by `outreach_channels` setting
- **FR-4.2** Messages include: ZIP, urgency, issue summary, tokenized accept/decline URLs (no patient PII); issue/service labels and expiry duration are dynamic from settings
- **FR-4.3** Tokens are single-use; TTL = `outreach_expiry_minutes` (default 15 min, configurable 5–120 min)
- **FR-4.4** First acceptance wins; other open logs set to `filled`; filled providers notified
- **FR-4.5** Decline triggers cascade to next ranked uncontacted provider
- **FR-4.6** Cascade triggered immediately when confirm page status poll detects expired token; expiry cron (every 5 min) is a safety net for case closure
- **FR-4.7** If all providers decline → `no_acceptance`; if time expires → `outreach_expired`; both alert ops

### FR-5: Consumer Notification

- **FR-5.1** On `provider_accepted`: patient receives SMS + email with provider name, phone, address, dentist name
- **FR-5.2** Case transitions to `handed_off` after notification sent
- **FR-5.3** 24-hr follow-up sent via SMS + email; YES/NO inbound SMS captured via Twilio webhook

### FR-6: Ops Dashboard

- **FR-6.1** Case queue tabbed by status; real-time updates via WebSocket
- **FR-6.2** Case slide-over: full patient data, provider matches with availability + distance filters, outreach log, notes, status history
- **FR-6.3** Ops actions: re-trigger match, send outreach, assign provider, add note, close, duplicate, reopen
- **FR-6.4** Provider panel: create, edit, deactivate; full profile management
- **FR-6.5** User management: create/edit/deactivate ops accounts; bcrypt-hashed passwords

### FR-7: Provider Portal

- **FR-7.1** Provider dashboard shows availability toggle, stats (pending/accepted/declined cases), recent activity, read-only practice info
- **FR-7.2** Settings page: editable practice info, change password, change login email (both require current password)
- **FR-7.3** My Cases page: view assigned cases, update status; expired-token outreach shown as Expired client-side without waiting for cron

### FR-8: Admin Settings

- **FR-8.1** Ops can configure patient notification channels independently per event (Contacted, Appointment Scheduled, Rescheduled, Case Closed)
- **FR-8.2** Ops can configure provider outreach channel (SMS / Email / Both)
- **FR-8.3** Ops can set `outreach_expiry_minutes` (5–120); applies to token TTL, cron cutoff, cascade trigger, and all UI copy
- **FR-8.4** Ops can set `followup_delay_hours` (1–168); applies to the pg-boss `startAfter` delay on follow-up jobs
- **FR-8.5** Ops can add, rename, and delete emergency service labels; changes reflected immediately in intake form, provider profiles, outreach messages, and all dashboards
- **FR-8.6** Ops can add, rename, and delete issue category labels; same live propagation as service labels
- **FR-8.7** All settings persist in `system_settings` table; defaults applied for any missing key via `SETTING_DEFAULTS`

---

## 21. Acceptance Criteria

### AC-1: Intake & Case Creation

| ID | Criterion |
|----|-----------|
| AC-1.1 | Submitting form with valid data creates a case and redirects to `/intake/confirm` within 500 ms |
| AC-1.2 | Provider preview returns matched list before case creation |
| AC-1.3 | Distance and service filters on provider list work client-side correctly |
| AC-1.4 | Case number format `UPIC-XXXXXX` shown on confirm page |
| AC-1.5 | 6th submission from same IP within 1 hr returns HTTP 429 |
| AC-1.6 | Photo upload: JPEG/PNG ≤5 MB accepted; URL stored on case; >5 MB or wrong type returns 400 |
| AC-1.7 | Confirm page polls every 15s and shows updated status without manual reload |

### AC-2: Matching

| ID | Criterion |
|----|-----------|
| AC-2.1 | Matching completes within 60s of case creation; `case_matches` rows stored |
| AC-2.2 | Provider outside service radius never appears in matches |
| AC-2.3 | Provider with no overlapping services never appears in matches |
| AC-2.4 | Scores match formula for known test inputs |
| AC-2.5 | Zero matches → case status `no_match`; ops receives socket alert |

### AC-3: Outreach

| ID | Criterion |
|----|-----------|
| AC-3.1 | SMS + email sent to provider within 30s of outreach enqueue |
| AC-3.2 | Accept link is single-use (second click returns 410) |
| AC-3.3 | Accept link expires after `outreach_expiry_minutes` (default 15 min) |
| AC-3.4 | First acceptance wins; other providers notified "case filled" |
| AC-3.5 | Decline cascades to next ranked provider |
| AC-3.6 | Expiry cron closes stalled cases with correct status |
| AC-3.7 | Outreach message never contains patient last name, phone, or email |

### AC-4: Consumer Notification

| ID | Criterion |
|----|-----------|
| AC-4.1 | Patient SMS + email delivered within 60s of acceptance |
| AC-4.2 | Notification contains: practice name, dentist name, phone, address |
| AC-4.3 | Case moves to `handed_off`; ops dashboard updates within 5s |

### AC-5: Provider Portal

| ID | Criterion |
|----|-----------|
| AC-5.1 | Provider logs in and sees their own cases only |
| AC-5.2 | Availability toggle works from `/provider` and `/provider/toggle/:token` |
| AC-5.3 | Settings page saves practice info and reflects changes on reload |
| AC-5.4 | Change password requires correct current password; rejects wrong current password |
| AC-5.5 | Change email rejects duplicate emails already in use |

### AC-6: Ops Dashboard

| ID | Criterion |
|----|-----------|
| AC-6.1 | Case queue shows all status tabs with correct counts |
| AC-6.2 | Status changes appear without page refresh (WebSocket) |
| AC-6.3 | Provider match filters (availability + distance) work in slide-over |
| AC-6.4 | Manual assign moves case to `provider_accepted` and triggers notification |
| AC-6.5 | Notes persist after page reload |
| AC-6.6 | Ops can reopen closed/duplicate case to `new_unassigned` |

---

*End of PRD — UPIC Emergency Dental Matching Platform v2.0*  
*Reflects codebase state as of 2026-06-18*
