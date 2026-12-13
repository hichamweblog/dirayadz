-- Diraya — initial season and Season Pass plan.
-- Prices/fees are database-managed; the owner can change them from /admin/seasons.

insert into public.seasons (slug, name_ar, starts_on, ends_on, is_active, enrollment_open, message_ar)
values (
  '2026-2027',
  'موسم بكالوريا 2027',
  '2026-09-01',
  '2027-06-30',
  true,
  true,
  'اشتراك موسم البكالوريا صالح إلى غاية 30 جوان 2027.'
)
on conflict (slug) do nothing;

insert into public.plans (season_id, name_ar, price_dzd, delivery_fee_dzd, is_active)
select id, 'اشتراك موسم البكالوريا', 2000, 0, true
from public.seasons
where slug = '2026-2027'
on conflict (season_id) do nothing;
