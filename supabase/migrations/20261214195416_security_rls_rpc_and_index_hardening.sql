-- Diraya — Comprehensive security, RLS, RPC state-machine, and FK index hardening.

-- ---------------------------------------------------------------------------
-- 1. Schema privileges & immutable search_path on utility functions
-- ---------------------------------------------------------------------------
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to anon, authenticated, service_role;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create or replace function private.has_aal2()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce((select auth.jwt()) ->> 'aal', 'aal1') = 'aal2';
$$;
revoke all on function private.has_aal2() from public;
grant execute on function private.has_aal2() to anon, authenticated, service_role;

create or replace function public.has_aal2()
returns boolean
language sql
stable
set search_path = ''
as $$
  select private.has_aal2();
$$;
revoke all on function public.has_aal2() from public;
grant execute on function public.has_aal2() to anon, authenticated, service_role;

do $$
begin
  execute 'revoke all on function public.rls_auto_enable() from public, anon, authenticated';
exception
  when insufficient_privilege or undefined_function then null;
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. Private SECURITY DEFINER access helpers (unexposed to PostgREST RPC)
-- ---------------------------------------------------------------------------
create or replace function private.current_season_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select id from public.seasons where is_active limit 1;
$$;
revoke all on function private.current_season_id() from public;
grant execute on function private.current_season_id() to anon, authenticated, service_role;

create or replace function private.is_owner_account()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select auth.uid()) is not null
    and exists (
      select 1 from public.admin_roles
      where user_id = (select auth.uid()) and role = 'owner'
    );
$$;
revoke all on function private.is_owner_account() from public;
grant execute on function private.is_owner_account() to anon, authenticated, service_role;

create or replace function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.has_aal2()
    and exists (
      select 1 from public.admin_roles
      where user_id = (select auth.uid()) and role in ('owner', 'admin')
    )
    and not exists (
      select 1 from public.profiles
      where id = (select auth.uid()) and is_suspended
    );
$$;
revoke all on function private.is_admin() from public;
grant execute on function private.is_admin() to anon, authenticated, service_role;

create or replace function private.is_order_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.has_aal2()
    and exists (
      select 1 from public.admin_roles
      where user_id = (select auth.uid()) and role in ('owner', 'admin', 'order_manager')
    )
    and not exists (
      select 1 from public.profiles
      where id = (select auth.uid()) and is_suspended
    );
$$;
revoke all on function private.is_order_staff() from public;
grant execute on function private.is_order_staff() to anon, authenticated, service_role;

create or replace function private.has_admin_role(p_role public.app_role)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.has_aal2()
    and exists (
      select 1 from public.admin_roles
      where user_id = (select auth.uid()) and role = p_role
    )
    and not exists (
      select 1 from public.profiles
      where id = (select auth.uid()) and is_suspended
    );
$$;
revoke all on function private.has_admin_role(public.app_role) from public;
grant execute on function private.has_admin_role(public.app_role) to anon, authenticated, service_role;

create or replace function private.has_active_subscription(p_user_id uuid, p_season_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select ((select auth.uid()) = p_user_id or private.is_order_staff())
    and exists (
      select 1 from public.subscriptions s
      where s.user_id = p_user_id
        and s.season_id = p_season_id
        and s.is_active
        and s.ends_at >= now()
    );
$$;
revoke all on function private.has_active_subscription(uuid, uuid) from public;
grant execute on function private.has_active_subscription(uuid, uuid) to anon, authenticated, service_role;

create or replace function private.can_access_unit(p_unit_id text)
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
      and not u.is_deleted
      and (select auth.uid()) is not null
      and not exists (
        select 1 from public.profiles p
        where p.id = (select auth.uid()) and p.is_suspended
      )
      and (
        private.is_owner_account()
        or (
          u.status = 'published'
          and (
            u.is_free
            or private.has_active_subscription((select auth.uid()), private.current_season_id())
          )
        )
      )
  );
$$;
revoke all on function private.can_access_unit(text) from public;
grant execute on function private.can_access_unit(text) to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 3. Private trigger functions (signup, device limit + unrevoke guard, profile guard)
-- ---------------------------------------------------------------------------
create or replace function private.handle_new_user()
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
revoke all on function private.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

create or replace function private.enforce_device_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  active_count integer;
begin
  if tg_op = 'UPDATE' then
    if current_user not in ('postgres', 'service_role', 'supabase_admin') and not private.is_admin() then
      if new.user_id is distinct from old.user_id
         or (old.revoked_at is not null and new.revoked_at is null) then
        raise exception 'FORBIDDEN' using errcode = '42501';
      end if;
    end if;
    return new;
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.user_id::text, 0));

  select count(*) into active_count
  from public.registered_devices
  where user_id = new.user_id and revoked_at is null;

  if active_count >= 4 then
    raise exception 'DEVICE_LIMIT_REACHED' using errcode = 'P0001';
  end if;

  return new;
end;
$$;
revoke all on function private.enforce_device_limit() from public, anon, authenticated;

drop trigger if exists registered_devices_limit on public.registered_devices;
create trigger registered_devices_limit
  before insert or update on public.registered_devices
  for each row execute function private.enforce_device_limit();

create or replace function private.guard_profile_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if current_user not in ('postgres', 'service_role', 'supabase_admin') and not private.is_admin() then
    if new.id is distinct from old.id
       or new.email is distinct from old.email
       or new.is_suspended is distinct from old.is_suspended
       or new.suspended_reason is distinct from old.suspended_reason then
      raise exception 'FORBIDDEN' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function private.guard_profile_update() from public, anon, authenticated;

drop trigger if exists profiles_guard_update on public.profiles;
create trigger profiles_guard_update
  before update on public.profiles
  for each row execute function private.guard_profile_update();

-- ---------------------------------------------------------------------------
-- 4. Rebuild RLS policies (zero initplan warnings, zero duplicate permissive policies)
-- ---------------------------------------------------------------------------
do $$
declare
  pol record;
begin
  for pol in
    select schemaname, tablename, policyname
    from pg_policies
    where schemaname = 'public'
  loop
    execute format('drop policy if exists %I on %I.%I', pol.policyname, pol.schemaname, pol.tablename);
  end loop;
end;
$$;

-- Public commercial/settings reads; admin-only writes
create policy seasons_select on public.seasons for select using (true);
create policy seasons_admin_insert on public.seasons for insert to authenticated with check (private.is_admin());
create policy seasons_admin_update on public.seasons for update to authenticated using (private.is_admin()) with check (private.is_admin());
create policy seasons_admin_delete on public.seasons for delete to authenticated using (private.is_admin());

create policy plans_select on public.plans for select using (true);
create policy plans_admin_insert on public.plans for insert to authenticated with check (private.is_admin());
create policy plans_admin_update on public.plans for update to authenticated using (private.is_admin()) with check (private.is_admin());
create policy plans_admin_delete on public.plans for delete to authenticated using (private.is_admin());

create policy app_settings_select on public.app_settings for select using (true);
create policy app_settings_admin_insert on public.app_settings for insert to authenticated with check (private.is_admin());
create policy app_settings_admin_update on public.app_settings for update to authenticated using (private.is_admin()) with check (private.is_admin());
create policy app_settings_admin_delete on public.app_settings for delete to authenticated using (private.is_admin());

-- Units catalogue: published readable publicly, drafts readable by owner/admin
create policy units_select on public.units for select
  using (
    (status = 'published' and not is_deleted)
    or (not is_deleted and private.is_owner_account())
    or private.is_admin()
  );
create policy units_admin_insert on public.units for insert to authenticated with check (private.is_admin());
create policy units_admin_update on public.units for update to authenticated using (private.is_admin()) with check (private.is_admin());
create policy units_admin_delete on public.units for delete to authenticated using (private.is_admin());

-- Profiles, RBAC, Devices
create policy profiles_select on public.profiles for select to authenticated
  using (id = (select auth.uid()) or private.is_order_staff());
create policy profiles_update on public.profiles for update to authenticated
  using (id = (select auth.uid()) or private.is_admin())
  with check (id = (select auth.uid()) or private.is_admin());
create policy profiles_delete on public.profiles for delete to authenticated
  using (private.is_admin());

create policy admin_roles_select on public.admin_roles for select to authenticated
  using (user_id = (select auth.uid()) or private.is_admin());
create policy admin_roles_insert on public.admin_roles for insert to authenticated
  with check (private.is_admin());
create policy admin_roles_update on public.admin_roles for update to authenticated
  using (private.is_admin()) with check (private.is_admin());
create policy admin_roles_delete on public.admin_roles for delete to authenticated
  using (private.is_admin());

create policy devices_select on public.registered_devices for select to authenticated
  using (user_id = (select auth.uid()) or private.is_admin());
create policy devices_insert on public.registered_devices for insert to authenticated
  with check (user_id = (select auth.uid()) or private.is_admin());
create policy devices_update on public.registered_devices for update to authenticated
  using (user_id = (select auth.uid()) or private.is_admin())
  with check (user_id = (select auth.uid()) or private.is_admin());
create policy devices_delete on public.registered_devices for delete to authenticated
  using (private.is_admin());

-- Curriculum tables without status column
do $$
declare
  t text;
begin
  foreach t in array array[
    'unit_sections','knowledge_nodes','religious_texts','unit_rules','unit_benefits','mindmaps'
  ]
  loop
    execute format(
      'create policy %I_select on public.%I for select to authenticated using ((not is_deleted and private.can_access_unit(unit_id)) or private.is_admin())',
      t, t
    );
    execute format('create policy %I_admin_insert on public.%I for insert to authenticated with check (private.is_admin())', t, t);
    execute format('create policy %I_admin_update on public.%I for update to authenticated using (private.is_admin()) with check (private.is_admin())', t, t);
    execute format('create policy %I_admin_delete on public.%I for delete to authenticated using (private.is_admin())', t, t);
  end loop;

  foreach t in array array[
    'lesson_blocks','memorization_summaries','content_tables','distinction_tables',
    'flashcards','practice_items','exam_questions'
  ]
  loop
    execute format(
      'create policy %I_select on public.%I for select to authenticated using ((not is_deleted and (status = ''published'' or private.is_owner_account()) and private.can_access_unit(unit_id)) or private.is_admin())',
      t, t
    );
    execute format('create policy %I_admin_insert on public.%I for insert to authenticated with check (private.is_admin())', t, t);
    execute format('create policy %I_admin_update on public.%I for update to authenticated using (private.is_admin()) with check (private.is_admin())', t, t);
    execute format('create policy %I_admin_delete on public.%I for delete to authenticated using (private.is_admin())', t, t);
  end loop;
end;
$$;

create policy official_elements_select on public.official_elements for select to authenticated
  using (private.can_access_unit(unit_id) or private.is_admin());
create policy official_elements_admin_insert on public.official_elements for insert to authenticated with check (private.is_admin());
create policy official_elements_admin_update on public.official_elements for update to authenticated using (private.is_admin()) with check (private.is_admin());
create policy official_elements_admin_delete on public.official_elements for delete to authenticated using (private.is_admin());

create policy mindmap_nodes_select on public.mindmap_nodes for select to authenticated
  using (
    private.is_admin()
    or (
      not is_deleted and exists (
        select 1 from public.mindmaps m
        where m.id = mindmap_id and not m.is_deleted and private.can_access_unit(m.unit_id)
      )
    )
  );
create policy mindmap_nodes_admin_insert on public.mindmap_nodes for insert to authenticated with check (private.is_admin());
create policy mindmap_nodes_admin_update on public.mindmap_nodes for update to authenticated using (private.is_admin()) with check (private.is_admin());
create policy mindmap_nodes_admin_delete on public.mindmap_nodes for delete to authenticated using (private.is_admin());

create policy practice_choices_select on public.practice_choices for select to authenticated
  using (
    private.is_admin()
    or exists (
      select 1 from public.practice_items p
      where p.id = practice_id
        and (p.status = 'published' or private.is_owner_account())
        and not p.is_deleted
        and private.can_access_unit(p.unit_id)
    )
  );
create policy practice_choices_admin_insert on public.practice_choices for insert to authenticated with check (private.is_admin());
create policy practice_choices_admin_update on public.practice_choices for update to authenticated using (private.is_admin()) with check (private.is_admin());
create policy practice_choices_admin_delete on public.practice_choices for delete to authenticated using (private.is_admin());

create policy exam_sub_questions_select on public.exam_sub_questions for select to authenticated
  using (
    private.is_admin()
    or (
      not is_deleted and exists (
        select 1 from public.exam_questions q
        where q.id = question_id
          and (q.status = 'published' or private.is_owner_account())
          and not q.is_deleted
          and private.can_access_unit(q.unit_id)
      )
    )
  );
create policy exam_sub_questions_admin_insert on public.exam_sub_questions for insert to authenticated with check (private.is_admin());
create policy exam_sub_questions_admin_update on public.exam_sub_questions for update to authenticated using (private.is_admin()) with check (private.is_admin());
create policy exam_sub_questions_admin_delete on public.exam_sub_questions for delete to authenticated using (private.is_admin());

-- Answer keys & model answers: admin only
create policy practice_answer_keys_admin on public.practice_answer_keys for all to authenticated
  using (private.is_admin()) with check (private.is_admin());
create policy exam_model_answers_admin on public.exam_model_answers for all to authenticated
  using (private.is_admin()) with check (private.is_admin());

-- Student reading progress: own insert/update; FSRS & attempts written strictly via RPC
create policy user_unit_progress_select on public.user_unit_progress for select to authenticated
  using (user_id = (select auth.uid()) or private.is_admin());
create policy user_unit_progress_insert on public.user_unit_progress for insert to authenticated
  with check (user_id = (select auth.uid()) and private.can_access_unit(unit_id));
create policy user_unit_progress_update on public.user_unit_progress for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and private.can_access_unit(unit_id));

create policy user_section_progress_select on public.user_section_progress for select to authenticated
  using (user_id = (select auth.uid()) or private.is_admin());
create policy user_section_progress_insert on public.user_section_progress for insert to authenticated
  with check (user_id = (select auth.uid()) and private.can_access_unit(unit_id));
create policy user_section_progress_update on public.user_section_progress for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and private.can_access_unit(unit_id));

create policy user_card_states_select on public.user_card_states for select to authenticated
  using (user_id = (select auth.uid()) or private.is_admin());
create policy fsrs_review_logs_select on public.fsrs_review_logs for select to authenticated
  using (user_id = (select auth.uid()) or private.is_admin());
create policy practice_attempts_select on public.practice_attempts for select to authenticated
  using (user_id = (select auth.uid()) or private.is_admin());
create policy exam_attempts_select on public.exam_attempts for select to authenticated
  using (user_id = (select auth.uid()) or private.is_admin());

-- Commerce & Vouchers (all student writes go through validated RPCs)
create policy orders_select on public.orders for select to authenticated
  using (user_id = (select auth.uid()) or private.is_order_staff());
create policy orders_staff_update on public.orders for update to authenticated
  using (private.is_order_staff()) with check (private.is_order_staff());

create policy ccp_select on public.ccp_submissions for select to authenticated
  using (
    private.is_order_staff()
    or exists (select 1 from public.orders o where o.id = order_id and o.user_id = (select auth.uid()))
  );

create policy cod_select on public.cod_shipments for select to authenticated
  using (
    private.is_order_staff()
    or exists (select 1 from public.orders o where o.id = order_id and o.user_id = (select auth.uid()))
  );
create policy cod_staff_update on public.cod_shipments for update to authenticated
  using (private.is_order_staff()) with check (private.is_order_staff());

create policy vouchers_select on public.vouchers for select to authenticated
  using (private.is_order_staff());
create policy vouchers_admin_insert on public.vouchers for insert to authenticated
  with check (private.is_admin());
create policy vouchers_admin_update on public.vouchers for update to authenticated
  using (private.is_admin()) with check (private.is_admin());
create policy vouchers_admin_delete on public.vouchers for delete to authenticated
  using (private.is_admin());

create policy voucher_batches_admin on public.voucher_batches for all to authenticated
  using (private.is_admin()) with check (private.is_admin());

create policy subscriptions_select on public.subscriptions for select to authenticated
  using (user_id = (select auth.uid()) or private.is_order_staff());
create policy subscriptions_admin_insert on public.subscriptions for insert to authenticated
  with check (private.is_admin());
create policy subscriptions_admin_update on public.subscriptions for update to authenticated
  using (private.is_admin()) with check (private.is_admin());
create policy subscriptions_admin_delete on public.subscriptions for delete to authenticated
  using (private.is_admin());

create policy redemptions_select on public.voucher_redemptions for select to authenticated
  using (user_id = (select auth.uid()) or private.is_order_staff());

-- Editorial, reports, audit, imports
create policy content_revisions_select on public.content_revisions for select to authenticated
  using (private.is_admin());
create policy content_revisions_insert on public.content_revisions for insert to authenticated
  with check (private.is_admin());

create policy reports_select on public.content_reports for select to authenticated
  using (user_id = (select auth.uid()) or private.is_admin());
create policy reports_insert_own on public.content_reports for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy reports_admin_update on public.content_reports for update to authenticated
  using (private.is_admin()) with check (private.is_admin());

create policy audit_admin_select on public.admin_audit_logs for select to authenticated
  using (private.is_admin());
create policy audit_admin_insert on public.admin_audit_logs for insert to authenticated
  with check (private.is_order_staff());

create policy import_runs_select on public.import_runs for select to authenticated
  using (private.is_admin());
create policy import_runs_insert on public.import_runs for insert to authenticated
  with check (private.is_admin());

-- Storage policies with initplan wrapping
drop policy if exists payment_receipts_insert_own on storage.objects;
create policy payment_receipts_insert_own on storage.objects for insert to authenticated
  with check (
    bucket_id = 'payment-receipts'
    and (select auth.uid()) is not null
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists payment_receipts_select on storage.objects;
create policy payment_receipts_select on storage.objects for select to authenticated
  using (
    bucket_id = 'payment-receipts'
    and (
      private.is_order_staff()
      or (storage.foldername(name))[1] = (select auth.uid())::text
    )
  );

-- ---------------------------------------------------------------------------
-- 5. Move SECURITY DEFINER RPC bodies to private.* and expose SECURITY INVOKER wrappers
-- ---------------------------------------------------------------------------
drop function if exists public.current_season_id();
drop function if exists public.is_admin();
drop function if exists public.has_admin_role(public.app_role);
drop function if exists public.is_staff();
drop function if exists public.is_owner_account();
drop function if exists public.has_active_subscription(uuid, uuid);
drop function if exists public.unit_is_published(text);
drop function if exists public.can_access_unit(text);
drop function if exists public.enforce_device_limit();
drop function if exists public.handle_new_user();
drop function if exists public.redeem_voucher_internal(uuid, uuid, text);

-- 5.1 submit_practice_attempt
create or replace function private.submit_practice_attempt(
  p_practice_id text,
  p_choice_ids text[],
  p_student_answer text,
  p_idempotency_key uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_season uuid := private.current_season_id();
  v_unit text;
  v_mode text;
  v_correct text[];
  v_model_answer text;
  v_criteria text[];
  v_explanation text;
  v_selected text[] := coalesce(p_choice_ids, '{}'::text[]);
  v_attempt_id uuid;
  v_is_correct boolean;
  v_existing record;
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED' using errcode = '42501';
  end if;
  if v_season is null then
    raise exception 'NO_ACTIVE_SEASON' using errcode = 'P0001';
  end if;

  select p.unit_id, p.selection_mode into v_unit, v_mode
  from public.practice_items p
  where p.id = p_practice_id
    and not p.is_deleted
    and (p.status = 'published' or private.is_owner_account());

  if v_unit is null then
    raise exception 'QUESTION_NOT_FOUND' using errcode = 'P0001';
  end if;
  if not private.can_access_unit(v_unit) then
    raise exception 'UNIT_LOCKED' using errcode = '42501';
  end if;

  select k.correct_choice_ids, k.model_answer, k.self_check_criteria, k.explanation
  into v_correct, v_model_answer, v_criteria, v_explanation
  from public.practice_answer_keys k
  where k.practice_id = p_practice_id;

  if not found then
    raise exception 'ANSWER_KEY_MISSING' using errcode = 'P0001';
  end if;

  if v_mode = 'open' then
    if nullif(btrim(coalesce(p_student_answer, '')), '') is null then
      raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
    end if;
    if nullif(btrim(coalesce(v_model_answer, '')), '') is null then
      raise exception 'ANSWER_KEY_MISSING' using errcode = 'P0001';
    end if;
    if cardinality(v_selected) > 0 then
      raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
    end if;
    v_is_correct := null;
  else
    if cardinality(v_correct) = 0 then
      raise exception 'ANSWER_KEY_MISSING' using errcode = 'P0001';
    end if;
    if cardinality(v_selected) = 0
       or cardinality(v_selected) <> (select count(distinct choice_id) from unnest(v_selected) as choice_id) then
      raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
    end if;
    if exists (
      select 1 from unnest(v_selected) as submitted(choice_id)
      where not exists (
        select 1 from public.practice_choices c
        where c.practice_id = p_practice_id and c.choice_id = submitted.choice_id
      )
    ) then
      raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
    end if;
    v_is_correct := cardinality(v_correct) = cardinality(v_selected)
      and v_correct <@ v_selected and v_selected <@ v_correct;
  end if;

  insert into public.practice_attempts (
    user_id, season_id, practice_item_id, unit_id, selected_choice_ids,
    student_answer, is_correct, model_answer_revealed_at, idempotency_key
  )
  values (
    v_uid, v_season, p_practice_id, v_unit, v_selected,
    nullif(btrim(coalesce(p_student_answer, '')), ''), v_is_correct, now(), p_idempotency_key
  )
  on conflict (user_id, idempotency_key) do nothing
  returning id into v_attempt_id;

  if v_attempt_id is null then
    select a.id, a.practice_item_id, a.is_correct, a.selected_choice_ids, a.student_answer, a.self_assessment
    into v_existing
    from public.practice_attempts a
    where a.user_id = v_uid and a.idempotency_key = p_idempotency_key;

    if v_existing.practice_item_id <> p_practice_id then
      raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
    end if;

    return jsonb_build_object(
      'already_submitted', true,
      'attempt_id', v_existing.id,
      'selected_choice_ids', v_existing.selected_choice_ids,
      'student_answer', v_existing.student_answer,
      'is_correct', v_existing.is_correct,
      'correct_choice_ids', v_correct,
      'model_answer', v_model_answer,
      'self_check_criteria', v_criteria,
      'explanation', v_explanation,
      'self_assessment', v_existing.self_assessment
    );
  end if;

  return jsonb_build_object(
    'already_submitted', false,
    'attempt_id', v_attempt_id,
    'selected_choice_ids', v_selected,
    'student_answer', nullif(btrim(coalesce(p_student_answer, '')), ''),
    'is_correct', v_is_correct,
    'correct_choice_ids', v_correct,
    'model_answer', v_model_answer,
    'self_check_criteria', v_criteria,
    'explanation', v_explanation,
    'self_assessment', null
  );
end;
$$;
revoke all on function private.submit_practice_attempt(text, text[], text, uuid) from public, anon;
grant execute on function private.submit_practice_attempt(text, text[], text, uuid) to authenticated;

create or replace function public.submit_practice_attempt(
  p_practice_id text,
  p_choice_ids text[],
  p_student_answer text,
  p_idempotency_key uuid
)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.submit_practice_attempt(p_practice_id, p_choice_ids, p_student_answer, p_idempotency_key);
$$;
revoke all on function public.submit_practice_attempt(text, text[], text, uuid) from public, anon;
grant execute on function public.submit_practice_attempt(text, text[], text, uuid) to authenticated;

-- 5.2 assess_practice_attempt
create or replace function private.assess_practice_attempt(
  p_attempt_id uuid,
  p_assessment public.self_assessment
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_revealed_at timestamptz;
  v_mode text;
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED' using errcode = '42501';
  end if;

  select a.model_answer_revealed_at, p.selection_mode
  into v_revealed_at, v_mode
  from public.practice_attempts a
  join public.practice_items p on p.id = a.practice_item_id
  where a.id = p_attempt_id and a.user_id = v_uid;

  if not found then
    raise exception 'ATTEMPT_NOT_FOUND' using errcode = 'P0001';
  end if;
  if v_mode <> 'open' or v_revealed_at is null then
    raise exception 'REVEAL_REQUIRED' using errcode = 'P0001';
  end if;

  update public.practice_attempts
  set self_assessment = p_assessment
  where id = p_attempt_id and user_id = v_uid;

  return jsonb_build_object('ok', true);
end;
$$;
revoke all on function private.assess_practice_attempt(uuid, public.self_assessment) from public, anon;
grant execute on function private.assess_practice_attempt(uuid, public.self_assessment) to authenticated;

create or replace function public.assess_practice_attempt(
  p_attempt_id uuid,
  p_assessment public.self_assessment
)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.assess_practice_attempt(p_attempt_id, p_assessment);
$$;
revoke all on function public.assess_practice_attempt(uuid, public.self_assessment) from public, anon;
grant execute on function public.assess_practice_attempt(uuid, public.self_assessment) to authenticated;

-- 5.3 record_exam_attempt
create or replace function private.record_exam_attempt(
  p_sub_question_id text,
  p_student_answer text,
  p_idempotency_key uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_season uuid := private.current_season_id();
  v_unit text;
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED' using errcode = '42501';
  end if;
  if v_season is null then
    raise exception 'NO_ACTIVE_SEASON' using errcode = 'P0001';
  end if;

  select q.unit_id into v_unit
  from public.exam_sub_questions sq
  join public.exam_questions q on q.id = sq.question_id
  where sq.id = p_sub_question_id
    and not sq.is_deleted
    and (q.status = 'published' or private.is_owner_account())
    and not q.is_deleted;

  if v_unit is null then
    raise exception 'QUESTION_NOT_FOUND' using errcode = 'P0001';
  end if;
  if not private.can_access_unit(v_unit) then
    raise exception 'UNIT_LOCKED' using errcode = '42501';
  end if;

  insert into public.exam_attempts (
    user_id, season_id, sub_question_id, unit_id, student_answer, idempotency_key
  )
  values (v_uid, v_season, p_sub_question_id, v_unit, nullif(btrim(coalesce(p_student_answer, '')), ''), p_idempotency_key)
  on conflict (user_id, idempotency_key) do update
    set student_answer = coalesce(excluded.student_answer, public.exam_attempts.student_answer)
  returning id into v_id;

  return jsonb_build_object('attempt_id', v_id);
end;
$$;
revoke all on function private.record_exam_attempt(text, text, uuid) from public, anon;
grant execute on function private.record_exam_attempt(text, text, uuid) to authenticated;

create or replace function public.record_exam_attempt(
  p_sub_question_id text,
  p_student_answer text,
  p_idempotency_key uuid
)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.record_exam_attempt(p_sub_question_id, p_student_answer, p_idempotency_key);
$$;
revoke all on function public.record_exam_attempt(text, text, uuid) from public, anon;
grant execute on function public.record_exam_attempt(text, text, uuid) to authenticated;

-- 5.4 reveal_exam_model_answer
create or replace function private.reveal_exam_model_answer(p_attempt_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_attempt record;
  v_unit text;
  v_tip text;
  v_answer text;
  v_criteria text[];
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED' using errcode = '42501';
  end if;

  select a.*, sq.question_id into v_attempt
  from public.exam_attempts a
  join public.exam_sub_questions sq on sq.id = a.sub_question_id
  where a.id = p_attempt_id and a.user_id = v_uid
  for update of a;

  if not found then
    raise exception 'ATTEMPT_NOT_FOUND' using errcode = '42501';
  end if;

  select q.unit_id, q.methodology_tip into v_unit, v_tip
  from public.exam_questions q
  where q.id = v_attempt.question_id
    and (q.status = 'published' or private.is_owner_account())
    and not q.is_deleted;

  if v_unit is null then
    raise exception 'QUESTION_NOT_FOUND' using errcode = 'P0001';
  end if;
  if not private.can_access_unit(v_unit) then
    raise exception 'UNIT_LOCKED' using errcode = '42501';
  end if;

  select m.model_answer, m.self_check_criteria into v_answer, v_criteria
  from public.exam_model_answers m
  where m.sub_question_id = v_attempt.sub_question_id;

  if v_answer is null then
    raise exception 'MODEL_ANSWER_MISSING' using errcode = 'P0001';
  end if;

  update public.exam_attempts
  set model_answer_revealed_at = coalesce(model_answer_revealed_at, now())
  where id = p_attempt_id;

  return jsonb_build_object(
    'attempt_id', p_attempt_id,
    'student_answer', v_attempt.student_answer,
    'model_answer', v_answer,
    'methodology_tip', v_tip,
    'self_check_criteria', coalesce(v_criteria, '{}'),
    'self_assessment', v_attempt.self_assessment
  );
end;
$$;
revoke all on function private.reveal_exam_model_answer(uuid) from public, anon;
grant execute on function private.reveal_exam_model_answer(uuid) to authenticated;

create or replace function public.reveal_exam_model_answer(p_attempt_id uuid)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.reveal_exam_model_answer(p_attempt_id);
$$;
revoke all on function public.reveal_exam_model_answer(uuid) from public, anon;
grant execute on function public.reveal_exam_model_answer(uuid) to authenticated;

-- 5.5 assess_exam_attempt
create or replace function private.assess_exam_attempt(
  p_attempt_id uuid,
  p_assessment public.self_assessment
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_revealed timestamptz;
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED' using errcode = '42501';
  end if;

  select model_answer_revealed_at into v_revealed
  from public.exam_attempts
  where id = p_attempt_id and user_id = v_uid;

  if not found then
    raise exception 'ATTEMPT_NOT_FOUND' using errcode = '42501';
  end if;
  if v_revealed is null then
    raise exception 'REVEAL_REQUIRED' using errcode = 'P0001';
  end if;

  update public.exam_attempts
  set self_assessment = p_assessment, assessed_at = now()
  where id = p_attempt_id and user_id = v_uid;

  return jsonb_build_object('attempt_id', p_attempt_id, 'self_assessment', p_assessment);
end;
$$;
revoke all on function private.assess_exam_attempt(uuid, public.self_assessment) from public, anon;
grant execute on function private.assess_exam_attempt(uuid, public.self_assessment) to authenticated;

create or replace function public.assess_exam_attempt(
  p_attempt_id uuid,
  p_assessment public.self_assessment
)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.assess_exam_attempt(p_attempt_id, p_assessment);
$$;
revoke all on function public.assess_exam_attempt(uuid, public.self_assessment) from public, anon;
grant execute on function public.assess_exam_attempt(uuid, public.self_assessment) to authenticated;

-- 5.6 record_fsrs_review
create or replace function private.record_fsrs_review(
  p_card_id text,
  p_rating text,
  p_review_event_id uuid,
  p_state jsonb,
  p_due_at timestamptz,
  p_log jsonb,
  p_model_version text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_season uuid := private.current_season_id();
  v_unit text;
  v_inserted_id uuid;
  v_previous jsonb;
  v_due timestamptz;
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED' using errcode = '42501';
  end if;
  if v_season is null then
    raise exception 'NO_ACTIVE_SEASON' using errcode = 'P0001';
  end if;
  if p_rating not in ('again', 'hard', 'good', 'easy') then
    raise exception 'INVALID_RATING' using errcode = '22023';
  end if;

  select f.unit_id into v_unit
  from public.flashcards f
  where f.id = p_card_id
    and not f.is_deleted
    and (f.status = 'published' or private.is_owner_account());

  if v_unit is null then
    raise exception 'CARD_NOT_FOUND' using errcode = 'P0001';
  end if;
  if not private.can_access_unit(v_unit) then
    raise exception 'UNIT_LOCKED' using errcode = '42501';
  end if;

  insert into public.fsrs_review_logs (
    user_id, season_id, card_id, review_event_id, rating, next_state, model_version
  )
  values (v_uid, v_season, p_card_id, p_review_event_id, p_rating, p_state, p_model_version)
  on conflict (user_id, review_event_id) do nothing
  returning id into v_inserted_id;

  if v_inserted_id is null then
    select due_at into v_due
    from public.user_card_states
    where user_id = v_uid and season_id = v_season and card_id = p_card_id;

    return jsonb_build_object('recorded', false, 'due_at', v_due);
  end if;

  select state into v_previous
  from public.user_card_states
  where user_id = v_uid and season_id = v_season and card_id = p_card_id;

  update public.fsrs_review_logs
  set previous_state = v_previous
  where id = v_inserted_id;

  insert into public.user_card_states (
    user_id, season_id, card_id, unit_id, state, due_at, last_review_at,
    reps, lapses, stability, difficulty, fsrs_model_version, updated_at
  )
  values (
    v_uid, v_season, p_card_id, v_unit, p_state, p_due_at, now(),
    coalesce((p_log ->> 'reps')::int, 1),
    coalesce((p_log ->> 'lapses')::int, 0),
    coalesce((p_log ->> 'stability')::double precision, 0),
    coalesce((p_log ->> 'difficulty')::double precision, 0),
    p_model_version, now()
  )
  on conflict (user_id, season_id, card_id) do update
    set state = excluded.state,
        due_at = excluded.due_at,
        last_review_at = excluded.last_review_at,
        reps = excluded.reps,
        lapses = excluded.lapses,
        stability = excluded.stability,
        difficulty = excluded.difficulty,
        fsrs_model_version = excluded.fsrs_model_version,
        updated_at = now();

  return jsonb_build_object('recorded', true, 'due_at', p_due_at);
end;
$$;
revoke all on function private.record_fsrs_review(text, text, uuid, jsonb, timestamptz, jsonb, text) from public, anon;
grant execute on function private.record_fsrs_review(text, text, uuid, jsonb, timestamptz, jsonb, text) to authenticated;

create or replace function public.record_fsrs_review(
  p_card_id text,
  p_rating text,
  p_review_event_id uuid,
  p_state jsonb,
  p_due_at timestamptz,
  p_log jsonb,
  p_model_version text
)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.record_fsrs_review(p_card_id, p_rating, p_review_event_id, p_state, p_due_at, p_log, p_model_version);
$$;
revoke all on function public.record_fsrs_review(text, text, uuid, jsonb, timestamptz, jsonb, text) from public, anon;
grant execute on function public.record_fsrs_review(text, text, uuid, jsonb, timestamptz, jsonb, text) to authenticated;

-- 5.7 touch_unit_progress
create or replace function private.touch_unit_progress(
  p_unit_id text,
  p_tab public.unit_tab,
  p_item_id text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_season uuid := private.current_season_id();
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED' using errcode = '42501';
  end if;
  if v_season is null then
    raise exception 'NO_ACTIVE_SEASON' using errcode = 'P0001';
  end if;
  if not private.can_access_unit(p_unit_id) then
    raise exception 'UNIT_LOCKED' using errcode = '42501';
  end if;

  insert into public.user_unit_progress (
    user_id, season_id, unit_id, last_tab, last_item_id, last_seen_at
  )
  values (v_uid, v_season, p_unit_id, p_tab, p_item_id, now())
  on conflict (user_id, season_id, unit_id) do update
    set last_tab = excluded.last_tab,
        last_item_id = coalesce(excluded.last_item_id, public.user_unit_progress.last_item_id),
        last_seen_at = now(),
        updated_at = now();

  return jsonb_build_object('ok', true);
end;
$$;
revoke all on function private.touch_unit_progress(text, public.unit_tab, text) from public, anon;
grant execute on function private.touch_unit_progress(text, public.unit_tab, text) to authenticated;

create or replace function public.touch_unit_progress(
  p_unit_id text,
  p_tab public.unit_tab,
  p_item_id text default null
)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.touch_unit_progress(p_unit_id, p_tab, p_item_id);
$$;
revoke all on function public.touch_unit_progress(text, public.unit_tab, text) from public, anon;
grant execute on function public.touch_unit_progress(text, public.unit_tab, text) to authenticated;

-- 5.8 Voucher redemption & activation (idempotent + contract metadata)
create or replace function private.redeem_voucher_internal(
  p_voucher_id uuid,
  p_user uuid,
  p_ip_hash text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_season uuid := private.current_season_id();
  v_ends timestamptz;
  v_sub_id uuid;
  v_voucher record;
  v_order record;
begin
  if v_season is null then
    raise exception 'NO_ACTIVE_SEASON' using errcode = 'P0001';
  end if;

  select * into v_voucher from public.vouchers where id = p_voucher_id for update;
  if not found then
    raise exception 'INVALID_CODE' using errcode = 'P0001';
  end if;

  if v_voucher.status = 'redeemed' and v_voucher.redeemed_by = p_user then
    select s.id, s.ends_at into v_sub_id, v_ends
    from public.subscriptions s
    where s.user_id = p_user and s.season_id = v_season and s.voucher_id = p_voucher_id
    limit 1;
    if v_sub_id is not null then
      return jsonb_build_object('subscription_id', v_sub_id, 'ends_at', v_ends, 'idempotent', true);
    end if;
  end if;

  if v_voucher.status <> 'active' then
    raise exception 'CODE_NOT_ACTIVE' using errcode = 'P0001';
  end if;

  if exists (
    select 1 from public.subscriptions s
    where s.user_id = p_user and s.season_id = v_season and s.is_active
  ) then
    raise exception 'ALREADY_SUBSCRIBED' using errcode = 'P0001';
  end if;

  select ((s.ends_on + 1)::timestamp at time zone 'Africa/Algiers') - interval '1 second'
  into v_ends
  from public.seasons s
  where s.id = v_season;

  if v_voucher.order_id is not null then
    select payment_method, contract_version, contract_accepted_at
    into v_order
    from public.orders
    where id = v_voucher.order_id;
  end if;

  begin
    insert into public.subscriptions (
      user_id, season_id, plan_id, source, voucher_id, order_id,
      starts_at, ends_at, is_active, contract_version, contract_accepted_at
    )
    select p_user, v_season, pl.id,
           case when v_voucher.order_id is not null then
             case v_order.payment_method
               when 'cod' then 'cod'::public.subscription_source
               when 'baridimob' then 'baridimob'::public.subscription_source
               else 'ccp'::public.subscription_source
             end
           else 'voucher'::public.subscription_source
           end,
           v_voucher.id, v_voucher.order_id,
           now(), v_ends, true,
           case when v_voucher.order_id is not null then v_order.contract_version else null end,
           case when v_voucher.order_id is not null then v_order.contract_accepted_at else null end
    from public.plans pl
    where pl.season_id = v_season and pl.is_active
    limit 1
    returning id into v_sub_id;
  exception
    when unique_violation then
      raise exception 'ALREADY_SUBSCRIBED' using errcode = 'P0001';
  end;

  if v_sub_id is null then
    raise exception 'NO_ACTIVE_PLAN' using errcode = 'P0001';
  end if;

  update public.vouchers
  set status = 'redeemed', redeemed_by = p_user, redeemed_at = now(), updated_at = now()
  where id = p_voucher_id;

  insert into public.voucher_redemptions (voucher_id, user_id, season_id, subscription_id, ip_hash)
  values (p_voucher_id, p_user, v_season, v_sub_id, p_ip_hash);

  return jsonb_build_object('subscription_id', v_sub_id, 'ends_at', v_ends, 'idempotent', false);
end;
$$;
revoke all on function private.redeem_voucher_internal(uuid, uuid, text) from public, anon, authenticated;

create or replace function private.redeem_voucher(p_code_hash text, p_ip_hash text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED' using errcode = '42501';
  end if;
  if p_code_hash is null or length(p_code_hash) < 16 then
    raise exception 'INVALID_CODE' using errcode = 'P0001';
  end if;

  select id into v_id from public.vouchers where code_hash = p_code_hash;
  if v_id is null then
    raise exception 'INVALID_CODE' using errcode = 'P0001';
  end if;

  return private.redeem_voucher_internal(v_id, v_uid, p_ip_hash);
end;
$$;
revoke all on function private.redeem_voucher(text, text) from public, anon;
grant execute on function private.redeem_voucher(text, text) to authenticated;

create or replace function public.redeem_voucher(p_code_hash text, p_ip_hash text default null)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.redeem_voucher(p_code_hash, p_ip_hash);
$$;
revoke all on function public.redeem_voucher(text, text) from public, anon;
grant execute on function public.redeem_voucher(text, text) to authenticated;

create or replace function private.activate_order_voucher(p_order_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_voucher uuid;
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED' using errcode = '42501';
  end if;

  if not exists (select 1 from public.orders o where o.id = p_order_id and o.user_id = v_uid) then
    raise exception 'ORDER_NOT_FOUND' using errcode = '42501';
  end if;

  select id into v_voucher
  from public.vouchers
  where order_id = p_order_id
    and (status = 'active' or (status = 'redeemed' and redeemed_by = v_uid))
  order by case when status = 'active' then 0 else 1 end
  limit 1;

  if v_voucher is null then
    raise exception 'NO_ACTIVE_VOUCHER' using errcode = 'P0001';
  end if;

  return private.redeem_voucher_internal(v_voucher, v_uid, null);
end;
$$;
revoke all on function private.activate_order_voucher(uuid) from public, anon;
grant execute on function private.activate_order_voucher(uuid) to authenticated;

create or replace function public.activate_order_voucher(p_order_id uuid)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.activate_order_voucher(p_order_id);
$$;
revoke all on function public.activate_order_voucher(uuid) from public, anon;
grant execute on function public.activate_order_voucher(uuid) to authenticated;

-- 5.9 Buyer voucher status & code retrieval
create or replace function private.get_my_orders_voucher_status()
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
        'redeemed_by_self', (v.redeemed_by = (select auth.uid()))
      )
    ),
    '[]'::jsonb
  )
  from public.vouchers v
  join public.orders o on o.id = v.order_id
  where (select auth.uid()) is not null
    and o.user_id = (select auth.uid())
    and v.purchased_by = (select auth.uid())
    and o.payment_method in ('ccp', 'baridimob');
$$;
revoke all on function private.get_my_orders_voucher_status() from public, anon;
grant execute on function private.get_my_orders_voucher_status() to authenticated;

create or replace function public.get_my_orders_voucher_status()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select private.get_my_orders_voucher_status();
$$;
revoke all on function public.get_my_orders_voucher_status() from public, anon;
grant execute on function public.get_my_orders_voucher_status() to authenticated;

create or replace function private.get_purchased_order_voucher(p_order_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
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
revoke all on function private.get_purchased_order_voucher(uuid) from public, anon;
grant execute on function private.get_purchased_order_voucher(uuid) to authenticated;

create or replace function public.get_purchased_order_voucher(p_order_id uuid)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select private.get_purchased_order_voucher(p_order_id);
$$;
revoke all on function public.get_purchased_order_voucher(uuid) from public, anon;
grant execute on function public.get_purchased_order_voucher(uuid) to authenticated;

-- 5.10 Atomic order creation (CCP/BaridiMob + COD shipment in one transaction)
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

  select id, enrollment_open into v_season
  from public.seasons
  where is_active
  limit 1;

  if not found then
    raise exception 'NO_ACTIVE_SEASON' using errcode = 'P0001';
  end if;
  if not v_season.enrollment_open then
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
       or coalesce(p_delivery_type, '') not in ('home', 'desk') then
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
revoke all on function private.create_payment_order(public.payment_method, text, text, text, text, text, text, text, text) from public, anon;
grant execute on function private.create_payment_order(public.payment_method, text, text, text, text, text, text, text, text) to authenticated;

create or replace function public.create_payment_order(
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
language sql
security invoker
set search_path = ''
as $$
  select private.create_payment_order(
    p_method, p_reference, p_contract_version,
    p_full_name, p_phone, p_wilaya, p_commune, p_delivery_type, p_address
  );
$$;
revoke all on function public.create_payment_order(public.payment_method, text, text, text, text, text, text, text, text) from public, anon;
grant execute on function public.create_payment_order(public.payment_method, text, text, text, text, text, text, text, text) to authenticated;

-- 5.11 submit_payment_receipt (hardened path traversal guard)
create or replace function private.submit_payment_receipt(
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
  v_uid uuid := (select auth.uid());
  v_order record;
  v_clean_ref text := nullif(btrim(coalesce(p_transaction_ref, '')), '');
  v_norm_ref text := nullif(upper(regexp_replace(coalesce(v_clean_ref, ''), '[\s\-_/.]+', '', 'g')), '');
  v_clean_sha text := nullif(lower(btrim(coalesce(p_receipt_sha256, ''))), '');
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED' using errcode = '42501';
  end if;

  if p_receipt_path is null
     or length(btrim(p_receipt_path)) < 5
     or position('..' in p_receipt_path) > 0
     or p_receipt_path not like (v_uid::text || '/' || p_order_id::text || '/%') then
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
revoke all on function private.submit_payment_receipt(uuid, text, text, text, timestamptz, text) from public, anon;
grant execute on function private.submit_payment_receipt(uuid, text, text, text, timestamptz, text) to authenticated;

create or replace function public.submit_payment_receipt(
  p_order_id uuid,
  p_receipt_path text,
  p_receipt_mime text default null,
  p_transaction_ref text default null,
  p_transaction_at timestamptz default null,
  p_receipt_sha256 text default null
)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.submit_payment_receipt(p_order_id, p_receipt_path, p_receipt_mime, p_transaction_ref, p_transaction_at, p_receipt_sha256);
$$;
revoke all on function public.submit_payment_receipt(uuid, text, text, text, timestamptz, text) from public, anon;
grant execute on function public.submit_payment_receipt(uuid, text, text, text, timestamptz, text) to authenticated;

-- 5.12 Admin order & COD state-machine RPCs
create or replace function private.approve_payment_order(
  p_order_id uuid,
  p_code_hash text,
  p_code_encrypted text,
  p_key_version text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_order record;
  v_voucher uuid;
begin
  if v_actor is null or not private.is_order_staff() then
    raise exception 'ADMIN_AAL2_REQUIRED' using errcode = '42501';
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'ORDER_NOT_FOUND' using errcode = 'P0001';
  end if;

  if v_order.payment_method not in ('ccp', 'baridimob') then
    raise exception 'ORDER_NOT_REVIEWABLE' using errcode = 'P0001';
  end if;

  select id into v_voucher
  from public.vouchers
  where order_id = p_order_id and status in ('active', 'redeemed')
  order by updated_at desc
  limit 1;

  if v_voucher is not null then
    return jsonb_build_object('voucher_id', v_voucher, 'idempotent', true);
  end if;

  if v_order.status not in ('pending_review', 'awaiting_payment') then
    raise exception 'ORDER_NOT_REVIEWABLE' using errcode = 'P0001';
  end if;

  insert into public.vouchers (
    order_id, code_hash, code_encrypted, encryption_key_version, status, purchased_by
  )
  values (p_order_id, p_code_hash, p_code_encrypted, p_key_version, 'active', v_order.user_id)
  returning id into v_voucher;

  update public.orders
  set status = 'approved', reviewed_by = v_actor, reviewed_at = now(), rejection_reason = null, updated_at = now()
  where id = p_order_id;

  insert into public.admin_audit_logs (actor_id, action, entity_table, entity_id, metadata)
  values (
    v_actor, 'payment.approved', 'orders', p_order_id::text,
    jsonb_build_object('voucher_id', v_voucher, 'user_id', v_order.user_id, 'amount', v_order.amount_dzd)
  );

  return jsonb_build_object('voucher_id', v_voucher, 'idempotent', false);
end;
$$;
revoke all on function private.approve_payment_order(uuid, text, text, text) from public, anon;
grant execute on function private.approve_payment_order(uuid, text, text, text) to authenticated;

create or replace function public.approve_payment_order(
  p_order_id uuid,
  p_code_hash text,
  p_code_encrypted text,
  p_key_version text
)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.approve_payment_order(p_order_id, p_code_hash, p_code_encrypted, p_key_version);
$$;
revoke all on function public.approve_payment_order(uuid, text, text, text) from public, anon;
grant execute on function public.approve_payment_order(uuid, text, text, text) to authenticated;

create or replace function private.reject_payment_order(p_order_id uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
begin
  if v_actor is null or not private.is_order_staff() then
    raise exception 'ADMIN_AAL2_REQUIRED' using errcode = '42501';
  end if;

  update public.orders
  set status = 'rejected', reviewed_by = v_actor, reviewed_at = now(), rejection_reason = p_reason, updated_at = now()
  where id = p_order_id
    and payment_method in ('ccp', 'baridimob')
    and status in ('pending_review', 'awaiting_payment');

  if not found then
    raise exception 'ORDER_NOT_REVIEWABLE' using errcode = 'P0001';
  end if;

  insert into public.admin_audit_logs (actor_id, action, entity_table, entity_id, metadata)
  values (v_actor, 'payment.rejected', 'orders', p_order_id::text, jsonb_build_object('reason', p_reason));

  return jsonb_build_object('ok', true);
end;
$$;
revoke all on function private.reject_payment_order(uuid, text) from public, anon;
grant execute on function private.reject_payment_order(uuid, text) to authenticated;

create or replace function public.reject_payment_order(p_order_id uuid, p_reason text)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.reject_payment_order(p_order_id, p_reason);
$$;
revoke all on function public.reject_payment_order(uuid, text) from public, anon;
grant execute on function public.reject_payment_order(uuid, text) to authenticated;

create or replace function private.reserve_cod_voucher(p_order_id uuid, p_voucher_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_order record;
  v_shipment record;
  v_voucher record;
begin
  if v_actor is null or not private.is_order_staff() then
    raise exception 'ADMIN_AAL2_REQUIRED' using errcode = '42501';
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'ORDER_NOT_FOUND' using errcode = 'P0001';
  end if;

  if v_order.payment_method <> 'cod' then
    raise exception 'ORDER_NOT_REVIEWABLE' using errcode = 'P0001';
  end if;

  if exists (
    select 1 from public.vouchers
    where id = p_voucher_id and order_id = p_order_id and status = 'reserved'
  ) then
    return jsonb_build_object('ok', true, 'idempotent', true);
  end if;

  if v_order.status not in ('awaiting_payment', 'pending_review') then
    raise exception 'ORDER_NOT_REVIEWABLE' using errcode = 'P0001';
  end if;

  if exists (
    select 1 from public.vouchers
    where order_id = p_order_id and status in ('reserved', 'active', 'redeemed')
  ) then
    raise exception 'ORDER_NOT_REVIEWABLE' using errcode = 'P0001';
  end if;

  select * into v_shipment from public.cod_shipments where order_id = p_order_id for update;
  if not found or v_shipment.status <> 'pending' then
    raise exception 'SHIPMENT_NOT_FOUND' using errcode = 'P0001';
  end if;

  select * into v_voucher from public.vouchers where id = p_voucher_id for update;
  if not found then
    raise exception 'VOUCHER_NOT_FOUND' using errcode = 'P0001';
  end if;
  if v_voucher.status <> 'available' then
    raise exception 'VOUCHER_NOT_AVAILABLE' using errcode = 'P0001';
  end if;

  update public.vouchers
  set status = 'reserved',
      order_id = p_order_id,
      purchased_by = v_order.user_id,
      reserved_at = now(),
      updated_at = now()
  where id = p_voucher_id;

  update public.orders
  set status = 'approved',
      reviewed_by = v_actor,
      reviewed_at = coalesce(reviewed_at, now()),
      updated_at = now()
  where id = p_order_id;

  update public.cod_shipments
  set status = 'confirmed', updated_at = now()
  where order_id = p_order_id;

  insert into public.admin_audit_logs (actor_id, action, entity_table, entity_id, metadata)
  values (
    v_actor, 'cod.voucher_reserved', 'orders', p_order_id::text,
    jsonb_build_object('voucher_id', p_voucher_id)
  );

  return jsonb_build_object('ok', true, 'idempotent', false);
end;
$$;
revoke all on function private.reserve_cod_voucher(uuid, uuid) from public, anon;
grant execute on function private.reserve_cod_voucher(uuid, uuid) to authenticated;

create or replace function public.reserve_cod_voucher(p_order_id uuid, p_voucher_id uuid)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.reserve_cod_voucher(p_order_id, p_voucher_id);
$$;
revoke all on function public.reserve_cod_voucher(uuid, uuid) from public, anon;
grant execute on function public.reserve_cod_voucher(uuid, uuid) to authenticated;

create or replace function private.confirm_cod_delivery(p_order_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_order record;
  v_shipment record;
  v_voucher uuid;
begin
  if v_actor is null or not private.is_order_staff() then
    raise exception 'ADMIN_AAL2_REQUIRED' using errcode = '42501';
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found or v_order.payment_method <> 'cod' then
    raise exception 'ORDER_NOT_FOUND' using errcode = 'P0001';
  end if;

  select * into v_shipment from public.cod_shipments where order_id = p_order_id for update;
  if not found then
    raise exception 'SHIPMENT_NOT_FOUND' using errcode = 'P0001';
  end if;

  if v_shipment.status = 'delivered' then
    select id into v_voucher
    from public.vouchers
    where order_id = p_order_id and status in ('active', 'redeemed')
    order by updated_at desc
    limit 1;
    return jsonb_build_object('voucher_id', v_voucher, 'idempotent', true);
  end if;

  if v_shipment.status not in ('confirmed', 'shipped') then
    raise exception 'ORDER_NOT_REVIEWABLE' using errcode = 'P0001';
  end if;

  select id into v_voucher
  from public.vouchers
  where order_id = p_order_id and status = 'reserved'
  for update;

  if v_voucher is null then
    raise exception 'NO_RESERVED_VOUCHER' using errcode = 'P0001';
  end if;

  update public.cod_shipments
  set status = 'delivered', delivered_at = now(), delivery_confirmed_by = v_actor, updated_at = now()
  where order_id = p_order_id;

  update public.vouchers
  set status = 'active', updated_at = now()
  where id = v_voucher;

  insert into public.admin_audit_logs (actor_id, action, entity_table, entity_id, metadata)
  values (
    v_actor, 'cod.delivered_and_activated', 'orders', p_order_id::text,
    jsonb_build_object('voucher_id', v_voucher)
  );

  return jsonb_build_object('voucher_id', v_voucher, 'idempotent', false);
end;
$$;
revoke all on function private.confirm_cod_delivery(uuid) from public, anon;
grant execute on function private.confirm_cod_delivery(uuid) to authenticated;

create or replace function public.confirm_cod_delivery(p_order_id uuid)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.confirm_cod_delivery(p_order_id);
$$;
revoke all on function public.confirm_cod_delivery(uuid) from public, anon;
grant execute on function public.confirm_cod_delivery(uuid) to authenticated;

create or replace function private.confirm_cod_return(p_order_id uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_order record;
  v_shipment record;
  v_voucher uuid;
begin
  if v_actor is null or not private.is_order_staff() then
    raise exception 'ADMIN_AAL2_REQUIRED' using errcode = '42501';
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found or v_order.payment_method <> 'cod' then
    raise exception 'ORDER_NOT_FOUND' using errcode = 'P0001';
  end if;

  select * into v_shipment from public.cod_shipments where order_id = p_order_id for update;
  if not found then
    raise exception 'SHIPMENT_NOT_FOUND' using errcode = 'P0001';
  end if;

  if v_shipment.status = 'returned' then
    select id into v_voucher
    from public.vouchers
    where order_id = p_order_id and status = 'revoked'
    order by updated_at desc
    limit 1;
    return jsonb_build_object('voucher_id', v_voucher, 'idempotent', true);
  end if;

  if exists (
    select 1 from public.vouchers
    where order_id = p_order_id and status = 'redeemed'
  ) then
    raise exception 'ORDER_NOT_REVIEWABLE' using errcode = 'P0001';
  end if;

  update public.cod_shipments
  set status = 'returned', returned_at = now(), return_reason = p_reason, updated_at = now()
  where order_id = p_order_id;

  update public.vouchers
  set status = 'revoked', revoked_at = now(), revoke_reason = p_reason, updated_at = now()
  where order_id = p_order_id and status in ('reserved', 'active')
  returning id into v_voucher;

  update public.orders
  set status = 'cancelled',
      rejection_reason = p_reason,
      reviewed_by = v_actor,
      reviewed_at = now(),
      updated_at = now()
  where id = p_order_id;

  insert into public.admin_audit_logs (actor_id, action, entity_table, entity_id, metadata)
  values (
    v_actor, 'cod.returned_and_revoked', 'orders', p_order_id::text,
    jsonb_build_object('voucher_id', v_voucher, 'reason', p_reason)
  );

  return jsonb_build_object('voucher_id', v_voucher, 'idempotent', false);
end;
$$;
revoke all on function private.confirm_cod_return(uuid, text) from public, anon;
grant execute on function private.confirm_cod_return(uuid, text) to authenticated;

create or replace function public.confirm_cod_return(p_order_id uuid, p_reason text)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.confirm_cod_return(p_order_id, p_reason);
$$;
revoke all on function public.confirm_cod_return(uuid, text) from public, anon;
grant execute on function public.confirm_cod_return(uuid, text) to authenticated;

-- 5.13 Atomic voucher batch creation (strictly owner/admin, never order_manager)
create or replace function private.create_voucher_batch(
  p_label text,
  p_purpose text,
  p_printed boolean,
  p_vouchers jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_qty integer;
  v_batch_id uuid;
begin
  if v_actor is null or not private.is_admin() then
    raise exception 'ADMIN_AAL2_REQUIRED' using errcode = '42501';
  end if;

  if p_vouchers is null or jsonb_typeof(p_vouchers) <> 'array' then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;

  v_qty := jsonb_array_length(p_vouchers);
  if v_qty < 1 or v_qty > 200 then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;

  insert into public.voucher_batches (label, purpose, quantity, created_by)
  values (btrim(p_label), btrim(p_purpose), v_qty, v_actor)
  returning id into v_batch_id;

  insert into public.vouchers (
    batch_id, code_hash, code_encrypted, encryption_key_version, status
  )
  select
    v_batch_id,
    item ->> 'code_hash',
    item ->> 'code_encrypted',
    coalesce(item ->> 'encryption_key_version', 'v1'),
    'available'
  from jsonb_array_elements(p_vouchers) as item;

  insert into public.admin_audit_logs (actor_id, action, entity_table, entity_id, metadata)
  values (
    v_actor,
    'voucher.batch_created',
    'voucher_batches',
    v_batch_id::text,
    jsonb_build_object('quantity', v_qty, 'printed', coalesce(p_printed, false), 'purpose', btrim(p_purpose))
  );

  return jsonb_build_object('batch_id', v_batch_id, 'quantity', v_qty);
end;
$$;
revoke all on function private.create_voucher_batch(text, text, boolean, jsonb) from public, anon;
grant execute on function private.create_voucher_batch(text, text, boolean, jsonb) to authenticated;

create or replace function public.create_voucher_batch(
  p_label text,
  p_purpose text,
  p_printed boolean,
  p_vouchers jsonb
)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.create_voucher_batch(p_label, p_purpose, p_printed, p_vouchers);
$$;
revoke all on function public.create_voucher_batch(text, text, boolean, jsonb) from public, anon;
grant execute on function public.create_voucher_batch(text, text, boolean, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- 6. Strengthen voucher order uniqueness & cover all 49 unindexed foreign keys
-- ---------------------------------------------------------------------------
drop index if exists public.vouchers_order_active_idx;
create unique index if not exists vouchers_order_active_idx
  on public.vouchers (order_id)
  where order_id is not null and status in ('reserved', 'active', 'redeemed');

drop index if exists public.ccp_submissions_transaction_ref_idx;

create index if not exists admin_roles_granted_by_idx on public.admin_roles (granted_by);
create index if not exists app_settings_updated_by_idx on public.app_settings (updated_by);
create index if not exists cod_shipments_delivery_confirmed_by_idx on public.cod_shipments (delivery_confirmed_by);
create index if not exists content_reports_unit_id_idx on public.content_reports (unit_id);
create index if not exists content_reports_user_id_idx on public.content_reports (user_id);
create index if not exists content_revisions_created_by_idx on public.content_revisions (created_by);
create index if not exists content_tables_section_id_idx on public.content_tables (section_id);
create index if not exists distinction_tables_section_id_idx on public.distinction_tables (section_id);
create index if not exists exam_attempts_season_id_idx on public.exam_attempts (season_id);
create index if not exists exam_attempts_sub_question_id_idx on public.exam_attempts (sub_question_id);
create index if not exists exam_attempts_unit_id_idx on public.exam_attempts (unit_id);
create index if not exists exam_sub_questions_question_id_idx on public.exam_sub_questions (question_id);
create index if not exists fsrs_review_logs_card_id_idx on public.fsrs_review_logs (card_id);
create index if not exists fsrs_review_logs_season_id_idx on public.fsrs_review_logs (season_id);
create index if not exists knowledge_nodes_section_id_idx on public.knowledge_nodes (section_id);
create index if not exists lesson_blocks_section_id_idx on public.lesson_blocks (section_id);
create index if not exists memorization_summaries_section_id_idx on public.memorization_summaries (section_id);
create index if not exists memorization_summaries_unit_id_idx on public.memorization_summaries (unit_id);
create index if not exists mindmap_nodes_parent_id_idx on public.mindmap_nodes (parent_id);
create index if not exists official_elements_unit_id_idx on public.official_elements (unit_id);
create index if not exists orders_plan_id_idx on public.orders (plan_id);
create index if not exists orders_reviewed_by_idx on public.orders (reviewed_by);
create index if not exists orders_season_id_idx on public.orders (season_id);
create index if not exists practice_attempts_practice_item_id_idx on public.practice_attempts (practice_item_id);
create index if not exists practice_attempts_season_id_idx on public.practice_attempts (season_id);
create index if not exists practice_attempts_unit_id_idx on public.practice_attempts (unit_id);
create index if not exists subscriptions_order_id_idx on public.subscriptions (order_id);
create index if not exists subscriptions_plan_id_idx on public.subscriptions (plan_id);
create index if not exists subscriptions_season_id_idx on public.subscriptions (season_id);
create index if not exists subscriptions_voucher_id_idx on public.subscriptions (voucher_id);
create index if not exists unit_benefits_unit_id_idx on public.unit_benefits (unit_id);
create index if not exists unit_rules_unit_id_idx on public.unit_rules (unit_id);
create index if not exists units_created_by_idx on public.units (created_by);
create index if not exists units_updated_by_idx on public.units (updated_by);
create index if not exists user_card_states_card_id_idx on public.user_card_states (card_id);
create index if not exists user_card_states_season_id_idx on public.user_card_states (season_id);
create index if not exists user_card_states_unit_id_idx on public.user_card_states (unit_id);
create index if not exists user_section_progress_season_id_idx on public.user_section_progress (season_id);
create index if not exists user_section_progress_section_id_idx on public.user_section_progress (section_id);
create index if not exists user_section_progress_unit_id_idx on public.user_section_progress (unit_id);
create index if not exists user_unit_progress_season_id_idx on public.user_unit_progress (season_id);
create index if not exists user_unit_progress_unit_id_idx on public.user_unit_progress (unit_id);
create index if not exists voucher_batches_created_by_idx on public.voucher_batches (created_by);
create index if not exists voucher_redemptions_season_id_idx on public.voucher_redemptions (season_id);
create index if not exists voucher_redemptions_subscription_id_idx on public.voucher_redemptions (subscription_id);
create index if not exists voucher_redemptions_user_id_idx on public.voucher_redemptions (user_id);
create index if not exists vouchers_batch_id_idx on public.vouchers (batch_id);
create index if not exists vouchers_purchased_by_idx on public.vouchers (purchased_by);
create index if not exists vouchers_redeemed_by_idx on public.vouchers (redeemed_by);
;
