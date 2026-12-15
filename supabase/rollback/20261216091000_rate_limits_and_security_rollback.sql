-- تراجع الهجرة 16 — يُعيد الأغلفة القديمة بلا حدّ معدّل ويستعيد سياسة app_settings.
begin;

-- 16.7 استعادة غلاف record_exam_attempt السابق
create or replace function public.record_exam_attempt(
  p_sub_question_id text,
  p_student_answer text,
  p_idempotency_key uuid
)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.record_exam_attempt(p_sub_question_id, p_student_answer, p_idempotency_key);
$$;
revoke all on function public.record_exam_attempt(text, text, uuid) from public, anon;
grant execute on function public.record_exam_attempt(text, text, uuid) to authenticated;

-- 16.6 استعادة can_access_unit بلا بوابة الجهاز
create or replace function private.can_access_unit(p_unit_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.units u
    where u.id = p_unit_id
      and not u.is_deleted
      and (select auth.uid()) is not null
      and not exists (
        select 1 from public.profiles p
        where p.id = (select auth.uid()) and p.is_suspended
      )
      and (
        private.is_owner_account()
        or (
          u.status = 'published'
          and (
            u.is_free
            or private.has_active_subscription((select auth.uid()), private.current_season_id())
          )
        )
      )
  );
$$;
revoke all on function private.can_access_unit(text) from public;
grant execute on function private.can_access_unit(text) to anon, authenticated, service_role;

-- 16.5 استعادة قراءة app_settings السابقة
drop policy if exists app_settings_public_select on public.app_settings;
drop policy if exists app_settings_admin_select on public.app_settings;
create policy app_settings_select on public.app_settings for select using (true);

-- 16.4 إعادة المسار القديم (يُفضَّل عدم التراجع عنه إلا لضرورة تشغيلية)
grant execute on function public.record_fsrs_review(
  text, text, uuid, jsonb, timestamptz, jsonb, text
) to authenticated;
drop function if exists public.record_fsrs_review_admin(
  uuid, text, text, uuid, jsonb, jsonb, timestamptz, jsonb, text, integer
);
drop function if exists private.record_fsrs_review_admin(
  uuid, text, text, uuid, jsonb, jsonb, timestamptz, jsonb, text, integer
);

-- 16.3
drop function if exists public.record_content_report(text, public.unit_tab, text, public.report_kind, text);
drop function if exists private.record_content_report(text, public.unit_tab, text, public.report_kind, text);

-- 16.2 / 16.1
drop function if exists public.rate_limit_reset(text);
drop function if exists private.rate_limit_reset(text);
drop function if exists private.enforce_rate_limit(text, integer, integer, text);
drop table if exists private.rate_limit_counters;

commit;
