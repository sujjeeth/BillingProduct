-- Disposable mechanism models. Never install as a Flyway migration.
CREATE ROLE probe_runtime LOGIN NOSUPERUSER NOCREATEROLE NOBYPASSRLS;
CREATE SCHEMA probe;
CREATE TABLE probe.journal (
    school_id int NOT NULL, id int NOT NULL, posted boolean NOT NULL DEFAULT false,
    PRIMARY KEY (school_id,id)
);
CREATE TABLE probe.line (
    school_id int NOT NULL, journal_id int NOT NULL, n int NOT NULL,
    debit numeric(19,2) NOT NULL, credit numeric(19,2) NOT NULL,
    PRIMARY KEY (school_id,journal_id,n),
    FOREIGN KEY (school_id,journal_id) REFERENCES probe.journal,
    CHECK ((debit > 0 AND credit = 0) OR (credit > 0 AND debit = 0))
);
CREATE FUNCTION probe.guard_line() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP <> 'INSERT' THEN RAISE EXCEPTION 'append-only test lines' USING ERRCODE='23514'; END IF;
    IF (SELECT posted FROM probe.journal WHERE school_id=NEW.school_id AND id=NEW.journal_id FOR UPDATE) THEN
        RAISE EXCEPTION 'posted journal' USING ERRCODE='23514';
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER guard BEFORE INSERT OR UPDATE OR DELETE ON probe.line FOR EACH ROW EXECUTE FUNCTION probe.guard_line();
CREATE FUNCTION probe.freeze_header() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF OLD.posted OR TG_OP='DELETE' OR (OLD.school_id,OLD.id)<>(NEW.school_id,NEW.id) THEN
        RAISE EXCEPTION 'immutable header' USING ERRCODE='23514';
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER freeze_posted_header BEFORE UPDATE OR DELETE ON probe.journal FOR EACH ROW EXECUTE FUNCTION probe.freeze_header();
CREATE FUNCTION probe.final_state() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF NOT EXISTS (SELECT FROM probe.journal j JOIN probe.line l ON (l.school_id,l.journal_id)=(j.school_id,j.id)
        WHERE (j.school_id,j.id)=(NEW.school_id,NEW.id) AND j.posted
        GROUP BY j.school_id,j.id HAVING count(*)>=2 AND sum(l.debit)=sum(l.credit)) THEN
        RAISE EXCEPTION 'incomplete journal' USING ERRCODE='23514';
    END IF;
    RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER balanced AFTER INSERT OR UPDATE ON probe.journal DEFERRABLE INITIALLY DEFERRED
    FOR EACH ROW EXECUTE FUNCTION probe.final_state();
CREATE TABLE probe.obligation (school_id int NOT NULL, id int NOT NULL, remaining numeric(19,2) NOT NULL CHECK (remaining>=0), PRIMARY KEY(school_id,id));
INSERT INTO probe.obligation VALUES (1,1,100),(2,1,100);
DO $$ DECLARE t text; BEGIN
    FOREACH t IN ARRAY ARRAY['journal','line','obligation'] LOOP
        EXECUTE format('ALTER TABLE probe.%I ENABLE ROW LEVEL SECURITY',t);
        EXECUTE format('ALTER TABLE probe.%I FORCE ROW LEVEL SECURITY',t);
        EXECUTE format('CREATE POLICY tenant ON probe.%I TO probe_runtime USING (school_id=nullif(current_setting(''probe.school'',true),'''')::int) WITH CHECK (school_id=nullif(current_setting(''probe.school'',true),'''')::int)',t);
    END LOOP;
END $$;
GRANT USAGE ON SCHEMA probe TO probe_runtime;
GRANT SELECT,INSERT ON probe.journal,probe.line TO probe_runtime;
GRANT UPDATE(posted) ON probe.journal TO probe_runtime;
GRANT SELECT,UPDATE(remaining) ON probe.obligation TO probe_runtime;

-- Model only the request-version/recipient/action consume condition.
CREATE TABLE probe.challenge (
    school_id int NOT NULL, id int NOT NULL, revision int NOT NULL, recipient int NOT NULL,
    decision text NOT NULL, expires_at timestamptz NOT NULL, consumed_at timestamptz,
    PRIMARY KEY (school_id,id)
);
INSERT INTO probe.challenge VALUES (1,1,2,10,'APPROVE',now()+interval '10 minutes',NULL);
ALTER TABLE probe.challenge ENABLE ROW LEVEL SECURITY;
ALTER TABLE probe.challenge FORCE ROW LEVEL SECURITY;
CREATE POLICY challenge_school ON probe.challenge TO probe_runtime
    USING (school_id=nullif(current_setting('probe.school',true),'')::int)
    WITH CHECK (school_id=nullif(current_setting('probe.school',true),'')::int);
GRANT SELECT,UPDATE(consumed_at) ON probe.challenge TO probe_runtime;
