-- Add doctor_id FK to users table (for doctor portal auth)
ALTER TABLE "users" ADD COLUMN "doctor_id" UUID;

-- FK constraint: user.doctor_id → doctors.id
ALTER TABLE "users" ADD CONSTRAINT "users_doctor_id_fkey"
  FOREIGN KEY ("doctor_id") REFERENCES "doctors"("id") ON DELETE SET NULL ON UPDATE CASCADE;
