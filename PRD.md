# PRD: UPIC Emergency Dental Matching Platform

**Version:** 3.1  
**Date:** 2026-06-21  
**Status:** Design Phase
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
11. [Matching Engine v2](#11-matching-engine-v2)
12. [Risk Engine](#12-risk-engine)
13. [Outreach & Notification System](#13-outreach--notification-system)
14. [Admin Settings System](#14-admin-settings-system)
15. [Auth System](#15-auth-system)
16. [Worker Architecture](#16-worker-architecture)
17. [Real-Time (WebSocket)](#17-real-time-websocket)
18. [External Integrations](#18-external-integrations)
19. [UI Component System](#19-ui-component-system)
20. [Non-Functional Requirements](#20-non-functional-requirements)
21. [Functional Requirements](#21-functional-requirements)
22. [Acceptance Criteria](#22-acceptance-criteria)
23. [Doctor Portal](#23-doctor-portal)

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
- **Optionally registers** at `/patient/register` to access a persistent case portal
- Logs in at `/patient/login` to view all cases linked to their email
- Replies to provider/ops follow-up notes from within the patient portal
- Submits post-close satisfaction surveys at `/patient/cases/:id`
- Manages account sessions (view + revoke active login sessions)
- If email on intake matches an existing patient account, case is **auto-linked** at submission

### 2.2 Provider

- Logs in at `/provider/login` (email + password)
- Views assigned cases, availability status, and outreach history on `/provider`
- Manages profile info and login credentials at `/provider/settings`
- Toggles availability via tokenized URL `/provider/toggle/:token` (no login required)
- Responds to outreach via tokenized accept/decline links (no login required)
- Updates case status (`contacted`, `appointment_scheduled`, `closed`) via `/provider/cases`
- Assigns doctors to accepted cases; supports manual, auto, round-robin, least-loaded, and specialty assignment modes
- Manages their doctor roster at `/provider/doctors`
- Configures business hours at `/provider/schedule` and case capacity at `/provider/capacity`
- Views practice analytics at `/provider/analytics`
- Manages appointments (Appointment Scheduled and closed only) at `/provider/appointments`
- Adds notes to accepted cases; marks notes as follow-up messages for patient reply
- Triggers post-close follow-up (within 7 days of case close)
- Manages active login sessions

### 2.3 Doctor

- Individual dentist employed by or affiliated with a Provider practice
- Logs in at `/doctor/login` (email + password)
- Views assigned cases and their status at `/doctor`
- Manages own cases (update status) at `/doctor/cases`
- Manages personal profile (name, DOB, sex, phone, specialties, availability) at `/doctor/settings`
- Surfaced via provider outreach; `DoctorAssignment` records and `OutreachLog.doctorId` track which doctor handles a case
- Can advance a case to `appointment_confirmed` (doctor-only status)

### 2.4 Ops / Admin

- Logs in at `/admin/login` (email + password)
- Monitors full case queue at `/admin` across all statuses; real-time WebSocket updates
- Reviews case detail, match results, outreach log, notes, and status history
- Can manually trigger matching, send outreach, assign providers, close/reopen cases
- Creates, edits, and deletes any case note; marks notes as follow-up messages for patient
- Manages provider directory at `/admin/providers`
- Manages doctor directory at `/admin/doctors`
- Manages ops user accounts at `/admin/users`
- Views and manages contact form submissions at `/admin/contact`
- Views system-wide analytics at `/admin/analytics`
- Monitors system health at `/admin/system`
- Revokes any user's active sessions
- Triggers post-close follow-up (within 7 days of case close)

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
| G7 | Patient satisfaction | Post-close survey rating | ≥4.0/5.0 avg |
| G8 | Duplicate suppression | Duplicate case rate | ≤5% of submissions |

---

## 4. Scope

### In Scope (Implemented)

- Patient intake form with multi-step provider selection
- Provider preview (match preview before case creation via `/api/cases/preview`)
- Case record creation with auto-tagging (urgency, risk level, issue categories)
- Provider directory with admin-managed profiles
- PostGIS-powered geospatial matching engine **v2** (capacity + performance + business hours filters)
- Provider outreach via SMS (Twilio) + email (SendGrid) with tokenized accept/decline links
- Outreach cascade — auto-contacts next ranked provider on decline or expiry
- Consumer notification with provider contact details on acceptance
- Post-close follow-up (SMS + email, 7-day window, triggerable by ops or provider)
- Ops dashboard with real-time WebSocket updates
- Provider portal with case management, notes, appointments, schedule, capacity, and analytics
- **Doctor portal** — individual dentist login, case management, personal profile + specialties
- **Doctor assignment** — manual/auto/round-robin/least-loaded/specialty assignment modes; `DoctorAssignment` audit trail
- **Patient portal** — login, registration, case list, case detail, note replies, survey, session management
- **Case-user linking** — cases auto-linked to patient accounts by email at intake or registration
- **Contact form** with stateless HMAC math CAPTCHA and honeypot; submissions in admin dashboard
- **Per-role case notes** — admin (full CRUD), provider (create + edit own), patient (reply + edit own)
- **Follow-up note threading** — notes marked `followUp` enable patient inline replies
- **Patient satisfaction survey** — post-close 5-point survey; results feed provider performance metrics
- **Duplicate detection** — scoring engine flags likely duplicate submissions within 24-hour window
- **Provider capacity management** — daily/weekly/max-open-case limits enforced in matching
- **Provider schedule management** — business hours per day (with lunch breaks); matcher respects hours
- **Provider performance metrics** — nightly computation of acceptance rate, response time, patient rating
- **Analytics dashboards** — system-wide (admin) and per-provider; KPIs, utilization, duplicates, satisfaction
- **Session management** — `UserSession` tracking; users can view and revoke active sessions
- **Consent tracking** — `ConsentRecord` captures T&C/privacy acceptance with IP and user-agent
- **Provider RBAC** — team roles (owner, manager, front_desk, dentist) gate portal actions
- Ops user account management
- AWS S3 photo upload for patient intake
- Admin settings — runtime-configurable notification channels, outreach timing, and service/issue label CRUD
- Landing page with live provider availability showcase
- **Doctor portal** — individual dentist login, case management, personal profile + availability; provider can manage their doctors roster
- **Doctor model** — distinct entity under a Provider; `User.doctorId` FK, `OutreachLog.doctorId` tracks case assignment
- **Admin doctor management** — full CRUD for doctors at `/admin/doctors`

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
┌──────────────────────────────────────────────────────────────────────────┐
│                              CLIENTS                                      │
│  Patient (/intake, /patient)  Provider (/provider)  Doctor (/doctor)     │
│                              Ops (/admin)                                 │
└──────────────────────────────────┬───────────────────────────────────────┘
                                   │ HTTPS
                                   ▼
┌──────────────────────────────────────────────────────────────────────────┐
│              Next.js 16 App Router + Custom server.ts                     │
│  ┌──────────┐  ┌────────────────┐  ┌──────────────┐  ┌───────────────┐  │
│  │ /intake  │  │ /patient (JWT) │  │/provider(JWT)│  │ /doctor (JWT) │  │
│  └──────────┘  └────────────────┘  └──────────────┘  └───────────────┘  │
│                                               ┌───────────────────────┐  │
│                                               │     /admin (JWT)      │  │
│                                               └───────────────────────┘  │
│  ┌──────────────────────────────────────────────────────────────────┐    │
│  │                  API Routes (/api/*)                             │    │
│  │  cases | patient | provider | doctor | dashboard | outreach      │    │
│  │  admin | webhooks                                                │    │
│  └──────────────────────────────────────────────────────────────────┘    │
└────────────────┬────────────────────────────────┬────────────────────────┘
                 │                                │
                 ▼                                ▼
┌───────────────────────┐            ┌────────────────────────────────────┐
│  PostgreSQL + PostGIS │            │        pg-boss Job Queue            │
│  (Prisma ORM)         │            │  ┌──────────┐  ┌────────────────┐  │
└───────────────────────┘            │  │ Matcher  │  │ Outreach       │  │
                                     │  ├──────────┤  ├────────────────┤  │
┌───────────────────────┐            │  │ Notifier │  │ Follow-up      │  │
│      AWS S3           │            │  ├──────────┤  ├────────────────┤  │
│  (photo uploads)      │            │  │ Expiry   │  │ Duplicate Det. │  │
└───────────────────────┘            │  ├──────────┤  ├────────────────┤  │
                                     │  │ Perf.    │  │ (Cron workers) │  │
┌───────────────────────┐            │  └──────────┘  └────────────────┘  │
│  Socket.io Server     │            └──────────┬─────────────────────────┘
│  (real-time ops UI)   │                       │
└───────────────────────┘             ┌──────────┴──────────┐
                                      │  Twilio  │ SendGrid │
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
| Auth | NextAuth.js v5 — Credentials providers (ops / provider / patient / doctor), JWT sessions |
| MFA | otplib + qrcode (TOTP-based) |
| Password hashing | bcryptjs (cost factor 12) |
| Real-time | Socket.io 4 |
| SMS | Twilio Programmable Messaging |
| Email | SendGrid |
| Object Storage | AWS S3 (`@aws-sdk/client-s3`) |
| Geocoding | Google Maps Geocoding API (ZIP → lat/lng) |
| Validation | Zod |
| Styling | Tailwind CSS 3 |
| UI Components | Custom component system — `Input`, `Textarea`, `Select`, `DatePicker`, `TimePicker` |
| Language | TypeScript 5 |
| Runtime | Node.js ≥20 |

---

## 7. Routes & Pages

### Patient (Public)

| Route | Description |
|-------|-------------|
| `/` | Landing page — live provider showcase, CTA to intake |
| `/intake` | Step 1: intake form; Step 2: provider selection with distance + service filters |
| `/intake/confirm` | Real-time case status tracker; provider contact on acceptance |
| `/outreach/accepted` | Provider accept confirmation page |
| `/outreach/declined` | Provider decline confirmation page |
| `/outreach/expired` | Token-expired page |

### Patient Portal (auth — role: patient)

Layout: dark sidebar (desktop) + `BottomNav` (mobile). Slate hero headers + pull-up glassmorphism content cards on all dashboard pages.

| Route | Description |
|-------|-------------|
| `/patient/login` | Patient login (email + password) |
| `/patient/register` | Patient registration; auto-links existing cases by email |
| `/patient/cases` | List of all cases linked to the patient account |
| `/patient/cases/:id` | Case detail — status, provider info, appointment, notes + reply thread, follow-up responses, satisfaction survey, timeline |
| `/patient/settings` | Patient profile settings — DOB, sex, phone, full address; session management |

### Provider

Layout: dark sidebar (desktop) + `BottomNav` (mobile).

| Route | Description |
|-------|-------------|
| `/provider/login` | Provider login (email + password) |
| `/provider` | Dashboard — availability toggle, stats, recent case activity, read-only practice info |
| `/provider/cases` | My Cases — tabbed by status; status update via right-side slide-over; assign-doctor panel; add/edit notes; Reassign / Return actions |
| `/provider/appointments` | Appointments — `appointment_scheduled` (upcoming) and `closed` (completed); Reschedule and Mark as Treated actions |
| `/provider/schedule` | Business hours configuration — per day of week with optional lunch break |
| `/provider/capacity` | Capacity settings — daily/weekly limits, max open cases, same-day slots |
| `/provider/analytics` | Practice analytics — acceptance rate, response time, patient rating, utilization |
| `/provider/settings` | Edit practice info + manage login credentials (change password / email) + session management |
| `/provider/toggle/:token` | Token-gated availability toggle (no login required) |

### Doctor

Layout: dark sidebar (desktop) + `BottomNav` (mobile).

| Route | Description |
|-------|-------------|
| `/doctor/login` | Doctor login (email + password) |
| `/doctor` | Dashboard — assigned case stats, upcoming appointments, needs-action count |
| `/doctor/cases` | My Cases — tabbed by status; status updates via slide-over (including `appointment_confirmed`) |
| `/doctor/settings` | Personal profile (name, DOB, sex, phone, specialties, `acceptingEmergencyCases`) + credential management |

### Admin / Ops

Layout: dark sidebar (desktop) + `BottomNav` (mobile).

| Route | Description |
|-------|-------------|
| `/admin/login` | Ops login |
| `/admin` | Case queue — tabbed by status; real-time WebSocket updates; case slide-over with full detail |
| `/admin/cases/:id` | Full-page case detail (patient info, matches with filters, outreach log, status history) |
| `/admin/providers` | Provider directory — create, view, edit, deactivate providers |
| `/admin/doctors` | Doctor directory — create, view, edit, deactivate doctors (linked to a provider) |
| `/admin/users` | Ops user management — create, edit, deactivate accounts (`ops`, `provider`, `patient`, `doctor` roles) |
| `/admin/contact` | Contact form submissions — view, mark as read |
| `/admin/analytics` | System-wide KPIs — cases, match rates, handoff times, satisfaction, duplicates, provider utilization |
| `/admin/system` | System health, session management, logs/diagnostics |
| `/admin/settings` | System settings — notification channels per event, outreach timing, service/issue label CRUD |

---

## 8. API Reference

### Public

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/captcha` | Generate HMAC-signed math challenge `{ token, question }`; 10-min TTL |
| POST | `/api/cases` | Create case; optional `selected_provider_id` triggers immediate outreach; auto-links to patient account by email; enqueues duplicate detection |
| POST | `/api/cases/preview` | Preview matched providers for a ZIP + issue without creating a case |
| GET | `/api/cases/:id/status` | Poll case status + provider selection state; triggers outreach cascade on expired token |
| POST | `/api/cases/:id/photo` | Upload case photo (multipart/form-data; JPEG/PNG ≤5 MB → AWS S3) |
| POST | `/api/cases/:id/select-provider` | Patient selects provider post-creation; enqueues outreach |
| POST | `/api/contact` | Submit contact form; validates HMAC CAPTCHA + honeypot; creates ContactMessage |
| GET | `/api/labels` | Fetch live service labels, issue labels, and `outreach_expiry_minutes` |

### Outreach Tokens (Public, token-gated)

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/outreach/accept/:token` | Provider accepts case (single-use, TTL = `outreach_expiry_minutes`) |
| GET | `/api/outreach/decline/:token` | Provider declines case; cascades to next ranked provider |
| GET/POST | `/api/providers/availability/:token` | Provider availability toggle page + update |

### Patient Portal (JWT auth — role: patient)

| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/patient/register` | Create patient account (bcrypt 12); bulk-links unlinked cases by email |
| GET | `/api/patient/me` | Fetch logged-in patient's profile (DOB, sex, phone, address) |
| PATCH | `/api/patient/me` | Update patient profile fields |
| GET | `/api/patient/cases` | List all cases linked to `session.user.id` |
| GET | `/api/patient/cases/:id` | Case detail; 403 if `patientId !== session.user.id` |
| POST | `/api/patient/cases/:id/notes` | Reply to a follow-up note (`parentId` required; parent must have `followUp: true`) |
| PATCH | `/api/patient/cases/:id/notes/:noteId` | Edit own reply |
| POST | `/api/patient/cases/:id/reschedule` | Submit reschedule request; creates a `followUp=true` note with preferred time + reason; valid when status is `appointment_scheduled`, `appointment_confirmed`, `handed_off`, or `contacted` |
| POST | `/api/patient/cases/:id/cancel` | Cancel case → `patient_cancelled`; valid from `provider_accepted`, `doctor_assigned`, `handed_off`, `contacted`, `appointment_scheduled`, `appointment_confirmed` |
| POST | `/api/patient/cases/:id/survey` | Submit satisfaction survey (case must be `closed`, `appointment_confirmed`, or `handed_off`) |
| GET | `/api/patient/survey/:caseId` | Fetch existing survey for a case |
| GET | `/api/patient/sessions` | List active sessions for logged-in patient |
| DELETE | `/api/patient/sessions/:id` | Revoke a specific patient session |

### Provider Portal (JWT auth — role: provider)

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/provider/me` | Fetch own profile + outreach logs |
| PATCH | `/api/provider/me` | Update own practice profile (cannot change `active`) |
| PUT | `/api/provider/me/credentials` | Change password or login email (requires current password) |
| GET/PATCH | `/api/provider/availability` | Get/set own availability + notes |
| GET | `/api/provider/analytics` | Provider-specific analytics (acceptance rate, response time, patient rating, utilization) |
| GET/PATCH | `/api/provider/capacity` | Get/update capacity settings (daily, weekly, max open cases, same-day slots) |
| GET/PATCH | `/api/provider/schedule` | Get/update business hours (all 7 days with optional lunch breaks) |
| POST | `/api/provider/cases/:caseId/respond` | Accept or decline a case from provider portal |
| POST | `/api/provider/cases/:caseId/update-status` | Update case status (`contacted`, `appointment_scheduled`, `closed`) |
| POST | `/api/provider/cases/:caseId/assign-doctor` | Assign a doctor to an accepted case (modes: `manual`, `auto`, `round_robin`, `least_loaded`, `specialty`) |
| POST | `/api/provider/cases/:caseId/reschedule` | Reschedule appointment date |
| POST | `/api/provider/cases/:caseId/reassign` | Reassign or return a case; `action` = `transfer_doctor` (specify `doctor_id`) \| `return_to_ops` (resets to `new_unassigned`, clears `acceptedProviderId`) \| `transfer_clinic` (stub, returns 501); requires `reason` enum and optional `notes`; RBAC-gated to `canAssignDoctors` roles |
| POST | `/api/provider/cases/:caseId/notes` | Add note to accepted case; optional `followUp` flag for patient reply |
| PATCH | `/api/provider/cases/:caseId/notes/:noteId` | Edit own note |
| POST | `/api/provider/cases/:caseId/followup` | Trigger post-close follow-up (case must be `closed`, within 7-day window) |
| GET | `/api/provider/doctors` | List doctors belonging to this provider |
| PUT | `/api/provider/doctors/:id` | Update a doctor's profile (under this provider) |
| GET | `/api/provider/sessions` | List active sessions for logged-in provider |
| DELETE | `/api/provider/sessions/:id` | Revoke a specific provider session |

### Doctor Portal (JWT auth — role: doctor)

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/doctor/me` | Fetch own doctor profile (name, DOB, sex, phone, specialties, linked provider) |
| PUT | `/api/doctor/profile` | Update own personal profile fields (DOB, sex, phone, specialties, `acceptingEmergencyCases`) |
| POST | `/api/doctor/cases/:caseId/update-status` | Update case status (including `appointment_confirmed`, `contacted`, `closed`) |

### Ops Dashboard (JWT auth — role: ops)

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/dashboard/cases` | List cases with status/urgency filters + pagination |
| PATCH | `/api/dashboard/cases/:id` | Update case — close, duplicate, reopen, assign provider, trigger follow-up |
| POST | `/api/dashboard/cases/:id/match` | Re-trigger matching for a case |
| POST | `/api/dashboard/cases/:id/outreach` | Send outreach to specific provider IDs (max 5) |
| POST | `/api/dashboard/cases/:id/notes` | Add note; optional `followUp: true` marks it as patient-replyable |
| PATCH | `/api/dashboard/cases/:id/notes/:noteId` | Edit any note |
| DELETE | `/api/dashboard/cases/:id/notes/:noteId` | Delete any note |
| GET | `/api/dashboard/analytics` | System-wide analytics KPIs |
| GET | `/api/dashboard/providers` | List all providers with pagination + filters |
| POST | `/api/dashboard/providers` | Create new provider |
| GET/PUT/DELETE | `/api/dashboard/providers/:id` | Get / update / soft-delete provider |
| GET | `/api/dashboard/doctors` | List all doctors with pagination + filters |
| POST | `/api/dashboard/doctors` | Create new doctor (linked to a provider) |
| GET/PUT/DELETE | `/api/dashboard/doctors/:id` | Get / update / soft-delete doctor |
| GET | `/api/dashboard/users` | List ops users |
| POST | `/api/dashboard/users` | Create ops user |
| GET/PUT/DELETE | `/api/dashboard/users/:id` | Get / update / deactivate ops user |
| GET | `/api/dashboard/stats` | Dashboard summary stats |
| GET | `/api/dashboard/contact` | List contact form submissions (`filter=all|unread`) |
| GET | `/api/dashboard/contact/:id` | Get contact submission detail |
| PATCH | `/api/dashboard/contact/:id` | Mark as read |
| GET | `/api/admin/settings` | Fetch all system settings + defaults |
| PATCH | `/api/admin/settings` | Update one or more system settings |
| GET | `/api/admin/me` | Admin profile |
| GET | `/api/admin/sessions` | List all active user sessions (any role) |
| DELETE | `/api/admin/sessions/:id` | Revoke any user's session |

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
| patientDob | DateTime? | Date of birth; saved from intake or patient settings |
| patientSex | String? | `male` \| `female` \| `other` \| `prefer_not_to_say` |
| patientAddressStreet | String? | Street address |
| patientAddressCity | String? | City |
| patientAddressState | String? | 2-char state code |
| patientLocation | geometry(Point,4326) | PostGIS; geocoded from ZIP |
| insuranceText | String? | Free text |
| photoUrl | String? | AWS S3 URL |
| acceptedProviderId | UUID? | FK → Provider |
| patientId | UUID? | FK → User (role=patient); auto-linked by email at intake or registration |
| duplicateScore | Float? | 0–100 similarity score vs other cases in 24-hour window |
| duplicateFlagged | Boolean | `true` when `duplicateScore ≥ 60` |
| opsNotes | String? | Ops internal notes |
| handedOffAt | DateTime? | |
| appointmentAt | DateTime? | |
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
| emergencyServices | String[] | |
| availabilityNotes | String? | |
| acceptsNewPatients | Boolean | |
| available | Boolean | Live toggle state |
| availableUpdatedAt | DateTime? | Timestamp of last toggle |
| availabilityToken | String | Unique 32-byte token for toggle URL |
| active | Boolean | Soft-delete flag |

### Doctor

| Field | Type | Notes |
|-------|------|-------|
| id | UUID | Primary key |
| providerId | UUID | FK → Provider (required) |
| firstName | String | |
| lastName | String | |
| phone | String? | E.164 format |
| dob | DateTime? | Date of birth |
| sex | String? | `male` \| `female` \| `other` \| `prefer_not_to_say` |
| specialties | String[] | e.g. `["oral-surgery", "implants", "pediatric"]` |
| acceptingEmergencyCases | Boolean | Default true; matcher can filter on this |
| active | Boolean | Soft-delete flag; deactivated doctors excluded from assignment and cannot log in |

`active`, `specialties`, `acceptingEmergencyCases`, `phone`, `dob`, and `sex` are doctor-specific — none are inherited from the parent `Provider`.

### User

| Field | Type | Notes |
|-------|------|-------|
| id | UUID | |
| email | String | Unique login email |
| passwordHash | String | bcrypt, cost 12 |
| name | String | |
| role | String | `ops` \| `provider` \| `patient` \| `doctor` |
| active | Boolean | |
| providerId | UUID? | FK → Provider (provider role only) |
| doctorId | UUID? | FK → Doctor (doctor role only) |
| dob | DateTime? | Patient date of birth (patient role) |
| sex | String? | Patient sex (patient role) |
| phone | String? | Patient phone (patient role) |
| addressStreet/City/State/Zip | String? | Patient address (patient role) |

### CaseNote

| Field | Type | Notes |
|-------|------|-------|
| id | UUID | |
| caseId | UUID | FK → Case |
| authorId | UUID | FK → User |
| body | String | Max 2000 chars |
| followUp | Boolean | Default false; marks note as patient-replyable follow-up message |
| internalOnly | Boolean | Default false; ops-only visibility flag — internal notes not exposed to provider or patient APIs |
| parentId | UUID? | FK → CaseNote (self-ref); set on patient replies |
| createdAt | DateTime | |

Notes with `followUp=true` appear with a teal "Follow-up" badge and show an inline reply form in the patient portal. Replies are CaseNotes with `parentId` pointing to the follow-up note.

**Per-role permissions:**

| Role | Create | Edit | Delete |
|------|--------|------|--------|
| Ops | ✅ any case, any `followUp` value | ✅ any note | ✅ any note |
| Provider | ✅ accepted cases only, optional `followUp` | ✅ own notes only | — |
| Doctor | ✅ assigned cases only | ✅ own notes only | — |
| Patient | ✅ replies to `followUp=true` notes only | ✅ own replies only | — |

### ProviderUser

Junction model for Provider team members (enforces RBAC).

| Field | Type | Notes |
|-------|------|-------|
| id | UUID | |
| userId | UUID | FK → User |
| providerId | UUID | FK → Provider |
| role | String | `owner` \| `manager` \| `front_desk` \| `dentist` |
| active | Boolean | Default true |
| createdAt | DateTime | |

Unique constraint on `(userId, providerId)`. A `User` record with `role = 'provider'` may belong to one or more Provider practices via this table; `canManageUsers()`, `canAssignDoctors()`, `canManageAvailability()`, and `canViewAnalytics()` in `src/lib/providerRbac.ts` gate portal actions based on this role.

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
| doctorId | UUID? | FK → Doctor; set when a specific doctor is assigned to the case |
| channel | String | `sms` \| `email` \| `admin` |
| status | String | `sent` \| `delivered` \| `accepted` \| `declined` \| `expired` \| `filled` \| `failed` |
| acceptToken / declineToken | String | 32-byte random tokens |
| tokenExpiresAt | DateTime | `outreach_expiry_minutes` from creation (default 15 min) |
| externalMsgId | String? | Twilio SID or SendGrid message ID; `null` = pre-created by cascade |
| sentAt / respondedAt | DateTime | |

### DoctorAssignment

| Field | Type | Notes |
|-------|------|-------|
| id | UUID | |
| caseId | UUID | FK → Case |
| doctorId | UUID | FK → Doctor |
| assignedBy | UUID | FK → User (who triggered assignment) |
| mode | String | `manual` \| `auto` \| `round_robin` \| `least_loaded` \| `specialty` |
| reason | String? | Free-text explanation for audit trail |
| createdAt | DateTime | |

### ProviderSchedule

| Field | Type | Notes |
|-------|------|-------|
| id | UUID | |
| providerId | UUID | FK → Provider |
| dayOfWeek | Int | 0 = Sunday, 6 = Saturday |
| startTime | String | `HH:MM` (24h) |
| endTime | String | `HH:MM` (24h) |
| lunchStart | String? | `HH:MM` |
| lunchEnd | String? | `HH:MM` |
| active | Boolean | Disable this day |

Unique constraint on `(providerId, dayOfWeek)`. If no row exists for a given day, provider is treated as always open (backward compatibility).

### ProviderCapacity

| Field | Type | Notes |
|-------|------|-------|
| id | UUID | |
| providerId | UUID | FK → Provider (unique) |
| dailyCapacity | Int | Default 10; max new cases accepted per day |
| weeklyCapacity | Int | Default 50 |
| maxOpenCases | Int | Default 20; total concurrent open cases |
| sameDaySlots | Int | Default 2; reserved for same-day urgent requests |
| currentOpenCases | Int | System-computed; updated on status transitions |

### ProviderPerformance

| Field | Type | Notes |
|-------|------|-------|
| id | UUID | |
| providerId | UUID | FK → Provider (unique) |
| acceptanceRate | Float | accepted / (accepted + declined + expired); 30-day lookback |
| avgResponseMinutes | Float | Mean time from `sent` → `responded` |
| avgHandoffMinutes | Float | Mean time from `provider_accepted` → `handed_off` |
| completionRate | Float | closed / (closed + cancelled + unreachable) |
| noShowRate | Float | patient_unreachable / terminal cases |
| patientRating | Float | Average `PatientSurvey.rating` (1–5) |
| updatedAt | DateTime | Set by nightly performance worker |

### PatientSurvey

| Field | Type | Notes |
|-------|------|-------|
| id | UUID | |
| caseId | UUID | FK → Case (unique; one survey per case) |
| rating | Int | 1–5 |
| receivedTreatment | Boolean | |
| wouldRecommend | Boolean | |
| comments | String? | Optional free text |
| submittedAt | DateTime | |

### UserSession

| Field | Type | Notes |
|-------|------|-------|
| id | UUID | |
| userId | UUID | FK → User |
| sessionId | String | NextAuth session token |
| userAgent | String? | Browser/app identifier |
| ipAddress | String? | Client IP at login |
| createdAt | DateTime | |
| lastSeenAt | DateTime | Updated on each request |
| revokedAt | DateTime? | Set on revocation; null = active |

### ConsentRecord

| Field | Type | Notes |
|-------|------|-------|
| id | UUID | |
| userId | UUID | FK → User |
| termsVersion | String | e.g. `"1.0"` |
| privacyVersion | String | |
| consentAt | DateTime | |
| ipAddress | String? | |
| userAgent | String? | |

### ContactMessage

| Field | Type | Notes |
|-------|------|-------|
| id | UUID | |
| name | String | |
| email | String | |
| phone | String? | Optional mobile number |
| subject | String | |
| message | String | |
| read | Boolean | Default false |
| createdAt | DateTime | |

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

### Other Models

- **CaseStatusHistory** — full audit trail of every status transition (from, to, changedBy, note)
- **ConsumerNotification** — patient SMS/email notification records
- **FollowUpResponse** — post-close follow-up delivery + patient reply capture (`receivedCare: boolean | null`, `feedbackText`, `rawReply`)

---

## 10. Case Lifecycle

```
new_unassigned
    │
    ├─ (duplicate detector, score ≥60) ──────────────────► duplicate  [ops alerted]
    │
    ├─ (matching engine runs) ────────────────────────────► no_match   [ops alerted]
    │
    └─► matched_outreach_pending
            │
            ├─ (all declined) ────────────────────────────► no_acceptance   [ops alerted]
            │
            ├─ (cascade exhausted or expiry) ─────────────► outreach_expired [ops alerted]
            │
            └─► provider_accepted
                    │
                    └─► [doctor_assigned] (optional; set when provider assigns a doctor)
                            │
                            └─► handed_off
                                    │
                                    ├─► contacted              [provider or doctor updates]
                                    │
                                    └─► appointment_scheduled  [provider or doctor updates]
                                                │
                                                ├─► appointment_confirmed [doctor-only]
                                                │
                                                └─► closed     [provider: Mark as Treated]

Any status ──► closed              [ops action or provider Mark as Treated]
Any status ──► patient_cancelled   [patient cancels]
Any status ──► patient_unreachable [provider marks patient unreachable]
Any status ──► duplicate           [ops action]
closed/duplicate ──► new_unassigned  [ops reopen]

closed ──► follow-up sent          [ops or provider, within 7 days of closedAt]
closed ──► patient survey          [patient submits PatientSurvey]
```

**Status descriptions:**

| Status | Trigger |
|--------|---------|
| `new_unassigned` | Case created; matching queued |
| `matched_outreach_pending` | Matches found; outreach in progress |
| `no_match` | Zero eligible providers found |
| `no_acceptance` | All ranked providers declined |
| `outreach_expired` | Cascade exhausted or 30-min SLA expired |
| `provider_accepted` | Provider clicked accept link |
| `doctor_assigned` | Doctor assigned to accepted case (optional intermediate state) |
| `handed_off` | Patient notified; provider (+ doctor) contact details sent |
| `contacted` | Provider/doctor updated: patient contacted |
| `appointment_scheduled` | Provider/doctor updated: appointment confirmed |
| `appointment_confirmed` | Doctor confirmed the appointment (doctor-only transition) |
| `closed` | Case closed by ops action or provider Mark as Treated |
| `duplicate` | Ops or duplicate detector marked as duplicate submission |
| `patient_cancelled` | Patient cancelled the case |
| `patient_unreachable` | Provider marked patient as unreachable/no-show |

---

## 11. Matching Engine v2

**Files:** `src/engines/matching.ts`, `src/workers/matcher.ts`

### Filter Criteria (all must pass)

1. `provider.active = true`
2. `provider.available = true`
3. `ST_DWithin(provider.location, case.patient_location, service_radius_miles × 1609.344)` — PostGIS geography distance
4. At least one `provider.emergency_services` value matches at least one `case.issue_categories` value
5. `providerCapacity.currentOpenCases < providerCapacity.dailyCapacity` — if a `ProviderCapacity` row exists
6. **Business hours check** — if a `ProviderSchedule` row exists for today's day-of-week, current time must fall within `startTime:endTime` and outside any `lunchStart:lunchEnd` window

### Scoring Formula (v2)

```
score = (distance_score    × 0.35)
      + (service_overlap   × 0.20)
      + (recency_score     × 0.15)
      + (performance_score × 0.20)
      + (capacity_score    × 0.10)

distance_score        = max(0, 100 − (distance_miles / service_radius_miles) × 100)
service_overlap_score = (matched_service_count / total_case_issue_count) × 100
recency_score         = max(0, 100 − (hours_since_toggle / 8) × 100)

performance_score     = (acceptanceRate × 0.50)
                      + (speed_score × 0.30)       -- speed_score = max(0, 100 − avgResponseMinutes/60 × 100)
                      + (rating_score × 0.20)       -- rating_score = (patientRating / 5) × 100
                        (all zero if no ProviderPerformance row)

capacity_score        = max(0, 100 − (currentOpenCases / dailyCapacity) × 100)
                        (100 if no ProviderCapacity row)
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
4. `/api/cases` creates case with `selected_provider_id`; enqueues `match` job; auto-links to patient account if email matches; enqueues `duplicate-detector` job
5. Matcher runs → applies capacity + business-hours filters → scores with v2 formula → stores matches → transitions to `matched_outreach_pending`
6. Patient confirmed their selection → `/api/cases/:id/select-provider` enqueues `outreach` job
7. Outreach worker sends SMS + email to selected provider
8. Provider accepts → case → `provider_accepted` → notifier worker fires
9. If provider has exactly one active doctor, `autoAssignDoctor()` sets `OutreachLog.doctorId`
10. Notifier sends patient SMS + email with provider contact → case → `handed_off`
11. Follow-up enqueued (delay = `followup_delay_hours`, default 24h)

### Post-Close Follow-Up Pipeline

After a case is `closed`, ops or the accepting provider can trigger a follow-up within a **7-day window**:

- **Ops:** `PATCH /api/dashboard/cases/:id` with `action: 'followup'`
- **Provider:** `POST /api/provider/cases/:caseId/followup`

Both validate: `status === 'closed'`, `closedAt` present, `(Date.now() - closedAt) / 86400000 ≤ 7`, no existing `FollowUpResponse`. Calls `sendFollowupMessages()` from `src/lib/sendFollowup.ts`.

The follow-up asks whether the patient received care. Patient replies via:
- **SMS:** Twilio inbound webhook at `POST /api/webhooks/twilio` (YES/NO → `receivedCare`)
- **Email:** mailto YES/NO links

### Patient Satisfaction Survey

After a case reaches `closed`, `appointment_confirmed`, or `handed_off`, the patient may submit a `PatientSurvey` via the patient portal:
- 5-point rating, `receivedTreatment` boolean, `wouldRecommend` boolean, optional comments
- One survey per case (enforced by unique constraint on `caseId`)
- Survey ratings feed into `ProviderPerformance.patientRating` (computed nightly)

### Follow-Up Note Threading

Provider or ops can mark any note `followUp: true` when creating it. In the patient portal:
- Follow-up notes display with a teal "Follow-up" badge
- An inline "Reply" button opens a textarea; submission calls `POST /api/patient/cases/:id/notes` with `parentId`
- Patient can edit own replies via `PATCH /api/patient/cases/:id/notes/:noteId`
- Replies are shown threaded under the parent note

### Cascade Logic (`src/lib/outreachCascade.ts`)

On decline or expiry, `notifyNextProvider()`:
- Finds next ranked match not yet contacted
- Pre-creates `outreachLog` with `status: 'sent'` (tokens reserved)
- Enqueues `outreach` job for that provider
- Calls `autoAssignDoctorIfSingle()` if provider has exactly one active doctor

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

Cascade is triggered by **two independent mechanisms**:

1. **Status poll** (`GET /api/cases/:id/status`): when the patient's confirm page polls and detects a `sent` log with `tokenExpiresAt ≤ now`, it atomically marks it `expired` and fires `notifyNextProvider`. Race-safe: uses `updateMany` with row count check so only the first concurrent caller triggers the cascade.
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

| Context | Mechanism |
|---------|-----------|
| Admin + Provider dashboards (authenticated) | `getSettings()` in server layout → `LabelsProvider` React context → `useLabels()` hook |
| Patient intake / confirm (no auth layout) | Fetch `GET /api/labels` on mount; defaults pre-loaded from `labelDefaults.ts` for instant render |
| Patient portal (authenticated, separate layout) | `DEFAULT_SERVICE_LABELS` from `src/lib/labelDefaults.ts` |
| Outreach worker (server background job) | `getSettings()` called per job run; labels embedded in SMS/email bodies |

---

## 15. Auth System

**File:** `src/lib/auth.ts` (NextAuth.js v5)

Four credential providers:

| Provider ID | Role | Guard |
|-------------|------|-------|
| `ops` | Ops staff | `role = 'ops'`, `active = true` |
| `provider` | Dental provider | `role = 'provider'`, `active = true`, `providerId` not null |
| `patient` | Patient account | `role = 'patient'`, `active = true` |
| `doctor` | Individual dentist | `role = 'doctor'`, `active = true`, `doctorId` not null |

- **Session strategy:** JWT, 8-hour TTL
- **Cookie:** `HttpOnly`, `Secure` (production), `SameSite=Strict`
- **Password:** bcrypt hash, cost factor 12
- **JWT payload:** `id`, `role`, `providerId` (providers only), `doctorId` (doctors only)
- **SessionProvider:** Mounted at root layout (`src/app/Providers.tsx`) to support `useSession()` in client components across all portals
- **Session tracking:** `upsertUserSession()` called on login; stored in `UserSession` table with IP + user-agent
- **Patient credential management:** Self-service registration at `POST /api/patient/register`
- **MFA:** TOTP-based (otplib + qrcode) — available for ops and provider accounts

### Provider RBAC

Providers have team roles that gate portal actions (`src/lib/providerRbac.ts`):

| Team Role | Can Manage Users | Can Assign Doctors | Can Manage Availability | Can View Analytics | Can View Cases |
|-----------|-----------------|-------------------|------------------------|-------------------|----------------|
| `owner` | ✅ | ✅ | ✅ | ✅ | ✅ |
| `manager` | — | ✅ | ✅ | ✅ | ✅ |
| `front_desk` | — | ✅ | — | — | ✅ |
| `dentist` | — | — | — | — | ✅ |

---

## 16. Worker Architecture

All workers run via **pg-boss** (Postgres-backed job queue). Registered in `src/workers/index.ts`.

| Worker | Queue | Trigger | Responsibility |
|--------|-------|---------|----------------|
| `matcher` | `matching` | Case creation or manual ops trigger | Geocode ZIP; PostGIS candidate query with capacity + business-hours filters; score + rank (v2 formula); store matches; transition status |
| `outreach` | `outreach` | After patient provider selection or cascade | Send SMS + email to provider(s) with tokenized accept/decline links |
| `notifier` | `notification` | After provider accepts | Send patient SMS + email with provider contact; transition to `handed_off`; enqueue follow-up |
| `followup` | `followup` (delayed) | After `handed_off` or manual trigger | Send follow-up SMS + email; capture response stub |
| `duplicateDetector` | `duplicate-detector` | Case creation | Score new case against other cases in 24-hour window; set `duplicateScore` and `duplicateFlagged` |
| `performance` | `performance` (daily 02:00 UTC) | Scheduled cron | Compute 30-day `ProviderPerformance` metrics (acceptance rate, response time, completion rate, patient rating) for all active providers |
| `expiryCron` | `expiry` (every 5 min) | Scheduled cron | Mark expired outreach logs; cascade to next provider; close stalled cases |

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
| `case.outreach_expired` | `{ caseId, caseNumber }` | SLA expired |
| `case.handed_off` | `{ caseId, caseNumber, providerName }` | Patient notified |
| `case.status_changed` | `{ caseId, fromStatus, toStatus }` | Any status transition |

---

## 18. External Integrations

### Twilio (SMS)

- **Outreach:** Sends accept/decline links to providers
- **Patient notification:** Sends provider contact details on acceptance
- **Follow-up:** Sends post-close care confirmation request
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
- Matcher worker LEFT JOINs `provider_capacity`, `provider_performance`, and `provider_schedules`

---

## 19. UI Component System

### Design System

All four authenticated portals (patient, provider, doctor, admin) and the public intake/confirm pages share a unified visual language:

**Portal shell (patient, provider, doctor, admin):**
- Dark sidebar: `linear-gradient(180deg, #0f172a 0%, #111827 100%)`, 240 px wide, desktop only
- `BottomNav`: teal-gradient active state, fixed bottom, mobile only (`md:hidden`), safe-area aware
- Page content area: `bg-gradient-to-br from-gray-50 via-gray-100 to-gray-200`

**Page content pattern (all dashboard pages + intake/confirm):**
- Slate hero header: `bg-gradient-to-r from-slate-700 via-slate-600 to-slate-700`, `px-6 pt-8 pb-20` — full width, carries page title and primary action
- Pull-up content: `-mt-12` offset container with glassmorphism cards
- Glassmorphism cards: `rounded-2xl bg-white/80 backdrop-blur-sm border border-white/50 shadow-xl`

**Form controls:** `rounded-xl`, `border-gray-200`, `bg-gray-50`, teal focus ring (`focus:ring-1 focus:ring-teal-400`). Dropdowns and popovers are portaled to `document.body` via `createPortal` + `position: fixed` so they never clip behind modals or cards with `overflow: hidden`.

### Form Components

**Location:** `src/components/ui/`

| Component | File | Description |
|-----------|------|-------------|
| `Input` | `Input.tsx` | ForwardRef `<input>` covering types: text, email, tel, password, number, url, time. `invalid` prop switches to red border/ring. `className` prop appends to base styles for size/padding overrides. |
| `Textarea` | `Input.tsx` | ForwardRef `<textarea>` with `resize-none` and same base styles as `Input`. |
| `Select` | `Select.tsx` | Custom listbox with keyboard navigation (Arrow Up/Down, Enter, Escape, Tab). Dropdown portaled to body; repositions on scroll/resize. |
| `DatePicker` | `DatePicker.tsx` | Calendar popover — month navigation, year quick-jump input, min/max constraints, today highlight. Returns `YYYY-MM-DD`. Flips above trigger if insufficient space below. Portaled to body. |
| `TimePicker` | `TimePicker.tsx` | 12-hour format picker with AM/PM toggle, scrollable hours (1–12) and minutes (5-min steps: 00–55), Done button. Stores as `HH:MM` (24-hour). Portaled to body. |

### Navigation Components

**Location:** `src/components/`

| Component | File | Description |
|-----------|------|-------------|
| `BottomNav` | `BottomNav.tsx` | Mobile-only fixed bottom navigation bar. Props: `items` (array of `{ href, label, exact, icon }`), `signOutCallbackUrl`. Teal gradient active state with scale effect. White/blur backdrop. Safe-area padding. Used across all four portals. |
| `ProviderNav` | `app/provider/(dashboard)/ProviderNav.tsx` | Desktop sidebar nav for provider portal. Active state: teal gradient ring. User avatar with initials + sign-out button. |
| `DoctorNav` | `app/doctor/(dashboard)/DoctorNav.tsx` | Desktop sidebar nav for doctor portal. Matches ProviderNav style. |
| `PatientNav` | `app/patient/(dashboard)/PatientNav.tsx` | Desktop sidebar nav for patient portal. Matches ProviderNav style with teal branding. |
| `AdminNav` | `app/admin/(dashboard)/DashboardNav.tsx` | Desktop sidebar nav for admin portal. Matches ProviderNav style. |

---

## 20. Non-Functional Requirements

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
| Duplicate detection (trigger → score stored) | ≤30 seconds |
| Performance metrics (nightly cron) | ≤5 minutes for all providers |

### Security

- TLS 1.2+ in transit; AES-256 at rest
- Accept/decline tokens: 256-bit entropy, single-use, TTL = `outreach_expiry_minutes` (default 15 min)
- Availability tokens: permanent per provider, revocable by admin
- JWT sessions: `HttpOnly`, `Secure`, `SameSite=Strict`, 8-hr TTL
- Session tracking: `UserSession` table; sessions revocable by user or admin
- MFA: TOTP (otplib + qrcode) available for ops and provider accounts
- Rate limiting on intake: 5 submissions per IP per hour (`src/lib/rateLimit.ts`)
- Contact form CAPTCHA: stateless HMAC-SHA256 signed math challenge (a + b = ?), 10-min TTL, honeypot field
- No patient last name, phone, or email in outreach messages
- Provider RBAC: `src/lib/providerRbac.ts` gates team management and analytics actions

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

## 21. Functional Requirements

### FR-1: Patient Intake

- **FR-1.1** Intake form collects: ZIP (5-digit), issue categories (≥1 of 5 options), urgency (3 options), first/last name, phone (US, E.164 normalized), email, optional photo (JPEG/PNG ≤5 MB), optional insurance text
- **FR-1.2** Form shows matched providers before case creation via `/api/cases/preview`
- **FR-1.3** Provider list shows distance + service filters (distance pills: All/≤5mi/≤10mi/≤20mi; service chips)
- **FR-1.4** Case created with `selected_provider_id` triggers immediate outreach to that provider
- **FR-1.5** If no providers found at preview, case created directly and ops follows up
- **FR-1.6** Patient redirected to `/intake/confirm` to track status
- **FR-1.7** Confirm page polls every 15 seconds; shows live outreach status, provider contact on acceptance
- **FR-1.8** Rate limited to 5 submissions per IP per hour
- **FR-1.9** At case creation, if patient email matches an existing patient account, `patientId` is set automatically
- **FR-1.10** Duplicate detection job enqueued at case creation; `duplicateScore` and `duplicateFlagged` set asynchronously

### FR-2: Provider Directory

- **FR-2.1** Ops creates providers with full profile; system geocodes address to PostGIS point
- **FR-2.2** Provider availability toggleable via tokenized URL (no login); note supported (max 200 chars)
- **FR-2.3** Provider logs in to portal; edits own practice info and login credentials
- **FR-2.4** Provider can update case status to `contacted`, `appointment_scheduled`, or `closed`
- **FR-2.5** Ops can soft-delete (deactivate) providers; deactivated providers excluded from all matching
- **FR-2.6** Provider configures business hours (per day of week + lunch breaks) at `/provider/schedule`
- **FR-2.7** Provider configures capacity limits (daily/weekly/max-open) at `/provider/capacity`; matcher enforces these in real time

### FR-3: Matching

- **FR-3.1** Matching triggered automatically on case creation and manually by ops
- **FR-3.2** Filters: active, available, within service radius, at least one service overlap, within capacity, within business hours
- **FR-3.3** Score v2: distance (35%) + service overlap (20%) + recency (15%) + performance (20%) + capacity (10%)
- **FR-3.4** Top 10 matches stored with rationale; case transitions to `matched_outreach_pending`
- **FR-3.5** Zero matches → `no_match` + ops WebSocket alert
- **FR-3.6** Performance factors sourced from `ProviderPerformance` (nightly computed); absent record = neutral score

### FR-4: Outreach

- **FR-4.1** Outreach sent simultaneously to selected provider(s) via SMS (primary) + email (fallback); channel controlled by `outreach_channels` setting
- **FR-4.2** Messages include: ZIP, urgency, issue summary, tokenized accept/decline URLs (no patient PII); issue/service labels and expiry duration are dynamic from settings
- **FR-4.3** Tokens are single-use; TTL = `outreach_expiry_minutes` (default 15 min, configurable 5–120 min)
- **FR-4.4** First acceptance wins; other open logs set to `filled`; filled providers notified
- **FR-4.5** Decline triggers cascade to next ranked uncontacted provider
- **FR-4.6** Cascade triggered immediately when confirm page status poll detects expired token; expiry cron (every 5 min) is a safety net for case closure
- **FR-4.7** If all providers decline → `no_acceptance`; if time expires → `outreach_expired`; both alert ops
- **FR-4.8** If accepted provider has exactly one active doctor, that doctor is auto-assigned (`autoAssignDoctorIfSingle`)

### FR-5: Consumer Notification

- **FR-5.1** On `provider_accepted`: patient receives SMS + email with provider name, phone, address, dentist name
- **FR-5.2** Case transitions to `handed_off` after notification sent
- **FR-5.3** Post-close follow-up sent via SMS + email within 7-day window; YES/NO inbound SMS captured via Twilio webhook; both ops and provider can trigger
- **FR-5.4** Patient can submit a satisfaction survey after case is `closed`; one survey per case; rating feeds provider performance metrics

### FR-6: Ops Dashboard

- **FR-6.1** Case queue tabbed by status; real-time updates via WebSocket
- **FR-6.2** Case slide-over: full patient data, provider matches with availability + distance filters, outreach log, notes, status history
- **FR-6.3** Ops actions: re-trigger match, send outreach, assign provider, add/edit/delete note, close, duplicate, reopen, trigger follow-up
- **FR-6.4** Provider panel: create, edit, deactivate; full profile management
- **FR-6.5** Doctor panel: create, edit, deactivate; linked to a provider
- **FR-6.6** User management: create/edit/deactivate accounts (`ops`, `provider`, `patient`, `doctor` roles); bcrypt-hashed passwords
- **FR-6.7** Contact messages panel: view submissions, mark as read
- **FR-6.8** Analytics page: system KPIs — cases, acceptance rate, no-match rate, avg handoff time, patient satisfaction, duplicates, active providers
- **FR-6.9** System page: active sessions management; admin can revoke any user session

### FR-7: Provider Portal

- **FR-7.1** Provider dashboard shows availability toggle, stats (pending/accepted/declined cases), recent activity, read-only practice info
- **FR-7.2** Settings page: editable practice info, change password, change login email (both require current password); session management
- **FR-7.3** My Cases page: view assigned cases with tabs (All, Pending, Accepted, Declined, Expired, Contacted, Appointment Scheduled, Closed); update status via right-side slide-over; add/edit own notes; mark note as follow-up for patient; Reassign / Return actions inline
- **FR-7.4** Appointments page: shows only `appointment_scheduled` (upcoming) and `closed` (completed) cases; Reschedule and Mark as Treated actions
- **FR-7.5** Provider can trigger post-close follow-up on closed cases within the 7-day window
- **FR-7.6** Provider assigns doctors to accepted cases via assign-doctor panel; supports manual, auto, round-robin, least-loaded, specialty modes
- **FR-7.7** Provider manages doctor roster (add, edit, deactivate)
- **FR-7.8** Provider configures business hours at `/provider/schedule`
- **FR-7.9** Provider configures capacity at `/provider/capacity`
- **FR-7.10** Provider views analytics at `/provider/analytics`
- **FR-7.11** Provider (owner/manager/front_desk) can reassign a case via the Reassign action: `transfer_doctor` (re-assigns to a different active doctor within the same practice), `return_to_ops` (releases the case back to `new_unassigned` and clears `acceptedProviderId`), or `transfer_clinic` (stub — not yet implemented); all actions require a `reason` and optional notes

### FR-8: Admin Settings

- **FR-8.1** Ops can configure patient notification channels independently per event (Contacted, Appointment Scheduled, Rescheduled, Case Closed)
- **FR-8.2** Ops can configure provider outreach channel (SMS / Email / Both)
- **FR-8.3** Ops can set `outreach_expiry_minutes` (5–120); applies to token TTL, cron cutoff, cascade trigger, and all UI copy
- **FR-8.4** Ops can set `followup_delay_hours` (1–168); applies to the pg-boss `startAfter` delay on follow-up jobs
- **FR-8.5** Ops can add, rename, and delete emergency service labels; changes reflected immediately in intake form, provider profiles, outreach messages, and all dashboards
- **FR-8.6** Ops can add, rename, and delete issue category labels; same live propagation as service labels
- **FR-8.7** All settings persist in `system_settings` table; defaults applied for any missing key via `SETTING_DEFAULTS`

### FR-9: Patient Portal

- **FR-9.1** Patient registers at `/patient/register` with name, email, and password (min 8 chars); existing cases with matching email are bulk-linked at registration
- **FR-9.2** Patient logs in at `/patient/login`; redirected to `/patient/cases`
- **FR-9.3** Patient portal lists all cases linked via `patientId`; shows status labels, urgency, provider name
- **FR-9.4** Patient case detail shows: status, issue labels (human-readable), urgency, provider contact, appointment date, follow-up responses, case notes, satisfaction survey, status timeline
- **FR-9.5** Patient can reply to notes marked `followUp=true`; reply is stored as a CaseNote with `parentId` pointing to the parent note
- **FR-9.6** Patient can edit own replies; cannot edit provider or ops notes
- **FR-9.7** Case ownership enforced: patient can only view and reply to cases where `patientId === session.user.id`
- **FR-9.8** Patient settings page at `/patient/settings` allows editing DOB, sex, phone, street address, city, state, ZIP; fields saved to `User` record; active sessions visible and revocable
- **FR-9.9** Intake form auto-fills first name, last name, phone, email, ZIP, DOB, sex, and address when patient is logged in (`GET /api/patient/me`)
- **FR-9.10** Patient submits satisfaction survey (rating, receivedTreatment, wouldRecommend, optional comments) when case status is `closed`, `appointment_confirmed`, or `handed_off`; one per case
- **FR-9.11** Patient can submit a reschedule request from the patient portal (valid when status is `appointment_scheduled`, `appointment_confirmed`, `handed_off`, or `contacted`); request is stored as a `followUp=true` CaseNote with preferred time and optional reason
- **FR-9.12** Patient can cancel their case from the patient portal (valid from `provider_accepted`, `doctor_assigned`, `handed_off`, `contacted`, `appointment_scheduled`, `appointment_confirmed`); transitions case to `patient_cancelled`

### FR-10: Contact Form

- **FR-10.1** Public contact form at landing page collects: name, email, optional phone, subject, message
- **FR-10.2** Form protected by stateless HMAC-SHA256 math CAPTCHA (server-generated, 10-min TTL) and honeypot field
- **FR-10.3** Captcha challenge fetched on mount; refresh button available; answer validated server-side before saving
- **FR-10.4** Submissions stored as `ContactMessage`; viewable and markable as read in `/admin/contact`

### FR-11: Per-Role Case Notes

- **FR-11.1** Ops can create notes on any case with optional `followUp` flag; can edit any note; can delete any note
- **FR-11.2** Provider can create notes on cases they have accepted; can edit own notes; cannot delete notes
- **FR-11.3** Doctor can create notes on cases assigned to them; can edit own notes; cannot delete notes
- **FR-11.4** Patient can create reply notes on `followUp=true` parent notes; can edit own replies; cannot delete replies
- **FR-11.5** Follow-up notes render with a "Follow-up" badge in both the admin slide-over and patient portal; inline edit form replaces note body on click
- **FR-11.6** Note replies are threaded (indented with left border) under their parent note in the patient portal

### FR-12: Doctor Portal

- **FR-12.1** Each `Doctor` must be linked to an active `Provider`; deactivating a provider does not auto-deactivate its doctors
- **FR-12.2** Doctor logs in and sees only cases where `DoctorAssignment.doctorId = session.user.doctorId`
- **FR-12.3** Doctor can update case status to `contacted`, `appointment_scheduled`, `appointment_confirmed`, or `closed`
- **FR-12.4** Doctor manages personal profile (DOB, sex, phone, specialties, `acceptingEmergencyCases`) at `/doctor/settings`
- **FR-12.5** Provider can assign a doctor to a case via assign-doctor panel (modes: manual, auto, round-robin, least-loaded, specialty); creates `DoctorAssignment` record and sets `OutreachLog.doctorId`
- **FR-12.6** Admin can create, edit, and soft-delete doctors from `/admin/doctors`
- **FR-12.7** `appointment_confirmed` status is doctor-only; only doctor portal exposes this transition

### FR-13: Duplicate Detection

- **FR-13.1** Duplicate detection job enqueued at case creation (queue: `duplicate-detector`)
- **FR-13.2** Scoring algorithm: email match (40 pts) + phone match (25 pts) + ZIP + issue overlap (20 pts) + time proximity within 24h (15 pts)
- **FR-13.3** Score ≥ 60 → `Case.duplicateFlagged = true`; ops alerted via dashboard
- **FR-13.4** `duplicateScore` and `duplicateFlagged` stored on `Case` for audit; ops can override (reopen or confirm duplicate)

### FR-14: Provider Capacity & Schedule

- **FR-14.1** Provider configures capacity via `ProviderCapacity` (daily, weekly, max-open, same-day slots); matcher enforces `currentOpenCases < dailyCapacity`
- **FR-14.2** Provider configures business hours via `ProviderSchedule` (per day, with lunch breaks); matcher excludes providers outside their hours at the time of matching
- **FR-14.3** `currentOpenCases` is system-computed and updated on case status transitions; providers at capacity are excluded from new matches
- **FR-14.4** If no `ProviderCapacity` row exists, provider has unlimited capacity (backward compat)
- **FR-14.5** If no `ProviderSchedule` row exists for a given day, provider is treated as available all day (backward compat)

### FR-15: Performance Metrics & Analytics

- **FR-15.1** Nightly performance worker (02:00 UTC) computes `ProviderPerformance` for all active providers using a 30-day lookback
- **FR-15.2** Metrics: acceptance rate, avg response time, avg handoff time, completion rate, no-show rate, patient rating (from surveys)
- **FR-15.3** Performance score feeds matching engine v2 at 20% weight
- **FR-15.4** Admin analytics page shows system-wide KPIs: case volume, match/acceptance rates, handoff times, satisfaction scores, duplicate rates, provider utilization
- **FR-15.5** Provider analytics page shows individual practice metrics

### FR-16: Session Management & Consent

- **FR-16.1** All logins create a `UserSession` row with IP and user-agent
- **FR-16.2** Users can view their active sessions and revoke individual sessions from their settings page
- **FR-16.3** Admins can view and revoke any user's sessions from `/admin/system`
- **FR-16.4** `ConsentRecord` captures T&C and privacy policy acceptance (version, IP, user-agent, timestamp) per user
- **FR-16.5** MFA (TOTP) is available for ops and provider accounts via otplib + qrcode

---

## 22. Acceptance Criteria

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
| AC-1.8 | Case `patientId` is set at creation when intake email matches an existing patient account |
| AC-1.9 | `duplicate-detector` job enqueued within 1s of case creation; `duplicateFlagged` set before first outreach completes |

### AC-2: Matching

| ID | Criterion |
|----|-----------|
| AC-2.1 | Matching completes within 60s of case creation; `case_matches` rows stored |
| AC-2.2 | Provider outside service radius never appears in matches |
| AC-2.3 | Provider with no overlapping services never appears in matches |
| AC-2.4 | Provider over daily capacity never appears in matches |
| AC-2.5 | Provider outside business hours never appears in matches |
| AC-2.6 | Scores match v2 formula for known test inputs |
| AC-2.7 | Zero matches → case status `no_match`; ops receives socket alert |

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
| AC-3.8 | Auto-assign fires when accepted provider has exactly one active doctor |

### AC-4: Consumer Notification

| ID | Criterion |
|----|-----------|
| AC-4.1 | Patient SMS + email delivered within 60s of acceptance |
| AC-4.2 | Notification contains: practice name, dentist name, phone, address |
| AC-4.3 | Case moves to `handed_off`; ops dashboard updates within 5s |
| AC-4.4 | Post-close follow-up blocked if attempted >7 days after `closedAt` |
| AC-4.5 | Post-close follow-up blocked if a FollowUpResponse already exists for the case |
| AC-4.6 | Patient satisfaction survey submission stores rating and sets `submittedAt`; second submission returns 409 |

### AC-5: Provider Portal

| ID | Criterion |
|----|-----------|
| AC-5.1 | Provider logs in and sees their own cases only |
| AC-5.2 | Availability toggle works from `/provider` and `/provider/toggle/:token` |
| AC-5.3 | Settings page saves practice info and reflects changes on reload |
| AC-5.4 | Change password requires correct current password; rejects wrong current password |
| AC-5.5 | Change email rejects duplicate emails already in use |
| AC-5.6 | Appointments page shows only `appointment_scheduled` and `closed` cases |
| AC-5.7 | Provider note edit endpoint returns 403 when attempting to edit another user's note |
| AC-5.8 | Schedule save persists per-day hours; matcher uses saved hours on next run |
| AC-5.9 | Capacity save persists limits; provider over daily capacity excluded from next match |
| AC-5.10 | Doctor assignment creates `DoctorAssignment` row and sets `OutreachLog.doctorId` |

### AC-6: Ops Dashboard

| ID | Criterion |
|----|-----------|
| AC-6.1 | Case queue shows all status tabs with correct counts |
| AC-6.2 | Status changes appear without page refresh (WebSocket) |
| AC-6.3 | Provider match filters (availability + distance) work in slide-over |
| AC-6.4 | Manual assign moves case to `provider_accepted` and triggers notification |
| AC-6.5 | Notes persist after page reload; follow-up notes display "Follow-up" badge |
| AC-6.6 | Ops can reopen closed/duplicate case to `new_unassigned` |
| AC-6.7 | Ops delete note removes it immediately from the UI |
| AC-6.8 | Analytics page loads KPIs without error; counts match case table |
| AC-6.9 | Duplicate-flagged cases visible in case queue; ops can confirm or dismiss |

### AC-7: Patient Portal

| ID | Criterion |
|----|-----------|
| AC-7.1 | Registration with a new email creates account and redirects to `/patient/cases` |
| AC-7.2 | Registration with an email matching existing unlinked cases links all of them |
| AC-7.3 | Patient cannot view cases belonging to another patient (403) |
| AC-7.4 | Issue categories display as human-readable labels (not raw slugs) |
| AC-7.5 | Reply button only appears on notes with `followUp=true` |
| AC-7.6 | Patient reply is stored with correct `parentId`; displayed threaded under parent |
| AC-7.7 | Patient can edit own reply; edit on another user's note returns 403 |
| AC-7.8 | Survey form appears on `closed`, `appointment_confirmed`, and `handed_off` cases; submitting a second survey returns 409 |
| AC-7.9 | Session list shows all active sessions; revoke removes entry and invalidates that session |

### AC-8: Contact Form

| ID | Criterion |
|----|-----------|
| AC-8.1 | Correct captcha answer + valid form creates ContactMessage and shows success |
| AC-8.2 | Wrong captcha answer returns error without saving |
| AC-8.3 | Filled honeypot field silently rejects submission (no error shown) |
| AC-8.4 | Captcha token older than 10 minutes is rejected |
| AC-8.5 | Submission appears in `/admin/contact` and can be marked as read |

### AC-9: Doctor Portal

| ID | Criterion |
|----|-----------|
| AC-9.1 | Doctor logs in and sees only their assigned cases |
| AC-9.2 | Doctor can advance case to `appointment_confirmed`; provider portal reflects the change |
| AC-9.3 | Doctor profile edits (DOB, sex, phone, specialties) persist on reload |
| AC-9.4 | Provider can assign a doctor to an accepted case; `OutreachLog.doctorId` is set; `DoctorAssignment` row created |
| AC-9.5 | Admin doctor CRUD: create links to correct provider; soft-delete sets `active = false` |
| AC-9.6 | Deactivated doctor cannot log in |
| AC-9.7 | `appointment_confirmed` transition not available in provider or patient portals; doctor-only |

### AC-10: Duplicate Detection

| ID | Criterion |
|----|-----------|
| AC-10.1 | Two cases with same email within 24h produce `duplicateScore ≥ 40` |
| AC-10.2 | Case with score ≥ 60 has `duplicateFlagged = true`; visible in admin queue |
| AC-10.3 | Score computation accounts for email (40), phone (25), ZIP+issue (20), time proximity (15) |
| AC-10.4 | Duplicate detection does not block case creation or outreach |

### AC-11: Capacity & Schedule

| ID | Criterion |
|----|-----------|
| AC-11.1 | Provider at daily capacity is excluded from match results |
| AC-11.2 | Provider outside business hours is excluded from match results |
| AC-11.3 | Provider with no capacity row is treated as unlimited |
| AC-11.4 | Provider with no schedule row for today is treated as always available |
| AC-11.5 | `currentOpenCases` increments on `provider_accepted` and decrements on `closed` or `patient_cancelled` |

---

---

## 23. Doctor Portal

### Overview

The Doctor portal introduces a new `doctor` auth role for individual dentists affiliated with a Provider practice. A `Doctor` record is a sub-entity of `Provider` — one provider can have many doctors, each with their own login, personal profile, case visibility, and specialties. This is distinct from the Provider account (which represents the practice itself).

### Entity Relationship

```
Provider (practice)
  └── Doctor (individual dentist)
         └── User (auth account, role = 'doctor')

Case
  └── DoctorAssignment (audit trail of assignment)
  └── OutreachLog.doctorId (which doctor is handling)
```

`DoctorAssignment` records the full assignment history (who assigned, which mode, when). `OutreachLog.doctorId` is the live FK used to surface cases in the doctor portal.

### Doctor Model Notes

See §9 for full field list. Key points:
- `active` soft-delete flag; deactivated doctors are excluded from case assignment and cannot log in
- Personal fields (`phone`, `dob`, `sex`, `specialties`) are doctor-specific, not inherited from the Provider
- `acceptingEmergencyCases` can be toggled to exclude a doctor from new assignments without deactivating them
- `specialties` (String[]) enables specialty-mode assignment (e.g. `["oral-surgery", "pediatric"]`)

### Doctor Portal Routes

| Route | Description |
|-------|-------------|
| `/doctor/login` | Doctor login (email + password) |
| `/doctor` | Dashboard — assigned case stats, upcoming appointments, needs-action count |
| `/doctor/cases` | My Cases — tabbed by status; status updates via slide-over (including `appointment_confirmed`) |
| `/doctor/settings` | Personal profile (name, DOB, sex, phone, specialties, `acceptingEmergencyCases`) + credential management |

### Doctor API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/doctor/me` | Own doctor profile, linked provider info, assigned cases via `OutreachLog.doctorId` |
| PUT | `/api/doctor/profile` | Update DOB, sex, phone, specialties, `acceptingEmergencyCases` |
| POST | `/api/doctor/cases/:caseId/update-status` | Advance case status; only doctor can set `appointment_confirmed` |

### Provider ↔ Doctor Management

Providers manage their doctor roster through the provider portal:

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/provider/doctors` | List all doctors belonging to this provider |
| PUT | `/api/provider/doctors/:id` | Update a doctor's profile (name, specialties, active) |
| POST | `/api/provider/cases/:caseId/assign-doctor` | Assign a doctor to an accepted case; creates `DoctorAssignment` row and sets `OutreachLog.doctorId` |

**Assignment modes** (passed as `mode` in request body):

| Mode | Behaviour |
|------|-----------|
| `manual` | Explicitly specify `doctorId` |
| `auto` | System picks the least-loaded available doctor |
| `round_robin` | Cycles through active doctors in order |
| `least_loaded` | Doctor with fewest open cases |
| `specialty` | Matches doctor specialties against case issue categories |

Auto-assignment also fires automatically via `autoAssignDoctorIfSingle()` when a provider has exactly one active doctor — no manual step needed.

### Admin Doctor Management

- Dedicated page `/admin/doctors` backed by `DoctorPanel` component (619 lines) — full create / edit / deactivate flow
- Create form requires selecting a parent Provider; doctor is always scoped to one practice
- Deactivate sets `active = false`; does **not** cascade to the parent Provider
- Users panel at `/admin/users` supports creating `role = doctor` accounts linked to a `Doctor` record
- Admin doctor directory available at `GET /api/dashboard/doctors` with pagination and provider-filter

### Functional Requirements (FR-12: Doctor Portal)

| ID | Requirement |
|----|-------------|
| FR-12.1 | Each `Doctor` must be linked to an active `Provider`; deactivating a provider does not auto-deactivate its doctors |
| FR-12.2 | Doctor logs in and sees only cases where `OutreachLog.doctorId = session.user.doctorId`; `DoctorAssignment` provides the audit trail |
| FR-12.3 | Doctor can update case status to `contacted`, `appointment_scheduled`, `appointment_confirmed`, or `closed` |
| FR-12.4 | Doctor manages personal profile (DOB, sex, phone, specialties, `acceptingEmergencyCases`) at `/doctor/settings` |
| FR-12.5 | Provider can assign a doctor to an accepted case via the assign-doctor panel; creates `DoctorAssignment` record and sets `OutreachLog.doctorId` |
| FR-12.6 | Admin can create, edit, and soft-delete doctors from `/admin/doctors` |
| FR-12.7 | Users panel allows creating `doctor`-role accounts linked to a Doctor record |
| FR-12.8 | `appointment_confirmed` status is doctor-only; provider and patient portals do not expose this transition |

### Acceptance Criteria (AC-9: Doctor Portal)

| ID | Criterion |
|----|-----------|
| AC-9.1 | Doctor logs in and sees only cases where `OutreachLog.doctorId` matches their doctor record |
| AC-9.2 | Doctor can advance case to `appointment_confirmed`; change is reflected in provider and admin portals |
| AC-9.3 | Doctor profile edits (DOB, sex, phone, specialties) persist on reload |
| AC-9.4 | Provider assigns a doctor to an accepted case; `OutreachLog.doctorId` is set and `DoctorAssignment` row is created |
| AC-9.5 | Admin doctor CRUD: create links to correct provider; soft-delete sets `active = false` without touching the provider |
| AC-9.6 | Deactivated doctor (`active = false`) cannot log in (NextAuth guard rejects) |
| AC-9.7 | `appointment_confirmed` transition not available in provider portal status slide-over or patient portal |
| AC-9.8 | Auto-assign fires on outreach acceptance when provider has exactly one active doctor; `OutreachLog.doctorId` set without manual step |

---

*End of PRD — UPIC Emergency Dental Matching Platform v3.1*  
*Reflects codebase state as of 2026-06-21*
