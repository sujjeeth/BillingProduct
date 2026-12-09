-- Reduced single-school accounting model. The separate restricted-role probes cover isolation.
-- A clean disposable instance is required. These are test fixtures outside Flyway.
CREATE SCHEMA scenario;
SET search_path TO scenario,pg_catalog;
CREATE TABLE days(id int PRIMARY KEY, is_open boolean NOT NULL);
INSERT INTO days VALUES (1,true);
CREATE TABLE event(seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, intent text UNIQUE NOT NULL,
    day int NOT NULL REFERENCES days, dr text NOT NULL, cr text NOT NULL, amount numeric(19,2) NOT NULL CHECK(amount>0 AND dr<>cr));
CREATE TABLE enrollment(id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY, student int NOT NULL,
    yr int NOT NULL, class int NOT NULL, UNIQUE(student,yr));
CREATE TABLE obligation(id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY, enrollment int NOT NULL REFERENCES enrollment,
    component text NOT NULL, due date NOT NULL, issued bigint UNIQUE NOT NULL REFERENCES event, UNIQUE(enrollment,component));
CREATE TABLE application(obligation int NOT NULL REFERENCES obligation, event bigint NOT NULL REFERENCES event,
    reduction numeric(19,2) NOT NULL, PRIMARY KEY(obligation,event));
CREATE TABLE receipt(intent text PRIMARY KEY, event bigint UNIQUE NOT NULL REFERENCES event);
CREATE TABLE transition_result(intent text PRIMARY KEY, student int NOT NULL, yr int NOT NULL, UNIQUE(student,yr));
CREATE TABLE task(event bigint REFERENCES event, kind text, state text NOT NULL, PRIMARY KEY(event,kind));
CREATE TABLE bank_observation(id int PRIMARY KEY, as_of date NOT NULL, amount numeric(19,2) NOT NULL);
CREATE FUNCTION expect(ok boolean, label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    IF ok IS DISTINCT FROM TRUE THEN RAISE EXCEPTION 'Failed: %',label; END IF;
    RAISE NOTICE 'PASS %',label;
END $$;
CREATE FUNCTION post(k text, d text, c text, a numeric) RETURNS bigint LANGUAGE plpgsql AS $$
DECLARE found_event event%ROWTYPE;
BEGIN
    SELECT * INTO found_event FROM event WHERE intent=k;
    IF FOUND THEN
        IF (found_event.dr,found_event.cr,found_event.amount) IS DISTINCT FROM (d,c,a) THEN
            RAISE EXCEPTION 'changed intent' USING ERRCODE='23514';
        END IF;
        RETURN found_event.seq;
    END IF;
    IF NOT (SELECT is_open FROM days WHERE id=1 FOR UPDATE) THEN
        RAISE EXCEPTION 'day closed' USING ERRCODE='23514';
    END IF;
    INSERT INTO event(intent,day,dr,cr,amount) VALUES(k,1,d,c,a) RETURNING * INTO found_event;
    RETURN found_event.seq;
END $$;
CREATE VIEW legs AS SELECT seq, dr AS account,amount AS movement FROM event
    UNION ALL SELECT seq,cr,-amount FROM event;
CREATE FUNCTION balance(ac text, cutoff bigint DEFAULT 9223372036854775807) RETURNS numeric LANGUAGE sql STABLE AS $$
    SELECT coalesce(sum(movement),0) FROM legs WHERE account=ac AND seq<=cutoff
$$;
CREATE FUNCTION outstanding(cutoff bigint DEFAULT 9223372036854775807)
RETURNS TABLE(oid int,student int,class int,yr int,due date,remaining numeric) LANGUAGE sql STABLE AS $$
    SELECT o.id,n.student,n.class,n.yr,o.due,e.amount-coalesce((SELECT sum(a.reduction) FROM application a
        WHERE a.obligation=o.id AND a.event<=cutoff),0) FROM obligation o JOIN enrollment n ON n.id=o.enrollment
        JOIN event e ON e.seq=o.issued WHERE e.seq<=cutoff
$$;
CREATE FUNCTION assign(n int,component_code text, amount numeric, due_date date) RETURNS void LANGUAGE plpgsql AS $$
DECLARE key text := format('issue/%s/%s',n,component_code);
BEGIN
    INSERT INTO obligation(enrollment,component,due,issued)
        VALUES(n,component_code,due_date,post(key,'AR','FEE_INCOME',amount)) ON CONFLICT(enrollment,component) DO NOTHING;
END $$;
CREATE FUNCTION promote(run_key text, pupil int, target_year int, target_class int, fee numeric) RETURNS void LANGUAGE plpgsql AS $$
DECLARE n int;
BEGIN
    INSERT INTO transition_result VALUES(run_key,pupil,target_year) ON CONFLICT DO NOTHING;
    IF NOT FOUND THEN RETURN; END IF;
    INSERT INTO enrollment(student,yr,class) VALUES(pupil,target_year,target_class) RETURNING id INTO n;
    PERFORM assign(n,'tuition',fee,make_date(target_year,4,1));
END $$;
CREATE FUNCTION collect(k text,pupil int,amount numeric,account text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE e bigint; rest numeric:=amount; part numeric; item record;
BEGIN
    e:=post(k,account,'AR',amount);
    INSERT INTO receipt VALUES(k,e) ON CONFLICT DO NOTHING;
    IF NOT FOUND THEN RETURN; END IF;
    FOR item IN SELECT * FROM outstanding() WHERE student=pupil AND remaining>0 ORDER BY due,oid LOOP
        part:=least(rest,item.remaining);
        INSERT INTO application VALUES(item.oid,e,part);
        rest:=rest-part;
        EXIT WHEN rest=0;
    END LOOP;
    IF rest<>0 THEN RAISE EXCEPTION 'excess payment' USING ERRCODE='23514'; END IF;
    INSERT INTO task VALUES(e,'receipt','queued'),(e,'notification','queued');
END $$;
CREATE FUNCTION concede(k text, obligation_id int, amount numeric) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    IF amount>(SELECT remaining FROM outstanding() WHERE oid=obligation_id) THEN
        RAISE EXCEPTION 'settled/excess concession' USING ERRCODE='23514';
    END IF;
    INSERT INTO application VALUES(obligation_id,post(k,'CONTRA_INCOME','AR',amount),amount);
END $$;
INSERT INTO enrollment(student,yr,class) VALUES(10,2025,5);
SELECT assign(1,'tuition',10000,'2025-04-01');
SELECT promote('advance/10/2026',10,2026,6,60000);
SELECT expect((SELECT sum(remaining)=70000 AND count(*)=2 FROM outstanding())
    AND (SELECT remaining=10000 FROM outstanding() WHERE yr=2025),'BR-05 old debt preserved');
SELECT promote('advance/10/2026',10,2026,6,60000);
SELECT promote('second-key',10,2026,6,60000);
SELECT expect((SELECT count(*)=2 FROM enrollment) AND (SELECT count(*)=2 FROM obligation)
    AND balance('AR')=70000,'BR-06 no duplicate enrollment/assignment');
SELECT collect('receipt-1',10,15000,'BANK');
SELECT expect((SELECT sum(remaining)=55000 FROM outstanding() WHERE student=10)
    AND (SELECT sum(remaining)=0 FROM outstanding() WHERE class=5)
    AND (SELECT sum(remaining)=55000 FROM outstanding() WHERE class=6)
    AND (SELECT sum(remaining)=55000 FROM outstanding()) AND balance('BANK')=15000 AND balance('CASH')=0,
    'BR-01 oldest-first settlement by student/class/school and receiving account');
SELECT collect('receipt-1',10,15000,'BANK');
SELECT expect((SELECT count(*)=1 FROM receipt) AND (SELECT count(*)=1 FROM event WHERE intent='receipt-1')
    AND (SELECT count(*)=2 FROM application),'BR-04 duplicate receipt and posting suppressed');
SELECT concede('award-1',2,5500);
SELECT expect(balance('AR')=49500 AND balance('BANK')=15000 AND balance('CASH')=0
    AND (SELECT sum(remaining)=49500 FROM outstanding()),'BR-02 concession only reduces AR');
DO $$ BEGIN
    BEGIN PERFORM concede('late-award',1,1); RAISE EXCEPTION 'accepted settled concession';
    EXCEPTION WHEN check_violation THEN NULL; END;
    PERFORM expect(NOT EXISTS(SELECT FROM event WHERE intent='late-award'),'boundary settled concession');
    BEGIN PERFORM promote('bad-run',20,2026,6,-1); RAISE EXCEPTION 'accepted negative fee';
    EXCEPTION WHEN check_violation THEN NULL; END;
    PERFORM expect(NOT EXISTS(SELECT FROM enrollment WHERE student=20) AND NOT EXISTS(
        SELECT FROM transition_result WHERE student=20),'boundary failed promotion rolled back');
END $$;
SELECT post('payroll','SALARY','SALARY_DUE',5000);
SELECT post('payroll-part','SALARY_DUE','BANK',2000);
SELECT expect(balance('SALARY_DUE')=-3000 AND balance('BANK')=13000,'BR-07 partial salary');
SELECT post('supplier-bill','EXPENSE','AP',4500);
SELECT post('supplier-pay','AP','BANK',1500);
SELECT expect(balance('EXPENSE')=4500 AND balance('AP')=-3000 AND balance('BANK')=11500,'BR-08 vendor invoice and settlement');
SELECT post('transfer','CASH','BANK',500);
SELECT expect(balance('BANK')=11000 AND balance('CASH')=500 AND balance('EXPENSE')=4500,'BR-09 internal transfer');
CREATE TEMP TABLE checkpoint AS SELECT max(seq) seq,count(*) events FROM event;
INSERT INTO bank_observation VALUES(1,'2026-04-01',11001);
SELECT expect((SELECT count(*) FROM event)=(SELECT events FROM checkpoint) AND balance('BANK')=11000,'BR-10 import is observational');
SELECT expect(NOT EXISTS(SELECT FROM bank_observation WHERE as_of>=date '2026-04-03')
    AND balance('BANK')=11000,'boundary stale observation excluded at cutoff');
UPDATE days SET is_open=false;
DO $$ BEGIN
    BEGIN PERFORM post('closed','BANK','INCOME',10); RAISE EXCEPTION 'accepted closed-day write';
    EXCEPTION WHEN check_violation THEN NULL; END;
    PERFORM expect(NOT EXISTS(SELECT FROM event WHERE intent='closed'),'BR-11 closed day blocked');
END $$;
UPDATE task SET state='failed';
SELECT expect((SELECT count(*)=2 FROM task WHERE state='failed') AND (SELECT count(*)=1 FROM receipt)
    AND balance('BANK')=11000,'BR-13 later external failure preserves committed books');
SELECT expect((SELECT sum(remaining) FROM outstanding())=balance('AR') AND balance('AR')=49500
    AND (SELECT sum(movement)=0 FROM legs),'BR-15 source and ledger reconcile');
UPDATE days SET is_open=true;
-- Test the two distinct correcting effects and a frozen report cutoff, without a provider payout.
INSERT INTO application VALUES(2,post('refund-part','AR','BANK',1000),-1000);
SELECT expect(balance('AR')=50500 AND balance('BANK')=10000,'boundary partial refund restores open item');
SELECT post('reverse-transfer','BANK','CASH',500);
SELECT expect(balance('CASH')=0 AND balance('BANK')=10500 AND balance('AR')=50500,'boundary non-payout reversal');
SELECT expect(balance('BANK',(SELECT seq FROM checkpoint))=11000
    AND (SELECT sum(remaining) FROM outstanding((SELECT seq FROM checkpoint)))=49500,'boundary historical cutoff');

-- The signed group manifest fixes eligible bases and the total in integer paise.
-- Zero-rounded members remain in the manifest; no zero-valued posting line.
WITH manifest(id,basis) AS (VALUES (10,5::numeric),(20,5::numeric)),
    methods(method,total) AS (VALUES ('fixed',3::numeric),('percent',round(10::numeric*1000/10000))),
    shares AS (SELECT method,id,total,total*basis/sum(basis) OVER(PARTITION BY method) AS exact FROM methods CROSS JOIN manifest),
    ranked AS (SELECT *,row_number() OVER(PARTITION BY method ORDER BY exact-floor(exact) DESC,id) AS priority,
                     total-sum(floor(exact)) OVER(PARTITION BY method) AS residual FROM shares),
    allocated AS (SELECT method,id,floor(exact)+(priority<=residual)::int AS paise FROM ranked)
SELECT expect(array_agg(paise ORDER BY method,id)=ARRAY[2,1,1,0]::numeric[],
              'boundary fixed and percentage group rounding with stable ties') FROM allocated;
DO $$ BEGIN
    BEGIN PERFORM collect('receipt-1',10,15001,'BANK'); RAISE EXCEPTION 'accepted conflicting original intent';
    EXCEPTION WHEN check_violation THEN NULL; END;
    PERFORM expect((SELECT count(*)=1 FROM receipt) AND balance('BANK')=10500,'boundary changed payment intent');
    BEGIN PERFORM collect('too-much',10,50501,'BANK'); RAISE EXCEPTION 'accepted excess payment';
    EXCEPTION WHEN check_violation THEN NULL; END;
    PERFORM expect(NOT EXISTS(SELECT FROM event WHERE intent='too-much') AND balance('AR')=50500,
        'boundary excessive payment rolled back including receipt and journal');
END $$;
