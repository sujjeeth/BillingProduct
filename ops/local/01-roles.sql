\set ON_ERROR_STOP on
-- Local PostgreSQL initdb only. Hosted provisioning is a separate DBA operation.
CREATE ROLE finance_owner NOLOGIN NOSUPERUSER NOBYPASSRLS;
CREATE ROLE finance_runtime LOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
CREATE ROLE finance_migrator LOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
GRANT finance_owner TO finance_migrator;
ALTER ROLE finance_migrator SET role = finance_owner;
\getenv runtime_password FINANCE_RUNTIME_PASSWORD
\getenv migration_password FINANCE_MIGRATION_PASSWORD
ALTER ROLE finance_runtime PASSWORD :'runtime_password';
ALTER ROLE finance_migrator PASSWORD :'migration_password';
REVOKE ALL ON DATABASE schoolbilling_local FROM PUBLIC;
GRANT CONNECT ON DATABASE schoolbilling_local TO finance_migrator, finance_runtime;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
CREATE EXTENSION btree_gist WITH SCHEMA public;
CREATE SCHEMA finance AUTHORIZATION finance_owner;
CREATE SCHEMA finance_history AUTHORIZATION finance_owner;
REVOKE ALL ON SCHEMA finance, finance_history FROM PUBLIC;
