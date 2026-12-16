-- =============================================================================
-- 20261216130000_four_pillar_template.sql
-- Supports the streamlined 4-pillar learning & authoring template:
--   1. افهم (Detailed explanation + methodology rules + optional video_url)
--   2. احفظ (Official conceptual summary with granular hide phrases,
--           NotebookLM-style interactive mindmap with summary content per node,
--           unit-scoped all flashcards + student daily FSRS limit in settings)
--   3. تدرب (Adds auto-graded Arabic fill_blank alongside single, multiple, open)
--   4. أجب بمنهجية (Baccalaureate / suggested / extraction with methodology)
-- Additive, non-destructive, reversible via rollback script.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Optional video URL on units (for future lesson video support)
-- -----------------------------------------------------------------------------
alter table public.units
  add column if not exists video_url text;

do $$ begin
  alter table public.units
    drop constraint if exists units_video_url_check;
  alter table public.units
    add constraint units_video_url_check
      check (video_url is null or video_url ~ '^https?://');
end $$;

-- -----------------------------------------------------------------------------
-- 2. Official conceptual filtering & granular hide phrases on memorization_summaries
-- -----------------------------------------------------------------------------
alter table public.memorization_summaries
  add column if not exists title text,
  add column if not exists is_official_conceptual boolean not null default true,
  add column if not exists hidden_phrases text[] not null default '{}'::text[];

-- -----------------------------------------------------------------------------
-- 3. NotebookLM-style summary content & memorization link on mindmap_nodes
-- -----------------------------------------------------------------------------
alter table public.mindmap_nodes
  add column if not exists summary_content text,
  add column if not exists memorization_id text references public.memorization_summaries (id) on delete set null;

create index if not exists mindmap_nodes_memorization_idx
  on public.mindmap_nodes (memorization_id)
  where memorization_id is not null and not is_deleted;

-- -----------------------------------------------------------------------------
-- 4. Student spaced-repetition daily quota settings on profiles
-- -----------------------------------------------------------------------------
alter table public.profiles
  add column if not exists review_daily_new_limit integer,
  add column if not exists review_daily_max_cards integer;

do $$ begin
  alter table public.profiles
    drop constraint if exists profiles_review_daily_new_limit_check;
  alter table public.profiles
    add constraint profiles_review_daily_new_limit_check
      check (review_daily_new_limit is null or review_daily_new_limit between 3 and 50);

  alter table public.profiles
    drop constraint if exists profiles_review_daily_max_cards_check;
  alter table public.profiles
    add constraint profiles_review_daily_max_cards_check
      check (review_daily_max_cards is null or review_daily_max_cards between 10 and 120);
end $$;

create or replace function private.update_my_review_settings(
  p_daily_new integer,
  p_daily_max integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED' using errcode = '42501';
  end if;
  if p_daily_new is null or p_daily_max is null
     or p_daily_new < 3 or p_daily_new > 50
     or p_daily_max < 10 or p_daily_max > 120
     or p_daily_max < p_daily_new then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;

  update public.profiles
     set review_daily_new_limit = p_daily_new,
         review_daily_max_cards = p_daily_max,
         updated_at = now()
   where id = v_uid;

  return jsonb_build_object(
    'review_daily_new_limit', p_daily_new,
    'review_daily_max_cards', p_daily_max
  );
end;
$$;
revoke all on function private.update_my_review_settings(integer, integer) from public;
grant execute on function private.update_my_review_settings(integer, integer) to authenticated;

create or replace function public.update_my_review_settings(
  p_daily_new integer,
  p_daily_max integer
)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.update_my_review_settings(p_daily_new, p_daily_max);
$$;
revoke all on function public.update_my_review_settings(integer, integer) from public, anon;
grant execute on function public.update_my_review_settings(integer, integer) to authenticated;

-- -----------------------------------------------------------------------------
-- 5. Practice 'fill_blank' mode & normalized Arabic matching helpers
-- -----------------------------------------------------------------------------
do $$ begin
  alter table public.practice_items
    drop constraint if exists practice_items_selection_mode_check;
  alter table public.practice_items
    add constraint practice_items_selection_mode_check
      check (selection_mode in ('single', 'multiple', 'fill_blank', 'open'));
end $$;

create or replace function private.normalize_arabic_fill(p_text text)
returns text
language sql
immutable
strict
set search_path = ''
as $$
  select btrim(
    regexp_replace(
      translate(
        lower(
          regexp_replace(
            p_text,
            '[' || chr(1611) || '-' || chr(1631) || chr(1648) || chr(1600) || ']',
            '',
            'g'
          )
        ),
        'أإآىة',
        'ااايه'
      ),
      '\s+',
      ' ',
      'g'
    )
  );
$$;
revoke all on function private.normalize_arabic_fill(text) from public;
grant execute on function private.normalize_arabic_fill(text) to authenticated, service_role;

create or replace function private.match_fill_blank_answer(
  p_student text,
  p_accepted text
)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case
    when nullif(btrim(coalesce(p_student, '')), '') is null
      or nullif(btrim(coalesce(p_accepted, '')), '') is null then false
    else exists (
      select 1
      from regexp_split_to_table(p_accepted, '[|؛]') as candidate
      where nullif(btrim(candidate), '') is not null
        and private.normalize_arabic_fill(candidate) = private.normalize_arabic_fill(p_student)
    )
  end;
$$;
revoke all on function private.match_fill_blank_answer(text, text) from public;
grant execute on function private.match_fill_blank_answer(text, text) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 6. Session creation, submission, reveal, and coverage updates for fill_blank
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
  if v_section is not null and not exists (
    select 1 from public.unit_sections s
    where s.id = v_section and s.unit_id = p_unit_id and not s.is_deleted
  ) then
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
            (p.selection_mode in ('open', 'fill_blank')
             and nullif(btrim(coalesce(k.model_answer, '')), '') is not null)
            or (p.selection_mode in ('single', 'multiple')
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
revoke all on function private.submit_session_practice_answer(uuid, text, text[], text, uuid) from public;
grant execute on function private.submit_session_practice_answer(uuid, text, text[], text, uuid)
  to authenticated;

-- -----------------------------------------------------------------------------
-- 7. CMS Writers & Unit Meta Video Hook
-- -----------------------------------------------------------------------------
create or replace function private.cms_set_unit_video(
  p_unit_id text,
  p_video_url text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_cms_admin();
  v_clean text := nullif(btrim(coalesce(p_video_url, '')), '');
  v_updated_at timestamptz;
begin
  perform private.cms_assert_unit(p_unit_id);
  if v_clean is not null and v_clean !~ '^https?://' then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;

  update public.units
     set video_url = v_clean,
         updated_by = v_actor
   where id = p_unit_id and not is_deleted
   returning updated_at into v_updated_at;

  return jsonb_build_object('ok', true, 'updated_at', v_updated_at);
end;
$$;
revoke all on function private.cms_set_unit_video(text, text) from public;
grant execute on function private.cms_set_unit_video(text, text) to authenticated;

create or replace function public.cms_set_unit_video(
  p_unit_id text,
  p_video_url text default null
)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.cms_set_unit_video(p_unit_id, p_video_url);
$$;
revoke all on function public.cms_set_unit_video(text, text) from public, anon;
grant execute on function public.cms_set_unit_video(text, text) to authenticated;

create or replace function private.cms_write_generic_row(
  p_table text,
  p_unit_id text,
  p_snapshot jsonb
)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id text := p_snapshot ->> 'id';
  v_written text;
  v_updated_at timestamptz;
begin
  if v_id is null or length(btrim(v_id)) = 0 then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;

  if p_table = 'unit_sections' then
    insert into public.unit_sections (id, unit_id, title, intro, position, is_deleted)
    values (
      v_id, p_unit_id, p_snapshot ->> 'title', p_snapshot ->> 'intro',
      coalesce((p_snapshot ->> 'position')::int, 0), false
    )
    on conflict (id) do update set
      title = excluded.title,
      intro = excluded.intro,
      position = excluded.position,
      is_deleted = false
    where public.unit_sections.unit_id = excluded.unit_id
    returning id, updated_at into v_written, v_updated_at;
  elsif p_table = 'lesson_stages' then
    insert into public.lesson_stages (
      id, unit_id, section_id, stage_type, title, goal, display_mode,
      position, is_enabled, status, is_deleted
    )
    values (
      v_id,
      p_unit_id,
      nullif(btrim(coalesce(p_snapshot ->> 'section_id', '')), ''),
      coalesce(p_snapshot ->> 'stage_type', 'understand'),
      p_snapshot ->> 'title',
      coalesce(p_snapshot ->> 'goal', ''),
      coalesce(p_snapshot ->> 'display_mode', 'guided_cards'),
      coalesce((p_snapshot ->> 'position')::int, 0),
      coalesce((p_snapshot ->> 'is_enabled')::boolean, true),
      coalesce(p_snapshot ->> 'status', 'draft')::public.content_status,
      false
    )
    on conflict (id) do update set
      section_id = excluded.section_id,
      stage_type = excluded.stage_type,
      title = excluded.title,
      goal = excluded.goal,
      display_mode = excluded.display_mode,
      position = excluded.position,
      is_enabled = excluded.is_enabled,
      status = excluded.status,
      is_deleted = false
    where public.lesson_stages.unit_id = excluded.unit_id
    returning id, updated_at into v_written, v_updated_at;
  elsif p_table = 'lesson_blocks' then
    insert into public.lesson_blocks (
      id, unit_id, section_id, stage_id, kind, title, element_type, pedagogical_focus,
      metadata, origin_source, origin_ref, verbatim_locked,
      body, emphasis, node_ids, position, status, is_deleted
    )
    values (
      v_id,
      p_unit_id,
      nullif(btrim(coalesce(p_snapshot ->> 'section_id', '')), ''),
      nullif(btrim(coalesce(p_snapshot ->> 'stage_id', '')), ''),
      coalesce(p_snapshot ->> 'kind', 'narrative')::public.lesson_block_kind,
      nullif(btrim(coalesce(p_snapshot ->> 'title', '')), ''),
      coalesce(nullif(btrim(coalesce(p_snapshot ->> 'element_type', '')), ''), 'explanation'),
      coalesce(nullif(btrim(coalesce(p_snapshot ->> 'pedagogical_focus', '')), ''), 'understand'),
      coalesce(p_snapshot -> 'metadata', '{}'::jsonb),
      coalesce(nullif(btrim(coalesce(p_snapshot ->> 'origin_source', '')), ''), 'editorial_cms'),
      nullif(btrim(coalesce(p_snapshot ->> 'origin_ref', '')), ''),
      coalesce((p_snapshot ->> 'verbatim_locked')::boolean, false),
      coalesce(p_snapshot ->> 'body', ''),
      coalesce(p_snapshot -> 'emphasis', '[]'::jsonb),
      coalesce(array(
        select jsonb_array_elements_text(coalesce(p_snapshot -> 'node_ids', '[]'::jsonb))
      ), '{}'::text[]),
      coalesce((p_snapshot ->> 'position')::int, 0),
      coalesce(p_snapshot ->> 'status', 'draft')::public.content_status,
      false
    )
    on conflict (id) do update set
      section_id = excluded.section_id,
      stage_id = case when p_snapshot ? 'stage_id' then excluded.stage_id else public.lesson_blocks.stage_id end,
      kind = excluded.kind,
      title = case when p_snapshot ? 'title' then excluded.title else public.lesson_blocks.title end,
      element_type = case when p_snapshot ? 'element_type' then excluded.element_type else public.lesson_blocks.element_type end,
      pedagogical_focus = case when p_snapshot ? 'pedagogical_focus' then excluded.pedagogical_focus else public.lesson_blocks.pedagogical_focus end,
      metadata = case when p_snapshot ? 'metadata' then excluded.metadata else public.lesson_blocks.metadata end,
      origin_source = case when p_snapshot ? 'origin_source' then excluded.origin_source else public.lesson_blocks.origin_source end,
      origin_ref = case when p_snapshot ? 'origin_ref' then excluded.origin_ref else public.lesson_blocks.origin_ref end,
      verbatim_locked = case when p_snapshot ? 'verbatim_locked' then excluded.verbatim_locked else public.lesson_blocks.verbatim_locked end,
      body = excluded.body,
      emphasis = case when p_snapshot ? 'emphasis' then excluded.emphasis else public.lesson_blocks.emphasis end,
      node_ids = case when p_snapshot ? 'node_ids' then excluded.node_ids else public.lesson_blocks.node_ids end,
      position = excluded.position,
      status = excluded.status,
      is_deleted = false
    where public.lesson_blocks.unit_id = excluded.unit_id
    returning id, updated_at into v_written, v_updated_at;
  elsif p_table = 'content_relations' then
    insert into public.content_relations (
      id, unit_id, source_type, source_id, relation_type, target_type, target_id,
      note, position, is_deleted
    )
    values (
      v_id, p_unit_id,
      p_snapshot ->> 'source_type',
      p_snapshot ->> 'source_id',
      p_snapshot ->> 'relation_type',
      p_snapshot ->> 'target_type',
      p_snapshot ->> 'target_id',
      p_snapshot ->> 'note',
      coalesce((p_snapshot ->> 'position')::int, 0),
      false
    )
    on conflict (id) do update set
      source_type = excluded.source_type,
      source_id = excluded.source_id,
      relation_type = excluded.relation_type,
      target_type = excluded.target_type,
      target_id = excluded.target_id,
      note = excluded.note,
      position = excluded.position,
      is_deleted = false
    where public.content_relations.unit_id = excluded.unit_id
    returning id, updated_at into v_written, v_updated_at;
  elsif p_table = 'memorization_summaries' then
    insert into public.memorization_summaries (
      id, unit_id, section_id, title, is_official_conceptual, hidden_phrases,
      body, emphasis, node_ids, position, status, is_deleted
    )
    values (
      v_id,
      p_unit_id,
      nullif(btrim(coalesce(p_snapshot ->> 'section_id', '')), ''),
      nullif(btrim(coalesce(p_snapshot ->> 'title', '')), ''),
      coalesce((p_snapshot ->> 'is_official_conceptual')::boolean, true),
      coalesce(array(
        select jsonb_array_elements_text(coalesce(p_snapshot -> 'hidden_phrases', '[]'::jsonb))
      ), '{}'::text[]),
      p_snapshot ->> 'body',
      coalesce(p_snapshot -> 'emphasis', '[]'::jsonb),
      coalesce(array(
        select jsonb_array_elements_text(coalesce(p_snapshot -> 'node_ids', '[]'::jsonb))
      ), '{}'::text[]),
      coalesce((p_snapshot ->> 'position')::int, 0),
      coalesce(p_snapshot ->> 'status', 'published')::public.content_status,
      false
    )
    on conflict (id) do update set
      section_id = excluded.section_id,
      title = case when p_snapshot ? 'title' then excluded.title else public.memorization_summaries.title end,
      is_official_conceptual = case when p_snapshot ? 'is_official_conceptual' then excluded.is_official_conceptual else public.memorization_summaries.is_official_conceptual end,
      hidden_phrases = case when p_snapshot ? 'hidden_phrases' then excluded.hidden_phrases else public.memorization_summaries.hidden_phrases end,
      body = excluded.body,
      emphasis = case when p_snapshot ? 'emphasis' then excluded.emphasis else public.memorization_summaries.emphasis end,
      node_ids = case when p_snapshot ? 'node_ids' then excluded.node_ids else public.memorization_summaries.node_ids end,
      position = excluded.position,
      status = excluded.status,
      is_deleted = false
    where public.memorization_summaries.unit_id = excluded.unit_id
    returning id, updated_at into v_written, v_updated_at;
  elsif p_table = 'flashcards' then
    insert into public.flashcards (
      id, unit_id, front, back, card_type, sibling_group, node_ids, position, status, is_deleted
    )
    values (
      v_id, p_unit_id, p_snapshot ->> 'front', p_snapshot ->> 'back',
      p_snapshot ->> 'card_type', p_snapshot ->> 'sibling_group',
      coalesce(array(
        select jsonb_array_elements_text(coalesce(p_snapshot -> 'node_ids', '[]'::jsonb))
      ), '{}'::text[]),
      coalesce((p_snapshot ->> 'position')::int, 0),
      coalesce(p_snapshot ->> 'status', 'published')::public.content_status,
      false
    )
    on conflict (id) do update set
      front = excluded.front,
      back = excluded.back,
      card_type = excluded.card_type,
      sibling_group = case when p_snapshot ? 'sibling_group' then excluded.sibling_group else public.flashcards.sibling_group end,
      node_ids = case when p_snapshot ? 'node_ids' then excluded.node_ids else public.flashcards.node_ids end,
      position = excluded.position,
      status = excluded.status,
      is_deleted = false
    where public.flashcards.unit_id = excluded.unit_id
    returning id, updated_at into v_written, v_updated_at;
  elsif p_table = 'religious_texts' then
    insert into public.religious_texts (
      id, unit_id, kind, body, reference, surah, ayah, source_kind,
      usage, primary_node_id, position, is_deleted
    )
    values (
      v_id, p_unit_id, (p_snapshot ->> 'kind')::public.religious_text_kind,
      p_snapshot ->> 'body', p_snapshot ->> 'reference', p_snapshot ->> 'surah',
      p_snapshot ->> 'ayah', coalesce(p_snapshot ->> 'source_kind', ''),
      coalesce(array(
        select jsonb_array_elements_text(coalesce(p_snapshot -> 'usage', '[]'::jsonb))
      ), '{}'::text[]),
      p_snapshot ->> 'primary_node_id',
      coalesce((p_snapshot ->> 'position')::int, 0),
      false
    )
    on conflict (id) do update set
      kind = excluded.kind,
      body = excluded.body,
      reference = excluded.reference,
      surah = excluded.surah,
      ayah = excluded.ayah,
      source_kind = excluded.source_kind,
      usage = case when p_snapshot ? 'usage' then excluded.usage else public.religious_texts.usage end,
      primary_node_id = case when p_snapshot ? 'primary_node_id' then excluded.primary_node_id else public.religious_texts.primary_node_id end,
      position = excluded.position,
      is_deleted = false
    where public.religious_texts.unit_id = excluded.unit_id
    returning id, updated_at into v_written, v_updated_at;
  elsif p_table = 'content_tables' then
    insert into public.content_tables (
      id, unit_id, section_id, title, table_type, is_comparison_matrix,
      header, rows, node_ids, position, status, is_deleted
    )
    values (
      v_id, p_unit_id, nullif(btrim(coalesce(p_snapshot ->> 'section_id', '')), ''),
      p_snapshot ->> 'title',
      coalesce(p_snapshot ->> 'table_type', 'structured_content'),
      coalesce((p_snapshot ->> 'is_comparison_matrix')::boolean, false),
      coalesce(p_snapshot -> 'header', '[]'::jsonb),
      coalesce(p_snapshot -> 'rows', '[]'::jsonb),
      coalesce(array(
        select jsonb_array_elements_text(coalesce(p_snapshot -> 'node_ids', '[]'::jsonb))
      ), '{}'::text[]),
      coalesce((p_snapshot ->> 'position')::int, 0),
      coalesce(p_snapshot ->> 'status', 'published')::public.content_status,
      false
    )
    on conflict (id) do update set
      section_id = excluded.section_id,
      title = excluded.title,
      table_type = excluded.table_type,
      is_comparison_matrix = excluded.is_comparison_matrix,
      header = excluded.header,
      rows = excluded.rows,
      node_ids = case when p_snapshot ? 'node_ids' then excluded.node_ids else public.content_tables.node_ids end,
      position = excluded.position,
      status = excluded.status,
      is_deleted = false
    where public.content_tables.unit_id = excluded.unit_id
    returning id, updated_at into v_written, v_updated_at;
  elsif p_table = 'distinction_tables' then
    insert into public.distinction_tables (
      id, unit_id, section_id, title, columns, rows, golden_rule,
      node_ids, position, status, is_deleted
    )
    values (
      v_id, p_unit_id, nullif(btrim(coalesce(p_snapshot ->> 'section_id', '')), ''),
      p_snapshot ->> 'title',
      coalesce(p_snapshot -> 'columns', '[]'::jsonb),
      coalesce(p_snapshot -> 'rows', '[]'::jsonb),
      p_snapshot ->> 'golden_rule',
      coalesce(array(
        select jsonb_array_elements_text(coalesce(p_snapshot -> 'node_ids', '[]'::jsonb))
      ), '{}'::text[]),
      coalesce((p_snapshot ->> 'position')::int, 0),
      coalesce(p_snapshot ->> 'status', 'published')::public.content_status,
      false
    )
    on conflict (id) do update set
      section_id = excluded.section_id,
      title = excluded.title,
      columns = excluded.columns,
      rows = excluded.rows,
      golden_rule = excluded.golden_rule,
      node_ids = case when p_snapshot ? 'node_ids' then excluded.node_ids else public.distinction_tables.node_ids end,
      position = excluded.position,
      status = excluded.status,
      is_deleted = false
    where public.distinction_tables.unit_id = excluded.unit_id
    returning id, updated_at into v_written, v_updated_at;
  elsif p_table = 'unit_rules' then
    insert into public.unit_rules (
      id, unit_id, title, body, keywords, position, is_deleted
    )
    values (
      v_id, p_unit_id, p_snapshot ->> 'title', p_snapshot ->> 'body',
      coalesce(array(
        select jsonb_array_elements_text(coalesce(p_snapshot -> 'keywords', '[]'::jsonb))
      ), '{}'::text[]),
      coalesce((p_snapshot ->> 'position')::int, 0),
      false
    )
    on conflict (id) do update set
      title = excluded.title,
      body = excluded.body,
      keywords = case when p_snapshot ? 'keywords' then excluded.keywords else public.unit_rules.keywords end,
      position = excluded.position,
      is_deleted = false
    where public.unit_rules.unit_id = excluded.unit_id
    returning id, updated_at into v_written, v_updated_at;
  elsif p_table = 'unit_benefits' then
    insert into public.unit_benefits (
      id, unit_id, title, body, keywords, position, is_deleted
    )
    values (
      v_id, p_unit_id, p_snapshot ->> 'title', p_snapshot ->> 'body',
      coalesce(array(
        select jsonb_array_elements_text(coalesce(p_snapshot -> 'keywords', '[]'::jsonb))
      ), '{}'::text[]),
      coalesce((p_snapshot ->> 'position')::int, 0),
      false
    )
    on conflict (id) do update set
      title = excluded.title,
      body = excluded.body,
      keywords = case when p_snapshot ? 'keywords' then excluded.keywords else public.unit_benefits.keywords end,
      position = excluded.position,
      is_deleted = false
    where public.unit_benefits.unit_id = excluded.unit_id
    returning id, updated_at into v_written, v_updated_at;
  elsif p_table = 'mindmap_nodes' then
    if not exists (
      select 1 from public.mindmaps m
      where m.id = (p_snapshot ->> 'mindmap_id') and m.unit_id = p_unit_id
    ) then
      raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
    end if;
    insert into public.mindmap_nodes (
      id, mindmap_id, parent_id, title, summary_content, memorization_id,
      node_ids, position, is_deleted
    )
    values (
      v_id,
      p_snapshot ->> 'mindmap_id',
      nullif(btrim(coalesce(p_snapshot ->> 'parent_id', '')), ''),
      p_snapshot ->> 'title',
      nullif(btrim(coalesce(p_snapshot ->> 'summary_content', '')), ''),
      nullif(btrim(coalesce(p_snapshot ->> 'memorization_id', '')), ''),
      coalesce(array(
        select jsonb_array_elements_text(coalesce(p_snapshot -> 'node_ids', '[]'::jsonb))
      ), '{}'::text[]),
      coalesce((p_snapshot ->> 'position')::int, 0),
      false
    )
    on conflict (id) do update set
      parent_id = excluded.parent_id,
      title = excluded.title,
      summary_content = case when p_snapshot ? 'summary_content' then excluded.summary_content else public.mindmap_nodes.summary_content end,
      memorization_id = case when p_snapshot ? 'memorization_id' then excluded.memorization_id else public.mindmap_nodes.memorization_id end,
      node_ids = case when p_snapshot ? 'node_ids' then excluded.node_ids else public.mindmap_nodes.node_ids end,
      position = excluded.position,
      is_deleted = false
    where public.mindmap_nodes.mindmap_id = excluded.mindmap_id
    returning id, updated_at into v_written, v_updated_at;
  elsif p_table = 'mindmaps' then
    insert into public.mindmaps (
      id, unit_id, title, map_type, root_title, official_alignment, is_deleted
    )
    values (
      v_id, p_unit_id, p_snapshot ->> 'title', p_snapshot ->> 'map_type',
      p_snapshot ->> 'root_title', p_snapshot ->> 'official_alignment', false
    )
    on conflict (id) do update set
      title = excluded.title,
      map_type = excluded.map_type,
      root_title = excluded.root_title,
      official_alignment = case when p_snapshot ? 'official_alignment' then excluded.official_alignment else public.mindmaps.official_alignment end,
      is_deleted = false
    where public.mindmaps.unit_id = excluded.unit_id
    returning id, updated_at into v_written, v_updated_at;
  else
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;

  if v_written is null then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;
  return v_updated_at;
end;
$$;
revoke all on function private.cms_write_generic_row(text, text, jsonb) from public;
grant execute on function private.cms_write_generic_row(text, text, jsonb)
  to authenticated, service_role;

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
  v_stage_id text;
  v_memorization_id text;
  v_node_ids text[];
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
  elsif p_entity = 'lesson_stage' then
    v_table := 'lesson_stages';
    perform private.cms_check_concurrency(v_table, p_id, p_is_new, p_expected_updated_at);
    v_section_id := nullif(btrim(coalesce(p_values ->> 'sectionId', '')), '');
    perform private.cms_assert_unit_refs(p_unit_id, v_section_id, null, null);
    v_snapshot := jsonb_build_object(
      'id', p_id, 'unit_id', p_unit_id,
      'section_id', v_section_id,
      'stage_type', coalesce(p_values ->> 'stageType', 'understand'),
      'title', p_values ->> 'title',
      'goal', coalesce(p_values ->> 'goal', ''),
      'display_mode', coalesce(p_values ->> 'displayMode', 'guided_cards'),
      'position', coalesce((p_values ->> 'position')::int, 0),
      'is_enabled', coalesce((p_values ->> 'isEnabled')::boolean, true),
      'status', coalesce(p_values ->> 'status', 'draft'),
      'is_deleted', false
    );
  elsif p_entity = 'lesson_block' then
    v_table := 'lesson_blocks';
    perform private.cms_check_concurrency(v_table, p_id, p_is_new, p_expected_updated_at);
    v_section_id := nullif(btrim(coalesce(p_values ->> 'sectionId', '')), '');
    v_stage_id := nullif(btrim(coalesce(p_values ->> 'stageId', '')), '');
    if jsonb_typeof(p_values -> 'nodeIds') = 'array' then
      v_node_ids := coalesce(array(
        select jsonb_array_elements_text(p_values -> 'nodeIds')
      ), '{}'::text[]);
    else
      v_node_ids := null;
    end if;
    perform private.cms_assert_unit_refs(p_unit_id, v_section_id, null, v_node_ids);
    perform private.cms_assert_stage(p_unit_id, v_stage_id);

    select jsonb_build_object(
      'emphasis', emphasis,
      'node_ids', to_jsonb(node_ids),
      'title', title,
      'element_type', element_type,
      'stage_id', stage_id,
      'pedagogical_focus', pedagogical_focus,
      'metadata', metadata,
      'origin_source', origin_source,
      'origin_ref', origin_ref,
      'verbatim_locked', verbatim_locked
    )
    into v_extra
    from public.lesson_blocks where id = p_id and unit_id = p_unit_id;

    v_snapshot := coalesce(v_extra, '{}'::jsonb) || jsonb_build_object(
      'id', p_id,
      'unit_id', p_unit_id,
      'kind', coalesce(p_values ->> 'kind', 'narrative'),
      'section_id', v_section_id,
      'body', coalesce(p_values ->> 'body', ''),
      'position', coalesce((p_values ->> 'position')::int, 0),
      'status', coalesce(p_values ->> 'status', 'draft'),
      'is_deleted', false
    );

    if p_values ? 'title' then
      v_snapshot := v_snapshot || jsonb_build_object('title', p_values ->> 'title');
    end if;
    if p_values ? 'elementType' then
      v_snapshot := v_snapshot || jsonb_build_object('element_type', p_values ->> 'elementType');
    end if;
    if p_values ? 'stageId' then
      v_snapshot := v_snapshot || jsonb_build_object('stage_id', v_stage_id);
    end if;
    if p_values ? 'pedagogicalFocus' then
      v_snapshot := v_snapshot || jsonb_build_object('pedagogical_focus', p_values ->> 'pedagogicalFocus');
    end if;
    if jsonb_typeof(p_values -> 'metadata') = 'object' then
      v_snapshot := v_snapshot || jsonb_build_object('metadata', p_values -> 'metadata');
    end if;
    if p_values ? 'originSource' then
      v_snapshot := v_snapshot || jsonb_build_object('origin_source', p_values ->> 'originSource');
    end if;
    if p_values ? 'originRef' then
      v_snapshot := v_snapshot || jsonb_build_object('origin_ref', p_values ->> 'originRef');
    end if;
    if p_values ? 'verbatimLocked' then
      v_snapshot := v_snapshot || jsonb_build_object('verbatim_locked', (p_values ->> 'verbatimLocked')::boolean);
    end if;
    if v_node_ids is not null then
      v_snapshot := v_snapshot || jsonb_build_object('node_ids', to_jsonb(v_node_ids));
    end if;
  elsif p_entity = 'content_relation' then
    v_table := 'content_relations';
    perform private.cms_check_concurrency(v_table, p_id, p_is_new, p_expected_updated_at);
    v_snapshot := jsonb_build_object(
      'id', p_id, 'unit_id', p_unit_id,
      'source_type', p_values ->> 'sourceType',
      'source_id', p_values ->> 'sourceId',
      'relation_type', p_values ->> 'relationType',
      'target_type', p_values ->> 'targetType',
      'target_id', p_values ->> 'targetId',
      'note', p_values ->> 'note',
      'position', coalesce((p_values ->> 'position')::int, 0),
      'is_deleted', false
    );
  elsif p_entity = 'memorization' then
    v_table := 'memorization_summaries';
    perform private.cms_check_concurrency(v_table, p_id, p_is_new, p_expected_updated_at);
    v_section_id := nullif(btrim(coalesce(p_values ->> 'sectionId', '')), '');
    perform private.cms_assert_unit_refs(p_unit_id, v_section_id, null, null);
    select jsonb_build_object(
      'emphasis', emphasis,
      'node_ids', to_jsonb(node_ids),
      'title', title,
      'is_official_conceptual', is_official_conceptual,
      'hidden_phrases', to_jsonb(hidden_phrases)
    )
    into v_extra
    from public.memorization_summaries where id = p_id and unit_id = p_unit_id;
    v_snapshot := coalesce(v_extra, '{}'::jsonb) || jsonb_build_object(
      'id', p_id, 'unit_id', p_unit_id,
      'body', p_values ->> 'body',
      'section_id', v_section_id,
      'position', coalesce((p_values ->> 'position')::int, 0),
      'status', coalesce(p_values ->> 'status', 'published'),
      'is_deleted', false
    );
    if p_values ? 'title' then
      v_snapshot := v_snapshot || jsonb_build_object('title', p_values ->> 'title');
    end if;
    if p_values ? 'isOfficialConceptual' then
      v_snapshot := v_snapshot || jsonb_build_object(
        'is_official_conceptual', coalesce((p_values ->> 'isOfficialConceptual')::boolean, true)
      );
    end if;
    if jsonb_typeof(p_values -> 'hiddenPhrases') = 'array' then
      v_snapshot := v_snapshot || jsonb_build_object('hidden_phrases', p_values -> 'hiddenPhrases');
    end if;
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
    v_memorization_id := nullif(btrim(coalesce(p_values ->> 'memorizationId', '')), '');
    if v_memorization_id is not null and not exists (
      select 1 from public.memorization_summaries ms
      where ms.id = v_memorization_id and ms.unit_id = p_unit_id and not ms.is_deleted
    ) then
      raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
    end if;
    select jsonb_build_object(
      'node_ids', to_jsonb(node_ids),
      'summary_content', summary_content,
      'memorization_id', memorization_id
    )
    into v_extra
    from public.mindmap_nodes where id = p_id and mindmap_id = v_map_id;
    v_snapshot := coalesce(v_extra, '{}'::jsonb) || jsonb_build_object(
      'id', p_id, 'mindmap_id', v_map_id, 'parent_id', v_parent_id,
      'title', p_values ->> 'title',
      'position', coalesce((p_values ->> 'position')::int, 0),
      'is_deleted', false
    );
    if p_values ? 'summaryContent' then
      v_snapshot := v_snapshot || jsonb_build_object('summary_content', p_values ->> 'summaryContent');
    end if;
    if p_values ? 'memorizationId' then
      v_snapshot := v_snapshot || jsonb_build_object('memorization_id', v_memorization_id);
    end if;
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
  v_choice_count int := 0;
  v_distinct_choice_count int := 0;
begin
  if v_mode not in ('single', 'multiple', 'fill_blank', 'open')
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
    primary_node_id, secondary_node_ids, text_id, counts_for_mastery,
    source, position, status, is_deleted
  )
  values (
    p_id,
    p_unit_id,
    coalesce(p_values ->> 'kind', 'practice')::public.practice_kind,
    p_values ->> 'prompt',
    nullif(btrim(coalesce(p_values ->> 'skill', '')), ''),
    coalesce((p_values ->> 'difficulty')::int, 2),
    v_mode,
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

  if v_mode not in ('open', 'fill_blank') then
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
    if v_status = 'published' and v_model_answer is null then
      raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
    end if;
    v_has_key := v_model_answer is not null;
  else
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
      if v_mode = 'single' and cardinality(v_correct) <> 1 then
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
      practice_id, correct_choice_ids, model_answer, self_check_criteria,
      explanation, updated_at
    )
    values (
      p_id,
      v_correct,
      v_model_answer,
      coalesce(array(
        select jsonb_array_elements_text(coalesce(p_values -> 'selfCheckCriteria', '[]'::jsonb))
      ), '{}'::text[]),
      coalesce(p_values ->> 'explanation', ''),
      now()
    )
    on conflict (practice_id) do update set
      correct_choice_ids = excluded.correct_choice_ids,
      model_answer = excluded.model_answer,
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
      k.practice_id is not null as has_key,
      k.model_answer,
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
            or (p.selection_mode in ('single', 'multiple')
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
