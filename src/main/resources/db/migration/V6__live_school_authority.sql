-- Keep V1's resolved-school policies. Require the active candidate membership too.
-- For ALL policies PostgreSQL uses USING for WITH CHECK when the latter is omitted.
SET LOCAL search_path TO pg_catalog;
SET LOCAL lock_timeout TO '10s';

DO $policies$
DECLARE
    target text;
BEGIN
    FOREACH target IN ARRAY ARRAY['school_settings','academic_years','financial_years','classes','sections'] LOOP
        EXECUTE format($policy$
            CREATE POLICY active_accountant ON finance.%I AS RESTRICTIVE FOR ALL TO finance_runtime
            USING (school_id IN (SELECT m.school_id FROM finance.school_memberships m
                                 WHERE m.role='ACCOUNTANT'))
        $policy$, target);
    END LOOP;
END
$policies$;

-- The runtime may check its own audit correlations. It cannot read other actors'
-- events or supply another membership when appending a settings change.
REVOKE SELECT ON finance.audit_logs FROM finance_runtime;
GRANT SELECT (school_id, membership_id, correlation_id) ON finance.audit_logs TO finance_runtime;
CREATE POLICY active_accountant ON finance.audit_logs AS RESTRICTIVE FOR ALL TO finance_runtime
    USING ((school_id, membership_id) IN
           (SELECT m.school_id, m.id FROM finance.school_memberships m WHERE m.role='ACCOUNTANT'));
