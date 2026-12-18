-- Restores the order RPC from 20261218104458 and removes the imported tariff snapshot.
begin;

drop function if exists public.replace_yalidine_delivery_rates(jsonb, jsonb);

create or replace function private.create_payment_order(
  p_method public.payment_method,
  p_reference text,
  p_contract_version text,
  p_full_name text default null,
  p_phone text default null,
  p_wilaya text default null,
  p_commune text default null,
  p_delivery_type text default null,
  p_address text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_season record;
  v_plan record;
  v_existing record;
  v_order record;
  v_delivery_fee integer := 0;
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED' using errcode = '42501';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_uid::text, 2026));

  select id, enrollment_open, ends_on into v_season
  from public.seasons
  where is_active
  limit 1;

  if not found then
    raise exception 'NO_ACTIVE_SEASON' using errcode = 'P0001';
  end if;
  if not v_season.enrollment_open
     or v_season.ends_on < (now() at time zone 'Africa/Algiers')::date then
    raise exception 'ORDER_NOT_REVIEWABLE' using errcode = 'P0001';
  end if;

  if private.has_active_subscription(v_uid, v_season.id) then
    raise exception 'ALREADY_SUBSCRIBED' using errcode = 'P0001';
  end if;

  select id, price_dzd, delivery_fee_dzd into v_plan
  from public.plans
  where season_id = v_season.id and is_active
  limit 1;

  if not found then
    raise exception 'NO_ACTIVE_PLAN' using errcode = 'P0001';
  end if;

  select id, reference, payment_method into v_existing
  from public.orders
  where season_id = v_season.id
    and user_id = v_uid
    and status in ('awaiting_payment', 'pending_review')
  order by created_at desc
  limit 1;

  if found then
    return jsonb_build_object(
      'order_id', v_existing.id,
      'reference', v_existing.reference,
      'method', v_existing.payment_method,
      'reused', true
    );
  end if;

  if p_method = 'cod' then
    if nullif(btrim(coalesce(p_full_name, '')), '') is null
       or nullif(btrim(coalesce(p_phone, '')), '') is null
       or nullif(btrim(coalesce(p_wilaya, '')), '') is null
       or nullif(btrim(coalesce(p_commune, '')), '') is null
       or coalesce(p_delivery_type, '') not in ('home', 'office')
       or (p_delivery_type = 'home' and nullif(btrim(p_address), '') is null) then
      raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
    end if;
    v_delivery_fee := coalesce(v_plan.delivery_fee_dzd, 0);
  end if;

  insert into public.orders (
    reference, user_id, season_id, plan_id, payment_method,
    status, amount_dzd, delivery_fee_dzd, contract_version, contract_accepted_at
  )
  values (
    p_reference, v_uid, v_season.id, v_plan.id, p_method,
    'awaiting_payment', v_plan.price_dzd, v_delivery_fee, p_contract_version, now()
  )
  returning id, reference, payment_method into v_order;

  if p_method = 'cod' then
    insert into public.cod_shipments (
      order_id, full_name, phone, wilaya, commune, delivery_type, address
    )
    values (
      v_order.id,
      btrim(p_full_name),
      btrim(p_phone),
      btrim(p_wilaya),
      btrim(p_commune),
      p_delivery_type,
      nullif(btrim(coalesce(p_address, '')), '')
    );
  end if;

  return jsonb_build_object(
    'order_id', v_order.id,
    'reference', v_order.reference,
    'method', v_order.payment_method,
    'reused', false
  );
end;
$$;

drop table if exists public.yalidine_delivery_rates;
drop table if exists public.yalidine_wilayas;

commit;
