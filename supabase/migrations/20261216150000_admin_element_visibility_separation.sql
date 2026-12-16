-- =============================================================================
-- Migration: 20261216150000_admin_element_visibility_separation.sql
-- Purpose:
--   1. Decouple memorization summary visibility between Pillar 1 («1. افهم» / الشرح)
--      and Pillar 2 («2. احفظ» / الملخص) via `show_in_lesson` and `show_in_memorize`.
--   2. Add `status` (`published` / `archived` / ...) to CMS tables that previously
--      only supported delete (`unit_sections`, `unit_rules`, `unit_benefits`,
--      `religious_texts`, `mindmap_nodes`) so admins can hide any item cleanly
--      without soft-deleting it.
--   3. Provide atomic `cms_set_item_visibility` RPC + preserve visibility flags
--      across `cms_write_generic_row`, `cms_save_content`, and revision restores.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. Schema columns (strictly additive, backward-compatible defaults)
-- ---------------------------------------------------------------------------
alter table public.memorization_summaries
  add column if not exists show_in_lesson boolean not null default true,
  add column if not exists show_in_memorize boolean not null default true;

alter table public.unit_sections
  add column if not exists status public.content_status not null default 'published';

alter table public.unit_rules
  add column if not exists status public.content_status not null default 'published';

alter table public.unit_benefits
  add column if not exists status public.content_status not null default 'published';

alter table public.religious_texts
  add column if not exists status public.content_status not null default 'published';

alter table public.mindmap_nodes
  add column if not exists status public.content_status not null default 'published';

-- ---------------------------------------------------------------------------
-- 2. Update authenticated SELECT policies so archived sections/rules/benefits/
--    mindmap nodes are hidden at the RLS boundary too. Keep religious_texts_select
--    accessible by linked practice/exam text_id while lesson.fns filters by status.
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['unit_sections', 'unit_rules', 'unit_benefits']
  loop
    execute format('drop policy if exists %I_student_read on public.%I', t, t);
    execute format('drop policy if exists %I_select on public.%I', t, t);
    execute format(
      'create policy %I_select on public.%I for select to authenticated using ((not is_deleted and (status = ''published'' or private.is_owner_account()) and private.can_access_unit(unit_id)) or private.is_admin())',
      t, t
    );
  end loop;
end;
$$;

drop policy if exists mindmap_nodes_student_read on public.mindmap_nodes;
drop policy if exists mindmap_nodes_select on public.mindmap_nodes;
create policy mindmap_nodes_select on public.mindmap_nodes for select to authenticated
  using (
    private.is_admin()
    or (
      not is_deleted
      and (status = 'published' or private.is_owner_account())
      and exists (
        select 1 from public.mindmaps m
        where m.id = mindmap_id and not m.is_deleted and private.can_access_unit(m.unit_id)
      )
    )
  );

-- ---------------------------------------------------------------------------
-- 3. Update private.cms_write_generic_row to preserve/write status and
--    memorization show_in_lesson / show_in_memorize flags cleanly.
-- ---------------------------------------------------------------------------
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
    insert into public.unit_sections (id, unit_id, title, intro, position, status, is_deleted)
    values (
      v_id,
      p_unit_id,
      p_snapshot ->> 'title',
      p_snapshot ->> 'intro',
      coalesce((p_snapshot ->> 'position')::int, 0),
      coalesce(p_snapshot ->> 'status', 'published')::public.content_status,
      false
    )
    on conflict (id) do update set
      title = excluded.title,
      intro = excluded.intro,
      position = excluded.position,
      status = case when p_snapshot ? 'status' then excluded.status else public.unit_sections.status end,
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
      id, unit_id, section_id, title, is_official_conceptual, hidden_phrases,
      body, emphasis, node_ids, position, status, show_in_lesson, show_in_memorize, is_deleted
    )
    values (
      v_id,
      p_unit_id,
      nullif(btrim(coalesce(p_snapshot ->> 'section_id', '')), ''),
      nullif(btrim(coalesce(p_snapshot ->> 'title', '')), ''),
      coalesce((p_snapshot ->> 'is_official_conceptual')::boolean, true),
      coalesce(array(
        select jsonb_array_elements_text(coalesce(p_snapshot -> 'hidden_phrases', '[]'::jsonb))
      ), '{}'::text[]),
      p_snapshot ->> 'body',
      coalesce(p_snapshot -> 'emphasis', '[]'::jsonb),
      coalesce(array(
        select jsonb_array_elements_text(coalesce(p_snapshot -> 'node_ids', '[]'::jsonb))
      ), '{}'::text[]),
      coalesce((p_snapshot ->> 'position')::int, 0),
      coalesce(p_snapshot ->> 'status', 'published')::public.content_status,
      coalesce((p_snapshot ->> 'show_in_lesson')::boolean, true),
      coalesce((p_snapshot ->> 'show_in_memorize')::boolean, true),
      false
    )
    on conflict (id) do update set
      section_id = excluded.section_id,
      title = case when p_snapshot ? 'title' then excluded.title else public.memorization_summaries.title end,
      is_official_conceptual = case when p_snapshot ? 'is_official_conceptual' then excluded.is_official_conceptual else public.memorization_summaries.is_official_conceptual end,
      hidden_phrases = case when p_snapshot ? 'hidden_phrases' then excluded.hidden_phrases else public.memorization_summaries.hidden_phrases end,
      body = excluded.body,
      emphasis = case when p_snapshot ? 'emphasis' then excluded.emphasis else public.memorization_summaries.emphasis end,
      node_ids = case when p_snapshot ? 'node_ids' then excluded.node_ids else public.memorization_summaries.node_ids end,
      position = excluded.position,
      status = excluded.status,
      show_in_lesson = case when p_snapshot ? 'show_in_lesson' then excluded.show_in_lesson else public.memorization_summaries.show_in_lesson end,
      show_in_memorize = case when p_snapshot ? 'show_in_memorize' then excluded.show_in_memorize else public.memorization_summaries.show_in_memorize end,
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
      usage, primary_node_id, position, status, is_deleted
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
      coalesce(p_snapshot ->> 'status', 'published')::public.content_status,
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
      status = case when p_snapshot ? 'status' then excluded.status else public.religious_texts.status end,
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
      id, unit_id, title, body, keywords, position, status, is_deleted
    )
    values (
      v_id, p_unit_id, p_snapshot ->> 'title', p_snapshot ->> 'body',
      coalesce(array(
        select jsonb_array_elements_text(coalesce(p_snapshot -> 'keywords', '[]'::jsonb))
      ), '{}'::text[]),
      coalesce((p_snapshot ->> 'position')::int, 0),
      coalesce(p_snapshot ->> 'status', 'published')::public.content_status,
      false
    )
    on conflict (id) do update set
      title = excluded.title,
      body = excluded.body,
      keywords = case when p_snapshot ? 'keywords' then excluded.keywords else public.unit_rules.keywords end,
      position = excluded.position,
      status = case when p_snapshot ? 'status' then excluded.status else public.unit_rules.status end,
      is_deleted = false
    where public.unit_rules.unit_id = excluded.unit_id
    returning id, updated_at into v_written, v_updated_at;
  elsif p_table = 'unit_benefits' then
    insert into public.unit_benefits (
      id, unit_id, title, body, keywords, position, status, is_deleted
    )
    values (
      v_id, p_unit_id, p_snapshot ->> 'title', p_snapshot ->> 'body',
      coalesce(array(
        select jsonb_array_elements_text(coalesce(p_snapshot -> 'keywords', '[]'::jsonb))
      ), '{}'::text[]),
      coalesce((p_snapshot ->> 'position')::int, 0),
      coalesce(p_snapshot ->> 'status', 'published')::public.content_status,
      false
    )
    on conflict (id) do update set
      title = excluded.title,
      body = excluded.body,
      keywords = case when p_snapshot ? 'keywords' then excluded.keywords else public.unit_benefits.keywords end,
      position = excluded.position,
      status = case when p_snapshot ? 'status' then excluded.status else public.unit_benefits.status end,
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
      id, mindmap_id, parent_id, title, summary_content, memorization_id,
      node_ids, position, status, is_deleted
    )
    values (
      v_id,
      p_snapshot ->> 'mindmap_id',
      nullif(btrim(coalesce(p_snapshot ->> 'parent_id', '')), ''),
      p_snapshot ->> 'title',
      nullif(btrim(coalesce(p_snapshot ->> 'summary_content', '')), ''),
      nullif(btrim(coalesce(p_snapshot ->> 'memorization_id', '')), ''),
      coalesce(array(
        select jsonb_array_elements_text(coalesce(p_snapshot -> 'node_ids', '[]'::jsonb))
      ), '{}'::text[]),
      coalesce((p_snapshot ->> 'position')::int, 0),
      coalesce(p_snapshot ->> 'status', 'published')::public.content_status,
      false
    )
    on conflict (id) do update set
      parent_id = excluded.parent_id,
      title = excluded.title,
      summary_content = case when p_snapshot ? 'summary_content' then excluded.summary_content else public.mindmap_nodes.summary_content end,
      memorization_id = case when p_snapshot ? 'memorization_id' then excluded.memorization_id else public.mindmap_nodes.memorization_id end,
      node_ids = case when p_snapshot ? 'node_ids' then excluded.node_ids else public.mindmap_nodes.node_ids end,
      position = excluded.position,
      status = case when p_snapshot ? 'status' then excluded.status else public.mindmap_nodes.status end,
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

-- ---------------------------------------------------------------------------
-- 4. Update private.cms_save_content to pass/preserve status & placement flags
-- ---------------------------------------------------------------------------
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
  v_memorization_id text;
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
    select jsonb_build_object('status', status::text)
    into v_extra
    from public.unit_sections where id = p_id and unit_id = p_unit_id;
    v_snapshot := coalesce(v_extra, '{}'::jsonb) || jsonb_build_object(
      'id', p_id, 'unit_id', p_unit_id,
      'title', p_values ->> 'title', 'intro', p_values ->> 'intro',
      'position', coalesce((p_values ->> 'position')::int, 0),
      'is_deleted', false
    );
    if p_values ? 'status' then
      v_snapshot := v_snapshot || jsonb_build_object('status', coalesce(p_values ->> 'status', 'published'));
    end if;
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
    select jsonb_build_object(
      'emphasis', emphasis,
      'node_ids', to_jsonb(node_ids),
      'title', title,
      'is_official_conceptual', is_official_conceptual,
      'hidden_phrases', to_jsonb(hidden_phrases),
      'show_in_lesson', show_in_lesson,
      'show_in_memorize', show_in_memorize
    )
    into v_extra
    from public.memorization_summaries where id = p_id and unit_id = p_unit_id;
    v_snapshot := coalesce(v_extra, '{}'::jsonb) || jsonb_build_object(
      'id', p_id, 'unit_id', p_unit_id,
      'body', p_values ->> 'body',
      'section_id', v_section_id,
      'position', coalesce((p_values ->> 'position')::int, 0),
      'status', coalesce(p_values ->> 'status', 'published'),
      'is_deleted', false
    );
    if p_values ? 'title' then
      v_snapshot := v_snapshot || jsonb_build_object('title', p_values ->> 'title');
    end if;
    if p_values ? 'isOfficialConceptual' then
      v_snapshot := v_snapshot || jsonb_build_object(
        'is_official_conceptual', coalesce((p_values ->> 'isOfficialConceptual')::boolean, true)
      );
    end if;
    if p_values ? 'showInLesson' then
      v_snapshot := v_snapshot || jsonb_build_object(
        'show_in_lesson', coalesce((p_values ->> 'showInLesson')::boolean, true)
      );
    end if;
    if p_values ? 'showInMemorize' then
      v_snapshot := v_snapshot || jsonb_build_object(
        'show_in_memorize', coalesce((p_values ->> 'showInMemorize')::boolean, true)
      );
    end if;
    if jsonb_typeof(p_values -> 'hiddenPhrases') = 'array' then
      v_snapshot := v_snapshot || jsonb_build_object('hidden_phrases', p_values -> 'hiddenPhrases');
    end if;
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
    select jsonb_build_object(
      'usage', to_jsonb(usage),
      'primary_node_id', primary_node_id,
      'status', status::text
    )
    into v_extra
    from public.religious_texts where id = p_id and unit_id = p_unit_id;
    v_snapshot := coalesce(v_extra, '{}'::jsonb) || jsonb_build_object(
      'id', p_id, 'unit_id', p_unit_id,
      'kind', p_values ->> 'kind', 'body', p_values ->> 'body',
      'reference', p_values ->> 'reference',
      'surah', p_values ->> 'surah', 'ayah', p_values ->> 'ayah',
      'source_kind', coalesce(nullif(p_values ->> 'sourceKind', ''), p_values ->> 'kind'),
      'position', coalesce((p_values ->> 'position')::int, 0),
      'is_deleted', false
    );
    if p_values ? 'status' then
      v_snapshot := v_snapshot || jsonb_build_object('status', coalesce(p_values ->> 'status', 'published'));
    end if;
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
    select jsonb_build_object('keywords', to_jsonb(keywords), 'status', status::text)
    into v_extra
    from public.unit_rules where id = p_id and unit_id = p_unit_id;
    v_snapshot := coalesce(v_extra, '{}'::jsonb) || jsonb_build_object(
      'id', p_id, 'unit_id', p_unit_id,
      'title', p_values ->> 'title', 'body', p_values ->> 'body',
      'position', coalesce((p_values ->> 'position')::int, 0),
      'is_deleted', false
    );
    if p_values ? 'status' then
      v_snapshot := v_snapshot || jsonb_build_object('status', coalesce(p_values ->> 'status', 'published'));
    end if;
  elsif p_entity = 'benefit' then
    v_table := 'unit_benefits';
    perform private.cms_check_concurrency(v_table, p_id, p_is_new, p_expected_updated_at);
    select jsonb_build_object('keywords', to_jsonb(keywords), 'status', status::text)
    into v_extra
    from public.unit_benefits where id = p_id and unit_id = p_unit_id;
    v_snapshot := coalesce(v_extra, '{}'::jsonb) || jsonb_build_object(
      'id', p_id, 'unit_id', p_unit_id,
      'title', p_values ->> 'title', 'body', p_values ->> 'body',
      'position', coalesce((p_values ->> 'position')::int, 0),
      'is_deleted', false
    );
    if p_values ? 'status' then
      v_snapshot := v_snapshot || jsonb_build_object('status', coalesce(p_values ->> 'status', 'published'));
    end if;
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
    v_memorization_id := nullif(btrim(coalesce(p_values ->> 'memorizationId', '')), '');
    if v_memorization_id is not null and not exists (
      select 1 from public.memorization_summaries ms
      where ms.id = v_memorization_id and ms.unit_id = p_unit_id and not ms.is_deleted
    ) then
      raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
    end if;
    select jsonb_build_object(
      'node_ids', to_jsonb(node_ids),
      'summary_content', summary_content,
      'memorization_id', memorization_id,
      'status', status::text
    )
    into v_extra
    from public.mindmap_nodes where id = p_id and mindmap_id = v_map_id;
    v_snapshot := coalesce(v_extra, '{}'::jsonb) || jsonb_build_object(
      'id', p_id, 'mindmap_id', v_map_id, 'parent_id', v_parent_id,
      'title', p_values ->> 'title',
      'position', coalesce((p_values ->> 'position')::int, 0),
      'is_deleted', false
    );
    if p_values ? 'summaryContent' then
      v_snapshot := v_snapshot || jsonb_build_object('summary_content', p_values ->> 'summaryContent');
    end if;
    if p_values ? 'memorizationId' then
      v_snapshot := v_snapshot || jsonb_build_object('memorization_id', v_memorization_id);
    end if;
    if p_values ? 'status' then
      v_snapshot := v_snapshot || jsonb_build_object('status', coalesce(p_values ->> 'status', 'published'));
    end if;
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

-- ---------------------------------------------------------------------------
-- 5. Atomic visibility toggle RPC (`public.cms_set_item_visibility`)
-- ---------------------------------------------------------------------------
create or replace function private.cms_set_item_visibility(
  p_entity text,
  p_id text,
  p_scope text default 'default',
  p_visible boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_cms_admin();
  v_table text;
  v_unit_id text;
  v_existing jsonb;
  v_snapshot jsonb;
  v_status public.content_status;
  v_practice record;
  v_practice_key record;
  v_choice_count int := 0;
  v_updated_at timestamptz;
  v_show_in_lesson boolean := null;
  v_show_in_memorize boolean := null;
begin
  if p_id is null or length(btrim(p_id)) < 2 then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;
  if p_scope not in ('default', 'lesson', 'memorize') then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;

  case p_entity
    when 'section' then v_table := 'unit_sections';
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
    else
      raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end case;

  execute format(
    'select to_jsonb(t) from public.%I t where t.id = $1 and not t.is_deleted',
    v_table
  ) into v_existing using p_id;

  if v_existing is null then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;

  if v_table = 'mindmap_nodes' then
    select m.unit_id into v_unit_id
    from public.mindmaps m
    where m.id = v_existing ->> 'mindmap_id' and not m.is_deleted;
  else
    v_unit_id := v_existing ->> 'unit_id';
  end if;

  if v_unit_id is null then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;

  if p_entity = 'memorization' and p_scope = 'lesson' then
    update public.memorization_summaries
    set show_in_lesson = coalesce(p_visible, true),
        updated_at = now()
    where id = p_id and not is_deleted
    returning updated_at, status, show_in_lesson, show_in_memorize
    into v_updated_at, v_status, v_show_in_lesson, v_show_in_memorize;
  elsif p_entity = 'memorization' and p_scope = 'memorize' then
    update public.memorization_summaries
    set show_in_memorize = coalesce(p_visible, true),
        updated_at = now()
    where id = p_id and not is_deleted
    returning updated_at, status, show_in_lesson, show_in_memorize
    into v_updated_at, v_status, v_show_in_lesson, v_show_in_memorize;
  else
    v_status := case when coalesce(p_visible, true) then 'published'::public.content_status
      else 'archived'::public.content_status end;

    if v_status = 'published' and p_entity = 'practice' then
      select id, selection_mode, interaction_data
      into v_practice
      from public.practice_items
      where id = p_id and not is_deleted;

      select practice_id, correct_choice_ids, model_answer, answer_spec
      into v_practice_key
      from public.practice_answer_keys
      where practice_id = p_id;

      if v_practice_key.practice_id is null then
        raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
      end if;

      if v_practice.selection_mode in ('open', 'fill_blank') then
        if nullif(btrim(coalesce(v_practice_key.model_answer, '')), '') is null then
          raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
        end if;
      elsif v_practice.selection_mode in ('word_bank', 'categorization', 'matching') then
        if not private.is_valid_interactive_practice(
          v_practice.selection_mode, v_practice.interaction_data, v_practice_key.answer_spec
        ) then
          raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
        end if;
      else
        select count(*) into v_choice_count
        from public.practice_choices
        where practice_id = p_id;
        if v_choice_count < 2
           or cardinality(coalesce(v_practice_key.correct_choice_ids, '{}'::text[])) = 0
           or (
             v_practice.selection_mode in ('single', 'true_false')
             and cardinality(coalesce(v_practice_key.correct_choice_ids, '{}'::text[])) <> 1
           ) then
          raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
        end if;
      end if;
    elsif v_status = 'published' and p_entity = 'exam_question' then
      if not exists (
        select 1 from public.exam_sub_questions sq
        where sq.question_id = p_id and not sq.is_deleted
      ) or exists (
        select 1
        from public.exam_sub_questions sq
        left join public.exam_model_answers ma on ma.sub_question_id = sq.id
        where sq.question_id = p_id and not sq.is_deleted
          and nullif(btrim(coalesce(ma.model_answer, '')), '') is null
      ) then
        raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
      end if;
    end if;

    execute format(
      'update public.%I set status = $1, updated_at = now() where id = $2 and not is_deleted returning updated_at',
      v_table
    ) into v_updated_at using v_status, p_id;

    if p_entity = 'memorization' then
      select show_in_lesson, show_in_memorize
      into v_show_in_lesson, v_show_in_memorize
      from public.memorization_summaries
      where id = p_id;
    end if;
  end if;

  if v_updated_at is null then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;

  if v_table = 'practice_items' then
    v_snapshot := private.cms_practice_snapshot(p_id);
  elsif v_table = 'exam_questions' then
    v_snapshot := private.cms_exam_snapshot(p_id);
  else
    execute format(
      'select to_jsonb(t) from public.%I t where t.id = $1',
      v_table
    ) into v_snapshot using p_id;
  end if;

  perform private.cms_record_revision(
    v_actor, v_unit_id, v_table, p_id, 'update', v_snapshot
  );

  return jsonb_build_object(
    'ok', true,
    'id', p_id,
    'updated_at', v_updated_at,
    'status', v_status::text,
    'show_in_lesson', v_show_in_lesson,
    'show_in_memorize', v_show_in_memorize
  );
end;
$$;
revoke all on function private.cms_set_item_visibility(text, text, text, boolean) from public;
grant execute on function private.cms_set_item_visibility(text, text, text, boolean) to authenticated;

create or replace function public.cms_set_item_visibility(
  p_entity text,
  p_id text,
  p_scope text default 'default',
  p_visible boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  return private.cms_set_item_visibility(p_entity, p_id, p_scope, p_visible);
end;
$$;
revoke all on function public.cms_set_item_visibility(text, text, text, boolean) from public, anon;
grant execute on function public.cms_set_item_visibility(text, text, text, boolean) to authenticated;
