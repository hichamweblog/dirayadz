-- =============================================================================
-- Migration: 20261216140500_allow_answer_spec_on_practice_keys.sql
-- Purpose: Allow structured interactive answer keys (`answer_spec is not null`)
--          on `public.practice_answer_keys`.
-- =============================================================================

do $$ begin
  alter table public.practice_answer_keys
    drop constraint if exists practice_answer_key_has_answer;
  alter table public.practice_answer_keys
    add constraint practice_answer_key_has_answer check (
      cardinality(correct_choice_ids) > 0
      or nullif(btrim(model_answer), '') is not null
      or answer_spec is not null
    );
end $$;
