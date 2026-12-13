-- V2 filtered out unversioned rows and omitted the script, kind and application order.
-- Keep history private. No installer, execution environment or SQL text is projected.
SET LOCAL search_path TO pg_catalog;
CREATE OR REPLACE VIEW finance.applied_migrations AS
SELECT version, checksum, success, installed_rank, script, type, description
FROM finance_history.flyway_schema_history;
REVOKE ALL ON finance.applied_migrations FROM PUBLIC;
GRANT SELECT ON finance.applied_migrations TO finance_runtime;
