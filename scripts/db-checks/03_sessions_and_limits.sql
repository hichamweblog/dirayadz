-- 03_sessions_and_limits.sql — بنية الجلسات وحدود المعدل وربط CMS بالطبقة المرجعية.
-- قراءة فقط؛ يفشل عند غياب أي كائن تتوقعه الهجرات 15/16/17.
begin;

-- 1) التعدادات وقيمها بالحرف.
do $$
declare
  item record;
  actual text;
begin
  for item in
    select * from (values
      ('session_mode', 'understanding,practice,exam'),
      ('session_status', 'active,completed,abandoned,expired'),
      ('session_stage', 'understand,memorize,recall,answer,master'),
      ('session_item_type', 'practice,exam_sub'),
      ('session_outcome', 'pending,correct,incorrect,not_scored,self_assessed,skipped'),
      ('guidance_level', 'guided,semi_guided,independent')
    ) as t(name, labels)
  loop
    select string_agg(e.enumlabel, ',' order by e.enumsortorder)
      into actual
    from pg_type ty
    join pg_enum e on e.enumtypid = ty.oid
    join pg_namespace n on n.oid = ty.typnamespace
    where n.nspname = 'public' and ty.typname = item.name;

    if actual is null then
      raise exception 'MISSING ENUM: public.%', item.name;
    end if;
    if actual <> item.labels then
      raise exception 'ENUM DRIFT public.%: % ≠ %', item.name, actual, item.labels;
    end if;
  end loop;
  raise notice 'OK: تعدادات الجلسات مطابقة للمواصفة';
end;
$$;

-- 2) قيود البنية: عنصر فريد بالترتيب، وجلسة نشطة واحدة.
do $$
declare
  v_cols text;
  v_index regclass;
begin
  select string_agg(a.attname, ',' order by x.ord)
    into v_cols
  from pg_constraint c
  join pg_class t on t.oid = c.conrelid
  join pg_namespace n on n.oid = t.relnamespace
  cross join lateral unnest(c.conkey) with ordinality as x(attnum, ord)
  join pg_attribute a on a.attrelid = c.conrelid and a.attnum = x.attnum
  where n.nspname = 'public' and t.relname = 'learning_session_items' and c.contype = 'u';

  if v_cols is null or position('ordinal' in v_cols) = 0 or position('session_id' in v_cols) = 0 then
    raise exception 'MISSING CONSTRAINT: قيد فريد (session_id, ordinal) في learning_session_items (موجود: %)',
      coalesce(v_cols, 'لا قيود');
  end if;

  v_index := to_regclass('public.learning_sessions_one_active_idx');
  if v_index is null then
    raise exception 'MISSING INDEX: learning_sessions_one_active_idx';
  end if;
  raise notice 'OK: ترتيب العناصر فريد (%), وجلسة نشطة واحدة لكل وضع', v_cols;
end;
$$;

-- 3) الأعمدة الجديدة المطلوبة في الجداول القائمة.
do $$
declare
  item record;
  v_found int;
begin
  for item in
    select * from (values
      ('practice_attempts', 'session_id'),
      ('exam_attempts', 'session_id'),
      ('exam_attempts', 'confirmed_on_paper'),
      ('registered_devices', 'auth_session_id'),
      ('unit_sections', 'learning_objective')
    ) as t(tbl, col)
  loop
    select count(*) into v_found
    from pg_attribute a
    join pg_class c on c.oid = a.attrelid
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = item.tbl
      and a.attname = item.col and a.attnum > 0 and not a.attisdropped;
    if v_found = 0 then
      raise exception 'MISSING COLUMN: public.% .%', item.tbl, item.col;
    end if;
  end loop;
  raise notice 'OK: أعمدة الجلسات والأجهزة وهدف التقسيم موجودة';
end;
$$;

-- 4) دوال الجلسات موجودة، والأغلفة العامة لا تحقق بنفسها بل تفوّض لخاصة definer.
do $$
declare
  sig text;
  v_oid oid;
  v_priv text;
begin
  foreach sig in array array[
    'public.session_payload(uuid)',
    'public.start_learning_session(text,public.session_mode,public.session_stage,text)',
    'public.advance_learning_session(uuid,public.session_outcome)',
    'public.close_learning_session(uuid,public.session_status)',
    'public.submit_session_practice_answer(uuid,text,text[],text,uuid)',
    'public.submit_session_exam_attempt(uuid,text,text,boolean,uuid)',
    'public.reveal_session_answer(uuid)',
    'public.assess_session_answer(uuid,public.self_assessment)'
  ]
  loop
    v_oid := to_regprocedure(sig);
    if v_oid is null then
      raise exception 'MISSING FUNCTION: %', sig;
    end if;
    select case when p.prosecdef then 'definer' else 'invoker' end into v_priv
    from pg_proc p where p.oid = v_oid;
    if v_priv <> 'invoker' then
      raise exception 'WRAPPING: % يجب أن يكون غلافًا security invoker بلا منطق', sig;
    end if;
    if not has_function_privilege('authenticated', v_oid, 'execute') then
      raise exception 'GRANTS: authenticated لا تملك تنفيذ %', sig;
    end if;
  end loop;
  raise notice 'OK: أغلفة الجلسات العامة invoker ومرخّصة للطلاب';
end;
$$;

-- 5) الحدود تُفرض داخل SQL لا في الواجهة، لكل مسار كتابة حسّاس.
--    تصحيح 16 ديسمبر 2026: الهجرة 16 تضع enforce_rate_limit في الأغلفة العامة
--    security invoker (سجلّات الامتحان والتمرين والكوبونات)، بينما مسارات الجلسات
--    تفرضها داخل الدالة الخاصة security definer. القاعدة تمشي على المكان الصحيح
--    لكل مسار، وتفشل لو غاب الحدّ — لا تعدّ «من 6 مفترضًا».
do $$
declare
  item record;
  v_missing text;
begin
  if to_regprocedure('private.enforce_rate_limit(text,integer,integer,text)') is null then
    raise exception 'MISSING: private.enforce_rate_limit — لم تُطبَّق الهجرة 20261216091000';
  end if;

  for item in
    select * from (values
      -- مسارات الجلسات: الحدّ داخل الدالة الخاصة
      ('private', 'start_learning_session'),
      ('private', 'submit_session_practice_answer'),
      ('private', 'submit_session_exam_attempt'),
      ('private', 'reveal_session_answer'),
      ('private', 'assess_session_answer'),
      -- المسارات العامة: الحدّ في الغلاف العام (هجرة 16)
      ('public', 'record_exam_attempt'),
      ('public', 'reveal_exam_model_answer'),
      ('public', 'submit_practice_attempt'),
      ('public', 'assess_practice_attempt'),
      ('public', 'assess_exam_attempt'),
      ('public', 'redeem_voucher'),
      ('public', 'submit_payment_receipt')
    ) as t(sch, fn)
  loop
    if not exists (
      select 1
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = item.sch
        and p.proname = item.fn
        and p.prosrc ilike '%enforce_rate_limit%'
    ) then
      v_missing := coalesce(v_missing || ', ', '') || item.sch || '.' || item.fn;
    end if;
  end loop;

  if v_missing is not null then
    raise exception 'SEC-01: مسارات بلا حدّ معدل داخل SQL: %', v_missing;
  end if;
  raise notice 'OK: كل مسارات الكتابة الحساسة (12) تفرض حدودها في SQL';
end;
$$;

-- 6) مفاتيح الإعدادات التي تقرأها الدوال (الهجرة 17 §17.8).
do $$
declare
  v_missing text;
begin
  select string_agg(k, ', ') into v_missing
  from unnest(array['learning_sessions', 'methodology_frameworks']) k
  where not exists (select 1 from public.app_settings s where s.key = k);

  if v_missing is not null then
    raise exception 'MISSING SETTINGS: app_settings بلا %', v_missing;
  end if;
  if coalesce((select value -> 'frameworks' from public.app_settings where key = 'methodology_frameworks'), 'null'::jsonb) is null then
    raise exception 'SETTINGS: methodology_frameworks يجب أن يحتوي مفتاح frameworks';
  end if;
  raise notice 'OK: سياسة الجلسات وأُطر المنهجية مهيّأة';
end;
$$;

-- 7) الطبقة المرجعية داخل CMS: القائمة المشتركة + مسار الاسترجاع.
do $$
declare
  v_conc text;
  v_restore text;
begin
  select pg_get_functiondef(p.oid) into v_conc
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'private' and p.proname = 'cms_check_concurrency';
  select coalesce(
    (
      select pg_get_functiondef(p.oid)
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'private' and p.proname = 'cms_restore_revision'
    ),
    (
      select pg_get_functiondef(p.oid)
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname = 'cms_restore_revision'
    )
  ) into v_restore;

  if v_conc is null or v_restore is null or to_regprocedure('public.cms_restore_revision(uuid)') is null then
    raise exception 'MISSING: دوال CMS غير موجودة';
  end if;
  if v_conc not ilike '%knowledge_nodes%' or v_conc not ilike '%official_elements%' then
    raise exception 'CMS: cms_check_concurrency لا يتضمن الكيانات المرجعية';
  end if;
  if v_restore not ilike '%knowledge_nodes%' or v_restore not ilike '%official_elements%' then
    raise exception 'CMS: cms_restore_revision لا يسترجع مراجع الكيانات المرجعية';
  end if;
  if to_regprocedure('public.admin_coverage_board()') is null then
    raise exception 'MISSING: public.admin_coverage_board';
  end if;
  raise notice 'OK: الكيانات المرجعية ضمن دورة CMS كاملة (حفظ/تزامن/استرجاع/لوحة)';
end;
$$;

-- 8) تزامن الملفات الشخصية ومرجع user_id لجدول الجلسات وحراسة section_id.
do $$
declare
  v_missing_profiles integer;
  v_fk_target regclass;
  v_fn text;
begin
  select count(*) into v_missing_profiles
  from auth.users u
  where not exists (select 1 from public.profiles p where p.id = u.id);

  if v_missing_profiles > 0 then
    raise exception 'PROFILES: % مستخدم(ين) في auth.users بلا سجل في public.profiles', v_missing_profiles;
  end if;

  select c.confrelid into v_fk_target
  from pg_constraint c
  where c.conrelid = 'public.learning_sessions'::regclass
    and c.conname = 'learning_sessions_user_id_fkey'
    and c.contype = 'f';

  if v_fk_target is distinct from 'auth.users'::regclass then
    raise exception 'FK: learning_sessions_user_id_fkey يشير إلى % بدل auth.users', v_fk_target;
  end if;

  select pg_get_functiondef('private.start_learning_session(text, public.session_mode, public.session_stage, text)'::regprocedure)
    into v_fn;

  if v_fn not ilike '%unit_sections%' then
    raise exception 'GUARD: start_learning_session لا يتحقق من صحة section_id';
  end if;

  raise notice 'OK: الملفات الشخصية متزامنة ومرجع الجلسات يشير إلى auth.users';
end;
$$;

rollback;
