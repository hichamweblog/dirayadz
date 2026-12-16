-- =============================================================================
-- Rollback: 20261216140500_allow_answer_spec_on_practice_keys.sql
-- =============================================================================

do $$ begin
  delete from public.practice_answer_keys
   where cardinality(correct_choice_ids) = 0
     and nullif(btrim(model_answer), '') is null;

  alter table public.practice_answer_keys
    drop constraint if exists practice_answer_key_has_answer;
  alter table public.practice_answer_keys
    add constraint practice_answer_key_has_answer check (
      cardinality(correct_choice_ids) > 0
      or nullif(btrim(model_answer), '') is not null
    );
end $$;
