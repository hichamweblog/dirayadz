-- Diraya — access helpers, RLS policies, storage policies, signup trigger.

-- ---------------------------------------------------------------------------
-- Helper functions (all pin search_path and validate auth.uid explicitly)
-- ---------------------------------------------------------------------------
create or replace function public.current_season_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select id from public.seasons where is_active limit 1;
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
    and exists (
      select 1 from public.admin_roles
      where user_id = auth.uid() and role in ('owner', 'admin')
    );
$$;

create or replace function public.has_admin_role(p_role public.app_role)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
    and exists (
      select 1 from public.admin_roles
      where user_id = auth.uid() and role = p_role
    );
$$;

create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
    and exists (select 1 from public.admin_roles where user_id = auth.uid());
$$;

create or replace function public.has_aal2()
returns boolean
language sql
stable
as $$
  select coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2';
$$;

create or replace function public.has_active_subscription(p_user_id uuid, p_season_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.subscriptions s
    where s.user_id = p_user_id
      and s.season_id = p_season_id
      and s.is_active
      and s.ends_at >= now()
  );
$$;

create or replace function public.unit_is_published(p_unit_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.units u
    where u.id = p_unit_id and u.status = 'published' and not u.is_deleted
  );
$$;

-- Free units (01, 02) are readable by any authenticated student; other
-- published units require an active Season Pass for the active season.
create or replace function public.can_access_unit(p_unit_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.units u
    where u.id = p_unit_id
      and u.status = 'published'
      and not u.is_deleted
      and auth.uid() is not null
      and (
        u.is_free
        or public.has_active_subscription(auth.uid(), public.current_season_id())
      )
  );
$$;

-- ---------------------------------------------------------------------------
-- Profiles provisioning on signup
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name, avatar_url)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'),
    new.raw_user_meta_data ->> 'avatar_url'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.seasons enable row level security;
alter table public.plans enable row level security;
alter table public.profiles enable row level security;
alter table public.admin_roles enable row level security;
alter table public.registered_devices enable row level security;
alter table public.units enable row level security;
alter table public.unit_sections enable row level security;
alter table public.knowledge_nodes enable row level security;
alter table public.official_elements enable row level security;
alter table public.lesson_blocks enable row level security;
alter table public.memorization_summaries enable row level security;
alter table public.content_tables enable row level security;
alter table public.distinction_tables enable row level security;
alter table public.religious_texts enable row level security;
alter table public.unit_rules enable row level security;
alter table public.unit_benefits enable row level security;
alter table public.mindmaps enable row level security;
alter table public.mindmap_nodes enable row level security;
alter table public.flashcards enable row level security;
alter table public.practice_items enable row level security;
alter table public.practice_choices enable row level security;
alter table public.practice_answer_keys enable row level security;
alter table public.exam_questions enable row level security;
alter table public.exam_sub_questions enable row level security;
alter table public.exam_model_answers enable row level security;
alter table public.user_unit_progress enable row level security;
alter table public.user_section_progress enable row level security;
alter table public.user_card_states enable row level security;
alter table public.fsrs_review_logs enable row level security;
alter table public.practice_attempts enable row level security;
alter table public.exam_attempts enable row level security;
alter table public.orders enable row level security;
alter table public.ccp_submissions enable row level security;
alter table public.cod_shipments enable row level security;
alter table public.voucher_batches enable row level security;
alter table public.vouchers enable row level security;
alter table public.subscriptions enable row level security;
alter table public.voucher_redemptions enable row level security;
alter table public.content_revisions enable row level security;
alter table public.content_reports enable row level security;
alter table public.admin_audit_logs enable row level security;
alter table public.import_runs enable row level security;

-- Seasons and plans: public commercial metadata, read-only.
drop policy if exists seasons_read on public.seasons;
create policy seasons_read on public.seasons for select using (true);
drop policy if exists seasons_admin_write on public.seasons;
create policy seasons_admin_write on public.seasons for all
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists plans_read on public.plans;
create policy plans_read on public.plans for select using (true);
drop policy if exists plans_admin_write on public.plans;
create policy plans_admin_write on public.plans for all
  using (public.is_admin()) with check (public.is_admin());

-- Profiles
drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own on public.profiles for select
  using (id = auth.uid() or public.is_staff());
drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles for update
  using (id = auth.uid()) with check (id = auth.uid());
drop policy if exists profiles_admin_all on public.profiles;
create policy profiles_admin_all on public.profiles for all
  using (public.is_admin()) with check (public.is_admin());

-- RBAC
drop policy if exists admin_roles_select on public.admin_roles;
create policy admin_roles_select on public.admin_roles for select
  using (user_id = auth.uid() or public.is_admin());
drop policy if exists admin_roles_admin_write on public.admin_roles;
create policy admin_roles_admin_write on public.admin_roles for all
  using (public.is_admin()) with check (public.is_admin());

-- Devices
drop policy if exists devices_select_own on public.registered_devices;
create policy devices_select_own on public.registered_devices for select
  using (user_id = auth.uid() or public.is_staff());
drop policy if exists devices_insert_own on public.registered_devices;
create policy devices_insert_own on public.registered_devices for insert
  with check (user_id = auth.uid());
drop policy if exists devices_update_own on public.registered_devices;
create policy devices_update_own on public.registered_devices for update
  using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists devices_admin_write on public.registered_devices;
create policy devices_admin_write on public.registered_devices for all
  using (public.is_staff()) with check (public.is_staff());

-- Content tables: rows with status are published individually; every row also
-- inherits the published unit's access policy. This prevents draft CMS rows
-- from being fetched through PostgREST even when a sibling row is published.
do $$
declare
  t text;
begin
  foreach t in array array[
    'unit_sections','knowledge_nodes','religious_texts','unit_rules','unit_benefits','mindmaps'
  ]
  loop
    execute format('drop policy if exists %I_student_read on public.%I', t, t);
    execute format(
      'create policy %I_student_read on public.%I for select using (not is_deleted and public.can_access_unit(unit_id))',
      t, t
    );
    execute format('drop policy if exists %I_admin_all on public.%I', t, t);
    execute format(
      'create policy %I_admin_all on public.%I for all using (public.is_admin()) with check (public.is_admin())',
      t, t
    );
  end loop;

  foreach t in array array[
    'lesson_blocks','memorization_summaries','content_tables','distinction_tables',
    'flashcards','practice_items','exam_questions'
  ]
  loop
    execute format('drop policy if exists %I_student_read on public.%I', t, t);
    execute format(
      'create policy %I_student_read on public.%I for select using (not is_deleted and status = ''published'' and public.can_access_unit(unit_id))',
      t, t
    );
    execute format('drop policy if exists %I_admin_all on public.%I', t, t);
    execute format(
      'create policy %I_admin_all on public.%I for all using (public.is_admin()) with check (public.is_admin())',
      t, t
    );
  end loop;
end;
$$;

-- Ministerial elements do not have a per-row soft-delete or status column.
drop policy if exists official_elements_student_read on public.official_elements;
create policy official_elements_student_read on public.official_elements for select
  using (public.can_access_unit(unit_id));
drop policy if exists official_elements_admin_all on public.official_elements;
create policy official_elements_admin_all on public.official_elements for all
  using (public.is_admin()) with check (public.is_admin());

-- Units themselves have no unit_id column; separate policies.
-- Unit metadata (title, free flag, ordering) is public catalogue information:
-- the landing page and the units index must be able to show all published units.
-- Lesson, flashcard, practice and exam content stay gated by can_access_unit().
drop policy if exists units_student_read on public.units;
create policy units_student_read on public.units for select
  using ((status = 'published' and not is_deleted) or public.is_admin());
drop policy if exists units_admin_all on public.units;
create policy units_admin_all on public.units for all
  using (public.is_admin()) with check (public.is_admin());

-- Mind map nodes inherit accessibility through their parent map.
drop policy if exists mindmap_nodes_student_read on public.mindmap_nodes;
create policy mindmap_nodes_student_read on public.mindmap_nodes for select
  using (
    not is_deleted and exists (
      select 1 from public.mindmaps m
      where m.id = mindmap_id and not m.is_deleted and public.can_access_unit(m.unit_id)
    )
  );
drop policy if exists mindmap_nodes_admin_all on public.mindmap_nodes;
create policy mindmap_nodes_admin_all on public.mindmap_nodes for all
  using (public.is_admin()) with check (public.is_admin());

-- Practice choices follow their parent item's accessibility.
drop policy if exists practice_choices_student_read on public.practice_choices;
create policy practice_choices_student_read on public.practice_choices for select
  using (
    exists (
      select 1 from public.practice_items p
      where p.id = practice_id and p.status = 'published' and not p.is_deleted
        and public.can_access_unit(p.unit_id)
    )
  );
drop policy if exists practice_choices_admin_all on public.practice_choices;
create policy practice_choices_admin_all on public.practice_choices for all
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists exam_sub_questions_student_read on public.exam_sub_questions;
create policy exam_sub_questions_student_read on public.exam_sub_questions for select
  using (
    not is_deleted and exists (
      select 1 from public.exam_questions q
      where q.id = question_id and q.status = 'published' and not q.is_deleted
        and public.can_access_unit(q.unit_id)
    )
  );
drop policy if exists exam_sub_questions_admin_all on public.exam_sub_questions;
create policy exam_sub_questions_admin_all on public.exam_sub_questions for all
  using (public.is_admin()) with check (public.is_admin());

-- Answer keys and model answers: server + admin only. No student policy.
drop policy if exists practice_answer_keys_admin on public.practice_answer_keys;
create policy practice_answer_keys_admin on public.practice_answer_keys for all
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists exam_model_answers_admin on public.exam_model_answers;
create policy exam_model_answers_admin on public.exam_model_answers for all
  using (public.is_admin()) with check (public.is_admin());

-- Student learning state.
-- Practice and exam attempts are written only by validated SECURITY DEFINER RPCs;
-- direct student writes would let clients forge scores or reveal-state flags.
do $$
declare
  t text;
begin
  foreach t in array array[
    'user_unit_progress','user_section_progress','user_card_states','fsrs_review_logs'
  ]
  loop
    execute format('drop policy if exists %I_select_own on public.%I', t, t);
    execute format(
      'create policy %I_select_own on public.%I for select using (user_id = auth.uid() or public.is_staff())',
      t, t
    );
    execute format('drop policy if exists %I_write_own on public.%I', t, t);
    execute format(
      'create policy %I_write_own on public.%I for all using (user_id = auth.uid()) with check (user_id = auth.uid())',
      t, t
    );
  end loop;

  foreach t in array array['practice_attempts','exam_attempts']
  loop
    execute format('drop policy if exists %I_select_own on public.%I', t, t);
    execute format(
      'create policy %I_select_own on public.%I for select using (user_id = auth.uid() or public.is_staff())',
      t, t
    );
    execute format('drop policy if exists %I_write_own on public.%I', t, t);
  end loop;
end;
$$;

-- Commerce
drop policy if exists orders_select_own on public.orders;
create policy orders_select_own on public.orders for select
  using (user_id = auth.uid() or public.is_staff());
drop policy if exists orders_insert_own on public.orders;
create policy orders_insert_own on public.orders for insert
  with check (user_id = auth.uid());
drop policy if exists orders_staff_update on public.orders;
create policy orders_staff_update on public.orders for update
  using (public.is_staff()) with check (public.is_staff());

drop policy if exists ccp_select on public.ccp_submissions;
create policy ccp_select on public.ccp_submissions for select
  using (
    public.is_staff()
    or exists (select 1 from public.orders o where o.id = order_id and o.user_id = auth.uid())
  );
drop policy if exists ccp_insert_own on public.ccp_submissions;
create policy ccp_insert_own on public.ccp_submissions for insert
  with check (
    exists (select 1 from public.orders o where o.id = order_id and o.user_id = auth.uid())
  );

drop policy if exists cod_select on public.cod_shipments;
create policy cod_select on public.cod_shipments for select
  using (
    public.is_staff()
    or exists (select 1 from public.orders o where o.id = order_id and o.user_id = auth.uid())
  );
drop policy if exists cod_insert_own on public.cod_shipments;
create policy cod_insert_own on public.cod_shipments for insert
  with check (
    exists (select 1 from public.orders o where o.id = order_id and o.user_id = auth.uid())
  );
drop policy if exists cod_staff_update on public.cod_shipments;
create policy cod_staff_update on public.cod_shipments for update
  using (public.is_staff()) with check (public.is_staff());

-- Vouchers are never readable by students. Only staff may inspect them.
drop policy if exists vouchers_admin on public.vouchers;
create policy vouchers_admin on public.vouchers for all
  using (public.is_staff()) with check (public.is_staff());
drop policy if exists voucher_batches_admin on public.voucher_batches;
create policy voucher_batches_admin on public.voucher_batches for all
  using (public.is_staff()) with check (public.is_staff());

drop policy if exists subscriptions_select_own on public.subscriptions;
create policy subscriptions_select_own on public.subscriptions for select
  using (user_id = auth.uid() or public.is_staff());
drop policy if exists subscriptions_admin_write on public.subscriptions;
create policy subscriptions_admin_write on public.subscriptions for all
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists redemptions_select_own on public.voucher_redemptions;
create policy redemptions_select_own on public.voucher_redemptions for select
  using (user_id = auth.uid() or public.is_staff());

-- CMS revisions and admin audit trails are append-only for authenticated staff.
drop policy if exists content_revisions_admin on public.content_revisions;
drop policy if exists content_revisions_select on public.content_revisions;
drop policy if exists content_revisions_insert on public.content_revisions;
create policy content_revisions_select on public.content_revisions for select
  using (public.is_admin());
create policy content_revisions_insert on public.content_revisions for insert
  with check (public.is_admin());

drop policy if exists reports_select on public.content_reports;
create policy reports_select on public.content_reports for select
  using (user_id = auth.uid() or public.is_staff());
drop policy if exists reports_insert_own on public.content_reports;
create policy reports_insert_own on public.content_reports for insert
  with check (user_id = auth.uid());
drop policy if exists reports_staff_update on public.content_reports;
create policy reports_staff_update on public.content_reports for update
  using (public.is_staff()) with check (public.is_staff());

drop policy if exists audit_admin on public.admin_audit_logs;
drop policy if exists audit_admin_select on public.admin_audit_logs;
drop policy if exists audit_admin_insert on public.admin_audit_logs;
create policy audit_admin_select on public.admin_audit_logs for select
  using (public.is_admin());
create policy audit_admin_insert on public.admin_audit_logs for insert
  with check (public.is_admin());

drop policy if exists import_runs_admin on public.import_runs;
drop policy if exists import_runs_select on public.import_runs;
drop policy if exists import_runs_insert on public.import_runs;
create policy import_runs_select on public.import_runs for select
  using (public.is_admin());
create policy import_runs_insert on public.import_runs for insert
  with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- Private storage bucket for payment receipts
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('payment-receipts', 'payment-receipts', false)
on conflict (id) do nothing;

drop policy if exists payment_receipts_insert_own on storage.objects;
create policy payment_receipts_insert_own on storage.objects for insert
  with check (
    bucket_id = 'payment-receipts'
    and auth.uid() is not null
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists payment_receipts_select on storage.objects;
create policy payment_receipts_select on storage.objects for select
  using (
    bucket_id = 'payment-receipts'
    and (
      public.is_staff()
      or (storage.foldername(name))[1] = auth.uid()::text
    )
  );
