-- CreateTable: doctors (one-to-many with providers)
CREATE TABLE "doctors" (
    "id" UUID NOT NULL,
    "provider_id" UUID NOT NULL,
    "first_name" TEXT NOT NULL,
    "last_name" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "doctors_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "doctors_provider_id_active_idx" ON "doctors"("provider_id", "active");

-- AddForeignKey
ALTER TABLE "doctors" ADD CONSTRAINT "doctors_provider_id_fkey" FOREIGN KEY ("provider_id") REFERENCES "providers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Migrate existing dentist names from providers into the new doctors table
INSERT INTO "doctors" ("id", "provider_id", "first_name", "last_name", "active", "created_at")
SELECT gen_random_uuid(), "id", "dentist_first", "dentist_last", true, now()
FROM "providers";

-- AddColumn: doctor_id on outreach_logs
ALTER TABLE "outreach_logs" ADD COLUMN "doctor_id" UUID;

-- AddForeignKey
ALTER TABLE "outreach_logs" ADD CONSTRAINT "outreach_logs_doctor_id_fkey" FOREIGN KEY ("doctor_id") REFERENCES "doctors"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- DropColumn: dentist_first and dentist_last from providers (now in doctors table)
ALTER TABLE "providers" DROP COLUMN "dentist_first";
ALTER TABLE "providers" DROP COLUMN "dentist_last";
