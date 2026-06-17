-- Add password authentication to providers
ALTER TABLE "providers" ADD COLUMN "password_hash" TEXT;
