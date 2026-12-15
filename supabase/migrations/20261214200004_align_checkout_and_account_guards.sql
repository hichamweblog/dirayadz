-- Apply after 20261214195416. Preserve the checkout signature and grants.
do $$
declare
  body text := pg_get_functiondef('private.create_payment_order(public.payment_method,text,text,text,text,text,text,text,text)'::regprocedure);
begin
  if strpos(body, $old$('home', 'desk')$old$) = 0 then
    raise exception 'Unexpected checkout definition';
  end if;
  execute replace(body, $old$('home', 'desk')$old$, $new$('home', 'office')
       or (p_delivery_type = 'home' and nullif(btrim(p_address),'') is null)$new$);
end;
$$;

-- Evaluate profile restrictions as the writer; keep registration counting privileged.
alter function private.guard_profile_update() security invoker;
create function private.guard_device_update() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if new.id is distinct from old.id or new.user_id is distinct from old.user_id
     or (old.revoked_at is not null and new.revoked_at is null) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function private.guard_device_update() from public, anon, authenticated;
drop trigger registered_devices_limit on public.registered_devices;
create trigger registered_devices_limit before insert on public.registered_devices
  for each row execute function private.enforce_device_limit();
create trigger registered_devices_guard before update on public.registered_devices
  for each row execute function private.guard_device_update();

-- Only the audited RPCs transition orders and shipments.
drop policy orders_staff_update on public.orders;
drop policy cod_staff_update on public.cod_shipments;
alter policy audit_admin_insert on public.admin_audit_logs with check (
  actor_id = (select auth.uid()) and (private.is_admin() or
    (private.is_order_staff() and action = 'cod.csv_exported' and entity_table = 'cod_shipments'))
);
alter policy profiles_select on public.profiles using (
  id = (select auth.uid()) or private.is_admin() or
  (private.is_order_staff() and exists(select 1 from public.orders o where o.user_id = profiles.id))
);
alter policy vouchers_select on public.vouchers using (private.is_admin());
alter policy subscriptions_select on public.subscriptions using (user_id = (select auth.uid()) or private.is_admin());
alter policy redemptions_select on public.voucher_redemptions using (user_id = (select auth.uid()) or private.is_admin());

create function private.order_voucher_inventory() returns table(id uuid, order_id uuid, status public.voucher_status)
language sql stable security definer set search_path = '' as $$
  select v.id, v.order_id, v.status from public.vouchers v
  where (select auth.uid()) is not null and private.is_order_staff()
    and (v.order_id is not null or v.status = 'available')
  order by v.created_at desc;
$$;
revoke all on function private.order_voucher_inventory() from public,anon;
grant execute on function private.order_voucher_inventory() to authenticated;
create function public.order_voucher_inventory() returns table(id uuid, order_id uuid, status public.voucher_status)
language sql stable security invoker set search_path = '' as $$
  select * from private.order_voucher_inventory();
$$;
revoke all on function public.order_voucher_inventory() from public,anon;
grant execute on function public.order_voucher_inventory() to authenticated;

-- A standalone gift voucher has no order. Use a typed row even for this case.
do $$
declare
  body text := pg_get_functiondef('private.redeem_voucher_internal(uuid,uuid,text)'::regprocedure);
begin
  body := replace(body,'v_order record;', 'v_order public.orders%rowtype;');
  body := replace(body,'select payment_method, contract_version, contract_accepted_at','select *');
  execute body;
end;
$$;
