-- Diraya (دِراية) — core schema.
-- Scope: seasons/plans, profiles, RBAC, devices, curriculum, student learning,
-- commerce (orders, vouchers, subscriptions) and audit/revision tables.
-- No stream/branch classification exists anywhere by product decision.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Enumerated domains
-- ---------------------------------------------------------------------------
do $$ begin create type public.app_role as enum ('owner', 'admin');
exception when duplicate_object then null; end $$;

do $$ begin create type public.content_status as enum ('draft', 'published', 'archived');
exception when duplicate_object then null; end $$;

do $$ begin create type public.unit_tab as enum ('lesson', 'review', 'practice', 'exam');
exception when duplicate_object then null; end $$;

do $$ begin create type public.lesson_block_kind as enum ('narrative', 'memorization', 'introduction', 'methodology');
exception when duplicate_object then null; end $$;

do $$ begin create type public.religious_text_kind as enum ('quran', 'hadith', 'athar', 'figh_text', 'historical_document');
exception when duplicate_object then null; end $$;

do $$ begin create type public.practice_kind as enum ('practice', 'comprehension', 'drill');
exception when duplicate_object then null; end $$;

do $$ begin create type public.exam_question_kind as enum ('bac', 'suggested', 'extraction');
exception when duplicate_object then null; end $$;

do $$ begin create type public.self_assessment as enum ('precise', 'incomplete', 'needs_review');
exception when duplicate_object then null; end $$;

do $$ begin create type public.payment_method as enum ('ccp', 'baridimob', 'cod');
exception when duplicate_object then null; end $$;

do $$ begin create type public.order_status as enum ('awaiting_payment', 'pending_review', 'approved', 'rejected', 'cancelled');
exception when duplicate_object then null; end $$;

do $$ begin create type public.shipment_status as enum ('pending', 'confirmed', 'shipped', 'delivered', 'returned');
exception when duplicate_object then null; end $$;

do $$ begin create type public.voucher_status as enum ('available', 'reserved', 'active', 'redeemed', 'revoked');
exception when duplicate_object then null; end $$;

do $$ begin create type public.subscription_source as enum ('ccp', 'baridimob', 'cod', 'voucher', 'promo', 'manual');
exception when duplicate_object then null; end $$;

do $$ begin create type public.report_kind as enum ('scientific', 'quran_hadith', 'linguistic', 'question_answer', 'technical', 'suggestion');
exception when duplicate_object then null; end $$;

do $$ begin create type public.report_status as enum ('new', 'reviewing', 'fixed', 'rejected');
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------------------
-- Shared helpers
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Seasons, plans, profiles, RBAC
-- ---------------------------------------------------------------------------
create table if not exists public.seasons (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name_ar text not null,
  starts_on date not null,
  ends_on date not null,
  is_active boolean not null default false,
  enrollment_open boolean not null default true,
  message_ar text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint seasons_date_order check (ends_on > starts_on)
);

create unique index if not exists seasons_single_active_idx
  on public.seasons (is_active) where is_active;

create table if not exists public.plans (
  id uuid primary key default gen_random_uuid(),
  season_id uuid not null references public.seasons (id) on delete cascade,
  name_ar text not null default 'اشتراك موسم البكالوريا',
  price_dzd integer not null check (price_dzd >= 0),
  delivery_fee_dzd integer not null default 0 check (delivery_fee_dzd >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (season_id)
);

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text,
  avatar_url text,
  is_suspended boolean not null default false,
  suspended_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists profiles_email_idx on public.profiles (lower(email));

create table if not exists public.admin_roles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  role public.app_role not null,
  granted_by uuid references auth.users (id),
  created_at timestamptz not null default now()
);

create table if not exists public.registered_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  label text not null,
  user_agent text,
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);

create index if not exists registered_devices_user_idx
  on public.registered_devices (user_id) where revoked_at is null;

create or replace function public.enforce_device_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  active_count integer;
begin
  -- Serialize concurrent registrations for the same account before counting.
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

drop trigger if exists registered_devices_limit on public.registered_devices;
create trigger registered_devices_limit
  before insert on public.registered_devices
  for each row execute function public.enforce_device_limit();

-- ---------------------------------------------------------------------------
-- Curriculum structure
-- ---------------------------------------------------------------------------
create table if not exists public.units (
  id text primary key,
  slug text not null unique,
  app_number integer not null unique,
  title_ar text not null,
  subtitle_ar text,
  learning_objective text,
  official_unit_numbers integer[] not null default '{}',
  estimated_minutes integer,
  is_free boolean not null default false,
  status public.content_status not null default 'draft',
  position integer not null default 0,
  is_deleted boolean not null default false,
  published_at timestamptz,
  created_by uuid references auth.users (id),
  updated_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint units_slug_format check (slug ~ '^[a-z0-9-]+$')
);

create index if not exists units_status_idx on public.units (position) where not is_deleted;

create table if not exists public.unit_sections (
  id text primary key,
  unit_id text not null references public.units (id) on delete cascade,
  title text not null,
  intro text,
  position integer not null default 0,
  is_deleted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists unit_sections_unit_idx on public.unit_sections (unit_id, position);

create table if not exists public.knowledge_nodes (
  id text primary key,
  unit_id text not null references public.units (id) on delete cascade,
  section_id text references public.unit_sections (id) on delete set null,
  title text not null,
  classification text,
  core_summary text,
  explanation text,
  didactic_example text,
  keywords text[] not null default '{}',
  approval_status text,
  official_element_refs text[] not null default '{}',
  position integer not null default 0,
  is_deleted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists knowledge_nodes_unit_idx on public.knowledge_nodes (unit_id);

create table if not exists public.official_elements (
  id text primary key,
  unit_id text not null references public.units (id) on delete cascade,
  title text not null,
  verification jsonb not null default '{}'::jsonb,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.lesson_blocks (
  id text primary key,
  unit_id text not null references public.units (id) on delete cascade,
  section_id text references public.unit_sections (id) on delete set null,
  kind public.lesson_block_kind not null default 'narrative',
  body text not null,
  emphasis jsonb not null default '[]'::jsonb,
  node_ids text[] not null default '{}',
  position integer not null default 0,
  status public.content_status not null default 'published',
  is_deleted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists lesson_blocks_unit_idx
  on public.lesson_blocks (unit_id, kind, position) where not is_deleted;

create table if not exists public.memorization_summaries (
  id text primary key,
  unit_id text not null references public.units (id) on delete cascade,
  section_id text references public.unit_sections (id) on delete set null,
  body text not null,
  emphasis jsonb not null default '[]'::jsonb,
  node_ids text[] not null default '{}',
  position integer not null default 0,
  status public.content_status not null default 'published',
  is_deleted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.content_tables (
  id text primary key,
  unit_id text not null references public.units (id) on delete cascade,
  section_id text references public.unit_sections (id) on delete set null,
  title text not null,
  table_type text not null default 'table',
  is_comparison_matrix boolean not null default false,
  header jsonb not null default '[]'::jsonb,
  rows jsonb not null default '[]'::jsonb,
  node_ids text[] not null default '{}',
  position integer not null default 0,
  status public.content_status not null default 'published',
  is_deleted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.distinction_tables (
  id text primary key,
  unit_id text not null references public.units (id) on delete cascade,
  title text not null,
  columns jsonb not null default '[]'::jsonb,
  rows jsonb not null default '[]'::jsonb,
  golden_rule text,
  node_ids text[] not null default '{}',
  position integer not null default 0,
  status public.content_status not null default 'published',
  is_deleted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.religious_texts (
  id text primary key,
  unit_id text not null references public.units (id) on delete cascade,
  kind public.religious_text_kind not null,
  body text not null,
  reference text,
  surah text,
  ayah text,
  source_kind text not null default '',
  usage text[] not null default '{}',
  primary_node_id text,
  position integer not null default 0,
  is_deleted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists religious_texts_unit_idx on public.religious_texts (unit_id, kind);

create table if not exists public.unit_rules (
  id text primary key,
  unit_id text not null references public.units (id) on delete cascade,
  title text not null,
  body text not null,
  keywords text[] not null default '{}',
  position integer not null default 0,
  is_deleted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.unit_benefits (
  id text primary key,
  unit_id text not null references public.units (id) on delete cascade,
  title text not null,
  body text not null,
  keywords text[] not null default '{}',
  position integer not null default 0,
  is_deleted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.mindmaps (
  id text primary key,
  unit_id text not null unique references public.units (id) on delete cascade,
  title text not null,
  map_type text,
  root_title text not null,
  official_alignment text,
  is_deleted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.mindmap_nodes (
  id text primary key,
  mindmap_id text not null references public.mindmaps (id) on delete cascade,
  parent_id text references public.mindmap_nodes (id) on delete cascade,
  title text not null,
  node_ids text[] not null default '{}',
  position integer not null default 0,
  is_deleted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists mindmap_nodes_map_idx on public.mindmap_nodes (mindmap_id, parent_id);

-- ---------------------------------------------------------------------------
-- Flashcards, practice, exam
-- ---------------------------------------------------------------------------
create table if not exists public.flashcards (
  id text primary key,
  unit_id text not null references public.units (id) on delete cascade,
  front text not null,
  back text not null,
  card_type text,
  sibling_group text,
  node_ids text[] not null default '{}',
  position integer not null default 0,
  status public.content_status not null default 'published',
  is_deleted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists flashcards_unit_idx
  on public.flashcards (unit_id, position) where not is_deleted;

create table if not exists public.practice_items (
  id text primary key,
  unit_id text not null references public.units (id) on delete cascade,
  kind public.practice_kind not null default 'practice',
  skill text,
  prompt text not null,
  primary_node_id text,
  secondary_node_ids text[] not null default '{}',
  text_id text,
  difficulty integer not null default 2 check (difficulty between 1 and 5),
  counts_for_mastery boolean not null default true,
  selection_mode text not null default 'single'
    check (selection_mode in ('single', 'multiple', 'open')),
  source text,
  position integer not null default 0,
  status public.content_status not null default 'published',
  is_deleted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists practice_items_unit_idx
  on public.practice_items (unit_id, kind, position) where not is_deleted;

create table if not exists public.practice_choices (
  practice_id text not null references public.practice_items (id) on delete cascade,
  choice_id text not null,
  body text not null,
  position integer not null default 0,
  primary key (practice_id, choice_id)
);

-- Server-only. Never exposed to students: RLS enabled, zero student policies.
create table if not exists public.practice_answer_keys (
  practice_id text primary key references public.practice_items (id) on delete cascade,
  correct_choice_ids text[] not null default '{}',
  model_answer text,
  self_check_criteria text[] not null default '{}',
  explanation text not null default '',
  distractor_rationales jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  constraint practice_answer_key_has_answer check (
    cardinality(correct_choice_ids) > 0 or nullif(btrim(model_answer), '') is not null
  )
);

create table if not exists public.exam_questions (
  id text primary key,
  unit_id text not null references public.units (id) on delete cascade,
  kind public.exam_question_kind not null default 'bac',
  year integer,
  topic text,
  passage text,
  prompt text not null,
  methodology_tip text,
  text_id text,
  source text,
  position integer not null default 0,
  status public.content_status not null default 'published',
  is_deleted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists exam_questions_unit_idx
  on public.exam_questions (unit_id, kind, position) where not is_deleted;

create table if not exists public.exam_sub_questions (
  id text primary key,
  question_id text not null references public.exam_questions (id) on delete cascade,
  label text,
  command_verb text,
  prompt text not null,
  node_ids text[] not null default '{}',
  position integer not null default 0,
  is_deleted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Server-only model answers, separated from the question payload.
create table if not exists public.exam_model_answers (
  sub_question_id text primary key references public.exam_sub_questions (id) on delete cascade,
  model_answer text not null,
  self_check_criteria text[] not null default '{}',
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Student learning state
-- ---------------------------------------------------------------------------
create table if not exists public.user_unit_progress (
  user_id uuid not null references auth.users (id) on delete cascade,
  season_id uuid not null references public.seasons (id) on delete cascade,
  unit_id text not null references public.units (id) on delete cascade,
  last_tab public.unit_tab not null default 'lesson',
  last_item_id text,
  reading_completed_at timestamptz,
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, season_id, unit_id)
);

create table if not exists public.user_section_progress (
  user_id uuid not null references auth.users (id) on delete cascade,
  season_id uuid not null references public.seasons (id) on delete cascade,
  unit_id text not null references public.units (id) on delete cascade,
  section_id text not null references public.unit_sections (id) on delete cascade,
  completed_at timestamptz not null default now(),
  primary key (user_id, season_id, section_id)
);

create table if not exists public.user_card_states (
  user_id uuid not null references auth.users (id) on delete cascade,
  season_id uuid not null references public.seasons (id) on delete cascade,
  card_id text not null references public.flashcards (id) on delete cascade,
  unit_id text not null references public.units (id) on delete cascade,
  state jsonb not null,
  due_at timestamptz not null,
  last_review_at timestamptz,
  reps integer not null default 0,
  lapses integer not null default 0,
  stability double precision not null default 0,
  difficulty double precision not null default 0,
  fsrs_model_version text not null,
  introduced_on date not null default (now() at time zone 'Africa/Algiers')::date,
  updated_at timestamptz not null default now(),
  primary key (user_id, season_id, card_id)
);

create index if not exists user_card_states_due_idx
  on public.user_card_states (user_id, season_id, due_at);

create table if not exists public.fsrs_review_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  season_id uuid not null references public.seasons (id) on delete cascade,
  card_id text not null references public.flashcards (id) on delete cascade,
  review_event_id uuid not null,
  rating text not null check (rating in ('again', 'hard', 'good', 'easy')),
  previous_state jsonb,
  next_state jsonb not null,
  reviewed_at timestamptz not null default now(),
  model_version text not null,
  unique (user_id, review_event_id)
);

create index if not exists fsrs_review_logs_card_idx
  on public.fsrs_review_logs (user_id, season_id, card_id, reviewed_at desc);

create table if not exists public.practice_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  season_id uuid not null references public.seasons (id) on delete cascade,
  practice_item_id text not null references public.practice_items (id) on delete cascade,
  unit_id text not null references public.units (id) on delete cascade,
  selected_choice_ids text[] not null default '{}',
  student_answer text,
  is_correct boolean,
  model_answer_revealed_at timestamptz,
  self_assessment public.self_assessment,
  idempotency_key uuid not null,
  created_at timestamptz not null default now(),
  unique (user_id, idempotency_key)
);

create index if not exists practice_attempts_item_idx
  on public.practice_attempts (user_id, season_id, practice_item_id);

create table if not exists public.exam_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  season_id uuid not null references public.seasons (id) on delete cascade,
  sub_question_id text not null references public.exam_sub_questions (id) on delete cascade,
  unit_id text not null references public.units (id) on delete cascade,
  student_answer text,
  attempted_at timestamptz not null default now(),
  model_answer_revealed_at timestamptz,
  self_assessment public.self_assessment,
  assessed_at timestamptz,
  idempotency_key uuid not null,
  unique (user_id, idempotency_key)
);

create index if not exists exam_attempts_question_idx
  on public.exam_attempts (user_id, season_id, sub_question_id);

-- ---------------------------------------------------------------------------
-- Commerce: orders, submissions, shipments, vouchers, subscriptions
-- ---------------------------------------------------------------------------
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  user_id uuid not null references auth.users (id) on delete cascade,
  season_id uuid not null references public.seasons (id) on delete cascade,
  plan_id uuid not null references public.plans (id),
  payment_method public.payment_method not null,
  status public.order_status not null default 'awaiting_payment',
  amount_dzd integer not null check (amount_dzd >= 0),
  delivery_fee_dzd integer not null default 0 check (delivery_fee_dzd >= 0),
  contract_version text not null,
  contract_accepted_at timestamptz not null,
  reviewed_by uuid references auth.users (id),
  reviewed_at timestamptz,
  rejection_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists orders_user_idx on public.orders (user_id, created_at desc);
create index if not exists orders_status_idx on public.orders (status, created_at);

create table if not exists public.ccp_submissions (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders (id) on delete cascade,
  receipt_path text not null,
  receipt_mime text,
  transaction_ref text,
  transaction_at timestamptz,
  submitted_at timestamptz not null default now()
);

create unique index if not exists ccp_submissions_transaction_ref_idx
  on public.ccp_submissions (transaction_ref) where transaction_ref is not null;

create table if not exists public.cod_shipments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders (id) on delete cascade,
  full_name text not null,
  phone text not null,
  wilaya text not null,
  commune text not null,
  delivery_type text not null check (delivery_type in ('office', 'home')),
  address text,
  status public.shipment_status not null default 'pending',
  tracking_code text,
  delivered_at timestamptz,
  delivery_confirmed_by uuid references auth.users (id),
  returned_at timestamptz,
  return_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.voucher_batches (
  id uuid primary key default gen_random_uuid(),
  label text not null,
  purpose text not null,
  quantity integer not null check (quantity > 0),
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now()
);

create table if not exists public.vouchers (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid references public.voucher_batches (id) on delete set null,
  order_id uuid references public.orders (id) on delete set null,
  code_hash text not null unique,
  code_encrypted text,
  encryption_key_version text,
  status public.voucher_status not null default 'available',
  purchased_by uuid references auth.users (id),
  redeemed_by uuid references auth.users (id),
  redeemed_at timestamptz,
  reserved_at timestamptz,
  revoked_at timestamptz,
  revoke_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists vouchers_order_active_idx
  on public.vouchers (order_id) where order_id is not null and status in ('reserved', 'active');

create index if not exists vouchers_status_idx on public.vouchers (status);

create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  season_id uuid not null references public.seasons (id) on delete cascade,
  plan_id uuid references public.plans (id),
  source public.subscription_source not null,
  voucher_id uuid references public.vouchers (id),
  order_id uuid references public.orders (id),
  starts_at timestamptz not null default now(),
  ends_at timestamptz not null,
  is_active boolean not null default true,
  contract_version text,
  contract_accepted_at timestamptz,
  created_at timestamptz not null default now()
);

create unique index if not exists subscriptions_one_per_season_idx
  on public.subscriptions (user_id, season_id) where is_active;

create table if not exists public.voucher_redemptions (
  id uuid primary key default gen_random_uuid(),
  voucher_id uuid not null unique references public.vouchers (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  season_id uuid not null references public.seasons (id) on delete cascade,
  subscription_id uuid references public.subscriptions (id) on delete set null,
  redeemed_at timestamptz not null default now(),
  ip_hash text
);

-- ---------------------------------------------------------------------------
-- CMS revisions, reports, audit, import tracking
-- ---------------------------------------------------------------------------
create table if not exists public.content_revisions (
  id uuid primary key default gen_random_uuid(),
  unit_id text not null references public.units (id) on delete cascade,
  entity_table text not null,
  entity_id text not null,
  action text not null check (action in ('create', 'update', 'delete', 'restore')),
  snapshot jsonb not null,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now()
);

create index if not exists content_revisions_entity_idx
  on public.content_revisions (entity_table, entity_id, created_at desc);
create index if not exists content_revisions_unit_idx
  on public.content_revisions (unit_id, entity_table, created_at desc);

create table if not exists public.content_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  unit_id text references public.units (id) on delete set null,
  tab public.unit_tab,
  item_id text,
  kind public.report_kind not null,
  message text not null,
  status public.report_status not null default 'new',
  admin_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  resolved_at timestamptz
);

create index if not exists content_reports_status_idx
  on public.content_reports (status, created_at desc);

create table if not exists public.admin_audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users (id),
  action text not null,
  entity_table text,
  entity_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists admin_audit_logs_actor_idx
  on public.admin_audit_logs (actor_id, created_at desc);

create table if not exists public.import_runs (
  id uuid primary key default gen_random_uuid(),
  manifest jsonb not null,
  status text not null default 'completed',
  stats jsonb not null default '{}'::jsonb,
  started_at timestamptz not null default now(),
  finished_at timestamptz
);

-- ---------------------------------------------------------------------------
-- updated_at triggers
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array[
    'seasons','plans','profiles','units','unit_sections','knowledge_nodes','official_elements',
    'lesson_blocks','memorization_summaries','content_tables','distinction_tables','religious_texts',
    'unit_rules','unit_benefits','mindmaps','mindmap_nodes','flashcards','practice_items',
    'exam_questions','exam_sub_questions','user_unit_progress','orders','cod_shipments','vouchers',
    'content_reports'
  ]
  loop
    execute format('drop trigger if exists %I_updated_at on public.%I', t, t);
    execute format(
      'create trigger %I_updated_at before update on public.%I for each row execute function public.set_updated_at()',
      t, t
    );
  end loop;
end;
$$;
