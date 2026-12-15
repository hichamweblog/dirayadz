-- 01_answer_leak.sql — SEC-04/SEC-05: لا تسريب لمفاتيح الإجابة قبل التسليم.
-- قراءة فقط. يفشل (raise) عند أول انتهاك، ويطبع OK عند كل فحص ناجح.
begin;

-- 1) كل سياسة على جدولي الإجابات يجب أن تكون مشروطة بحارس إدارة.
--    تصحيح 16 ديسمبر 2026: القاعدة السابقة كانت «لا وجود لأي سياسة قراءة
--    لـ authenticated» وهي خاطئة وصفاً: السياسة قائمة (cmd=ALL) لكنها مقيدة بـ
--    private.is_admin()، وهي آمنة لهذا القيد لا لغيابها. الحكم الآن على القيد.
do $$
declare
  v_bad text;
begin
  select string_agg(p.tablename || ' / ' || p.policyname || ' / ' || array_to_string(p.roles, ',') || ' [' || coalesce(p.qual, 'بلا شرط') || ']', ', ')
    into v_bad
  from pg_policies p
  where p.schemaname = 'public'
    and p.tablename in ('practice_answer_keys', 'exam_model_answers')
    and coalesce(p.qual, 'true') not ilike '%is_admin%'
    and coalesce(p.qual, 'true') not ilike '%is_owner%';

  if v_bad is not null then
    raise exception 'LEAK: سياسة بلا حارس إدارة على جداول الإجابات: %', v_bad;
  end if;
  raise notice 'OK: كل سياسات practice_answer_keys / exam_model_answers مقيّدة بالإدارة';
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

-- 3) لا مسار قراءة حرّ للطالب على الجداول الحسّاسة: كل سياسة SELECT/ALL تخص
--    authenticated أو anon يجب أن تكون مقيّدة إما بحارس إدارة (is_admin/is_owner)
--    أو بملكية الصفّ نفسه (auth.uid()). محاولات الطالبجدوله الخاصة مشروعة.
--    ملاحظة تنفيذ (16 ديسمبر 2026): لا يمكن إجراء هذه القاعدة بمحاولة «set role»
--    عبر لوحة SQL لأن جلسة المشغّل عضو في pg_principal باي‌باسرل (BYPASSRLS)،
--    فتعود الصفوف كاملة رغمPolicy. الفحص الحيّ الصحيح يكون بجلسة REST برمز طالب:
--      curl -H "apikey: $ANON" -H "Authorization: Bearer $STUDENT_JWT" \
--        "$SUPABASE_URL/rest/v1/practice_answer_keys?select=id&limit=1"   # → []
do $$
declare
  v_bad text;
  v_guarded text;
begin
  select string_agg(distinct t.tabl || ' → ' || p.policyname || ' [بلا قيد ملكية ولا حارس إدارة]', ', ')
    into v_bad
  from (values
    ('public', 'practice_answer_keys'),
    ('public', 'exam_model_answers'),
    ('public', 'practice_attempts'),
    ('public', 'exam_attempts'),
    ('public', 'vouchers'),
    ('public', 'learning_session_items')
  ) as t(schem, tabl)
  join pg_policies p
    on p.schemaname = t.schem and p.tablename = t.tabl
  where p.cmd in ('SELECT', 'ALL')
    and p.roles::text[] && array['authenticated', 'anon']::text[]
    -- القيد الكافي: حارس إدارة أو ربط بصفوف الطالب نفسه (auth.uid()).
    -- سياسة بلا أيٍّ منهما = تسريب محتمل؛ وسياسة (qual is null) تُلتقط في 3ب.
    and coalesce(p.qual, 'true') not ilike '%is_admin%'
    and coalesce(p.qual, 'true') not ilike '%is_owner%'
    and coalesce(p.qual, 'true') not ilike '%auth.uid()%';
  if v_bad is not null then
    raise exception 'LEAK: سياسة قراءة للطالب بلا قيد ملكية ولا حارس إدارة: %', v_bad;
  end if;

  select string_agg(distinct tablename, ', ')
    into v_guarded
  from pg_policies
  where tablename in ('practice_answer_keys', 'exam_model_answers')
    and coalesce(qual, '') ilike '%is_admin%';

  raise notice 'OK: لا سياسة قراءة حساسة بلا حارس إدارة؛ الحارس موجود على: %',
    coalesce(v_guarded, 'لا شيء');
end;
$$;

-- 3ب) لا سياسة قراءة مفتوحة (بلا شرط أو بشرط true) لأي جدول عام لأدوار الطلاب.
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

  -- نمنع مفاتيح الإخراج الحرفية فقط: 'model_answer_revealed_at' علمٌ بالحالة
  -- لا كشف للنموذج، ووجودها مقصود.
  if v_body ~ '''correct_choice_ids''\s*,' or v_body ~ '''model_answer''\s*,' then
    raise exception 'LEAK: private.session_payload تُخرج مفاتيح/نماذج في حمولتها';
  end if;
  if v_body ~ 'k\.correct_choice_ids|k\.model_answer\b' then
    raise exception 'LEAK: private.session_payload تقرأ أعمدة المفاتيح مباشرة';
  end if;
  -- pg_get_functiondef يكتب.search_path TO '' (وليس search_path=).
  if v_body not ilike '%security definer%' or v_body not ilike '%search_path to%' then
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
