ALTER TYPE "Position" ADD VALUE 'OTHER';

ALTER TABLE "User" ADD COLUMN "customPosition" VARCHAR(100);

-- Compare as text so the new enum value can be checked in the same migration.
ALTER TABLE "User" ADD CONSTRAINT "chk_user_custom_position"
CHECK (
    ("position"::text = 'OTHER' AND "customPosition" IS NOT NULL AND btrim("customPosition") <> '')
    OR ("position"::text <> 'OTHER' AND "customPosition" IS NULL)
);
