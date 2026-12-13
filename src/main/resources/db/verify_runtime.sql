-- S3.1 attestation release 3, PostgreSQL 17. One boolean for startup, readiness and psql.
-- No runtime-side learning. Compare both directions against a reviewed catalog.
WITH approved_history(installed_rank, version, script, type, description, checksum, success) AS (
    VALUES
        (1, '1', 'V1__foundation.sql', 'SQL', 'foundation', -1282904560, true),
        (2, '2', 'V2__foundation_attestation.sql', 'SQL', 'foundation attestation', 1733970145, true),
        (3, '3', 'V3__migration_identity.sql', 'SQL', 'migration identity', -1600407665, true)
), history AS (
    SELECT installed_rank, version, script, type, description, checksum, success
    FROM finance.applied_migrations
), namespaces AS (
    SELECT * FROM pg_catalog.pg_namespace WHERE nspname IN ('finance','finance_history')
), relations AS (
    SELECT c.*, n.nspname || '.' || c.relname AS object_name
    FROM pg_catalog.pg_class c JOIN namespaces n ON n.oid=c.relnamespace
), actual(kind, object_name, definition) AS (
    SELECT 'schema', nspname::text, jsonb_build_array(pg_get_userbyid(nspowner), nspacl::text)
    FROM namespaces
    UNION ALL
    SELECT 'relation', object_name, jsonb_build_array(relkind, pg_get_userbyid(relowner),
        relpersistence, relrowsecurity, relforcerowsecurity, relispartition, reloptions,
        nullif(relacl, acldefault('r', relowner))::text)
    FROM relations
    UNION ALL
    SELECT 'column', r.object_name || '.' || a.attname,
        jsonb_build_array(a.attnum, format_type(a.atttypid,a.atttypmod), a.attnotnull,
            a.attidentity, a.attgenerated, a.attcollation::regcollation::text,
            pg_get_expr(d.adbin,d.adrelid), a.attacl::text)
    FROM relations r JOIN pg_catalog.pg_attribute a ON a.attrelid=r.oid
    LEFT JOIN pg_catalog.pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum
    WHERE a.attnum>0 AND NOT a.attisdropped AND r.relkind IN ('r','p','v','m','f')
    UNION ALL
    SELECT 'constraint', r.object_name || '.' || c.conname,
        jsonb_build_array(c.contype, c.convalidated, c.condeferrable, c.condeferred,
                          pg_get_constraintdef(c.oid, false))
    FROM pg_catalog.pg_constraint c JOIN relations r ON r.oid=c.conrelid
    UNION ALL
    SELECT 'index', r.object_name, jsonb_build_array(i.indisvalid, i.indisready, i.indislive,
        i.indisunique, i.indisprimary, i.indisexclusion, pg_get_indexdef(i.indexrelid))
    FROM pg_catalog.pg_index i JOIN relations r ON r.oid=i.indexrelid
    UNION ALL
    SELECT 'policy', r.object_name || '.' || p.polname,
        jsonb_build_array(p.polcmd, p.polpermissive, p.polroles::regrole[]::text,
                          pg_get_expr(p.polqual,p.polrelid), pg_get_expr(p.polwithcheck,p.polrelid))
    FROM pg_catalog.pg_policy p JOIN relations r ON r.oid=p.polrelid
    UNION ALL
    SELECT 'view', object_name, jsonb_build_array(pg_get_viewdef(oid,false))
    FROM relations WHERE relkind IN ('v','m')
    UNION ALL
    SELECT 'default ACL', coalesce(n.nspname::text,'*') || '.' || a.defaclobjtype::text,
           jsonb_build_array(a.defaclacl::text)
    FROM pg_catalog.pg_default_acl a LEFT JOIN namespaces n ON n.oid=a.defaclnamespace
    WHERE a.defaclrole='finance_owner'::regrole AND (a.defaclnamespace=0 OR n.oid IS NOT NULL)
    UNION ALL
    SELECT 'routine', n.nspname || '.' || p.proname, jsonb_build_array(pg_get_userbyid(p.proowner),
           p.prokind, p.prosecdef, p.proconfig, p.proacl::text, p.prosrc, p.proargtypes::regtype[]::text)
    FROM pg_catalog.pg_proc p JOIN namespaces n ON n.oid=p.pronamespace
    UNION ALL
    SELECT 'trigger', r.object_name || '.' || t.tgname,
           jsonb_build_array(t.tgenabled, pg_get_triggerdef(t.oid, false))
    FROM pg_catalog.pg_trigger t JOIN relations r ON r.oid=t.tgrelid WHERE NOT t.tgisinternal
    UNION ALL
    SELECT 'type', n.nspname || '.' || t.typname, jsonb_build_array(t.typtype, pg_get_userbyid(t.typowner))
    FROM pg_catalog.pg_type t JOIN namespaces n ON t.typnamespace=n.oid
    WHERE t.typrelid=0 AND t.typelem=0
), approved(kind, object_name, definition) AS (
    SELECT row_value->>0, row_value->>1, row_value->2
    FROM jsonb_array_elements($contract$
[
["column", "finance.academic_years.created_at", [7, "timestamp with time zone", true, "", "", "-", "now()", null]],
["column", "finance.academic_years.ends_on", [5, "date", true, "", "", "-", null, null]],
["column", "finance.academic_years.id", [1, "uuid", true, "", "", "-", "gen_random_uuid()", null]],
["column", "finance.academic_years.name", [3, "character varying(80)", true, "", "", "\"default\"", null, null]],
["column", "finance.academic_years.school_id", [2, "uuid", true, "", "", "-", null, null]],
["column", "finance.academic_years.starts_on", [4, "date", true, "", "", "-", null, null]],
["column", "finance.academic_years.status", [6, "text", true, "", "", "\"default\"", null, null]],
["column", "finance.app_users.auth_subject", [2, "uuid", true, "", "", "-", null, "{finance_runtime=r/finance_owner}"]],
["column", "finance.app_users.created_at", [4, "timestamp with time zone", true, "", "", "-", "now()", null]],
["column", "finance.app_users.id", [1, "uuid", true, "", "", "-", "gen_random_uuid()", "{finance_runtime=r/finance_owner}"]],
["column", "finance.app_users.status", [3, "text", true, "", "", "\"default\"", null, "{finance_runtime=r/finance_owner}"]],
["column", "finance.applied_migrations.checksum", [2, "integer", false, "", "", "-", null, null]],
["column", "finance.applied_migrations.description", [7, "character varying(200)", false, "", "", "\"default\"", null, null]],
["column", "finance.applied_migrations.installed_rank", [4, "integer", false, "", "", "-", null, null]],
["column", "finance.applied_migrations.script", [5, "character varying(1000)", false, "", "", "\"default\"", null, null]],
["column", "finance.applied_migrations.success", [3, "boolean", false, "", "", "-", null, null]],
["column", "finance.applied_migrations.type", [6, "character varying(20)", false, "", "", "\"default\"", null, null]],
["column", "finance.applied_migrations.version", [1, "character varying(50)", false, "", "", "\"default\"", null, null]],
["column", "finance.audit_logs.action", [4, "character varying(80)", true, "", "", "\"default\"", null, "{finance_runtime=a/finance_owner}"]],
["column", "finance.audit_logs.correlation_id", [6, "uuid", true, "", "", "-", null, "{finance_runtime=a/finance_owner}"]],
["column", "finance.audit_logs.created_at", [8, "timestamp with time zone", true, "", "", "-", "now()", null]],
["column", "finance.audit_logs.entity_id", [5, "uuid", true, "", "", "-", null, "{finance_runtime=a/finance_owner}"]],
["column", "finance.audit_logs.id", [1, "uuid", true, "", "", "-", "gen_random_uuid()", null]],
["column", "finance.audit_logs.membership_id", [3, "uuid", true, "", "", "-", null, "{finance_runtime=a/finance_owner}"]],
["column", "finance.audit_logs.occurred_at", [7, "timestamp with time zone", true, "", "", "-", "now()", null]],
["column", "finance.audit_logs.school_id", [2, "uuid", true, "", "", "-", null, "{finance_runtime=a/finance_owner}"]],
["column", "finance.classes.active", [5, "boolean", true, "", "", "-", "true", null]],
["column", "finance.classes.created_at", [6, "timestamp with time zone", true, "", "", "-", "now()", null]],
["column", "finance.classes.display_order", [4, "integer", true, "", "", "-", "0", null]],
["column", "finance.classes.id", [1, "uuid", true, "", "", "-", "gen_random_uuid()", null]],
["column", "finance.classes.name", [3, "character varying(80)", true, "", "", "\"default\"", null, null]],
["column", "finance.classes.school_id", [2, "uuid", true, "", "", "-", null, null]],
["column", "finance.financial_years.created_at", [7, "timestamp with time zone", true, "", "", "-", "now()", null]],
["column", "finance.financial_years.ends_on", [5, "date", true, "", "", "-", null, null]],
["column", "finance.financial_years.id", [1, "uuid", true, "", "", "-", "gen_random_uuid()", null]],
["column", "finance.financial_years.label", [3, "character varying(80)", true, "", "", "\"default\"", null, null]],
["column", "finance.financial_years.school_id", [2, "uuid", true, "", "", "-", null, null]],
["column", "finance.financial_years.starts_on", [4, "date", true, "", "", "-", null, null]],
["column", "finance.financial_years.status", [6, "text", true, "", "", "\"default\"", null, null]],
["column", "finance.school_memberships.created_at", [6, "timestamp with time zone", true, "", "", "-", "now()", null]],
["column", "finance.school_memberships.id", [1, "uuid", true, "", "", "-", "gen_random_uuid()", "{finance_runtime=r/finance_owner}"]],
["column", "finance.school_memberships.role", [4, "text", true, "", "", "\"default\"", null, "{finance_runtime=r/finance_owner}"]],
["column", "finance.school_memberships.school_id", [2, "uuid", true, "", "", "-", null, "{finance_runtime=r/finance_owner}"]],
["column", "finance.school_memberships.status", [5, "text", true, "", "", "\"default\"", null, "{finance_runtime=r/finance_owner}"]],
["column", "finance.school_memberships.user_id", [3, "uuid", true, "", "", "-", null, "{finance_runtime=r/finance_owner}"]],
["column", "finance.school_settings.created_at", [7, "timestamp with time zone", true, "", "", "-", "now()", null]],
["column", "finance.school_settings.currency", [4, "character varying(3)", true, "", "", "\"default\"", "'INR'::character varying", null]],
["column", "finance.school_settings.display_name", [3, "character varying(120)", true, "", "", "\"default\"", null, "{finance_runtime=w/finance_owner}"]],
["column", "finance.school_settings.id", [1, "uuid", true, "", "", "-", "gen_random_uuid()", null]],
["column", "finance.school_settings.school_id", [2, "uuid", true, "", "", "-", null, null]],
["column", "finance.school_settings.timezone", [5, "character varying(64)", true, "", "", "\"default\"", "'Asia/Kolkata'::character varying", null]],
["column", "finance.school_settings.updated_at", [8, "timestamp with time zone", true, "", "", "-", "now()", "{finance_runtime=w/finance_owner}"]],
["column", "finance.school_settings.version", [6, "bigint", true, "", "", "-", "0", "{finance_runtime=w/finance_owner}"]],
["column", "finance.schools.code", [2, "character varying(40)", true, "", "", "\"default\"", null, null]],
["column", "finance.schools.created_at", [6, "timestamp with time zone", true, "", "", "-", "now()", null]],
["column", "finance.schools.id", [1, "uuid", true, "", "", "-", "gen_random_uuid()", "{finance_runtime=r/finance_owner}"]],
["column", "finance.schools.name", [3, "character varying(160)", true, "", "", "\"default\"", null, null]],
["column", "finance.schools.status", [5, "text", true, "", "", "\"default\"", null, "{finance_runtime=r/finance_owner}"]],
["column", "finance.schools.timezone", [4, "text", true, "", "", "\"default\"", "'Asia/Kolkata'::text", null]],
["column", "finance.sections.active", [5, "boolean", true, "", "", "-", "true", null]],
["column", "finance.sections.class_id", [3, "uuid", true, "", "", "-", null, null]],
["column", "finance.sections.created_at", [6, "timestamp with time zone", true, "", "", "-", "now()", null]],
["column", "finance.sections.id", [1, "uuid", true, "", "", "-", "gen_random_uuid()", null]],
["column", "finance.sections.name", [4, "character varying(80)", true, "", "", "\"default\"", null, null]],
["column", "finance.sections.school_id", [2, "uuid", true, "", "", "-", null, null]],
["column", "finance_history.flyway_schema_history.checksum", [6, "integer", false, "", "", "-", null, null]],
["column", "finance_history.flyway_schema_history.description", [3, "character varying(200)", true, "", "", "\"default\"", null, null]],
["column", "finance_history.flyway_schema_history.execution_time", [9, "integer", true, "", "", "-", null, null]],
["column", "finance_history.flyway_schema_history.installed_by", [7, "character varying(100)", true, "", "", "\"default\"", null, null]],
["column", "finance_history.flyway_schema_history.installed_on", [8, "timestamp without time zone", true, "", "", "-", "now()", null]],
["column", "finance_history.flyway_schema_history.installed_rank", [1, "integer", true, "", "", "-", null, null]],
["column", "finance_history.flyway_schema_history.script", [5, "character varying(1000)", true, "", "", "\"default\"", null, null]],
["column", "finance_history.flyway_schema_history.success", [10, "boolean", true, "", "", "-", null, null]],
["column", "finance_history.flyway_schema_history.type", [4, "character varying(20)", true, "", "", "\"default\"", null, null]],
["column", "finance_history.flyway_schema_history.version", [2, "character varying(50)", false, "", "", "\"default\"", null, null]],
["constraint", "finance.academic_years.academic_years_check", ["c", true, false, false, "CHECK ((ends_on >= starts_on))"]],
["constraint", "finance.academic_years.academic_years_pkey", ["p", true, false, false, "PRIMARY KEY (id)"]],
["constraint", "finance.academic_years.academic_years_school_id_daterange_excl", ["x", true, false, false, "EXCLUDE USING gist (school_id WITH =, daterange(starts_on, ends_on, '[]'::text) WITH &&)"]],
["constraint", "finance.academic_years.academic_years_school_id_fkey", ["f", true, false, false, "FOREIGN KEY (school_id) REFERENCES finance.schools(id)"]],
["constraint", "finance.academic_years.academic_years_school_id_id_key", ["u", true, false, false, "UNIQUE (school_id, id)"]],
["constraint", "finance.academic_years.academic_years_school_id_name_key", ["u", true, false, false, "UNIQUE (school_id, name)"]],
["constraint", "finance.academic_years.academic_years_status_check", ["c", true, false, false, "CHECK ((status = ANY (ARRAY['ACTIVE'::text, 'CLOSED'::text, 'PLANNED'::text])))"]],
["constraint", "finance.app_users.app_users_auth_subject_key", ["u", true, false, false, "UNIQUE (auth_subject)"]],
["constraint", "finance.app_users.app_users_pkey", ["p", true, false, false, "PRIMARY KEY (id)"]],
["constraint", "finance.app_users.app_users_status_check", ["c", true, false, false, "CHECK ((status = ANY (ARRAY['ACTIVE'::text, 'INACTIVE'::text])))"]],
["constraint", "finance.audit_logs.audit_logs_pkey", ["p", true, false, false, "PRIMARY KEY (id)"]],
["constraint", "finance.audit_logs.audit_logs_school_id_fkey", ["f", true, false, false, "FOREIGN KEY (school_id) REFERENCES finance.schools(id)"]],
["constraint", "finance.audit_logs.audit_logs_school_id_id_key", ["u", true, false, false, "UNIQUE (school_id, id)"]],
["constraint", "finance.audit_logs.audit_logs_school_id_membership_id_fkey", ["f", true, false, false, "FOREIGN KEY (school_id, membership_id) REFERENCES finance.school_memberships(school_id, id)"]],
["constraint", "finance.classes.classes_pkey", ["p", true, false, false, "PRIMARY KEY (id)"]],
["constraint", "finance.classes.classes_school_id_fkey", ["f", true, false, false, "FOREIGN KEY (school_id) REFERENCES finance.schools(id)"]],
["constraint", "finance.classes.classes_school_id_id_key", ["u", true, false, false, "UNIQUE (school_id, id)"]],
["constraint", "finance.classes.classes_school_id_name_key", ["u", true, false, false, "UNIQUE (school_id, name)"]],
["constraint", "finance.financial_years.financial_years_check", ["c", true, false, false, "CHECK ((ends_on >= starts_on))"]],
["constraint", "finance.financial_years.financial_years_pkey", ["p", true, false, false, "PRIMARY KEY (id)"]],
["constraint", "finance.financial_years.financial_years_school_id_daterange_excl", ["x", true, false, false, "EXCLUDE USING gist (school_id WITH =, daterange(starts_on, ends_on, '[]'::text) WITH &&)"]],
["constraint", "finance.financial_years.financial_years_school_id_fkey", ["f", true, false, false, "FOREIGN KEY (school_id) REFERENCES finance.schools(id)"]],
["constraint", "finance.financial_years.financial_years_school_id_id_key", ["u", true, false, false, "UNIQUE (school_id, id)"]],
["constraint", "finance.financial_years.financial_years_school_id_label_key", ["u", true, false, false, "UNIQUE (school_id, label)"]],
["constraint", "finance.financial_years.financial_years_status_check", ["c", true, false, false, "CHECK ((status = ANY (ARRAY['ACTIVE'::text, 'CLOSED'::text, 'PLANNED'::text])))"]],
["constraint", "finance.school_memberships.school_memberships_pkey", ["p", true, false, false, "PRIMARY KEY (id)"]],
["constraint", "finance.school_memberships.school_memberships_role_check", ["c", true, false, false, "CHECK ((role = 'ACCOUNTANT'::text))"]],
["constraint", "finance.school_memberships.school_memberships_school_id_fkey", ["f", true, false, false, "FOREIGN KEY (school_id) REFERENCES finance.schools(id)"]],
["constraint", "finance.school_memberships.school_memberships_school_id_id_key", ["u", true, false, false, "UNIQUE (school_id, id)"]],
["constraint", "finance.school_memberships.school_memberships_school_id_user_id_key", ["u", true, false, false, "UNIQUE (school_id, user_id)"]],
["constraint", "finance.school_memberships.school_memberships_status_check", ["c", true, false, false, "CHECK ((status = ANY (ARRAY['ACTIVE'::text, 'INACTIVE'::text])))"]],
["constraint", "finance.school_memberships.school_memberships_user_id_fkey", ["f", true, false, false, "FOREIGN KEY (user_id) REFERENCES finance.app_users(id)"]],
["constraint", "finance.school_settings.school_settings_currency_check", ["c", true, false, false, "CHECK (((currency)::text = 'INR'::text))"]],
["constraint", "finance.school_settings.school_settings_display_name_check", ["c", true, false, false, "CHECK ((btrim((display_name)::text) <> ''::text))"]],
["constraint", "finance.school_settings.school_settings_pkey", ["p", true, false, false, "PRIMARY KEY (id)"]],
["constraint", "finance.school_settings.school_settings_school_id_fkey", ["f", true, false, false, "FOREIGN KEY (school_id) REFERENCES finance.schools(id)"]],
["constraint", "finance.school_settings.school_settings_school_id_id_key", ["u", true, false, false, "UNIQUE (school_id, id)"]],
["constraint", "finance.school_settings.school_settings_school_id_key", ["u", true, false, false, "UNIQUE (school_id)"]],
["constraint", "finance.school_settings.school_settings_timezone_check", ["c", true, false, false, "CHECK (((timezone)::text = 'Asia/Kolkata'::text))"]],
["constraint", "finance.schools.schools_code_key", ["u", true, false, false, "UNIQUE (code)"]],
["constraint", "finance.schools.schools_pkey", ["p", true, false, false, "PRIMARY KEY (id)"]],
["constraint", "finance.schools.schools_status_check", ["c", true, false, false, "CHECK ((status = ANY (ARRAY['ACTIVE'::text, 'INACTIVE'::text])))"]],
["constraint", "finance.sections.sections_pkey", ["p", true, false, false, "PRIMARY KEY (id)"]],
["constraint", "finance.sections.sections_school_id_class_id_fkey", ["f", true, false, false, "FOREIGN KEY (school_id, class_id) REFERENCES finance.classes(school_id, id)"]],
["constraint", "finance.sections.sections_school_id_class_id_name_key", ["u", true, false, false, "UNIQUE (school_id, class_id, name)"]],
["constraint", "finance.sections.sections_school_id_fkey", ["f", true, false, false, "FOREIGN KEY (school_id) REFERENCES finance.schools(id)"]],
["constraint", "finance.sections.sections_school_id_id_key", ["u", true, false, false, "UNIQUE (school_id, id)"]],
["constraint", "finance_history.flyway_schema_history.flyway_schema_history_pk", ["p", true, false, false, "PRIMARY KEY (installed_rank)"]],
["default ACL", "*.f", ["{finance_owner=X/finance_owner}"]],
["index", "finance.academic_years_pkey", [true, true, true, true, true, false, "CREATE UNIQUE INDEX academic_years_pkey ON finance.academic_years USING btree (id)"]],
["index", "finance.academic_years_school_id_daterange_excl", [true, true, true, false, false, true, "CREATE INDEX academic_years_school_id_daterange_excl ON finance.academic_years USING gist (school_id, daterange(starts_on, ends_on, '[]'::text))"]],
["index", "finance.academic_years_school_id_id_key", [true, true, true, true, false, false, "CREATE UNIQUE INDEX academic_years_school_id_id_key ON finance.academic_years USING btree (school_id, id)"]],
["index", "finance.academic_years_school_id_name_key", [true, true, true, true, false, false, "CREATE UNIQUE INDEX academic_years_school_id_name_key ON finance.academic_years USING btree (school_id, name)"]],
["index", "finance.app_users_auth_subject_key", [true, true, true, true, false, false, "CREATE UNIQUE INDEX app_users_auth_subject_key ON finance.app_users USING btree (auth_subject)"]],
["index", "finance.app_users_pkey", [true, true, true, true, true, false, "CREATE UNIQUE INDEX app_users_pkey ON finance.app_users USING btree (id)"]],
["index", "finance.audit_logs_pkey", [true, true, true, true, true, false, "CREATE UNIQUE INDEX audit_logs_pkey ON finance.audit_logs USING btree (id)"]],
["index", "finance.audit_logs_school_id_id_key", [true, true, true, true, false, false, "CREATE UNIQUE INDEX audit_logs_school_id_id_key ON finance.audit_logs USING btree (school_id, id)"]],
["index", "finance.audit_membership_idx", [true, true, true, false, false, false, "CREATE INDEX audit_membership_idx ON finance.audit_logs USING btree (school_id, membership_id)"]],
["index", "finance.audit_time_idx", [true, true, true, false, false, false, "CREATE INDEX audit_time_idx ON finance.audit_logs USING btree (school_id, occurred_at, id)"]],
["index", "finance.classes_pkey", [true, true, true, true, true, false, "CREATE UNIQUE INDEX classes_pkey ON finance.classes USING btree (id)"]],
["index", "finance.classes_school_id_id_key", [true, true, true, true, false, false, "CREATE UNIQUE INDEX classes_school_id_id_key ON finance.classes USING btree (school_id, id)"]],
["index", "finance.classes_school_id_name_key", [true, true, true, true, false, false, "CREATE UNIQUE INDEX classes_school_id_name_key ON finance.classes USING btree (school_id, name)"]],
["index", "finance.financial_years_pkey", [true, true, true, true, true, false, "CREATE UNIQUE INDEX financial_years_pkey ON finance.financial_years USING btree (id)"]],
["index", "finance.financial_years_school_id_daterange_excl", [true, true, true, false, false, true, "CREATE INDEX financial_years_school_id_daterange_excl ON finance.financial_years USING gist (school_id, daterange(starts_on, ends_on, '[]'::text))"]],
["index", "finance.financial_years_school_id_id_key", [true, true, true, true, false, false, "CREATE UNIQUE INDEX financial_years_school_id_id_key ON finance.financial_years USING btree (school_id, id)"]],
["index", "finance.financial_years_school_id_label_key", [true, true, true, true, false, false, "CREATE UNIQUE INDEX financial_years_school_id_label_key ON finance.financial_years USING btree (school_id, label)"]],
["index", "finance.memberships_user_idx", [true, true, true, false, false, false, "CREATE INDEX memberships_user_idx ON finance.school_memberships USING btree (user_id)"]],
["index", "finance.school_memberships_pkey", [true, true, true, true, true, false, "CREATE UNIQUE INDEX school_memberships_pkey ON finance.school_memberships USING btree (id)"]],
["index", "finance.school_memberships_school_id_id_key", [true, true, true, true, false, false, "CREATE UNIQUE INDEX school_memberships_school_id_id_key ON finance.school_memberships USING btree (school_id, id)"]],
["index", "finance.school_memberships_school_id_user_id_key", [true, true, true, true, false, false, "CREATE UNIQUE INDEX school_memberships_school_id_user_id_key ON finance.school_memberships USING btree (school_id, user_id)"]],
["index", "finance.school_settings_pkey", [true, true, true, true, true, false, "CREATE UNIQUE INDEX school_settings_pkey ON finance.school_settings USING btree (id)"]],
["index", "finance.school_settings_school_id_id_key", [true, true, true, true, false, false, "CREATE UNIQUE INDEX school_settings_school_id_id_key ON finance.school_settings USING btree (school_id, id)"]],
["index", "finance.school_settings_school_id_key", [true, true, true, true, false, false, "CREATE UNIQUE INDEX school_settings_school_id_key ON finance.school_settings USING btree (school_id)"]],
["index", "finance.schools_code_key", [true, true, true, true, false, false, "CREATE UNIQUE INDEX schools_code_key ON finance.schools USING btree (code)"]],
["index", "finance.schools_pkey", [true, true, true, true, true, false, "CREATE UNIQUE INDEX schools_pkey ON finance.schools USING btree (id)"]],
["index", "finance.sections_pkey", [true, true, true, true, true, false, "CREATE UNIQUE INDEX sections_pkey ON finance.sections USING btree (id)"]],
["index", "finance.sections_school_id_class_id_name_key", [true, true, true, true, false, false, "CREATE UNIQUE INDEX sections_school_id_class_id_name_key ON finance.sections USING btree (school_id, class_id, name)"]],
["index", "finance.sections_school_id_id_key", [true, true, true, true, false, false, "CREATE UNIQUE INDEX sections_school_id_id_key ON finance.sections USING btree (school_id, id)"]],
["index", "finance_history.flyway_schema_history_pk", [true, true, true, true, true, false, "CREATE UNIQUE INDEX flyway_schema_history_pk ON finance_history.flyway_schema_history USING btree (installed_rank)"]],
["index", "finance_history.flyway_schema_history_s_idx", [true, true, true, false, false, false, "CREATE INDEX flyway_schema_history_s_idx ON finance_history.flyway_schema_history USING btree (success)"]],
["policy", "finance.academic_years.current_school", ["*", true, "{finance_runtime}", "(school_id = (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid)", "(school_id = (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid)"]],
["policy", "finance.app_users.verified_subject", ["r", true, "{finance_runtime}", "((auth_subject = (NULLIF(current_setting('app.subject'::text, true), ''::text))::uuid) AND (status = 'ACTIVE'::text))", null]],
["policy", "finance.audit_logs.current_school", ["*", true, "{finance_runtime}", "(school_id = (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid)", "(school_id = (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid)"]],
["policy", "finance.classes.current_school", ["*", true, "{finance_runtime}", "(school_id = (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid)", "(school_id = (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid)"]],
["policy", "finance.financial_years.current_school", ["*", true, "{finance_runtime}", "(school_id = (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid)", "(school_id = (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid)"]],
["policy", "finance.school_memberships.candidate_membership", ["r", true, "{finance_runtime}", "((status = 'ACTIVE'::text) AND (school_id IN ( SELECT schools.id\n   FROM finance.schools)) AND (user_id IN ( SELECT app_users.id\n   FROM finance.app_users)))", null]],
["policy", "finance.school_settings.current_school", ["*", true, "{finance_runtime}", "(school_id = (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid)", "(school_id = (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid)"]],
["policy", "finance.schools.selected_school", ["r", true, "{finance_runtime}", "((id = (NULLIF(current_setting('app.request_school'::text, true), ''::text))::uuid) AND (status = 'ACTIVE'::text))", null]],
["policy", "finance.sections.current_school", ["*", true, "{finance_runtime}", "(school_id = (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid)", "(school_id = (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid)"]],
["relation", "finance.academic_years", ["r", "finance_owner", "p", true, true, false, null, "{finance_owner=arwdDxtm/finance_owner,finance_runtime=r/finance_owner}"]],
["relation", "finance.academic_years_pkey", ["i", "finance_owner", "p", false, false, false, null, null]],
["relation", "finance.academic_years_school_id_daterange_excl", ["i", "finance_owner", "p", false, false, false, null, null]],
["relation", "finance.academic_years_school_id_id_key", ["i", "finance_owner", "p", false, false, false, null, null]],
["relation", "finance.academic_years_school_id_name_key", ["i", "finance_owner", "p", false, false, false, null, null]],
["relation", "finance.app_users", ["r", "finance_owner", "p", true, true, false, null, null]],
["relation", "finance.app_users_auth_subject_key", ["i", "finance_owner", "p", false, false, false, null, null]],
["relation", "finance.app_users_pkey", ["i", "finance_owner", "p", false, false, false, null, null]],
["relation", "finance.applied_migrations", ["v", "finance_owner", "p", false, false, false, null, "{finance_owner=arwdDxtm/finance_owner,finance_runtime=r/finance_owner}"]],
["relation", "finance.audit_logs", ["r", "finance_owner", "p", true, true, false, null, "{finance_owner=arwdDxtm/finance_owner,finance_runtime=r/finance_owner}"]],
["relation", "finance.audit_logs_pkey", ["i", "finance_owner", "p", false, false, false, null, null]],
["relation", "finance.audit_logs_school_id_id_key", ["i", "finance_owner", "p", false, false, false, null, null]],
["relation", "finance.audit_membership_idx", ["i", "finance_owner", "p", false, false, false, null, null]],
["relation", "finance.audit_time_idx", ["i", "finance_owner", "p", false, false, false, null, null]],
["relation", "finance.classes", ["r", "finance_owner", "p", true, true, false, null, "{finance_owner=arwdDxtm/finance_owner,finance_runtime=r/finance_owner}"]],
["relation", "finance.classes_pkey", ["i", "finance_owner", "p", false, false, false, null, null]],
["relation", "finance.classes_school_id_id_key", ["i", "finance_owner", "p", false, false, false, null, null]],
["relation", "finance.classes_school_id_name_key", ["i", "finance_owner", "p", false, false, false, null, null]],
["relation", "finance.financial_years", ["r", "finance_owner", "p", true, true, false, null, null]],
["relation", "finance.financial_years_pkey", ["i", "finance_owner", "p", false, false, false, null, null]],
["relation", "finance.financial_years_school_id_daterange_excl", ["i", "finance_owner", "p", false, false, false, null, null]],
["relation", "finance.financial_years_school_id_id_key", ["i", "finance_owner", "p", false, false, false, null, null]],
["relation", "finance.financial_years_school_id_label_key", ["i", "finance_owner", "p", false, false, false, null, null]],
["relation", "finance.memberships_user_idx", ["i", "finance_owner", "p", false, false, false, null, null]],
["relation", "finance.school_memberships", ["r", "finance_owner", "p", true, true, false, null, null]],
["relation", "finance.school_memberships_pkey", ["i", "finance_owner", "p", false, false, false, null, null]],
["relation", "finance.school_memberships_school_id_id_key", ["i", "finance_owner", "p", false, false, false, null, null]],
["relation", "finance.school_memberships_school_id_user_id_key", ["i", "finance_owner", "p", false, false, false, null, null]],
["relation", "finance.school_settings", ["r", "finance_owner", "p", true, true, false, null, "{finance_owner=arwdDxtm/finance_owner,finance_runtime=r/finance_owner}"]],
["relation", "finance.school_settings_pkey", ["i", "finance_owner", "p", false, false, false, null, null]],
["relation", "finance.school_settings_school_id_id_key", ["i", "finance_owner", "p", false, false, false, null, null]],
["relation", "finance.school_settings_school_id_key", ["i", "finance_owner", "p", false, false, false, null, null]],
["relation", "finance.schools", ["r", "finance_owner", "p", true, true, false, null, null]],
["relation", "finance.schools_code_key", ["i", "finance_owner", "p", false, false, false, null, null]],
["relation", "finance.schools_pkey", ["i", "finance_owner", "p", false, false, false, null, null]],
["relation", "finance.sections", ["r", "finance_owner", "p", true, true, false, null, "{finance_owner=arwdDxtm/finance_owner,finance_runtime=r/finance_owner}"]],
["relation", "finance.sections_pkey", ["i", "finance_owner", "p", false, false, false, null, null]],
["relation", "finance.sections_school_id_class_id_name_key", ["i", "finance_owner", "p", false, false, false, null, null]],
["relation", "finance.sections_school_id_id_key", ["i", "finance_owner", "p", false, false, false, null, null]],
["relation", "finance_history.flyway_schema_history", ["r", "finance_owner", "p", false, false, false, null, null]],
["relation", "finance_history.flyway_schema_history_pk", ["i", "finance_owner", "p", false, false, false, null, null]],
["relation", "finance_history.flyway_schema_history_s_idx", ["i", "finance_owner", "p", false, false, false, null, null]],
["schema", "finance", ["finance_owner", "{finance_owner=UC/finance_owner,finance_runtime=U/finance_owner}"]],
["schema", "finance_history", ["finance_owner", "{finance_owner=UC/finance_owner}"]],
["view", "finance.applied_migrations", [" SELECT version,\n    checksum,\n    success,\n    installed_rank,\n    script,\n    type,\n    description\n   FROM finance_history.flyway_schema_history;"]]
]
$contract$::jsonb) AS item(row_value)
)
SELECT current_user = 'finance_runtime' AND session_user = current_user
   AND current_setting('server_version_num')::int / 10000 = 17
   AND NOT EXISTS ((TABLE history EXCEPT ALL TABLE approved_history)
                   UNION ALL (TABLE approved_history EXCEPT ALL TABLE history))
   AND NOT EXISTS ((TABLE actual EXCEPT ALL TABLE approved)
                   UNION ALL (TABLE approved EXCEPT ALL TABLE actual))
   AND NOT EXISTS (SELECT FROM relations r JOIN pg_catalog.pg_trigger t ON t.tgrelid=r.oid
                   WHERE t.tgisinternal AND t.tgenabled <> 'O')
   AND NOT EXISTS (SELECT FROM relations r JOIN pg_catalog.pg_rewrite w ON w.ev_class=r.oid
                   WHERE w.rulename <> '_RETURN' OR r.relkind <> 'v' OR w.ev_enabled <> 'O')
   AND NOT EXISTS (SELECT FROM pg_catalog.pg_seclabel s JOIN relations r
                   ON s.classoid='pg_class'::regclass AND s.objoid=r.oid)
   AND NOT EXISTS (SELECT FROM pg_catalog.pg_inherits i JOIN relations r
                   ON i.inhrelid=r.oid OR i.inhparent=r.oid)
   AND NOT EXISTS (SELECT FROM pg_catalog.pg_operator o JOIN namespaces n ON o.oprnamespace=n.oid)
   AND NOT EXISTS (SELECT FROM pg_catalog.pg_collation c JOIN namespaces n ON c.collnamespace=n.oid)
   AND NOT EXISTS (SELECT FROM pg_catalog.pg_statistic_ext s JOIN namespaces n ON s.stxnamespace=n.oid)
   AND NOT EXISTS (SELECT FROM pg_catalog.pg_conversion c JOIN namespaces n ON c.connamespace=n.oid)
   AND EXISTS (SELECT FROM pg_roles WHERE rolname='finance_owner' AND NOT
       (rolcanlogin OR rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb OR rolreplication))
   AND EXISTS (SELECT FROM pg_roles WHERE rolname='finance_migrator' AND rolcanlogin AND NOT
       (rolinherit OR rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb OR rolreplication))
   AND pg_has_role('finance_migrator','finance_owner','SET')
   AND NOT EXISTS (SELECT FROM pg_auth_members WHERE member IN (current_user::regrole,'finance_owner'::regrole)
       OR (member='finance_migrator'::regrole AND (roleid<>'finance_owner'::regrole OR admin_option OR inherit_option)))
   AND EXISTS (SELECT FROM pg_roles WHERE rolname=current_user AND rolcanlogin AND NOT
       (rolsuper OR rolbypassrls OR rolcreatedb OR rolcreaterole OR rolreplication OR rolinherit))
   AND NOT has_database_privilege(current_database(),'CREATE,TEMPORARY')
   AND NOT EXISTS (SELECT FROM pg_namespace WHERE has_schema_privilege(oid,'CREATE'))
   AND has_schema_privilege('finance','USAGE')
   AND NOT has_schema_privilege('finance_history','USAGE')
   AND NOT EXISTS (SELECT FROM relations r WHERE r.relkind IN ('r','p') AND
       (r.relowner<>'finance_owner'::regrole
        OR (r.relnamespace='finance'::regnamespace AND (NOT r.relrowsecurity OR NOT r.relforcerowsecurity))
        OR has_table_privilege(r.oid,'MAINTAIN,TRUNCATE,TRIGGER,REFERENCES,DELETE')))
   AND NOT EXISTS (SELECT FROM pg_roles WHERE rolname IN ('anon','authenticated') AND
                   (has_schema_privilege(oid,'finance','USAGE') OR has_schema_privilege(oid,'finance_history','USAGE')))
   AS runtime_is_restricted;
