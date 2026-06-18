# UPIC Dental Emergency Connect

A full-stack platform that connects patients with available emergency dental providers. Patients submit a care request, the system matches and contacts nearby dentists, and the patient selects and confirms a provider — all in real time.

---

## Tech Stack

- **Framework:** Next.js 16 (App Router)
- **Database:** PostgreSQL + PostGIS (geospatial matching)
- **ORM:** Prisma
- **Auth:** NextAuth.js v5 (credentials-based, JWT sessions)
- **Job Queue:** pg-boss (async matching & outreach workers)
- **Real-time:** Socket.io
- **Notifications:** Twilio (SMS) + SendGrid (email)
- **Storage:** AWS S3 (patient photo uploads — JPEG/PNG, max 5 MB)
- **Styling:** Tailwind CSS

---

## Roles

| Role | Access |
|------|--------|
| **Patient** | Submits intake form, selects a provider, tracks case status |
| **Provider** | Views assigned cases, updates availability, manages profile |
| **Ops / Admin** | Full case queue, provider management, outreach controls |

---

## Getting Started

### Prerequisites

- Node.js >= 20
- PostgreSQL with PostGIS extension
- Twilio account (SMS outreach)
- SendGrid account (email outreach)
- AWS S3 bucket (photo uploads)

### Installation

```bash
npm install
```

### Environment Variables

Copy `.env.example` and fill in your values:

```bash
cp .env.example .env.local
```

Required variables:

```env
DATABASE_URL=postgresql://...
DIRECT_URL=postgresql://...
NEXTAUTH_SECRET=...
NEXT_PUBLIC_APP_URL=http://localhost:3010

# Twilio
TWILIO_ACCOUNT_SID=...
TWILIO_AUTH_TOKEN=...
TWILIO_FROM_NUMBER=...

# SendGrid
SENDGRID_API_KEY=...
SENDGRID_FROM_EMAIL=...

# AWS S3
AWS_REGION=...
AWS_ACCESS_KEY_ID=...
AWS_SECRET_ACCESS_KEY=...
AWS_S3_BUCKET=...
```

### Database Setup

```bash
# Run migrations
npm run db:migrate

# Seed initial data
npm run db:seed
```

### Development

```bash
npm run dev
```

Runs the Next.js server with Socket.io on `http://localhost:3010`.

---

## Project Structure

```
src/
├── app/
│   ├── intake/          # Patient intake form & case status tracking
│   ├── provider/        # Provider dashboard, cases, settings
│   ├── admin/           # Ops dashboard, case queue, provider management
│   ├── outreach/        # Provider response pages (accept/decline via link)
│   └── api/             # REST API routes
├── engines/
│   └── matching.ts      # Provider scoring & ranking algorithm
├── workers/
│   ├── matcher.ts       # Async job: geocode → match → store results
│   └── notifier.ts      # Async job: send SMS/email outreach to providers
├── lib/                 # Auth, DB client, shared utilities
├── schemas/             # Zod validation schemas
└── types/               # Shared TypeScript types
```

---

## Key Flows

### Patient Flow
1. Patient submits intake form at `/intake` (issue, urgency, ZIP, contact info)
2. System geocodes ZIP and runs provider matching asynchronously
3. Patient visits `/intake/confirm` to view and select from matched providers
4. Outreach is sent to selected provider via SMS + email
5. Provider accepts/declines; patient is notified of outcome

### Provider Flow
1. Provider logs in at `/provider`
2. Views case details and manages availability toggle
3. Responds to outreach via tokenized link (no login required)
4. Updates profile and credentials at `/provider/settings`

### Ops Flow
1. Ops logs in at `/admin`
2. Monitors case queue across all statuses
3. Can manually trigger re-matching, send outreach, or assign a provider
4. Manages provider directory (activate/deactivate, edit details)

---

## Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start dev server (Next.js + Socket.io) |
| `npm run build` | Production build |
| `npm run typecheck` | TypeScript check |
| `npm run lint` | ESLint |
| `npm run db:migrate` | Run Prisma migrations |
| `npm run db:seed` | Seed database |
| `npm run db:studio` | Open Prisma Studio |
| `npm test` | Run unit tests (Vitest) |
| `npm run test:e2e` | Run end-to-end tests (Playwright) |

---

## License

Private — all rights reserved.
