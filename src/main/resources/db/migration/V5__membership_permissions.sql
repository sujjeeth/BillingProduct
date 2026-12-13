-- The assignment is the existing ACCOUNTANT membership. No grants are inferred on upgrade.
SET LOCAL search_path TO pg_catalog;
SET LOCAL lock_timeout TO '10s';

CREATE TABLE finance.membership_permissions (
    id uuid CONSTRAINT membership_permissions_pk PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
    school_id uuid NOT NULL CONSTRAINT membership_permissions_school_fk REFERENCES finance.schools(id),
    membership_id uuid NOT NULL,
    permission text NOT NULL,
    granted_by uuid NOT NULL CONSTRAINT membership_permissions_operator_fk REFERENCES finance.platform_operators(id),
    revoked_at timestamptz,
    CONSTRAINT membership_permissions_school_id_uk UNIQUE (school_id,id),
    CONSTRAINT membership_permissions_school_membership_fk FOREIGN KEY (school_id,membership_id)
        REFERENCES finance.school_memberships(school_id,id),
    CONSTRAINT membership_permissions_code_ck CHECK (
        permission IN ('ACADEMIC_CATALOG_READ','SETTINGS_READ','SETTINGS_UPDATE')),
    CONSTRAINT membership_permissions_time_ck CHECK (
        isfinite(created_at) AND (revoked_at IS NULL OR (isfinite(revoked_at) AND revoked_at>=created_at)))
);
CREATE UNIQUE INDEX membership_permissions_live_uk
    ON finance.membership_permissions(school_id,membership_id,permission) WHERE revoked_at IS NULL;
CREATE INDEX membership_permissions_history_idx
    ON finance.membership_permissions(school_id,membership_id,created_at,id);
CREATE INDEX membership_permissions_operator_idx ON finance.membership_permissions(granted_by);

ALTER TABLE finance.membership_events DROP CONSTRAINT membership_events_change_ck;
ALTER TABLE finance.membership_events ADD CONSTRAINT membership_events_change_ck CHECK (
    change_code IN ('ASSIGNED','DEACTIVATED','REACTIVATED','PERMISSION_GRANTED','PERMISSION_REVOKED'));

REVOKE ALL ON finance.membership_permissions FROM PUBLIC, finance_runtime;
ALTER TABLE finance.membership_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance.membership_permissions FORCE ROW LEVEL SECURITY;
CREATE POLICY current_membership_permission ON finance.membership_permissions FOR SELECT TO finance_runtime
USING (revoked_at IS NULL
    AND school_id=nullif(current_setting('app.school_id',true),'')::uuid
    AND EXISTS (
        SELECT FROM finance.school_memberships m
        JOIN finance.app_users u ON u.id=m.user_id
        JOIN finance.schools s ON s.id=m.school_id
        WHERE m.school_id=membership_permissions.school_id AND m.id=membership_permissions.membership_id
          AND m.status='ACTIVE' AND m.role='ACCOUNTANT' AND u.status='ACTIVE' AND s.status='ACTIVE'
          AND u.auth_subject=nullif(current_setting('app.subject',true),'')::uuid
          AND s.id=nullif(current_setting('app.request_school',true),'')::uuid
    ));
GRANT SELECT (school_id,membership_id,permission) ON finance.membership_permissions TO finance_runtime;

-- The future restricted provisioning command must supply these transaction-local values from
-- authenticated authority. They never confer write privileges. No operator login is added here.
CREATE FUNCTION finance.guard_permission_change() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog AS $guard$
DECLARE
    actor uuid := nullif(current_setting('app.operator_id',true),'')::uuid;
    scope uuid := nullif(current_setting('app.school_id',true),'')::uuid;
    recipient uuid;
BEGIN
    IF TG_OP='DELETE' THEN
        RAISE EXCEPTION 'Permission history is immutable' USING ERRCODE='23514';
    END IF;
    IF NEW.school_id IS DISTINCT FROM scope OR actor IS NULL THEN
        RAISE EXCEPTION 'Scoped operator required' USING ERRCODE='42501';
    END IF;
    IF TG_OP='INSERT' THEN
        IF NEW.granted_by IS DISTINCT FROM actor OR NEW.revoked_at IS NOT NULL THEN
            RAISE EXCEPTION 'Invalid grant' USING ERRCODE='23514';
        END IF;
        NEW.created_at := statement_timestamp();
    ELSE
        IF OLD.revoked_at IS NOT NULL OR NEW.revoked_at IS NULL
           OR to_jsonb(NEW)-'revoked_at' IS DISTINCT FROM to_jsonb(OLD)-'revoked_at' THEN
            RAISE EXCEPTION 'Only first revocation is allowed' USING ERRCODE='23514';
        END IF;
        NEW.revoked_at := statement_timestamp();
    END IF;

    SELECT m.user_id INTO recipient FROM finance.school_memberships m
        JOIN finance.app_users u ON u.id=m.user_id JOIN finance.schools s ON s.id=m.school_id
        WHERE m.school_id=NEW.school_id AND m.id=NEW.membership_id AND m.role='ACCOUNTANT'
          AND (TG_OP='UPDATE' OR (m.status='ACTIVE' AND u.status='ACTIVE' AND s.status='ACTIVE'))
        FOR SHARE OF m,u,s;
    IF recipient IS NULL OR NOT EXISTS (
        SELECT FROM finance.platform_operators o
        JOIN finance.app_users admin_user ON admin_user.id=o.user_id
        JOIN finance.actor_identities issuer ON issuer.user_id=o.user_id
        JOIN finance.actor_identities target ON target.user_id=recipient
        WHERE o.id=actor AND o.capability='ONBOARD' AND o.status='ACTIVE'
          AND admin_user.status='ACTIVE' AND o.user_id<>recipient
          AND issuer.assurance='TRUSTED_REGISTRATION' AND target.assurance='TRUSTED_REGISTRATION'
          AND issuer.identity_hmac<>target.identity_hmac
        FOR SHARE OF o,admin_user,issuer,target) THEN
        RAISE EXCEPTION 'Independent operator and membership required' USING ERRCODE='42501';
    END IF;
    RETURN NEW;
END
$guard$;

-- Emit only after a real mutation, including when the caller uses ON CONFLICT DO NOTHING.
CREATE FUNCTION finance.record_permission_event() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog AS $event$
DECLARE
    grant_state jsonb := jsonb_build_array(NEW.school_id,NEW.membership_id,NEW.id,NEW.permission,
                                            NEW.granted_by,extract(epoch FROM NEW.created_at));
BEGIN
    INSERT INTO finance.membership_events
        (school_id,membership_id,by_operator_id,change_code,before_digest,after_digest,created_at)
    VALUES (NEW.school_id,NEW.membership_id,current_setting('app.operator_id')::uuid,
            CASE WHEN TG_OP='INSERT' THEN 'PERMISSION_GRANTED' ELSE 'PERMISSION_REVOKED' END,
            CASE WHEN TG_OP='UPDATE' THEN sha256(convert_to(grant_state::text,'UTF8')) END,
            sha256(convert_to((CASE WHEN TG_OP='INSERT' THEN grant_state
                ELSE grant_state || jsonb_build_array(extract(epoch FROM NEW.revoked_at)) END)::text,'UTF8')),
            statement_timestamp());
    RETURN NULL;
END
$event$;

-- Suspension must always be possible. Never silently restore a pre-suspension grant.
CREATE FUNCTION finance.guard_permission_reactivation() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog AS $reactivation$
BEGIN
    IF EXISTS (
        SELECT FROM finance.membership_permissions p JOIN finance.school_memberships m
            ON (m.school_id,m.id)=(p.school_id,p.membership_id)
        WHERE p.revoked_at IS NULL AND CASE TG_TABLE_NAME
            WHEN 'school_memberships' THEN m.id=NEW.id
            WHEN 'app_users' THEN m.user_id=NEW.id
            WHEN 'schools' THEN m.school_id=NEW.id
        END) THEN
        RAISE EXCEPTION 'Revoke prior permissions before reactivation' USING ERRCODE='23514';
    END IF;
    RETURN NEW;
END
$reactivation$;

REVOKE ALL ON FUNCTION finance.guard_permission_change(), finance.record_permission_event(),
    finance.guard_permission_reactivation() FROM PUBLIC, finance_runtime;
CREATE TRIGGER membership_permissions_guard BEFORE INSERT OR UPDATE OR DELETE ON finance.membership_permissions
    FOR EACH ROW EXECUTE FUNCTION finance.guard_permission_change();
CREATE TRIGGER membership_permissions_event AFTER INSERT OR UPDATE ON finance.membership_permissions
    FOR EACH ROW EXECUTE FUNCTION finance.record_permission_event();
CREATE TRIGGER school_memberships_reactivation BEFORE UPDATE OF status ON finance.school_memberships
    FOR EACH ROW WHEN (OLD.status='INACTIVE' AND NEW.status='ACTIVE')
    EXECUTE FUNCTION finance.guard_permission_reactivation();
CREATE TRIGGER app_users_reactivation BEFORE UPDATE OF status ON finance.app_users
    FOR EACH ROW WHEN (OLD.status='INACTIVE' AND NEW.status='ACTIVE')
    EXECUTE FUNCTION finance.guard_permission_reactivation();
CREATE TRIGGER schools_reactivation BEFORE UPDATE OF status ON finance.schools
    FOR EACH ROW WHEN (OLD.status='INACTIVE' AND NEW.status='ACTIVE')
    EXECUTE FUNCTION finance.guard_permission_reactivation();
