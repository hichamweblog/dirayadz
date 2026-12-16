-- =============================================================================
-- Rollback: 20261216140000_interactive_practice_and_ux_flow.sql
-- =============================================================================

drop index if exists public.practice_attempts_user_unit_item_created_idx;

drop function if exists public.start_learning_session(text, public.session_mode, public.session_stage, text, boolean);
drop function if exists private.start_learning_session(text, public.session_mode, public.session_stage, text, boolean);
drop function if exists private.grade_interactive_practice_answer(text, text, jsonb);
drop function if exists private.is_valid_interactive_practice(text, jsonb, jsonb);

do $$ begin
  update public.practice_items
     set status = 'draft'
   where selection_mode in ('true_false', 'word_bank', 'categorization', 'matching');

  alter table public.practice_items
    drop constraint if exists practice_items_selection_mode_check;
  alter table public.practice_items
    add constraint practice_items_selection_mode_check
      check (selection_mode in ('single', 'multiple', 'fill_blank', 'open'));
end $$;

alter table public.practice_answer_keys drop column if exists answer_spec;
alter table public.practice_items drop column if exists interaction_data;
