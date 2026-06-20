-- Migration: 20260620000003_prd_v25_schema
-- PRD v2.5 schema additions

-- 1. Add columns to doctors
ALTER TABLE "doctors"
  ADD COLUMN IF NOT EXISTS "specialties" TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS "accepting_emergency_cases" BOOLEAN NOT NULL DEFAULT true;

-- 2. Create provider_users table
CREATE TABLE IF NOT EXISTS "provider_users" (
  "id"          UUID        NOT NULL DEFAULT gen_random_uuid(),
  "user_id"     UUID        NOT NULL,
  "provider_id" UUID        NOT NULL,
  "role"        TEXT        NOT NULL,
  "active"      BOOLEAN     NOT NULL DEFAULT true,
  "created_at"  TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT "provider_users_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "provider_users_user_id_provider_id_key" UNIQUE ("user_id", "provider_id"),
  CONSTRAINT "provider_users_user_id_fkey"     FOREIGN KEY ("user_id")     REFERENCES "users"("id")     ON DELETE CASCADE,
  CONSTRAINT "provider_users_provider_id_fkey" FOREIGN KEY ("provider_id") REFERENCES "providers"("id") ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS "provider_users_provider_id_active_idx"
  ON "provider_users" ("provider_id", "active");

-- 3. Create doctor_assignments table
CREATE TABLE IF NOT EXISTS "doctor_assignments" (
  "id"          UUID        NOT NULL DEFAULT gen_random_uuid(),
  "case_id"     UUID        NOT NULL,
  "doctor_id"   UUID        NOT NULL,
  "assigned_by" UUID        NOT NULL,
  "mode"        TEXT        NOT NULL DEFAULT 'manual',
  "reason"      TEXT,
  "created_at"  TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT "doctor_assignments_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "doctor_assignments_case_id_fkey"   FOREIGN KEY ("case_id")   REFERENCES "cases"("id")   ON DELETE CASCADE,
  CONSTRAINT "doctor_assignments_doctor_id_fkey" FOREIGN KEY ("doctor_id") REFERENCES "doctors"("id")
);

CREATE INDEX IF NOT EXISTS "doctor_assignments_case_id_idx"   ON "doctor_assignments" ("case_id");
CREATE INDEX IF NOT EXISTS "doctor_assignments_doctor_id_idx" ON "doctor_assignments" ("doctor_id");

-- 4. Create provider_schedules table
CREATE TABLE IF NOT EXISTS "provider_schedules" (
  "id"           UUID    NOT NULL DEFAULT gen_random_uuid(),
  "provider_id"  UUID    NOT NULL,
  "day_of_week"  INTEGER NOT NULL,
  "start_time"   TEXT    NOT NULL,
  "end_time"     TEXT    NOT NULL,
  "lunch_start"  TEXT,
  "lunch_end"    TEXT,
  "active"       BOOLEAN NOT NULL DEFAULT true,

  CONSTRAINT "provider_schedules_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "provider_schedules_provider_id_day_of_week_key" UNIQUE ("provider_id", "day_of_week"),
  CONSTRAINT "provider_schedules_provider_id_fkey" FOREIGN KEY ("provider_id") REFERENCES "providers"("id") ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS "provider_schedules_provider_id_active_idx"
  ON "provider_schedules" ("provider_id", "active");

-- 5. Create provider_capacity table
CREATE TABLE IF NOT EXISTS "provider_capacity" (
  "id"                 UUID    NOT NULL DEFAULT gen_random_uuid(),
  "provider_id"        UUID    NOT NULL,
  "daily_capacity"     INTEGER NOT NULL DEFAULT 10,
  "weekly_capacity"    INTEGER NOT NULL DEFAULT 50,
  "max_open_cases"     INTEGER NOT NULL DEFAULT 20,
  "same_day_slots"     INTEGER NOT NULL DEFAULT 2,
  "current_open_cases" INTEGER NOT NULL DEFAULT 0,

  CONSTRAINT "provider_capacity_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "provider_capacity_provider_id_key" UNIQUE ("provider_id"),
  CONSTRAINT "provider_capacity_provider_id_fkey" FOREIGN KEY ("provider_id") REFERENCES "providers"("id") ON DELETE CASCADE
);

-- 6. Create provider_performance table
CREATE TABLE IF NOT EXISTS "provider_performance" (
  "id"                   UUID           NOT NULL DEFAULT gen_random_uuid(),
  "provider_id"          UUID           NOT NULL,
  "acceptance_rate"      NUMERIC(5, 2)  NOT NULL DEFAULT 0,
  "avg_response_minutes" NUMERIC(8, 2)  NOT NULL DEFAULT 0,
  "avg_handoff_minutes"  NUMERIC(8, 2)  NOT NULL DEFAULT 0,
  "completion_rate"      NUMERIC(5, 2)  NOT NULL DEFAULT 0,
  "patient_rating"       NUMERIC(3, 2)  NOT NULL DEFAULT 0,
  "no_show_rate"         NUMERIC(5, 2)  NOT NULL DEFAULT 0,
  "updated_at"           TIMESTAMPTZ    NOT NULL DEFAULT now(),

  CONSTRAINT "provider_performance_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "provider_performance_provider_id_key" UNIQUE ("provider_id"),
  CONSTRAINT "provider_performance_provider_id_fkey" FOREIGN KEY ("provider_id") REFERENCES "providers"("id") ON DELETE CASCADE
);

-- 7. Create patient_surveys table
CREATE TABLE IF NOT EXISTS "patient_surveys" (
  "id"                UUID        NOT NULL DEFAULT gen_random_uuid(),
  "case_id"           UUID        NOT NULL,
  "rating"            INTEGER     NOT NULL,
  "received_treatment" BOOLEAN    NOT NULL,
  "would_recommend"   BOOLEAN     NOT NULL,
  "comments"          TEXT,
  "submitted_at"      TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT "patient_surveys_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "patient_surveys_case_id_key" UNIQUE ("case_id"),
  CONSTRAINT "patient_surveys_case_id_fkey" FOREIGN KEY ("case_id") REFERENCES "cases"("id") ON DELETE CASCADE
);
