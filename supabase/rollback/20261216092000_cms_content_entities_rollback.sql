-- تراجع الهجرة 17 — كيانات CMS المرجعية وهدف التقسيم ولوحة التغطية.
begin;

drop function if exists public.admin_coverage_board();

drop function if exists public.cms_delete_official_element(text);

-- استعادة قائمة الحذف السابقة (بلا knowledge_nodes)
create or replace function public.cms_delete_content(p_entity text, p_id text)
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

  execute format('update public.%I set is_deleted = true where id = $1', v_table) using p_id;

  perform private.cms_record_revision(
    v_actor, v_unit_id, v_table, p_id, 'delete', v_existing
  );
  return jsonb_build_object('ok', true);
end;
$$;
revoke all on function public.cms_delete_content(text, text) from public, anon;
grant execute on function public.cms_delete_content(text, text) to authenticated;

-- استعادة cms_restore_revision إلى قائمتها الأصلية (بلا الكيانات المرجعية)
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

drop function if exists public.cms_update_section_objective(text, text, timestamptz);
drop function if exists public.cms_save_official_element(text, text, jsonb, timestamptz);
drop function if exists public.cms_save_knowledge_node(text, text, jsonb, timestamptz);
drop function if exists private.cms_save_content_entity(text, text, text, jsonb, timestamptz);
drop function if exists private.cms_write_content_row(text, text, jsonb);

-- استعادة allow-list السابق في فحص التعارض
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

delete from public.app_settings where key in ('learning_sessions', 'methodology_frameworks');

alter table public.unit_sections drop column if exists learning_objective;

commit;
