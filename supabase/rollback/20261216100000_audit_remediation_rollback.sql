-- Rollback for 20261216100000_audit_remediation.sql
-- Execute only inside a controlled maintenance window with backup verified.

drop index if exists public.learning_sessions_one_active_idx;
create unique index learning_sessions_one_active_idx
  on public.learning_sessions using btree (user_id, unit_id, mode, stage)
  nulls not distinct
  where (status = 'active'::public.session_status);

drop policy if exists app_settings_authenticated_select on public.app_settings;
drop policy if exists app_settings_public_select on public.app_settings;

create policy app_settings_public_select on public.app_settings
  for select to anon, authenticated
  using (key in ('payment', 'brand'));

create policy app_settings_admin_select on public.app_settings
  for select to authenticated
  using (private.is_admin());

-- Note: Previous SECURITY DEFINER bodies for CMS functions live in:
--   supabase/migrations/20261215120000_cms_atomic_transactions.sql
--   supabase/migrations/20261216092000_cms_content_entities.sql
-- Previous session & FSRS definitions live in:
--   supabase/migrations/20261216090000_learning_sessions.sql
--   supabase/migrations/20261216091000_rate_limits_and_security.sql
-- Content metadata repairs (ayah, U01-P06/P07 primary_node_id, 4 guidance blocks, U02 exams)
-- should only be reversed selectively if an issue with specific rows is discovered.
