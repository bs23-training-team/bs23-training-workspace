-- Display rename: "Final Assessment" is now "Progress Check".
-- Notification categories and the saved notification switches (which hold the GROUP name) are stored text,
-- so move the existing rows to the new names. Data only; no schema change.
UPDATE "Notification" SET "category" = 'Progress Check assigned' WHERE "category" = 'Final Assessment assigned';
UPDATE "Notification" SET "category" = 'Progress Check submitted' WHERE "category" = 'Final Assessment submitted';
UPDATE "Notification" SET "title" = 'Progress Check' WHERE "title" = 'Final Assessment' AND "category" = 'Progress Check assigned';
UPDATE "Notification" SET "title" = 'Progress Check handed in' WHERE "title" = 'Final Assessment handed in' AND "category" = 'Progress Check submitted';
UPDATE "NotificationPreference" SET "category" = 'Progress Check' WHERE "category" = 'Final Assessment';
