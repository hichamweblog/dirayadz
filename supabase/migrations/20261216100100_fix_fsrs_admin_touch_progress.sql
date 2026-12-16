-- =============================================================================
-- 20261216100100_fix_fsrs_admin_touch_progress.sql
-- Fix P0 runtime defect in private.record_fsrs_review_admin:
-- Calling private.touch_unit_progress() failed with AUTH_REQUIRED because
-- record_fsrs_review_admin runs under service_role (where auth.uid() IS NULL).
-- Update user_unit_progress directly using the validated p_user_id.
-- =============================================================================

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

  insert into public.user_unit_progress (
    user_id, season_id, unit_id, last_tab, last_item_id, last_seen_at
  )
  values (p_user_id, v_season, v_unit, 'review'::public.unit_tab, p_card_id, now())
  on conflict (user_id, season_id, unit_id) do update
    set last_tab = excluded.last_tab,
        last_item_id = coalesce(excluded.last_item_id, public.user_unit_progress.last_item_id),
        last_seen_at = now(),
        updated_at = now();

  return jsonb_build_object('recorded', true, 'due_at', p_due_at, 'review_log_id', v_inserted);
end;
$$;
revoke all on function private.record_fsrs_review_admin(
  uuid, text, text, uuid, jsonb, jsonb, timestamptz, jsonb, text, integer
) from public, anon, authenticated;
grant execute on function private.record_fsrs_review_admin(
  uuid, text, text, uuid, jsonb, jsonb, timestamptz, jsonb, text, integer
) to service_role;
