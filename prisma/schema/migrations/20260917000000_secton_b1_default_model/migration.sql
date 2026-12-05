-- Secton's chat completions API moved on from "copilot-zero"; the only
-- models offered now are "b1" and "b1-fast". Update the column default and
-- migrate any existing config still pointing at the old model name.
-- AlterTable
ALTER TABLE "SystemConfig" ALTER COLUMN "aiDefaultModel" SET DEFAULT 'b1';

-- DataMigration
UPDATE "SystemConfig" SET "aiDefaultModel" = 'b1' WHERE "aiDefaultModel" = 'copilot-zero';
