ALTER TABLE "case_notes" ADD COLUMN "follow_up" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "case_notes" ADD COLUMN "parent_id" UUID;
ALTER TABLE "case_notes" ADD CONSTRAINT "case_notes_parent_id_fkey"
  FOREIGN KEY ("parent_id") REFERENCES "case_notes"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
