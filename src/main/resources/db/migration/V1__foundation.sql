SET LOCAL search_path TO finance, pg_catalog, public;
REVOKE ALL ON SCHEMA finance FROM PUBLIC;
DO $$
DECLARE api_role text;
BEGIN
    FOREACH api_role IN ARRAY ARRAY['anon','authenticated'] LOOP
        IF EXISTS (SELECT FROM pg_roles WHERE rolname = api_role) THEN
            EXECUTE format('REVOKE ALL ON SCHEMA finance FROM %I', api_role);
        END IF;
    END LOOP;
END $$;
GRANT USAGE ON SCHEMA finance TO finance_runtime;

CREATE TABLE finance.schools (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    code varchar(40) NOT NULL UNIQUE,
    name varchar(160) NOT NULL,
    timezone text NOT NULL DEFAULT 'Asia/Kolkata',
    status text NOT NULL CHECK (status IN ('ACTIVE','INACTIVE')),
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE finance.app_users (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    auth_subject uuid NOT NULL UNIQUE,
    status text NOT NULL CHECK (status IN ('ACTIVE','INACTIVE')),
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE finance.school_memberships (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    school_id uuid NOT NULL REFERENCES finance.schools,
    user_id uuid NOT NULL REFERENCES finance.app_users,
    role text NOT NULL CHECK (role = 'ACCOUNTANT'),
    status text NOT NULL CHECK (status IN ('ACTIVE','INACTIVE')),
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (school_id,id), UNIQUE (school_id,user_id)
);
CREATE INDEX memberships_user_idx ON finance.school_memberships(user_id);
CREATE TABLE finance.school_settings (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    school_id uuid NOT NULL UNIQUE REFERENCES finance.schools,
    display_name varchar(120) NOT NULL CHECK (btrim(display_name) <> ''),
    currency varchar(3) NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
    timezone varchar(64) NOT NULL DEFAULT 'Asia/Kolkata' CHECK (timezone = 'Asia/Kolkata'),
    version bigint NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (school_id,id)
);
CREATE TABLE finance.academic_years (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    school_id uuid NOT NULL REFERENCES finance.schools,
    name varchar(80) NOT NULL,
    starts_on date NOT NULL,
    ends_on date NOT NULL CHECK (ends_on >= starts_on),
    status text NOT NULL CHECK (status IN ('ACTIVE','CLOSED','PLANNED')),
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (school_id,id), UNIQUE (school_id,name),
    EXCLUDE USING gist (school_id WITH =, daterange(starts_on,ends_on,'[]') WITH &&)
);
CREATE TABLE finance.financial_years (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    school_id uuid NOT NULL REFERENCES finance.schools,
    label varchar(80) NOT NULL,
    starts_on date NOT NULL,
    ends_on date NOT NULL CHECK (ends_on >= starts_on),
    status text NOT NULL CHECK (status IN ('ACTIVE','CLOSED','PLANNED')),
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (school_id,id), UNIQUE (school_id,label),
    EXCLUDE USING gist (school_id WITH =, daterange(starts_on,ends_on,'[]') WITH &&)
);
CREATE TABLE finance.classes (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    school_id uuid NOT NULL REFERENCES finance.schools,
    name varchar(80) NOT NULL,
    display_order integer NOT NULL DEFAULT 0,
    active boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (school_id,id), UNIQUE (school_id,name)
);
CREATE TABLE finance.sections (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    school_id uuid NOT NULL REFERENCES finance.schools,
    class_id uuid NOT NULL,
    name varchar(80) NOT NULL,
    active boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (school_id,id), UNIQUE (school_id,class_id,name),
    FOREIGN KEY (school_id,class_id) REFERENCES finance.classes(school_id,id)
);
CREATE TABLE finance.audit_logs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    school_id uuid NOT NULL REFERENCES finance.schools,
    membership_id uuid NOT NULL,
    action varchar(80) NOT NULL,
    entity_id uuid NOT NULL,
    correlation_id uuid NOT NULL,
    occurred_at timestamptz NOT NULL DEFAULT now(),
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (school_id,id),
    FOREIGN KEY (school_id,membership_id) REFERENCES finance.school_memberships(school_id,id)
);
CREATE INDEX audit_membership_idx ON finance.audit_logs(school_id,membership_id);
CREATE INDEX audit_time_idx ON finance.audit_logs(school_id,occurred_at,id);

-- Selection keys expose only the candidate identity and school during authorization.
ALTER TABLE finance.schools ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance.schools FORCE ROW LEVEL SECURITY;
CREATE POLICY selected_school ON finance.schools FOR SELECT TO finance_runtime
    USING (id = nullif(current_setting('app.request_school',true),'')::uuid AND status = 'ACTIVE');
ALTER TABLE finance.app_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance.app_users FORCE ROW LEVEL SECURITY;
CREATE POLICY verified_subject ON finance.app_users FOR SELECT TO finance_runtime
    USING (auth_subject = nullif(current_setting('app.subject',true),'')::uuid AND status = 'ACTIVE');
ALTER TABLE finance.school_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance.school_memberships FORCE ROW LEVEL SECURITY;
CREATE POLICY candidate_membership ON finance.school_memberships FOR SELECT TO finance_runtime
    USING (status = 'ACTIVE' AND school_id IN (SELECT id FROM finance.schools)
        AND user_id IN (SELECT id FROM finance.app_users));
GRANT SELECT (id,status) ON finance.schools TO finance_runtime;
GRANT SELECT (id,auth_subject,status) ON finance.app_users TO finance_runtime;
GRANT SELECT (id,school_id,user_id,role,status) ON finance.school_memberships TO finance_runtime;

DO $$
DECLARE tbl text;
BEGIN
    FOREACH tbl IN ARRAY ARRAY['school_settings','academic_years','financial_years','classes','sections','audit_logs'] LOOP
        EXECUTE format('ALTER TABLE finance.%I ENABLE ROW LEVEL SECURITY',tbl);
        EXECUTE format('ALTER TABLE finance.%I FORCE ROW LEVEL SECURITY',tbl);
        EXECUTE format('CREATE POLICY current_school ON finance.%I TO finance_runtime
            USING (school_id = nullif(current_setting(''app.school_id'',true),'''')::uuid)
            WITH CHECK (school_id = nullif(current_setting(''app.school_id'',true),'''')::uuid)',tbl);
    END LOOP;
END $$;
GRANT SELECT ON finance.school_settings, finance.academic_years, finance.classes, finance.sections, finance.audit_logs TO finance_runtime;
GRANT UPDATE (display_name, version, updated_at) ON finance.school_settings TO finance_runtime;
GRANT INSERT (school_id,membership_id,action,entity_id,correlation_id) ON finance.audit_logs TO finance_runtime;
