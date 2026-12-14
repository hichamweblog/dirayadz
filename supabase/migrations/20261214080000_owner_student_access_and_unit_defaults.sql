-- Diraya — Grant owner role student access to all non-deleted units (including draft previews)
-- and fix initial free-unit flags / positions on imported units.

-- ---------------------------------------------------------------------------
-- 1. Fix imported free-unit flags & default unit ordering
-- ---------------------------------------------------------------------------
update public.units
set is_free = true
where id in ('U01', 'U02') and not is_free;

update public.units
set position = app_number
where position = 0 and app_number > 0;

-- ---------------------------------------------------------------------------
-- 2. Owner account helper (DB-verified role = 'owner' from admin_roles)
-- ---------------------------------------------------------------------------
create or replace function public.is_owner_account()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select auth.uid()) is not null
    and exists (
      select 1 from public.admin_roles
      where user_id = (select auth.uid()) and role = 'owner'
    );
$$;

-- Owner accounts can open all non-deleted units as a student (free, paid, published,
-- or draft preview). Regular students remain strictly gated by published status + free/subscription.
create or replace function public.can_access_unit(p_unit_id text)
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
      and (
        public.is_owner_account()
        or (
          u.status = 'published'
          and (
            u.is_free
            or public.has_active_subscription((select auth.uid()), public.current_season_id())
          )
        )
      )
  );
$$;

-- ---------------------------------------------------------------------------
-- 3. Update student SELECT policies so owner sees all units and draft/published items
-- ---------------------------------------------------------------------------
drop policy if exists units_student_read on public.units;
create policy units_student_read on public.units for select
  using (
    (status = 'published' and not is_deleted)
    or (not is_deleted and public.is_owner_account())
    or public.is_admin()
  );

do $$
declare
  t text;
begin
  foreach t in array array[
    'lesson_blocks','memorization_summaries','content_tables','distinction_tables',
    'flashcards','practice_items','exam_questions'
  ]
  loop
    execute format('drop policy if exists %I_student_read on public.%I', t, t);
    execute format(
      'create policy %I_student_read on public.%I for select using (not is_deleted and (status = ''published'' or public.is_owner_account()) and public.can_access_unit(unit_id))',
      t, t
    );
  end loop;
end;
$$;

drop policy if exists practice_choices_student_read on public.practice_choices;
create policy practice_choices_student_read on public.practice_choices for select
  using (
    exists (
      select 1 from public.practice_items p
      where p.id = practice_id
        and (p.status = 'published' or public.is_owner_account())
        and not p.is_deleted
        and public.can_access_unit(p.unit_id)
    )
  );

drop policy if exists exam_sub_questions_student_read on public.exam_sub_questions;
create policy exam_sub_questions_student_read on public.exam_sub_questions for select
  using (
    not is_deleted and exists (
      select 1 from public.exam_questions q
      where q.id = question_id
        and (q.status = 'published' or public.is_owner_account())
        and not q.is_deleted
        and public.can_access_unit(q.unit_id)
    )
  );

-- ---------------------------------------------------------------------------
-- 4. Allow owner to exercise practice, exam, and FSRS RPCs on draft/paid units
-- ---------------------------------------------------------------------------
create or replace function public.submit_practice_attempt(
  p_practice_id text,
  p_choice_ids text[],
  p_student_answer text,
  p_idempotency_key uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_season uuid := public.current_season_id();
  v_unit text;
  v_mode text;
  v_correct text[];
  v_model_answer text;
  v_criteria text[];
  v_explanation text;
  v_selected text[] := coalesce(p_choice_ids, '{}'::text[]);
  v_attempt_id uuid;
  v_is_correct boolean;
  v_existing record;
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED' using errcode = '42501';
  end if;
  if v_season is null then
    raise exception 'NO_ACTIVE_SEASON' using errcode = 'P0001';
  end if;

  select p.unit_id, p.selection_mode into v_unit, v_mode
  from public.practice_items p
  where p.id = p_practice_id
    and not p.is_deleted
    and (p.status = 'published' or public.is_owner_account());

  if v_unit is null then
    raise exception 'QUESTION_NOT_FOUND' using errcode = 'P0001';
  end if;
  if not public.can_access_unit(v_unit) then
    raise exception 'UNIT_LOCKED' using errcode = '42501';
  end if;

  select k.correct_choice_ids, k.model_answer, k.self_check_criteria, k.explanation
  into v_correct, v_model_answer, v_criteria, v_explanation
  from public.practice_answer_keys k
  where k.practice_id = p_practice_id;

  if not found then
    raise exception 'ANSWER_KEY_MISSING' using errcode = 'P0001';
  end if;

  if v_mode = 'open' then
    if nullif(btrim(coalesce(p_student_answer, '')), '') is null then
      raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
    end if;
    if nullif(btrim(coalesce(v_model_answer, '')), '') is null then
      raise exception 'ANSWER_KEY_MISSING' using errcode = 'P0001';
    end if;
    if cardinality(v_selected) > 0 then
      raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
    end if;
    v_is_correct := null;
  else
    if cardinality(v_correct) = 0 then
      raise exception 'ANSWER_KEY_MISSING' using errcode = 'P0001';
    end if;
    if cardinality(v_selected) = 0
       or cardinality(v_selected) <> (select count(distinct choice_id) from unnest(v_selected) as choice_id) then
      raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
    end if;
    if exists (
      select 1 from unnest(v_selected) as submitted(choice_id)
      where not exists (
        select 1 from public.practice_choices c
        where c.practice_id = p_practice_id and c.choice_id = submitted.choice_id
      )
    ) then
      raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
    end if;
    v_is_correct := cardinality(v_correct) = cardinality(v_selected)
      and v_correct <@ v_selected and v_selected <@ v_correct;
  end if;

  insert into public.practice_attempts (
    user_id, season_id, practice_item_id, unit_id, selected_choice_ids,
    student_answer, is_correct, model_answer_revealed_at, idempotency_key
  )
  values (
    v_uid, v_season, p_practice_id, v_unit, v_selected,
    nullif(btrim(coalesce(p_student_answer, '')), ''), v_is_correct, now(), p_idempotency_key
  )
  on conflict (user_id, idempotency_key) do nothing
  returning id into v_attempt_id;

  if v_attempt_id is null then
    select a.id, a.is_correct, a.selected_choice_ids, a.student_answer, a.self_assessment
    into v_existing
    from public.practice_attempts a
    where a.user_id = v_uid and a.idempotency_key = p_idempotency_key;

    return jsonb_build_object(
      'already_submitted', true,
      'attempt_id', v_existing.id,
      'selected_choice_ids', v_existing.selected_choice_ids,
      'student_answer', v_existing.student_answer,
      'is_correct', v_existing.is_correct,
      'correct_choice_ids', v_correct,
      'model_answer', v_model_answer,
      'self_check_criteria', v_criteria,
      'explanation', v_explanation,
      'self_assessment', v_existing.self_assessment
    );
  end if;

  return jsonb_build_object(
    'already_submitted', false,
    'attempt_id', v_attempt_id,
    'selected_choice_ids', v_selected,
    'student_answer', nullif(btrim(coalesce(p_student_answer, '')), ''),
    'is_correct', v_is_correct,
    'correct_choice_ids', v_correct,
    'model_answer', v_model_answer,
    'self_check_criteria', v_criteria,
    'explanation', v_explanation,
    'self_assessment', null
  );
end;
$$;

revoke all on function public.submit_practice_attempt(text, text[], text, uuid) from anon;

create or replace function public.record_exam_attempt(
  p_sub_question_id text,
  p_student_answer text,
  p_idempotency_key uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_season uuid := public.current_season_id();
  v_unit text;
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED' using errcode = '42501';
  end if;

  select q.unit_id into v_unit
  from public.exam_sub_questions sq
  join public.exam_questions q on q.id = sq.question_id
  where sq.id = p_sub_question_id
    and not sq.is_deleted
    and (q.status = 'published' or public.is_owner_account())
    and not q.is_deleted;

  if v_unit is null then
    raise exception 'QUESTION_NOT_FOUND' using errcode = 'P0001';
  end if;
  if not public.can_access_unit(v_unit) then
    raise exception 'UNIT_LOCKED' using errcode = '42501';
  end if;

  insert into public.exam_attempts (
    user_id, season_id, sub_question_id, unit_id, student_answer, idempotency_key
  )
  values (v_uid, v_season, p_sub_question_id, v_unit, nullif(btrim(coalesce(p_student_answer, '')), ''), p_idempotency_key)
  on conflict (user_id, idempotency_key) do update
    set student_answer = coalesce(excluded.student_answer, public.exam_attempts.student_answer)
  returning id into v_id;

  return jsonb_build_object('attempt_id', v_id);
end;
$$;

revoke all on function public.record_exam_attempt(text, text, uuid) from anon;

create or replace function public.reveal_exam_model_answer(p_attempt_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_attempt record;
  v_unit text;
  v_answer text;
  v_criteria text[];
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED' using errcode = '42501';
  end if;

  select a.*, sq.question_id into v_attempt
  from public.exam_attempts a
  join public.exam_sub_questions sq on sq.id = a.sub_question_id
  where a.id = p_attempt_id and a.user_id = v_uid
  for update of a;

  if not found then
    raise exception 'ATTEMPT_NOT_FOUND' using errcode = '42501';
  end if;

  select q.unit_id into v_unit
  from public.exam_questions q
  where q.id = v_attempt.question_id
    and (q.status = 'published' or public.is_owner_account())
    and not q.is_deleted;

  if v_unit is null then
    raise exception 'QUESTION_NOT_FOUND' using errcode = 'P0001';
  end if;
  if not public.can_access_unit(v_unit) then
    raise exception 'UNIT_LOCKED' using errcode = '42501';
  end if;

  select m.model_answer, m.self_check_criteria into v_answer, v_criteria
  from public.exam_model_answers m
  where m.sub_question_id = v_attempt.sub_question_id;

  if v_answer is null then
    raise exception 'MODEL_ANSWER_MISSING' using errcode = 'P0001';
  end if;

  update public.exam_attempts
  set model_answer_revealed_at = coalesce(model_answer_revealed_at, now())
  where id = p_attempt_id;

  return jsonb_build_object(
    'attempt_id', p_attempt_id,
    'student_answer', v_attempt.student_answer,
    'model_answer', v_answer,
    'self_check_criteria', coalesce(v_criteria, '{}'),
    'self_assessment', v_attempt.self_assessment
  );
end;
$$;

revoke all on function public.reveal_exam_model_answer(uuid) from anon;

create or replace function public.record_fsrs_review(
  p_card_id text,
  p_rating text,
  p_review_event_id uuid,
  p_state jsonb,
  p_due_at timestamptz,
  p_log jsonb,
  p_model_version text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_season uuid := public.current_season_id();
  v_unit text;
  v_inserted_id uuid;
  v_previous jsonb;
  v_due timestamptz;
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED' using errcode = '42501';
  end if;
  if p_rating not in ('again', 'hard', 'good', 'easy') then
    raise exception 'INVALID_RATING' using errcode = '22023';
  end if;

  select f.unit_id into v_unit
  from public.flashcards f
  where f.id = p_card_id
    and not f.is_deleted
    and (f.status = 'published' or public.is_owner_account());

  if v_unit is null then
    raise exception 'CARD_NOT_FOUND' using errcode = 'P0001';
  end if;
  if not public.can_access_unit(v_unit) then
    raise exception 'UNIT_LOCKED' using errcode = '42501';
  end if;

  insert into public.fsrs_review_logs (
    user_id, season_id, card_id, review_event_id, rating, next_state, model_version
  )
  values (v_uid, v_season, p_card_id, p_review_event_id, p_rating, p_state, p_model_version)
  on conflict (user_id, review_event_id) do nothing
  returning id into v_inserted_id;

  if v_inserted_id is null then
    select due_at into v_due
    from public.user_card_states
    where user_id = v_uid and season_id = v_season and card_id = p_card_id;

    return jsonb_build_object('recorded', false, 'due_at', v_due);
  end if;

  select state into v_previous
  from public.user_card_states
  where user_id = v_uid and season_id = v_season and card_id = p_card_id;

  update public.fsrs_review_logs
  set previous_state = v_previous
  where id = v_inserted_id;

  insert into public.user_card_states (
    user_id, season_id, card_id, unit_id, state, due_at, last_review_at,
    reps, lapses, stability, difficulty, fsrs_model_version, updated_at
  )
  values (
    v_uid, v_season, p_card_id, v_unit, p_state, p_due_at, now(),
    coalesce((p_log ->> 'reps')::int, 1),
    coalesce((p_log ->> 'lapses')::int, 0),
    coalesce((p_log ->> 'stability')::double precision, 0),
    coalesce((p_log ->> 'difficulty')::double precision, 0),
    p_model_version, now()
  )
  on conflict (user_id, season_id, card_id) do update
    set state = excluded.state,
        due_at = excluded.due_at,
        last_review_at = excluded.last_review_at,
        reps = excluded.reps,
        lapses = excluded.lapses,
        stability = excluded.stability,
        difficulty = excluded.difficulty,
        fsrs_model_version = excluded.fsrs_model_version,
        updated_at = now();

  return jsonb_build_object('recorded', true, 'due_at', p_due_at);
end;
$$;

revoke all on function public.record_fsrs_review(text, text, uuid, jsonb, timestamptz, jsonb, text) from anon;
