-- PostgreSQL does not support dropping an individual enum value safely without
-- recreating the type. Revert any in_review records back to draft so students
-- remain blocked from unpublished content.
update public.units set status = 'draft' where status = 'in_review';
update public.lesson_blocks set status = 'draft' where status = 'in_review';
update public.memorization_summaries set status = 'draft' where status = 'in_review';
update public.content_tables set status = 'draft' where status = 'in_review';
update public.distinction_tables set status = 'draft' where status = 'in_review';
update public.flashcards set status = 'draft' where status = 'in_review';
update public.practice_items set status = 'draft' where status = 'in_review';
update public.exam_questions set status = 'draft' where status = 'in_review';
