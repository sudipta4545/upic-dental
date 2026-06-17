-- Unified users table: replaces ops_users; links to providers via provider_id

-- 1. Create users table
CREATE TABLE "users" (
  "id"            UUID        NOT NULL DEFAULT gen_random_uuid(),
  "email"         TEXT        NOT NULL,
  "password_hash" TEXT        NOT NULL,
  "role"          TEXT        NOT NULL DEFAULT 'ops',
  "name"          TEXT        NOT NULL,
  "active"        BOOLEAN     NOT NULL DEFAULT true,
  "provider_id"   UUID        REFERENCES "providers"("id") ON DELETE SET NULL,
  "created_at"    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at"    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "users_email_key" ON "users"("email");
CREATE INDEX "users_role_idx"        ON "users"("role");
CREATE INDEX "users_provider_id_idx" ON "users"("provider_id");

-- 2. Migrate ops_users → users (preserve UUIDs so case_notes.author_id stays valid)
INSERT INTO "users" ("id", "email", "password_hash", "role", "name", "active", "created_at", "updated_at")
SELECT "id", "email", "password_hash", 'ops', "name", "active", "created_at", NOW()
FROM "ops_users";

-- 3. Create user rows for providers that already have a password_hash
INSERT INTO "users" ("email", "password_hash", "role", "name", "active", "provider_id", "created_at", "updated_at")
SELECT
  p."email",
  p."password_hash",
  'provider',
  p."dentist_first" || ' ' || p."dentist_last",
  p."active",
  p."id",
  p."created_at",
  NOW()
FROM "providers" p
WHERE p."password_hash" IS NOT NULL;

-- 4. Retarget case_notes.author_id FK to users (IDs are unchanged)
ALTER TABLE "case_notes" DROP CONSTRAINT "case_notes_author_id_fkey";
ALTER TABLE "case_notes" ADD CONSTRAINT "case_notes_author_id_fkey"
  FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE RESTRICT;

-- 5. Remove ops_users (data is now in users)
DROP TABLE "ops_users";

-- 6. Remove password_hash from providers (auth now in users)
ALTER TABLE "providers" DROP COLUMN "password_hash";
