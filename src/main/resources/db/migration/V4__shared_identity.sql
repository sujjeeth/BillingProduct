-- No inference or backfill of person proofs. Absence of a reviewed link means unresolved.
SET LOCAL search_path TO pg_catalog;
SET LOCAL lock_timeout TO '10s';

CREATE TABLE finance.platform_operators (
    id uuid CONSTRAINT platform_operators_pk PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    user_id uuid NOT NULL CONSTRAINT platform_operators_user_fk REFERENCES finance.app_users(id),
    capability text NOT NULL CONSTRAINT platform_operators_capability_ck CHECK (capability IN ('ONBOARD','VERIFY_CONTACT')),
    status text NOT NULL CONSTRAINT platform_operators_status_ck CHECK (status IN ('ACTIVE','REVOKED')),
    CONSTRAINT platform_operators_user_capability_uk UNIQUE (user_id,capability)
);

CREATE TABLE finance.actor_identities (
    id uuid CONSTRAINT actor_identities_pk PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    user_id uuid NOT NULL CONSTRAINT actor_identities_user_fk REFERENCES finance.app_users(id),
    identity_hmac bytea NOT NULL CONSTRAINT actor_identities_hmac_ck CHECK (octet_length(identity_hmac)=32),
    assurance text NOT NULL CONSTRAINT actor_identities_assurance_ck CHECK (assurance ~ '^[A-Z][A-Z0-9_]{0,63}$'),
    verified_at timestamptz NOT NULL CONSTRAINT actor_identities_time_ck CHECK (isfinite(verified_at)),
    reviewed_by uuid NOT NULL CONSTRAINT actor_identities_reviewer_fk REFERENCES finance.platform_operators(id),
    CONSTRAINT actor_identities_user_uk UNIQUE (user_id)
);
-- Multiple accounts may have the same verified person proof.
CREATE INDEX actor_identities_hmac_idx ON finance.actor_identities(identity_hmac);
CREATE INDEX actor_identities_reviewer_idx ON finance.actor_identities(reviewed_by);

CREATE TABLE finance.membership_events (
    id uuid CONSTRAINT membership_events_pk PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    school_id uuid NOT NULL CONSTRAINT membership_events_school_fk REFERENCES finance.schools(id),
    membership_id uuid NOT NULL,
    by_operator_id uuid NOT NULL CONSTRAINT membership_events_operator_fk REFERENCES finance.platform_operators(id),
    change_code text NOT NULL CONSTRAINT membership_events_change_ck
        CHECK (change_code IN ('ASSIGNED','DEACTIVATED','REACTIVATED')),
    before_digest bytea CONSTRAINT membership_events_before_ck CHECK (octet_length(before_digest)=32),
    after_digest bytea NOT NULL CONSTRAINT membership_events_after_ck CHECK (octet_length(after_digest)=32),
    CONSTRAINT membership_events_school_id_uk UNIQUE (school_id,id),
    CONSTRAINT membership_events_school_membership_fk FOREIGN KEY (school_id,membership_id)
        REFERENCES finance.school_memberships(school_id,id)
);
CREATE INDEX membership_events_school_membership_idx ON finance.membership_events(school_id,membership_id,created_at);
CREATE INDEX membership_events_operator_idx ON finance.membership_events(by_operator_id);

CREATE TABLE finance.management_contacts (
    id uuid CONSTRAINT management_contacts_pk PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    school_id uuid NOT NULL CONSTRAINT management_contacts_school_fk REFERENCES finance.schools(id),
    person_key uuid NOT NULL,
    kind text NOT NULL CONSTRAINT management_contacts_kind_ck CHECK (kind IN ('CORRESPONDENT','PRINCIPAL')),
    version_no integer NOT NULL CONSTRAINT management_contacts_version_ck CHECK (version_no>0),
    identity_hmac bytea NOT NULL CONSTRAINT management_contacts_hmac_ck CHECK (octet_length(identity_hmac)=32),
    status text NOT NULL CONSTRAINT management_contacts_status_ck
        CHECK (status IN ('PENDING','ACTIVE','SUPERSEDED','REVOKED')),
    verified_by uuid CONSTRAINT management_contacts_verifier_fk REFERENCES finance.platform_operators(id),
    verified_at timestamptz,
    CONSTRAINT management_contacts_proof_ck CHECK (
        (status='PENDING' AND verified_by IS NULL AND verified_at IS NULL)
        OR (status<>'PENDING' AND verified_by IS NOT NULL AND verified_at IS NOT NULL AND isfinite(verified_at))),
    CONSTRAINT management_contacts_school_id_uk UNIQUE (school_id,id),
    CONSTRAINT management_contacts_school_person_version_uk UNIQUE (school_id,person_key,version_no)
);
CREATE UNIQUE INDEX management_contacts_current_correspondent_uk ON finance.management_contacts(school_id,kind)
    WHERE kind='CORRESPONDENT' AND status='ACTIVE';
CREATE UNIQUE INDEX management_contacts_current_person_uk ON finance.management_contacts(school_id,person_key)
    WHERE status='ACTIVE';
CREATE INDEX management_contacts_verifier_idx ON finance.management_contacts(verified_by);

-- No provisioning or verifier login in this release. Even a mistaken table grant grants no rows.
DO $policies$
DECLARE
    relation_name text;
BEGIN
    FOREACH relation_name IN ARRAY ARRAY['platform_operators','actor_identities','membership_events','management_contacts']
    LOOP
        EXECUTE format('REVOKE ALL ON finance.%I FROM PUBLIC, finance_runtime', relation_name);
        EXECUTE format('ALTER TABLE finance.%I ENABLE ROW LEVEL SECURITY', relation_name);
        EXECUTE format('ALTER TABLE finance.%I FORCE ROW LEVEL SECURITY', relation_name);
        EXECUTE format('CREATE POLICY %I ON finance.%I AS RESTRICTIVE FOR ALL TO finance_runtime
                        USING (false) WITH CHECK (false)', relation_name || '_deny_runtime', relation_name);
    END LOOP;
END
$policies$;

-- Guard identity keys even on administrative writes. No privileged execution or data returned.
CREATE FUNCTION finance.guard_identity_history() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog AS $guard$
BEGIN
    IF TG_OP='DELETE' THEN
        RAISE EXCEPTION 'Historical identity cannot be removed' USING ERRCODE='23514';
    END IF;
    IF TG_TABLE_NAME='management_contacts' THEN
        IF TG_OP='INSERT' THEN
            IF NEW.status<>'PENDING' OR (NEW.version_no>1 AND NOT EXISTS (
                SELECT FROM finance.management_contacts c
                WHERE c.school_id=NEW.school_id AND c.person_key=NEW.person_key
                  AND c.version_no=NEW.version_no-1 AND c.identity_hmac=NEW.identity_hmac
                  AND c.kind=NEW.kind)) THEN
                RAISE EXCEPTION 'Invalid contact lineage' USING ERRCODE='23514';
            END IF;
            RETURN NEW;
        END IF;
        IF OLD.status='PENDING' AND NEW.status='ACTIVE'
            AND (to_jsonb(NEW)-ARRAY['status','verified_by','verified_at']) =
                (to_jsonb(OLD)-ARRAY['status','verified_by','verified_at'])
            AND NEW.verified_at <= statement_timestamp() AND EXISTS (
                SELECT FROM finance.platform_operators o JOIN finance.app_users u ON u.id=o.user_id
                WHERE o.id=NEW.verified_by AND o.capability='VERIFY_CONTACT'
                  AND o.status='ACTIVE' AND u.status='ACTIVE' FOR SHARE OF o,u) THEN
            RETURN NEW;
        END IF;
        IF OLD.status='ACTIVE' AND NEW.status IN ('SUPERSEDED','REVOKED')
            AND to_jsonb(NEW)-'status'=to_jsonb(OLD)-'status' THEN
            RETURN NEW;
        END IF;
    ELSIF TG_TABLE_NAME='actor_identities' AND TG_OP='INSERT' THEN
        IF NEW.verified_at <= statement_timestamp() AND EXISTS (
            SELECT FROM finance.platform_operators o JOIN finance.app_users u ON u.id=o.user_id
            WHERE o.id=NEW.reviewed_by AND o.user_id<>NEW.user_id AND o.capability='ONBOARD'
              AND o.status='ACTIVE' AND u.status='ACTIVE' FOR SHARE OF o,u) THEN
            RETURN NEW;
        END IF;
    ELSIF TG_TABLE_NAME='membership_events' AND TG_OP='INSERT' THEN
        IF EXISTS (SELECT FROM finance.platform_operators o JOIN finance.app_users u ON u.id=o.user_id
            WHERE o.id=NEW.by_operator_id AND o.capability='ONBOARD'
              AND o.status='ACTIVE' AND u.status='ACTIVE' FOR SHARE OF o,u) THEN
            RETURN NEW;
        END IF;
    ELSIF TG_TABLE_NAME IN ('app_users','school_memberships','platform_operators') THEN
        IF to_jsonb(NEW)-'status'=to_jsonb(OLD)-'status'
           AND (TG_TABLE_NAME<>'platform_operators' OR (OLD.status='ACTIVE' AND NEW.status='REVOKED')) THEN
            RETURN NEW;
        END IF;
    END IF;
    RAISE EXCEPTION 'Invalid identity change' USING ERRCODE='23514';
END
$guard$;
REVOKE ALL ON FUNCTION finance.guard_identity_history() FROM PUBLIC, finance_runtime;
CREATE TRIGGER app_users_history BEFORE UPDATE OR DELETE ON finance.app_users
    FOR EACH ROW EXECUTE FUNCTION finance.guard_identity_history();
CREATE TRIGGER school_memberships_history BEFORE UPDATE OR DELETE ON finance.school_memberships
    FOR EACH ROW EXECUTE FUNCTION finance.guard_identity_history();
CREATE TRIGGER platform_operators_history BEFORE UPDATE OR DELETE ON finance.platform_operators
    FOR EACH ROW EXECUTE FUNCTION finance.guard_identity_history();
CREATE TRIGGER actor_identities_history BEFORE INSERT OR UPDATE OR DELETE ON finance.actor_identities
    FOR EACH ROW EXECUTE FUNCTION finance.guard_identity_history();
CREATE TRIGGER membership_events_history BEFORE INSERT OR UPDATE OR DELETE ON finance.membership_events
    FOR EACH ROW EXECUTE FUNCTION finance.guard_identity_history();
CREATE TRIGGER management_contacts_history BEFORE INSERT OR UPDATE OR DELETE ON finance.management_contacts
    FOR EACH ROW EXECUTE FUNCTION finance.guard_identity_history();
