BEGIN;
SELECT set_config('probe.school','1',true);
INSERT INTO probe.journal VALUES (1,1,false);
INSERT INTO probe.line VALUES (1,1,1,25,0),(1,1,2,0,25);
UPDATE probe.journal SET posted=true WHERE id=1;
COMMIT;
DO $$ BEGIN
    IF EXISTS (SELECT FROM probe.line) THEN RAISE EXCEPTION 'lost isolation'; END IF;
END $$;
BEGIN;
SELECT set_config('probe.school','1',true);
DO $$ BEGIN
    BEGIN
        INSERT INTO probe.journal VALUES (1,2,false);
        INSERT INTO probe.line VALUES (1,2,1,25,0),(1,2,2,0,24);
        UPDATE probe.journal SET posted=true WHERE id=2;
        SET CONSTRAINTS ALL IMMEDIATE;
        RAISE EXCEPTION 'accepted unbalanced posting';
    EXCEPTION WHEN check_violation THEN NULL;
    END;
    IF EXISTS (SELECT FROM probe.journal WHERE id=2) THEN RAISE EXCEPTION 'rollback failed'; END IF;
    BEGIN
        INSERT INTO probe.line VALUES (1,1,3,1,0);
        RAISE EXCEPTION 'accepted append to posted header';
    EXCEPTION WHEN check_violation THEN NULL;
    END;
    BEGIN
        INSERT INTO probe.journal VALUES (2,3,false);
        RAISE EXCEPTION 'accepted foreign school';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
END $$;
COMMIT;
BEGIN;
SELECT set_config('probe.school','2',true);
DO $$ BEGIN
    IF EXISTS(SELECT FROM probe.journal) THEN RAISE EXCEPTION 'school B saw A'; END IF;
    BEGIN
        INSERT INTO probe.line VALUES (2,1,1,1,0);
        RAISE EXCEPTION 'accepted cross-tenant parent';
    EXCEPTION WHEN foreign_key_violation THEN NULL;
    END;
END $$;
ROLLBACK;

BEGIN;
SELECT set_config('probe.school','1',true);
DO $$ DECLARE affected int; BEGIN
    UPDATE probe.challenge SET consumed_at=clock_timestamp()
        WHERE id=1 AND revision=1 AND recipient=10 AND decision='APPROVE'
        AND expires_at>clock_timestamp() AND consumed_at IS NULL;
    IF FOUND THEN RAISE EXCEPTION 'stale revision consumed'; END IF;
    UPDATE probe.challenge SET consumed_at=clock_timestamp()
        WHERE id=1 AND revision=2 AND recipient=10 AND decision='REJECT'
        AND expires_at>clock_timestamp() AND consumed_at IS NULL;
    IF FOUND THEN RAISE EXCEPTION 'opposite decision consumed'; END IF;
    FOR attempt IN 1..2 LOOP
        UPDATE probe.challenge SET consumed_at=clock_timestamp()
            WHERE id=1 AND revision=2 AND recipient=10 AND decision='APPROVE'
            AND expires_at>clock_timestamp() AND consumed_at IS NULL;
        GET DIAGNOSTICS affected = ROW_COUNT;
        IF affected <> 2-attempt THEN RAISE EXCEPTION 'single use failed'; END IF;
    END LOOP;
END $$;
COMMIT;
