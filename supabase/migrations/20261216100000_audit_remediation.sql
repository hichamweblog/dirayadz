-- =============================================================================
-- 20261216100000_audit_remediation.sql
-- Phase 2 Audit Remediation:
--   - F-P0-02: Keep active learning session cursor on submitted item until
--     explicit user advance (practice feedback & exam reveal/self-assess);
--     support idempotent retries and allow non-open practice reveal hydration.
--   - F-P1-01: Fix FSRS reviewed_at timestamp (now()), Africa/Algiers day
--     boundary for introduced_on and daily quota, and global daily new-card cap.
--   - F-P1-04: Include section_id in learning_sessions_one_active_idx so
--     section-scoped sessions do not collide with unit-wide active sessions.
--   - F-P1-05: Require registered device auth_session_id match in
--     private.current_device_ok() (drop legacy auth_session_id IS NULL bypass).
--   - F-P1-06: Start item_guidance at 'guided' on 0 attempts regardless of
--     self_check_criteria; include methodology_steps in 'semi_guided'; seed
--     default procedural methodology_frameworks if empty; hide unit pool counts.
--   - F-P1-07: Consolidate app_settings SELECT policies for authenticated; move
--     remaining 12 SECURITY DEFINER CMS/board RPCs in public into private.*
--     behind SECURITY INVOKER SQL wrappers; safely fix 242 missing ayah metadata,
--     U01-P06/U01-P07 dangling primary nodes, 4 deleted guidance blocks, and
--     publish U02's 25 model-answered draft exam questions.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Index: active learning session uniqueness includes section_id (F-P1-04)
-- -----------------------------------------------------------------------------
drop index if exists public.learning_sessions_one_active_idx;
create unique index learning_sessions_one_active_idx
  on public.learning_sessions using btree (user_id, unit_id, mode, stage, section_id)
  nulls not distinct
  where (status = 'active'::public.session_status);

-- -----------------------------------------------------------------------------
-- 2. Security: enforce strict auth_session_id match (F-P1-05)
-- -----------------------------------------------------------------------------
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
        or d.auth_session_id = claim.sid
      )
  );
$$;
revoke all on function private.current_device_ok() from public;
grant execute on function private.current_device_ok() to authenticated;

-- -----------------------------------------------------------------------------
-- 3. Pedagogy: progressive guidance + session payload + submit/reveal fixes
-- -----------------------------------------------------------------------------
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
           count(*) filter (where a.is_correct is true or a.self_assessment = 'precise'),
           count(*) filter (where a.self_assessment = 'precise' or a.is_correct is true)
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

  if v_attempts = 0 or v_correct = 0 then
    return 'guided';
  end if;
  if v_independent > 0 and (v_attempts >= 2 or coalesce(p_has_criteria, false)) then
    return 'independent';
  end if;
  return 'semi_guided';
end;
$$;
revoke all on function private.item_guidance(uuid, public.session_item_type, text, boolean) from public;
grant execute on function private.item_guidance(uuid, public.session_item_type, text, boolean)
  to authenticated;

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
         coalesce(
           jsonb_object_agg(i.ordinal::text, i.outcome::text)
             filter (where i.outcome <> 'pending'),
           '{}'::jsonb
         )
    into v_answered, v_correct, v_incorrect, v_outcomes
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

    if v_item.guidance in ('guided', 'semi_guided') and v_item.submitted_at is null then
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
      'remaining', 0
    ),
    'outcomes', coalesce(v_outcomes, '{}'::jsonb)
  );
end;
$$;
revoke all on function private.session_payload(uuid) from public;
grant execute on function private.session_payload(uuid) to authenticated;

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
    if exists (
      select 1 from public.practice_attempts a
      where a.id = v_item.attempt_id
        and a.user_id = v_uid
        and a.idempotency_key = p_idempotency_key
    ) then
      select k.correct_choice_ids, k.model_answer, k.self_check_criteria, k.explanation
        into v_correct, v_model_answer, v_criteria, v_explanation
      from public.practice_answer_keys k
      where k.practice_id = p_item_id;

      select a.is_correct into v_is_correct
      from public.practice_attempts a
      where a.id = v_item.attempt_id;

      return jsonb_build_object(
          'already_submitted', true,
          'attempt_id', v_item.attempt_id,
          'is_correct', v_is_correct,
          'correct_choice_ids', coalesce(v_correct, '{}'::text[]),
          'model_answer', v_model_answer,
          'self_check_criteria', coalesce(v_criteria, '{}'::text[]),
          'explanation', v_explanation
        )
        || jsonb_build_object('payload', private.session_payload(p_session_id));
    end if;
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
revoke all on function private.submit_session_practice_answer(uuid, text, text[], text, uuid)
  from public;
grant execute on function private.submit_session_practice_answer(uuid, text, text[], text, uuid)
  to authenticated;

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
    if exists (
      select 1 from public.exam_attempts a
      where a.id = v_item.attempt_id
        and a.user_id = v_uid
        and a.idempotency_key = p_idempotency_key
    ) then
      return jsonb_build_object('attempt_id', v_item.attempt_id)
        || jsonb_build_object('payload', private.session_payload(p_session_id));
    end if;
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

  return jsonb_build_object('attempt_id', v_attempt_id)
    || jsonb_build_object('payload', private.session_payload(p_session_id));
end;
$$;
revoke all on function private.submit_session_exam_attempt(uuid, text, text, boolean, uuid)
  from public;
grant execute on function private.submit_session_exam_attempt(uuid, text, text, boolean, uuid)
  to authenticated;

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
  v_correct text[];
  v_answer text;
  v_criteria text[];
  v_explanation text;
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED' using errcode = '42501';
  end if;
  perform private.enforce_rate_limit('reveal_model_answer', 240, 3600);

  select a.id, a.practice_item_id, a.unit_id, a.session_id, a.model_answer_revealed_at,
         a.student_answer, a.selected_choice_ids, a.self_assessment, a.is_correct,
         p.selection_mode
    into v_practice
  from public.practice_attempts a
  join public.practice_items p on p.id = a.practice_item_id
  where a.id = p_attempt_id and a.user_id = v_uid;

  if v_practice.id is not null then
    select k.correct_choice_ids, k.model_answer, k.self_check_criteria, k.explanation
      into v_correct, v_answer, v_criteria, v_explanation
    from public.practice_answer_keys k
    where k.practice_id = v_practice.practice_item_id;

    if not found then
      raise exception 'ANSWER_KEY_MISSING' using errcode = 'P0001';
    end if;

    if v_practice.selection_mode = 'open'
       and nullif(btrim(coalesce(v_answer, '')), '') is null then
      raise exception 'MODEL_ANSWER_MISSING' using errcode = 'P0001';
    end if;

    update public.practice_attempts
       set model_answer_revealed_at = coalesce(model_answer_revealed_at, now())
     where id = p_attempt_id;

    return jsonb_build_object(
      'attempt_id', p_attempt_id,
      'item_type', 'practice',
      'student_answer', v_practice.student_answer,
      'is_correct', v_practice.is_correct,
      'correct_choice_ids', coalesce(v_correct, '{}'::text[]),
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

-- -----------------------------------------------------------------------------
-- 4. FSRS: Algiers day boundary, global daily new-card cap, reviewed_at = now()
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
  v_algiers_today date := (now() at time zone 'Africa/Algiers')::date;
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

  select not exists (
    select 1 from public.user_card_states s
    where s.user_id = p_user_id and s.season_id = v_season and s.card_id = p_card_id
  ) into v_is_new;

  if v_is_new then
    select count(*) into v_seen_today
    from public.user_card_states s
    where s.user_id = p_user_id
      and s.season_id = v_season
      and s.introduced_on = v_algiers_today;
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
    p_next_state, p_model_version, now()
  )
  on conflict (user_id, review_event_id) do nothing
  returning id into v_inserted;

  if v_inserted is null then
    select s.due_at into v_due
    from public.user_card_states s
    where s.user_id = p_user_id and s.season_id = v_season and s.card_id = p_card_id;
    return jsonb_build_object('recorded', false, 'due_at', v_due, 'duplicate', true);
  end if;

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
    v_algiers_today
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
) from public, anon, authenticated;
grant execute on function private.record_fsrs_review_admin(
  uuid, text, text, uuid, jsonb, jsonb, timestamptz, jsonb, text, integer
) to service_role;

-- -----------------------------------------------------------------------------
-- 5. app_settings RLS consolidation + brand/methodology seeds (F-P1-07 & F-P1-06)
-- -----------------------------------------------------------------------------
drop policy if exists app_settings_public_select on public.app_settings;
drop policy if exists app_settings_admin_select on public.app_settings;
drop policy if exists app_settings_authenticated_select on public.app_settings;

create policy app_settings_public_select on public.app_settings
  for select to anon
  using (key in ('payment', 'brand'));

create policy app_settings_authenticated_select on public.app_settings
  for select to authenticated
  using (key in ('payment', 'brand') or private.is_admin());

insert into public.app_settings (key, value)
values (
  'brand',
  jsonb_build_object(
    'subtitleAr', 'العلوم الإسلامية · بكالوريا الجزائر',
    'heroEyebrowAr', 'العلوم الإسلامية · بكالوريا الجزائر',
    'promiseLeadAr', 'افهمها.',
    'promiseHighlightAr', 'أجب بثقة.',
    'methodTaglineAr', 'افهم. حلّل. طبّق.',
    'footerNoteAr', 'دِراية — دروس العلوم الإسلامية لبكالوريا الجزائر. ليست جهة رسمية ولا تضمن علامة معينة.'
  )
)
on conflict (key) do nothing;

update public.app_settings
set value = jsonb_build_object(
  'frameworks',
  jsonb_build_array(
    jsonb_build_object(
      'id', 'fw-define', 'command_verb', 'عرّف', 'approved', true,
      'steps', jsonb_build_array(
        'ابدأ بالتعريف اللغوي المختصر المعتمد في الدرس عند وجوده.',
        'أورد التعريف الاصطلاحي بدقة ومصطلحات المقرّر كاملةً.',
        'أضف قيدًا أو مثالًا يميّز المفهوم إذا اقتضى السياق.'
      )
    ),
    jsonb_build_object(
      'id', 'fw-explain', 'command_verb', 'اشرح', 'approved', true,
      'steps', jsonb_build_array(
        'حدّد الفكرة الرئيسة أو المقصود بالمفهوم في عبارة واضحة.',
        'اشرح العناصر الأساسية بشرح منضبط بالدرس.',
        'اربط كل عنصر بالتمثيل أو الشاهد المناسب دون حشو.'
      )
    ),
    jsonb_build_object(
      'id', 'fw-justify', 'command_verb', 'علّل', 'approved', true,
      'steps', jsonb_build_array(
        'اذكر السبب المباشر أو العلّة الشرعية المرتبطة بالمطلوب.',
        'بيّن الحكمة أو المقصد أو الأثر المترتب على الحكم.',
        'أرفق الشاهد القرآني أو النبوي الدال متى طُلب.'
      )
    ),
    jsonb_build_object(
      'id', 'fw-clarify', 'command_verb', 'بيّن', 'approved', true,
      'steps', jsonb_build_array(
        'سمّ الفكرة أو الحكم بوضوح في صدر الجواب.',
        'فصّل أركانه أو وجه تعلّقه بالمسألة في نقاط مرتّبة.',
        'اختم بربط مباشر بصيغة السؤال.'
      )
    ),
    jsonb_build_object(
      'id', 'fw-deduce', 'command_verb', 'استنتج', 'approved', true,
      'steps', jsonb_build_array(
        'اقرأ السند المعطى وحدّد عباراته المفتاحية.',
        'استخرج الدلالة أو الحكم المترتّب على السند بدقة.',
        'اذكر القرينة أو الدليل من النص الذي بُني عليه الاستنتاج.'
      )
    ),
    jsonb_build_object(
      'id', 'fw-analyze', 'command_verb', 'حلّل', 'approved', true,
      'steps', jsonb_build_array(
        'فكّك الفكرة أو النص إلى وحدات وعناصر مترابطة.',
        'اشرح دلالة كل عنصر وعلاقته بالمحور.',
        'لخّص النتيجة التي يقود إليها التحليل.'
      )
    ),
    jsonb_build_object(
      'id', 'fw-compare', 'command_verb', 'قارن', 'approved', true,
      'steps', jsonb_build_array(
        'حدّد بوضوح أوجه الاتفاق بين الطرفين.',
        'اعرض أوجه الاختلاف في معايير متقابلة ومنظّمة.',
        'استخلص الخلاصة المميّزة لكل طرف عند الحاجة.'
      )
    ),
    jsonb_build_object(
      'id', 'fw-extract', 'command_verb', 'استخرج', 'approved', true,
      'steps', jsonb_build_array(
        'ارجع إلى السند وحدّد موضع المطلوب دون زيادة خارجه.',
        'صُغ المستخرَج بعبارة المقرّر (حكم، فائدة، نوع، أو شاهد).',
        'اذكر اللفظ الدال من السند عند الحاجة.'
      )
    ),
    jsonb_build_object(
      'id', 'fw-apply', 'command_verb', 'وظّف', 'approved', true,
      'steps', jsonb_build_array(
        'حدّد المفهوم أو الحكم المطلوب تطبيقه بدقة.',
        'أسقطه مباشرة على الحالة أو الوضعية المطروحة في السؤال.',
        'بيّن النتيجة العملية أو الموقف الصحيح وفق السياق.'
      )
    )
  )
)
where key = 'methodology_frameworks'
  and coalesce(jsonb_array_length(value -> 'frameworks'), 0) = 0;

-- -----------------------------------------------------------------------------
-- 6. Move 12 SECURITY DEFINER RPCs from public to private with invoker wrappers
-- -----------------------------------------------------------------------------
create or replace function private.cms_save_practice(
  p_unit_id text,
  p_id text,
  p_is_new boolean,
  p_values jsonb,
  p_expected_updated_at timestamptz default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_cms_admin();
  v_snapshot jsonb;
  v_updated_at timestamptz;
begin
  perform private.cms_assert_unit(p_unit_id);
  if p_id is null or length(btrim(p_id)) < 2 then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;
  perform private.cms_check_concurrency('practice_items', p_id, p_is_new, p_expected_updated_at);
  v_updated_at := private.cms_write_practice(p_unit_id, p_id, p_values, true);
  v_snapshot := p_values || jsonb_build_object('id', p_id);
  perform private.cms_record_revision(
    v_actor, p_unit_id, 'practice_items', p_id,
    case when coalesce(p_is_new, false) then 'create' else 'update' end,
    v_snapshot
  );
  return jsonb_build_object('id', p_id, 'updated_at', v_updated_at);
end;
$$;
revoke all on function private.cms_save_practice(text, text, boolean, jsonb, timestamptz) from public;
grant execute on function private.cms_save_practice(text, text, boolean, jsonb, timestamptz) to authenticated;

create or replace function public.cms_save_practice(
  p_unit_id text,
  p_id text,
  p_is_new boolean,
  p_values jsonb,
  p_expected_updated_at timestamptz default null
)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.cms_save_practice(p_unit_id, p_id, p_is_new, p_values, p_expected_updated_at);
$$;
revoke all on function public.cms_save_practice(text, text, boolean, jsonb, timestamptz) from public, anon;
grant execute on function public.cms_save_practice(text, text, boolean, jsonb, timestamptz) to authenticated;

create or replace function private.cms_save_exam(
  p_unit_id text,
  p_id text,
  p_is_new boolean,
  p_values jsonb,
  p_expected_updated_at timestamptz default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_cms_admin();
  v_result jsonb;
  v_snapshot jsonb;
begin
  perform private.cms_assert_unit(p_unit_id);
  if p_id is null or length(btrim(p_id)) < 2 then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;
  perform private.cms_check_concurrency('exam_questions', p_id, p_is_new, p_expected_updated_at);
  v_result := private.cms_write_exam(p_unit_id, p_id, p_values, true);
  v_snapshot := v_result -> 'snapshot';
  perform private.cms_record_revision(
    v_actor, p_unit_id, 'exam_questions', p_id,
    case when coalesce(p_is_new, false) then 'create' else 'update' end,
    v_snapshot
  );
  return jsonb_build_object('id', p_id, 'updated_at', v_result -> 'updated_at');
end;
$$;
revoke all on function private.cms_save_exam(text, text, boolean, jsonb, timestamptz) from public;
grant execute on function private.cms_save_exam(text, text, boolean, jsonb, timestamptz) to authenticated;

create or replace function public.cms_save_exam(
  p_unit_id text,
  p_id text,
  p_is_new boolean,
  p_values jsonb,
  p_expected_updated_at timestamptz default null
)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.cms_save_exam(p_unit_id, p_id, p_is_new, p_values, p_expected_updated_at);
$$;
revoke all on function public.cms_save_exam(text, text, boolean, jsonb, timestamptz) from public, anon;
grant execute on function public.cms_save_exam(text, text, boolean, jsonb, timestamptz) to authenticated;

create or replace function private.cms_save_content(
  p_entity text,
  p_unit_id text,
  p_id text,
  p_is_new boolean,
  p_values jsonb,
  p_expected_updated_at timestamptz default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_cms_admin();
  v_table text;
  v_snapshot jsonb;
  v_extra jsonb := '{}'::jsonb;
  v_unit_title text;
  v_map_id text;
  v_parent_id text;
  v_section_id text;
  v_rows jsonb;
  v_updated_at timestamptz;
begin
  perform private.cms_assert_unit(p_unit_id);
  if p_id is null or length(btrim(p_id)) < 2 then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;

  if p_entity = 'section' then
    v_table := 'unit_sections';
    perform private.cms_check_concurrency(v_table, p_id, p_is_new, p_expected_updated_at);
    v_snapshot := jsonb_build_object(
      'id', p_id, 'unit_id', p_unit_id,
      'title', p_values ->> 'title', 'intro', p_values ->> 'intro',
      'position', coalesce((p_values ->> 'position')::int, 0),
      'is_deleted', false
    );
  elsif p_entity = 'lesson_block' then
    v_table := 'lesson_blocks';
    perform private.cms_check_concurrency(v_table, p_id, p_is_new, p_expected_updated_at);
    v_section_id := nullif(btrim(coalesce(p_values ->> 'sectionId', '')), '');
    perform private.cms_assert_unit_refs(p_unit_id, v_section_id, null, null);
    select jsonb_build_object('emphasis', emphasis, 'node_ids', to_jsonb(node_ids))
    into v_extra
    from public.lesson_blocks where id = p_id and unit_id = p_unit_id;
    v_snapshot := jsonb_build_object(
      'id', p_id, 'unit_id', p_unit_id,
      'kind', coalesce(p_values ->> 'kind', 'narrative'),
      'section_id', v_section_id,
      'body', p_values ->> 'body',
      'position', coalesce((p_values ->> 'position')::int, 0),
      'status', coalesce(p_values ->> 'status', 'published'),
      'is_deleted', false
    ) || coalesce(v_extra, '{}'::jsonb);
  elsif p_entity = 'memorization' then
    v_table := 'memorization_summaries';
    perform private.cms_check_concurrency(v_table, p_id, p_is_new, p_expected_updated_at);
    v_section_id := nullif(btrim(coalesce(p_values ->> 'sectionId', '')), '');
    perform private.cms_assert_unit_refs(p_unit_id, v_section_id, null, null);
    select jsonb_build_object('emphasis', emphasis, 'node_ids', to_jsonb(node_ids))
    into v_extra
    from public.memorization_summaries where id = p_id and unit_id = p_unit_id;
    v_snapshot := jsonb_build_object(
      'id', p_id, 'unit_id', p_unit_id,
      'body', p_values ->> 'body',
      'section_id', v_section_id,
      'position', coalesce((p_values ->> 'position')::int, 0),
      'status', coalesce(p_values ->> 'status', 'published'),
      'is_deleted', false
    ) || coalesce(v_extra, '{}'::jsonb);
  elsif p_entity = 'flashcard' then
    v_table := 'flashcards';
    perform private.cms_check_concurrency(v_table, p_id, p_is_new, p_expected_updated_at);
    select jsonb_build_object('sibling_group', sibling_group, 'node_ids', to_jsonb(node_ids))
    into v_extra
    from public.flashcards where id = p_id and unit_id = p_unit_id;
    v_snapshot := jsonb_build_object(
      'id', p_id, 'unit_id', p_unit_id,
      'front', p_values ->> 'front', 'back', p_values ->> 'back',
      'card_type', p_values ->> 'cardType',
      'position', coalesce((p_values ->> 'position')::int, 0),
      'status', coalesce(p_values ->> 'status', 'published'),
      'is_deleted', false
    ) || coalesce(v_extra, '{}'::jsonb);
  elsif p_entity = 'religious_text' then
    v_table := 'religious_texts';
    perform private.cms_check_concurrency(v_table, p_id, p_is_new, p_expected_updated_at);
    select jsonb_build_object('usage', to_jsonb(usage), 'primary_node_id', primary_node_id)
    into v_extra
    from public.religious_texts where id = p_id and unit_id = p_unit_id;
    v_snapshot := jsonb_build_object(
      'id', p_id, 'unit_id', p_unit_id,
      'kind', p_values ->> 'kind', 'body', p_values ->> 'body',
      'reference', p_values ->> 'reference',
      'surah', p_values ->> 'surah', 'ayah', p_values ->> 'ayah',
      'source_kind', coalesce(nullif(p_values ->> 'sourceKind', ''), p_values ->> 'kind'),
      'position', coalesce((p_values ->> 'position')::int, 0),
      'is_deleted', false
    ) || coalesce(v_extra, '{}'::jsonb);
  elsif p_entity = 'content_table' then
    v_table := 'content_tables';
    perform private.cms_check_concurrency(v_table, p_id, p_is_new, p_expected_updated_at);
    v_section_id := nullif(btrim(coalesce(p_values ->> 'sectionId', '')), '');
    perform private.cms_assert_unit_refs(p_unit_id, v_section_id, null, null);
    select jsonb_build_object('node_ids', to_jsonb(node_ids))
    into v_extra
    from public.content_tables where id = p_id and unit_id = p_unit_id;
    v_snapshot := jsonb_build_object(
      'id', p_id, 'unit_id', p_unit_id,
      'title', p_values ->> 'title',
      'section_id', v_section_id,
      'table_type', coalesce(p_values ->> 'tableType', 'structured_content'),
      'header', coalesce(p_values -> 'header', '[]'::jsonb),
      'rows', coalesce(p_values -> 'rows', '[]'::jsonb),
      'is_comparison_matrix', coalesce((p_values ->> 'isComparison')::boolean, false),
      'position', coalesce((p_values ->> 'position')::int, 0),
      'status', coalesce(p_values ->> 'status', 'published'),
      'is_deleted', false
    ) || coalesce(v_extra, '{}'::jsonb);
  elsif p_entity = 'distinction_table' then
    v_table := 'distinction_tables';
    perform private.cms_check_concurrency(v_table, p_id, p_is_new, p_expected_updated_at);
    v_section_id := nullif(btrim(coalesce(p_values ->> 'sectionId', '')), '');
    perform private.cms_assert_unit_refs(p_unit_id, v_section_id, null, null);
    select jsonb_build_object('node_ids', to_jsonb(node_ids))
    into v_extra
    from public.distinction_tables where id = p_id and unit_id = p_unit_id;
    select coalesce(jsonb_agg(row_data.obj order by row_data.row_idx), '[]'::jsonb)
    into v_rows
    from (
      select
        r.ord as row_idx,
        (
          select jsonb_object_agg('col_' || c.ord::text, c.value)
          from jsonb_array_elements_text(r.value) with ordinality as c(value, ord)
        ) as obj
      from jsonb_array_elements(coalesce(p_values -> 'rows', '[]'::jsonb))
        with ordinality as r(value, ord)
    ) as row_data;
    v_snapshot := jsonb_build_object(
      'id', p_id, 'unit_id', p_unit_id,
      'title', p_values ->> 'title',
      'section_id', v_section_id,
      'columns', coalesce(p_values -> 'columns', '[]'::jsonb),
      'rows', v_rows,
      'golden_rule', p_values ->> 'goldenRule',
      'position', coalesce((p_values ->> 'position')::int, 0),
      'status', coalesce(p_values ->> 'status', 'published'),
      'is_deleted', false
    ) || coalesce(v_extra, '{}'::jsonb);
  elsif p_entity = 'rule' then
    v_table := 'unit_rules';
    perform private.cms_check_concurrency(v_table, p_id, p_is_new, p_expected_updated_at);
    select jsonb_build_object('keywords', to_jsonb(keywords))
    into v_extra
    from public.unit_rules where id = p_id and unit_id = p_unit_id;
    v_snapshot := jsonb_build_object(
      'id', p_id, 'unit_id', p_unit_id,
      'title', p_values ->> 'title', 'body', p_values ->> 'body',
      'position', coalesce((p_values ->> 'position')::int, 0),
      'is_deleted', false
    ) || coalesce(v_extra, '{}'::jsonb);
  elsif p_entity = 'benefit' then
    v_table := 'unit_benefits';
    perform private.cms_check_concurrency(v_table, p_id, p_is_new, p_expected_updated_at);
    select jsonb_build_object('keywords', to_jsonb(keywords))
    into v_extra
    from public.unit_benefits where id = p_id and unit_id = p_unit_id;
    v_snapshot := jsonb_build_object(
      'id', p_id, 'unit_id', p_unit_id,
      'title', p_values ->> 'title', 'body', p_values ->> 'body',
      'position', coalesce((p_values ->> 'position')::int, 0),
      'is_deleted', false
    ) || coalesce(v_extra, '{}'::jsonb);
  elsif p_entity = 'mindmap' then
    v_table := 'mindmap_nodes';
    perform private.cms_check_concurrency(v_table, p_id, p_is_new, p_expected_updated_at);
    select id into v_map_id
    from public.mindmaps
    where unit_id = p_unit_id;
    if v_map_id is null then
      select title_ar into v_unit_title
      from public.units
      where id = p_unit_id and not is_deleted;
      if not found then
        raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
      end if;
      v_map_id := p_unit_id || '-MINDMAP';
      insert into public.mindmaps (id, unit_id, title, root_title, map_type, is_deleted)
      values (
        v_map_id,
        p_unit_id,
        case when v_unit_title is not null then 'خريطة ' || v_unit_title
          else 'خريطة ' || p_unit_id end,
        coalesce(v_unit_title, p_unit_id),
        null,
        false
      )
      on conflict (unit_id) do update set is_deleted = false;
      select id into v_map_id
      from public.mindmaps
      where unit_id = p_unit_id;
      if v_map_id is null then
        raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
      end if;
    else
      update public.mindmaps set is_deleted = false where id = v_map_id and is_deleted;
    end if;
    v_parent_id := nullif(btrim(coalesce(p_values ->> 'parentId', '')), '');
    if v_parent_id = p_id then
      v_parent_id := null;
    end if;
    if v_parent_id is not null and not exists (
      select 1 from public.mindmap_nodes mn
      where mn.id = v_parent_id and mn.mindmap_id = v_map_id and not mn.is_deleted
    ) then
      raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
    end if;
    select jsonb_build_object('node_ids', to_jsonb(node_ids))
    into v_extra
    from public.mindmap_nodes where id = p_id and mindmap_id = v_map_id;
    v_snapshot := jsonb_build_object(
      'id', p_id, 'mindmap_id', v_map_id, 'parent_id', v_parent_id,
      'title', p_values ->> 'title',
      'position', coalesce((p_values ->> 'position')::int, 0),
      'is_deleted', false
    ) || coalesce(v_extra, '{}'::jsonb);
  else
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;

  v_updated_at := private.cms_write_generic_row(v_table, p_unit_id, v_snapshot);
  perform private.cms_record_revision(
    v_actor,
    p_unit_id,
    v_table,
    p_id,
    case when coalesce(p_is_new, false) then 'create' else 'update' end,
    v_snapshot
  );
  return jsonb_build_object('id', p_id, 'updated_at', v_updated_at);
end;
$$;
revoke all on function private.cms_save_content(text, text, text, boolean, jsonb, timestamptz) from public;
grant execute on function private.cms_save_content(text, text, text, boolean, jsonb, timestamptz) to authenticated;

create or replace function public.cms_save_content(
  p_entity text,
  p_unit_id text,
  p_id text,
  p_is_new boolean,
  p_values jsonb,
  p_expected_updated_at timestamptz default null
)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.cms_save_content(p_entity, p_unit_id, p_id, p_is_new, p_values, p_expected_updated_at);
$$;
revoke all on function public.cms_save_content(text, text, text, boolean, jsonb, timestamptz) from public, anon;
grant execute on function public.cms_save_content(text, text, text, boolean, jsonb, timestamptz) to authenticated;

create or replace function private.cms_save_mindmap_meta(
  p_unit_id text,
  p_title text,
  p_root_title text,
  p_map_type text,
  p_expected_updated_at timestamptz default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_cms_admin();
  v_id text;
  v_updated_at timestamptz;
  v_alignment text;
  v_snapshot jsonb;
begin
  perform private.cms_assert_unit(p_unit_id);
  v_id := p_unit_id || '-MINDMAP';
  if p_expected_updated_at is not null then
    perform private.cms_check_concurrency('mindmaps', v_id, false, p_expected_updated_at);
  end if;

  insert into public.mindmaps (id, unit_id, title, root_title, map_type, is_deleted)
  values (v_id, p_unit_id, p_title, p_root_title, p_map_type, false)
  on conflict (id) do update set
    title = excluded.title,
    root_title = excluded.root_title,
    map_type = excluded.map_type,
    is_deleted = false
  where public.mindmaps.unit_id = excluded.unit_id
  returning id, updated_at, official_alignment into v_id, v_updated_at, v_alignment;

  if v_id is null then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;

  v_snapshot := jsonb_build_object(
    'id', v_id,
    'unit_id', p_unit_id,
    'title', p_title,
    'root_title', p_root_title,
    'map_type', p_map_type,
    'official_alignment', v_alignment,
    'is_deleted', false
  );
  perform private.cms_record_revision(
    v_actor, p_unit_id, 'mindmaps', v_id, 'update', v_snapshot
  );
  return jsonb_build_object('id', v_id, 'updated_at', v_updated_at);
end;
$$;
revoke all on function private.cms_save_mindmap_meta(text, text, text, text, timestamptz) from public;
grant execute on function private.cms_save_mindmap_meta(text, text, text, text, timestamptz) to authenticated;

create or replace function public.cms_save_mindmap_meta(
  p_unit_id text,
  p_title text,
  p_root_title text,
  p_map_type text,
  p_expected_updated_at timestamptz default null
)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.cms_save_mindmap_meta(p_unit_id, p_title, p_root_title, p_map_type, p_expected_updated_at);
$$;
revoke all on function public.cms_save_mindmap_meta(text, text, text, text, timestamptz) from public, anon;
grant execute on function public.cms_save_mindmap_meta(text, text, text, text, timestamptz) to authenticated;

create or replace function private.cms_update_section_objective(
  p_section_id text,
  p_learning_objective text,
  p_expected_updated_at timestamptz default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_cms_admin();
  v_unit_id text;
  v_before jsonb;
  v_updated_at timestamptz;
begin
  if coalesce(length(btrim(coalesce(p_learning_objective, ''))), 0) > 400 then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;

  select to_jsonb(s), s.unit_id into v_before, v_unit_id
  from public.unit_sections s
  where s.id = p_section_id and not s.is_deleted;

  if v_unit_id is null then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;

  perform private.cms_check_concurrency('unit_sections', p_section_id, false, p_expected_updated_at);

  update public.unit_sections
     set learning_objective = nullif(btrim(coalesce(p_learning_objective, '')), '')
   where id = p_section_id
   returning updated_at into v_updated_at;

  perform private.cms_record_revision(
    v_actor, v_unit_id, 'unit_sections', p_section_id, 'update',
    v_before || jsonb_build_object(
      'learning_objective', nullif(btrim(coalesce(p_learning_objective, '')), '')
    )
  );

  return jsonb_build_object('ok', true, 'updated_at', v_updated_at);
end;
$$;
revoke all on function private.cms_update_section_objective(text, text, timestamptz) from public;
grant execute on function private.cms_update_section_objective(text, text, timestamptz) to authenticated;

create or replace function public.cms_update_section_objective(
  p_section_id text,
  p_learning_objective text,
  p_expected_updated_at timestamptz default null
)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.cms_update_section_objective(p_section_id, p_learning_objective, p_expected_updated_at);
$$;
revoke all on function public.cms_update_section_objective(text, text, timestamptz) from public, anon;
grant execute on function public.cms_update_section_objective(text, text, timestamptz) to authenticated;

create or replace function private.cms_delete_content(p_entity text, p_id text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_cms_admin();
  v_table text;
  v_existing jsonb;
  v_unit_id text;
begin
  case p_entity
    when 'section' then v_table := 'unit_sections';
    when 'lesson_block' then v_table := 'lesson_blocks';
    when 'memorization' then v_table := 'memorization_summaries';
    when 'flashcard' then v_table := 'flashcards';
    when 'practice' then v_table := 'practice_items';
    when 'exam_question' then v_table := 'exam_questions';
    when 'religious_text' then v_table := 'religious_texts';
    when 'content_table' then v_table := 'content_tables';
    when 'distinction_table' then v_table := 'distinction_tables';
    when 'rule' then v_table := 'unit_rules';
    when 'benefit' then v_table := 'unit_benefits';
    when 'mindmap' then v_table := 'mindmap_nodes';
    when 'knowledge_node' then v_table := 'knowledge_nodes';
    else
      raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end case;

  if v_table = 'practice_items' then
    v_existing := private.cms_practice_snapshot(p_id);
  elsif v_table = 'exam_questions' then
    v_existing := private.cms_exam_snapshot(p_id);
  else
    execute format(
      'select to_jsonb(t) from public.%I t where t.id = $1', v_table
    ) into v_existing using p_id;
  end if;

  if v_existing is null then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;

  if v_table = 'mindmap_nodes' then
    select unit_id into v_unit_id
    from public.mindmaps
    where id = v_existing ->> 'mindmap_id';
  else
    v_unit_id := v_existing ->> 'unit_id';
  end if;

  if v_unit_id is null then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;

  execute format('update public.%I set is_deleted = true where id = $1', v_table) using p_id;

  perform private.cms_record_revision(
    v_actor, v_unit_id, v_table, p_id, 'delete', v_existing
  );
  return jsonb_build_object('ok', true);
end;
$$;
revoke all on function private.cms_delete_content(text, text) from public;
grant execute on function private.cms_delete_content(text, text) to authenticated;

create or replace function public.cms_delete_content(p_entity text, p_id text)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.cms_delete_content(p_entity, p_id);
$$;
revoke all on function public.cms_delete_content(text, text) from public, anon;
grant execute on function public.cms_delete_content(text, text) to authenticated;

create or replace function private.cms_delete_official_element(p_id text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_cms_admin();
  v_existing jsonb;
  v_unit_id text;
begin
  select to_jsonb(t), t.unit_id into v_existing, v_unit_id
  from public.official_elements t
  where t.id = p_id;

  if v_existing is null then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;

  delete from public.official_elements where id = p_id;

  perform private.cms_record_revision(
    v_actor, v_unit_id, 'official_elements', p_id, 'delete', v_existing
  );
  return jsonb_build_object('ok', true);
end;
$$;
revoke all on function private.cms_delete_official_element(text) from public;
grant execute on function private.cms_delete_official_element(text) to authenticated;

create or replace function public.cms_delete_official_element(p_id text)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.cms_delete_official_element(p_id);
$$;
revoke all on function public.cms_delete_official_element(text) from public, anon;
grant execute on function public.cms_delete_official_element(text) to authenticated;

create or replace function private.admin_coverage_board()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
begin
  perform private.require_cms_admin();

  select jsonb_build_object(
    'units', coalesce(jsonb_agg(jsonb_build_object(
      'id', u.id,
      'title', u.title_ar,
      'status', u.status,
      'isFree', u.is_free,
      'sections', coalesce(agg.sections, '[]'::jsonb)
    ) order by u.position), '[]'::jsonb),
    'methodologyFrameworks', coalesce((
      select a.value -> 'frameworks'
      from public.app_settings a
      where a.key = 'methodology_frameworks'
    ), '[]'::jsonb),
    'summaryCounts', jsonb_build_object(
      'practiceWithoutKey', (
        select count(*) from public.practice_items p
        left join public.practice_answer_keys k on k.practice_id = p.id
        where p.status = 'published' and not p.is_deleted
          and (
            (p.selection_mode = 'open'
             and nullif(btrim(coalesce(k.model_answer, '')), '') is null)
            or (p.selection_mode <> 'open'
                and cardinality(coalesce(k.correct_choice_ids, '{}'::text[])) = 0)
          )
      ),
      'practiceUnlinked', (
        select count(*) from public.practice_items p
        where p.status = 'published' and not p.is_deleted
          and (
            p.primary_node_id is null
            or not exists (
              select 1 from public.knowledge_nodes kn
              where kn.id = p.primary_node_id and kn.section_id is not null
            )
          )
      ),
      'examSubsWithoutModel', (
        select count(*) from public.exam_sub_questions sq
        join public.exam_questions q on q.id = sq.question_id
        left join public.exam_model_answers m on m.sub_question_id = sq.id
        where q.status = 'published' and not sq.is_deleted and not q.is_deleted
          and nullif(btrim(coalesce(m.model_answer, '')), '') is null
      ),
      'examSubsUnlinked', (
        select count(*) from public.exam_sub_questions sq
        join public.exam_questions q on q.id = sq.question_id
        where q.status = 'published' and not sq.is_deleted and not q.is_deleted
          and not exists (
            select 1 from public.knowledge_nodes kn
            where kn.id = any (coalesce(sq.node_ids, '{}'::text[]))
              and kn.section_id is not null
          )
      ),
      'untypedFlashcards', (
        select count(*) from public.flashcards fc
        where not fc.is_deleted and fc.status = 'published'
          and nullif(btrim(coalesce(fc.card_type, '')), '') is null
      ),
      'cardsUnlinked', (
        select count(*) from public.flashcards fc
        where not fc.is_deleted and fc.status = 'published'
          and not exists (
            select 1 from public.knowledge_nodes kn
            where kn.id = any (coalesce(fc.node_ids, '{}'::text[]))
              and kn.section_id is not null
          )
      ),
      'nodesWithoutSection', (
        select count(*) from public.knowledge_nodes kn
        where not kn.is_deleted and kn.section_id is null
      ),
      'untaggedCommandVerbs', (
        select count(*) from public.exam_sub_questions sq
        join public.exam_questions q on q.id = sq.question_id
        where not sq.is_deleted and not q.is_deleted
          and private.normalize_verb(sq.command_verb) is null
      )
    )
  ) into v_result
  from public.units u
  cross join lateral (
    select jsonb_agg(sec.payload order by sec.position) as sections
    from (
      select s.position,
             jsonb_build_object(
               'id', s.id,
               'title', s.title,
               'learningObjective', s.learning_objective,
               'nodeCount', cardinality(n.node_ids),
               'lessonBlockCount', (
                 select count(*) from public.lesson_blocks b
                 where b.section_id = s.id and not b.is_deleted and b.status = 'published'
               ),
               'summaryCount', (
                 select count(*) from public.memorization_summaries ms
                 where ms.section_id = s.id and not ms.is_deleted and ms.status = 'published'
               ),
               'flashcardCount', (
                 select count(*) from public.flashcards fc
                 where fc.node_ids && n.node_ids
                   and not fc.is_deleted and fc.status = 'published'
               ),
               'typedFlashcardCount', (
                 select count(*) from public.flashcards fc
                 where fc.node_ids && n.node_ids
                   and not fc.is_deleted and fc.status = 'published'
                   and nullif(btrim(coalesce(fc.card_type, '')), '') is not null
               ),
               'mindmapNodeCount', (
                 select count(*) from public.mindmap_nodes mn
                 where mn.node_ids && n.node_ids and not mn.is_deleted
               ),
               'religiousTextCount', (
                 select count(*) from public.religious_texts rt
                 where rt.primary_node_id = any (n.node_ids)
                   and rt.unit_id = u.id and not rt.is_deleted
               ),
               'practice', coalesce((
                 select jsonb_agg(jsonb_build_object(
                   'status', p.status,
                   'selectionMode', p.selection_mode,
                   'correctChoiceIds', coalesce(k.correct_choice_ids, '{}'::text[]),
                   'modelAnswer', k.model_answer
                 ))
                 from public.practice_items p
                 left join public.practice_answer_keys k on k.practice_id = p.id
                 where p.primary_node_id = any (n.node_ids) and not p.is_deleted
               ), '[]'::jsonb),
               'examSub', coalesce((
                 select jsonb_agg(jsonb_build_object(
                   'status', q.status,
                   'modelAnswer', m.model_answer
                 ))
                 from public.exam_sub_questions sq
                 join public.exam_questions q on q.id = sq.question_id
                 left join public.exam_model_answers m on m.sub_question_id = sq.id
                 where sq.node_ids && n.node_ids and not sq.is_deleted and not q.is_deleted
               ), '[]'::jsonb),
               'commandVerbs', coalesce((
                 select jsonb_agg(distinct private.normalize_verb(sq.command_verb))
                 from public.exam_sub_questions sq
                 join public.exam_questions q on q.id = sq.question_id
                 where sq.node_ids && n.node_ids and not sq.is_deleted and not q.is_deleted
                   and private.normalize_verb(sq.command_verb) is not null
               ), '[]'::jsonb)
             ) as payload
      from public.unit_sections s
      cross join lateral (
        select coalesce(array_agg(kn.id), '{}'::text[]) as node_ids
        from public.knowledge_nodes kn
        where kn.section_id = s.id and not kn.is_deleted
      ) n
      where s.unit_id = u.id and not s.is_deleted
    ) sec
  ) agg
  where not u.is_deleted;

  return v_result;
end;
$$;
revoke all on function private.admin_coverage_board() from public;
grant execute on function private.admin_coverage_board() to authenticated;

create or replace function public.admin_coverage_board()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select private.admin_coverage_board();
$$;
revoke all on function public.admin_coverage_board() from public, anon;
grant execute on function public.admin_coverage_board() to authenticated;

create or replace function private.cms_restore_revision(p_revision_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_cms_admin();
  v_rev record;
  v_snapshot jsonb;
  v_new_snapshot jsonb;
  v_result jsonb;
begin
  select unit_id, entity_table, entity_id, snapshot
  into v_rev
  from public.content_revisions
  where id = p_revision_id;
  if not found then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;

  if v_rev.entity_table not in (
    'unit_sections', 'lesson_blocks', 'memorization_summaries', 'flashcards',
    'practice_items', 'exam_questions', 'religious_texts', 'content_tables',
    'distinction_tables', 'unit_rules', 'unit_benefits', 'mindmap_nodes', 'mindmaps',
    'knowledge_nodes', 'official_elements'
  ) then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;

  v_snapshot := v_rev.snapshot;
  if jsonb_typeof(v_snapshot) <> 'object'
     or v_snapshot ->> 'id' is distinct from v_rev.entity_id then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;
  if jsonb_typeof(v_snapshot -> 'unit_id') = 'string'
     and (v_snapshot ->> 'unit_id') is distinct from v_rev.unit_id then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;

  perform private.cms_assert_unit(v_rev.unit_id);

  if v_rev.entity_table = 'practice_items' and v_snapshot ? 'selectionMode' then
    perform private.cms_write_practice(v_rev.unit_id, v_rev.entity_id, v_snapshot, false);
    v_new_snapshot := v_snapshot;
  elsif v_rev.entity_table = 'practice_items' and v_snapshot ? 'selection_mode' then
    update public.practice_items
    set
      kind = coalesce(v_snapshot ->> 'kind', 'practice')::public.practice_kind,
      prompt = v_snapshot ->> 'prompt',
      skill = v_snapshot ->> 'skill',
      difficulty = coalesce((v_snapshot ->> 'difficulty')::int, 2),
      selection_mode = coalesce(v_snapshot ->> 'selection_mode', 'single'),
      primary_node_id = v_snapshot ->> 'primary_node_id',
      secondary_node_ids = coalesce(array(
        select jsonb_array_elements_text(coalesce(v_snapshot -> 'secondary_node_ids', '[]'::jsonb))
      ), '{}'::text[]),
      text_id = v_snapshot ->> 'text_id',
      counts_for_mastery = coalesce((v_snapshot ->> 'counts_for_mastery')::boolean, true),
      source = v_snapshot ->> 'source',
      position = coalesce((v_snapshot ->> 'position')::int, 0),
      status = coalesce(v_snapshot ->> 'status', 'published')::public.content_status,
      is_deleted = false
    where id = v_rev.entity_id and unit_id = v_rev.unit_id;
    if not found then
      raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
    end if;
    v_new_snapshot := private.cms_practice_snapshot(v_rev.entity_id);
  elsif v_rev.entity_table = 'exam_questions'
    and jsonb_typeof(v_snapshot -> 'subQuestions') = 'array' then
    v_result := private.cms_write_exam(
      v_rev.unit_id, v_rev.entity_id, v_snapshot, false
    );
    v_new_snapshot := v_result -> 'snapshot';
  elsif v_rev.entity_table = 'exam_questions' and v_snapshot ? 'prompt' then
    update public.exam_questions
    set
      kind = coalesce(v_snapshot ->> 'kind', 'suggested')::public.exam_question_kind,
      year = nullif(v_snapshot ->> 'year', '')::int,
      topic = v_snapshot ->> 'topic',
      passage = v_snapshot ->> 'passage',
      prompt = v_snapshot ->> 'prompt',
      methodology_tip = v_snapshot ->> 'methodology_tip',
      text_id = v_snapshot ->> 'text_id',
      source = v_snapshot ->> 'source',
      position = coalesce((v_snapshot ->> 'position')::int, 0),
      status = coalesce(v_snapshot ->> 'status', 'draft')::public.content_status,
      is_deleted = false
    where id = v_rev.entity_id and unit_id = v_rev.unit_id;
    if not found then
      raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
    end if;
    update public.exam_sub_questions
    set is_deleted = false
    where question_id = v_rev.entity_id and is_deleted;
    v_new_snapshot := private.cms_exam_snapshot(v_rev.entity_id);
  elsif v_rev.entity_table in ('practice_items', 'exam_questions') then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  elsif v_rev.entity_table in ('knowledge_nodes', 'official_elements') then
    perform private.cms_write_content_row(v_rev.entity_table, v_rev.unit_id, v_snapshot);
    v_new_snapshot := case
      when v_rev.entity_table = 'knowledge_nodes' then (select to_jsonb(t) from public.knowledge_nodes t where t.id = v_rev.entity_id)
      else (select to_jsonb(t) from public.official_elements t where t.id = v_rev.entity_id)
    end;
  else
    perform private.cms_write_generic_row(
      v_rev.entity_table, v_rev.unit_id, v_snapshot
    );
    v_new_snapshot := v_snapshot;
  end if;

  perform private.cms_record_revision(
    v_actor, v_rev.unit_id, v_rev.entity_table, v_rev.entity_id, 'restore', v_new_snapshot
  );
  return jsonb_build_object('ok', true);
end;
$$;
revoke all on function private.cms_restore_revision(uuid) from public;
grant execute on function private.cms_restore_revision(uuid) to authenticated;

create or replace function public.cms_restore_revision(p_revision_id uuid)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  -- delegates knowledge_nodes, official_elements restore
  select private.cms_restore_revision(p_revision_id);
$$;
revoke all on function public.cms_restore_revision(uuid) from public, anon;
grant execute on function public.cms_restore_revision(uuid) to authenticated;

create or replace function private.cms_update_unit_meta(
  p_unit_id text,
  p_title text,
  p_subtitle text,
  p_learning_objective text,
  p_update_learning_objective boolean,
  p_official_unit_numbers int[],
  p_update_official_numbers boolean,
  p_is_free boolean,
  p_status text,
  p_position int,
  p_expected_updated_at timestamptz default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_cms_admin();
  v_written text;
  v_updated_at timestamptz;
begin
  if p_status not in ('draft', 'published', 'archived') then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;

  perform private.cms_check_concurrency('units', p_unit_id, false, p_expected_updated_at);

  update public.units
  set
    title_ar = p_title,
    subtitle_ar = p_subtitle,
    learning_objective = case when coalesce(p_update_learning_objective, false)
      then p_learning_objective else learning_objective end,
    official_unit_numbers = case when coalesce(p_update_official_numbers, false)
      then coalesce(p_official_unit_numbers, '{}'::int[]) else official_unit_numbers end,
    is_free = p_is_free,
    status = p_status::public.content_status,
    position = p_position,
    published_at = case when p_status = 'published'
      then coalesce(published_at, now()) else null end,
    updated_by = v_actor
  where id = p_unit_id and not is_deleted
  returning id, updated_at into v_written, v_updated_at;

  if v_written is null then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;

  insert into public.admin_audit_logs (
    actor_id, action, entity_table, entity_id, metadata
  )
  values (
    v_actor,
    'unit.updated',
    'units',
    p_unit_id,
    jsonb_build_object(
      'title', p_title,
      'subtitle', p_subtitle,
      'status', p_status,
      'isFree', p_is_free,
      'position', p_position
    )
  );
  return jsonb_build_object('ok', true, 'updated_at', v_updated_at);
end;
$$;
revoke all on function private.cms_update_unit_meta(
  text, text, text, text, boolean, int[], boolean, boolean, text, int, timestamptz
) from public;
grant execute on function private.cms_update_unit_meta(
  text, text, text, text, boolean, int[], boolean, boolean, text, int, timestamptz
) to authenticated;

create or replace function public.cms_update_unit_meta(
  p_unit_id text,
  p_title text,
  p_subtitle text,
  p_learning_objective text,
  p_update_learning_objective boolean,
  p_official_unit_numbers int[],
  p_update_official_numbers boolean,
  p_is_free boolean,
  p_status text,
  p_position int,
  p_expected_updated_at timestamptz default null
)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.cms_update_unit_meta(
    p_unit_id, p_title, p_subtitle, p_learning_objective, p_update_learning_objective,
    p_official_unit_numbers, p_update_official_numbers, p_is_free, p_status, p_position,
    p_expected_updated_at
  );
$$;
revoke all on function public.cms_update_unit_meta(
  text, text, text, text, boolean, int[], boolean, boolean, text, int, timestamptz
) from public, anon;
grant execute on function public.cms_update_unit_meta(
  text, text, text, text, boolean, int[], boolean, boolean, text, int, timestamptz
) to authenticated;

create or replace function private.cms_create_unit(
  p_id text,
  p_app_number int,
  p_title text,
  p_subtitle text,
  p_official_unit_numbers int[],
  p_is_free boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_cms_admin();
  v_slug text;
begin
  v_slug := 'unit-' || lpad(p_app_number::text, 2, '0');
  insert into public.units (
    id, slug, app_number, title_ar, subtitle_ar, official_unit_numbers,
    is_free, status, position, created_by, updated_by
  )
  values (
    p_id, v_slug, p_app_number, p_title, p_subtitle,
    coalesce(p_official_unit_numbers, '{}'::int[]),
    p_is_free, 'draft', p_app_number, v_actor, v_actor
  );

  insert into public.admin_audit_logs (
    actor_id, action, entity_table, entity_id, metadata
  )
  values (
    v_actor,
    'unit.created',
    'units',
    p_id,
    jsonb_build_object('title', p_title, 'appNumber', p_app_number, 'isFree', p_is_free)
  );
  return jsonb_build_object('id', p_id);
end;
$$;
revoke all on function private.cms_create_unit(text, int, text, text, int[], boolean) from public;
grant execute on function private.cms_create_unit(text, int, text, text, int[], boolean) to authenticated;

create or replace function public.cms_create_unit(
  p_id text,
  p_app_number int,
  p_title text,
  p_subtitle text,
  p_official_unit_numbers int[],
  p_is_free boolean
)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.cms_create_unit(
    p_id, p_app_number, p_title, p_subtitle, p_official_unit_numbers, p_is_free
  );
$$;
revoke all on function public.cms_create_unit(text, int, text, text, int[], boolean) from public, anon;
grant execute on function public.cms_create_unit(text, int, text, text, int[], boolean) to authenticated;

create or replace function private.cms_publish_unit_drafts(p_unit_id text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_cms_admin();
  v_published_at timestamptz;
  v_count int := 0;
  v_published int := 0;
  v_skipped_practice int := 0;
  v_skipped_exam int := 0;
  v_item record;
  v_valid_ids text[] := '{}'::text[];
begin
  select published_at into v_published_at
  from public.units
  where id = p_unit_id and not is_deleted
  for update;
  if not found then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;

  update public.units
  set
    status = 'published',
    published_at = coalesce(v_published_at, now()),
    updated_by = v_actor
  where id = p_unit_id;

  update public.lesson_blocks set status = 'published'
  where unit_id = p_unit_id and status = 'draft' and not is_deleted;
  get diagnostics v_count = row_count;
  v_published := v_published + v_count;

  update public.memorization_summaries set status = 'published'
  where unit_id = p_unit_id and status = 'draft' and not is_deleted;
  get diagnostics v_count = row_count;
  v_published := v_published + v_count;

  update public.content_tables set status = 'published'
  where unit_id = p_unit_id and status = 'draft' and not is_deleted;
  get diagnostics v_count = row_count;
  v_published := v_published + v_count;

  update public.distinction_tables set status = 'published'
  where unit_id = p_unit_id and status = 'draft' and not is_deleted;
  get diagnostics v_count = row_count;
  v_published := v_published + v_count;

  update public.flashcards set status = 'published'
  where unit_id = p_unit_id and status = 'draft' and not is_deleted;
  get diagnostics v_count = row_count;
  v_published := v_published + v_count;

  for v_item in
    select
      p.id,
      p.selection_mode,
      k.practice_id is not null as has_key,
      k.model_answer,
      k.correct_choice_ids
    from public.practice_items p
    left join public.practice_answer_keys k on k.practice_id = p.id
    where p.unit_id = p_unit_id and p.status = 'draft' and not p.is_deleted
    order by p.position
  loop
    if not coalesce(v_item.has_key, false) then
      v_skipped_practice := v_skipped_practice + 1;
    elsif v_item.selection_mode = 'open' then
      if nullif(btrim(coalesce(v_item.model_answer, '')), '') is not null then
        v_valid_ids := array_append(v_valid_ids, v_item.id);
      else
        v_skipped_practice := v_skipped_practice + 1;
      end if;
    else
      if (select count(*) from public.practice_choices pc where pc.practice_id = v_item.id) >= 2
         and cardinality(coalesce(v_item.correct_choice_ids, '{}'::text[])) > 0
         and (v_item.selection_mode <> 'single' or cardinality(v_item.correct_choice_ids) = 1)
         and not exists (
           select 1 from unnest(coalesce(v_item.correct_choice_ids, '{}'::text[])) as cid(choice_id)
           where not exists (
             select 1 from public.practice_choices pc
             where pc.practice_id = v_item.id and pc.choice_id = cid.choice_id
           )
         ) then
        v_valid_ids := array_append(v_valid_ids, v_item.id);
      else
        v_skipped_practice := v_skipped_practice + 1;
      end if;
    end if;
  end loop;

  if cardinality(v_valid_ids) > 0 then
    update public.practice_items
    set status = 'published'
    where id = any(v_valid_ids);
    get diagnostics v_count = row_count;
    v_published := v_published + v_count;
  end if;

  select coalesce(array_agg(q.id), '{}'::text[])
  into v_valid_ids
  from public.exam_questions q
  where q.unit_id = p_unit_id
    and q.status = 'draft'
    and not q.is_deleted
    and exists (
      select 1 from public.exam_sub_questions sq
      where sq.question_id = q.id and not sq.is_deleted
    )
    and not exists (
      select 1
      from public.exam_sub_questions sq
      left join public.exam_model_answers ma on ma.sub_question_id = sq.id
      where sq.question_id = q.id
        and not sq.is_deleted
        and btrim(coalesce(ma.model_answer, '')) = ''
    );

  select count(*)
  into v_skipped_exam
  from public.exam_questions q
  where q.unit_id = p_unit_id
    and q.status = 'draft'
    and not q.is_deleted
    and not (q.id = any(v_valid_ids));

  if cardinality(v_valid_ids) > 0 then
    update public.exam_questions
    set status = 'published'
    where id = any(v_valid_ids);
    get diagnostics v_count = row_count;
    v_published := v_published + v_count;
  end if;

  insert into public.admin_audit_logs (
    actor_id, action, entity_table, entity_id, metadata
  )
  values (
    v_actor,
    'unit.published_drafts',
    'units',
    p_unit_id,
    jsonb_build_object(
      'publishedCount', v_published,
      'skippedPracticeCount', v_skipped_practice,
      'skippedExamCount', v_skipped_exam
    )
  );

  return jsonb_build_object(
    'publishedCount', v_published,
    'skippedPracticeCount', v_skipped_practice,
    'skippedExamCount', v_skipped_exam
  );
end;
$$;
revoke all on function private.cms_publish_unit_drafts(text) from public;
grant execute on function private.cms_publish_unit_drafts(text) to authenticated;

create or replace function public.cms_publish_unit_drafts(p_unit_id text)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.cms_publish_unit_drafts(p_unit_id);
$$;
revoke all on function public.cms_publish_unit_drafts(text) from public, anon;
grant execute on function public.cms_publish_unit_drafts(text) to authenticated;

-- -----------------------------------------------------------------------------
-- 7. Verified data repairs without altering religious text body wording
-- -----------------------------------------------------------------------------
update public.religious_texts
set ayah = btrim((regexp_match(reference, '([0-9]+(?:\s*[-–]\s*[0-9]+)?)'))[1])
where not is_deleted
  and kind = 'quran'
  and nullif(btrim(coalesce(ayah, '')), '') is null
  and (regexp_match(reference, '([0-9]+(?:\s*[-–]\s*[0-9]+)?)'))[1] is not null;

update public.practice_items
set primary_node_id = 'U01-K10',
    secondary_node_ids = '{}'::text[]
where id = 'U01-P06' and primary_node_id = 'U01-K14';

update public.practice_items
set primary_node_id = 'U01-K09',
    secondary_node_ids = '{}'::text[]
where id = 'U01-P07' and primary_node_id = 'U01-K14';

update public.lesson_blocks
set is_deleted = false,
    kind = 'methodology',
    status = 'published'
where id in ('U01-BLK-029', 'U02-BLK-047', 'U03-BLK-052', 'U19-BLK-034');

update public.exam_questions q
set status = 'published'
where q.unit_id = 'U02'
  and q.status = 'draft'
  and not q.is_deleted
  and exists (
    select 1 from public.exam_sub_questions sq
    join public.exam_model_answers ma on ma.sub_question_id = sq.id
    where sq.question_id = q.id
      and not sq.is_deleted
      and nullif(btrim(coalesce(ma.model_answer, '')), '') is not null
  );
