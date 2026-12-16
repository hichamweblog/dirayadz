-- =============================================================================
-- Migration: 20261216140000_interactive_practice_and_ux_flow.sql
-- Purpose:
--   1. Add structured zero-typing interactive practice modes to practice_items /
--      practice_answer_keys (`true_false`, `word_bank`, `categorization`, `matching`).
--   2. Support grouped multi-part exam questions in session_payload and
--      reveal_session_answer (`sub_questions` & `sub_answers`).
--   3. Support `p_retry_wrong` in start_learning_session + graceful fallback when
--      all eligible unit items were recently practiced within cooldown hours.
--   4. Update CMS writers, snapshot/restore, publish validator, and coverage board.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Schema additions (additive & backward-compatible)
-- -----------------------------------------------------------------------------
alter table public.practice_items
  add column if not exists interaction_data jsonb;

alter table public.practice_answer_keys
  add column if not exists answer_spec jsonb;

do $$ begin
  alter table public.practice_items
    drop constraint if exists practice_items_selection_mode_check;
  alter table public.practice_items
    add constraint practice_items_selection_mode_check
      check (
        selection_mode in (
          'single',
          'multiple',
          'true_false',
          'word_bank',
          'categorization',
          'matching',
          'fill_blank',
          'open'
        )
      );
end $$;

create index if not exists practice_attempts_user_unit_item_created_idx
  on public.practice_attempts (user_id, unit_id, practice_item_id, created_at desc);

-- -----------------------------------------------------------------------------
-- 2. Shared validation & server-side grading for interactive practice modes
-- -----------------------------------------------------------------------------
create or replace function private.is_valid_interactive_practice(
  p_mode text,
  p_interaction jsonb,
  p_spec jsonb
)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_blanks_count int;
  v_cat_ids text[];
  v_item_ids text[];
  v_left_ids text[];
  v_right_ids text[];
begin
  if jsonb_typeof(p_interaction) <> 'object' or jsonb_typeof(p_spec) <> 'object' then
    return false;
  end if;

  if p_mode = 'word_bank' then
    if (p_interaction ->> 'mode') is distinct from 'word_bank'
       or jsonb_typeof(p_interaction -> 'bank') <> 'array'
       or jsonb_array_length(p_interaction -> 'bank') < 2
       or jsonb_typeof(p_spec -> 'blanks') <> 'array' then
      return false;
    end if;
    begin
      v_blanks_count := (p_interaction ->> 'blanksCount')::int;
    exception when others then
      return false;
    end;
    if v_blanks_count < 1
       or jsonb_array_length(p_spec -> 'blanks') <> v_blanks_count then
      return false;
    end if;
    return not exists (
      select 1
      from jsonb_array_elements_text(p_spec -> 'blanks') as b
      where nullif(btrim(b), '') is null
    );
  elsif p_mode = 'categorization' then
    if (p_interaction ->> 'mode') is distinct from 'categorization'
       or jsonb_typeof(p_interaction -> 'categories') <> 'array'
       or jsonb_typeof(p_interaction -> 'items') <> 'array'
       or jsonb_array_length(p_interaction -> 'categories') < 2
       or jsonb_array_length(p_interaction -> 'items') < 2
       or jsonb_typeof(p_spec -> 'mapping') <> 'object' then
      return false;
    end if;

    select coalesce(array_agg(c ->> 'id'), '{}'::text[])
      into v_cat_ids
    from jsonb_array_elements(p_interaction -> 'categories') as c
    where nullif(btrim(coalesce(c ->> 'id', '')), '') is not null
      and nullif(btrim(coalesce(c ->> 'label', '')), '') is not null;

    select coalesce(array_agg(it ->> 'id'), '{}'::text[])
      into v_item_ids
    from jsonb_array_elements(p_interaction -> 'items') as it
    where nullif(btrim(coalesce(it ->> 'id', '')), '') is not null
      and nullif(btrim(coalesce(it ->> 'text', '')), '') is not null;

    if cardinality(v_cat_ids) <> jsonb_array_length(p_interaction -> 'categories')
       or cardinality(v_item_ids) <> jsonb_array_length(p_interaction -> 'items')
       or (select count(distinct x) from unnest(v_cat_ids) as x) <> cardinality(v_cat_ids)
       or (select count(distinct x) from unnest(v_item_ids) as x) <> cardinality(v_item_ids) then
      return false;
    end if;

    return not exists (
      select 1 from unnest(v_item_ids) as item_id
      where coalesce((p_spec -> 'mapping') ->> item_id, '') <> all(v_cat_ids)
    ) and (
      select count(*) from jsonb_object_keys(p_spec -> 'mapping')
    ) = cardinality(v_item_ids);
  elsif p_mode = 'matching' then
    if (p_interaction ->> 'mode') is distinct from 'matching'
       or jsonb_typeof(p_interaction -> 'left') <> 'array'
       or jsonb_typeof(p_interaction -> 'right') <> 'array'
       or jsonb_array_length(p_interaction -> 'left') < 2
       or jsonb_array_length(p_interaction -> 'right') < 2
       or jsonb_typeof(p_spec -> 'pairs') <> 'object' then
      return false;
    end if;

    select coalesce(array_agg(l ->> 'id'), '{}'::text[])
      into v_left_ids
    from jsonb_array_elements(p_interaction -> 'left') as l
    where nullif(btrim(coalesce(l ->> 'id', '')), '') is not null
      and nullif(btrim(coalesce(l ->> 'text', '')), '') is not null;

    select coalesce(array_agg(r ->> 'id'), '{}'::text[])
      into v_right_ids
    from jsonb_array_elements(p_interaction -> 'right') as r
    where nullif(btrim(coalesce(r ->> 'id', '')), '') is not null
      and nullif(btrim(coalesce(r ->> 'text', '')), '') is not null;

    if cardinality(v_left_ids) <> jsonb_array_length(p_interaction -> 'left')
       or cardinality(v_right_ids) <> jsonb_array_length(p_interaction -> 'right')
       or (select count(distinct x) from unnest(v_left_ids) as x) <> cardinality(v_left_ids)
       or (select count(distinct x) from unnest(v_right_ids) as x) <> cardinality(v_right_ids) then
      return false;
    end if;

    return not exists (
      select 1 from unnest(v_left_ids) as left_id
      where coalesce((p_spec -> 'pairs') ->> left_id, '') <> all(v_right_ids)
    ) and (
      select count(*) from jsonb_object_keys(p_spec -> 'pairs')
    ) = cardinality(v_left_ids);
  end if;

  return false;
end;
$$;
revoke all on function private.is_valid_interactive_practice(text, jsonb, jsonb) from public;
grant execute on function private.is_valid_interactive_practice(text, jsonb, jsonb)
  to authenticated, service_role;

create or replace function private.grade_interactive_practice_answer(
  p_mode text,
  p_student_answer text,
  p_answer_spec jsonb
)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_student jsonb;
  v_expected jsonb;
  v_submitted jsonb;
  v_len int;
  v_idx int;
begin
  if nullif(btrim(coalesce(p_student_answer, '')), '') is null then
    raise exception 'ANSWER_REQUIRED' using errcode = 'P0001';
  end if;

  begin
    v_student := p_student_answer::jsonb;
  exception when invalid_text_representation then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end;

  if jsonb_typeof(v_student) <> 'object' then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;

  if p_mode = 'word_bank' then
    v_expected := coalesce(p_answer_spec -> 'blanks', '[]'::jsonb);
    v_submitted := coalesce(v_student -> 'blanks', '[]'::jsonb);
    if jsonb_typeof(v_expected) <> 'array' or jsonb_typeof(v_submitted) <> 'array' then
      raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
    end if;
    v_len := jsonb_array_length(v_expected);
    if v_len = 0 then
      raise exception 'ANSWER_KEY_MISSING' using errcode = 'P0001';
    end if;
    if jsonb_array_length(v_submitted) <> v_len then
      raise exception 'ANSWER_REQUIRED' using errcode = 'P0001';
    end if;
    for v_idx in 0 .. (v_len - 1) loop
      if nullif(btrim(coalesce(v_submitted ->> v_idx, '')), '') is null then
        raise exception 'ANSWER_REQUIRED' using errcode = 'P0001';
      end if;
    end loop;
    for v_idx in 0 .. (v_len - 1) loop
      if not private.match_fill_blank_answer(v_submitted ->> v_idx, v_expected ->> v_idx) then
        return false;
      end if;
    end loop;
    return true;
  elsif p_mode = 'categorization' then
    v_expected := coalesce(p_answer_spec -> 'mapping', '{}'::jsonb);
    v_submitted := coalesce(v_student -> 'assignments', '{}'::jsonb);
    if jsonb_typeof(v_expected) <> 'object' or jsonb_typeof(v_submitted) <> 'object' then
      raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
    end if;
    if (select count(*) from jsonb_object_keys(v_expected)) = 0 then
      raise exception 'ANSWER_KEY_MISSING' using errcode = 'P0001';
    end if;
    if (select count(*) from jsonb_object_keys(v_submitted))
       < (select count(*) from jsonb_object_keys(v_expected)) then
      raise exception 'ANSWER_REQUIRED' using errcode = 'P0001';
    end if;
    return v_submitted = v_expected;
  elsif p_mode = 'matching' then
    v_expected := coalesce(p_answer_spec -> 'pairs', '{}'::jsonb);
    v_submitted := coalesce(v_student -> 'pairs', '{}'::jsonb);
    if jsonb_typeof(v_expected) <> 'object' or jsonb_typeof(v_submitted) <> 'object' then
      raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
    end if;
    if (select count(*) from jsonb_object_keys(v_expected)) = 0 then
      raise exception 'ANSWER_KEY_MISSING' using errcode = 'P0001';
    end if;
    if (select count(*) from jsonb_object_keys(v_submitted))
       < (select count(*) from jsonb_object_keys(v_expected)) then
      raise exception 'ANSWER_REQUIRED' using errcode = 'P0001';
    end if;
    return v_submitted = v_expected;
  end if;

  raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
end;
$$;
revoke all on function private.grade_interactive_practice_answer(text, text, jsonb) from public;
grant execute on function private.grade_interactive_practice_answer(text, text, jsonb)
  to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 3. Session payload & reveal upgrades (interaction_data + grouped exam parts)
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
          'interaction_data', p.interaction_data,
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
          'sub_questions', coalesce((
            select jsonb_agg(
              jsonb_strip_nulls(jsonb_build_object(
                'id', sq2.id,
                'label', sq2.label,
                'command_verb', sq2.command_verb,
                'prompt', sq2.prompt,
                'position', sq2.position
              ))
              order by sq2.position, sq2.id
            )
            from public.exam_sub_questions sq2
            where sq2.question_id = q.id and not sq2.is_deleted
          ), '[]'::jsonb),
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
      'remaining', greatest(v_session.total - v_answered, 0)
    ),
    'outcomes', coalesce(v_outcomes, '{}'::jsonb)
  );
end;
$$;
revoke all on function private.session_payload(uuid) from public;
grant execute on function private.session_payload(uuid) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 4. Start Learning Session: retry wrong + grouped multi-part exams + cooldown fallback
-- -----------------------------------------------------------------------------
drop function if exists public.start_learning_session(text, public.session_mode, public.session_stage, text);
drop function if exists private.start_learning_session(text, public.session_mode, public.session_stage, text);

create or replace function private.start_learning_session(
  p_unit_id text,
  p_mode public.session_mode,
  p_stage public.session_stage default null,
  p_section_id text default null,
  p_retry_wrong boolean default false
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
  v_retry_wrong boolean := coalesce(p_retry_wrong, false);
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
  if v_section is not null and not exists (
    select 1 from public.unit_sections s
    where s.id = v_section and s.unit_id = p_unit_id and not s.is_deleted
  ) then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;
  if v_retry_wrong and p_mode = 'exam' then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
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

  if v_retry_wrong then
    update public.learning_sessions
       set status = 'abandoned',
           completed_at = now()
     where user_id = v_uid
       and unit_id = p_unit_id
       and mode = p_mode
       and status = 'active'
       and stage is not distinct from v_stage
       and section_id is not distinct from v_section;
  else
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
  end if;

  insert into public.learning_sessions (
    user_id, season_id, unit_id, section_id, mode, stage, policy, expires_at
  )
  values (
    v_uid, v_season, p_unit_id, v_section, p_mode, v_stage,
    jsonb_build_object(
      'size', v_size,
      'ttl_minutes', v_ttl,
      'max_consecutive_from_section', v_max_run,
      'retry_wrong', v_retry_wrong
    ),
    now() + make_interval(mins => v_ttl)
  )
  returning id into v_session_id;

  if p_mode = 'exam' then
    -- One grouped session slot per exam question (even when multi-part a/b/c).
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
      select candidate.*,
             row_number() over (
               partition by candidate.section_id
               order by candidate.q_position, candidate.q_id
             ) as within_section
      from (
        select distinct on (q.id)
               sq.id,
               q.id as q_id,
               q.unit_id,
               coalesce(kn.section_id, '') as section_id,
               cardinality(coalesce(m.self_check_criteria, '{}'::text[])) > 0 as has_criteria,
               q.position as q_position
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
            select 1
            from public.exam_attempts a
            join public.exam_sub_questions sq_other on sq_other.id = a.sub_question_id
            where a.user_id = v_uid
              and sq_other.question_id = q.id
              and a.attempted_at > now() - make_interval(hours => v_recent_hours)
          )
        order by q.id, sq.position, sq.id
      ) candidate
    ) pool
    order by pool.within_section, pool.section_id, pool.q_position, pool.q_id
    limit v_size;

    get diagnostics v_total = row_count;

    -- Fallback: allow re-practicing questions if unit has exam items but all were attempted recently.
    if v_total = 0 then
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
        select candidate.*,
               row_number() over (
                 partition by candidate.section_id
                 order by candidate.last_attempted_at nulls first, candidate.q_position, candidate.q_id
               ) as within_section
        from (
          select distinct on (q.id)
                 sq.id,
                 q.id as q_id,
                 q.unit_id,
                 coalesce(kn.section_id, '') as section_id,
                 cardinality(coalesce(m.self_check_criteria, '{}'::text[])) > 0 as has_criteria,
                 q.position as q_position,
                 (
                   select max(a.attempted_at)
                   from public.exam_attempts a
                   join public.exam_sub_questions sq_other on sq_other.id = a.sub_question_id
                   where a.user_id = v_uid and sq_other.question_id = q.id
                 ) as last_attempted_at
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
          order by q.id, sq.position, sq.id
        ) candidate
      ) pool
      order by pool.last_attempted_at nulls first, pool.within_section, pool.section_id, pool.q_position, pool.q_id
      limit v_size;

      get diagnostics v_total = row_count;
    end if;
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
            (p.selection_mode in ('open', 'fill_blank')
             and nullif(btrim(coalesce(k.model_answer, '')), '') is not null)
            or (p.selection_mode in ('single', 'multiple', 'true_false')
                and cardinality(coalesce(k.correct_choice_ids, '{}'::text[])) > 0)
            or (p.selection_mode in ('word_bank', 'categorization', 'matching')
                and private.is_valid_interactive_practice(p.selection_mode, p.interaction_data, k.answer_spec))
          )
          and (v_section is null or coalesce(kn.section_id, '') = v_section)
          and (
            case when v_retry_wrong then
              (
                select a.is_correct
                from public.practice_attempts a
                where a.user_id = v_uid
                  and a.season_id = v_season
                  and a.practice_item_id = p.id
                order by a.created_at desc
                limit 1
              ) is false
            else
              not exists (
                select 1 from public.practice_attempts a
                where a.user_id = v_uid
                  and a.practice_item_id = p.id
                  and a.created_at > now() - make_interval(hours => v_recent_hours)
              )
            end
          )
      ) candidate
    ) pool
    order by pool.within_section, pool.section_id, pool.id
    limit v_size;

    get diagnostics v_total = row_count;

    -- Cooldown fallback: when practicing normally and all eligible items were recently answered, serve oldest-attempted items.
    if v_total = 0 and not v_retry_wrong then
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
        select candidate.*,
               row_number() over (
                 partition by candidate.section_id
                 order by candidate.last_attempted_at nulls first, candidate.difficulty, candidate.position, candidate.id
               ) as within_section
        from (
          select p.id,
                 p.unit_id,
                 coalesce(kn.section_id, '') as section_id,
                 cardinality(coalesce(k.self_check_criteria, '{}'::text[])) > 0 as has_criteria,
                 p.difficulty,
                 p.position,
                 (
                   select max(a.created_at)
                   from public.practice_attempts a
                   where a.user_id = v_uid and a.practice_item_id = p.id
                 ) as last_attempted_at
          from public.practice_items p
          join public.practice_answer_keys k on k.practice_id = p.id
          left join public.knowledge_nodes kn on kn.id = p.primary_node_id
          where p.unit_id = p_unit_id
            and p.kind = v_kind
            and p.status = 'published'
            and not p.is_deleted
            and (
              (p.selection_mode in ('open', 'fill_blank')
               and nullif(btrim(coalesce(k.model_answer, '')), '') is not null)
              or (p.selection_mode in ('single', 'multiple', 'true_false')
                  and cardinality(coalesce(k.correct_choice_ids, '{}'::text[])) > 0)
              or (p.selection_mode in ('word_bank', 'categorization', 'matching')
                  and private.is_valid_interactive_practice(p.selection_mode, p.interaction_data, k.answer_spec))
            )
            and (v_section is null or coalesce(kn.section_id, '') = v_section)
        ) candidate
      ) pool
      order by pool.last_attempted_at nulls first, pool.within_section, pool.section_id, pool.id
      limit v_size;

      get diagnostics v_total = row_count;
    end if;
  end if;

  if v_total = 0 then
    delete from public.learning_sessions where id = v_session_id;
    if v_retry_wrong then
      raise exception 'NO_WRONG_ITEMS' using errcode = 'P0001';
    end if;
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
revoke all on function private.start_learning_session(text, public.session_mode, public.session_stage, text, boolean) from public;
grant execute on function private.start_learning_session(text, public.session_mode, public.session_stage, text, boolean)
  to authenticated;

create or replace function public.start_learning_session(
  p_unit_id text,
  p_mode public.session_mode,
  p_stage public.session_stage default null,
  p_section_id text default null,
  p_retry_wrong boolean default false
)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.start_learning_session(p_unit_id, p_mode, p_stage, p_section_id, p_retry_wrong);
$$;
revoke all on function public.start_learning_session(text, public.session_mode, public.session_stage, text, boolean)
  from public, anon;
grant execute on function public.start_learning_session(text, public.session_mode, public.session_stage, text, boolean)
  to authenticated;

-- -----------------------------------------------------------------------------
-- 5. Practice submission & reveal (supporting interactive modes + sub_answers)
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
  v_answer_spec jsonb;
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
      select k.correct_choice_ids, k.model_answer, k.self_check_criteria, k.explanation, k.answer_spec
        into v_correct, v_model_answer, v_criteria, v_explanation, v_answer_spec
      from public.practice_answer_keys k
      where k.practice_id = p_item_id;

      select a.is_correct into v_is_correct
      from public.practice_attempts a
      where a.id = v_item.attempt_id;

      return jsonb_strip_nulls(jsonb_build_object(
          'already_submitted', true,
          'attempt_id', v_item.attempt_id,
          'is_correct', v_is_correct,
          'correct_choice_ids', coalesce(v_correct, '{}'::text[]),
          'model_answer', v_model_answer,
          'answer_spec', v_answer_spec,
          'self_check_criteria', coalesce(v_criteria, '{}'::text[]),
          'explanation', coalesce(v_explanation, '')
        ))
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

  select k.correct_choice_ids, k.model_answer, k.self_check_criteria, k.explanation, k.answer_spec
    into v_correct, v_model_answer, v_criteria, v_explanation, v_answer_spec
  from public.practice_answer_keys k
  where k.practice_id = p_item_id;

  if not found then
    raise exception 'ANSWER_KEY_MISSING' using errcode = 'P0001';
  end if;

  if v_mode in ('open', 'fill_blank') then
    if nullif(btrim(coalesce(p_student_answer, '')), '') is null then
      raise exception 'ANSWER_REQUIRED' using errcode = 'P0001';
    end if;
    if nullif(btrim(coalesce(v_model_answer, '')), '') is null then
      raise exception 'MODEL_ANSWER_MISSING' using errcode = 'P0001';
    end if;
    if cardinality(v_selected) > 0 then
      raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
    end if;
    if v_mode = 'fill_blank' then
      v_is_correct := private.match_fill_blank_answer(p_student_answer, v_model_answer);
    else
      v_is_correct := null;
    end if;
  elsif v_mode in ('word_bank', 'categorization', 'matching') then
    if cardinality(v_selected) > 0 then
      raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
    end if;
    v_is_correct := private.grade_interactive_practice_answer(v_mode, p_student_answer, v_answer_spec);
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

  return jsonb_strip_nulls(jsonb_build_object(
      'already_submitted', false,
      'attempt_id', v_attempt_id,
      'is_correct', v_is_correct,
      'correct_choice_ids', coalesce(v_correct, '{}'::text[]),
      'model_answer', v_model_answer,
      'answer_spec', v_answer_spec,
      'self_check_criteria', coalesce(v_criteria, '{}'::text[]),
      'explanation', coalesce(v_explanation, '')
    ))
    || jsonb_build_object('payload', private.session_payload(p_session_id));
end;
$$;
revoke all on function private.submit_session_practice_answer(uuid, text, text[], text, uuid) from public;
grant execute on function private.submit_session_practice_answer(uuid, text, text[], text, uuid)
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
  v_answer_spec jsonb;
  v_sub_answers jsonb;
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
    select k.correct_choice_ids, k.model_answer, k.self_check_criteria, k.explanation, k.answer_spec
      into v_correct, v_answer, v_criteria, v_explanation, v_answer_spec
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

    return jsonb_strip_nulls(jsonb_build_object(
      'attempt_id', p_attempt_id,
      'item_type', 'practice',
      'student_answer', v_practice.student_answer,
      'is_correct', v_practice.is_correct,
      'correct_choice_ids', coalesce(v_correct, '{}'::text[]),
      'model_answer', v_answer,
      'answer_spec', v_answer_spec,
      'self_check_criteria', coalesce(v_criteria, '{}'::text[]),
      'explanation', coalesce(v_explanation, ''),
      'self_assessment', v_practice.self_assessment
    ));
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

  select coalesce(jsonb_agg(
    jsonb_strip_nulls(jsonb_build_object(
      'sub_question_id', sq2.id,
      'label', sq2.label,
      'prompt', sq2.prompt,
      'model_answer', ma2.model_answer,
      'self_check_criteria', coalesce(ma2.self_check_criteria, '{}'::text[])
    ))
    order by sq2.position, sq2.id
  ), '[]'::jsonb)
  into v_sub_answers
  from public.exam_sub_questions sq2
  join public.exam_model_answers ma2 on ma2.sub_question_id = sq2.id
  where sq2.question_id = v_exam.question_id
    and not sq2.is_deleted
    and nullif(btrim(coalesce(ma2.model_answer, '')), '') is not null;

  update public.exam_attempts
     set model_answer_revealed_at = coalesce(model_answer_revealed_at, now())
   where id = p_attempt_id;

  return jsonb_strip_nulls(jsonb_build_object(
    'attempt_id', p_attempt_id,
    'item_type', 'exam_sub',
    'student_answer', v_exam.student_answer,
    'model_answer', v_answer,
    'methodology_tip', v_exam.methodology_tip,
    'self_check_criteria', coalesce(v_criteria, '{}'::text[]),
    'sub_answers', v_sub_answers,
    'self_assessment', v_exam.self_assessment
  ));
end;
$$;
revoke all on function private.reveal_session_answer(uuid) from public;
grant execute on function private.reveal_session_answer(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- 6. CMS Snapshot, Writer, Publish Validator, and Coverage Board Updates
-- -----------------------------------------------------------------------------
create or replace function private.cms_practice_snapshot(p_id text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_item public.practice_items%rowtype;
  v_key public.practice_answer_keys%rowtype;
  v_has_key boolean := false;
  v_choices jsonb := '[]'::jsonb;
begin
  select * into v_item from public.practice_items where id = p_id;
  if not found then
    return null;
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object('id', c.choice_id, 'body', c.body)
      order by c.position
    ),
    '[]'::jsonb
  )
  into v_choices
  from public.practice_choices c
  where c.practice_id = p_id;

  select * into v_key from public.practice_answer_keys where practice_id = p_id;
  v_has_key := found;

  return jsonb_build_object(
    'id', v_item.id,
    'unit_id', v_item.unit_id,
    'kind', v_item.kind::text,
    'prompt', v_item.prompt,
    'skill', v_item.skill,
    'difficulty', v_item.difficulty,
    'selectionMode', v_item.selection_mode,
    'interactionData', v_item.interaction_data,
    'choices', v_choices,
    'correctChoiceIds', case when v_has_key then to_jsonb(v_key.correct_choice_ids) else '[]'::jsonb end,
    'modelAnswer', case when v_has_key then coalesce(v_key.model_answer, '') else '' end,
    'answerSpec', case when v_has_key then v_key.answer_spec else null end,
    'selfCheckCriteria', case when v_has_key then to_jsonb(v_key.self_check_criteria) else '[]'::jsonb end,
    'explanation', case when v_has_key then coalesce(v_key.explanation, '') else '' end,
    'primaryNodeId', v_item.primary_node_id,
    'secondaryNodeIds', to_jsonb(v_item.secondary_node_ids),
    'textId', v_item.text_id,
    'countsForMastery', v_item.counts_for_mastery,
    'source', v_item.source,
    'position', v_item.position,
    'status', v_item.status::text
  );
end;
$$;
revoke all on function private.cms_practice_snapshot(text) from public;
grant execute on function private.cms_practice_snapshot(text) to authenticated, service_role;

create or replace function private.cms_write_practice(
  p_unit_id text,
  p_id text,
  p_values jsonb,
  p_enforce_active_refs boolean default true
)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_written text;
  v_updated_at timestamptz;
  v_mode text := coalesce(p_values ->> 'selectionMode', 'single');
  v_status text := coalesce(p_values ->> 'status', 'published');
  v_primary_node text := nullif(btrim(coalesce(p_values ->> 'primaryNodeId', '')), '');
  v_secondary_nodes text[] := coalesce(array(
    select nullif(btrim(x), '')
    from jsonb_array_elements_text(coalesce(p_values -> 'secondaryNodeIds', '[]'::jsonb)) as x
    where nullif(btrim(x), '') is not null
  ), '{}'::text[]);
  v_text_id text := nullif(btrim(coalesce(p_values ->> 'textId', '')), '');
  v_correct text[] := '{}'::text[];
  v_has_key boolean := false;
  v_model_answer text := nullif(btrim(coalesce(p_values ->> 'modelAnswer', '')), '');
  v_interaction_data jsonb := case when jsonb_typeof(p_values -> 'interactionData') = 'object'
    then p_values -> 'interactionData' else null end;
  v_answer_spec jsonb := case when jsonb_typeof(p_values -> 'answerSpec') = 'object'
    then p_values -> 'answerSpec' else null end;
  v_choice_count int := 0;
  v_distinct_choice_count int := 0;
begin
  if v_mode not in ('single', 'multiple', 'true_false', 'word_bank', 'categorization', 'matching', 'fill_blank', 'open')
     or v_status not in ('draft', 'in_review', 'published', 'archived') then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;

  if p_enforce_active_refs then
    perform private.cms_assert_unit_refs(
      p_unit_id,
      null,
      v_text_id,
      case when v_primary_node is not null then array[v_primary_node] || v_secondary_nodes else v_secondary_nodes end
    );
  end if;

  insert into public.practice_items (
    id, unit_id, kind, prompt, skill, difficulty, selection_mode,
    interaction_data, primary_node_id, secondary_node_ids, text_id,
    counts_for_mastery, source, position, status, is_deleted
  )
  values (
    p_id,
    p_unit_id,
    coalesce(p_values ->> 'kind', 'practice')::public.practice_kind,
    p_values ->> 'prompt',
    nullif(btrim(coalesce(p_values ->> 'skill', '')), ''),
    coalesce((p_values ->> 'difficulty')::int, 2),
    v_mode,
    case when v_mode in ('word_bank', 'categorization', 'matching') then v_interaction_data else null end,
    v_primary_node,
    v_secondary_nodes,
    v_text_id,
    coalesce((p_values ->> 'countsForMastery')::boolean, true),
    nullif(btrim(coalesce(p_values ->> 'source', '')), ''),
    coalesce((p_values ->> 'position')::int, 0),
    v_status::public.content_status,
    false
  )
  on conflict (id) do update set
    kind = excluded.kind,
    prompt = excluded.prompt,
    skill = excluded.skill,
    difficulty = excluded.difficulty,
    selection_mode = excluded.selection_mode,
    interaction_data = excluded.interaction_data,
    primary_node_id = excluded.primary_node_id,
    secondary_node_ids = excluded.secondary_node_ids,
    text_id = excluded.text_id,
    counts_for_mastery = excluded.counts_for_mastery,
    source = excluded.source,
    position = excluded.position,
    status = excluded.status,
    is_deleted = false
  where public.practice_items.unit_id = excluded.unit_id
  returning id, updated_at into v_written, v_updated_at;

  if v_written is null then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;

  delete from public.practice_choices where practice_id = p_id;

  if v_mode in ('single', 'multiple', 'true_false') then
    insert into public.practice_choices (practice_id, choice_id, body, position)
    select
      p_id,
      choice.value ->> 'id',
      choice.value ->> 'body',
      (choice.ord - 1)::int
    from jsonb_array_elements(coalesce(p_values -> 'choices', '[]'::jsonb))
      with ordinality as choice(value, ord);
  end if;

  if v_mode in ('open', 'fill_blank') then
    v_answer_spec := null;
    if v_status = 'published' and v_model_answer is null then
      raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
    end if;
    v_has_key := v_model_answer is not null;
  elsif v_mode in ('word_bank', 'categorization', 'matching') then
    v_has_key := private.is_valid_interactive_practice(v_mode, v_interaction_data, v_answer_spec);
    if v_status = 'published' and not v_has_key then
      raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
    end if;
  else
    v_answer_spec := null;
    select count(*), count(distinct choice_id)
    into v_choice_count, v_distinct_choice_count
    from public.practice_choices
    where practice_id = p_id;

    if v_choice_count <> v_distinct_choice_count then
      raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
    end if;

    v_correct := coalesce(array(
      select jsonb_array_elements_text(coalesce(p_values -> 'correctChoiceIds', '[]'::jsonb))
    ), '{}'::text[]);

    if v_status = 'published' then
      if v_choice_count < 2 or cardinality(v_correct) = 0 then
        raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
      end if;
      if v_mode in ('single', 'true_false') and cardinality(v_correct) <> 1 then
        raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
      end if;
      if exists (
        select 1 from unnest(v_correct) as selected(choice_id)
        where not exists (
          select 1 from public.practice_choices c
          where c.practice_id = p_id and c.choice_id = selected.choice_id
        )
      ) then
        raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
      end if;
    end if;

    v_has_key := cardinality(v_correct) > 0 and not exists (
      select 1 from unnest(v_correct) as selected(choice_id)
      where not exists (
        select 1 from public.practice_choices c
        where c.practice_id = p_id and c.choice_id = selected.choice_id
      )
    );
  end if;

  if v_has_key then
    insert into public.practice_answer_keys (
      practice_id, correct_choice_ids, model_answer, answer_spec,
      self_check_criteria, explanation, updated_at
    )
    values (
      p_id,
      v_correct,
      v_model_answer,
      v_answer_spec,
      coalesce(array(
        select jsonb_array_elements_text(coalesce(p_values -> 'selfCheckCriteria', '[]'::jsonb))
      ), '{}'::text[]),
      coalesce(p_values ->> 'explanation', ''),
      now()
    )
    on conflict (practice_id) do update set
      correct_choice_ids = excluded.correct_choice_ids,
      model_answer = excluded.model_answer,
      answer_spec = excluded.answer_spec,
      self_check_criteria = excluded.self_check_criteria,
      explanation = excluded.explanation,
      updated_at = now();
  else
    delete from public.practice_answer_keys where practice_id = p_id;
  end if;

  return v_updated_at;
end;
$$;
revoke all on function private.cms_write_practice(text, text, jsonb, boolean) from public;
grant execute on function private.cms_write_practice(text, text, jsonb, boolean)
  to authenticated, service_role;

create or replace function private.cms_publish_unit_drafts(p_unit_id text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_cms_admin();
  v_published integer := 0;
  v_skipped_practice integer := 0;
  v_skipped_exam integer := 0;
  v_count integer := 0;
  v_item record;
  v_valid_ids text[] := '{}'::text[];
begin
  perform private.cms_assert_unit(p_unit_id);

  update public.units
  set status = 'published'
  where id = p_unit_id and status in ('draft', 'in_review') and not is_deleted;
  get diagnostics v_count = row_count;
  v_published := v_published + v_count;

  update public.lesson_stages set status = 'published'
  where unit_id = p_unit_id and status in ('draft', 'in_review') and not is_deleted;
  get diagnostics v_count = row_count;
  v_published := v_published + v_count;

  update public.lesson_blocks set status = 'published'
  where unit_id = p_unit_id and status in ('draft', 'in_review') and not is_deleted;
  get diagnostics v_count = row_count;
  v_published := v_published + v_count;

  update public.memorization_summaries set status = 'published'
  where unit_id = p_unit_id and status in ('draft', 'in_review') and not is_deleted;
  get diagnostics v_count = row_count;
  v_published := v_published + v_count;

  update public.content_tables set status = 'published'
  where unit_id = p_unit_id and status in ('draft', 'in_review') and not is_deleted;
  get diagnostics v_count = row_count;
  v_published := v_published + v_count;

  update public.distinction_tables set status = 'published'
  where unit_id = p_unit_id and status in ('draft', 'in_review') and not is_deleted;
  get diagnostics v_count = row_count;
  v_published := v_published + v_count;

  update public.flashcards set status = 'published'
  where unit_id = p_unit_id and status in ('draft', 'in_review') and not is_deleted;
  get diagnostics v_count = row_count;
  v_published := v_published + v_count;

  for v_item in
    select
      p.id,
      p.selection_mode,
      p.interaction_data,
      k.practice_id is not null as has_key,
      k.model_answer,
      k.answer_spec,
      k.correct_choice_ids
    from public.practice_items p
    left join public.practice_answer_keys k on k.practice_id = p.id
    where p.unit_id = p_unit_id and p.status in ('draft', 'in_review') and not p.is_deleted
    order by p.position
  loop
    if not coalesce(v_item.has_key, false) then
      v_skipped_practice := v_skipped_practice + 1;
    elsif v_item.selection_mode in ('open', 'fill_blank') then
      if nullif(btrim(coalesce(v_item.model_answer, '')), '') is not null then
        v_valid_ids := array_append(v_valid_ids, v_item.id);
      else
        v_skipped_practice := v_skipped_practice + 1;
      end if;
    elsif v_item.selection_mode in ('word_bank', 'categorization', 'matching') then
      if private.is_valid_interactive_practice(v_item.selection_mode, v_item.interaction_data, v_item.answer_spec) then
        v_valid_ids := array_append(v_valid_ids, v_item.id);
      else
        v_skipped_practice := v_skipped_practice + 1;
      end if;
    else
      if (select count(*) from public.practice_choices pc where pc.practice_id = v_item.id) >= 2
         and cardinality(coalesce(v_item.correct_choice_ids, '{}'::text[])) > 0
         and (v_item.selection_mode not in ('single', 'true_false') or cardinality(v_item.correct_choice_ids) = 1)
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
    and q.status in ('draft', 'in_review')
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
    and q.status in ('draft', 'in_review')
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
            (p.selection_mode in ('open', 'fill_blank')
             and nullif(btrim(coalesce(k.model_answer, '')), '') is null)
            or (p.selection_mode in ('single', 'multiple', 'true_false')
                and cardinality(coalesce(k.correct_choice_ids, '{}'::text[])) = 0)
            or (p.selection_mode in ('word_bank', 'categorization', 'matching')
                and not private.is_valid_interactive_practice(p.selection_mode, p.interaction_data, k.answer_spec))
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
                   'modelAnswer', k.model_answer,
                   'hasInteractiveKey', private.is_valid_interactive_practice(
                     p.selection_mode, p.interaction_data, k.answer_spec
                   )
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
