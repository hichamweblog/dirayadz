create schema if not exists private;

revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create or replace function private.cancel_unpaid_order(p_order_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_order public.orders%rowtype;
  v_shipment_status public.shipment_status;
begin
  if v_user_id is null then
    raise exception 'AUTH_REQUIRED' using errcode = '42501';
  end if;

  select *
  into v_order
  from public.orders
  where id = p_order_id
  for update;

  if not found or v_order.user_id <> v_user_id then
    raise exception 'ORDER_NOT_FOUND' using errcode = 'P0001';
  end if;

  if v_order.status = 'cancelled' then
    return jsonb_build_object('ok', true, 'status', 'cancelled', 'already_cancelled', true);
  end if;

  if v_order.status <> 'awaiting_payment'
     or exists (
       select 1
       from public.ccp_submissions
       where order_id = p_order_id
     ) then
    raise exception 'ORDER_NOT_REVIEWABLE' using errcode = 'P0001';
  end if;

  if v_order.payment_method = 'cod' then
    select status
    into v_shipment_status
    from public.cod_shipments
    where order_id = p_order_id
    for update;

    if found and v_shipment_status <> 'pending' then
      raise exception 'ORDER_NOT_REVIEWABLE' using errcode = 'P0001';
    end if;

    delete from public.cod_shipments
    where order_id = p_order_id
      and status = 'pending';
  end if;

  update public.orders
  set status = 'cancelled',
      updated_at = now()
  where id = p_order_id
    and status = 'awaiting_payment';

  if not found then
    raise exception 'ORDER_NOT_REVIEWABLE' using errcode = 'P0001';
  end if;

  return jsonb_build_object('ok', true, 'status', 'cancelled', 'already_cancelled', false);
end;
$$;

revoke all on function private.cancel_unpaid_order(uuid) from public, anon;
grant execute on function private.cancel_unpaid_order(uuid) to authenticated;

create or replace function public.cancel_unpaid_order(p_order_id uuid)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.cancel_unpaid_order(p_order_id);
$$;

revoke all on function public.cancel_unpaid_order(uuid) from public, anon;
grant execute on function public.cancel_unpaid_order(uuid) to authenticated;