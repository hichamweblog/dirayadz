-- تراجع الهجرة 15 — جلسات التعلّم.
-- الأوامر المحفوظة في practice_attempts/exam_attempts تبقى؛ يُفصل رابط الجلسة فقط.
begin;

drop function if exists public.assess_session_answer(uuid, public.self_assessment);
drop function if exists private.assess_session_answer(uuid, public.self_assessment);
drop function if exists public.reveal_session_answer(uuid);
drop function if exists private.reveal_session_answer(uuid);
drop function if exists public.submit_session_exam_attempt(uuid, text, text, boolean, uuid);
drop function if exists private.submit_session_exam_attempt(uuid, text, text, boolean, uuid);
drop function if exists public.submit_session_practice_answer(uuid, text, text[], text, uuid);
drop function if exists private.submit_session_practice_answer(uuid, text, text[], text, uuid);
drop function if exists public.close_learning_session(uuid, public.session_status);
drop function if exists private.close_learning_session(uuid, public.session_status);
drop function if exists public.advance_learning_session(uuid, public.session_outcome);
drop function if exists private.advance_learning_session(uuid, public.session_outcome);
drop function if exists private.session_advance(public.learning_sessions);
drop function if exists private.session_guard(uuid, boolean);
drop function if exists public.start_learning_session(text, public.session_mode, public.session_stage, text);
drop function if exists private.start_learning_session(text, public.session_mode, public.session_stage, text);
drop function if exists public.session_payload(uuid);
drop function if exists private.session_payload(uuid);
drop function if exists private.item_guidance(uuid, public.session_item_type, text, boolean);
drop function if exists private.methodology_steps(text, text);
drop function if exists private.current_device_ok();
drop function if exists public.current_device_ok();
drop function if exists private.session_policy();
drop function if exists private.normalize_verb(text);

drop table if exists public.learning_session_items;
drop table if exists public.learning_sessions;

alter table public.registered_devices drop column if exists auth_session_id;
alter table public.exam_attempts drop column if exists confirmed_on_paper;
alter table public.exam_attempts drop column if exists session_id;
alter table public.practice_attempts drop column if exists session_id;

drop type if exists public.guidance_level;
drop type if exists public.session_outcome;
drop type if exists public.session_item_type;
drop type if exists public.session_status;
drop type if exists public.session_stage;
drop type if exists public.session_mode;

commit;
