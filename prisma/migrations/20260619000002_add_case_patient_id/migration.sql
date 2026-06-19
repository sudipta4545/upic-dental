ALTER TABLE "cases" ADD COLUMN "patient_id" UUID;
CREATE INDEX "cases_patient_id_idx" ON "cases"("patient_id");
ALTER TABLE "cases" ADD CONSTRAINT "cases_patient_id_fkey"
  FOREIGN KEY ("patient_id") REFERENCES "users"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
