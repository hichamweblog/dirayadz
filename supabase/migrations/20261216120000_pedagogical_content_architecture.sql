-- =============================================================================
-- Diraya Pedagogical Content Architecture (Stages, Typed Elements, Relations)
-- Safe, additive, backward-compatible migration preserving all legacy data.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Extend units with pedagogical archetype and official metadata containers
-- -----------------------------------------------------------------------------
alter table public.units
  add column if not exists unit_archetype text not null default 'conceptual_aqidah',
  add column if not exists scope_in jsonb not null default '[]'::jsonb,
  add column if not exists scope_out jsonb not null default '[]'::jsonb,
  add column if not exists cross_unit_links jsonb not null default '[]'::jsonb,
  add column if not exists performance_indicators jsonb not null default '[]'::jsonb;

do $$ begin
  alter table public.units
    drop constraint if exists units_unit_archetype_check;
  alter table public.units
    add constraint units_unit_archetype_check check (
      unit_archetype in (
        'conceptual_aqidah',
        'scriptural_analysis',
        'usuli_legislative',
        'applied_fiqh'
      )
    );
end $$;

update public.units
set unit_archetype = case id
  when 'U07' then 'scriptural_analysis'
  when 'U08' then 'scriptural_analysis'
  when 'U16' then 'scriptural_analysis'
  when 'U19' then 'scriptural_analysis'
  when 'U03' then 'usuli_legislative'
  when 'U05' then 'usuli_legislative'
  when 'U06' then 'usuli_legislative'
  when 'U09' then 'usuli_legislative'
  when 'U11' then 'applied_fiqh'
  when 'U12' then 'applied_fiqh'
  when 'U14' then 'applied_fiqh'
  when 'U15' then 'applied_fiqh'
  else 'conceptual_aqidah'
end
where unit_archetype = 'conceptual_aqidah';

-- -----------------------------------------------------------------------------
-- 2. Customizable Learning Stages per Unit / Section
-- -----------------------------------------------------------------------------
create table if not exists public.lesson_stages (
  id text primary key,
  unit_id text not null references public.units (id) on delete cascade,
  section_id text references public.unit_sections (id) on delete set null,
  stage_type text not null check (
    stage_type in (
      'explore',
      'understand',
      'organize',
      'retain',
      'apply',
      'bac_method',
      'assess'
    )
  ),
  title text not null,
  goal text not null default '',
  display_mode text not null default 'guided_cards' check (
    display_mode in (
      'guided_cards',
      'accordion',
      'compact_checklist',
      'interactive_focus'
    )
  ),
  position integer not null default 0,
  is_enabled boolean not null default true,
  status public.content_status not null default 'draft',
  is_deleted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists lesson_stages_unit_idx
  on public.lesson_stages (unit_id, position) where not is_deleted;

alter table public.lesson_stages enable row level security;

drop policy if exists lesson_stages_student_read on public.lesson_stages;
create policy lesson_stages_student_read on public.lesson_stages
  for select to authenticated using (
    (not is_deleted
     and is_enabled
     and (status = 'published' or private.is_owner_account())
     and private.can_access_unit(unit_id))
    or private.is_admin()
  );

drop policy if exists lesson_stages_admin_all on public.lesson_stages;
create policy lesson_stages_admin_all on public.lesson_stages
  for all to authenticated using (private.is_admin()) with check (private.is_admin());

drop trigger if exists lesson_stages_updated_at on public.lesson_stages;
create trigger lesson_stages_updated_at
  before update on public.lesson_stages
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 3. Additive Typed Pedagogical Element Columns on lesson_blocks
-- -----------------------------------------------------------------------------
alter table public.lesson_blocks
  add column if not exists title text,
  add column if not exists element_type text not null default 'explanation',
  add column if not exists stage_id text references public.lesson_stages (id) on delete set null,
  add column if not exists pedagogical_focus text not null default 'understand',
  add column if not exists metadata jsonb not null default '{}'::jsonb,
  add column if not exists origin_source text not null default 'json_sot',
  add column if not exists origin_ref text,
  add column if not exists verbatim_locked boolean not null default false;

do $$ begin
  alter table public.lesson_blocks
    drop constraint if exists lesson_blocks_element_type_check;
  alter table public.lesson_blocks
    add constraint lesson_blocks_element_type_check check (
      element_type in (
        'starter',
        'concept_definition',
        'explanation',
        'scriptural_evidence',
        'example',
        'comparison',
        'classification',
        'ruling_benefit',
        'summary',
        'keywords_cue',
        'recall_check',
        'applied_exercise',
        'bac_methodology'
      )
    );

  alter table public.lesson_blocks
    drop constraint if exists lesson_blocks_pedagogical_focus_check;
  alter table public.lesson_blocks
    add constraint lesson_blocks_pedagogical_focus_check check (
      pedagogical_focus in ('memorize', 'understand', 'deduce')
    );

  alter table public.lesson_blocks
    drop constraint if exists lesson_blocks_origin_source_check;
  alter table public.lesson_blocks
    add constraint lesson_blocks_origin_source_check check (
      origin_source in ('docx_s1', 'docx_s2', 'json_sot', 'editorial_cms', 'ai_suggested')
    );
end $$;

create index if not exists lesson_blocks_stage_idx
  on public.lesson_blocks (unit_id, stage_id, position) where not is_deleted;

-- Preserve original text verbatim while tagging initial element metadata safely
update public.lesson_blocks
set
  element_type = case
    when kind = 'introduction' then 'starter'
    when kind = 'methodology' then 'bac_methodology'
    when kind = 'memorization' then 'summary'
    else 'explanation'
  end,
  pedagogical_focus = case
    when kind = 'memorization' then 'memorize'
    when kind = 'methodology' then 'deduce'
    else 'understand'
  end,
  origin_ref = coalesce(origin_ref, id)
where origin_ref is null;

-- -----------------------------------------------------------------------------
-- 4. Explicit Scientific Relationships Table (content_relations)
-- -----------------------------------------------------------------------------
create table if not exists public.content_relations (
  id text primary key,
  unit_id text not null references public.units (id) on delete cascade,
  source_type text not null check (
    source_type in (
      'lesson_block',
      'lesson_stage',
      'religious_text',
      'memorization_summary',
      'content_table',
      'distinction_table',
      'flashcard',
      'practice_item',
      'exam_question'
    )
  ),
  source_id text not null,
  relation_type text not null check (
    relation_type in (
      'explains',
      'infers_from',
      'summarizes',
      'contrasts_with',
      'assesses',
      'exemplifies',
      'reinforces'
    )
  ),
  target_type text not null check (
    target_type in (
      'lesson_block',
      'lesson_stage',
      'religious_text',
      'memorization_summary',
      'content_table',
      'distinction_table',
      'flashcard',
      'practice_item',
      'exam_question',
      'knowledge_node'
    )
  ),
  target_id text not null,
  note text,
  position integer not null default 0,
  is_deleted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (unit_id, source_type, source_id, relation_type, target_type, target_id)
);

create index if not exists content_relations_unit_idx
  on public.content_relations (unit_id, position) where not is_deleted;

alter table public.content_relations enable row level security;

drop policy if exists content_relations_student_read on public.content_relations;
create policy content_relations_student_read on public.content_relations
  for select to authenticated using (
    (not is_deleted and private.can_access_unit(unit_id))
    or private.is_admin()
  );

drop policy if exists content_relations_admin_all on public.content_relations;
create policy content_relations_admin_all on public.content_relations
  for all to authenticated using (private.is_admin()) with check (private.is_admin());

drop trigger if exists content_relations_updated_at on public.content_relations;
create trigger content_relations_updated_at
  before update on public.content_relations
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 5. Upgraded CMS Concurrency, Reference Validation & Atomic Helpers
-- -----------------------------------------------------------------------------
create or replace function private.cms_check_concurrency(
  p_table text,
  p_id text,
  p_is_new boolean,
  p_expected_updated_at timestamptz
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_updated_at timestamptz;
  v_row_count int := 0;
begin
  if p_table not in (
    'units', 'unit_sections', 'lesson_stages', 'lesson_blocks', 'memorization_summaries',
    'flashcards', 'practice_items', 'exam_questions', 'religious_texts', 'content_tables',
    'distinction_tables', 'unit_rules', 'unit_benefits', 'mindmap_nodes', 'mindmaps',
    'knowledge_nodes', 'official_elements', 'content_relations'
  ) then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;

  execute format('select updated_at from public.%I where id = $1 for update', p_table)
    into v_updated_at using p_id;
  get diagnostics v_row_count = row_count;

  if coalesce(p_is_new, false) then
    if v_row_count > 0 then
      raise exception 'CONCURRENT_EDIT' using errcode = 'P0001';
    end if;
    return;
  end if;

  if p_expected_updated_at is not null then
    if v_row_count = 0 or v_updated_at is distinct from p_expected_updated_at then
      raise exception 'CONCURRENT_EDIT' using errcode = 'P0001';
    end if;
  end if;
end;
$$;
revoke all on function private.cms_check_concurrency(text, text, boolean, timestamptz) from public;
grant execute on function private.cms_check_concurrency(text, text, boolean, timestamptz)
  to authenticated, service_role;

create or replace function private.cms_assert_stage(
  p_unit_id text,
  p_stage_id text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_stage_id text := nullif(btrim(coalesce(p_stage_id, '')), '');
begin
  if v_stage_id is not null and not exists (
    select 1 from public.lesson_stages st
    where st.id = v_stage_id and st.unit_id = p_unit_id and not st.is_deleted
  ) then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;
end;
$$;
revoke all on function private.cms_assert_stage(text, text) from public;
grant execute on function private.cms_assert_stage(text, text) to authenticated, service_role;

create or replace function private.cms_write_generic_row(
  p_table text,
  p_unit_id text,
  p_snapshot jsonb
)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id text := p_snapshot ->> 'id';
  v_written text;
  v_updated_at timestamptz;
begin
  if v_id is null or length(btrim(v_id)) = 0 then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;

  if p_table = 'unit_sections' then
    insert into public.unit_sections (id, unit_id, title, intro, position, is_deleted)
    values (
      v_id, p_unit_id, p_snapshot ->> 'title', p_snapshot ->> 'intro',
      coalesce((p_snapshot ->> 'position')::int, 0), false
    )
    on conflict (id) do update set
      title = excluded.title,
      intro = excluded.intro,
      position = excluded.position,
      is_deleted = false
    where public.unit_sections.unit_id = excluded.unit_id
    returning id, updated_at into v_written, v_updated_at;
  elsif p_table = 'lesson_stages' then
    insert into public.lesson_stages (
      id, unit_id, section_id, stage_type, title, goal, display_mode,
      position, is_enabled, status, is_deleted
    )
    values (
      v_id,
      p_unit_id,
      nullif(btrim(coalesce(p_snapshot ->> 'section_id', '')), ''),
      coalesce(p_snapshot ->> 'stage_type', 'understand'),
      p_snapshot ->> 'title',
      coalesce(p_snapshot ->> 'goal', ''),
      coalesce(p_snapshot ->> 'display_mode', 'guided_cards'),
      coalesce((p_snapshot ->> 'position')::int, 0),
      coalesce((p_snapshot ->> 'is_enabled')::boolean, true),
      coalesce(p_snapshot ->> 'status', 'draft')::public.content_status,
      false
    )
    on conflict (id) do update set
      section_id = excluded.section_id,
      stage_type = excluded.stage_type,
      title = excluded.title,
      goal = excluded.goal,
      display_mode = excluded.display_mode,
      position = excluded.position,
      is_enabled = excluded.is_enabled,
      status = excluded.status,
      is_deleted = false
    where public.lesson_stages.unit_id = excluded.unit_id
    returning id, updated_at into v_written, v_updated_at;
  elsif p_table = 'lesson_blocks' then
    insert into public.lesson_blocks (
      id, unit_id, section_id, stage_id, kind, title, element_type, pedagogical_focus,
      metadata, origin_source, origin_ref, verbatim_locked,
      body, emphasis, node_ids, position, status, is_deleted
    )
    values (
      v_id,
      p_unit_id,
      nullif(btrim(coalesce(p_snapshot ->> 'section_id', '')), ''),
      nullif(btrim(coalesce(p_snapshot ->> 'stage_id', '')), ''),
      coalesce(p_snapshot ->> 'kind', 'narrative')::public.lesson_block_kind,
      nullif(btrim(coalesce(p_snapshot ->> 'title', '')), ''),
      coalesce(nullif(btrim(coalesce(p_snapshot ->> 'element_type', '')), ''), 'explanation'),
      coalesce(nullif(btrim(coalesce(p_snapshot ->> 'pedagogical_focus', '')), ''), 'understand'),
      coalesce(p_snapshot -> 'metadata', '{}'::jsonb),
      coalesce(nullif(btrim(coalesce(p_snapshot ->> 'origin_source', '')), ''), 'editorial_cms'),
      nullif(btrim(coalesce(p_snapshot ->> 'origin_ref', '')), ''),
      coalesce((p_snapshot ->> 'verbatim_locked')::boolean, false),
      coalesce(p_snapshot ->> 'body', ''),
      coalesce(p_snapshot -> 'emphasis', '[]'::jsonb),
      coalesce(array(
        select jsonb_array_elements_text(coalesce(p_snapshot -> 'node_ids', '[]'::jsonb))
      ), '{}'::text[]),
      coalesce((p_snapshot ->> 'position')::int, 0),
      coalesce(p_snapshot ->> 'status', 'draft')::public.content_status,
      false
    )
    on conflict (id) do update set
      section_id = excluded.section_id,
      stage_id = case when p_snapshot ? 'stage_id' then excluded.stage_id else public.lesson_blocks.stage_id end,
      kind = excluded.kind,
      title = case when p_snapshot ? 'title' then excluded.title else public.lesson_blocks.title end,
      element_type = case when p_snapshot ? 'element_type' then excluded.element_type else public.lesson_blocks.element_type end,
      pedagogical_focus = case when p_snapshot ? 'pedagogical_focus' then excluded.pedagogical_focus else public.lesson_blocks.pedagogical_focus end,
      metadata = case when p_snapshot ? 'metadata' then excluded.metadata else public.lesson_blocks.metadata end,
      origin_source = case when p_snapshot ? 'origin_source' then excluded.origin_source else public.lesson_blocks.origin_source end,
      origin_ref = case when p_snapshot ? 'origin_ref' then excluded.origin_ref else public.lesson_blocks.origin_ref end,
      verbatim_locked = case when p_snapshot ? 'verbatim_locked' then excluded.verbatim_locked else public.lesson_blocks.verbatim_locked end,
      body = excluded.body,
      emphasis = case when p_snapshot ? 'emphasis' then excluded.emphasis else public.lesson_blocks.emphasis end,
      node_ids = case when p_snapshot ? 'node_ids' then excluded.node_ids else public.lesson_blocks.node_ids end,
      position = excluded.position,
      status = excluded.status,
      is_deleted = false
    where public.lesson_blocks.unit_id = excluded.unit_id
    returning id, updated_at into v_written, v_updated_at;
  elsif p_table = 'content_relations' then
    insert into public.content_relations (
      id, unit_id, source_type, source_id, relation_type, target_type, target_id,
      note, position, is_deleted
    )
    values (
      v_id, p_unit_id,
      p_snapshot ->> 'source_type',
      p_snapshot ->> 'source_id',
      p_snapshot ->> 'relation_type',
      p_snapshot ->> 'target_type',
      p_snapshot ->> 'target_id',
      p_snapshot ->> 'note',
      coalesce((p_snapshot ->> 'position')::int, 0),
      false
    )
    on conflict (id) do update set
      source_type = excluded.source_type,
      source_id = excluded.source_id,
      relation_type = excluded.relation_type,
      target_type = excluded.target_type,
      target_id = excluded.target_id,
      note = excluded.note,
      position = excluded.position,
      is_deleted = false
    where public.content_relations.unit_id = excluded.unit_id
    returning id, updated_at into v_written, v_updated_at;
  elsif p_table = 'memorization_summaries' then
    insert into public.memorization_summaries (
      id, unit_id, section_id, body, emphasis, node_ids, position, status, is_deleted
    )
    values (
      v_id, p_unit_id, nullif(btrim(coalesce(p_snapshot ->> 'section_id', '')), ''),
      p_snapshot ->> 'body',
      coalesce(p_snapshot -> 'emphasis', '[]'::jsonb),
      coalesce(array(
        select jsonb_array_elements_text(coalesce(p_snapshot -> 'node_ids', '[]'::jsonb))
      ), '{}'::text[]),
      coalesce((p_snapshot ->> 'position')::int, 0),
      coalesce(p_snapshot ->> 'status', 'published')::public.content_status,
      false
    )
    on conflict (id) do update set
      section_id = excluded.section_id,
      body = excluded.body,
      emphasis = case when p_snapshot ? 'emphasis' then excluded.emphasis else public.memorization_summaries.emphasis end,
      node_ids = case when p_snapshot ? 'node_ids' then excluded.node_ids else public.memorization_summaries.node_ids end,
      position = excluded.position,
      status = excluded.status,
      is_deleted = false
    where public.memorization_summaries.unit_id = excluded.unit_id
    returning id, updated_at into v_written, v_updated_at;
  elsif p_table = 'flashcards' then
    insert into public.flashcards (
      id, unit_id, front, back, card_type, sibling_group, node_ids, position, status, is_deleted
    )
    values (
      v_id, p_unit_id, p_snapshot ->> 'front', p_snapshot ->> 'back',
      p_snapshot ->> 'card_type', p_snapshot ->> 'sibling_group',
      coalesce(array(
        select jsonb_array_elements_text(coalesce(p_snapshot -> 'node_ids', '[]'::jsonb))
      ), '{}'::text[]),
      coalesce((p_snapshot ->> 'position')::int, 0),
      coalesce(p_snapshot ->> 'status', 'published')::public.content_status,
      false
    )
    on conflict (id) do update set
      front = excluded.front,
      back = excluded.back,
      card_type = excluded.card_type,
      sibling_group = case when p_snapshot ? 'sibling_group' then excluded.sibling_group else public.flashcards.sibling_group end,
      node_ids = case when p_snapshot ? 'node_ids' then excluded.node_ids else public.flashcards.node_ids end,
      position = excluded.position,
      status = excluded.status,
      is_deleted = false
    where public.flashcards.unit_id = excluded.unit_id
    returning id, updated_at into v_written, v_updated_at;
  elsif p_table = 'religious_texts' then
    insert into public.religious_texts (
      id, unit_id, kind, body, reference, surah, ayah, source_kind,
      usage, primary_node_id, position, is_deleted
    )
    values (
      v_id, p_unit_id, (p_snapshot ->> 'kind')::public.religious_text_kind,
      p_snapshot ->> 'body', p_snapshot ->> 'reference', p_snapshot ->> 'surah',
      p_snapshot ->> 'ayah', coalesce(p_snapshot ->> 'source_kind', ''),
      coalesce(array(
        select jsonb_array_elements_text(coalesce(p_snapshot -> 'usage', '[]'::jsonb))
      ), '{}'::text[]),
      p_snapshot ->> 'primary_node_id',
      coalesce((p_snapshot ->> 'position')::int, 0),
      false
    )
    on conflict (id) do update set
      kind = excluded.kind,
      body = excluded.body,
      reference = excluded.reference,
      surah = excluded.surah,
      ayah = excluded.ayah,
      source_kind = excluded.source_kind,
      usage = case when p_snapshot ? 'usage' then excluded.usage else public.religious_texts.usage end,
      primary_node_id = case when p_snapshot ? 'primary_node_id' then excluded.primary_node_id else public.religious_texts.primary_node_id end,
      position = excluded.position,
      is_deleted = false
    where public.religious_texts.unit_id = excluded.unit_id
    returning id, updated_at into v_written, v_updated_at;
  elsif p_table = 'content_tables' then
    insert into public.content_tables (
      id, unit_id, section_id, title, table_type, is_comparison_matrix,
      header, rows, node_ids, position, status, is_deleted
    )
    values (
      v_id, p_unit_id, nullif(btrim(coalesce(p_snapshot ->> 'section_id', '')), ''),
      p_snapshot ->> 'title',
      coalesce(p_snapshot ->> 'table_type', 'structured_content'),
      coalesce((p_snapshot ->> 'is_comparison_matrix')::boolean, false),
      coalesce(p_snapshot -> 'header', '[]'::jsonb),
      coalesce(p_snapshot -> 'rows', '[]'::jsonb),
      coalesce(array(
        select jsonb_array_elements_text(coalesce(p_snapshot -> 'node_ids', '[]'::jsonb))
      ), '{}'::text[]),
      coalesce((p_snapshot ->> 'position')::int, 0),
      coalesce(p_snapshot ->> 'status', 'published')::public.content_status,
      false
    )
    on conflict (id) do update set
      section_id = excluded.section_id,
      title = excluded.title,
      table_type = excluded.table_type,
      is_comparison_matrix = excluded.is_comparison_matrix,
      header = excluded.header,
      rows = excluded.rows,
      node_ids = case when p_snapshot ? 'node_ids' then excluded.node_ids else public.content_tables.node_ids end,
      position = excluded.position,
      status = excluded.status,
      is_deleted = false
    where public.content_tables.unit_id = excluded.unit_id
    returning id, updated_at into v_written, v_updated_at;
  elsif p_table = 'distinction_tables' then
    insert into public.distinction_tables (
      id, unit_id, section_id, title, columns, rows, golden_rule,
      node_ids, position, status, is_deleted
    )
    values (
      v_id, p_unit_id, nullif(btrim(coalesce(p_snapshot ->> 'section_id', '')), ''),
      p_snapshot ->> 'title',
      coalesce(p_snapshot -> 'columns', '[]'::jsonb),
      coalesce(p_snapshot -> 'rows', '[]'::jsonb),
      p_snapshot ->> 'golden_rule',
      coalesce(array(
        select jsonb_array_elements_text(coalesce(p_snapshot -> 'node_ids', '[]'::jsonb))
      ), '{}'::text[]),
      coalesce((p_snapshot ->> 'position')::int, 0),
      coalesce(p_snapshot ->> 'status', 'published')::public.content_status,
      false
    )
    on conflict (id) do update set
      section_id = excluded.section_id,
      title = excluded.title,
      columns = excluded.columns,
      rows = excluded.rows,
      golden_rule = excluded.golden_rule,
      node_ids = case when p_snapshot ? 'node_ids' then excluded.node_ids else public.distinction_tables.node_ids end,
      position = excluded.position,
      status = excluded.status,
      is_deleted = false
    where public.distinction_tables.unit_id = excluded.unit_id
    returning id, updated_at into v_written, v_updated_at;
  elsif p_table = 'unit_rules' then
    insert into public.unit_rules (
      id, unit_id, title, body, keywords, position, is_deleted
    )
    values (
      v_id, p_unit_id, p_snapshot ->> 'title', p_snapshot ->> 'body',
      coalesce(array(
        select jsonb_array_elements_text(coalesce(p_snapshot -> 'keywords', '[]'::jsonb))
      ), '{}'::text[]),
      coalesce((p_snapshot ->> 'position')::int, 0),
      false
    )
    on conflict (id) do update set
      title = excluded.title,
      body = excluded.body,
      keywords = case when p_snapshot ? 'keywords' then excluded.keywords else public.unit_rules.keywords end,
      position = excluded.position,
      is_deleted = false
    where public.unit_rules.unit_id = excluded.unit_id
    returning id, updated_at into v_written, v_updated_at;
  elsif p_table = 'unit_benefits' then
    insert into public.unit_benefits (
      id, unit_id, title, body, keywords, position, is_deleted
    )
    values (
      v_id, p_unit_id, p_snapshot ->> 'title', p_snapshot ->> 'body',
      coalesce(array(
        select jsonb_array_elements_text(coalesce(p_snapshot -> 'keywords', '[]'::jsonb))
      ), '{}'::text[]),
      coalesce((p_snapshot ->> 'position')::int, 0),
      false
    )
    on conflict (id) do update set
      title = excluded.title,
      body = excluded.body,
      keywords = case when p_snapshot ? 'keywords' then excluded.keywords else public.unit_benefits.keywords end,
      position = excluded.position,
      is_deleted = false
    where public.unit_benefits.unit_id = excluded.unit_id
    returning id, updated_at into v_written, v_updated_at;
  elsif p_table = 'mindmap_nodes' then
    if not exists (
      select 1 from public.mindmaps m
      where m.id = (p_snapshot ->> 'mindmap_id') and m.unit_id = p_unit_id
    ) then
      raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
    end if;
    insert into public.mindmap_nodes (
      id, mindmap_id, parent_id, title, node_ids, position, is_deleted
    )
    values (
      v_id, p_snapshot ->> 'mindmap_id', nullif(btrim(coalesce(p_snapshot ->> 'parent_id', '')), ''),
      p_snapshot ->> 'title',
      coalesce(array(
        select jsonb_array_elements_text(coalesce(p_snapshot -> 'node_ids', '[]'::jsonb))
      ), '{}'::text[]),
      coalesce((p_snapshot ->> 'position')::int, 0),
      false
    )
    on conflict (id) do update set
      parent_id = excluded.parent_id,
      title = excluded.title,
      node_ids = case when p_snapshot ? 'node_ids' then excluded.node_ids else public.mindmap_nodes.node_ids end,
      position = excluded.position,
      is_deleted = false
    where public.mindmap_nodes.mindmap_id = excluded.mindmap_id
    returning id, updated_at into v_written, v_updated_at;
  elsif p_table = 'mindmaps' then
    insert into public.mindmaps (
      id, unit_id, title, map_type, root_title, official_alignment, is_deleted
    )
    values (
      v_id, p_unit_id, p_snapshot ->> 'title', p_snapshot ->> 'map_type',
      p_snapshot ->> 'root_title', p_snapshot ->> 'official_alignment', false
    )
    on conflict (id) do update set
      title = excluded.title,
      map_type = excluded.map_type,
      root_title = excluded.root_title,
      official_alignment = case when p_snapshot ? 'official_alignment' then excluded.official_alignment else public.mindmaps.official_alignment end,
      is_deleted = false
    where public.mindmaps.unit_id = excluded.unit_id
    returning id, updated_at into v_written, v_updated_at;
  else
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;

  if v_written is null then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;
  return v_updated_at;
end;
$$;
revoke all on function private.cms_write_generic_row(text, text, jsonb) from public;
grant execute on function private.cms_write_generic_row(text, text, jsonb)
  to authenticated, service_role;

create or replace function private.cms_save_content(
  p_entity text,
  p_unit_id text,
  p_id text,
  p_is_new boolean,
  p_values jsonb,
  p_expected_updated_at timestamptz default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_cms_admin();
  v_table text;
  v_snapshot jsonb;
  v_extra jsonb := '{}'::jsonb;
  v_unit_title text;
  v_map_id text;
  v_parent_id text;
  v_section_id text;
  v_stage_id text;
  v_node_ids text[];
  v_rows jsonb;
  v_updated_at timestamptz;
begin
  perform private.cms_assert_unit(p_unit_id);
  if p_id is null or length(btrim(p_id)) < 2 then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;

  if p_entity = 'section' then
    v_table := 'unit_sections';
    perform private.cms_check_concurrency(v_table, p_id, p_is_new, p_expected_updated_at);
    v_snapshot := jsonb_build_object(
      'id', p_id, 'unit_id', p_unit_id,
      'title', p_values ->> 'title', 'intro', p_values ->> 'intro',
      'position', coalesce((p_values ->> 'position')::int, 0),
      'is_deleted', false
    );
  elsif p_entity = 'lesson_stage' then
    v_table := 'lesson_stages';
    perform private.cms_check_concurrency(v_table, p_id, p_is_new, p_expected_updated_at);
    v_section_id := nullif(btrim(coalesce(p_values ->> 'sectionId', '')), '');
    perform private.cms_assert_unit_refs(p_unit_id, v_section_id, null, null);
    v_snapshot := jsonb_build_object(
      'id', p_id, 'unit_id', p_unit_id,
      'section_id', v_section_id,
      'stage_type', coalesce(p_values ->> 'stageType', 'understand'),
      'title', p_values ->> 'title',
      'goal', coalesce(p_values ->> 'goal', ''),
      'display_mode', coalesce(p_values ->> 'displayMode', 'guided_cards'),
      'position', coalesce((p_values ->> 'position')::int, 0),
      'is_enabled', coalesce((p_values ->> 'isEnabled')::boolean, true),
      'status', coalesce(p_values ->> 'status', 'draft'),
      'is_deleted', false
    );
  elsif p_entity = 'lesson_block' then
    v_table := 'lesson_blocks';
    perform private.cms_check_concurrency(v_table, p_id, p_is_new, p_expected_updated_at);
    v_section_id := nullif(btrim(coalesce(p_values ->> 'sectionId', '')), '');
    v_stage_id := nullif(btrim(coalesce(p_values ->> 'stageId', '')), '');
    if jsonb_typeof(p_values -> 'nodeIds') = 'array' then
      v_node_ids := coalesce(array(
        select jsonb_array_elements_text(p_values -> 'nodeIds')
      ), '{}'::text[]);
    else
      v_node_ids := null;
    end if;
    perform private.cms_assert_unit_refs(p_unit_id, v_section_id, null, v_node_ids);
    perform private.cms_assert_stage(p_unit_id, v_stage_id);

    select jsonb_build_object(
      'emphasis', emphasis,
      'node_ids', to_jsonb(node_ids),
      'title', title,
      'element_type', element_type,
      'stage_id', stage_id,
      'pedagogical_focus', pedagogical_focus,
      'metadata', metadata,
      'origin_source', origin_source,
      'origin_ref', origin_ref,
      'verbatim_locked', verbatim_locked
    )
    into v_extra
    from public.lesson_blocks where id = p_id and unit_id = p_unit_id;

    v_snapshot := coalesce(v_extra, '{}'::jsonb) || jsonb_build_object(
      'id', p_id,
      'unit_id', p_unit_id,
      'kind', coalesce(p_values ->> 'kind', 'narrative'),
      'section_id', v_section_id,
      'body', coalesce(p_values ->> 'body', ''),
      'position', coalesce((p_values ->> 'position')::int, 0),
      'status', coalesce(p_values ->> 'status', 'draft'),
      'is_deleted', false
    );

    if p_values ? 'title' then
      v_snapshot := v_snapshot || jsonb_build_object('title', p_values ->> 'title');
    end if;
    if p_values ? 'elementType' then
      v_snapshot := v_snapshot || jsonb_build_object('element_type', p_values ->> 'elementType');
    end if;
    if p_values ? 'stageId' then
      v_snapshot := v_snapshot || jsonb_build_object('stage_id', v_stage_id);
    end if;
    if p_values ? 'pedagogicalFocus' then
      v_snapshot := v_snapshot || jsonb_build_object('pedagogical_focus', p_values ->> 'pedagogicalFocus');
    end if;
    if jsonb_typeof(p_values -> 'metadata') = 'object' then
      v_snapshot := v_snapshot || jsonb_build_object('metadata', p_values -> 'metadata');
    end if;
    if p_values ? 'originSource' then
      v_snapshot := v_snapshot || jsonb_build_object('origin_source', p_values ->> 'originSource');
    end if;
    if p_values ? 'originRef' then
      v_snapshot := v_snapshot || jsonb_build_object('origin_ref', p_values ->> 'originRef');
    end if;
    if p_values ? 'verbatimLocked' then
      v_snapshot := v_snapshot || jsonb_build_object('verbatim_locked', (p_values ->> 'verbatimLocked')::boolean);
    end if;
    if v_node_ids is not null then
      v_snapshot := v_snapshot || jsonb_build_object('node_ids', to_jsonb(v_node_ids));
    end if;
  elsif p_entity = 'content_relation' then
    v_table := 'content_relations';
    perform private.cms_check_concurrency(v_table, p_id, p_is_new, p_expected_updated_at);
    v_snapshot := jsonb_build_object(
      'id', p_id, 'unit_id', p_unit_id,
      'source_type', p_values ->> 'sourceType',
      'source_id', p_values ->> 'sourceId',
      'relation_type', p_values ->> 'relationType',
      'target_type', p_values ->> 'targetType',
      'target_id', p_values ->> 'targetId',
      'note', p_values ->> 'note',
      'position', coalesce((p_values ->> 'position')::int, 0),
      'is_deleted', false
    );
  elsif p_entity = 'memorization' then
    v_table := 'memorization_summaries';
    perform private.cms_check_concurrency(v_table, p_id, p_is_new, p_expected_updated_at);
    v_section_id := nullif(btrim(coalesce(p_values ->> 'sectionId', '')), '');
    perform private.cms_assert_unit_refs(p_unit_id, v_section_id, null, null);
    select jsonb_build_object('emphasis', emphasis, 'node_ids', to_jsonb(node_ids))
    into v_extra
    from public.memorization_summaries where id = p_id and unit_id = p_unit_id;
    v_snapshot := jsonb_build_object(
      'id', p_id, 'unit_id', p_unit_id,
      'body', p_values ->> 'body',
      'section_id', v_section_id,
      'position', coalesce((p_values ->> 'position')::int, 0),
      'status', coalesce(p_values ->> 'status', 'published'),
      'is_deleted', false
    ) || coalesce(v_extra, '{}'::jsonb);
  elsif p_entity = 'flashcard' then
    v_table := 'flashcards';
    perform private.cms_check_concurrency(v_table, p_id, p_is_new, p_expected_updated_at);
    select jsonb_build_object('sibling_group', sibling_group, 'node_ids', to_jsonb(node_ids))
    into v_extra
    from public.flashcards where id = p_id and unit_id = p_unit_id;
    v_snapshot := jsonb_build_object(
      'id', p_id, 'unit_id', p_unit_id,
      'front', p_values ->> 'front', 'back', p_values ->> 'back',
      'card_type', p_values ->> 'cardType',
      'position', coalesce((p_values ->> 'position')::int, 0),
      'status', coalesce(p_values ->> 'status', 'published'),
      'is_deleted', false
    ) || coalesce(v_extra, '{}'::jsonb);
  elsif p_entity = 'religious_text' then
    v_table := 'religious_texts';
    perform private.cms_check_concurrency(v_table, p_id, p_is_new, p_expected_updated_at);
    select jsonb_build_object('usage', to_jsonb(usage), 'primary_node_id', primary_node_id)
    into v_extra
    from public.religious_texts where id = p_id and unit_id = p_unit_id;
    v_snapshot := jsonb_build_object(
      'id', p_id, 'unit_id', p_unit_id,
      'kind', p_values ->> 'kind', 'body', p_values ->> 'body',
      'reference', p_values ->> 'reference',
      'surah', p_values ->> 'surah', 'ayah', p_values ->> 'ayah',
      'source_kind', coalesce(nullif(p_values ->> 'sourceKind', ''), p_values ->> 'kind'),
      'position', coalesce((p_values ->> 'position')::int, 0),
      'is_deleted', false
    ) || coalesce(v_extra, '{}'::jsonb);
  elsif p_entity = 'content_table' then
    v_table := 'content_tables';
    perform private.cms_check_concurrency(v_table, p_id, p_is_new, p_expected_updated_at);
    v_section_id := nullif(btrim(coalesce(p_values ->> 'sectionId', '')), '');
    perform private.cms_assert_unit_refs(p_unit_id, v_section_id, null, null);
    select jsonb_build_object('node_ids', to_jsonb(node_ids))
    into v_extra
    from public.content_tables where id = p_id and unit_id = p_unit_id;
    v_snapshot := jsonb_build_object(
      'id', p_id, 'unit_id', p_unit_id,
      'title', p_values ->> 'title',
      'section_id', v_section_id,
      'table_type', coalesce(p_values ->> 'tableType', 'structured_content'),
      'header', coalesce(p_values -> 'header', '[]'::jsonb),
      'rows', coalesce(p_values -> 'rows', '[]'::jsonb),
      'is_comparison_matrix', coalesce((p_values ->> 'isComparison')::boolean, false),
      'position', coalesce((p_values ->> 'position')::int, 0),
      'status', coalesce(p_values ->> 'status', 'published'),
      'is_deleted', false
    ) || coalesce(v_extra, '{}'::jsonb);
  elsif p_entity = 'distinction_table' then
    v_table := 'distinction_tables';
    perform private.cms_check_concurrency(v_table, p_id, p_is_new, p_expected_updated_at);
    v_section_id := nullif(btrim(coalesce(p_values ->> 'sectionId', '')), '');
    perform private.cms_assert_unit_refs(p_unit_id, v_section_id, null, null);
    select jsonb_build_object('node_ids', to_jsonb(node_ids))
    into v_extra
    from public.distinction_tables where id = p_id and unit_id = p_unit_id;
    select coalesce(jsonb_agg(row_data.obj order by row_data.row_idx), '[]'::jsonb)
    into v_rows
    from (
      select
        r.ord as row_idx,
        (
          select jsonb_object_agg('col_' || c.ord::text, c.value)
          from jsonb_array_elements_text(r.value) with ordinality as c(value, ord)
        ) as obj
      from jsonb_array_elements(coalesce(p_values -> 'rows', '[]'::jsonb))
        with ordinality as r(value, ord)
    ) as row_data;
    v_snapshot := jsonb_build_object(
      'id', p_id, 'unit_id', p_unit_id,
      'title', p_values ->> 'title',
      'section_id', v_section_id,
      'columns', coalesce(p_values -> 'columns', '[]'::jsonb),
      'rows', v_rows,
      'golden_rule', p_values ->> 'goldenRule',
      'position', coalesce((p_values ->> 'position')::int, 0),
      'status', coalesce(p_values ->> 'status', 'published'),
      'is_deleted', false
    ) || coalesce(v_extra, '{}'::jsonb);
  elsif p_entity = 'rule' then
    v_table := 'unit_rules';
    perform private.cms_check_concurrency(v_table, p_id, p_is_new, p_expected_updated_at);
    select jsonb_build_object('keywords', to_jsonb(keywords))
    into v_extra
    from public.unit_rules where id = p_id and unit_id = p_unit_id;
    v_snapshot := jsonb_build_object(
      'id', p_id, 'unit_id', p_unit_id,
      'title', p_values ->> 'title', 'body', p_values ->> 'body',
      'position', coalesce((p_values ->> 'position')::int, 0),
      'is_deleted', false
    ) || coalesce(v_extra, '{}'::jsonb);
  elsif p_entity = 'benefit' then
    v_table := 'unit_benefits';
    perform private.cms_check_concurrency(v_table, p_id, p_is_new, p_expected_updated_at);
    select jsonb_build_object('keywords', to_jsonb(keywords))
    into v_extra
    from public.unit_benefits where id = p_id and unit_id = p_unit_id;
    v_snapshot := jsonb_build_object(
      'id', p_id, 'unit_id', p_unit_id,
      'title', p_values ->> 'title', 'body', p_values ->> 'body',
      'position', coalesce((p_values ->> 'position')::int, 0),
      'is_deleted', false
    ) || coalesce(v_extra, '{}'::jsonb);
  elsif p_entity = 'mindmap' then
    v_table := 'mindmap_nodes';
    perform private.cms_check_concurrency(v_table, p_id, p_is_new, p_expected_updated_at);
    select id into v_map_id
    from public.mindmaps
    where unit_id = p_unit_id;
    if v_map_id is null then
      select title_ar into v_unit_title
      from public.units
      where id = p_unit_id and not is_deleted;
      if not found then
        raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
      end if;
      v_map_id := p_unit_id || '-MINDMAP';
      insert into public.mindmaps (id, unit_id, title, root_title, map_type, is_deleted)
      values (
        v_map_id,
        p_unit_id,
        case when v_unit_title is not null then 'خريطة ' || v_unit_title
          else 'خريطة ' || p_unit_id end,
        coalesce(v_unit_title, p_unit_id),
        null,
        false
      )
      on conflict (unit_id) do update set is_deleted = false;
      select id into v_map_id
      from public.mindmaps
      where unit_id = p_unit_id;
      if v_map_id is null then
        raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
      end if;
    else
      update public.mindmaps set is_deleted = false where id = v_map_id and is_deleted;
    end if;
    v_parent_id := nullif(btrim(coalesce(p_values ->> 'parentId', '')), '');
    if v_parent_id = p_id then
      v_parent_id := null;
    end if;
    if v_parent_id is not null and not exists (
      select 1 from public.mindmap_nodes mn
      where mn.id = v_parent_id and mn.mindmap_id = v_map_id and not mn.is_deleted
    ) then
      raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
    end if;
    select jsonb_build_object('node_ids', to_jsonb(node_ids))
    into v_extra
    from public.mindmap_nodes where id = p_id and mindmap_id = v_map_id;
    v_snapshot := jsonb_build_object(
      'id', p_id, 'mindmap_id', v_map_id, 'parent_id', v_parent_id,
      'title', p_values ->> 'title',
      'position', coalesce((p_values ->> 'position')::int, 0),
      'is_deleted', false
    ) || coalesce(v_extra, '{}'::jsonb);
  else
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;

  v_updated_at := private.cms_write_generic_row(v_table, p_unit_id, v_snapshot);
  perform private.cms_record_revision(
    v_actor,
    p_unit_id,
    v_table,
    p_id,
    case when coalesce(p_is_new, false) then 'create' else 'update' end,
    v_snapshot
  );
  return jsonb_build_object('id', p_id, 'updated_at', v_updated_at);
end;
$$;
revoke all on function private.cms_save_content(text, text, text, boolean, jsonb, timestamptz) from public;
grant execute on function private.cms_save_content(text, text, text, boolean, jsonb, timestamptz) to authenticated;

create or replace function private.cms_delete_content(p_entity text, p_id text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_cms_admin();
  v_table text;
  v_existing jsonb;
  v_unit_id text;
begin
  case p_entity
    when 'section' then v_table := 'unit_sections';
    when 'lesson_stage' then v_table := 'lesson_stages';
    when 'lesson_block' then v_table := 'lesson_blocks';
    when 'memorization' then v_table := 'memorization_summaries';
    when 'flashcard' then v_table := 'flashcards';
    when 'practice' then v_table := 'practice_items';
    when 'exam_question' then v_table := 'exam_questions';
    when 'religious_text' then v_table := 'religious_texts';
    when 'content_table' then v_table := 'content_tables';
    when 'distinction_table' then v_table := 'distinction_tables';
    when 'rule' then v_table := 'unit_rules';
    when 'benefit' then v_table := 'unit_benefits';
    when 'mindmap' then v_table := 'mindmap_nodes';
    when 'knowledge_node' then v_table := 'knowledge_nodes';
    when 'content_relation' then v_table := 'content_relations';
    else
      raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end case;

  if v_table = 'practice_items' then
    v_existing := private.cms_practice_snapshot(p_id);
  elsif v_table = 'exam_questions' then
    v_existing := private.cms_exam_snapshot(p_id);
  else
    execute format(
      'select to_jsonb(t) from public.%I t where t.id = $1', v_table
    ) into v_existing using p_id;
  end if;

  if v_existing is null then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;

  if v_table = 'mindmap_nodes' then
    select unit_id into v_unit_id
    from public.mindmaps
    where id = v_existing ->> 'mindmap_id';
  else
    v_unit_id := v_existing ->> 'unit_id';
  end if;

  if v_unit_id is null then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;

  execute format('update public.%I set is_deleted = true where id = $1', v_table) using p_id;

  perform private.cms_record_revision(
    v_actor, v_unit_id, v_table, p_id, 'delete', v_existing
  );
  return jsonb_build_object('ok', true);
end;
$$;
revoke all on function private.cms_delete_content(text, text) from public;
grant execute on function private.cms_delete_content(text, text) to authenticated;

create or replace function private.cms_restore_revision(p_revision_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_cms_admin();
  v_rev record;
  v_snapshot jsonb;
  v_new_snapshot jsonb;
  v_result jsonb;
begin
  select unit_id, entity_table, entity_id, snapshot
  into v_rev
  from public.content_revisions
  where id = p_revision_id;
  if not found then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;

  if v_rev.entity_table not in (
    'unit_sections', 'lesson_stages', 'lesson_blocks', 'memorization_summaries',
    'flashcards', 'practice_items', 'exam_questions', 'religious_texts',
    'content_tables', 'distinction_tables', 'unit_rules', 'unit_benefits',
    'mindmap_nodes', 'mindmaps', 'knowledge_nodes', 'official_elements',
    'content_relations'
  ) then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;

  v_snapshot := v_rev.snapshot;
  if jsonb_typeof(v_snapshot) <> 'object'
     or v_snapshot ->> 'id' is distinct from v_rev.entity_id then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;
  if jsonb_typeof(v_snapshot -> 'unit_id') = 'string'
     and (v_snapshot ->> 'unit_id') is distinct from v_rev.unit_id then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;

  perform private.cms_assert_unit(v_rev.unit_id);

  if v_rev.entity_table = 'practice_items' and v_snapshot ? 'selectionMode' then
    perform private.cms_write_practice(v_rev.unit_id, v_rev.entity_id, v_snapshot, false);
    v_new_snapshot := v_snapshot;
  elsif v_rev.entity_table = 'practice_items' and v_snapshot ? 'selection_mode' then
    update public.practice_items
    set
      kind = coalesce(v_snapshot ->> 'kind', 'practice')::public.practice_kind,
      prompt = v_snapshot ->> 'prompt',
      skill = v_snapshot ->> 'skill',
      difficulty = coalesce((v_snapshot ->> 'difficulty')::int, 2),
      selection_mode = coalesce(v_snapshot ->> 'selection_mode', 'single'),
      primary_node_id = v_snapshot ->> 'primary_node_id',
      secondary_node_ids = coalesce(array(
        select jsonb_array_elements_text(coalesce(v_snapshot -> 'secondary_node_ids', '[]'::jsonb))
      ), '{}'::text[]),
      text_id = v_snapshot ->> 'text_id',
      counts_for_mastery = coalesce((v_snapshot ->> 'counts_for_mastery')::boolean, true),
      source = v_snapshot ->> 'source',
      position = coalesce((v_snapshot ->> 'position')::int, 0),
      status = coalesce(v_snapshot ->> 'status', 'published')::public.content_status,
      is_deleted = false
    where id = v_rev.entity_id and unit_id = v_rev.unit_id;
    if not found then
      raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
    end if;
    v_new_snapshot := private.cms_practice_snapshot(v_rev.entity_id);
  elsif v_rev.entity_table = 'exam_questions'
    and jsonb_typeof(v_snapshot -> 'subQuestions') = 'array' then
    v_result := private.cms_write_exam(
      v_rev.unit_id, v_rev.entity_id, v_snapshot, false
    );
    v_new_snapshot := v_result -> 'snapshot';
  elsif v_rev.entity_table = 'exam_questions' and v_snapshot ? 'prompt' then
    update public.exam_questions
    set
      kind = coalesce(v_snapshot ->> 'kind', 'suggested')::public.exam_question_kind,
      year = nullif(v_snapshot ->> 'year', '')::int,
      topic = v_snapshot ->> 'topic',
      passage = v_snapshot ->> 'passage',
      prompt = v_snapshot ->> 'prompt',
      methodology_tip = v_snapshot ->> 'methodology_tip',
      text_id = v_snapshot ->> 'text_id',
      source = v_snapshot ->> 'source',
      position = coalesce((v_snapshot ->> 'position')::int, 0),
      status = coalesce(v_snapshot ->> 'status', 'draft')::public.content_status,
      is_deleted = false
    where id = v_rev.entity_id and unit_id = v_rev.unit_id;
    if not found then
      raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
    end if;
    update public.exam_sub_questions
    set is_deleted = false
    where question_id = v_rev.entity_id and is_deleted;
    v_new_snapshot := private.cms_exam_snapshot(v_rev.entity_id);
  elsif v_rev.entity_table in ('practice_items', 'exam_questions') then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  elsif v_rev.entity_table in ('knowledge_nodes', 'official_elements') then
    perform private.cms_write_content_row(v_rev.entity_table, v_rev.unit_id, v_snapshot);
    v_new_snapshot := case
      when v_rev.entity_table = 'knowledge_nodes' then (select to_jsonb(t) from public.knowledge_nodes t where t.id = v_rev.entity_id)
      else (select to_jsonb(t) from public.official_elements t where t.id = v_rev.entity_id)
    end;
  else
    perform private.cms_write_generic_row(
      v_rev.entity_table, v_rev.unit_id, v_snapshot
    );
    v_new_snapshot := v_snapshot;
  end if;

  perform private.cms_record_revision(
    v_actor, v_rev.unit_id, v_rev.entity_table, v_rev.entity_id,
    'restore', coalesce(v_new_snapshot, v_snapshot)
  );
  return jsonb_build_object('ok', true);
end;
$$;
revoke all on function private.cms_restore_revision(uuid) from public;
grant execute on function private.cms_restore_revision(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- 6. Workflow Transition (draft | in_review | published | archived) & Pedagogy
-- -----------------------------------------------------------------------------
create or replace function private.cms_update_unit_meta(
  p_unit_id text,
  p_title text,
  p_subtitle text,
  p_learning_objective text,
  p_update_learning_objective boolean,
  p_official_unit_numbers int[],
  p_update_official_numbers boolean,
  p_is_free boolean,
  p_status text,
  p_position int,
  p_expected_updated_at timestamptz default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_cms_admin();
  v_written text;
  v_updated_at timestamptz;
begin
  if p_status not in ('draft', 'in_review', 'published', 'archived') then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;

  perform private.cms_check_concurrency('units', p_unit_id, false, p_expected_updated_at);

  update public.units
  set
    title_ar = p_title,
    subtitle_ar = p_subtitle,
    learning_objective = case when coalesce(p_update_learning_objective, false)
      then p_learning_objective else learning_objective end,
    official_unit_numbers = case when coalesce(p_update_official_numbers, false)
      then coalesce(p_official_unit_numbers, '{}'::int[]) else official_unit_numbers end,
    is_free = p_is_free,
    status = p_status::public.content_status,
    position = p_position,
    published_at = case when p_status = 'published'
      then coalesce(published_at, now()) else null end,
    updated_by = v_actor
  where id = p_unit_id and not is_deleted
  returning id, updated_at into v_written, v_updated_at;

  if v_written is null then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;

  insert into public.admin_audit_logs (
    actor_id, action, entity_table, entity_id, metadata
  )
  values (
    v_actor,
    'unit.updated',
    'units',
    p_unit_id,
    jsonb_build_object(
      'title', p_title,
      'subtitle', p_subtitle,
      'status', p_status,
      'isFree', p_is_free,
      'position', p_position
    )
  );
  return jsonb_build_object('ok', true, 'updated_at', v_updated_at);
end;
$$;
revoke all on function private.cms_update_unit_meta(
  text, text, text, text, boolean, int[], boolean, boolean, text, int, timestamptz
) from public;
grant execute on function private.cms_update_unit_meta(
  text, text, text, text, boolean, int[], boolean, boolean, text, int, timestamptz
) to authenticated;

create or replace function private.cms_update_unit_pedagogy(
  p_unit_id text,
  p_unit_archetype text,
  p_scope_in jsonb default null,
  p_scope_out jsonb default null,
  p_cross_unit_links jsonb default null,
  p_performance_indicators jsonb default null,
  p_expected_updated_at timestamptz default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_cms_admin();
  v_written text;
  v_updated_at timestamptz;
begin
  if p_unit_archetype not in (
    'conceptual_aqidah', 'scriptural_analysis', 'usuli_legislative', 'applied_fiqh'
  ) then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;

  perform private.cms_check_concurrency('units', p_unit_id, false, p_expected_updated_at);

  update public.units
  set
    unit_archetype = p_unit_archetype,
    scope_in = coalesce(p_scope_in, scope_in),
    scope_out = coalesce(p_scope_out, scope_out),
    cross_unit_links = coalesce(p_cross_unit_links, cross_unit_links),
    performance_indicators = coalesce(p_performance_indicators, performance_indicators),
    updated_by = v_actor
  where id = p_unit_id and not is_deleted
  returning id, updated_at into v_written, v_updated_at;

  if v_written is null then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;

  insert into public.admin_audit_logs (
    actor_id, action, entity_table, entity_id, metadata
  )
  values (
    v_actor, 'unit.pedagogy_updated', 'units', p_unit_id,
    jsonb_build_object('unitArchetype', p_unit_archetype)
  );
  return jsonb_build_object('ok', true, 'updated_at', v_updated_at);
end;
$$;
revoke all on function private.cms_update_unit_pedagogy(
  text, text, jsonb, jsonb, jsonb, jsonb, timestamptz
) from public;
grant execute on function private.cms_update_unit_pedagogy(
  text, text, jsonb, jsonb, jsonb, jsonb, timestamptz
) to authenticated;

create or replace function public.cms_update_unit_pedagogy(
  p_unit_id text,
  p_unit_archetype text,
  p_scope_in jsonb default null,
  p_scope_out jsonb default null,
  p_cross_unit_links jsonb default null,
  p_performance_indicators jsonb default null,
  p_expected_updated_at timestamptz default null
)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.cms_update_unit_pedagogy(
    p_unit_id, p_unit_archetype, p_scope_in, p_scope_out,
    p_cross_unit_links, p_performance_indicators, p_expected_updated_at
  );
$$;
revoke all on function public.cms_update_unit_pedagogy(
  text, text, jsonb, jsonb, jsonb, jsonb, timestamptz
) from public, anon;
grant execute on function public.cms_update_unit_pedagogy(
  text, text, jsonb, jsonb, jsonb, jsonb, timestamptz
) to authenticated;

create or replace function private.cms_reorder_entities(
  p_unit_id text,
  p_entity text,
  p_ordered_ids text[]
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_cms_admin();
  v_table text;
  v_count int := 0;
begin
  perform private.cms_assert_unit(p_unit_id);
  case p_entity
    when 'section' then v_table := 'unit_sections';
    when 'lesson_stage' then v_table := 'lesson_stages';
    when 'lesson_block' then v_table := 'lesson_blocks';
    when 'memorization' then v_table := 'memorization_summaries';
    when 'flashcard' then v_table := 'flashcards';
    else
      raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end case;

  if p_ordered_ids is null or cardinality(p_ordered_ids) = 0 then
    return jsonb_build_object('ok', true, 'reorderedCount', 0);
  end if;

  execute format(
    'update public.%I as target set position = ord.pos - 1
     from unnest($2) with ordinality as ord(id, pos)
     where target.id = ord.id and target.unit_id = $1 and not target.is_deleted',
    v_table
  ) using p_unit_id, p_ordered_ids;
  get diagnostics v_count = row_count;

  insert into public.admin_audit_logs (
    actor_id, action, entity_table, entity_id, metadata
  )
  values (
    v_actor, 'content.reordered', v_table, p_unit_id,
    jsonb_build_object('count', v_count)
  );
  return jsonb_build_object('ok', true, 'reorderedCount', v_count);
end;
$$;
revoke all on function private.cms_reorder_entities(text, text, text[]) from public;
grant execute on function private.cms_reorder_entities(text, text, text[]) to authenticated;

create or replace function public.cms_reorder_entities(
  p_unit_id text,
  p_entity text,
  p_ordered_ids text[]
)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.cms_reorder_entities(p_unit_id, p_entity, p_ordered_ids);
$$;
revoke all on function public.cms_reorder_entities(text, text, text[]) from public, anon;
grant execute on function public.cms_reorder_entities(text, text, text[]) to authenticated;

create or replace function private.cms_publish_unit_drafts(p_unit_id text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_cms_admin();
  v_published_at timestamptz;
  v_count int := 0;
  v_published int := 0;
  v_skipped_practice int := 0;
  v_skipped_exam int := 0;
  v_item record;
  v_valid_ids text[] := '{}'::text[];
begin
  select published_at into v_published_at
  from public.units
  where id = p_unit_id and not is_deleted
  for update;
  if not found then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;

  update public.units
  set
    status = 'published',
    published_at = coalesce(v_published_at, now()),
    updated_by = v_actor
  where id = p_unit_id;

  update public.lesson_stages set status = 'published'
  where unit_id = p_unit_id and status in ('draft', 'in_review') and not is_deleted;
  get diagnostics v_count = row_count;
  v_published := v_published + v_count;

  update public.lesson_blocks set status = 'published'
  where unit_id = p_unit_id and status in ('draft', 'in_review') and not is_deleted;
  get diagnostics v_count = row_count;
  v_published := v_published + v_count;

  update public.memorization_summaries set status = 'published'
  where unit_id = p_unit_id and status in ('draft', 'in_review') and not is_deleted;
  get diagnostics v_count = row_count;
  v_published := v_published + v_count;

  update public.content_tables set status = 'published'
  where unit_id = p_unit_id and status in ('draft', 'in_review') and not is_deleted;
  get diagnostics v_count = row_count;
  v_published := v_published + v_count;

  update public.distinction_tables set status = 'published'
  where unit_id = p_unit_id and status in ('draft', 'in_review') and not is_deleted;
  get diagnostics v_count = row_count;
  v_published := v_published + v_count;

  update public.flashcards set status = 'published'
  where unit_id = p_unit_id and status in ('draft', 'in_review') and not is_deleted;
  get diagnostics v_count = row_count;
  v_published := v_published + v_count;

  for v_item in
    select
      p.id,
      p.selection_mode,
      k.practice_id is not null as has_key,
      k.model_answer,
      k.correct_choice_ids
    from public.practice_items p
    left join public.practice_answer_keys k on k.practice_id = p.id
    where p.unit_id = p_unit_id and p.status in ('draft', 'in_review') and not p.is_deleted
    order by p.position
  loop
    if not coalesce(v_item.has_key, false) then
      v_skipped_practice := v_skipped_practice + 1;
    elsif v_item.selection_mode = 'open' then
      if nullif(btrim(coalesce(v_item.model_answer, '')), '') is not null then
        v_valid_ids := array_append(v_valid_ids, v_item.id);
      else
        v_skipped_practice := v_skipped_practice + 1;
      end if;
    else
      if (select count(*) from public.practice_choices pc where pc.practice_id = v_item.id) >= 2
         and cardinality(coalesce(v_item.correct_choice_ids, '{}'::text[])) > 0
         and (v_item.selection_mode <> 'single' or cardinality(v_item.correct_choice_ids) = 1)
         and not exists (
           select 1 from unnest(coalesce(v_item.correct_choice_ids, '{}'::text[])) as cid(choice_id)
           where not exists (
             select 1 from public.practice_choices pc
             where pc.practice_id = v_item.id and pc.choice_id = cid.choice_id
           )
         ) then
        v_valid_ids := array_append(v_valid_ids, v_item.id);
      else
        v_skipped_practice := v_skipped_practice + 1;
      end if;
    end if;
  end loop;

  if cardinality(v_valid_ids) > 0 then
    update public.practice_items
    set status = 'published'
    where id = any(v_valid_ids);
    get diagnostics v_count = row_count;
    v_published := v_published + v_count;
  end if;

  select coalesce(array_agg(q.id), '{}'::text[])
  into v_valid_ids
  from public.exam_questions q
  where q.unit_id = p_unit_id
    and q.status in ('draft', 'in_review')
    and not q.is_deleted
    and exists (
      select 1 from public.exam_sub_questions sq
      where sq.question_id = q.id and not sq.is_deleted
    )
    and not exists (
      select 1
      from public.exam_sub_questions sq
      left join public.exam_model_answers ma on ma.sub_question_id = sq.id
      where sq.question_id = q.id
        and not sq.is_deleted
        and btrim(coalesce(ma.model_answer, '')) = ''
    );

  select count(*)
  into v_skipped_exam
  from public.exam_questions q
  where q.unit_id = p_unit_id
    and q.status in ('draft', 'in_review')
    and not q.is_deleted
    and not (q.id = any(v_valid_ids));

  if cardinality(v_valid_ids) > 0 then
    update public.exam_questions
    set status = 'published'
    where id = any(v_valid_ids);
    get diagnostics v_count = row_count;
    v_published := v_published + v_count;
  end if;

  insert into public.admin_audit_logs (
    actor_id, action, entity_table, entity_id, metadata
  )
  values (
    v_actor,
    'unit.published_drafts',
    'units',
    p_unit_id,
    jsonb_build_object(
      'publishedCount', v_published,
      'skippedPracticeCount', v_skipped_practice,
      'skippedExamCount', v_skipped_exam
    )
  );

  return jsonb_build_object(
    'publishedCount', v_published,
    'skippedPracticeCount', v_skipped_practice,
    'skippedExamCount', v_skipped_exam
  );
end;
$$;
revoke all on function private.cms_publish_unit_drafts(text) from public;
grant execute on function private.cms_publish_unit_drafts(text) to authenticated;
