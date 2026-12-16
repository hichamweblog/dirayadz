-- =============================================================================
-- 20261216100200_fix_profiles_backfill_and_session_fk.sql
-- Fix live UNKNOWN error when starting practice/exam/understanding sessions:
--   1. Accounts created before 20261213210429_init_schema.sql (e.g. owner)
--      never had a public.profiles row backfilled from auth.users.
--   2. public.learning_sessions was the only user table referencing
--      public.profiles(id) instead of auth.users(id), causing Postgres 23503
--      (learning_sessions_user_id_fkey) -> actionFailure UNKNOWN on session start.
--   3. Validate non-null p_section_id in private.start_learning_session against
--      unit_sections so bogus ?section= query params raise VALIDATION_FAILED.
-- =============================================================================

-- 1. Backfill missing profiles for pre-migration / un-synced auth.users accounts.
insert into public.profiles (id, email, full_name, avatar_url)
select
  u.id,
  coalesce(u.email, ''),
  coalesce(u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name'),
  u.raw_user_meta_data ->> 'avatar_url'
from auth.users u
where not exists (
  select 1 from public.profiles p where p.id = u.id
)
on conflict (id) do nothing;

-- 2. Align learning_sessions.user_id FK with every other user table (auth.users).
alter table public.learning_sessions
  drop constraint if exists learning_sessions_user_id_fkey,
  add constraint learning_sessions_user_id_fkey
    foreign key (user_id) references auth.users (id) on delete cascade;

-- 3. Validate non-null p_section_id against the unit before inserting session row.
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
