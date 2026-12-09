-- Publish migration identity without exposing history or granting access to its schema.
CREATE VIEW finance.applied_migrations AS
SELECT version, checksum, success FROM finance_history.flyway_schema_history
WHERE version IS NOT NULL;
REVOKE ALL ON finance.applied_migrations FROM PUBLIC;
GRANT SELECT ON finance.applied_migrations TO finance_runtime;
ALTER DEFAULT PRIVILEGES FOR ROLE finance_owner REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
