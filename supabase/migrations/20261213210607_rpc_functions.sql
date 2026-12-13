-- Diraya — transactional domain operations (RPC).
-- Oracle logic lives here: grading, exam reveal, FSRS persistence, voucher
-- redemption, COD activation. Every function pins search_path, validates
-- auth.uid(), and is idempotent where retries are expected.

-- ---------------------------------------------------------------------------
-- Practice grading (answer keys never leave the database before submission)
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
  where p.id = p_practice_id and not p.is_deleted and p.status = 'published';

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

create or replace function public.assess_practice_attempt(
  p_attempt_id uuid,
  p_assessment public.self_assessment
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_revealed_at timestamptz;
  v_mode text;
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED' using errcode = '42501';
  end if;

  select a.model_answer_revealed_at, p.selection_mode
  into v_revealed_at, v_mode
  from public.practice_attempts a
  join public.practice_items p on p.id = a.practice_item_id
  where a.id = p_attempt_id and a.user_id = v_uid;

  if not found then
    raise exception 'ATTEMPT_NOT_FOUND' using errcode = 'P0001';
  end if;
  if v_mode <> 'open' or v_revealed_at is null then
    raise exception 'REVEAL_REQUIRED' using errcode = 'P0001';
  end if;

  update public.practice_attempts
  set self_assessment = p_assessment
  where id = p_attempt_id and user_id = v_uid;

  return jsonb_build_object('ok', true);
end;
$$;

-- ---------------------------------------------------------------------------
-- Exam attempts, model-answer reveal, self assessment
-- ---------------------------------------------------------------------------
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
    and q.status = 'published'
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
  where q.id = v_attempt.question_id and q.status = 'published' and not q.is_deleted;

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

create or replace function public.assess_exam_attempt(
  p_attempt_id uuid,
  p_assessment public.self_assessment
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_revealed timestamptz;
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED' using errcode = '42501';
  end if;

  select model_answer_revealed_at into v_revealed
  from public.exam_attempts
  where id = p_attempt_id and user_id = v_uid;

  if not found then
    raise exception 'ATTEMPT_NOT_FOUND' using errcode = '42501';
  end if;
  if v_revealed is null then
    raise exception 'REVEAL_REQUIRED' using errcode = 'P0001';
  end if;

  update public.exam_attempts
  set self_assessment = p_assessment, assessed_at = now()
  where id = p_attempt_id and user_id = v_uid;

  return jsonb_build_object('attempt_id', p_attempt_id, 'self_assessment', p_assessment);
end;
$$;

-- ---------------------------------------------------------------------------
-- FSRS persistence (scheduling computed in the TypeScript server runtime)
-- ---------------------------------------------------------------------------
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
  where f.id = p_card_id and not f.is_deleted and f.status = 'published';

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

-- ---------------------------------------------------------------------------
-- Vouchers and subscriptions
-- ---------------------------------------------------------------------------
create or replace function public.redeem_voucher_internal(
  p_voucher_id uuid,
  p_user uuid,
  p_ip_hash text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_season uuid := public.current_season_id();
  v_ends timestamptz;
  v_sub_id uuid;
  v_voucher record;
begin
  if v_season is null then
    raise exception 'NO_ACTIVE_SEASON' using errcode = 'P0001';
  end if;

  select * into v_voucher from public.vouchers where id = p_voucher_id for update;
  if not found then
    raise exception 'INVALID_CODE' using errcode = 'P0001';
  end if;
  if v_voucher.status <> 'active' then
    raise exception 'CODE_NOT_ACTIVE' using errcode = 'P0001';
  end if;

  if exists (
    select 1 from public.subscriptions s
    where s.user_id = p_user and s.season_id = v_season and s.is_active
  ) then
    raise exception 'ALREADY_SUBSCRIBED' using errcode = 'P0001';
  end if;

  select ((s.ends_on + 1)::timestamp at time zone 'Africa/Algiers') - interval '1 second'
  into v_ends
  from public.seasons s
  where s.id = v_season;

  insert into public.subscriptions (
    user_id, season_id, plan_id, source, voucher_id, order_id, starts_at, ends_at, is_active
  )
  select p_user, v_season, pl.id,
         case v_voucher.order_id is not null
           when true then (
             select case o.payment_method
               when 'cod' then 'cod'::public.subscription_source
               when 'baridimob' then 'baridimob'::public.subscription_source
               else 'ccp'::public.subscription_source
             end
             from public.orders o where o.id = v_voucher.order_id
           )
           else 'voucher'::public.subscription_source
         end,
         v_voucher.id, v_voucher.order_id, now(), v_ends, true
  from public.plans pl
  where pl.season_id = v_season and pl.is_active
  limit 1
  returning id into v_sub_id;

  if v_sub_id is null then
    raise exception 'NO_ACTIVE_PLAN' using errcode = 'P0001';
  end if;

  update public.vouchers
  set status = 'redeemed', redeemed_by = p_user, redeemed_at = now(), updated_at = now()
  where id = p_voucher_id;

  insert into public.voucher_redemptions (voucher_id, user_id, season_id, subscription_id, ip_hash)
  values (p_voucher_id, p_user, v_season, v_sub_id, p_ip_hash);

  return jsonb_build_object('subscription_id', v_sub_id, 'ends_at', v_ends);
end;
$$;

revoke all on function public.redeem_voucher_internal(uuid, uuid, text) from public, anon, authenticated;

create or replace function public.redeem_voucher(p_code_hash text, p_ip_hash text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED' using errcode = '42501';
  end if;
  if p_code_hash is null or length(p_code_hash) < 16 then
    raise exception 'INVALID_CODE' using errcode = 'P0001';
  end if;

  select id into v_id from public.vouchers where code_hash = p_code_hash;
  if v_id is null then
    raise exception 'INVALID_CODE' using errcode = 'P0001';
  end if;

  return public.redeem_voucher_internal(v_id, v_uid, p_ip_hash);
end;
$$;

create or replace function public.activate_order_voucher(p_order_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_voucher uuid;
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED' using errcode = '42501';
  end if;

  if not exists (select 1 from public.orders o where o.id = p_order_id and o.user_id = v_uid) then
    raise exception 'ORDER_NOT_FOUND' using errcode = '42501';
  end if;

  select id into v_voucher
  from public.vouchers
  where order_id = p_order_id and status = 'active'
  limit 1;

  if v_voucher is null then
    raise exception 'NO_ACTIVE_VOUCHER' using errcode = 'P0001';
  end if;

  return public.redeem_voucher_internal(v_voucher, v_uid, null);
end;
$$;

create or replace function public.approve_payment_order(
  p_order_id uuid,
  p_code_hash text,
  p_code_encrypted text,
  p_key_version text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_order record;
  v_voucher uuid;
begin
  if v_actor is null or not public.is_staff() or not public.has_aal2() then
    raise exception 'ADMIN_AAL2_REQUIRED' using errcode = '42501';
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'ORDER_NOT_FOUND' using errcode = 'P0001';
  end if;

  select id into v_voucher from public.vouchers where order_id = p_order_id and status in ('active', 'redeemed');
  if v_voucher is not null then
    return jsonb_build_object('voucher_id', v_voucher, 'idempotent', true);
  end if;

  if v_order.status not in ('pending_review', 'awaiting_payment') then
    raise exception 'ORDER_NOT_REVIEWABLE' using errcode = 'P0001';
  end if;

  insert into public.vouchers (
    order_id, code_hash, code_encrypted, encryption_key_version, status, purchased_by
  )
  values (p_order_id, p_code_hash, p_code_encrypted, p_key_version, 'active', v_order.user_id)
  returning id into v_voucher;

  update public.orders
  set status = 'approved', reviewed_by = v_actor, reviewed_at = now(), rejection_reason = null
  where id = p_order_id;

  insert into public.admin_audit_logs (actor_id, action, entity_table, entity_id, metadata)
  values (
    v_actor, 'payment.approved', 'orders', p_order_id::text,
    jsonb_build_object('voucher_id', v_voucher, 'user_id', v_order.user_id, 'amount', v_order.amount_dzd)
  );

  return jsonb_build_object('voucher_id', v_voucher, 'idempotent', false);
end;
$$;

create or replace function public.reject_payment_order(p_order_id uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
begin
  if v_actor is null or not public.is_staff() or not public.has_aal2() then
    raise exception 'ADMIN_AAL2_REQUIRED' using errcode = '42501';
  end if;

  update public.orders
  set status = 'rejected', reviewed_by = v_actor, reviewed_at = now(), rejection_reason = p_reason
  where id = p_order_id and status in ('pending_review', 'awaiting_payment');

  if not found then
    raise exception 'ORDER_NOT_REVIEWABLE' using errcode = 'P0001';
  end if;

  insert into public.admin_audit_logs (actor_id, action, entity_table, entity_id, metadata)
  values (v_actor, 'payment.rejected', 'orders', p_order_id::text, jsonb_build_object('reason', p_reason));

  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.reserve_cod_voucher(p_order_id uuid, p_voucher_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_voucher record;
begin
  if v_actor is null or not public.is_staff() or not public.has_aal2() then
    raise exception 'ADMIN_AAL2_REQUIRED' using errcode = '42501';
  end if;

  perform 1 from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'ORDER_NOT_FOUND' using errcode = 'P0001';
  end if;

  select * into v_voucher from public.vouchers where id = p_voucher_id for update;
  if not found then
    raise exception 'VOUCHER_NOT_FOUND' using errcode = 'P0001';
  end if;
  if v_voucher.status <> 'available' then
    raise exception 'VOUCHER_NOT_AVAILABLE' using errcode = 'P0001';
  end if;

  update public.vouchers
  set status = 'reserved', order_id = p_order_id, reserved_at = now(), updated_at = now()
  where id = p_voucher_id;

  update public.orders
  set status = 'approved', reviewed_by = v_actor, reviewed_at = coalesce(reviewed_at, now())
  where id = p_order_id and status in ('pending_review', 'awaiting_payment');

  insert into public.admin_audit_logs (actor_id, action, entity_table, entity_id, metadata)
  values (
    v_actor, 'cod.voucher_reserved', 'orders', p_order_id::text,
    jsonb_build_object('voucher_id', p_voucher_id)
  );

  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.confirm_cod_delivery(p_order_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_shipment record;
  v_voucher uuid;
begin
  if v_actor is null or not public.is_staff() or not public.has_aal2() then
    raise exception 'ADMIN_AAL2_REQUIRED' using errcode = '42501';
  end if;

  select * into v_shipment from public.cod_shipments where order_id = p_order_id for update;
  if not found then
    raise exception 'SHIPMENT_NOT_FOUND' using errcode = 'P0001';
  end if;

  if v_shipment.status = 'delivered' then
    select id into v_voucher from public.vouchers where order_id = p_order_id;
    return jsonb_build_object('voucher_id', v_voucher, 'idempotent', true);
  end if;

  select id into v_voucher
  from public.vouchers
  where order_id = p_order_id and status = 'reserved'
  for update;

  if v_voucher is null then
    raise exception 'NO_RESERVED_VOUCHER' using errcode = 'P0001';
  end if;

  update public.cod_shipments
  set status = 'delivered', delivered_at = now(), delivery_confirmed_by = v_actor
  where order_id = p_order_id;

  update public.vouchers
  set status = 'active', updated_at = now()
  where id = v_voucher;

  insert into public.admin_audit_logs (actor_id, action, entity_table, entity_id, metadata)
  values (
    v_actor, 'cod.delivered_and_activated', 'orders', p_order_id::text,
    jsonb_build_object('voucher_id', v_voucher)
  );

  return jsonb_build_object('voucher_id', v_voucher, 'idempotent', false);
end;
$$;

create or replace function public.confirm_cod_return(p_order_id uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_voucher uuid;
begin
  if v_actor is null or not public.is_staff() or not public.has_aal2() then
    raise exception 'ADMIN_AAL2_REQUIRED' using errcode = '42501';
  end if;

  update public.cod_shipments
  set status = 'returned', returned_at = now(), return_reason = p_reason
  where order_id = p_order_id and status <> 'returned';

  update public.vouchers
  set status = 'revoked', revoked_at = now(), revoke_reason = p_reason, updated_at = now()
  where order_id = p_order_id and status in ('reserved', 'active')
  returning id into v_voucher;

  insert into public.admin_audit_logs (actor_id, action, entity_table, entity_id, metadata)
  values (
    v_actor, 'cod.returned_and_revoked', 'orders', p_order_id::text,
    jsonb_build_object('voucher_id', v_voucher, 'reason', p_reason)
  );

  return jsonb_build_object('voucher_id', v_voucher);
end;
$$;

-- ---------------------------------------------------------------------------
-- Progress bookkeeping
-- ---------------------------------------------------------------------------
create or replace function public.touch_unit_progress(
  p_unit_id text,
  p_tab public.unit_tab,
  p_item_id text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_season uuid := public.current_season_id();
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED' using errcode = '42501';
  end if;
  if not public.can_access_unit(p_unit_id) then
    raise exception 'UNIT_LOCKED' using errcode = '42501';
  end if;

  insert into public.user_unit_progress (
    user_id, season_id, unit_id, last_tab, last_item_id, last_seen_at
  )
  values (v_uid, v_season, p_unit_id, p_tab, p_item_id, now())
  on conflict (user_id, season_id, unit_id) do update
    set last_tab = excluded.last_tab,
        last_item_id = coalesce(excluded.last_item_id, public.user_unit_progress.last_item_id),
        last_seen_at = now(),
        updated_at = now();

  return jsonb_build_object('ok', true);
end;
$$;

-- ---------------------------------------------------------------------------
-- Execution privileges
-- ---------------------------------------------------------------------------
revoke all on function public.submit_practice_attempt(text, text[], text, uuid) from anon;
revoke all on function public.assess_practice_attempt(uuid, public.self_assessment) from anon;
revoke all on function public.approve_payment_order(uuid, text, text, text) from anon;
revoke all on function public.reject_payment_order(uuid, text) from anon;
revoke all on function public.reserve_cod_voucher(uuid, uuid) from anon;
revoke all on function public.confirm_cod_delivery(uuid) from anon;
revoke all on function public.confirm_cod_return(uuid, text) from anon;
