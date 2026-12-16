-- =============================================================================
-- Rollback for 20261216130000_four_pillar_template.sql
-- Safely removes 4-pillar extensions while keeping legacy data intact.
-- =============================================================================

drop function if exists public.update_my_review_settings(integer, integer);
drop function if exists private.update_my_review_settings(integer, integer);
drop function if exists public.cms_set_unit_video(text, text);
drop function if exists private.cms_set_unit_video(text, text);
drop function if exists private.match_fill_blank_answer(text, text);
drop function if exists private.normalize_arabic_fill(text);

update public.practice_items
set selection_mode = 'open'
where selection_mode = 'fill_blank';

do $$ begin
  alter table public.practice_items
    drop constraint if exists practice_items_selection_mode_check;
  alter table public.practice_items
    add constraint practice_items_selection_mode_check
      check (selection_mode in ('single', 'multiple', 'open'));
end $$;

drop index if exists public.mindmap_nodes_memorization_idx;

alter table public.mindmap_nodes
  drop column if exists memorization_id,
  drop column if exists summary_content;

alter table public.memorization_summaries
  drop column if exists hidden_phrases,
  drop column if exists is_official_conceptual,
  drop column if exists title;

alter table public.profiles
  drop constraint if exists profiles_review_daily_new_limit_check,
  drop constraint if exists profiles_review_daily_max_cards_check,
  drop column if exists review_daily_new_limit,
  drop column if exists review_daily_max_cards;

alter table public.units
  drop constraint if exists units_video_url_check,
  drop column if exists video_url;
