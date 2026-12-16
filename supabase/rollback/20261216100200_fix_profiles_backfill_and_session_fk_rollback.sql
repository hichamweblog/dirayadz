-- Rollback for 20261216100200_fix_profiles_backfill_and_session_fk.sql
-- Restore learning_sessions_user_id_fkey to public.profiles(id) only if all session users exist in profiles.
alter table public.learning_sessions
  drop constraint if exists learning_sessions_user_id_fkey,
  add constraint learning_sessions_user_id_fkey
    foreign key (user_id) references public.profiles (id) on delete cascade;
