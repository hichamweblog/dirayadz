-- =============================================================================
-- 16 — حدّ المعدّل، تقييد الإعدادات، وربط الجلسة بالجهاز (المرحلة 3 / دفعة ج)
-- docs/PHASE2_ARCHITECTURE_AR.md §7، أخطاء SEC-01…SEC-10 من المرحلة 1.
--
-- 1) نافذة ثابتة لكل (عمل، مستخدم) في private.rate_limit_counters.
-- 2) حساب FSRS يبقى في TypeScript على الخادم؛ الدالة الإدارية service_role فقط.
-- 3) app_settings: قراءة عامة لمفاتيح العلامة والدفع فقط، والباقي للإدارة.
-- 4) can_access_unit ترفض الحساب بلا جهاز نشط مطابق لجلسة الرموز.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 16.1 عدادات المعدّل
-- -----------------------------------------------------------------------------
create table if not exists private.rate_limit_counters (
  action text not null,
  subject text not null,
  window_sec integer not null,
  window_started_at timestamptz not null,
  count integer not null default 1,
  constraint rate_limit_counters_positive check (count > 0 and window_sec > 0),
  primary key (action, subject, window_sec, window_started_at)
);

create index if not exists rate_limit_counters_window_idx
  on private.rate_limit_counters (window_started_at);

comment on table private.rate_limit_counters is
  'نوافذ ثابتة لحدّ المعدّل؛ تُنظَّف تلقائياً عند فتح نافذة جديدة لنفس الموضوع.';

create or replace function private.enforce_rate_limit(
  p_action text,
  p_limit integer,
  p_window_sec integer,
  p_subject text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_subject text := coalesce(
    nullif(btrim(coalesce(p_subject, '')), ''),
    v_uid::text,
    'anon'
  );
  v_window integer := least(greatest(coalesce(p_window_sec, 60), 1), 86400);
  v_limit integer := least(greatest(coalesce(p_limit, 10), 1), 100000);
  v_bucket timestamptz;
  v_count integer;
begin
  if nullif(btrim(coalesce(p_action, '')), '') is null then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;

  v_bucket := to_timestamp(floor(extract(epoch from now()) / v_window) * v_window);

  insert into private.rate_limit_counters as r (
    action, subject, window_sec, window_started_at, count
  )
  values (btrim(p_action), v_subject, v_window, v_bucket, 1)
  on conflict (action, subject, window_sec, window_started_at)
    do update set count = r.count + 1
  returning count into v_count;

  if v_count = 1 then
    delete from private.rate_limit_counters
     where subject = v_subject
       and window_started_at < now() - interval '2 days';
  end if;

  if v_count > v_limit then
    raise exception 'RATE_LIMITED' using errcode = '42501';
  end if;
end;
$$;
revoke all on function private.enforce_rate_limit(text, integer, integer, text) from public;
grant execute on function private.enforce_rate_limit(text, integer, integer, text)
  to authenticated, service_role;

create or replace function private.rate_limit_reset(p_action text default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_deleted integer;
begin
  if not private.is_admin() then
    raise exception 'ADMIN_REQUIRED' using errcode = '42501';
  end if;

  delete from private.rate_limit_counters
   where p_action is null or action = btrim(p_action);
  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;
revoke all on function private.rate_limit_reset(text) from public;
grant execute on function private.rate_limit_reset(text) to authenticated, service_role;

create or replace function public.rate_limit_reset(p_action text default null)
returns integer
language sql
security invoker
set search_path = ''
as $$
  select private.rate_limit_reset(p_action);
$$;
revoke all on function public.rate_limit_reset(text) from public, anon;
grant execute on function public.rate_limit_reset(text) to authenticated;

-- -----------------------------------------------------------------------------
-- 16.2 حدّ المعدّل على المسارات الحسّاسة (أغلفة plpgsql بدل SQL)
-- -----------------------------------------------------------------------------
create or replace function public.submit_practice_attempt(
  p_practice_id text,
  p_choice_ids text[],
  p_student_answer text,
  p_idempotency_key uuid
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
begin
  perform private.enforce_rate_limit('submit_practice_attempt', 60, 300);
  return private.submit_practice_attempt(
    p_practice_id, p_choice_ids, p_student_answer, p_idempotency_key
  );
end;
$$;
revoke all on function public.submit_practice_attempt(text, text[], text, uuid) from public, anon;
grant execute on function public.submit_practice_attempt(text, text[], text, uuid) to authenticated;

create or replace function public.assess_practice_attempt(
  p_attempt_id uuid,
  p_assessment public.self_assessment
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
begin
  perform private.enforce_rate_limit('assess_attempt', 240, 3600);
  return private.assess_practice_attempt(p_attempt_id, p_assessment);
end;
$$;
revoke all on function public.assess_practice_attempt(uuid, public.self_assessment) from public, anon;
grant execute on function public.assess_practice_attempt(uuid, public.self_assessment) to authenticated;

create or replace function public.record_exam_attempt(
  p_sub_question_id text,
  p_student_answer text,
  p_idempotency_key uuid
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
begin
  perform private.enforce_rate_limit('record_exam_attempt', 40, 300);
  return private.record_exam_attempt(p_sub_question_id, p_student_answer, p_idempotency_key);
end;
$$;
revoke all on function public.record_exam_attempt(text, text, uuid) from public, anon;
grant execute on function public.record_exam_attempt(text, text, uuid) to authenticated;

create or replace function public.assess_exam_attempt(
  p_attempt_id uuid,
  p_assessment public.self_assessment
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
begin
  perform private.enforce_rate_limit('assess_attempt', 240, 3600);
  return private.assess_exam_attempt(p_attempt_id, p_assessment);
end;
$$;
revoke all on function public.assess_exam_attempt(uuid, public.self_assessment) from public, anon;
grant execute on function public.assess_exam_attempt(uuid, public.self_assessment) to authenticated;

create or replace function public.reveal_exam_model_answer(p_attempt_id uuid)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
begin
  perform private.enforce_rate_limit('reveal_model_answer', 240, 3600);
  return private.reveal_exam_model_answer(p_attempt_id);
end;
$$;
revoke all on function public.reveal_exam_model_answer(uuid) from public, anon;
grant execute on function public.reveal_exam_model_answer(uuid) to authenticated;

create or replace function public.redeem_voucher(p_code_hash text, p_ip_hash text default null)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
begin
  perform private.enforce_rate_limit('redeem_voucher', 10, 900);
  return private.redeem_voucher(p_code_hash, p_ip_hash);
end;
$$;
revoke all on function public.redeem_voucher(text, text) from public, anon;
grant execute on function public.redeem_voucher(text, text) to authenticated;

create or replace function public.submit_payment_receipt(
  p_order_id uuid,
  p_receipt_path text,
  p_receipt_mime text default null,
  p_transaction_ref text default null,
  p_transaction_at timestamptz default null,
  p_receipt_sha256 text default null
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
begin
  perform private.enforce_rate_limit('submit_payment_receipt', 8, 3600);
  return private.submit_payment_receipt(
    p_order_id, p_receipt_path, p_receipt_mime, p_transaction_ref, p_transaction_at,
    p_receipt_sha256
  );
end;
$$;
revoke all on function public.submit_payment_receipt(uuid, text, text, text, timestamptz, text)
  from public, anon;
grant execute on function public.submit_payment_receipt(uuid, text, text, text, timestamptz, text)
  to authenticated;

-- -----------------------------------------------------------------------------
-- 16.3 الإبلاغ عن محتوى: RPC مُحدّ المعدّل بدل الإدراج المباشر من المتصفّح
-- -----------------------------------------------------------------------------
create or replace function private.record_content_report(
  p_unit_id text,
  p_tab public.unit_tab,
  p_item_id text,
  p_kind public.report_kind,
  p_message text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED' using errcode = '42501';
  end if;
  perform private.enforce_rate_limit('record_content_report', 10, 3600);

  insert into public.content_reports (user_id, unit_id, tab, item_id, kind, message)
  values (
    v_uid,
    nullif(btrim(coalesce(p_unit_id, '')), ''),
    p_tab,
    nullif(btrim(coalesce(p_item_id, '')), ''),
    p_kind,
    btrim(p_message)
  )
  returning id into v_id;

  return jsonb_build_object('report_id', v_id);
end;
$$;
revoke all on function private.record_content_report(text, public.unit_tab, text, public.report_kind, text)
  from public;
grant execute on function private.record_content_report(
  text, public.unit_tab, text, public.report_kind, text
) to authenticated;

create or replace function public.record_content_report(
  p_unit_id text,
  p_tab public.unit_tab,
  p_item_id text,
  p_kind public.report_kind,
  p_message text
)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.record_content_report(p_unit_id, p_tab, p_item_id, p_kind, p_message);
$$;
revoke all on function public.record_content_report(text, public.unit_tab, text, public.report_kind, text)
  from public, anon;
grant execute on function public.record_content_report(
  text, public.unit_tab, text, public.report_kind, text
) to authenticated;

-- -----------------------------------------------------------------------------
-- 16.4 FSRS: الحساب في الخادم، والدالة الإدارية لخدمة فقط
-- -----------------------------------------------------------------------------
create or replace function private.record_fsrs_review_admin(
  p_user_id uuid,
  p_card_id text,
  p_rating text,
  p_review_event_id uuid,
  p_previous_state jsonb,
  p_next_state jsonb,
  p_due_at timestamptz,
  p_log jsonb,
  p_model_version text,
  p_new_card_limit integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_season uuid := private.current_season_id();
  v_unit text;
  v_inserted uuid;
  v_previous jsonb;
  v_due timestamptz;
  v_is_new boolean;
  v_seen_today integer;
begin
  if p_rating not in ('again', 'hard', 'good', 'easy') then
    raise exception 'INVALID_RATING' using errcode = '22023';
  end if;
  if p_user_id is null or v_season is null then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;

  select f.unit_id into v_unit
  from public.flashcards f
  where f.id = p_card_id and not f.is_deleted;

  if v_unit is null then
    raise exception 'CARD_NOT_FOUND' using errcode = 'P0001';
  end if;

  -- حصة البطاقات الجديدة تُفرَض هنا (لا في المتصفّح).
  select not exists (
    select 1 from public.user_card_states s
    where s.user_id = p_user_id and s.season_id = v_season and s.card_id = p_card_id
  ) into v_is_new;

  if v_is_new then
    select count(*) into v_seen_today
    from public.user_card_states s
    where s.user_id = p_user_id
      and s.season_id = v_season
      and s.introduced_on = (current_date at time zone 'utc')::date
      and s.unit_id = v_unit;
    if v_seen_today >= coalesce(p_new_card_limit, 12) then
      raise exception 'NEW_CARD_LIMIT_REACHED' using errcode = '42501';
    end if;
  end if;

  insert into public.fsrs_review_logs (
    user_id, season_id, card_id, review_event_id, rating, previous_state, next_state,
    model_version, reviewed_at
  )
  values (
    p_user_id, v_season, p_card_id, p_review_event_id, p_rating, p_previous_state,
    p_next_state, p_model_version, coalesce(p_due_at, now())
  )
  on conflict (user_id, review_event_id) do nothing
  returning id into v_inserted;

  if v_inserted is null then
    select s.due_at into v_due
    from public.user_card_states s
    where s.user_id = p_user_id and s.season_id = v_season and s.card_id = p_card_id;
    return jsonb_build_object('recorded', false, 'due_at', v_due, 'duplicate', true);
  end if;

  -- to_jsonb إلزامي: إسناد قيمة card_state (تعداد) إلى متغير jsonb تفشل عند
  -- التنفيذ لا عند الإنشاء (42846: لا تحويل من enum إلى jsonb).
  select to_jsonb(s) into v_previous
  from public.user_card_states s
  where s.user_id = p_user_id and s.season_id = v_season and s.card_id = p_card_id;

  update public.fsrs_review_logs
     set previous_state = v_previous
   where id = v_inserted;

  insert into public.user_card_states (
    user_id, season_id, card_id, unit_id, state, due_at, last_review_at, reps, lapses,
    stability, difficulty, fsrs_model_version, introduced_on
  )
  values (
    p_user_id, v_season, p_card_id, v_unit, p_next_state, p_due_at, now(),
    coalesce((p_log ->> 'reps')::int, coalesce((v_previous ->> 'reps')::int, 0) + 1),
    coalesce((p_log ->> 'lapses')::int, coalesce((v_previous ->> 'lapses')::int, 0)),
    coalesce((p_log ->> 'stability')::float, 0),
    coalesce((p_log ->> 'difficulty')::float, 0),
    p_model_version,
    (current_date at time zone 'utc')::date
  )
  on conflict (user_id, season_id, card_id) do update set
    state = excluded.state,
    due_at = excluded.due_at,
    last_review_at = excluded.last_review_at,
    reps = excluded.reps,
    lapses = excluded.lapses,
    stability = excluded.stability,
    difficulty = excluded.difficulty,
    fsrs_model_version = excluded.fsrs_model_version,
    introduced_on = coalesce(public.user_card_states.introduced_on, excluded.introduced_on),
    updated_at = now();

  perform private.touch_unit_progress(v_unit, 'review'::public.unit_tab, p_card_id);

  return jsonb_build_object('recorded', true, 'due_at', p_due_at, 'review_log_id', v_inserted);
end;
$$;
revoke all on function private.record_fsrs_review_admin(
  uuid, text, text, uuid, jsonb, jsonb, timestamptz, jsonb, text, integer
) from public;
grant execute on function private.record_fsrs_review_admin(
  uuid, text, text, uuid, jsonb, jsonb, timestamptz, jsonb, text, integer
) to service_role;

create or replace function public.record_fsrs_review_admin(
  p_user_id uuid,
  p_card_id text,
  p_rating text,
  p_review_event_id uuid,
  p_previous_state jsonb,
  p_next_state jsonb,
  p_due_at timestamptz,
  p_log jsonb,
  p_model_version text,
  p_new_card_limit integer
)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.record_fsrs_review_admin(
    p_user_id, p_card_id, p_rating, p_review_event_id, p_previous_state, p_next_state,
    p_due_at, p_log, p_model_version, p_new_card_limit
  );
$$;
revoke all on function public.record_fsrs_review_admin(
  uuid, text, text, uuid, jsonb, jsonb, timestamptz, jsonb, text, integer
) from public, anon, authenticated;
grant execute on function public.record_fsrs_review_admin(
  uuid, text, text, uuid, jsonb, jsonb, timestamptz, jsonb, text, integer
) to service_role;

-- المسار القديم الذي كان يقبل حالة FSRS من المتصفّح يُغلق: الواجهة الجديدة
-- تستدعي record_fsrs_review_admin عبر عميل service_role بعد حساب ts-fsrs.
revoke all on function public.record_fsrs_review(text, text, uuid, jsonb, timestamptz, jsonb, text)
  from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 16.5 app_settings: لا تسريب لإعدادات الإدارة
-- -----------------------------------------------------------------------------
drop policy if exists app_settings_select on public.app_settings;
drop policy if exists app_settings_read on public.app_settings;

create policy app_settings_public_select on public.app_settings
  for select to anon, authenticated
  using (key in ('payment', 'brand'));

create policy app_settings_admin_select on public.app_settings
  for select to authenticated
  using (private.is_admin());

-- -----------------------------------------------------------------------------
-- 16.6 وصول الوحدة يشترط جهازاً نشطاً مطابقاً للجلسة
-- -----------------------------------------------------------------------------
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
      and private.current_device_ok()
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

-- -----------------------------------------------------------------------------
-- 16.7 المسار القديم لتسجيل محاولة الامتحان لم يعد يقبل سجلاً بلا إجابة
-- -----------------------------------------------------------------------------
create or replace function public.record_exam_attempt(
  p_sub_question_id text,
  p_student_answer text,
  p_idempotency_key uuid
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if nullif(btrim(coalesce(p_student_answer, '')), '') is null then
    raise exception 'ANSWER_REQUIRED' using errcode = 'P0001';
  end if;
  perform private.enforce_rate_limit('record_exam_attempt', 40, 300);
  return private.record_exam_attempt(p_sub_question_id, p_student_answer, p_idempotency_key);
end;
$$;
revoke all on function public.record_exam_attempt(text, text, uuid) from public, anon;
grant execute on function public.record_exam_attempt(text, text, uuid) to authenticated;
