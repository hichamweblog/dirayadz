-- Diraya — owner-managed application settings (payment instructions, support).
create table if not exists public.app_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_by uuid references auth.users (id),
  updated_at timestamptz not null default now()
);

alter table public.app_settings enable row level security;

drop policy if exists app_settings_read on public.app_settings;
create policy app_settings_read on public.app_settings for select using (true);

drop policy if exists app_settings_admin_write on public.app_settings;
create policy app_settings_admin_write on public.app_settings for all
  using (public.is_admin()) with check (public.is_admin());

-- Payment instructions are intentionally empty until the owner fills them in:
-- never invent bank account numbers.
insert into public.app_settings (key, value)
values (
  'payment',
  jsonb_build_object(
    'ccpAccount', '',
    'ccpKey', '',
    'baridimobPhone', '',
    'instructionsAr', ''
  )
)
on conflict (key) do nothing;
