-- =============================================================================
-- 17 — كيانا الطبقة المرجعية في نظام المحتوى + هدف التقسيم + لوحة التغطية
-- docs/PHASE2_ARCHITECTURE_AR.md §6
--
-- الجداول موجودة (knowledge_nodes / official_elements) لكنها كانت خارج CMS:
-- لا واجهة تحرير ولا مراجعات. نضيف مسار كتابة خاصاً بهما بدل تعديل
-- cms_save_content القائم، حتى لا تتأثر الكيانات الاثنا عشر العاملة.
--
-- مصطلحا classification و approval_status يحتاجان توقيع مالك المحتوى؛ القائمة
-- أدناه هي القيم المرصودة في الإنتاج + قيم تحقّق مطلوبة، ولا تُوسَّع بصمت.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 17.1 هدف التقسيم التعلمي
-- -----------------------------------------------------------------------------
alter table public.unit_sections
  add column if not exists learning_objective text;

comment on column public.unit_sections.learning_objective is
  'هدف تعلمي واحد للتقسيم (طبقة الخبرة): ماذا يفعل المتعلّم في نهاية هذا التقسيم؟';

-- -----------------------------------------------------------------------------
-- 17.2 دوال مساعدة مُوسَّعة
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
    'units', 'unit_sections', 'lesson_blocks', 'memorization_summaries', 'flashcards',
    'practice_items', 'exam_questions', 'religious_texts', 'content_tables',
    'distinction_tables', 'unit_rules', 'unit_benefits', 'mindmap_nodes', 'mindmaps',
    'knowledge_nodes', 'official_elements'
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

-- كاتب صفوف الكيانات الجديدة (حصر الأعمدة مكتوب صراحة، بلا أسماء مستخرجة من
-- المدخلات: لا تنفيذ ديناميكي لمدخلات المستخدم).
create or replace function private.cms_write_content_row(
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

  if p_table = 'knowledge_nodes' then
    if coalesce(p_snapshot ->> 'classification', '') not in (
      'conceptual_element', 'rule', 'evidence', 'term', 'method', 'objective'
    ) or coalesce(p_snapshot ->> 'approval_status', '') not in (
      'within_approved_scope', 'needs_verification', 'out_of_scope'
    ) then
      raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
    end if;

    perform private.cms_assert_unit_refs(
      p_unit_id,
      nullif(btrim(coalesce(p_snapshot ->> 'section_id', '')), ''),
      null,
      coalesce(array(
        select jsonb_array_elements_text(coalesce(p_snapshot -> 'official_element_refs', '[]'::jsonb))
      ), '{}'::text[])
    );

    insert into public.knowledge_nodes (
      id, unit_id, section_id, title, classification, core_summary, explanation,
      didactic_example, keywords, approval_status, official_element_refs, position, is_deleted
    )
    values (
      v_id, p_unit_id, nullif(btrim(coalesce(p_snapshot ->> 'section_id', '')), ''),
      p_snapshot ->> 'title',
      p_snapshot ->> 'classification',
      p_snapshot ->> 'core_summary',
      p_snapshot ->> 'explanation',
      p_snapshot ->> 'didactic_example',
      coalesce(array(
        select jsonb_array_elements_text(coalesce(p_snapshot -> 'keywords', '[]'::jsonb))
      ), '{}'::text[]),
      p_snapshot ->> 'approval_status',
      coalesce(array(
        select jsonb_array_elements_text(coalesce(p_snapshot -> 'official_element_refs', '[]'::jsonb))
      ), '{}'::text[]),
      coalesce((p_snapshot ->> 'position')::int, 0),
      false
    )
    on conflict (id) do update set
      section_id = excluded.section_id,
      title = excluded.title,
      classification = excluded.classification,
      core_summary = excluded.core_summary,
      explanation = excluded.explanation,
      didactic_example = excluded.didactic_example,
      keywords = excluded.keywords,
      approval_status = excluded.approval_status,
      official_element_refs = excluded.official_element_refs,
      position = excluded.position,
      is_deleted = false
    where public.knowledge_nodes.unit_id = excluded.unit_id
    returning id, updated_at into v_written, v_updated_at;
  elsif p_table = 'official_elements' then
    insert into public.official_elements (id, unit_id, title, verification, position)
    values (
      v_id, p_unit_id, p_snapshot ->> 'title',
      coalesce(
        case when jsonb_typeof(p_snapshot -> 'verification') = 'object'
          then p_snapshot -> 'verification' else null end,
        '{}'::jsonb
      ),
      coalesce((p_snapshot ->> 'position')::int, 0)
    )
    on conflict (id) do update set
      title = excluded.title,
      verification = excluded.verification,
      position = excluded.position
    where public.official_elements.unit_id = excluded.unit_id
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
revoke all on function private.cms_write_content_row(text, text, jsonb) from public;
grant execute on function private.cms_write_content_row(text, text, jsonb)
  to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 17.3 حفظ عقدة معرفية / عنصر رسمي
-- -----------------------------------------------------------------------------
create or replace function private.cms_save_content_entity(
  p_table text,
  p_unit_id text,
  p_id text,
  p_values jsonb,
  p_expected_updated_at timestamptz
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_cms_admin();
  v_is_new boolean;
  v_updated_at timestamptz;
  v_snapshot jsonb;
begin
  if p_table not in ('knowledge_nodes', 'official_elements') then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;
  if p_id is null or length(btrim(p_id)) = 0
     or length(btrim(p_id)) > 64
     or p_values is null
     or jsonb_typeof(p_values) <> 'object' then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;
  if coalesce(length(btrim(coalesce(p_values ->> 'title', ''))), 0) > 240 then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;

  perform private.cms_assert_unit(p_unit_id);

  if p_table = 'knowledge_nodes' then
    select exists (select 1 from public.knowledge_nodes where id = p_id) into v_is_new;
  else
    select exists (select 1 from public.official_elements where id = p_id) into v_is_new;
  end if;
  v_is_new := not v_is_new;

  perform private.cms_check_concurrency(p_table, p_id, v_is_new, p_expected_updated_at);

  v_snapshot := p_values || jsonb_build_object('id', p_id, 'unit_id', p_unit_id);
  v_updated_at := private.cms_write_content_row(p_table, p_unit_id, v_snapshot);

  if p_table = 'knowledge_nodes' then
    select to_jsonb(t) into v_snapshot
    from public.knowledge_nodes t where t.id = p_id;
  else
    select to_jsonb(t) into v_snapshot
    from public.official_elements t where t.id = p_id;
  end if;

  perform private.cms_record_revision(
    v_actor, p_unit_id, p_table, p_id,
    case when v_is_new then 'create'::text else 'update'::text end,
    v_snapshot
  );

  return jsonb_build_object('id', p_id, 'updated_at', v_updated_at);
end;
$$;
revoke all on function private.cms_save_content_entity(text, text, text, jsonb, timestamptz) from public;
grant execute on function private.cms_save_content_entity(text, text, text, jsonb, timestamptz)
  to authenticated;

create or replace function public.cms_save_knowledge_node(
  p_unit_id text,
  p_id text,
  p_values jsonb,
  p_expected_updated_at timestamptz default null
)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.cms_save_content_entity('knowledge_nodes', p_unit_id, p_id, p_values, p_expected_updated_at);
$$;
revoke all on function public.cms_save_knowledge_node(text, text, jsonb, timestamptz) from public, anon;
grant execute on function public.cms_save_knowledge_node(text, text, jsonb, timestamptz) to authenticated;

create or replace function public.cms_save_official_element(
  p_unit_id text,
  p_id text,
  p_values jsonb,
  p_expected_updated_at timestamptz default null
)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.cms_save_content_entity('official_elements', p_unit_id, p_id, p_values, p_expected_updated_at);
$$;
revoke all on function public.cms_save_official_element(text, text, jsonb, timestamptz) from public, anon;
grant execute on function public.cms_save_official_element(text, text, jsonb, timestamptz) to authenticated;

-- -----------------------------------------------------------------------------
-- 17.4 هدف التقسيم التعلمي
-- -----------------------------------------------------------------------------
create or replace function public.cms_update_section_objective(
  p_section_id text,
  p_learning_objective text,
  p_expected_updated_at timestamptz default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_cms_admin();
  v_unit_id text;
  v_before jsonb;
  v_updated_at timestamptz;
begin
  if coalesce(length(btrim(coalesce(p_learning_objective, ''))), 0) > 400 then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;

  select to_jsonb(s), s.unit_id into v_before, v_unit_id
  from public.unit_sections s
  where s.id = p_section_id and not s.is_deleted;

  if v_unit_id is null then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;

  perform private.cms_check_concurrency('unit_sections', p_section_id, false, p_expected_updated_at);

  update public.unit_sections
     set learning_objective = nullif(btrim(coalesce(p_learning_objective, '')), '')
   where id = p_section_id
   returning updated_at into v_updated_at;

  perform private.cms_record_revision(
    v_actor, v_unit_id, 'unit_sections', p_section_id, 'update',
    v_before || jsonb_build_object(
      'learning_objective', nullif(btrim(coalesce(p_learning_objective, '')), '')
    )
  );

  return jsonb_build_object('ok', true, 'updated_at', v_updated_at);
end;
$$;
revoke all on function public.cms_update_section_objective(text, text, timestamptz) from public, anon;
grant execute on function public.cms_update_section_objective(text, text, timestamptz) to authenticated;

-- -----------------------------------------------------------------------------
-- 17.5 حذف الكيانات المرجعية (العنصر الرسمي بلا is_deleted: حذف نهائي مع مراجعة)
-- -----------------------------------------------------------------------------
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
    when 'knowledge_node' then v_table := 'knowledge_nodes';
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

create or replace function public.cms_delete_official_element(p_id text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_cms_admin();
  v_existing jsonb;
  v_unit_id text;
begin
  select to_jsonb(t), t.unit_id into v_existing, v_unit_id
  from public.official_elements t
  where t.id = p_id;

  if v_existing is null then
    raise exception 'VALIDATION_FAILED' using errcode = 'P0001';
  end if;

  delete from public.official_elements where id = p_id;

  perform private.cms_record_revision(
    v_actor, v_unit_id, 'official_elements', p_id, 'delete', v_existing
  );
  return jsonb_build_object('ok', true);
end;
$$;
revoke all on function public.cms_delete_official_element(text) from public, anon;
grant execute on function public.cms_delete_official_element(text) to authenticated;

-- -----------------------------------------------------------------------------
-- 17.6 لوحة التغطية: مواد كل تقسيم (الحكم يحسبه computeUnitCoverage في التطبيق)
-- -----------------------------------------------------------------------------
create or replace function public.admin_coverage_board()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
begin
  perform private.require_cms_admin();

  select jsonb_build_object(
    'units', coalesce(jsonb_agg(jsonb_build_object(
      'id', u.id,
      'title', u.title_ar,
      'status', u.status,
      'isFree', u.is_free,
      'sections', coalesce(agg.sections, '[]'::jsonb)
    ) order by u.position), '[]'::jsonb),
    -- فرعي scalar لا عمود من FROM: الاستعلام الجمعي بلا GROUP BY يرفض
    -- مرجعاً غير مجمَّع (42803)، وfw كان يأتي من left join lateral خارج jsonb_agg.
    'methodologyFrameworks', coalesce((
      select a.value -> 'frameworks'
      from public.app_settings a
      where a.key = 'methodology_frameworks'
    ), '[]'::jsonb),
    'summaryCounts', jsonb_build_object(
      'practiceWithoutKey', (
        select count(*) from public.practice_items p
        left join public.practice_answer_keys k on k.practice_id = p.id
        where p.status = 'published' and not p.is_deleted
          and (
            (p.selection_mode = 'open'
             and nullif(btrim(coalesce(k.model_answer, '')), '') is null)
            or (p.selection_mode <> 'open'
                and cardinality(coalesce(k.correct_choice_ids, '{}'::text[])) = 0)
          )
      ),
      'practiceUnlinked', (
        select count(*) from public.practice_items p
        where p.status = 'published' and not p.is_deleted
          and (
            p.primary_node_id is null
            or not exists (
              select 1 from public.knowledge_nodes kn
              where kn.id = p.primary_node_id and kn.section_id is not null
            )
          )
      ),
      'examSubsWithoutModel', (
        select count(*) from public.exam_sub_questions sq
        join public.exam_questions q on q.id = sq.question_id
        left join public.exam_model_answers m on m.sub_question_id = sq.id
        where q.status = 'published' and not sq.is_deleted and not q.is_deleted
          and nullif(btrim(coalesce(m.model_answer, '')), '') is null
      ),
      'examSubsUnlinked', (
        select count(*) from public.exam_sub_questions sq
        join public.exam_questions q on q.id = sq.question_id
        where q.status = 'published' and not sq.is_deleted and not q.is_deleted
          and not exists (
            select 1 from public.knowledge_nodes kn
            where kn.id = any (coalesce(sq.node_ids, '{}'::text[]))
              and kn.section_id is not null
          )
      ),
      'untypedFlashcards', (
        select count(*) from public.flashcards fc
        where not fc.is_deleted and fc.status = 'published'
          and nullif(btrim(coalesce(fc.card_type, '')), '') is null
      ),
      'cardsUnlinked', (
        select count(*) from public.flashcards fc
        where not fc.is_deleted and fc.status = 'published'
          and not exists (
            select 1 from public.knowledge_nodes kn
            where kn.id = any (coalesce(fc.node_ids, '{}'::text[]))
              and kn.section_id is not null
          )
      ),
      'nodesWithoutSection', (
        select count(*) from public.knowledge_nodes kn
        where not kn.is_deleted and kn.section_id is null
      ),
      'untaggedCommandVerbs', (
        select count(*) from public.exam_sub_questions sq
        join public.exam_questions q on q.id = sq.question_id
        where not sq.is_deleted and not q.is_deleted
          and private.normalize_verb(sq.command_verb) is null
      )
    )
  ) into v_result
  from public.units u
  cross join lateral (
    select jsonb_agg(sec.payload order by sec.position) as sections
    from (
      select s.position,
             jsonb_build_object(
               'id', s.id,
               'title', s.title,
               'learningObjective', s.learning_objective,
               'nodeCount', cardinality(n.node_ids),
               'lessonBlockCount', (
                 select count(*) from public.lesson_blocks b
                 where b.section_id = s.id and not b.is_deleted and b.status = 'published'
               ),
               'summaryCount', (
                 select count(*) from public.memorization_summaries ms
                 where ms.section_id = s.id and not ms.is_deleted and ms.status = 'published'
               ),
               'flashcardCount', (
                 select count(*) from public.flashcards fc
                 where fc.node_ids && n.node_ids
                   and not fc.is_deleted and fc.status = 'published'
               ),
               'typedFlashcardCount', (
                 select count(*) from public.flashcards fc
                 where fc.node_ids && n.node_ids
                   and not fc.is_deleted and fc.status = 'published'
                   and nullif(btrim(coalesce(fc.card_type, '')), '') is not null
               ),
               'mindmapNodeCount', (
                 select count(*) from public.mindmap_nodes mn
                 where mn.node_ids && n.node_ids and not mn.is_deleted
               ),
               'religiousTextCount', (
                 select count(*) from public.religious_texts rt
                 where rt.primary_node_id = any (n.node_ids)
                   and rt.unit_id = u.id and not rt.is_deleted
               ),
               'practice', coalesce((
                 select jsonb_agg(jsonb_build_object(
                   'status', p.status,
                   'selectionMode', p.selection_mode,
                   'correctChoiceIds', coalesce(k.correct_choice_ids, '{}'::text[]),
                   'modelAnswer', k.model_answer
                 ))
                 from public.practice_items p
                 left join public.practice_answer_keys k on k.practice_id = p.id
                 where p.primary_node_id = any (n.node_ids) and not p.is_deleted
               ), '[]'::jsonb),
               'examSub', coalesce((
                 select jsonb_agg(jsonb_build_object(
                   'status', q.status,
                   'modelAnswer', m.model_answer
                 ))
                 from public.exam_sub_questions sq
                 join public.exam_questions q on q.id = sq.question_id
                 left join public.exam_model_answers m on m.sub_question_id = sq.id
                 where sq.node_ids && n.node_ids and not sq.is_deleted and not q.is_deleted
               ), '[]'::jsonb),
               'commandVerbs', coalesce((
                 select jsonb_agg(distinct private.normalize_verb(sq.command_verb))
                 from public.exam_sub_questions sq
                 join public.exam_questions q on q.id = sq.question_id
                 where sq.node_ids && n.node_ids and not sq.is_deleted and not q.is_deleted
                   and private.normalize_verb(sq.command_verb) is not null
               ), '[]'::jsonb)
             ) as payload
      from public.unit_sections s
      cross join lateral (
        select coalesce(array_agg(kn.id), '{}'::text[]) as node_ids
        from public.knowledge_nodes kn
        where kn.section_id = s.id and not kn.is_deleted
      ) n
      where s.unit_id = u.id and not s.is_deleted
    ) sec
  ) agg
  where not u.is_deleted;

  return v_result;
end;
$$;
revoke all on function public.admin_coverage_board() from public, anon;
grant execute on function public.admin_coverage_board() to authenticated;

-- -----------------------------------------------------------------------------
-- 17.7 استرجاع مراجعات الكيانات المرجعية
-- cms_restore_revision كانت ترفض جدولَين جديدين، فيُعاد تعريفها بنفس منطقها مع
-- إضافة knowledge_nodes / official_elements إلى القائمة والممرّ.
-- -----------------------------------------------------------------------------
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
    'distinction_tables', 'unit_rules', 'unit_benefits', 'mindmap_nodes', 'mindmaps',
    'knowledge_nodes', 'official_elements'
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
    -- الكيانات المرجعية تُستعاد عبر كاتبها الخاص (تحقّق صريح من الحقول المسموحة).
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
    v_actor, v_rev.unit_id, v_rev.entity_table, v_rev.entity_id, 'restore', v_new_snapshot
  );
  return jsonb_build_object('ok', true);
end;
$$;
revoke all on function public.cms_restore_revision(uuid) from public, anon;
grant execute on function public.cms_restore_revision(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- 17.8 ضبط مفاتيح الإعدادات التي تقرأها دوال الجلسات
-- learning_sessions: سياسة حجم الجلسة/مدّتها (تطابق DEFAULT_SESSION_SIZE و
-- SESSION_TTL_MINUTES في logic/session-policy.ts).
-- methodology_frameworks: تبقى فارغة عمداً — لا نصائح منهجية قبل موافقة مالك
-- المحتوى على قوالب الأفعال (docs/PHASE2_ARCHITECTURE_AR.md §6.4)، ودالة
-- methodology_steps تُرجع خطوات الأطر المعتمدة فقط.
-- -----------------------------------------------------------------------------
insert into public.app_settings (key, value)
values (
  'learning_sessions',
  jsonb_build_object(
    'size', 10,
    'ttl_minutes', 90,
    'max_consecutive_from_section', 2,
    'recent_exclusion_hours', 24,
    -- يقرؤه الخادم في reviewFlashcardFn (حد البطاقات الجديدة اليومي)
    'new_card_per_day', 12
  )
)
on conflict (key) do nothing;

insert into public.app_settings (key, value)
values ('methodology_frameworks', jsonb_build_object('frameworks', '[]'::jsonb))
on conflict (key) do nothing;
