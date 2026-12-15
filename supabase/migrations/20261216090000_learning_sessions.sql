-- =============================================================================
-- 15 — جلسات التعلّم المُتحكَّم بها من الخادم (المرحلة 3 / دفعة ب)
-- docs/PHASE2_ARCHITECTURE_AR.md §3
--
-- الهدف: إنهاء «بنك الأسئلة» الذي يختاره المتعلّم. الجلسة تُنشأ من الخادم،
-- بترتيب مجمّد عند الإنشاء، سؤال واحد في كل مرة، بلا مفاتيح إجابة قبل الإرسال.
--
-- ملاحظة ترتيب: هذه الدوال تستدعي private.enforce_rate_limit المعرّفة في
-- الهجرة 16؛ PL/pgSQL يحلّ الأسماء عند التنفيذ، فلا خطأ عند الإنشاء. تُطبَّق
-- 15 و16 و17 معاً في نفس الإصدار.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 15.1 الأنواع
-- -----------------------------------------------------------------------------
do $$ begin
  create type public.session_mode as enum ('understanding', 'practice', 'exam');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.session_stage as enum (
    'understand', 'memorize', 'recall', 'answer', 'master'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.session_status as enum ('active', 'completed', 'abandoned', 'expired');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.session_item_type as enum ('practice', 'exam_sub');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.session_outcome as enum (
    'pending', 'correct', 'incorrect', 'not_scored', 'self_assessed', 'skipped'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.guidance_level as enum ('guided', 'semi_guided', 'independent');
exception when duplicate_object then null; end $$;

-- -----------------------------------------------------------------------------
-- 15.2 الجداول
-- -----------------------------------------------------------------------------
create table if not exists public.learning_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  season_id uuid not null references public.seasons (id) on delete cascade,
  unit_id text not null references public.units (id) on delete cascade,
  section_id text references public.unit_sections (id) on delete set null,
  mode public.session_mode not null,
  stage public.session_stage,
  status public.session_status not null default 'active',
  cursor integer not null default 0,
  total integer not null default 0,
  policy jsonb not null default '{}'::jsonb,
  started_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz,
  expires_at timestamptz not null default (now() + interval '90 minutes'),
  constraint learning_sessions_cursor_range check (cursor >= 0 and cursor <= greatest(total, 1)),
  constraint learning_sessions_total_range check (total >= 0 and total <= 40)
);

create table if not exists public.learning_session_items (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.learning_sessions (id) on delete cascade,
  ordinal integer not null,
  item_type public.session_item_type not null,
  item_id text not null,
  unit_id text not null references public.units (id) on delete cascade,
  section_id text,
  stage public.session_stage not null default 'answer',
  guidance public.guidance_level not null default 'guided',
  served_at timestamptz,
  submitted_at timestamptz,
  attempt_id uuid,
  outcome public.session_outcome not null default 'pending',
  constraint learning_session_items_ordinal_range check (ordinal >= 0),
  constraint learning_session_items_unique_ordinal unique (session_id, ordinal)
);

alter table public.practice_attempts
  add column if not exists session_id uuid
  references public.learning_sessions (id) on delete set null;
alter table public.exam_attempts
  add column if not exists session_id uuid
  references public.learning_sessions (id) on delete set null;
alter table public.exam_attempts
  add column if not exists confirmed_on_paper boolean not null default false;
alter table public.registered_devices
  add column if not exists auth_session_id text;

create index if not exists learning_sessions_user_idx
  on public.learning_sessions (user_id, status, updated_at desc);
create index if not exists learning_sessions_unit_idx
  on public.learning_sessions (unit_id, mode, status);
create index if not exists learning_sessions_expiry_idx
  on public.learning_sessions (status, expires_at) where status = 'active';
create index if not exists learning_session_items_lookup_idx
  on public.learning_session_items (session_id, ordinal);
create index if not exists learning_session_items_item_idx
  on public.learning_session_items (item_type, item_id);
create index if not exists practice_attempts_session_idx
  on public.practice_attempts (session_id) where session_id is not null;
create index if not exists exam_attempts_session_idx
  on public.exam_attempts (session_id) where session_id is not null;
create index if not exists registered_devices_auth_session_idx
  on public.registered_devices (auth_session_id) where auth_session_id is not null;

-- جلسة نشطة واحدة لكل (متعلّم، وحدة، نمط، مرحلة).
-- ملاحظة تنفيذ (16 ديسمبر 2026): الصيغة السابقة كانت
-- (user_id, unit_id, mode, coalesce(stage::text, 'any')) وفشل إنشاؤها على
-- PostgreSQL 17 بالخطأ 42P17: إزاحة enum إلى text مُعلَّمة STABLE لا IMMUTABLE،
-- والمُعبِّرات في الفهارس تتطلب IMMUTABLE. الدلالة محفوظة بـ NULLS NOT DISTINCT
-- (PostgreSQL 15+): المرحلة الفارغة تُعامَل كقيمة واحدة متطابقة.
create unique index if not exists learning_sessions_one_active_idx
  on public.learning_sessions (user_id, unit_id, mode, stage) nulls not distinct
  where status = 'active';

drop trigger if exists learning_sessions_updated_at on public.learning_sessions;
create trigger learning_sessions_updated_at
  before update on public.learning_sessions
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 15.3 الصفّية: الجلسات ملك صاحبها، والكتابة عبر RPC فقط
-- -----------------------------------------------------------------------------
alter table public.learning_sessions enable row level security;
alter table public.learning_session_items enable row level security;

drop policy if exists learning_sessions_owner_select on public.learning_sessions;
create policy learning_sessions_owner_select on public.learning_sessions
  for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists learning_session_items_owner_select on public.learning_session_items;
create policy learning_session_items_owner_select on public.learning_session_items
  for select to authenticated
  using (
    exists (
      select 1 from public.learning_sessions s
      where s.id = learning_session_items.session_id
        and s.user_id = (select auth.uid())
    )
  );

-- لا سياسات insert/update/delete: كل كتابة تمرّ بدوال security definer تتحقّق
-- من الملكية والجهاز والوصول إلى الوحدة.
revoke all on table public.learning_sessions from anon, authenticated;
revoke all on table public.learning_session_items from anon, authenticated;
grant select on table public.learning_sessions to authenticated;
grant select on table public.learning_session_items to authenticated;
grant all on table public.learning_sessions to service_role;
grant all on table public.learning_session_items to service_role;

-- -----------------------------------------------------------------------------
-- 15.4 أدوات مساعدة
-- -----------------------------------------------------------------------------
-- تطبيع فعلي الأوامر لمطابقة قوالب المنهجية (بلا تشكيل، بألف/ياء موحّدة).
create or replace function private.normalize_verb(p_text text)
returns text
language sql
immutable
set search_path = ''
as $$
  select nullif(
    btrim(
      regexp_replace(
        regexp_replace(
          translate(
            regexp_replace(coalesce(p_text, ''), '[ً-ْـ]', '', 'g'),
            'أإآٱى', 'ااااي'
          ),
          -- 2201B على الإنتاج (16 ديسمبر 2026): في POSIX ARE كانت \[ تنهي القوس
          -- المعقوف مبكرًا فتقع * بعده ككمٍّ بلا operand. الصيغة الصحيحة تضع ] أول
          -- العناصر و [ قبل الإغلاق، بلا شرطات مائلة داخل القوس.
          '[].,;:!?«»"()–—*+/-[]', ' ', 'g'
        ),
        '\s+', ' ', 'g'
      )
    ),
    ''
  );
$$;
revoke all on function private.normalize_verb(text) from public;
grant execute on function private.normalize_verb(text) to authenticated, service_role;

-- سياسة الجلسة من app_settings (يقرّرها المالك في لوحة الإدارة).
create or replace function private.session_policy()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select s.value from public.app_settings s where s.key = 'learning_sessions'),
    '{}'::jsonb
  );
$$;
revoke all on function private.session_policy() from public;
grant execute on function private.session_policy() to authenticated, service_role;

-- هل لهذا المستخدم جهاز مسجّل غير ملغى يطابق جلسة الرموز الحالية؟
-- الأجهزة القديمة (auth_session_id null) تبقى مقبولة حتى يسجّل المتعلّم من جديد.
create or replace function private.current_device_ok()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  with claim as (
    select nullif(
      coalesce(current_setting('request.jwt.claims', true), '')::jsonb ->> 'session_id',
      ''
    ) as sid
  )
  select exists (
    select 1
    from public.registered_devices d, claim
    where d.user_id = (select auth.uid())
      and d.revoked_at is null
      and (
        claim.sid is null
        or d.auth_session_id is null
        or d.auth_session_id = claim.sid
      )
  );
$$;
revoke all on function private.current_device_ok() from public;
grant execute on function private.current_device_ok() to authenticated, service_role;

-- خطوات المنهجية المعتمدة لأمر معيّن (تُعرض في مستوى guided فقط).
create or replace function private.methodology_steps(p_verb text, p_prompt text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with norm as (
    select private.normalize_verb(p_verb) as verb,
           private.normalize_verb(p_prompt) as head
  )
  select coalesce(jsonb_agg(elem -> 'steps' order by elem ->> 'id'), '[]'::jsonb)
  from public.app_settings s, norm, jsonb_array_elements(s.value -> 'frameworks') as elem
  where s.key = 'methodology_frameworks'
    and coalesce((elem ->> 'approved')::boolean, false)
    and private.normalize_verb(elem ->> 'command_verb') is not null
    and (
      private.normalize_verb(elem ->> 'command_verb') = norm.verb
      or (
        norm.verb is null
        and coalesce(norm.head, '') like private.normalize_verb(elem ->> 'command_verb') || '%'
      )
    );
$$;
revoke all on function private.methodology_steps(text, text) from public;
grant execute on function private.methodology_steps(text, text) to authenticated, service_role;

-- سلّم المرافقة: نسخة SQL من guidanceLevelFor في answering.ts.
create or replace function private.item_guidance(
  p_user_id uuid,
  p_item_type public.session_item_type,
  p_item_id text,
  p_has_criteria boolean
)
returns public.guidance_level
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_attempts integer := 0;
  v_correct integer := 0;
  v_independent integer := 0;
begin
  if p_item_type = 'practice' then
    select count(*),
           count(*) filter (where a.is_correct is true),
           count(*) filter (where a.self_assessment = 'precise')
      into v_attempts, v_correct, v_independent
    from public.practice_attempts a
    where a.user_id = p_user_id and a.practice_item_id = p_item_id;
  else
    select count(*),
           count(*) filter (where a.self_assessment = 'precise'),
           count(*) filter (where a.self_assessment = 'precise')
      into v_attempts, v_correct, v_independent
    from public.exam_attempts a
    where a.user_id = p_user_id and a.sub_question_id = p_item_id;
  end if;

  if not coalesce(p_has_criteria, false) then
    return 'semi_guided';
  end if;
  if v_attempts = 0 or v_correct = 0 then
    return 'guided';
  end if;
  if v_independent > 0 then
    return 'independent';
  end if;
  return 'semi_guided';
end;
$$;
revoke all on function private.item_guidance(uuid, public.session_item_type, text, boolean) from public;
grant execute on function private.item_guidance(uuid, public.session_item_type, text, boolean)
  to authenticated, service_role;

-- مرجع طبقة المعرفة (عقدة + عناصرها الرسمية) لبطاقة تحليل السؤال.
create or replace function private.knowledge_node_reference(p_node_id text, p_unit_id text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'id', kn.id,
    'title', kn.title,
    'coreSummary', kn.core_summary,
    'classification', kn.classification,
    'approvalStatus', kn.approval_status,
    'officialElements', coalesce((
      -- الترتيب داخل jsonb_agg لا على مستوى الاستعلام: استعلام جمعي بلا
      -- GROUP BY يرفض order by على عمود خارج الدوال التجميعية (42803).
      select jsonb_agg(
        jsonb_build_object(
          'id', oe.id,
          'title', oe.title,
          'verification', oe.verification
        ) order by oe.position
      )
      from unnest(coalesce(kn.official_element_refs, '{}'::text[])) as ref(id)
      join public.official_elements oe on oe.id = ref.id and oe.unit_id = kn.unit_id
    ), '[]'::jsonb)
  ))
  from public.knowledge_nodes kn
  where kn.id = p_node_id and kn.unit_id = p_unit_id and not kn.is_deleted;
$$;
revoke all on function private.knowledge_node_reference(text, text) from public;
grant execute on function private.knowledge_node_reference(text, text) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 15.5 حمولة الجلسة: سؤال واحد، بلا مفتاح إجابة قبل الإرسال
-- -----------------------------------------------------------------------------
create or replace function private.session_payload(p_session_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_session record;
  v_item record;
  v_item_json jsonb;
  v_feedback jsonb;
  v_verb text;
  v_prompt text;
  v_answered integer := 0;
  v_correct integer := 0;
  v_incorrect integer := 0;
  v_remaining integer := 0;
  v_outcomes jsonb;
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED' using errcode = '42501';
  end if;

  select * into v_session
  from public.learning_sessions
  where id = p_session_id and user_id = v_uid;

  if v_session.id is null then
    raise exception 'SESSION_NOT_FOUND' using errcode = 'P0001';
  end if;

  select count(*) filter (where i.submitted_at is not null),
         count(*) filter (where i.outcome = 'correct'),
         count(*) filter (where i.outcome = 'incorrect'),
         count(*) filter (where i.submitted_at is null),
         coalesce(
           jsonb_object_agg(i.ordinal::text, i.outcome::text)
             filter (where i.outcome <> 'pending'),
           '{}'::jsonb
         )
    into v_answered, v_correct, v_incorrect, v_remaining, v_outcomes
  from public.learning_session_items i
  where i.session_id = p_session_id;

  select * into v_item
  from public.learning_session_items
  where session_id = p_session_id and ordinal = v_session.cursor;

  if v_item.id is not null then
    if v_item.item_type = 'practice' then
      select jsonb_strip_nulls(jsonb_build_object(
        'ordinal', v_item.ordinal,
        'item_type', v_item.item_type,
        'item_id', v_item.item_id,
        'section_id', v_item.section_id,
        'stage', v_item.stage,
        'guidance', v_item.guidance,
        'answered', v_item.submitted_at is not null,
        'outcome', v_item.outcome,
        'practice', jsonb_strip_nulls(jsonb_build_object(
          'kind', p.kind,
          'skill', p.skill,
          'prompt', p.prompt,
          'selection_mode', p.selection_mode,
          'difficulty', p.difficulty,
          'source', p.source,
          'text_id', p.text_id,
          'choices', coalesce((
            select jsonb_agg(
              jsonb_build_object('id', c.choice_id, 'body', c.body) order by c.position
            )
            from public.practice_choices c
            where c.practice_id = p.id
          ), '[]'::jsonb),
          'source_text', (
            select jsonb_build_object(
              'kind', rt.kind, 'body', rt.body, 'reference', rt.reference, 'surah', rt.surah,
              'ayah', rt.ayah
            )
            from public.religious_texts rt
            where rt.id = p.text_id and not rt.is_deleted
          ),
          'references', coalesce((
            select jsonb_agg(private.knowledge_node_reference(kn.id, p.unit_id))
            from public.knowledge_nodes kn
            where kn.id = p.primary_node_id and kn.unit_id = p.unit_id and not kn.is_deleted
          ), '[]'::jsonb)
        ))
      )) into v_item_json
      from public.practice_items p
      where p.id = v_item.item_id;

      select null, p.prompt into v_verb, v_prompt
      from public.practice_items p where p.id = v_item.item_id;
    else
      select jsonb_strip_nulls(jsonb_build_object(
        'ordinal', v_item.ordinal,
        'item_type', v_item.item_type,
        'item_id', v_item.item_id,
        'section_id', v_item.section_id,
        'stage', v_item.stage,
        'guidance', v_item.guidance,
        'answered', v_item.submitted_at is not null,
        'outcome', v_item.outcome,
        'exam', jsonb_strip_nulls(jsonb_build_object(
          'question_id', q.id,
          'kind', q.kind,
          'year', q.year,
          'topic', q.topic,
          'passage', q.passage,
          'label', sq.label,
          'command_verb', sq.command_verb,
          'prompt', sq.prompt,
          'node_ids', coalesce(sq.node_ids, '{}'::text[]),
          'references', coalesce((
            select jsonb_agg(private.knowledge_node_reference(kn.id, kn.unit_id))
            from public.knowledge_nodes kn
            where kn.id = any (coalesce(sq.node_ids, '{}'::text[]))
              and kn.unit_id = q.unit_id and not kn.is_deleted
          ), '[]'::jsonb)
        ))
      )) into v_item_json
      from public.exam_sub_questions sq
      join public.exam_questions q on q.id = sq.question_id
      where sq.id = v_item.item_id;

      select sq.command_verb, sq.prompt into v_verb, v_prompt
      from public.exam_sub_questions sq where sq.id = v_item.item_id;
    end if;

    if v_item_json is null then
      raise exception 'QUESTION_NOT_FOUND' using errcode = 'P0001';
    end if;

    -- خطوات المنهجية في المرافقة الكاملة فقط؛ الإجابة النموذجية تُكشف بدالة
    -- مستقلة بعد الإرسال (SEC-04).
    if v_item.guidance = 'guided' and v_item.submitted_at is null then
      v_item_json := v_item_json
        || jsonb_build_object('methodology_steps', private.methodology_steps(v_verb, v_prompt));
    end if;

    if v_item.submitted_at is not null and v_item.attempt_id is not null then
      if v_item.item_type = 'practice' then
        select jsonb_build_object(
          'attempt_id', a.id,
          'selected_choice_ids', coalesce(a.selected_choice_ids, '{}'::text[]),
          'student_answer', a.student_answer,
          'is_correct', a.is_correct,
          'self_assessment', a.self_assessment,
          'revealed', a.model_answer_revealed_at is not null
        ) into v_feedback
        from public.practice_attempts a where a.id = v_item.attempt_id;
      else
        select jsonb_build_object(
          'attempt_id', a.id,
          'student_answer', a.student_answer,
          'self_assessment', a.self_assessment,
          'confirmed_on_paper', a.confirmed_on_paper,
          'revealed', a.model_answer_revealed_at is not null
        ) into v_feedback
        from public.exam_attempts a where a.id = v_item.attempt_id;
      end if;
      if v_feedback is not null then
        v_item_json := v_item_json || jsonb_build_object('feedback', v_feedback);
      end if;
    end if;
  end if;

  return jsonb_build_object(
    'session', jsonb_strip_nulls(jsonb_build_object(
      'id', v_session.id,
      'unit_id', v_session.unit_id,
      'section_id', v_session.section_id,
      'mode', v_session.mode,
      'stage', v_session.stage,
      'status', v_session.status,
      'cursor', v_session.cursor,
      'total', v_session.total,
      'policy', v_session.policy,
      'started_at', v_session.started_at,
      'expires_at', v_session.expires_at,
      'completed_at', v_session.completed_at
    )),
    'item', v_item_json,
    'stats', jsonb_build_object(
      'answered', v_answered,
      'correct', v_correct,
      'incorrect', v_incorrect,
      'remaining', v_remaining
    ),
    'outcomes', coalesce(v_outcomes, '{}'::jsonb)
  );
end;
$$;
revoke all on function private.session_payload(uuid) from public;
grant execute on function private.session_payload(uuid) to authenticated, service_role;

create or replace function public.session_payload(p_session_id uuid)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select private.session_payload(p_session_id);
$$;
revoke all on function public.session_payload(uuid) from public, anon;
grant execute on function public.session_payload(uuid) to authenticated;

create or replace function public.current_device_ok()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select private.current_device_ok();
$$;
revoke all on function public.current_device_ok() from public, anon;
grant execute on function public.current_device_ok() to authenticated;

-- -----------------------------------------------------------------------------
-- 15.6 بدء الجلسة: الخادم يختار المحتوى وجمّد الترتيب
-- -----------------------------------------------------------------------------
create or replace function private.start_learning_session(
  p_unit_id text,
  p_mode public.session_mode,
  p_stage public.session_stage default null,
  p_section_id text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_season uuid := private.current_season_id();
  v_policy jsonb;
  v_size integer;
  v_ttl integer;
  v_max_run integer;
  v_recent_hours integer;
  v_session_id uuid;
  v_total integer := 0;
  v_stage public.session_stage;
  v_section text := nullif(btrim(coalesce(p_section_id, '')), '');
  v_kind public.practice_kind;
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED' using errcode = '42501';
  end if;
  if v_season is null then
    raise exception 'NO_ACTIVE_SEASON' using errcode = 'P0001';
  end if;
  if not private.current_device_ok() then
    raise exception 'DEVICE_NOT_REGISTERED' using errcode = '42501';
  end if;
  if not private.can_access_unit(p_unit_id) then
    raise exception 'UNIT_LOCKED' using errcode = '42501';
  end if;

  perform private.enforce_rate_limit('start_session', 40, 300);

  update public.learning_sessions
     set status = 'expired'
   where user_id = v_uid
     and status = 'active'
     and expires_at < now();

  v_policy := private.session_policy();
  v_size := least(greatest(coalesce(nullif(v_policy ->> 'size', '')::int, 10), 3), 20);
  v_ttl := least(greatest(coalesce(nullif(v_policy ->> 'ttl_minutes', '')::int, 90), 10), 720);
  v_max_run := least(
    greatest(coalesce(nullif(v_policy ->> 'max_consecutive_from_section', '')::int, 2), 1), 5
  );
  v_recent_hours := least(
    greatest(coalesce(nullif(v_policy ->> 'recent_exclusion_hours', '')::int, 24), 0), 168
  );
  v_stage := coalesce(
    p_stage,
    case p_mode when 'understanding' then 'understand'::public.session_stage
                when 'exam' then 'master'::public.session_stage
                else 'answer'::public.session_stage end
  );
  v_kind := case p_mode when 'understanding' then 'comprehension'::public.practice_kind
                        else 'practice'::public.practice_kind end;

  -- استئناف الجلسة النشطة بدل إنشاء جلسة موازية.
  select id into v_session_id
  from public.learning_sessions
  where user_id = v_uid
    and unit_id = p_unit_id
    and mode = p_mode
    and status = 'active'
    and stage is not distinct from v_stage
    and section_id is not distinct from v_section
  order by started_at desc
  limit 1;

  if v_session_id is not null then
    return private.session_payload(v_session_id) || jsonb_build_object('resumed', true);
  end if;

  insert into public.learning_sessions (
    user_id, season_id, unit_id, section_id, mode, stage, policy, expires_at
  )
  values (
    v_uid, v_season, p_unit_id, v_section, p_mode, v_stage,
    jsonb_build_object(
      'size', v_size,
      'ttl_minutes', v_ttl,
      'max_consecutive_from_section', v_max_run
    ),
    now() + make_interval(mins => v_ttl)
  )
  returning id into v_session_id;

  if p_mode = 'exam' then
    insert into public.learning_session_items (
      session_id, ordinal, item_type, item_id, unit_id, section_id, stage, guidance
    )
    select v_session_id,
           row_number() over () - 1,
           'exam_sub',
           pool.id,
           pool.unit_id,
           nullif(pool.section_id, ''),
           v_stage,
           private.item_guidance(v_uid, 'exam_sub', pool.id, pool.has_criteria)
    from (
      select candidate.id,
             candidate.unit_id,
             candidate.section_id,
             candidate.has_criteria,
             row_number() over (
               partition by candidate.section_id
               order by candidate.q_position, candidate.sq_position, candidate.id
             ) as within_section
      from (
        select sq.id,
               q.unit_id,
               coalesce(kn.section_id, '') as section_id,
               cardinality(coalesce(m.self_check_criteria, '{}'::text[])) > 0 as has_criteria,
               q.position as q_position,
               sq.position as sq_position
        from public.exam_sub_questions sq
        join public.exam_questions q on q.id = sq.question_id
        join public.exam_model_answers m on m.sub_question_id = sq.id
        left join public.knowledge_nodes kn on kn.id = (sq.node_ids)[1]
        where q.unit_id = p_unit_id
          and q.status = 'published'
          and not q.is_deleted
          and not sq.is_deleted
          and nullif(btrim(coalesce(m.model_answer, '')), '') is not null
          and (v_section is null or coalesce(kn.section_id, '') = v_section)
          and not exists (
            select 1 from public.exam_attempts a
            where a.user_id = v_uid
              and a.sub_question_id = sq.id
              and a.attempted_at > now() - make_interval(hours => v_recent_hours)
          )
      ) candidate
    ) pool
    order by pool.within_section, pool.section_id, pool.id
    limit v_size;
  else
    insert into public.learning_session_items (
      session_id, ordinal, item_type, item_id, unit_id, section_id, stage, guidance
    )
    select v_session_id,
           row_number() over () - 1,
           'practice',
           pool.id,
           pool.unit_id,
           nullif(pool.section_id, ''),
           v_stage,
           private.item_guidance(v_uid, 'practice', pool.id, pool.has_criteria)
    from (
      select candidate.id,
             candidate.unit_id,
             candidate.section_id,
             candidate.has_criteria,
             row_number() over (
               partition by candidate.section_id
               order by candidate.difficulty, candidate.position, candidate.id
             ) as within_section
      from (
        select p.id,
               p.unit_id,
               coalesce(kn.section_id, '') as section_id,
               cardinality(coalesce(k.self_check_criteria, '{}'::text[])) > 0 as has_criteria,
               p.difficulty,
               p.position
        from public.practice_items p
        join public.practice_answer_keys k on k.practice_id = p.id
        left join public.knowledge_nodes kn on kn.id = p.primary_node_id
        where p.unit_id = p_unit_id
          and p.kind = v_kind
          and p.status = 'published'
          and not p.is_deleted
          and (
            (p.selection_mode = 'open'
             and nullif(btrim(coalesce(k.model_answer, '')), '') is not null)
            or (p.selection_mode <> 'open'
                and cardinality(coalesce(k.correct_choice_ids, '{}'::text[])) > 0)
          )
          and (v_section is null or coalesce(kn.section_id, '') = v_section)
          and not exists (
            select 1 from public.practice_attempts a
            where a.user_id = v_uid
              and a.practice_item_id = p.id
              and a.created_at > now() - make_interval(hours => v_recent_hours)
          )
      ) candidate
    ) pool
    order by pool.within_section, pool.section_id, pool.id
    limit v_size;
  end if;

  get diagnostics v_total = row_count;

  if v_total = 0 then
    delete from public.learning_sessions where id = v_session_id;
    raise exception 'CONTENT_GAP' using errcode = 'P0001';
  end if;

  update public.learning_sessions
     set total = v_total
   where id = v_session_id;

  update public.learning_session_items
     set served_at = now()
   where session_id = v_session_id and ordinal = 0;

  return private.session_payload(v_session_id) || jsonb_build_object('resumed', false);
end;
$$;
revoke all on function private.start_learning_session(text, public.session_mode, public.session_stage, text) from public;
grant execute on function private.start_learning_session(text, public.session_mode, public.session_stage, text)
  to authenticated;

create or replace function public.start_learning_session(
  p_unit_id text,
  p_mode public.session_mode,
  p_stage public.session_stage default null,
  p_section_id text default null
)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.start_learning_session(p_unit_id, p_mode, p_stage, p_section_id);
$$;
revoke all on function public.start_learning_session(text, public.session_mode, public.session_stage, text)
  from public, anon;
grant execute on function public.start_learning_session(text, public.session_mode, public.session_stage, text)
  to authenticated;

-- -----------------------------------------------------------------------------
-- 15.7 التقدّم داخل الجلسة (تخطٍّ أو انتهاء)
-- -----------------------------------------------------------------------------
create or replace function private.session_guard(p_session_id uuid, for_update boolean default false)
returns public.learning_sessions
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_session public.learning_sessions;
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED' using errcode = '42501';
  end if;

  if for_update then
    select * into v_session
    from public.learning_sessions
    where id = p_session_id and user_id = v_uid
    for update;
  else
    select * into v_session
    from public.learning_sessions
    where id = p_session_id and user_id = v_uid;
  end if;

  if v_session.id is null then
    raise exception 'SESSION_NOT_FOUND' using errcode = 'P0001';
  end if;
  if v_session.status <> 'active' then
    raise exception 'SESSION_ALREADY_CLOSED' using errcode = '42501';
  end if;
  if v_session.expires_at < now() then
    update public.learning_sessions
       set status = 'expired', completed_at = now()
     where id = p_session_id;
    raise exception 'SESSION_EXPIRED' using errcode = '42501';
  end if;

  return v_session;
end;
$$;
revoke all on function private.session_guard(uuid, boolean) from public;
grant execute on function private.session_guard(uuid, boolean) to authenticated;

create or replace function private.session_advance(p_session public.learning_sessions)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_next integer := p_session.cursor + 1;
begin
  if v_next >= p_session.total then
    update public.learning_sessions
       set status = 'completed',
           completed_at = now(),
           cursor = greatest(p_session.total - 1, 0)
     where id = p_session.id;
  else
    update public.learning_sessions
       set cursor = v_next,
           expires_at = greatest(
             expires_at,
             now() + make_interval(mins => coalesce(nullif(policy ->> 'ttl_minutes', '')::int, 90))
           )
     where id = p_session.id;
    update public.learning_session_items
       set served_at = coalesce(served_at, now())
     where session_id = p_session.id and ordinal = v_next;
  end if;
end;
$$;
revoke all on function private.session_advance(public.learning_sessions) from public;
grant execute on function private.session_advance(public.learning_sessions) to authenticated;

create or replace function private.advance_learning_session(
  p_session_id uuid,
  p_outcome public.session_outcome default 'skipped'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session public.learning_sessions;
begin
  v_session := private.session_guard(p_session_id, true);

  update public.learning_session_items
     set outcome = case
           when submitted_at is null then coalesce(p_outcome, 'skipped')::public.session_outcome
           else outcome end,
         served_at = coalesce(served_at, now())
   where session_id = p_session_id and ordinal = v_session.cursor;

  perform private.session_advance(v_session);
  return private.session_payload(p_session_id);
end;
$$;
revoke all on function private.advance_learning_session(uuid, public.session_outcome) from public;
grant execute on function private.advance_learning_session(uuid, public.session_outcome) to authenticated;

create or replace function public.advance_learning_session(
  p_session_id uuid,
  p_outcome public.session_outcome default 'skipped'
)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.advance_learning_session(p_session_id, p_outcome);
$$;
revoke all on function public.advance_learning_session(uuid, public.session_outcome) from public, anon;
grant execute on function public.advance_learning_session(uuid, public.session_outcome) to authenticated;

create or replace function private.close_learning_session(
  p_session_id uuid,
  p_status public.session_status default 'abandoned'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session public.learning_sessions;
begin
  v_session := private.session_guard(p_session_id, true);

  update public.learning_sessions
     set status = case when p_status in ('completed', 'abandoned', 'expired')
                       then p_status else 'abandoned'::public.session_status end,
         completed_at = now(),
         cursor = greatest(total - 1, 0)
   where id = p_session_id;

  return private.session_payload(p_session_id);
end;
$$;
revoke all on function private.close_learning_session(uuid, public.session_status) from public;
grant execute on function private.close_learning_session(uuid, public.session_status) to authenticated;

create or replace function public.close_learning_session(
  p_session_id uuid,
  p_status public.session_status default 'abandoned'
)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.close_learning_session(p_session_id, p_status);
$$;
revoke all on function public.close_learning_session(uuid, public.session_status) from public, anon;
grant execute on function public.close_learning_session(uuid, public.session_status) to authenticated;

-- -----------------------------------------------------------------------------
-- 15.8 إرسال إجابة تدريب داخل الجلسة
-- -----------------------------------------------------------------------------
create or replace function private.submit_session_practice_answer(
  p_session_id uuid,
  p_item_id text,
  p_selected_choice_ids text[],
  p_student_answer text,
  p_idempotency_key uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session public.learning_sessions;
  v_uid uuid := (select auth.uid());
  v_season uuid;
  v_item record;
  v_unit text;
  v_mode text;
  v_correct text[];
  v_model_answer text;
  v_criteria text[];
  v_explanation text;
  v_selected text[] := coalesce(p_selected_choice_ids, '{}'::text[]);
  v_is_correct boolean;
  v_attempt_id uuid;
begin
  v_session := private.session_guard(p_session_id, true);
  perform private.enforce_rate_limit('session_submit', 60, 300);

  select * into v_item
  from public.learning_session_items
  where session_id = p_session_id
    and ordinal = v_session.cursor
    and item_id = p_item_id
    and item_type = 'practice'
  for update;

  if v_item.id is null then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;
  if v_item.submitted_at is not null then
    raise exception 'ITEM_ALREADY_ANSWERED' using errcode = '42501';
  end if;

  select p.unit_id, p.selection_mode into v_unit, v_mode
  from public.practice_items p
  where p.id = p_item_id and not p.is_deleted
    and (p.status = 'published' or private.is_owner_account());

  if v_unit is null then
    raise exception 'QUESTION_NOT_FOUND' using errcode = 'P0001';
  end if;

  select k.correct_choice_ids, k.model_answer, k.self_check_criteria, k.explanation
    into v_correct, v_model_answer, v_criteria, v_explanation
  from public.practice_answer_keys k
  where k.practice_id = p_item_id;

  if not found then
    raise exception 'ANSWER_KEY_MISSING' using errcode = 'P0001';
  end if;

  if v_mode = 'open' then
    if nullif(btrim(coalesce(p_student_answer, '')), '') is null then
      raise exception 'ANSWER_REQUIRED' using errcode = 'P0001';
    end if;
    if nullif(btrim(coalesce(v_model_answer, '')), '') is null then
      raise exception 'MODEL_ANSWER_MISSING' using errcode = 'P0001';
    end if;
    if cardinality(v_selected) > 0 then
      raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
    end if;
    v_is_correct := null;
  else
    if cardinality(coalesce(v_correct, '{}'::text[])) = 0 then
      raise exception 'ANSWER_KEY_MISSING' using errcode = 'P0001';
    end if;
    if cardinality(v_selected) = 0
       or cardinality(v_selected) <> (
         select count(distinct choice_id) from unnest(v_selected) as choice_id
       ) then
      raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
    end if;
    if exists (
      select 1 from unnest(v_selected) as submitted(choice_id)
      where not exists (
        select 1 from public.practice_choices c
        where c.practice_id = p_item_id and c.choice_id = submitted.choice_id
      )
    ) then
      raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
    end if;
    v_is_correct := cardinality(v_correct) = cardinality(v_selected)
      and v_correct <@ v_selected and v_selected <@ v_correct;
  end if;

  v_season := v_session.season_id;

  insert into public.practice_attempts (
    user_id, season_id, practice_item_id, unit_id, session_id, selected_choice_ids,
    student_answer, is_correct, model_answer_revealed_at, idempotency_key
  )
  values (
    v_uid, v_season, p_item_id, v_unit, p_session_id, v_selected,
    nullif(btrim(coalesce(p_student_answer, '')), ''), v_is_correct, now(), p_idempotency_key
  )
  on conflict (user_id, idempotency_key) do nothing
  returning id into v_attempt_id;

  if v_attempt_id is null then
    select a.id into v_attempt_id
    from public.practice_attempts a
    where a.user_id = v_uid and a.idempotency_key = p_idempotency_key;
  end if;

  update public.learning_session_items
     set submitted_at = now(),
         attempt_id = v_attempt_id,
         outcome = case
           when v_mode = 'open' then 'not_scored'::public.session_outcome
           when v_is_correct then 'correct'::public.session_outcome
           else 'incorrect'::public.session_outcome end
   where id = v_item.id;

  perform private.touch_unit_progress(v_unit, 'practice'::public.unit_tab, p_item_id);
  perform private.session_advance(v_session);

  return jsonb_build_object(
      'already_submitted', false,
      'attempt_id', v_attempt_id,
      'is_correct', v_is_correct,
      'correct_choice_ids', coalesce(v_correct, '{}'::text[]),
      'model_answer', v_model_answer,
      'self_check_criteria', coalesce(v_criteria, '{}'::text[]),
      'explanation', v_explanation
    )
    || jsonb_build_object('payload', private.session_payload(p_session_id));
end;
$$;
revoke all on function private.submit_session_practice_answer(uuid, text, text[], text, uuid) from public;
grant execute on function private.submit_session_practice_answer(uuid, text, text[], text, uuid)
  to authenticated;

create or replace function public.submit_session_practice_answer(
  p_session_id uuid,
  p_item_id text,
  p_selected_choice_ids text[],
  p_student_answer text,
  p_idempotency_key uuid
)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.submit_session_practice_answer(
    p_session_id, p_item_id, p_selected_choice_ids, p_student_answer, p_idempotency_key
  );
$$;
revoke all on function public.submit_session_practice_answer(uuid, text, text[], text, uuid)
  from public, anon;
grant execute on function public.submit_session_practice_answer(uuid, text, text[], text, uuid)
  to authenticated;

-- -----------------------------------------------------------------------------
-- 15.9 إرسال فرع سؤال امتحان: الورقة أولاً ثم التأكيد
-- -----------------------------------------------------------------------------
create or replace function private.submit_session_exam_attempt(
  p_session_id uuid,
  p_item_id text,
  p_student_answer text,
  p_confirmed_on_paper boolean,
  p_idempotency_key uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session public.learning_sessions;
  v_uid uuid := (select auth.uid());
  v_item record;
  v_unit text;
  v_attempt_id uuid;
begin
  v_session := private.session_guard(p_session_id, true);
  perform private.enforce_rate_limit('session_submit', 60, 300);

  if not coalesce(p_confirmed_on_paper, false) then
    raise exception 'CONFIRM_PAPER_REQUIRED' using errcode = '42501';
  end if;

  select * into v_item
  from public.learning_session_items
  where session_id = p_session_id
    and ordinal = v_session.cursor
    and item_id = p_item_id
    and item_type = 'exam_sub'
  for update;

  if v_item.id is null then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;
  if v_item.submitted_at is not null then
    raise exception 'ITEM_ALREADY_ANSWERED' using errcode = '42501';
  end if;

  select q.unit_id into v_unit
  from public.exam_sub_questions sq
  join public.exam_questions q on q.id = sq.question_id
  where sq.id = p_item_id
    and not sq.is_deleted
    and not q.is_deleted
    and (q.status = 'published' or private.is_owner_account());

  if v_unit is null then
    raise exception 'QUESTION_NOT_FOUND' using errcode = 'P0001';
  end if;

  insert into public.exam_attempts (
    user_id, season_id, sub_question_id, unit_id, session_id, student_answer,
    confirmed_on_paper, idempotency_key
  )
  values (
    v_uid, v_session.season_id, p_item_id, v_unit, p_session_id,
    nullif(btrim(coalesce(p_student_answer, '')), ''), true, p_idempotency_key
  )
  on conflict (user_id, idempotency_key) do nothing
  returning id into v_attempt_id;

  if v_attempt_id is null then
    select a.id into v_attempt_id
    from public.exam_attempts a
    where a.user_id = v_uid and a.idempotency_key = p_idempotency_key;
  end if;

  update public.learning_session_items
     set submitted_at = now(),
         attempt_id = v_attempt_id,
         outcome = 'not_scored'::public.session_outcome
   where id = v_item.id;

  perform private.touch_unit_progress(v_unit, 'exam'::public.unit_tab, p_item_id);
  perform private.session_advance(v_session);

  return jsonb_build_object('attempt_id', v_attempt_id)
    || jsonb_build_object('payload', private.session_payload(p_session_id));
end;
$$;
revoke all on function private.submit_session_exam_attempt(uuid, text, text, boolean, uuid) from public;
grant execute on function private.submit_session_exam_attempt(uuid, text, text, boolean, uuid)
  to authenticated;

create or replace function public.submit_session_exam_attempt(
  p_session_id uuid,
  p_item_id text,
  p_student_answer text,
  p_confirmed_on_paper boolean,
  p_idempotency_key uuid
)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.submit_session_exam_attempt(
    p_session_id, p_item_id, p_student_answer, p_confirmed_on_paper, p_idempotency_key
  );
$$;
revoke all on function public.submit_session_exam_attempt(uuid, text, text, boolean, uuid)
  from public, anon;
grant execute on function public.submit_session_exam_attempt(uuid, text, text, boolean, uuid)
  to authenticated;

-- -----------------------------------------------------------------------------
-- 15.10 كشف النموذج وتقييمه الذاتي داخل الجلسة
-- -----------------------------------------------------------------------------
create or replace function private.reveal_session_answer(p_attempt_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_practice record;
  v_exam record;
  v_item record;
  v_answer text;
  v_criteria text[];
  v_explanation text;
  v_tip text;
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED' using errcode = '42501';
  end if;
  perform private.enforce_rate_limit('reveal_model_answer', 240, 3600);

  select a.id, a.practice_item_id, a.unit_id, a.session_id, a.model_answer_revealed_at,
         a.student_answer, a.selected_choice_ids, a.self_assessment, a.is_correct
    into v_practice
  from public.practice_attempts a
  where a.id = p_attempt_id and a.user_id = v_uid;

  if v_practice.id is not null then
    select k.model_answer, k.self_check_criteria, k.explanation
      into v_answer, v_criteria, v_explanation
    from public.practice_answer_keys k
    where k.practice_id = v_practice.practice_item_id;

    if v_answer is null then
      raise exception 'MODEL_ANSWER_MISSING' using errcode = 'P0001';
    end if;

    update public.practice_attempts
       set model_answer_revealed_at = coalesce(model_answer_revealed_at, now())
     where id = p_attempt_id;

    return jsonb_build_object(
      'attempt_id', p_attempt_id,
      'item_type', 'practice',
      'student_answer', v_practice.student_answer,
      'model_answer', v_answer,
      'self_check_criteria', coalesce(v_criteria, '{}'::text[]),
      'explanation', v_explanation,
      'self_assessment', v_practice.self_assessment
    );
  end if;

  select a.id, a.sub_question_id, a.unit_id, a.session_id, a.model_answer_revealed_at,
         a.student_answer, a.self_assessment, a.confirmed_on_paper, q.methodology_tip, q.id as question_id
    into v_exam
  from public.exam_attempts a
  join public.exam_questions q on q.id = (
    select sq.question_id from public.exam_sub_questions sq where sq.id = a.sub_question_id
  )
  where a.id = p_attempt_id and a.user_id = v_uid;

  if v_exam.id is null then
    raise exception 'ATTEMPT_NOT_FOUND' using errcode = '42501';
  end if;
  if not v_exam.confirmed_on_paper then
    raise exception 'CONFIRM_PAPER_REQUIRED' using errcode = '42501';
  end if;

  select m.model_answer, m.self_check_criteria into v_answer, v_criteria
  from public.exam_model_answers m
  where m.sub_question_id = v_exam.sub_question_id;

  if v_answer is null then
    raise exception 'MODEL_ANSWER_MISSING' using errcode = 'P0001';
  end if;

  update public.exam_attempts
     set model_answer_revealed_at = coalesce(model_answer_revealed_at, now())
   where id = p_attempt_id;

  return jsonb_build_object(
    'attempt_id', p_attempt_id,
    'item_type', 'exam_sub',
    'student_answer', v_exam.student_answer,
    'model_answer', v_answer,
    'methodology_tip', v_exam.methodology_tip,
    'self_check_criteria', coalesce(v_criteria, '{}'::text[]),
    'self_assessment', v_exam.self_assessment
  );
end;
$$;
revoke all on function private.reveal_session_answer(uuid) from public;
grant execute on function private.reveal_session_answer(uuid) to authenticated;

create or replace function public.reveal_session_answer(p_attempt_id uuid)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.reveal_session_answer(p_attempt_id);
$$;
revoke all on function public.reveal_session_answer(uuid) from public, anon;
grant execute on function public.reveal_session_answer(uuid) to authenticated;

create or replace function private.assess_session_answer(
  p_attempt_id uuid,
  p_assessment public.self_assessment
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_session uuid;
  v_item_id text;
  v_item record;
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED' using errcode = '42501';
  end if;
  if p_assessment not in ('precise', 'incomplete', 'needs_review') then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;
  perform private.enforce_rate_limit('assess_attempt', 240, 3600);

  select a.session_id, a.practice_item_id, a.model_answer_revealed_at
    into v_session, v_item_id
  from public.practice_attempts a
  where a.id = p_attempt_id and a.user_id = v_uid;

  if v_item_id is not null then
    if v_session is null then
      raise exception 'SESSION_NOT_FOUND' using errcode = 'P0001';
    end if;
    update public.practice_attempts
       set self_assessment = p_assessment
     where id = p_attempt_id;
  else
    select a.session_id, a.sub_question_id, a.model_answer_revealed_at
      into v_session, v_item_id
    from public.exam_attempts a
    where a.id = p_attempt_id and a.user_id = v_uid;

    if v_item_id is null then
      raise exception 'ATTEMPT_NOT_FOUND' using errcode = '42501';
    end if;
    if v_session is null then
      raise exception 'SESSION_NOT_FOUND' using errcode = 'P0001';
    end if;
    if v_session is not null and (
      select m.model_answer_revealed_at from public.exam_attempts m where m.id = p_attempt_id
    ) is null then
      raise exception 'REVEAL_REQUIRED' using errcode = '42501';
    end if;
    update public.exam_attempts
       set self_assessment = p_assessment,
           assessed_at = now()
     where id = p_attempt_id;
  end if;

  select * into v_item
  from public.learning_session_items
  where session_id = v_session and item_id = v_item_id;

  if v_item.id is not null then
    update public.learning_session_items
       set outcome = case p_assessment
             when 'precise' then 'correct'::public.session_outcome
             when 'incomplete' then 'incorrect'::public.session_outcome
             else 'self_assessed'::public.session_outcome end
     where id = v_item.id;
  end if;

  return private.session_payload(v_session);
end;
$$;
revoke all on function private.assess_session_answer(uuid, public.self_assessment) from public;
grant execute on function private.assess_session_answer(uuid, public.self_assessment) to authenticated;

create or replace function public.assess_session_answer(
  p_attempt_id uuid,
  p_assessment public.self_assessment
)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.assess_session_answer(p_attempt_id, p_assessment);
$$;
revoke all on function public.assess_session_answer(uuid, public.self_assessment) from public, anon;
grant execute on function public.assess_session_answer(uuid, public.self_assessment) to authenticated;
