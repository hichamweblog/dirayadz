-- Diraya — receipt submission RPC, buyer voucher status/retrieval RPCs, and COD reserve guard.

-- ---------------------------------------------------------------------------
-- Atomic CCP / BaridiMob receipt submission & re-submission after rejection
-- ---------------------------------------------------------------------------
create or replace function public.submit_payment_receipt(
  p_order_id uuid,
  p_receipt_path text,
  p_receipt_mime text default null,
  p_transaction_ref text default null,
  p_transaction_at timestamptz default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_order record;
  v_clean_ref text := nullif(btrim(coalesce(p_transaction_ref, '')), '');
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED' using errcode = '42501';
  end if;

  if p_receipt_path is null or length(btrim(p_receipt_path)) < 5 or p_receipt_path not like (v_uid::text || '/%') then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;

  select * into v_order
  from public.orders
  where id = p_order_id
  for update;

  if not found or v_order.user_id <> v_uid then
    raise exception 'ORDER_NOT_FOUND' using errcode = '42501';
  end if;

  if v_order.payment_method not in ('ccp', 'baridimob')
     or v_order.status not in ('awaiting_payment', 'rejected', 'pending_review') then
    raise exception 'ORDER_NOT_REVIEWABLE' using errcode = 'P0001';
  end if;

  insert into public.ccp_submissions (
    order_id, receipt_path, receipt_mime, transaction_ref, transaction_at, submitted_at
  )
  values (
    p_order_id, p_receipt_path, nullif(btrim(coalesce(p_receipt_mime, '')), ''), v_clean_ref, p_transaction_at, now()
  )
  on conflict (order_id) do update
    set receipt_path = excluded.receipt_path,
        receipt_mime = excluded.receipt_mime,
        transaction_ref = excluded.transaction_ref,
        transaction_at = excluded.transaction_at,
        submitted_at = now();

  update public.orders
  set status = 'pending_review',
      rejection_reason = null,
      updated_at = now()
  where id = p_order_id;

  return jsonb_build_object('ok', true, 'order_id', p_order_id, 'status', 'pending_review');
end;
$$;

revoke all on function public.submit_payment_receipt(uuid, text, text, text, timestamptz) from anon;

-- ---------------------------------------------------------------------------
-- Buyer voucher status + encrypted code retrieval (CCP / BaridiMob gifting)
-- ---------------------------------------------------------------------------
create or replace function public.get_my_orders_voucher_status()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'order_id', v.order_id,
        'status', v.status,
        'redeemed_at', v.redeemed_at,
        'redeemed_by_self', (v.redeemed_by = auth.uid())
      )
    ),
    '[]'::jsonb
  )
  from public.vouchers v
  join public.orders o on o.id = v.order_id
  where auth.uid() is not null
    and o.user_id = auth.uid()
    and v.purchased_by = auth.uid()
    and o.payment_method in ('ccp', 'baridimob');
$$;

revoke all on function public.get_my_orders_voucher_status() from anon;

create or replace function public.get_purchased_order_voucher(p_order_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_order record;
  v_voucher record;
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED' using errcode = '42501';
  end if;

  select id, user_id, status, payment_method
  into v_order
  from public.orders
  where id = p_order_id;

  if not found or v_order.user_id <> v_uid then
    raise exception 'ORDER_NOT_FOUND' using errcode = '42501';
  end if;

  if v_order.status <> 'approved' or v_order.payment_method not in ('ccp', 'baridimob') then
    raise exception 'ORDER_NOT_REVIEWABLE' using errcode = 'P0001';
  end if;

  select id, status, code_encrypted, encryption_key_version, redeemed_at, redeemed_by
  into v_voucher
  from public.vouchers
  where order_id = p_order_id and purchased_by = v_uid
  limit 1;

  if not found then
    raise exception 'VOUCHER_NOT_FOUND' using errcode = 'P0001';
  end if;

  return jsonb_build_object(
    'voucher_id', v_voucher.id,
    'status', v_voucher.status,
    'code_encrypted', case when v_voucher.status = 'active' then v_voucher.code_encrypted else null end,
    'encryption_key_version', v_voucher.encryption_key_version,
    'redeemed_at', v_voucher.redeemed_at,
    'redeemed_by_self', (v_voucher.redeemed_by = v_uid)
  );
end;
$$;

revoke all on function public.get_purchased_order_voucher(uuid) from anon;

-- ---------------------------------------------------------------------------
-- Keep COD shipment status synchronized when reserving a printed voucher
-- ---------------------------------------------------------------------------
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

  if exists (
    select 1 from public.vouchers
    where order_id = p_order_id and status in ('reserved', 'active', 'redeemed')
  ) then
    raise exception 'ORDER_NOT_REVIEWABLE' using errcode = 'P0001';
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

  update public.cod_shipments
  set status = 'confirmed', updated_at = now()
  where order_id = p_order_id and status = 'pending';

  insert into public.admin_audit_logs (actor_id, action, entity_table, entity_id, metadata)
  values (
    v_actor, 'cod.voucher_reserved', 'orders', p_order_id::text,
    jsonb_build_object('voucher_id', p_voucher_id)
  );

  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.reserve_cod_voucher(uuid, uuid) from anon;
