-- S3.4 attestation release 6, PostgreSQL 17. One boolean for startup, readiness and psql.
-- No runtime-side learning. Compare both directions against a reviewed catalog.
WITH approved_history(installed_rank, version, script, type, description, checksum, success) AS (
    VALUES
        (1, '1', 'V1__foundation.sql', 'SQL', 'foundation', -1282904560, true),
        (2, '2', 'V2__foundation_attestation.sql', 'SQL', 'foundation attestation', 1733970145, true),
        (3, '3', 'V3__migration_identity.sql', 'SQL', 'migration identity', -1600407665, true),
        (4, '4', 'V4__shared_identity.sql', 'SQL', 'shared identity', 2053485291, true),
        (5, '5', 'V5__membership_permissions.sql', 'SQL', 'membership permissions', -1246074205, true),
        (6, '6', 'V6__live_school_authority.sql', 'SQL', 'live school authority', -1942384117, true)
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
           p.prokind, p.prosecdef, p.proconfig, p.proacl::text, p.prosrc, p.proargtypes::regtype[]::text,
           CASE WHEN p.prokind='f' THEN pg_get_functiondef(p.oid) END)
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
["column", "finance.actor_identities.assurance", [5, "text", true, "", "", "\"default\"", null, null]],
["column", "finance.actor_identities.created_at", [2, "timestamp with time zone", true, "", "", "-", "now()", null]],
["column", "finance.actor_identities.id", [1, "uuid", true, "", "", "-", "gen_random_uuid()", null]],
["column", "finance.actor_identities.identity_hmac", [4, "bytea", true, "", "", "-", null, null]],
["column", "finance.actor_identities.reviewed_by", [7, "uuid", true, "", "", "-", null, null]],
["column", "finance.actor_identities.user_id", [3, "uuid", true, "", "", "-", null, null]],
["column", "finance.actor_identities.verified_at", [6, "timestamp with time zone", true, "", "", "-", null, null]],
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
["column", "finance.audit_logs.correlation_id", [6, "uuid", true, "", "", "-", null, "{finance_runtime=ar/finance_owner}"]],
["column", "finance.audit_logs.created_at", [8, "timestamp with time zone", true, "", "", "-", "now()", null]],
["column", "finance.audit_logs.entity_id", [5, "uuid", true, "", "", "-", null, "{finance_runtime=a/finance_owner}"]],
["column", "finance.audit_logs.id", [1, "uuid", true, "", "", "-", "gen_random_uuid()", null]],
["column", "finance.audit_logs.membership_id", [3, "uuid", true, "", "", "-", null, "{finance_runtime=ar/finance_owner}"]],
["column", "finance.audit_logs.occurred_at", [7, "timestamp with time zone", true, "", "", "-", "now()", null]],
["column", "finance.audit_logs.school_id", [2, "uuid", true, "", "", "-", null, "{finance_runtime=ar/finance_owner}"]],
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
["column", "finance.management_contacts.created_at", [2, "timestamp with time zone", true, "", "", "-", "now()", null]],
["column", "finance.management_contacts.id", [1, "uuid", true, "", "", "-", "gen_random_uuid()", null]],
["column", "finance.management_contacts.identity_hmac", [7, "bytea", true, "", "", "-", null, null]],
["column", "finance.management_contacts.kind", [5, "text", true, "", "", "\"default\"", null, null]],
["column", "finance.management_contacts.person_key", [4, "uuid", true, "", "", "-", null, null]],
["column", "finance.management_contacts.school_id", [3, "uuid", true, "", "", "-", null, null]],
["column", "finance.management_contacts.status", [8, "text", true, "", "", "\"default\"", null, null]],
["column", "finance.management_contacts.verified_at", [10, "timestamp with time zone", false, "", "", "-", null, null]],
["column", "finance.management_contacts.verified_by", [9, "uuid", false, "", "", "-", null, null]],
["column", "finance.management_contacts.version_no", [6, "integer", true, "", "", "-", null, null]],
["column", "finance.membership_events.after_digest", [8, "bytea", true, "", "", "-", null, null]],
["column", "finance.membership_events.before_digest", [7, "bytea", false, "", "", "-", null, null]],
["column", "finance.membership_events.by_operator_id", [5, "uuid", true, "", "", "-", null, null]],
["column", "finance.membership_events.change_code", [6, "text", true, "", "", "\"default\"", null, null]],
["column", "finance.membership_events.created_at", [2, "timestamp with time zone", true, "", "", "-", "now()", null]],
["column", "finance.membership_events.id", [1, "uuid", true, "", "", "-", "gen_random_uuid()", null]],
["column", "finance.membership_events.membership_id", [4, "uuid", true, "", "", "-", null, null]],
["column", "finance.membership_events.school_id", [3, "uuid", true, "", "", "-", null, null]],
["column", "finance.membership_permissions.created_at", [2, "timestamp with time zone", true, "", "", "-", "statement_timestamp()", null]],
["column", "finance.membership_permissions.granted_by", [6, "uuid", true, "", "", "-", null, null]],
["column", "finance.membership_permissions.id", [1, "uuid", true, "", "", "-", "gen_random_uuid()", null]],
["column", "finance.membership_permissions.membership_id", [4, "uuid", true, "", "", "-", null, "{finance_runtime=r/finance_owner}"]],
["column", "finance.membership_permissions.permission", [5, "text", true, "", "", "\"default\"", null, "{finance_runtime=r/finance_owner}"]],
["column", "finance.membership_permissions.revoked_at", [7, "timestamp with time zone", false, "", "", "-", null, null]],
["column", "finance.membership_permissions.school_id", [3, "uuid", true, "", "", "-", null, "{finance_runtime=r/finance_owner}"]],
["column", "finance.platform_operators.capability", [4, "text", true, "", "", "\"default\"", null, null]],
["column", "finance.platform_operators.created_at", [2, "timestamp with time zone", true, "", "", "-", "now()", null]],
["column", "finance.platform_operators.id", [1, "uuid", true, "", "", "-", "gen_random_uuid()", null]],
["column", "finance.platform_operators.status", [5, "text", true, "", "", "\"default\"", null, null]],
["column", "finance.platform_operators.user_id", [3, "uuid", true, "", "", "-", null, null]],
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
["constraint", "finance.actor_identities.actor_identities_assurance_ck", ["c", true, false, false, "CHECK ((assurance ~ '^[A-Z][A-Z0-9_]{0,63}$'::text))"]],
["constraint", "finance.actor_identities.actor_identities_hmac_ck", ["c", true, false, false, "CHECK ((octet_length(identity_hmac) = 32))"]],
["constraint", "finance.actor_identities.actor_identities_pk", ["p", true, false, false, "PRIMARY KEY (id)"]],
["constraint", "finance.actor_identities.actor_identities_reviewer_fk", ["f", true, false, false, "FOREIGN KEY (reviewed_by) REFERENCES finance.platform_operators(id)"]],
["constraint", "finance.actor_identities.actor_identities_time_ck", ["c", true, false, false, "CHECK (isfinite(verified_at))"]],
["constraint", "finance.actor_identities.actor_identities_user_fk", ["f", true, false, false, "FOREIGN KEY (user_id) REFERENCES finance.app_users(id)"]],
["constraint", "finance.actor_identities.actor_identities_user_uk", ["u", true, false, false, "UNIQUE (user_id)"]],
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
["constraint", "finance.management_contacts.management_contacts_hmac_ck", ["c", true, false, false, "CHECK ((octet_length(identity_hmac) = 32))"]],
["constraint", "finance.management_contacts.management_contacts_kind_ck", ["c", true, false, false, "CHECK ((kind = ANY (ARRAY['CORRESPONDENT'::text, 'PRINCIPAL'::text])))"]],
["constraint", "finance.management_contacts.management_contacts_pk", ["p", true, false, false, "PRIMARY KEY (id)"]],
["constraint", "finance.management_contacts.management_contacts_proof_ck", ["c", true, false, false, "CHECK ((((status = 'PENDING'::text) AND (verified_by IS NULL) AND (verified_at IS NULL)) OR ((status <> 'PENDING'::text) AND (verified_by IS NOT NULL) AND (verified_at IS NOT NULL) AND isfinite(verified_at))))"]],
["constraint", "finance.management_contacts.management_contacts_school_fk", ["f", true, false, false, "FOREIGN KEY (school_id) REFERENCES finance.schools(id)"]],
["constraint", "finance.management_contacts.management_contacts_school_id_uk", ["u", true, false, false, "UNIQUE (school_id, id)"]],
["constraint", "finance.management_contacts.management_contacts_school_person_version_uk", ["u", true, false, false, "UNIQUE (school_id, person_key, version_no)"]],
["constraint", "finance.management_contacts.management_contacts_status_ck", ["c", true, false, false, "CHECK ((status = ANY (ARRAY['PENDING'::text, 'ACTIVE'::text, 'SUPERSEDED'::text, 'REVOKED'::text])))"]],
["constraint", "finance.management_contacts.management_contacts_verifier_fk", ["f", true, false, false, "FOREIGN KEY (verified_by) REFERENCES finance.platform_operators(id)"]],
["constraint", "finance.management_contacts.management_contacts_version_ck", ["c", true, false, false, "CHECK ((version_no > 0))"]],
["constraint", "finance.membership_events.membership_events_after_ck", ["c", true, false, false, "CHECK ((octet_length(after_digest) = 32))"]],
["constraint", "finance.membership_events.membership_events_before_ck", ["c", true, false, false, "CHECK ((octet_length(before_digest) = 32))"]],
["constraint", "finance.membership_events.membership_events_change_ck", ["c", true, false, false, "CHECK ((change_code = ANY (ARRAY['ASSIGNED'::text, 'DEACTIVATED'::text, 'REACTIVATED'::text, 'PERMISSION_GRANTED'::text, 'PERMISSION_REVOKED'::text])))"]],
["constraint", "finance.membership_events.membership_events_operator_fk", ["f", true, false, false, "FOREIGN KEY (by_operator_id) REFERENCES finance.platform_operators(id)"]],
["constraint", "finance.membership_events.membership_events_pk", ["p", true, false, false, "PRIMARY KEY (id)"]],
["constraint", "finance.membership_events.membership_events_school_fk", ["f", true, false, false, "FOREIGN KEY (school_id) REFERENCES finance.schools(id)"]],
["constraint", "finance.membership_events.membership_events_school_id_uk", ["u", true, false, false, "UNIQUE (school_id, id)"]],
["constraint", "finance.membership_events.membership_events_school_membership_fk", ["f", true, false, false, "FOREIGN KEY (school_id, membership_id) REFERENCES finance.school_memberships(school_id, id)"]],
["constraint", "finance.membership_permissions.membership_permissions_code_ck", ["c", true, false, false, "CHECK ((permission = ANY (ARRAY['ACADEMIC_CATALOG_READ'::text, 'SETTINGS_READ'::text, 'SETTINGS_UPDATE'::text])))"]],
["constraint", "finance.membership_permissions.membership_permissions_operator_fk", ["f", true, false, false, "FOREIGN KEY (granted_by) REFERENCES finance.platform_operators(id)"]],
["constraint", "finance.membership_permissions.membership_permissions_pk", ["p", true, false, false, "PRIMARY KEY (id)"]],
["constraint", "finance.membership_permissions.membership_permissions_school_fk", ["f", true, false, false, "FOREIGN KEY (school_id) REFERENCES finance.schools(id)"]],
["constraint", "finance.membership_permissions.membership_permissions_school_id_uk", ["u", true, false, false, "UNIQUE (school_id, id)"]],
["constraint", "finance.membership_permissions.membership_permissions_school_membership_fk", ["f", true, false, false, "FOREIGN KEY (school_id, membership_id) REFERENCES finance.school_memberships(school_id, id)"]],
["constraint", "finance.membership_permissions.membership_permissions_time_ck", ["c", true, false, false, "CHECK ((isfinite(created_at) AND ((revoked_at IS NULL) OR (isfinite(revoked_at) AND (revoked_at >= created_at)))))"]],
["constraint", "finance.platform_operators.platform_operators_capability_ck", ["c", true, false, false, "CHECK ((capability = ANY (ARRAY['ONBOARD'::text, 'VERIFY_CONTACT'::text])))"]],
["constraint", "finance.platform_operators.platform_operators_pk", ["p", true, false, false, "PRIMARY KEY (id)"]],
["constraint", "finance.platform_operators.platform_operators_status_ck", ["c", true, false, false, "CHECK ((status = ANY (ARRAY['ACTIVE'::text, 'REVOKED'::text])))"]],
["constraint", "finance.platform_operators.platform_operators_user_capability_uk", ["u", true, false, false, "UNIQUE (user_id, capability)"]],
["constraint", "finance.platform_operators.platform_operators_user_fk", ["f", true, false, false, "FOREIGN KEY (user_id) REFERENCES finance.app_users(id)"]],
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
["index", "finance.actor_identities_hmac_idx", [true, true, true, false, false, false, "CREATE INDEX actor_identities_hmac_idx ON finance.actor_identities USING btree (identity_hmac)"]],
["index", "finance.actor_identities_pk", [true, true, true, true, true, false, "CREATE UNIQUE INDEX actor_identities_pk ON finance.actor_identities USING btree (id)"]],
["index", "finance.actor_identities_reviewer_idx", [true, true, true, false, false, false, "CREATE INDEX actor_identities_reviewer_idx ON finance.actor_identities USING btree (reviewed_by)"]],
["index", "finance.actor_identities_user_uk", [true, true, true, true, false, false, "CREATE UNIQUE INDEX actor_identities_user_uk ON finance.actor_identities USING btree (user_id)"]],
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
["index", "finance.management_contacts_current_correspondent_uk", [true, true, true, true, false, false, "CREATE UNIQUE INDEX management_contacts_current_correspondent_uk ON finance.management_contacts USING btree (school_id, kind) WHERE ((kind = 'CORRESPONDENT'::text) AND (status = 'ACTIVE'::text))"]],
["index", "finance.management_contacts_current_person_uk", [true, true, true, true, false, false, "CREATE UNIQUE INDEX management_contacts_current_person_uk ON finance.management_contacts USING btree (school_id, person_key) WHERE (status = 'ACTIVE'::text)"]],
["index", "finance.management_contacts_pk", [true, true, true, true, true, false, "CREATE UNIQUE INDEX management_contacts_pk ON finance.management_contacts USING btree (id)"]],
["index", "finance.management_contacts_school_id_uk", [true, true, true, true, false, false, "CREATE UNIQUE INDEX management_contacts_school_id_uk ON finance.management_contacts USING btree (school_id, id)"]],
["index", "finance.management_contacts_school_person_version_uk", [true, true, true, true, false, false, "CREATE UNIQUE INDEX management_contacts_school_person_version_uk ON finance.management_contacts USING btree (school_id, person_key, version_no)"]],
["index", "finance.management_contacts_verifier_idx", [true, true, true, false, false, false, "CREATE INDEX management_contacts_verifier_idx ON finance.management_contacts USING btree (verified_by)"]],
["index", "finance.membership_events_operator_idx", [true, true, true, false, false, false, "CREATE INDEX membership_events_operator_idx ON finance.membership_events USING btree (by_operator_id)"]],
["index", "finance.membership_events_pk", [true, true, true, true, true, false, "CREATE UNIQUE INDEX membership_events_pk ON finance.membership_events USING btree (id)"]],
["index", "finance.membership_events_school_id_uk", [true, true, true, true, false, false, "CREATE UNIQUE INDEX membership_events_school_id_uk ON finance.membership_events USING btree (school_id, id)"]],
["index", "finance.membership_events_school_membership_idx", [true, true, true, false, false, false, "CREATE INDEX membership_events_school_membership_idx ON finance.membership_events USING btree (school_id, membership_id, created_at)"]],
["index", "finance.membership_permissions_history_idx", [true, true, true, false, false, false, "CREATE INDEX membership_permissions_history_idx ON finance.membership_permissions USING btree (school_id, membership_id, created_at, id)"]],
["index", "finance.membership_permissions_live_uk", [true, true, true, true, false, false, "CREATE UNIQUE INDEX membership_permissions_live_uk ON finance.membership_permissions USING btree (school_id, membership_id, permission) WHERE (revoked_at IS NULL)"]],
["index", "finance.membership_permissions_operator_idx", [true, true, true, false, false, false, "CREATE INDEX membership_permissions_operator_idx ON finance.membership_permissions USING btree (granted_by)"]],
["index", "finance.membership_permissions_pk", [true, true, true, true, true, false, "CREATE UNIQUE INDEX membership_permissions_pk ON finance.membership_permissions USING btree (id)"]],
["index", "finance.membership_permissions_school_id_uk", [true, true, true, true, false, false, "CREATE UNIQUE INDEX membership_permissions_school_id_uk ON finance.membership_permissions USING btree (school_id, id)"]],
["index", "finance.memberships_user_idx", [true, true, true, false, false, false, "CREATE INDEX memberships_user_idx ON finance.school_memberships USING btree (user_id)"]],
["index", "finance.platform_operators_pk", [true, true, true, true, true, false, "CREATE UNIQUE INDEX platform_operators_pk ON finance.platform_operators USING btree (id)"]],
["index", "finance.platform_operators_user_capability_uk", [true, true, true, true, false, false, "CREATE UNIQUE INDEX platform_operators_user_capability_uk ON finance.platform_operators USING btree (user_id, capability)"]],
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
["policy", "finance.academic_years.active_accountant", ["*", false, "{finance_runtime}", "(school_id IN ( SELECT m.school_id\n   FROM finance.school_memberships m\n  WHERE (m.role = 'ACCOUNTANT'::text)))", null]],
["policy", "finance.academic_years.current_school", ["*", true, "{finance_runtime}", "(school_id = (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid)", "(school_id = (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid)"]],
["policy", "finance.actor_identities.actor_identities_deny_runtime", ["*", false, "{finance_runtime}", "false", "false"]],
["policy", "finance.app_users.verified_subject", ["r", true, "{finance_runtime}", "((auth_subject = (NULLIF(current_setting('app.subject'::text, true), ''::text))::uuid) AND (status = 'ACTIVE'::text))", null]],
["policy", "finance.audit_logs.active_accountant", ["*", false, "{finance_runtime}", "((school_id, membership_id) IN ( SELECT m.school_id,\n    m.id\n   FROM finance.school_memberships m\n  WHERE (m.role = 'ACCOUNTANT'::text)))", null]],
["policy", "finance.audit_logs.current_school", ["*", true, "{finance_runtime}", "(school_id = (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid)", "(school_id = (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid)"]],
["policy", "finance.classes.active_accountant", ["*", false, "{finance_runtime}", "(school_id IN ( SELECT m.school_id\n   FROM finance.school_memberships m\n  WHERE (m.role = 'ACCOUNTANT'::text)))", null]],
["policy", "finance.classes.current_school", ["*", true, "{finance_runtime}", "(school_id = (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid)", "(school_id = (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid)"]],
["policy", "finance.financial_years.active_accountant", ["*", false, "{finance_runtime}", "(school_id IN ( SELECT m.school_id\n   FROM finance.school_memberships m\n  WHERE (m.role = 'ACCOUNTANT'::text)))", null]],
["policy", "finance.financial_years.current_school", ["*", true, "{finance_runtime}", "(school_id = (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid)", "(school_id = (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid)"]],
["policy", "finance.management_contacts.management_contacts_deny_runtime", ["*", false, "{finance_runtime}", "false", "false"]],
["policy", "finance.membership_events.membership_events_deny_runtime", ["*", false, "{finance_runtime}", "false", "false"]],
["policy", "finance.membership_permissions.current_membership_permission", ["r", true, "{finance_runtime}", "((revoked_at IS NULL) AND (school_id = (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid) AND (EXISTS ( SELECT\n   FROM ((finance.school_memberships m\n     JOIN finance.app_users u ON ((u.id = m.user_id)))\n     JOIN finance.schools s ON ((s.id = m.school_id)))\n  WHERE ((m.school_id = membership_permissions.school_id) AND (m.id = membership_permissions.membership_id) AND (m.status = 'ACTIVE'::text) AND (m.role = 'ACCOUNTANT'::text) AND (u.status = 'ACTIVE'::text) AND (s.status = 'ACTIVE'::text) AND (u.auth_subject = (NULLIF(current_setting('app.subject'::text, true), ''::text))::uuid) AND (s.id = (NULLIF(current_setting('app.request_school'::text, true), ''::text))::uuid)))))", null]],
["policy", "finance.platform_operators.platform_operators_deny_runtime", ["*", false, "{finance_runtime}", "false", "false"]],
["policy", "finance.school_memberships.candidate_membership", ["r", true, "{finance_runtime}", "((status = 'ACTIVE'::text) AND (school_id IN ( SELECT schools.id\n   FROM finance.schools)) AND (user_id IN ( SELECT app_users.id\n   FROM finance.app_users)))", null]],
["policy", "finance.school_settings.active_accountant", ["*", false, "{finance_runtime}", "(school_id IN ( SELECT m.school_id\n   FROM finance.school_memberships m\n  WHERE (m.role = 'ACCOUNTANT'::text)))", null]],
["policy", "finance.school_settings.current_school", ["*", true, "{finance_runtime}", "(school_id = (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid)", "(school_id = (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid)"]],
["policy", "finance.schools.selected_school", ["r", true, "{finance_runtime}", "((id = (NULLIF(current_setting('app.request_school'::text, true), ''::text))::uuid) AND (status = 'ACTIVE'::text))", null]],
["policy", "finance.sections.active_accountant", ["*", false, "{finance_runtime}", "(school_id IN ( SELECT m.school_id\n   FROM finance.school_memberships m\n  WHERE (m.role = 'ACCOUNTANT'::text)))", null]],
["policy", "finance.sections.current_school", ["*", true, "{finance_runtime}", "(school_id = (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid)", "(school_id = (NULLIF(current_setting('app.school_id'::text, true), ''::text))::uuid)"]],
["relation", "finance.academic_years", ["r", "finance_owner", "p", true, true, false, null, "{finance_owner=arwdDxtm/finance_owner,finance_runtime=r/finance_owner}"]],
["relation", "finance.academic_years_pkey", ["i", "finance_owner", "p", false, false, false, null, null]],
["relation", "finance.academic_years_school_id_daterange_excl", ["i", "finance_owner", "p", false, false, false, null, null]],
["relation", "finance.academic_years_school_id_id_key", ["i", "finance_owner", "p", false, false, false, null, null]],
["relation", "finance.academic_years_school_id_name_key", ["i", "finance_owner", "p", false, false, false, null, null]],
["relation", "finance.actor_identities", ["r", "finance_owner", "p", true, true, false, null, null]],
["relation", "finance.actor_identities_hmac_idx", ["i", "finance_owner", "p", false, false, false, null, null]],
["relation", "finance.actor_identities_pk", ["i", "finance_owner", "p", false, false, false, null, null]],
["relation", "finance.actor_identities_reviewer_idx", ["i", "finance_owner", "p", false, false, false, null, null]],
["relation", "finance.actor_identities_user_uk", ["i", "finance_owner", "p", false, false, false, null, null]],
["relation", "finance.app_users", ["r", "finance_owner", "p", true, true, false, null, null]],
["relation", "finance.app_users_auth_subject_key", ["i", "finance_owner", "p", false, false, false, null, null]],
["relation", "finance.app_users_pkey", ["i", "finance_owner", "p", false, false, false, null, null]],
["relation", "finance.applied_migrations", ["v", "finance_owner", "p", false, false, false, null, "{finance_owner=arwdDxtm/finance_owner,finance_runtime=r/finance_owner}"]],
["relation", "finance.audit_logs", ["r", "finance_owner", "p", true, true, false, null, null]],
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
["relation", "finance.management_contacts", ["r", "finance_owner", "p", true, true, false, null, null]],
["relation", "finance.management_contacts_current_correspondent_uk", ["i", "finance_owner", "p", false, false, false, null, null]],
["relation", "finance.management_contacts_current_person_uk", ["i", "finance_owner", "p", false, false, false, null, null]],
["relation", "finance.management_contacts_pk", ["i", "finance_owner", "p", false, false, false, null, null]],
["relation", "finance.management_contacts_school_id_uk", ["i", "finance_owner", "p", false, false, false, null, null]],
["relation", "finance.management_contacts_school_person_version_uk", ["i", "finance_owner", "p", false, false, false, null, null]],
["relation", "finance.management_contacts_verifier_idx", ["i", "finance_owner", "p", false, false, false, null, null]],
["relation", "finance.membership_events", ["r", "finance_owner", "p", true, true, false, null, null]],
["relation", "finance.membership_events_operator_idx", ["i", "finance_owner", "p", false, false, false, null, null]],
["relation", "finance.membership_events_pk", ["i", "finance_owner", "p", false, false, false, null, null]],
["relation", "finance.membership_events_school_id_uk", ["i", "finance_owner", "p", false, false, false, null, null]],
["relation", "finance.membership_events_school_membership_idx", ["i", "finance_owner", "p", false, false, false, null, null]],
["relation", "finance.membership_permissions", ["r", "finance_owner", "p", true, true, false, null, null]],
["relation", "finance.membership_permissions_history_idx", ["i", "finance_owner", "p", false, false, false, null, null]],
["relation", "finance.membership_permissions_live_uk", ["i", "finance_owner", "p", false, false, false, null, null]],
["relation", "finance.membership_permissions_operator_idx", ["i", "finance_owner", "p", false, false, false, null, null]],
["relation", "finance.membership_permissions_pk", ["i", "finance_owner", "p", false, false, false, null, null]],
["relation", "finance.membership_permissions_school_id_uk", ["i", "finance_owner", "p", false, false, false, null, null]],
["relation", "finance.memberships_user_idx", ["i", "finance_owner", "p", false, false, false, null, null]],
["relation", "finance.platform_operators", ["r", "finance_owner", "p", true, true, false, null, null]],
["relation", "finance.platform_operators_pk", ["i", "finance_owner", "p", false, false, false, null, null]],
["relation", "finance.platform_operators_user_capability_uk", ["i", "finance_owner", "p", false, false, false, null, null]],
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
["routine", "finance.guard_identity_history", ["finance_owner", "f", false, ["search_path=pg_catalog"], "{finance_owner=X/finance_owner}", "\nBEGIN\n    IF TG_OP='DELETE' THEN\n        RAISE EXCEPTION 'Historical identity cannot be removed' USING ERRCODE='23514';\n    END IF;\n    IF TG_TABLE_NAME='management_contacts' THEN\n        IF TG_OP='INSERT' THEN\n            IF NEW.status<>'PENDING' OR (NEW.version_no>1 AND NOT EXISTS (\n                SELECT FROM finance.management_contacts c\n                WHERE c.school_id=NEW.school_id AND c.person_key=NEW.person_key\n                  AND c.version_no=NEW.version_no-1 AND c.identity_hmac=NEW.identity_hmac\n                  AND c.kind=NEW.kind)) THEN\n                RAISE EXCEPTION 'Invalid contact lineage' USING ERRCODE='23514';\n            END IF;\n            RETURN NEW;\n        END IF;\n        IF OLD.status='PENDING' AND NEW.status='ACTIVE'\n            AND (to_jsonb(NEW)-ARRAY['status','verified_by','verified_at']) =\n                (to_jsonb(OLD)-ARRAY['status','verified_by','verified_at'])\n            AND NEW.verified_at <= statement_timestamp() AND EXISTS (\n                SELECT FROM finance.platform_operators o JOIN finance.app_users u ON u.id=o.user_id\n                WHERE o.id=NEW.verified_by AND o.capability='VERIFY_CONTACT'\n                  AND o.status='ACTIVE' AND u.status='ACTIVE' FOR SHARE OF o,u) THEN\n            RETURN NEW;\n        END IF;\n        IF OLD.status='ACTIVE' AND NEW.status IN ('SUPERSEDED','REVOKED')\n            AND to_jsonb(NEW)-'status'=to_jsonb(OLD)-'status' THEN\n            RETURN NEW;\n        END IF;\n    ELSIF TG_TABLE_NAME='actor_identities' AND TG_OP='INSERT' THEN\n        IF NEW.verified_at <= statement_timestamp() AND EXISTS (\n            SELECT FROM finance.platform_operators o JOIN finance.app_users u ON u.id=o.user_id\n            WHERE o.id=NEW.reviewed_by AND o.user_id<>NEW.user_id AND o.capability='ONBOARD'\n              AND o.status='ACTIVE' AND u.status='ACTIVE' FOR SHARE OF o,u) THEN\n            RETURN NEW;\n        END IF;\n    ELSIF TG_TABLE_NAME='membership_events' AND TG_OP='INSERT' THEN\n        IF EXISTS (SELECT FROM finance.platform_operators o JOIN finance.app_users u ON u.id=o.user_id\n            WHERE o.id=NEW.by_operator_id AND o.capability='ONBOARD'\n              AND o.status='ACTIVE' AND u.status='ACTIVE' FOR SHARE OF o,u) THEN\n            RETURN NEW;\n        END IF;\n    ELSIF TG_TABLE_NAME IN ('app_users','school_memberships','platform_operators') THEN\n        IF to_jsonb(NEW)-'status'=to_jsonb(OLD)-'status'\n           AND (TG_TABLE_NAME<>'platform_operators' OR (OLD.status='ACTIVE' AND NEW.status='REVOKED')) THEN\n            RETURN NEW;\n        END IF;\n    END IF;\n    RAISE EXCEPTION 'Invalid identity change' USING ERRCODE='23514';\nEND\n", "{}", "CREATE OR REPLACE FUNCTION finance.guard_identity_history()\n RETURNS trigger\n LANGUAGE plpgsql\n SET search_path TO 'pg_catalog'\nAS $function$\nBEGIN\n    IF TG_OP='DELETE' THEN\n        RAISE EXCEPTION 'Historical identity cannot be removed' USING ERRCODE='23514';\n    END IF;\n    IF TG_TABLE_NAME='management_contacts' THEN\n        IF TG_OP='INSERT' THEN\n            IF NEW.status<>'PENDING' OR (NEW.version_no>1 AND NOT EXISTS (\n                SELECT FROM finance.management_contacts c\n                WHERE c.school_id=NEW.school_id AND c.person_key=NEW.person_key\n                  AND c.version_no=NEW.version_no-1 AND c.identity_hmac=NEW.identity_hmac\n                  AND c.kind=NEW.kind)) THEN\n                RAISE EXCEPTION 'Invalid contact lineage' USING ERRCODE='23514';\n            END IF;\n            RETURN NEW;\n        END IF;\n        IF OLD.status='PENDING' AND NEW.status='ACTIVE'\n            AND (to_jsonb(NEW)-ARRAY['status','verified_by','verified_at']) =\n                (to_jsonb(OLD)-ARRAY['status','verified_by','verified_at'])\n            AND NEW.verified_at <= statement_timestamp() AND EXISTS (\n                SELECT FROM finance.platform_operators o JOIN finance.app_users u ON u.id=o.user_id\n                WHERE o.id=NEW.verified_by AND o.capability='VERIFY_CONTACT'\n                  AND o.status='ACTIVE' AND u.status='ACTIVE' FOR SHARE OF o,u) THEN\n            RETURN NEW;\n        END IF;\n        IF OLD.status='ACTIVE' AND NEW.status IN ('SUPERSEDED','REVOKED')\n            AND to_jsonb(NEW)-'status'=to_jsonb(OLD)-'status' THEN\n            RETURN NEW;\n        END IF;\n    ELSIF TG_TABLE_NAME='actor_identities' AND TG_OP='INSERT' THEN\n        IF NEW.verified_at <= statement_timestamp() AND EXISTS (\n            SELECT FROM finance.platform_operators o JOIN finance.app_users u ON u.id=o.user_id\n            WHERE o.id=NEW.reviewed_by AND o.user_id<>NEW.user_id AND o.capability='ONBOARD'\n              AND o.status='ACTIVE' AND u.status='ACTIVE' FOR SHARE OF o,u) THEN\n            RETURN NEW;\n        END IF;\n    ELSIF TG_TABLE_NAME='membership_events' AND TG_OP='INSERT' THEN\n        IF EXISTS (SELECT FROM finance.platform_operators o JOIN finance.app_users u ON u.id=o.user_id\n            WHERE o.id=NEW.by_operator_id AND o.capability='ONBOARD'\n              AND o.status='ACTIVE' AND u.status='ACTIVE' FOR SHARE OF o,u) THEN\n            RETURN NEW;\n        END IF;\n    ELSIF TG_TABLE_NAME IN ('app_users','school_memberships','platform_operators') THEN\n        IF to_jsonb(NEW)-'status'=to_jsonb(OLD)-'status'\n           AND (TG_TABLE_NAME<>'platform_operators' OR (OLD.status='ACTIVE' AND NEW.status='REVOKED')) THEN\n            RETURN NEW;\n        END IF;\n    END IF;\n    RAISE EXCEPTION 'Invalid identity change' USING ERRCODE='23514';\nEND\n$function$\n"]],
["routine", "finance.guard_permission_change", ["finance_owner", "f", false, ["search_path=pg_catalog"], "{finance_owner=X/finance_owner}", "\nDECLARE\n    actor uuid := nullif(current_setting('app.operator_id',true),'')::uuid;\n    scope uuid := nullif(current_setting('app.school_id',true),'')::uuid;\n    recipient uuid;\nBEGIN\n    IF TG_OP='DELETE' THEN\n        RAISE EXCEPTION 'Permission history is immutable' USING ERRCODE='23514';\n    END IF;\n    IF NEW.school_id IS DISTINCT FROM scope OR actor IS NULL THEN\n        RAISE EXCEPTION 'Scoped operator required' USING ERRCODE='42501';\n    END IF;\n    IF TG_OP='INSERT' THEN\n        IF NEW.granted_by IS DISTINCT FROM actor OR NEW.revoked_at IS NOT NULL THEN\n            RAISE EXCEPTION 'Invalid grant' USING ERRCODE='23514';\n        END IF;\n        NEW.created_at := statement_timestamp();\n    ELSE\n        IF OLD.revoked_at IS NOT NULL OR NEW.revoked_at IS NULL\n           OR to_jsonb(NEW)-'revoked_at' IS DISTINCT FROM to_jsonb(OLD)-'revoked_at' THEN\n            RAISE EXCEPTION 'Only first revocation is allowed' USING ERRCODE='23514';\n        END IF;\n        NEW.revoked_at := statement_timestamp();\n    END IF;\n\n    SELECT m.user_id INTO recipient FROM finance.school_memberships m\n        JOIN finance.app_users u ON u.id=m.user_id JOIN finance.schools s ON s.id=m.school_id\n        WHERE m.school_id=NEW.school_id AND m.id=NEW.membership_id AND m.role='ACCOUNTANT'\n          AND (TG_OP='UPDATE' OR (m.status='ACTIVE' AND u.status='ACTIVE' AND s.status='ACTIVE'))\n        FOR SHARE OF m,u,s;\n    IF recipient IS NULL OR NOT EXISTS (\n        SELECT FROM finance.platform_operators o\n        JOIN finance.app_users admin_user ON admin_user.id=o.user_id\n        JOIN finance.actor_identities issuer ON issuer.user_id=o.user_id\n        JOIN finance.actor_identities target ON target.user_id=recipient\n        WHERE o.id=actor AND o.capability='ONBOARD' AND o.status='ACTIVE'\n          AND admin_user.status='ACTIVE' AND o.user_id<>recipient\n          AND issuer.assurance='TRUSTED_REGISTRATION' AND target.assurance='TRUSTED_REGISTRATION'\n          AND issuer.identity_hmac<>target.identity_hmac\n        FOR SHARE OF o,admin_user,issuer,target) THEN\n        RAISE EXCEPTION 'Independent operator and membership required' USING ERRCODE='42501';\n    END IF;\n    RETURN NEW;\nEND\n", "{}", "CREATE OR REPLACE FUNCTION finance.guard_permission_change()\n RETURNS trigger\n LANGUAGE plpgsql\n SET search_path TO 'pg_catalog'\nAS $function$\nDECLARE\n    actor uuid := nullif(current_setting('app.operator_id',true),'')::uuid;\n    scope uuid := nullif(current_setting('app.school_id',true),'')::uuid;\n    recipient uuid;\nBEGIN\n    IF TG_OP='DELETE' THEN\n        RAISE EXCEPTION 'Permission history is immutable' USING ERRCODE='23514';\n    END IF;\n    IF NEW.school_id IS DISTINCT FROM scope OR actor IS NULL THEN\n        RAISE EXCEPTION 'Scoped operator required' USING ERRCODE='42501';\n    END IF;\n    IF TG_OP='INSERT' THEN\n        IF NEW.granted_by IS DISTINCT FROM actor OR NEW.revoked_at IS NOT NULL THEN\n            RAISE EXCEPTION 'Invalid grant' USING ERRCODE='23514';\n        END IF;\n        NEW.created_at := statement_timestamp();\n    ELSE\n        IF OLD.revoked_at IS NOT NULL OR NEW.revoked_at IS NULL\n           OR to_jsonb(NEW)-'revoked_at' IS DISTINCT FROM to_jsonb(OLD)-'revoked_at' THEN\n            RAISE EXCEPTION 'Only first revocation is allowed' USING ERRCODE='23514';\n        END IF;\n        NEW.revoked_at := statement_timestamp();\n    END IF;\n\n    SELECT m.user_id INTO recipient FROM finance.school_memberships m\n        JOIN finance.app_users u ON u.id=m.user_id JOIN finance.schools s ON s.id=m.school_id\n        WHERE m.school_id=NEW.school_id AND m.id=NEW.membership_id AND m.role='ACCOUNTANT'\n          AND (TG_OP='UPDATE' OR (m.status='ACTIVE' AND u.status='ACTIVE' AND s.status='ACTIVE'))\n        FOR SHARE OF m,u,s;\n    IF recipient IS NULL OR NOT EXISTS (\n        SELECT FROM finance.platform_operators o\n        JOIN finance.app_users admin_user ON admin_user.id=o.user_id\n        JOIN finance.actor_identities issuer ON issuer.user_id=o.user_id\n        JOIN finance.actor_identities target ON target.user_id=recipient\n        WHERE o.id=actor AND o.capability='ONBOARD' AND o.status='ACTIVE'\n          AND admin_user.status='ACTIVE' AND o.user_id<>recipient\n          AND issuer.assurance='TRUSTED_REGISTRATION' AND target.assurance='TRUSTED_REGISTRATION'\n          AND issuer.identity_hmac<>target.identity_hmac\n        FOR SHARE OF o,admin_user,issuer,target) THEN\n        RAISE EXCEPTION 'Independent operator and membership required' USING ERRCODE='42501';\n    END IF;\n    RETURN NEW;\nEND\n$function$\n"]],
["routine", "finance.guard_permission_reactivation", ["finance_owner", "f", false, ["search_path=pg_catalog"], "{finance_owner=X/finance_owner}", "\nBEGIN\n    IF EXISTS (\n        SELECT FROM finance.membership_permissions p JOIN finance.school_memberships m\n            ON (m.school_id,m.id)=(p.school_id,p.membership_id)\n        WHERE p.revoked_at IS NULL AND CASE TG_TABLE_NAME\n            WHEN 'school_memberships' THEN m.id=NEW.id\n            WHEN 'app_users' THEN m.user_id=NEW.id\n            WHEN 'schools' THEN m.school_id=NEW.id\n        END) THEN\n        RAISE EXCEPTION 'Revoke prior permissions before reactivation' USING ERRCODE='23514';\n    END IF;\n    RETURN NEW;\nEND\n", "{}", "CREATE OR REPLACE FUNCTION finance.guard_permission_reactivation()\n RETURNS trigger\n LANGUAGE plpgsql\n SET search_path TO 'pg_catalog'\nAS $function$\nBEGIN\n    IF EXISTS (\n        SELECT FROM finance.membership_permissions p JOIN finance.school_memberships m\n            ON (m.school_id,m.id)=(p.school_id,p.membership_id)\n        WHERE p.revoked_at IS NULL AND CASE TG_TABLE_NAME\n            WHEN 'school_memberships' THEN m.id=NEW.id\n            WHEN 'app_users' THEN m.user_id=NEW.id\n            WHEN 'schools' THEN m.school_id=NEW.id\n        END) THEN\n        RAISE EXCEPTION 'Revoke prior permissions before reactivation' USING ERRCODE='23514';\n    END IF;\n    RETURN NEW;\nEND\n$function$\n"]],
["routine", "finance.record_permission_event", ["finance_owner", "f", false, ["search_path=pg_catalog"], "{finance_owner=X/finance_owner}", "\nDECLARE\n    grant_state jsonb := jsonb_build_array(NEW.school_id,NEW.membership_id,NEW.id,NEW.permission,\n                                            NEW.granted_by,extract(epoch FROM NEW.created_at));\nBEGIN\n    INSERT INTO finance.membership_events\n        (school_id,membership_id,by_operator_id,change_code,before_digest,after_digest,created_at)\n    VALUES (NEW.school_id,NEW.membership_id,current_setting('app.operator_id')::uuid,\n            CASE WHEN TG_OP='INSERT' THEN 'PERMISSION_GRANTED' ELSE 'PERMISSION_REVOKED' END,\n            CASE WHEN TG_OP='UPDATE' THEN sha256(convert_to(grant_state::text,'UTF8')) END,\n            sha256(convert_to((CASE WHEN TG_OP='INSERT' THEN grant_state\n                ELSE grant_state || jsonb_build_array(extract(epoch FROM NEW.revoked_at)) END)::text,'UTF8')),\n            statement_timestamp());\n    RETURN NULL;\nEND\n", "{}", "CREATE OR REPLACE FUNCTION finance.record_permission_event()\n RETURNS trigger\n LANGUAGE plpgsql\n SET search_path TO 'pg_catalog'\nAS $function$\nDECLARE\n    grant_state jsonb := jsonb_build_array(NEW.school_id,NEW.membership_id,NEW.id,NEW.permission,\n                                            NEW.granted_by,extract(epoch FROM NEW.created_at));\nBEGIN\n    INSERT INTO finance.membership_events\n        (school_id,membership_id,by_operator_id,change_code,before_digest,after_digest,created_at)\n    VALUES (NEW.school_id,NEW.membership_id,current_setting('app.operator_id')::uuid,\n            CASE WHEN TG_OP='INSERT' THEN 'PERMISSION_GRANTED' ELSE 'PERMISSION_REVOKED' END,\n            CASE WHEN TG_OP='UPDATE' THEN sha256(convert_to(grant_state::text,'UTF8')) END,\n            sha256(convert_to((CASE WHEN TG_OP='INSERT' THEN grant_state\n                ELSE grant_state || jsonb_build_array(extract(epoch FROM NEW.revoked_at)) END)::text,'UTF8')),\n            statement_timestamp());\n    RETURN NULL;\nEND\n$function$\n"]],
["schema", "finance", ["finance_owner", "{finance_owner=UC/finance_owner,finance_runtime=U/finance_owner}"]],
["schema", "finance_history", ["finance_owner", "{finance_owner=UC/finance_owner}"]],
["trigger", "finance.actor_identities.actor_identities_history", ["O", "CREATE TRIGGER actor_identities_history BEFORE INSERT OR DELETE OR UPDATE ON finance.actor_identities FOR EACH ROW EXECUTE FUNCTION finance.guard_identity_history()"]],
["trigger", "finance.app_users.app_users_history", ["O", "CREATE TRIGGER app_users_history BEFORE DELETE OR UPDATE ON finance.app_users FOR EACH ROW EXECUTE FUNCTION finance.guard_identity_history()"]],
["trigger", "finance.app_users.app_users_reactivation", ["O", "CREATE TRIGGER app_users_reactivation BEFORE UPDATE OF status ON finance.app_users FOR EACH ROW WHEN (((old.status = 'INACTIVE'::text) AND (new.status = 'ACTIVE'::text))) EXECUTE FUNCTION finance.guard_permission_reactivation()"]],
["trigger", "finance.management_contacts.management_contacts_history", ["O", "CREATE TRIGGER management_contacts_history BEFORE INSERT OR DELETE OR UPDATE ON finance.management_contacts FOR EACH ROW EXECUTE FUNCTION finance.guard_identity_history()"]],
["trigger", "finance.membership_events.membership_events_history", ["O", "CREATE TRIGGER membership_events_history BEFORE INSERT OR DELETE OR UPDATE ON finance.membership_events FOR EACH ROW EXECUTE FUNCTION finance.guard_identity_history()"]],
["trigger", "finance.membership_permissions.membership_permissions_event", ["O", "CREATE TRIGGER membership_permissions_event AFTER INSERT OR UPDATE ON finance.membership_permissions FOR EACH ROW EXECUTE FUNCTION finance.record_permission_event()"]],
["trigger", "finance.membership_permissions.membership_permissions_guard", ["O", "CREATE TRIGGER membership_permissions_guard BEFORE INSERT OR DELETE OR UPDATE ON finance.membership_permissions FOR EACH ROW EXECUTE FUNCTION finance.guard_permission_change()"]],
["trigger", "finance.platform_operators.platform_operators_history", ["O", "CREATE TRIGGER platform_operators_history BEFORE DELETE OR UPDATE ON finance.platform_operators FOR EACH ROW EXECUTE FUNCTION finance.guard_identity_history()"]],
["trigger", "finance.school_memberships.school_memberships_history", ["O", "CREATE TRIGGER school_memberships_history BEFORE DELETE OR UPDATE ON finance.school_memberships FOR EACH ROW EXECUTE FUNCTION finance.guard_identity_history()"]],
["trigger", "finance.school_memberships.school_memberships_reactivation", ["O", "CREATE TRIGGER school_memberships_reactivation BEFORE UPDATE OF status ON finance.school_memberships FOR EACH ROW WHEN (((old.status = 'INACTIVE'::text) AND (new.status = 'ACTIVE'::text))) EXECUTE FUNCTION finance.guard_permission_reactivation()"]],
["trigger", "finance.schools.schools_reactivation", ["O", "CREATE TRIGGER schools_reactivation BEFORE UPDATE OF status ON finance.schools FOR EACH ROW WHEN (((old.status = 'INACTIVE'::text) AND (new.status = 'ACTIVE'::text))) EXECUTE FUNCTION finance.guard_permission_reactivation()"]],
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
   -- Exactly one edge in either direction for these three managed roles.
   AND (SELECT count(*)=1 AND bool_and(member='finance_migrator'::regrole AND roleid='finance_owner'::regrole
                                      AND set_option AND NOT inherit_option AND NOT admin_option)
        FROM pg_catalog.pg_auth_members
        WHERE member IN (current_user::regrole,'finance_owner'::regrole,'finance_migrator'::regrole)
           OR roleid IN (current_user::regrole,'finance_owner'::regrole,'finance_migrator'::regrole))
   -- No ambient authority on the checking connection or in applicable login defaults.
   AND nullif(current_setting('app.subject',true),'') IS NULL
   AND nullif(current_setting('app.request_school',true),'') IS NULL
   AND nullif(current_setting('app.school_id',true),'') IS NULL
   AND nullif(current_setting('app.operator_id',true),'') IS NULL
   AND NOT EXISTS (SELECT FROM pg_catalog.pg_db_role_setting s, unnest(s.setconfig) AS setting
                   WHERE s.setdatabase IN (0,(SELECT oid FROM pg_database WHERE datname=current_database()))
                     AND s.setrole IN (0,current_user::regrole,'finance_owner'::regrole,'finance_migrator'::regrole)
                     AND split_part(setting,'=',1) IN ('app.subject','app.request_school','app.school_id','app.operator_id'))
   AND EXISTS (SELECT FROM pg_roles WHERE rolname=current_user AND rolcanlogin AND NOT
       (rolsuper OR rolbypassrls OR rolcreatedb OR rolcreaterole OR rolreplication OR rolinherit))
   AND NOT EXISTS (SELECT FROM pg_roles WHERE rolname IN ('finance_runtime','finance_owner','finance_migrator')
                   AND has_database_privilege(oid,current_database(),'CREATE,TEMPORARY'))
   AND NOT EXISTS (SELECT FROM pg_namespace
                   WHERE has_schema_privilege('finance_migrator',oid,'CREATE')
                      OR (nspname NOT IN ('finance','finance_history') AND has_schema_privilege('finance_owner',oid,'CREATE')))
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
