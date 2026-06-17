-- CreateExtension
CREATE EXTENSION IF NOT EXISTS "postgis";

-- CreateTable
CREATE TABLE "cases" (
    "id" UUID NOT NULL,
    "case_number" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'new_unassigned',
    "urgency" TEXT NOT NULL,
    "risk_level" TEXT NOT NULL DEFAULT 'low',
    "issue_categories" TEXT[],
    "issue_other_text" TEXT,
    "patient_first" TEXT NOT NULL,
    "patient_last" TEXT NOT NULL,
    "patient_phone" TEXT NOT NULL,
    "patient_email" TEXT NOT NULL,
    "patient_zip" TEXT NOT NULL,
    "patient_location" geometry(Point,4326),
    "insurance_text" TEXT,
    "photo_url" TEXT,
    "accepted_provider_id" UUID,
    "ops_notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "handed_off_at" TIMESTAMP(3),
    "closed_at" TIMESTAMP(3),

    CONSTRAINT "cases_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "case_status_history" (
    "id" UUID NOT NULL,
    "case_id" UUID NOT NULL,
    "from_status" TEXT,
    "to_status" TEXT NOT NULL,
    "changed_by" TEXT NOT NULL,
    "note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "case_status_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "providers" (
    "id" UUID NOT NULL,
    "practice_name" TEXT NOT NULL,
    "dentist_first" TEXT NOT NULL,
    "dentist_last" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "address_street" TEXT NOT NULL,
    "address_city" TEXT NOT NULL,
    "address_state" CHAR(2) NOT NULL,
    "address_zip" TEXT NOT NULL,
    "location" geometry(Point,4326) NOT NULL,
    "service_radius_miles" INTEGER NOT NULL,
    "emergency_services" TEXT[],
    "availability_notes" TEXT,
    "accepts_new_patients" BOOLEAN NOT NULL DEFAULT true,
    "available" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "availability_token" TEXT NOT NULL,
    "available_updated_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "providers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "case_matches" (
    "id" UUID NOT NULL,
    "case_id" UUID NOT NULL,
    "provider_id" UUID NOT NULL,
    "rank" INTEGER NOT NULL,
    "score" DECIMAL(6,2) NOT NULL,
    "distance_miles" DECIMAL(6,2) NOT NULL,
    "matched_services" TEXT[],
    "rationale" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "case_matches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "outreach_logs" (
    "id" UUID NOT NULL,
    "case_id" UUID NOT NULL,
    "provider_id" UUID NOT NULL,
    "channel" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'sent',
    "accept_token" TEXT NOT NULL,
    "decline_token" TEXT NOT NULL,
    "token_expires_at" TIMESTAMP(3) NOT NULL,
    "external_msg_id" TEXT,
    "sent_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "responded_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "outreach_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "consumer_notifications" (
    "id" UUID NOT NULL,
    "case_id" UUID NOT NULL,
    "channel" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'sent',
    "external_msg_id" TEXT,
    "sent_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "consumer_notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "follow_up_responses" (
    "id" UUID NOT NULL,
    "case_id" UUID NOT NULL,
    "channel" TEXT NOT NULL,
    "received_care" BOOLEAN,
    "feedback_text" TEXT,
    "raw_reply" TEXT,
    "received_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "follow_up_responses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ops_users" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ops_users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "case_notes" (
    "id" UUID NOT NULL,
    "case_id" UUID NOT NULL,
    "author_id" UUID NOT NULL,
    "body" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "case_notes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "cases_case_number_key" ON "cases"("case_number");

-- CreateIndex
CREATE INDEX "cases_status_idx" ON "cases"("status");

-- CreateIndex
CREATE INDEX "cases_urgency_idx" ON "cases"("urgency");

-- CreateIndex
CREATE INDEX "cases_created_at_idx" ON "cases"("created_at" DESC);

-- CreateIndex
CREATE INDEX "cases_status_urgency_created_at_idx" ON "cases"("status", "urgency", "created_at" DESC);

-- PostGIS spatial index on patient_location (GIST)
CREATE INDEX "cases_patient_location_gist_idx" ON "cases" USING GIST ("patient_location");

-- CreateIndex
CREATE INDEX "case_status_history_case_id_created_at_idx" ON "case_status_history"("case_id", "created_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "providers_availability_token_key" ON "providers"("availability_token");

-- CreateIndex
CREATE INDEX "providers_active_available_idx" ON "providers"("active", "available");

-- CreateIndex
CREATE INDEX "providers_availability_token_idx" ON "providers"("availability_token");

-- PostGIS spatial index on provider location (GIST)
CREATE INDEX "providers_location_gist_idx" ON "providers" USING GIST ("location");

-- GIN index for array containment queries on emergency_services
CREATE INDEX "providers_emergency_services_gin_idx" ON "providers" USING GIN ("emergency_services");

-- CreateIndex
CREATE INDEX "case_matches_case_id_rank_idx" ON "case_matches"("case_id", "rank" ASC);

-- CreateIndex
CREATE INDEX "case_matches_provider_id_idx" ON "case_matches"("provider_id");

-- CreateIndex
CREATE UNIQUE INDEX "case_matches_case_id_provider_id_key" ON "case_matches"("case_id", "provider_id");

-- CreateIndex
CREATE UNIQUE INDEX "outreach_logs_accept_token_key" ON "outreach_logs"("accept_token");

-- CreateIndex
CREATE UNIQUE INDEX "outreach_logs_decline_token_key" ON "outreach_logs"("decline_token");

-- CreateIndex
CREATE INDEX "outreach_logs_case_id_sent_at_idx" ON "outreach_logs"("case_id", "sent_at" DESC);

-- CreateIndex
CREATE INDEX "outreach_logs_provider_id_idx" ON "outreach_logs"("provider_id");

-- CreateIndex
CREATE INDEX "outreach_logs_status_idx" ON "outreach_logs"("status");

-- CreateIndex
CREATE INDEX "consumer_notifications_case_id_idx" ON "consumer_notifications"("case_id");

-- CreateIndex
CREATE INDEX "follow_up_responses_case_id_idx" ON "follow_up_responses"("case_id");

-- CreateIndex
CREATE UNIQUE INDEX "ops_users_email_key" ON "ops_users"("email");

-- CreateIndex
CREATE INDEX "ops_users_email_idx" ON "ops_users"("email");

-- CreateIndex
CREATE INDEX "case_notes_case_id_created_at_idx" ON "case_notes"("case_id", "created_at" DESC);

-- AddForeignKey
ALTER TABLE "cases" ADD CONSTRAINT "cases_accepted_provider_id_fkey" FOREIGN KEY ("accepted_provider_id") REFERENCES "providers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "case_status_history" ADD CONSTRAINT "case_status_history_case_id_fkey" FOREIGN KEY ("case_id") REFERENCES "cases"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "case_matches" ADD CONSTRAINT "case_matches_case_id_fkey" FOREIGN KEY ("case_id") REFERENCES "cases"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "case_matches" ADD CONSTRAINT "case_matches_provider_id_fkey" FOREIGN KEY ("provider_id") REFERENCES "providers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "outreach_logs" ADD CONSTRAINT "outreach_logs_case_id_fkey" FOREIGN KEY ("case_id") REFERENCES "cases"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "outreach_logs" ADD CONSTRAINT "outreach_logs_provider_id_fkey" FOREIGN KEY ("provider_id") REFERENCES "providers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consumer_notifications" ADD CONSTRAINT "consumer_notifications_case_id_fkey" FOREIGN KEY ("case_id") REFERENCES "cases"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "follow_up_responses" ADD CONSTRAINT "follow_up_responses_case_id_fkey" FOREIGN KEY ("case_id") REFERENCES "cases"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "case_notes" ADD CONSTRAINT "case_notes_case_id_fkey" FOREIGN KEY ("case_id") REFERENCES "cases"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "case_notes" ADD CONSTRAINT "case_notes_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "ops_users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
