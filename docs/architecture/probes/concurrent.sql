BEGIN;
SELECT set_config('probe.school','1',true);
UPDATE probe.obligation SET remaining=remaining-80 WHERE id=1 AND remaining>=80;
SELECT pg_sleep(0.15);
COMMIT;
