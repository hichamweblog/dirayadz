begin;

create table public.yalidine_wilayas (
  wilaya_id integer primary key check (wilaya_id between 1 and 58),
  wilaya_name text not null,
  fetched_at timestamptz not null default now()
);

create table public.yalidine_delivery_rates (
  from_wilaya_id integer not null check (from_wilaya_id = 13),
  to_wilaya_id integer not null references public.yalidine_wilayas (wilaya_id) on delete cascade,
  to_wilaya_name text not null,
  commune_id integer not null check (commune_id > 0),
  commune_name text not null,
  express_home_dzd integer not null check (express_home_dzd >= 0),
  express_desk_dzd integer not null check (express_desk_dzd >= 0),
  fetched_at timestamptz not null default now(),
  primary key (from_wilaya_id, to_wilaya_id, commune_id)
);

alter table public.yalidine_delivery_rates enable row level security;
alter table public.yalidine_wilayas enable row level security;
revoke all on table public.yalidine_delivery_rates from public, anon, authenticated;
revoke all on table public.yalidine_wilayas from public, anon, authenticated;
grant select on table public.yalidine_delivery_rates to authenticated;
grant select on table public.yalidine_wilayas to authenticated;
grant select, insert, update, delete on table public.yalidine_delivery_rates to service_role;
grant select, insert, update, delete on table public.yalidine_wilayas to service_role;

create policy yalidine_delivery_rates_authenticated_read
  on public.yalidine_delivery_rates for select to authenticated
  using (true);
create policy yalidine_wilayas_authenticated_read
  on public.yalidine_wilayas for select to authenticated
  using (true);

create function public.replace_yalidine_delivery_rates(p_wilayas jsonb, p_rows jsonb)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_inserted integer;
begin
  if jsonb_typeof(p_wilayas) is distinct from 'array'
     or jsonb_array_length(p_wilayas) <> 58
     or jsonb_typeof(p_rows) is distinct from 'array'
     or jsonb_array_length(p_rows) < 58 then
    raise exception 'INVALID_DELIVERY_RATE_SNAPSHOT' using errcode = '22023';
  end if;

  if (
    select count(distinct w.wilaya_id)
    from jsonb_to_recordset(p_wilayas) as w(wilaya_id integer, wilaya_name text)
  ) <> 58
  or exists (
    select 1
    from jsonb_to_recordset(p_wilayas) as w(wilaya_id integer, wilaya_name text)
    where w.wilaya_id not between 1 and 58
       or nullif(btrim(w.wilaya_name), '') is null
  ) then
    raise exception 'INVALID_DELIVERY_WILAYA_SNAPSHOT' using errcode = '22023';
  end if;

  if (
    select count(distinct r.to_wilaya_id)
    from jsonb_to_recordset(p_rows) as r(
      to_wilaya_id integer,
      to_wilaya_name text,
      commune_id integer,
      commune_name text,
      express_home_dzd integer,
      express_desk_dzd integer
    )
  ) <> 58 then
    raise exception 'INCOMPLETE_DELIVERY_RATE_SNAPSHOT' using errcode = '22023';
  end if;

  if exists (
    select 1
    from jsonb_to_recordset(p_rows) as r(
      to_wilaya_id integer,
      to_wilaya_name text,
      commune_id integer,
      commune_name text,
      express_home_dzd integer,
      express_desk_dzd integer
    )
    where r.to_wilaya_id not between 1 and 58
       or nullif(btrim(r.to_wilaya_name), '') is null
       or coalesce(r.commune_id, 0) <= 0
       or nullif(btrim(r.commune_name), '') is null
       or coalesce(r.express_home_dzd, -1) < 0
       or coalesce(r.express_desk_dzd, -1) < 0
  ) then
    raise exception 'INVALID_DELIVERY_RATE_ROW' using errcode = '22023';
  end if;

  if exists (
    select r.to_wilaya_id
    from jsonb_to_recordset(p_rows) as r(
      to_wilaya_id integer,
      to_wilaya_name text,
      commune_id integer,
      commune_name text,
      express_home_dzd integer,
      express_desk_dzd integer
    )
    group by r.to_wilaya_id
    having count(distinct r.to_wilaya_name) <> 1
  ) then
    raise exception 'INCONSISTENT_DELIVERY_WILAYA_NAMES' using errcode = '22023';
  end if;

  if exists (
    select 1
    from jsonb_to_recordset(p_rows) as r(
      to_wilaya_id integer,
      to_wilaya_name text,
      commune_id integer,
      commune_name text,
      express_home_dzd integer,
      express_desk_dzd integer
    )
    join jsonb_to_recordset(p_wilayas) as w(wilaya_id integer, wilaya_name text)
      on w.wilaya_id = r.to_wilaya_id
    where lower(btrim(w.wilaya_name)) <> lower(btrim(r.to_wilaya_name))
  ) then
    raise exception 'MISMATCHED_DELIVERY_WILAYA_NAMES' using errcode = '22023';
  end if;

  delete from public.yalidine_delivery_rates
  where from_wilaya_id = 13;

  delete from public.yalidine_wilayas;
  insert into public.yalidine_wilayas (wilaya_id, wilaya_name, fetched_at)
  select w.wilaya_id, btrim(w.wilaya_name), now()
  from jsonb_to_recordset(p_wilayas) as w(wilaya_id integer, wilaya_name text);

  insert into public.yalidine_delivery_rates (
    from_wilaya_id,
    to_wilaya_id,
    to_wilaya_name,
    commune_id,
    commune_name,
    express_home_dzd,
    express_desk_dzd,
    fetched_at
  )
  select
    13,
    r.to_wilaya_id,
    btrim(r.to_wilaya_name),
    r.commune_id,
    btrim(r.commune_name),
    r.express_home_dzd,
    r.express_desk_dzd,
    now()
  from jsonb_to_recordset(p_rows) as r(
    to_wilaya_id integer,
    to_wilaya_name text,
    commune_id integer,
    commune_name text,
    express_home_dzd integer,
    express_desk_dzd integer
  );

  get diagnostics v_inserted = row_count;
  return v_inserted;
end;
$$;

revoke all on function public.replace_yalidine_delivery_rates(jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.replace_yalidine_delivery_rates(jsonb, jsonb) to service_role;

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
  v_rate record;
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

  select id, price_dzd into v_plan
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

    select
      to_wilaya_name,
      commune_name,
      case
        when p_delivery_type = 'home' then express_home_dzd
        else express_desk_dzd
      end as delivery_fee_dzd
    into v_rate
    from public.yalidine_delivery_rates
    where from_wilaya_id = 13
      and to_wilaya_name = btrim(p_wilaya)
      and commune_name = btrim(p_commune);

    if not found then
      raise exception 'DELIVERY_RATE_UNAVAILABLE' using errcode = 'P0001';
    end if;

    v_delivery_fee := v_rate.delivery_fee_dzd;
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
      v_rate.to_wilaya_name,
      v_rate.commune_name,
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

commit;