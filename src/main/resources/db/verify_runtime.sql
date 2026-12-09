-- Must return one TRUE when connected as the application's actual login.
WITH tables AS (
    SELECT c.* FROM pg_class c JOIN pg_namespace n ON c.relnamespace=n.oid
    WHERE n.nspname='finance' AND c.relkind IN ('r','p')
), columns AS (
    SELECT t.oid, t.relname, a.attname, a.attnum FROM tables t JOIN pg_attribute a ON a.attrelid=t.oid
    WHERE a.attnum>0 AND NOT a.attisdropped
)
SELECT current_user = 'finance_runtime' AND session_user = current_user
   AND (SELECT array_agg(relname::text ORDER BY relname) FROM tables) =
       ARRAY['academic_years','app_users','audit_logs','classes','financial_years','school_memberships','school_settings','schools','sections']
   AND (SELECT count(*)=2 AND count(DISTINCT version)=2 AND bool_and(success AND checksum IS NOT NULL AND (version,checksum) IN
        (('1',-1282904560),('2',1733970145))) FROM finance.applied_migrations)
   AND EXISTS (SELECT FROM pg_roles WHERE rolname='finance_owner' AND NOT
       (rolcanlogin OR rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb OR rolreplication))
   AND EXISTS (SELECT FROM pg_roles WHERE rolname='finance_migrator' AND rolcanlogin AND NOT
       (rolinherit OR rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb OR rolreplication))
   AND pg_has_role('finance_migrator','finance_owner','SET')
   AND NOT EXISTS (SELECT FROM tables t WHERE (SELECT count(*) FROM pg_policy WHERE polrelid=t.oid)<>1
         OR NOT EXISTS (SELECT FROM pg_policy p WHERE p.polrelid=t.oid
            AND p.polroles=ARRAY['finance_runtime'::regrole::oid] AND p.polqual IS NOT NULL
            AND p.polname=CASE t.relname WHEN 'schools' THEN 'selected_school' WHEN 'app_users' THEN 'verified_subject'
                         WHEN 'school_memberships' THEN 'candidate_membership' ELSE 'current_school' END))
   AND NOT EXISTS (SELECT FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
       WHERE n.nspname='finance' AND c.relkind IN ('S','m','v','f') AND c.relname<>'applied_migrations')
   AND NOT EXISTS (SELECT FROM tables WHERE relowner<>'finance_owner'::regrole OR has_table_privilege(oid,'MAINTAIN'))
   AND NOT EXISTS (SELECT FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
       WHERE n.nspname IN ('finance','finance_history') AND has_function_privilege(p.oid,'EXECUTE'))
   AND NOT EXISTS (SELECT FROM columns WHERE
       has_column_privilege(oid,attnum,'SELECT') <> (relname IN ('academic_years','audit_logs','classes','school_settings','sections')
         OR (relname='schools' AND attname IN ('id','status'))
         OR (relname='app_users' AND attname IN ('id','auth_subject','status'))
         OR (relname='school_memberships' AND attname IN ('id','school_id','user_id','role','status')))
       OR has_column_privilege(oid,attnum,'INSERT') <> (relname='audit_logs' AND attname IN ('school_id','membership_id','action','entity_id','correlation_id'))
       OR has_column_privilege(oid,attnum,'UPDATE') <> (relname='school_settings' AND attname IN ('display_name','version','updated_at'))
       OR has_column_privilege(oid,attnum,'REFERENCES'))
   AND NOT EXISTS (SELECT FROM pg_roles WHERE rolname=current_user
                   AND (rolsuper OR rolbypassrls OR rolcreatedb OR rolcreaterole OR rolreplication OR rolinherit))
   AND NOT EXISTS (SELECT FROM pg_auth_members WHERE member=current_user::regrole)
   AND NOT has_database_privilege(current_database(),'CREATE')
   AND NOT has_database_privilege(current_database(),'TEMPORARY')
   AND NOT EXISTS (SELECT FROM pg_namespace WHERE has_schema_privilege(oid,'CREATE'))
   AND NOT has_schema_privilege('finance_history','USAGE')
   AND NOT EXISTS (SELECT FROM pg_class c JOIN pg_namespace n ON c.relnamespace=n.oid
                   WHERE n.nspname='finance' AND c.relkind IN ('r','p')
                     AND (c.relowner=current_user::regrole OR NOT c.relrowsecurity OR NOT c.relforcerowsecurity
                          OR has_table_privilege(c.oid,'TRUNCATE,TRIGGER,REFERENCES,DELETE')))
   AND NOT has_any_column_privilege('finance.audit_logs','UPDATE')
   AND has_table_privilege('finance.audit_logs','SELECT')
   AND has_column_privilege('finance.audit_logs','action','INSERT')
   AND has_column_privilege('finance.school_settings','display_name','UPDATE')
   AND NOT has_any_column_privilege('finance.school_memberships','INSERT,UPDATE')
   AND NOT EXISTS (SELECT FROM pg_roles WHERE rolname IN ('anon','authenticated')
                   AND has_schema_privilege(oid,'finance','USAGE')) AS runtime_is_restricted;
