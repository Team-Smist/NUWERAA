-- DB-CR-04: Persist connection-test outcomes on SourceValidationRun
-- Applied by Member 01 (agent-07) under D-053 / D-054

ALTER TABLE "SourceValidationRun"
  ADD COLUMN "runKind" VARCHAR(24) NOT NULL DEFAULT 'QUALITY',
  ADD COLUMN "metadata" JSONB;

ALTER TABLE "SourceValidationRun"
  ADD CONSTRAINT "chk_source_validation_run_kind"
  CHECK ("runKind" IN ('QUALITY', 'CONNECTION'));

CREATE INDEX "SourceValidationRun_dataSourceId_runKind_startedAt_idx"
  ON "SourceValidationRun"("dataSourceId", "runKind", "startedAt");
