-- Rollback for Diraya Pedagogical Content Architecture (20261216120000).
begin;

drop function if exists public.cms_reorder_entities(text, text, text[]);
drop function if exists private.cms_reorder_entities(text, text, text[]);

drop function if exists public.cms_update_unit_pedagogy(
  text, text, jsonb, jsonb, jsonb, jsonb, timestamptz
);
drop function if exists private.cms_update_unit_pedagogy(
  text, text, jsonb, jsonb, jsonb, jsonb, timestamptz
);

drop function if exists private.cms_assert_stage(text, text);

drop index if exists public.content_relations_unit_idx;
drop table if exists public.content_relations cascade;

drop index if exists public.lesson_blocks_stage_idx;
alter table public.lesson_blocks
  drop constraint if exists lesson_blocks_element_type_check,
  drop constraint if exists lesson_blocks_pedagogical_focus_check,
  drop constraint if exists lesson_blocks_origin_source_check,
  drop column if exists title,
  drop column if exists element_type,
  drop column if exists stage_id,
  drop column if exists pedagogical_focus,
  drop column if exists metadata,
  drop column if exists origin_source,
  drop column if exists origin_ref,
  drop column if exists verbatim_locked;

drop index if exists public.lesson_stages_unit_idx;
drop table if exists public.lesson_stages cascade;

alter table public.units
  drop constraint if exists units_unit_archetype_check,
  drop column if exists unit_archetype,
  drop column if exists scope_in,
  drop column if exists scope_out,
  drop column if exists cross_unit_links,
  drop column if exists performance_indicators;

commit;
