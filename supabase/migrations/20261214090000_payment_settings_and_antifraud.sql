-- Diraya — Seed official BaridiMob RIP & CCP account defaults, harden receipt storage,
-- and add cryptographic duplicate-hash + normalized transaction-ref + forensics anti-fraud checks.

-- ---------------------------------------------------------------------------
-- 1. Seed BaridiMob RIP & CCP account details (preserving holder name/wilaya/instructions if set)
-- ---------------------------------------------------------------------------
update public.app_settings
set value = jsonb_strip_nulls(coalesce(value, '{}'::jsonb)) || jsonb_build_object(
  'baridimobRip', '00799999000861232457',
  'ccpAccount', '0008612324',
  'ccpKey', '57'
),
    updated_at = now()
where key = 'payment';

-- ---------------------------------------------------------------------------
-- 2. Harden payment-receipts bucket (8 MB limit, safe image + PDF MIME types only)
-- ---------------------------------------------------------------------------
update storage.buckets
set file_size_limit = 8388608,
    allowed_mime_types = array[
      'image/jpeg',
      'image/png',
      'image/webp',
      'image/heic',
      'image/heif',
      'application/pdf'
    ]
where id = 'payment-receipts';

-- ---------------------------------------------------------------------------
-- 3. Extend ccp_submissions for anti-fraud verification & duplicate-proof hashes
-- ---------------------------------------------------------------------------
alter table public.ccp_submissions
  add column if not exists receipt_sha256 text,
  add column if not exists receipt_bytes integer,
  add column if not exists transaction_ref_norm text,
  add column if not exists fraud_flags text[] not null default '{}',
  add column if not exists receipt_meta jsonb not null default '{}'::jsonb,
  add column if not exists server_verified_at timestamptz;

update public.ccp_submissions
set transaction_ref_norm = nullif(upper(regexp_replace(btrim(transaction_ref), '[\s\-_/.]+', '', 'g')), '')
where transaction_ref is not null and transaction_ref_norm is null;

create unique index if not exists ccp_submissions_sha256_idx
  on public.ccp_submissions (receipt_sha256)
  where receipt_sha256 is not null;

create unique index if not exists ccp_submissions_txref_norm_idx
  on public.ccp_submissions (transaction_ref_norm)
  where transaction_ref_norm is not null;

-- ---------------------------------------------------------------------------
-- 4. Upgrade submit_payment_receipt RPC with duplicate hash/ref & format checks
-- ---------------------------------------------------------------------------
drop function if exists public.submit_payment_receipt(uuid, text, text, text, timestamptz);

create or replace function public.submit_payment_receipt(
  p_order_id uuid,
  p_receipt_path text,
  p_receipt_mime text default null,
  p_transaction_ref text default null,
  p_transaction_at timestamptz default null,
  p_receipt_sha256 text default null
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
  v_norm_ref text := nullif(upper(regexp_replace(coalesce(v_clean_ref, ''), '[\s\-_/.]+', '', 'g')), '');
  v_clean_sha text := nullif(lower(btrim(coalesce(p_receipt_sha256, ''))), '');
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED' using errcode = '42501';
  end if;

  if p_receipt_path is null or length(btrim(p_receipt_path)) < 5 or p_receipt_path not like (v_uid::text || '/%') then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;

  if v_clean_sha is not null and v_clean_sha !~ '^[0-9a-f]{64}$' then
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

  if v_order.payment_method = 'baridimob' and (v_norm_ref is null or length(v_norm_ref) < 6) then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;

  if v_norm_ref is not null and exists (
    select 1 from public.ccp_submissions s
    where s.transaction_ref_norm = v_norm_ref
      and s.order_id <> p_order_id
  ) then
    raise exception 'DUPLICATE_TRANSACTION_REF' using errcode = 'P0001';
  end if;

  if v_clean_sha is not null and exists (
    select 1 from public.ccp_submissions s
    where s.receipt_sha256 = v_clean_sha
      and s.order_id <> p_order_id
  ) then
    raise exception 'DUPLICATE_RECEIPT' using errcode = 'P0001';
  end if;

  insert into public.ccp_submissions (
    order_id, receipt_path, receipt_mime, transaction_ref, transaction_ref_norm,
    transaction_at, receipt_sha256, server_verified_at, fraud_flags, receipt_meta, submitted_at
  )
  values (
    p_order_id,
    p_receipt_path,
    nullif(btrim(coalesce(p_receipt_mime, '')), ''),
    v_clean_ref,
    v_norm_ref,
    p_transaction_at,
    v_clean_sha,
    null,
    '{}'::text[],
    '{}'::jsonb,
    now()
  )
  on conflict (order_id) do update
    set receipt_path = excluded.receipt_path,
        receipt_mime = excluded.receipt_mime,
        transaction_ref = excluded.transaction_ref,
        transaction_ref_norm = excluded.transaction_ref_norm,
        transaction_at = excluded.transaction_at,
        receipt_sha256 = excluded.receipt_sha256,
        server_verified_at = null,
        fraud_flags = '{}'::text[],
        receipt_meta = '{}'::jsonb,
        submitted_at = now();

  update public.orders
  set status = 'pending_review',
      rejection_reason = null,
      updated_at = now()
  where id = p_order_id;

  return jsonb_build_object('ok', true, 'order_id', p_order_id, 'status', 'pending_review');
end;
$$;

revoke all on function public.submit_payment_receipt(uuid, text, text, text, timestamptz, text) from anon;
