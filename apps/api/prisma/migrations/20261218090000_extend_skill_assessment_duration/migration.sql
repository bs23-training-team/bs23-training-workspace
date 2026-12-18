BEGIN;

ALTER TABLE "User"
  DROP CONSTRAINT chk_user_minutes,
  ADD CONSTRAINT chk_user_minutes CHECK ("skillAssessmentMinutes" >= 1);

ALTER TABLE "RetakeRequest"
  DROP CONSTRAINT chk_retake_minutes,
  ADD CONSTRAINT chk_retake_minutes CHECK ("minutes" >= 1);

COMMIT;
