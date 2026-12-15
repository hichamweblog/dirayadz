-- 01_answer_leak.sql — SEC-04/SEC-05: لا تسريب لمفاتيح الإجابة قبل التسليم.
-- قراءة فقط. يفشل (raise) عند أول انتهاك، ويطبع OK عند كل فحص ناجح.
begin;

-- 1) لا سياسة قراءة لأدوار الطلاب على جدولي الإجابات.
do $$
declare
  v_bad text;
begin
  select string_agg(p.tablename || ' / ' || p.policyname || ' / ' || array_to_string(p.role_name, ','), ', ')
    into v_bad
  from pg_policies p
  where p.schemaname = 'public'
    and p.tablename in ('practice_answer_keys', 'exam_model_answers')
    and p.cmd in ('SELECT', 'ALL')
    and p.role_name && array['authenticated', 'anon'];

  if v_bad is not null then
    raise exception 'LEAK: سياسة قراءة مباشرة على جداول الإجابات: %', v_bad;
  end if;
  raise notice 'OK: لا سياسات قراءة على practice_answer_keys / exam_model_answers';
end;
$$;

-- 2) RLS مفعّل على الجدولين (منع افتراضي).
do $$
declare
  v_off text;
begin
  select string_agg(c.relname, ', ')
    into v_off
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public'
    and c.relname in ('practice_answer_keys', 'exam_model_answers')
    and c.relkind = 'r'
    and not c.relrowsecurity;
  if v_off is not null then
    raise exception 'RLS DISABLED on: %', v_off;
  end if;
  raise notice 'OK: RLS مفعّل على جداول الإجابات';
end;
$$;

-- 3) رؤية فعلية بدور الطالب: الصفر هو الحكم (RLS يُخفي الصفوف ولا يرفع خطأ عند SELECT).
do $$
declare
  v_rows bigint;
begin
  execute 'set local role authenticated';

  execute 'select count(*) from public.practice_answer_keys' into v_rows;
  if v_rows <> 0 then
    raise exception 'LEAK: الطالب يرى % صفًا من practice_answer_keys', v_rows;
  end if;

  execute 'select count(*) from public.exam_model_answers' into v_rows;
  if v_rows <> 0 then
    raise exception 'LEAK: الطالب يرى % صفًا من exam_model_answers', v_rows;
  end if;

  execute 'select count(*) from public.practice_attempts' into v_rows;
  if v_rows <> 0 then
    raise exception 'LEAK: الطالب يرى محاولات زملائه (% صفًا)', v_rows;
  end if;

  execute 'select count(*) from public.vouchers' into v_rows;
  if v_rows <> 0 then
    raise exception 'LEAK: الطالب يرى أكواد التفعيل (% صفًا)', v_rows;
  end if;

  execute 'reset role';
  raise notice 'OK: صفر صفوف حساسة مرئية بدور authenticated';
end;
$$;

-- 3ب) قاعدة الكتالوج: لا سياسة قراءة مفتوحة (بلا شرط أو بشرط true) لأدوار الطلاب.
--     لا يُقاس هذا بالمحاولة لأن RLS يُرجع صفر صفوف بدل أن يرفع خطأ.
do $$
declare
  v_bad text;
begin
  select string_agg(tablename || ' / ' || policyname, ', ' order by tablename)
    into v_bad
  from pg_policies
  where schemaname = 'public'
    and cmd in ('SELECT', 'ALL')
    and roles::text[] && array['authenticated', 'anon']::text[]
    and (qual is null or btrim(qual) = 'true');
  if v_bad is not null then
    raise exception 'OVER-GRANT: سياسات قراءة بلا شرط: %', v_bad;
  end if;
  raise notice 'OK: كل سياسات القراءة للطلاب مشروطة';
end;
$$;

-- 3ج) قاعدة الكتالوج: anon لا يملك أي سياسة كتابة على أي جدول عام.
do $$
declare
  v_bad text;
begin
  select string_agg(tablename || ' / ' || policyname, ', ' order by tablename)
    into v_bad
  from pg_policies
  where schemaname = 'public'
    and cmd in ('INSERT', 'UPDATE', 'DELETE', 'ALL')
    and roles::text[] && array['anon']::text[];
  if v_bad is not null then
    raise exception 'OVER-GRANT: سياسات كتابة لـ anon: %', v_bad;
  end if;
  raise notice 'OK: لا كتابة لـ anon على أي جدول عام';
end;
$$;

-- 4) حمولة الجلسة لا تحمل مفاتيح إجابة ولا نماذج (نسخة SQL من الاختبار الوحدوي).
do $$
declare
  v_body text;
begin
  select pg_get_functiondef(p.oid)
    into v_body
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'private'
    and p.proname = 'session_payload';

  if v_body is null then
    raise exception 'MISSING: private.session_payload غير موجود — لم تُطبَّق الهجرة 20261216090000';
  end if;

  if v_body ilike '%correct_choice_ids%' or v_body ilike '%model_answer%' then
    raise exception 'LEAK: private.session_payload تذكر مفاتيح/نماذج في حمولتها';
  end if;
  if v_body not ilike '%security definer%' or v_body not ilike '%search_path=%' then
    raise exception 'HARDENING: private.session_payload يجب أن تكون security definer مع search_path';
  end if;
  raise notice 'OK: session_payload لا تكشف الإجابات (definer + search_path معزول)';
end;
$$;

-- 5) أعمدة جدول عناصر الجلسة لا تحمل إجابات.
do $$
declare
  v_cols text;
begin
  select string_agg(a.attname, ',')
    into v_cols
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  join pg_attribute a on a.attrelid = c.oid
  where n.nspname = 'public'
    and c.relname = 'learning_session_items'
    and a.attnum > 0
    and not a.attisdropped;

  if v_cols is null then
    raise exception 'MISSING: public.learning_session_items غير موجود';
  end if;
  if v_cols ~ 'model_answer|correct_choice|answer_key' then
    raise exception 'LEAK: أعمدة إجابات داخل learning_session_items: %', v_cols;
  end if;
  raise notice 'OK: learning_session_items تحمل الحالة فقط بلا أعمدة إجابة';
end;
$$;

-- 6) إن وُجدت جلسة حقيقية: تأكد أن آخر حمولة مخزّنة (policy) لا تحمل مفتاحًا.
do $$
declare
  v_session uuid;
begin
  select id into v_session from public.learning_sessions order by started_at desc limit 1;
  if v_session is null then
    raise notice 'SKIP: لا توجد جلسة للاختبار على البيانات الحقيقية';
    return;
  end if;
  if exists (
    select 1 from public.learning_sessions s
    where s.id = v_session and coalesce(s.policy::text, '') ilike '%model_answer%'
  ) then
    raise exception 'LEAK: سياسة الجلسة المخزّنة تحمل إجابات';
  end if;
  raise notice 'OK: سياسة الجلسة رقم % خالية من الإجابات', v_session;
end;
$$;

rollback;
