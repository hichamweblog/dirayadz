-- SEC-11: PostgreSQL RLS does not constrain TRUNCATE, REFERENCES, TRIGGER,
-- or MAINTAIN. Revoke these table-level capabilities from API roles on every
-- current public table, and prevent them from being granted by future tables.
-- Keep ordinary row-level grants/policies unchanged; application reads/writes
-- continue to be governed by existing RLS and RPC rules.
--
-- This is intentionally a monotonic security migration. Do not roll it back by
-- restoring these privileges to anon/authenticated; that would re-open a
-- database-wide destructive path that bypasses RLS.

begin;

revoke truncate, references, trigger, maintain
  on all tables in schema public
  from anon, authenticated;

alter default privileges for role postgres in schema public
  revoke truncate, references, trigger, maintain
  on tables from anon, authenticated;

commit;
