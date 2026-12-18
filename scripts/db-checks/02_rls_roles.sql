-- 02_rls_roles.sql — SEC-02/SEC-03/SEC-09: RLS شامل، بلا منح زائدة، وجدولة FSRS للخادم فقط.
-- قراءة فقط؛ يُشغَّل داخل معاملة تُنهى بـ rollback.
begin;

-- 1) RLS مفعّل على كل جدول عام (لا استثناءات).
do $$
declare
  v_off text;
begin
  select string_agg(c.relname, ', ' order by c.relname)
    into v_off
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public'
    and c.relkind = 'r'
    and not c.relrowsecurity;
  if v_off is not null then
    raise exception 'RLS DISABLED: %', v_off;
  end if;
  raise notice 'OK: RLS مفعّل على جميع جداول public';
end;
$$;

-- RLS لا يقيّد TRUNCATE؛ احظر الصلاحيات التي تتجاوز عزل الصفوف من أدوار API.
do $$
declare
  v_unsafe text;
begin
  select string_agg(c.relname, ', ' order by c.relname)
    into v_unsafe
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public'
    and c.relkind in ('r', 'p')
    and (
      has_table_privilege('anon', c.oid, 'TRUNCATE')
      or has_table_privilege('authenticated', c.oid, 'TRUNCATE')
      or has_table_privilege('anon', c.oid, 'REFERENCES')
      or has_table_privilege('authenticated', c.oid, 'REFERENCES')
      or has_table_privilege('anon', c.oid, 'TRIGGER')
      or has_table_privilege('authenticated', c.oid, 'TRIGGER')
      or has_table_privilege('anon', c.oid, 'MAINTAIN')
      or has_table_privilege('authenticated', c.oid, 'MAINTAIN')
    );
  if v_unsafe is not null then
    raise exception 'SEC-11: صلاحيات جدولية تتجاوز RLS ممنوحة لأدوار API: %', v_unsafe;
  end if;
  if exists (
    select 1
    from pg_default_acl d
    cross join lateral aclexplode(d.defaclacl) a
    where d.defaclrole = 'postgres'::regrole
      and d.defaclnamespace = 'public'::regnamespace
      and d.defaclobjtype = 'r'
      and a.grantee in ('anon'::regrole, 'authenticated'::regrole)
      and a.privilege_type in ('TRUNCATE', 'REFERENCES', 'TRIGGER', 'MAINTAIN')
  ) then
    raise exception 'SEC-11: صلاحيات تتجاوز RLS ما زالت في default privileges لجداول public';
  end if;
  raise notice 'OK: لا TRUNCATE/REFERENCES/TRIGGER/MAINTAIN لأدوار API على الجداول الحالية أو الافتراضية';
end;
$$;

-- SEC-12: RPC الطلب مكشوفة للمستخدم الموثق؛ يجب أن تفرض تاريخ إغلاق الموسم داخل DB.
do $$
declare
  v_body text;
begin
  select pg_get_functiondef(
    'private.create_payment_order(public.payment_method,text,text,text,text,text,text,text,text)'::regprocedure
  ) into v_body;
  if v_body is null
     or v_body not ilike '%v_season.ends_on%'
     or v_body not ilike '%now()%'
     or v_body not ilike '%Africa/Algiers%' then
    raise exception 'SEC-12: create_payment_order لا يفرض نهاية التسجيل حسب توقيت الجزائر';
  end if;
  raise notice 'OK: RPC الطلب تفرض تاريخ نهاية الموسم في توقيت الجزائر';
end;
$$;

-- 2) لا منح تنفيذ لـ anon على دوال الأعمال الحساسة.
do $$
declare
  v_bad text;
  v_missing text;
  sig text;
  oid_val oid;
begin
  foreach sig in array array[
    -- التواقيع كما هي في الإنتاج (16 ديسمبر 2026): كانت خاطئة هنا فتُحوَّل إلى
    -- SKIP صامت بدل فحص حقيقي.
    'public.submit_practice_attempt(text,text[],text,uuid)',
    'public.record_exam_attempt(text,text,uuid)',
    'public.reveal_exam_model_answer(uuid)',
    'public.start_learning_session(text,public.session_mode,public.session_stage,text)',
    'public.submit_session_practice_answer(uuid,text,text[],text,uuid)',
    'public.submit_session_exam_attempt(uuid,text,text,boolean,uuid)',
    'public.reveal_session_answer(uuid)',
    'public.assess_session_answer(uuid,public.self_assessment)',
    'public.session_payload(uuid)',
    'public.record_fsrs_review_admin(uuid,text,text,uuid,jsonb,jsonb,timestamptz,jsonb,text,integer)'
  ]
  loop
    oid_val := to_regprocedure(sig);
    if oid_val is null then
      v_missing := coalesce(v_missing || ', ', '') || sig;
      continue;
    end if;
    if has_function_privilege('anon', oid_val, 'execute') then
      v_bad := coalesce(v_bad || ', ', '') || sig;
    end if;
  end loop;
  if v_missing is not null then
    raise notice 'SKIP (غير موجودة بعد): %', v_missing;
  end if;
  if v_bad is not null then
    raise exception 'OVER-GRANT: anon يملك تنفيذ: %', v_bad;
  end if;
  raise notice 'OK: لا تنفيذ لـ anon على دوال الجلسات والتصحيح وFSRS';
end;
$$;

-- 3) جدولة FSRS: public.record_fsrs_review مقفولة عن الطلاب، والإدارية للخادم فقط.
do $$
declare
  v_oid oid;
begin
  select p.oid into v_oid
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname = 'record_fsrs_review';

  if v_oid is not null then
    if has_function_privilege('authenticated', v_oid, 'execute')
       or has_function_privilege('anon', v_oid, 'execute') then
      raise exception 'SEC-02: record_fsrs_review ما زالت قابلة للتنفيذ من الطالب';
    end if;
    raise notice 'OK: record_fsrs_review مسحوبة من authenticated/anon';
  else
    raise notice 'SKIP: public.record_fsrs_review غير موجودة (حُذفت نهائيًا)';
  end if;

  if not has_function_privilege('service_role',
       'public.record_fsrs_review_admin(uuid,text,text,uuid,jsonb,jsonb,timestamptz,jsonb,text,integer)',
       'execute') then
    raise exception 'SEC-02: service_role لا تملك record_fsrs_review_admin';
  end if;
  if has_function_privilege('authenticated',
       'public.record_fsrs_review_admin(uuid,text,text,uuid,jsonb,jsonb,timestamptz,jsonb,text,integer)',
       'execute') then
    raise exception 'SEC-02: record_fsrs_review_admin ممنوحة لـ authenticated';
  end if;
  raise notice 'OK: FSRS admin للخادم فقط';
end;
$$;

-- 4) سياسة قراءة app_settings العامة محصورة بالمفاتيح غير الحساسة.
do $$
declare
  v_qual text;
begin
  select qual into v_qual
  from pg_policies
  where schemaname = 'public' and tablename = 'app_settings' and policyname = 'app_settings_public_select';

  if v_qual is null then
    raise exception 'SEC-09: سياسة app_settings_public_select غير موجودة — تحقق من الهجرة 20261216091000';
  end if;
  if v_qual not ilike '%payment%' then
    raise exception 'SEC-09: سياسة قراءة الإعدادات لا تحصر المفاتيح: %', v_qual;
  end if;
  if v_qual not ilike '%brand%' then
    raise exception 'SEC-09: سياسة قراءة الإعدادات يجب أن تسمح بـ payment وbrand فقط: %', v_qual;
  end if;
  raise notice 'OK: قراءة app_settings العامة محصورة (payment/brand)';
end;
$$;

-- 5) إبطال الجهاز داخل بوابة الوصول للوحدات (SEC-03).
do $$
declare
  v_body text;
begin
  select pg_get_functiondef(p.oid) into v_body
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'private' and p.proname = 'can_access_unit';

  if v_body is null then
    raise exception 'MISSING: private.can_access_unit';
  end if;
  if v_body not ilike '%current_device_ok%' then
    raise exception 'SEC-03: can_access_unit لا تستدعي current_device_ok — إبطال الجهاز بلا أثر';
  end if;
  raise notice 'OK: إبطال الجهاز موصول بسياسات المحتوى';
end;
$$;

-- 6) جدول حدود المعدل خاص (private) ولا يظهر في API العام.
do $$
declare
  v_exists int;
begin
  select count(*) into v_exists
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'private' and c.relname = 'rate_limit_counters';
  if v_exists = 0 then
    raise exception 'SEC-01: private.rate_limit_counters غير موجود — لم تُطبَّق الهجرة 20261216091000';
  end if;
  if exists (
    select 1 from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'rate_limit_counters'
  ) then
    raise exception 'SEC-01: rate_limit_counters موضوعة في public (مكشوفة عبر PostgREST)';
  end if;
  raise notice 'OK: عدّادات حدود المعدل في schema خاص';
end;
$$;

rollback;
