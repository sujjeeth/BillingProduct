
SELECT NOT EXISTS (SELECT FROM finance.school_settings)
   AND NOT EXISTS (SELECT id FROM finance.school_memberships);
BEGIN READ ONLY;
SET LOCAL app.school_id = '00000000-0000-4000-8000-000000000101';
SELECT count(*)=1 AND bool_and(school_id='00000000-0000-4000-8000-000000000101')
FROM finance.school_settings;
COMMIT;
SELECT NOT EXISTS (SELECT FROM finance.school_settings);
BEGIN READ ONLY;
SET LOCAL app.school_id = '00000000-0000-4000-8000-000000000102';
SELECT count(*)=1 AND bool_and(school_id='00000000-0000-4000-8000-000000000102')
FROM finance.school_settings;
ROLLBACK;
SELECT NOT EXISTS (SELECT FROM finance.school_settings);
