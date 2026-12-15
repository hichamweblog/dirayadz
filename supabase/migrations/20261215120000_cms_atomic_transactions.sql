-- Diraya — atomic CMS composite saves, restores, publishing, and audit.
-- Every multi-write edit runs in one transaction with an admin + AAL2 guard.

-- ---------------------------------------------------------------------------
-- Guards & shared helpers
-- ---------------------------------------------------------------------------
create or replace function private.require_cms_admin()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.admin_roles
    where user_id = v_uid and role in ('owner', 'admin')
  ) then
    raise exception 'ADMIN_REQUIRED' using errcode = '42501';
  end if;
  if exists (
    select 1 from public.profiles where id = v_uid and is_suspended
  ) then
    raise exception 'ACCOUNT_SUSPENDED' using errcode = '42501';
  end if;
  if not private.has_aal2() then
    raise exception 'ADMIN_AAL2_REQUIRED' using errcode = '42501';
  end if;
  return v_uid;
end;
$$;
revoke all on function private.require_cms_admin() from public;
grant execute on function private.require_cms_admin() to authenticated, service_role;

create or replace function private.cms_record_revision(
  p_actor uuid,
  p_unit_id text,
  p_table text,
  p_entity_id text,
  p_action text,
  p_snapshot jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_action not in ('create', 'update', 'delete', 'restore') then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;
  insert into public.content_revisions (
    unit_id, entity_table, entity_id, action, snapshot, created_by
  )
  values (
    p_unit_id, p_table, p_entity_id, p_action, p_snapshot, p_actor
  );
  insert into public.admin_audit_logs (
    actor_id, action, entity_table, entity_id, metadata
  )
  values (
    p_actor,
    'content.' || p_action,
    p_table,
    p_entity_id,
    jsonb_build_object('revision_action', p_action)
  );
end;
$$;
revoke all on function private.cms_record_revision(uuid, text, text, text, text, jsonb) from public;
grant execute on function private.cms_record_revision(uuid, text, text, text, text, jsonb)
  to authenticated, service_role;

create or replace function private.cms_assert_unit(p_unit_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.units where id = p_unit_id and not is_deleted
  ) then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;
end;
$$;
revoke all on function private.cms_assert_unit(text) from public;
grant execute on function private.cms_assert_unit(text) to authenticated, service_role;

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
    'units', 'unit_sections', 'lesson_blocks', 'memorization_summaries', 'flashcards',
    'practice_items', 'exam_questions', 'religious_texts', 'content_tables',
    'distinction_tables', 'unit_rules', 'unit_benefits', 'mindmap_nodes', 'mindmaps'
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

create or replace function private.cms_assert_unit_refs(
  p_unit_id text,
  p_section_id text default null,
  p_text_id text default null,
  p_node_ids text[] default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_section_id text := nullif(btrim(coalesce(p_section_id, '')), '');
  v_text_id text := nullif(btrim(coalesce(p_text_id, '')), '');
begin
  if v_section_id is not null and not exists (
    select 1 from public.unit_sections s
    where s.id = v_section_id and s.unit_id = p_unit_id and not s.is_deleted
  ) then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;

  if v_text_id is not null and not exists (
    select 1 from public.religious_texts t
    where t.id = v_text_id and t.unit_id = p_unit_id and not t.is_deleted
  ) then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;

  if p_node_ids is not null and cardinality(p_node_ids) > 0 and exists (
    select 1 from unnest(p_node_ids) as ref(node_id)
    where not exists (
      select 1 from public.knowledge_nodes kn
      where kn.id = ref.node_id and kn.unit_id = p_unit_id and not kn.is_deleted
    )
  ) then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;
end;
$$;
revoke all on function private.cms_assert_unit_refs(text, text, text, text[]) from public;
grant execute on function private.cms_assert_unit_refs(text, text, text, text[])
  to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Generic row writer (simple content tables + mindmaps)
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
  elsif p_table = 'lesson_blocks' then
    insert into public.lesson_blocks (
      id, unit_id, section_id, kind, body, emphasis, node_ids, position, status, is_deleted
    )
    values (
      v_id, p_unit_id, nullif(btrim(coalesce(p_snapshot ->> 'section_id', '')), ''),
      coalesce(p_snapshot ->> 'kind', 'narrative')::public.lesson_block_kind,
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
      kind = excluded.kind,
      body = excluded.body,
      emphasis = case when p_snapshot ? 'emphasis' then excluded.emphasis else public.lesson_blocks.emphasis end,
      node_ids = case when p_snapshot ? 'node_ids' then excluded.node_ids else public.lesson_blocks.node_ids end,
      position = excluded.position,
      status = excluded.status,
      is_deleted = false
    where public.lesson_blocks.unit_id = excluded.unit_id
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

-- ---------------------------------------------------------------------------
-- Composite snapshot builders (for delete & legacy restore)
-- ---------------------------------------------------------------------------
create or replace function private.cms_practice_snapshot(p_id text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_item public.practice_items%rowtype;
  v_key public.practice_answer_keys%rowtype;
  v_has_key boolean := false;
  v_choices jsonb := '[]'::jsonb;
begin
  select * into v_item from public.practice_items where id = p_id;
  if not found then
    return null;
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object('id', c.choice_id, 'body', c.body)
      order by c.position
    ),
    '[]'::jsonb
  )
  into v_choices
  from public.practice_choices c
  where c.practice_id = p_id;

  select * into v_key from public.practice_answer_keys where practice_id = p_id;
  v_has_key := found;

  return jsonb_build_object(
    'id', v_item.id,
    'unit_id', v_item.unit_id,
    'kind', v_item.kind::text,
    'prompt', v_item.prompt,
    'skill', v_item.skill,
    'difficulty', v_item.difficulty,
    'selectionMode', v_item.selection_mode,
    'choices', v_choices,
    'correctChoiceIds', case when v_has_key then to_jsonb(v_key.correct_choice_ids) else '[]'::jsonb end,
    'modelAnswer', case when v_has_key then coalesce(v_key.model_answer, '') else '' end,
    'selfCheckCriteria', case when v_has_key then to_jsonb(v_key.self_check_criteria) else '[]'::jsonb end,
    'explanation', case when v_has_key then coalesce(v_key.explanation, '') else '' end,
    'primaryNodeId', v_item.primary_node_id,
    'secondaryNodeIds', to_jsonb(v_item.secondary_node_ids),
    'textId', v_item.text_id,
    'countsForMastery', v_item.counts_for_mastery,
    'source', v_item.source,
    'position', v_item.position,
    'status', v_item.status::text
  );
end;
$$;
revoke all on function private.cms_practice_snapshot(text) from public;
grant execute on function private.cms_practice_snapshot(text) to authenticated, service_role;

create or replace function private.cms_exam_snapshot(p_id text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_q public.exam_questions%rowtype;
  v_subs jsonb := '[]'::jsonb;
begin
  select * into v_q from public.exam_questions where id = p_id;
  if not found then
    return null;
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', sq.id,
        'label', sq.label,
        'prompt', sq.prompt,
        'commandVerb', sq.command_verb,
        'nodeIds', to_jsonb(sq.node_ids),
        'modelAnswer', coalesce(ma.model_answer, ''),
        'criteria', to_jsonb(coalesce(ma.self_check_criteria, '{}'::text[])),
        'position', sq.position
      )
      order by sq.position
    ),
    '[]'::jsonb
  )
  into v_subs
  from public.exam_sub_questions sq
  left join public.exam_model_answers ma on ma.sub_question_id = sq.id
  where sq.question_id = p_id and not sq.is_deleted;

  return jsonb_build_object(
    'id', v_q.id,
    'unit_id', v_q.unit_id,
    'kind', v_q.kind::text,
    'year', v_q.year,
    'topic', v_q.topic,
    'passage', v_q.passage,
    'prompt', v_q.prompt,
    'methodologyTip', v_q.methodology_tip,
    'textId', v_q.text_id,
    'source', v_q.source,
    'position', v_q.position,
    'status', v_q.status::text,
    'subQuestions', v_subs
  );
end;
$$;
revoke all on function private.cms_exam_snapshot(text) from public;
grant execute on function private.cms_exam_snapshot(text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Practice item composite writer (item + choices + answer key)
-- ---------------------------------------------------------------------------
create or replace function private.cms_write_practice(
  p_unit_id text,
  p_id text,
  p_values jsonb,
  p_enforce_active_refs boolean default true
)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_written text;
  v_updated_at timestamptz;
  v_mode text := coalesce(p_values ->> 'selectionMode', 'single');
  v_status text := coalesce(p_values ->> 'status', 'published');
  v_primary_node text := nullif(btrim(coalesce(p_values ->> 'primaryNodeId', '')), '');
  v_secondary_nodes text[] := coalesce(array(
    select nullif(btrim(x), '')
    from jsonb_array_elements_text(coalesce(p_values -> 'secondaryNodeIds', '[]'::jsonb)) as x
    where nullif(btrim(x), '') is not null
  ), '{}'::text[]);
  v_text_id text := nullif(btrim(coalesce(p_values ->> 'textId', '')), '');
  v_correct text[] := '{}'::text[];
  v_has_key boolean := false;
  v_model_answer text := nullif(btrim(coalesce(p_values ->> 'modelAnswer', '')), '');
  v_choice_count int := 0;
  v_distinct_choice_count int := 0;
begin
  if v_mode not in ('single', 'multiple', 'open') or v_status not in ('draft', 'published', 'archived') then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;

  if p_enforce_active_refs then
    perform private.cms_assert_unit_refs(
      p_unit_id,
      null,
      v_text_id,
      case when v_primary_node is not null then array[v_primary_node] || v_secondary_nodes else v_secondary_nodes end
    );
  end if;

  insert into public.practice_items (
    id, unit_id, kind, prompt, skill, difficulty, selection_mode,
    primary_node_id, secondary_node_ids, text_id, counts_for_mastery,
    source, position, status, is_deleted
  )
  values (
    p_id,
    p_unit_id,
    coalesce(p_values ->> 'kind', 'practice')::public.practice_kind,
    p_values ->> 'prompt',
    nullif(btrim(coalesce(p_values ->> 'skill', '')), ''),
    coalesce((p_values ->> 'difficulty')::int, 2),
    v_mode,
    v_primary_node,
    v_secondary_nodes,
    v_text_id,
    coalesce((p_values ->> 'countsForMastery')::boolean, true),
    nullif(btrim(coalesce(p_values ->> 'source', '')), ''),
    coalesce((p_values ->> 'position')::int, 0),
    v_status::public.content_status,
    false
  )
  on conflict (id) do update set
    kind = excluded.kind,
    prompt = excluded.prompt,
    skill = excluded.skill,
    difficulty = excluded.difficulty,
    selection_mode = excluded.selection_mode,
    primary_node_id = excluded.primary_node_id,
    secondary_node_ids = excluded.secondary_node_ids,
    text_id = excluded.text_id,
    counts_for_mastery = excluded.counts_for_mastery,
    source = excluded.source,
    position = excluded.position,
    status = excluded.status,
    is_deleted = false
  where public.practice_items.unit_id = excluded.unit_id
  returning id, updated_at into v_written, v_updated_at;

  if v_written is null then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;

  delete from public.practice_choices where practice_id = p_id;

  if v_mode <> 'open' then
    insert into public.practice_choices (practice_id, choice_id, body, position)
    select
      p_id,
      choice.value ->> 'id',
      choice.value ->> 'body',
      (choice.ord - 1)::int
    from jsonb_array_elements(coalesce(p_values -> 'choices', '[]'::jsonb))
      with ordinality as choice(value, ord);
  end if;

  if v_mode = 'open' then
    if v_status = 'published' and v_model_answer is null then
      raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
    end if;
    v_has_key := v_model_answer is not null;
  else
    select count(*), count(distinct choice_id)
    into v_choice_count, v_distinct_choice_count
    from public.practice_choices
    where practice_id = p_id;

    if v_choice_count <> v_distinct_choice_count then
      raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
    end if;

    v_correct := coalesce(array(
      select jsonb_array_elements_text(coalesce(p_values -> 'correctChoiceIds', '[]'::jsonb))
    ), '{}'::text[]);

    if v_status = 'published' then
      if v_choice_count < 2 or cardinality(v_correct) = 0 then
        raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
      end if;
      if v_mode = 'single' and cardinality(v_correct) <> 1 then
        raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
      end if;
      if exists (
        select 1 from unnest(v_correct) as selected(choice_id)
        where not exists (
          select 1 from public.practice_choices c
          where c.practice_id = p_id and c.choice_id = selected.choice_id
        )
      ) then
        raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
      end if;
    end if;

    v_has_key := cardinality(v_correct) > 0 and not exists (
      select 1 from unnest(v_correct) as selected(choice_id)
      where not exists (
        select 1 from public.practice_choices c
        where c.practice_id = p_id and c.choice_id = selected.choice_id
      )
    );
  end if;

  if v_has_key then
    insert into public.practice_answer_keys (
      practice_id, correct_choice_ids, model_answer, self_check_criteria,
      explanation, updated_at
    )
    values (
      p_id,
      v_correct,
      v_model_answer,
      coalesce(array(
        select jsonb_array_elements_text(coalesce(p_values -> 'selfCheckCriteria', '[]'::jsonb))
      ), '{}'::text[]),
      coalesce(p_values ->> 'explanation', ''),
      now()
    )
    on conflict (practice_id) do update set
      correct_choice_ids = excluded.correct_choice_ids,
      model_answer = excluded.model_answer,
      self_check_criteria = excluded.self_check_criteria,
      explanation = excluded.explanation,
      updated_at = now();
  else
    delete from public.practice_answer_keys where practice_id = p_id;
  end if;

  return v_updated_at;
end;
$$;
revoke all on function private.cms_write_practice(text, text, jsonb, boolean) from public;
grant execute on function private.cms_write_practice(text, text, jsonb, boolean)
  to authenticated, service_role;

create or replace function public.cms_save_practice(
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
  v_snapshot jsonb;
  v_updated_at timestamptz;
begin
  perform private.cms_assert_unit(p_unit_id);
  if p_id is null or length(btrim(p_id)) < 2 then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;
  perform private.cms_check_concurrency('practice_items', p_id, p_is_new, p_expected_updated_at);
  v_updated_at := private.cms_write_practice(p_unit_id, p_id, p_values, true);
  v_snapshot := p_values || jsonb_build_object('id', p_id);
  perform private.cms_record_revision(
    v_actor,
    p_unit_id,
    'practice_items',
    p_id,
    case when coalesce(p_is_new, false) then 'create' else 'update' end,
    v_snapshot
  );
  return jsonb_build_object('id', p_id, 'updated_at', v_updated_at);
end;
$$;
revoke all on function public.cms_save_practice(text, text, boolean, jsonb, timestamptz) from public, anon;
grant execute on function public.cms_save_practice(text, text, boolean, jsonb, timestamptz) to authenticated;

-- ---------------------------------------------------------------------------
-- Exam question composite writer (question + sub-questions + model answers)
-- ---------------------------------------------------------------------------
create or replace function private.cms_write_exam(
  p_unit_id text,
  p_id text,
  p_values jsonb,
  p_enforce_active_refs boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_written text;
  v_updated_at timestamptz;
  v_status text := coalesce(p_values ->> 'status', 'draft');
  v_text_id text := nullif(btrim(coalesce(p_values ->> 'textId', '')), '');
  v_all_ids text[] := '{}'::text[];
  v_active_ids text[] := '{}'::text[];
  v_kept_ids text[] := '{}'::text[];
  v_resolved jsonb := '[]'::jsonb;
  v_seq int := 0;
  v_sub jsonb;
  v_sub_ord bigint;
  v_sub_id text;
  v_sub_written text;
  v_sub_nodes text[];
  v_answer text;
  v_removed text[];
begin
  if v_status not in ('draft', 'published', 'archived') then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;

  if jsonb_typeof(coalesce(p_values -> 'subQuestions', '[]'::jsonb)) <> 'array'
     or jsonb_array_length(coalesce(p_values -> 'subQuestions', '[]'::jsonb)) = 0 then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;

  if p_enforce_active_refs then
    select coalesce(array_agg(n), '{}'::text[])
    into v_sub_nodes
    from (
      select jsonb_array_elements_text(coalesce(sq.value -> 'nodeIds', '[]'::jsonb)) as n
      from jsonb_array_elements(coalesce(p_values -> 'subQuestions', '[]'::jsonb)) as sq(value)
    ) as sub_nodes
    where nullif(btrim(n), '') is not null;

    perform private.cms_assert_unit_refs(p_unit_id, null, v_text_id, v_sub_nodes);
  end if;

  insert into public.exam_questions (
    id, unit_id, kind, year, topic, passage, prompt, methodology_tip,
    text_id, source, position, status, is_deleted
  )
  values (
    p_id,
    p_unit_id,
    coalesce(p_values ->> 'kind', 'suggested')::public.exam_question_kind,
    nullif(p_values ->> 'year', '')::int,
    nullif(btrim(coalesce(p_values ->> 'topic', '')), ''),
    nullif(btrim(coalesce(p_values ->> 'passage', '')), ''),
    p_values ->> 'prompt',
    nullif(btrim(coalesce(p_values ->> 'methodologyTip', '')), ''),
    v_text_id,
    nullif(btrim(coalesce(p_values ->> 'source', '')), ''),
    coalesce((p_values ->> 'position')::int, 0),
    v_status::public.content_status,
    false
  )
  on conflict (id) do update set
    kind = excluded.kind,
    year = excluded.year,
    topic = excluded.topic,
    passage = excluded.passage,
    prompt = excluded.prompt,
    methodology_tip = excluded.methodology_tip,
    text_id = excluded.text_id,
    source = excluded.source,
    position = excluded.position,
    status = excluded.status,
    is_deleted = false
  where public.exam_questions.unit_id = excluded.unit_id
  returning id, updated_at into v_written, v_updated_at;

  if v_written is null then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;

  select
    coalesce(array_agg(id order by position), '{}'::text[]),
    coalesce(array_agg(id order by position) filter (where not is_deleted), '{}'::text[])
  into v_all_ids, v_active_ids
  from public.exam_sub_questions
  where question_id = p_id;

  v_seq := coalesce(array_length(v_all_ids, 1), 0);

  for v_sub, v_sub_ord in
    select value, ord
    from jsonb_array_elements(coalesce(p_values -> 'subQuestions', '[]'::jsonb))
      with ordinality as item(value, ord)
    order by ord
  loop
    v_sub_id := nullif(btrim(coalesce(v_sub ->> 'id', '')), '');
    if v_sub_id is null or not (v_sub_id = any(v_all_ids)) then
      loop
        v_seq := v_seq + 1;
        v_sub_id := p_id || '-S' || lpad(v_seq::text, 2, '0');
        exit when not exists (select 1 from public.exam_sub_questions esq where esq.id = v_sub_id)
          and not (v_sub_id = any(v_kept_ids));
      end loop;
    end if;
    v_kept_ids := array_append(v_kept_ids, v_sub_id);

    v_answer := coalesce(v_sub ->> 'modelAnswer', '');
    if v_status = 'published' and btrim(v_answer) = '' then
      raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
    end if;

    v_sub_written := null;
    if v_sub ? 'nodeIds' then
      insert into public.exam_sub_questions (
        id, question_id, label, prompt, command_verb, node_ids, position, is_deleted
      )
      values (
        v_sub_id,
        p_id,
        v_sub ->> 'label',
        v_sub ->> 'prompt',
        v_sub ->> 'commandVerb',
        coalesce(array(
          select jsonb_array_elements_text(coalesce(v_sub -> 'nodeIds', '[]'::jsonb))
        ), '{}'::text[]),
        (v_sub_ord - 1)::int,
        false
      )
      on conflict (id) do update set
        label = excluded.label,
        prompt = excluded.prompt,
        command_verb = excluded.command_verb,
        node_ids = excluded.node_ids,
        position = excluded.position,
        is_deleted = false
      where public.exam_sub_questions.question_id = excluded.question_id
      returning id into v_sub_written;
    else
      insert into public.exam_sub_questions (
        id, question_id, label, prompt, command_verb, position, is_deleted
      )
      values (
        v_sub_id,
        p_id,
        v_sub ->> 'label',
        v_sub ->> 'prompt',
        v_sub ->> 'commandVerb',
        (v_sub_ord - 1)::int,
        false
      )
      on conflict (id) do update set
        label = excluded.label,
        prompt = excluded.prompt,
        command_verb = excluded.command_verb,
        position = excluded.position,
        is_deleted = false
      where public.exam_sub_questions.question_id = excluded.question_id
      returning id into v_sub_written;
    end if;

    if v_sub_written is null then
      raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
    end if;

    if btrim(v_answer) <> '' then
      insert into public.exam_model_answers (
        sub_question_id, model_answer, self_check_criteria, updated_at
      )
      values (
        v_sub_id,
        v_answer,
        coalesce(array(
          select jsonb_array_elements_text(coalesce(v_sub -> 'criteria', '[]'::jsonb))
        ), '{}'::text[]),
        now()
      )
      on conflict (sub_question_id) do update set
        model_answer = excluded.model_answer,
        self_check_criteria = excluded.self_check_criteria,
        updated_at = now();
    else
      delete from public.exam_model_answers where sub_question_id = v_sub_id;
    end if;

    v_resolved := v_resolved || jsonb_build_array(
      v_sub || jsonb_build_object('id', v_sub_id)
    );
  end loop;

  select coalesce(array_agg(id), '{}'::text[])
  into v_removed
  from unnest(v_active_ids) as existing(id)
  where not (id = any(v_kept_ids));

  if cardinality(v_removed) > 0 then
    update public.exam_sub_questions
    set is_deleted = true
    where id = any(v_removed);
  end if;

  return jsonb_build_object(
    'snapshot', p_values || jsonb_build_object('id', p_id, 'subQuestions', v_resolved),
    'updated_at', v_updated_at
  );
end;
$$;
revoke all on function private.cms_write_exam(text, text, jsonb, boolean) from public;
grant execute on function private.cms_write_exam(text, text, jsonb, boolean)
  to authenticated, service_role;

create or replace function public.cms_save_exam(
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
  v_result jsonb;
  v_snapshot jsonb;
begin
  perform private.cms_assert_unit(p_unit_id);
  if p_id is null or length(btrim(p_id)) < 2 then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;
  perform private.cms_check_concurrency('exam_questions', p_id, p_is_new, p_expected_updated_at);
  v_result := private.cms_write_exam(p_unit_id, p_id, p_values, true);
  v_snapshot := v_result -> 'snapshot';
  perform private.cms_record_revision(
    v_actor,
    p_unit_id,
    'exam_questions',
    p_id,
    case when coalesce(p_is_new, false) then 'create' else 'update' end,
    v_snapshot
  );
  return jsonb_build_object('id', p_id, 'updated_at', v_result -> 'updated_at');
end;
$$;
revoke all on function public.cms_save_exam(text, text, boolean, jsonb, timestamptz) from public, anon;
grant execute on function public.cms_save_exam(text, text, boolean, jsonb, timestamptz) to authenticated;

-- ---------------------------------------------------------------------------
-- Single-table CMS saves (validated + Zod-parsed values arrive as JSON)
-- ---------------------------------------------------------------------------
create or replace function public.cms_save_content(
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
  elsif p_entity = 'lesson_block' then
    v_table := 'lesson_blocks';
    perform private.cms_check_concurrency(v_table, p_id, p_is_new, p_expected_updated_at);
    v_section_id := nullif(btrim(coalesce(p_values ->> 'sectionId', '')), '');
    perform private.cms_assert_unit_refs(p_unit_id, v_section_id, null, null);
    select jsonb_build_object('emphasis', emphasis, 'node_ids', to_jsonb(node_ids))
    into v_extra
    from public.lesson_blocks where id = p_id and unit_id = p_unit_id;
    v_snapshot := jsonb_build_object(
      'id', p_id, 'unit_id', p_unit_id,
      'kind', coalesce(p_values ->> 'kind', 'narrative'),
      'section_id', v_section_id,
      'body', p_values ->> 'body',
      'position', coalesce((p_values ->> 'position')::int, 0),
      'status', coalesce(p_values ->> 'status', 'published'),
      'is_deleted', false
    ) || coalesce(v_extra, '{}'::jsonb);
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
revoke all on function public.cms_save_content(text, text, text, boolean, jsonb, timestamptz) from public, anon;
grant execute on function public.cms_save_content(text, text, text, boolean, jsonb, timestamptz) to authenticated;

create or replace function public.cms_save_mindmap_meta(
  p_unit_id text,
  p_title text,
  p_root_title text,
  p_map_type text,
  p_expected_updated_at timestamptz default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_cms_admin();
  v_id text;
  v_updated_at timestamptz;
  v_alignment text;
  v_snapshot jsonb;
begin
  perform private.cms_assert_unit(p_unit_id);
  v_id := p_unit_id || '-MINDMAP';
  if p_expected_updated_at is not null then
    perform private.cms_check_concurrency('mindmaps', v_id, false, p_expected_updated_at);
  end if;

  insert into public.mindmaps (id, unit_id, title, root_title, map_type, is_deleted)
  values (v_id, p_unit_id, p_title, p_root_title, p_map_type, false)
  on conflict (id) do update set
    title = excluded.title,
    root_title = excluded.root_title,
    map_type = excluded.map_type,
    is_deleted = false
  where public.mindmaps.unit_id = excluded.unit_id
  returning id, updated_at, official_alignment into v_id, v_updated_at, v_alignment;

  if v_id is null then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;

  v_snapshot := jsonb_build_object(
    'id', v_id,
    'unit_id', p_unit_id,
    'title', p_title,
    'root_title', p_root_title,
    'map_type', p_map_type,
    'official_alignment', v_alignment,
    'is_deleted', false
  );
  perform private.cms_record_revision(
    v_actor, p_unit_id, 'mindmaps', v_id, 'update', v_snapshot
  );
  return jsonb_build_object('id', v_id, 'updated_at', v_updated_at);
end;
$$;
revoke all on function public.cms_save_mindmap_meta(text, text, text, text, timestamptz) from public, anon;
grant execute on function public.cms_save_mindmap_meta(text, text, text, text, timestamptz) to authenticated;

create or replace function public.cms_delete_content(
  p_entity text,
  p_id text
)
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

  execute format(
    'update public.%I set is_deleted = true where id = $1', v_table
  ) using p_id;

  perform private.cms_record_revision(
    v_actor, v_unit_id, v_table, p_id, 'delete', v_existing
  );
  return jsonb_build_object('ok', true);
end;
$$;
revoke all on function public.cms_delete_content(text, text) from public, anon;
grant execute on function public.cms_delete_content(text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Restore a revision atomically (content + child rows + new revision + audit)
-- ---------------------------------------------------------------------------
create or replace function public.cms_restore_revision(p_revision_id uuid)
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
    'unit_sections', 'lesson_blocks', 'memorization_summaries', 'flashcards',
    'practice_items', 'exam_questions', 'religious_texts', 'content_tables',
    'distinction_tables', 'unit_rules', 'unit_benefits', 'mindmap_nodes', 'mindmaps'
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
  else
    perform private.cms_write_generic_row(
      v_rev.entity_table, v_rev.unit_id, v_snapshot
    );
    v_new_snapshot := v_snapshot;
  end if;

  perform private.cms_record_revision(
    v_actor, v_rev.unit_id, v_rev.entity_table, v_rev.entity_id, 'restore', v_new_snapshot
  );
  return jsonb_build_object('ok', true);
end;
$$;
revoke all on function public.cms_restore_revision(uuid) from public, anon;
grant execute on function public.cms_restore_revision(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Units: meta update, creation, and publish-all-drafts
-- ---------------------------------------------------------------------------
create or replace function public.cms_update_unit_meta(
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
  if p_status not in ('draft', 'published', 'archived') then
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
revoke all on function public.cms_update_unit_meta(
  text, text, text, text, boolean, int[], boolean, boolean, text, int, timestamptz
) from public, anon;
grant execute on function public.cms_update_unit_meta(
  text, text, text, text, boolean, int[], boolean, boolean, text, int, timestamptz
) to authenticated;

create or replace function public.cms_create_unit(
  p_id text,
  p_app_number int,
  p_title text,
  p_subtitle text,
  p_official_unit_numbers int[],
  p_is_free boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_cms_admin();
  v_slug text;
begin
  v_slug := 'unit-' || lpad(p_app_number::text, 2, '0');
  insert into public.units (
    id, slug, app_number, title_ar, subtitle_ar, official_unit_numbers,
    is_free, status, position, created_by, updated_by
  )
  values (
    p_id, v_slug, p_app_number, p_title, p_subtitle,
    coalesce(p_official_unit_numbers, '{}'::int[]),
    p_is_free, 'draft', p_app_number, v_actor, v_actor
  );

  insert into public.admin_audit_logs (
    actor_id, action, entity_table, entity_id, metadata
  )
  values (
    v_actor,
    'unit.created',
    'units',
    p_id,
    jsonb_build_object('title', p_title, 'appNumber', p_app_number, 'isFree', p_is_free)
  );
  return jsonb_build_object('id', p_id);
end;
$$;
revoke all on function public.cms_create_unit(text, int, text, text, int[], boolean) from public, anon;
grant execute on function public.cms_create_unit(text, int, text, text, int[], boolean) to authenticated;

create or replace function public.cms_publish_unit_drafts(p_unit_id text)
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

  update public.lesson_blocks set status = 'published'
  where unit_id = p_unit_id and status = 'draft' and not is_deleted;
  get diagnostics v_count = row_count;
  v_published := v_published + v_count;

  update public.memorization_summaries set status = 'published'
  where unit_id = p_unit_id and status = 'draft' and not is_deleted;
  get diagnostics v_count = row_count;
  v_published := v_published + v_count;

  update public.content_tables set status = 'published'
  where unit_id = p_unit_id and status = 'draft' and not is_deleted;
  get diagnostics v_count = row_count;
  v_published := v_published + v_count;

  update public.distinction_tables set status = 'published'
  where unit_id = p_unit_id and status = 'draft' and not is_deleted;
  get diagnostics v_count = row_count;
  v_published := v_published + v_count;

  update public.flashcards set status = 'published'
  where unit_id = p_unit_id and status = 'draft' and not is_deleted;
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
    where p.unit_id = p_unit_id and p.status = 'draft' and not p.is_deleted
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
    and q.status = 'draft'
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
    and q.status = 'draft'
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
revoke all on function public.cms_publish_unit_drafts(text) from public, anon;
grant execute on function public.cms_publish_unit_drafts(text) to authenticated;
