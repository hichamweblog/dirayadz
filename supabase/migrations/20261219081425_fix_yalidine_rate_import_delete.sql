begin;

create or replace function public.replace_yalidine_delivery_rates(p_wilayas jsonb, p_rows jsonb)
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

  delete from public.yalidine_wilayas
  where wilaya_id between 1 and 58;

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

commit;