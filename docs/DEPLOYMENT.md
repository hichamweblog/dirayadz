# النشر والبيئة (Cloudflare Workers + Supabase)

النطاق المؤقت الفعّال: `https://diraya.hichamdevpro.workers.dev` (إلى حين شراء وربط `dirayadz.com`) · المشروع: TanStack Start على Cloudflare Workers · قاعدة البيانات: Supabase (Postgres + Auth + Storage).

## 1. المتغيرات العامة (build-time)

| المتغير | الوصف |
| --- | --- |
| `VITE_SUPABASE_URL` | `https://<ref>.supabase.co` |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | مفتاح `sb_publishable_…` (آمن للمتصفح) |
| `VITE_SUPPORT_WHATSAPP_URL` | رابط واتساب HTTPS موثّق؛ اختياري |
| `VITE_SUPPORT_TELEGRAM_URL` | رابط تلغرام HTTPS موثّق؛ اختياري |
| `VITE_SUPPORT_EMAIL` | بريد دعم صحيح؛ اختياري |

ضعها في `.env` محلياً وفي إعدادات البناء في Cloudflare.

## 2. أسرار الخادم (Workers secrets)

```bash
wrangler secret put SUPABASE_SECRET_KEY          # sb_secret_… — عمليات مميزة فقط
wrangler secret put VOUCHER_HMAC_SECRET          # 32+ بايت عشوائي
wrangler secret put VOUCHER_ENCRYPTION_KEY       # مفتاح AES-GCM (base64/نص طويل)
wrangler secret put VOUCHER_ENCRYPTION_KEY_VERSION  # مثال: v1
```

- `SUPABASE_SECRET_KEY` يُستخدم فقط في مسارات إدارية/استيراد بعد التحقق من الدور.
- لا يُرسل أي سر إلى المتصفح، ولا يُخزَّن في Git.
- قائمة Project Secrets الحالية في Supabase فارغة؛ لم تُضف مفاتيح HMAC أو تشفير الأكواد. متغيرات الاستيراد المطلوبة يجب ضبطها في بيئة موثوقة، لا في Git أو المحادثة.
- محلياً: `.dev.vars` (مستثنى من Git) بنفس الأسماء.

## 3. قاعدة البيانات

```bash
# 1) تطبيق الحركات على مشروع التطوير
supabase link --project-ref <ref>
supabase db push

# 2) توليد الأنواع بعد تطبيق الحركات على مشروع تطوير معتمد
export DEVELOPMENT_PROJECT_REF=your-approved-dev-project-ref # لا تستخدم مرجع الإنتاج لهذا الغرض
bun run cf-typegen   # أنواع Workers
supabase gen types typescript --project-id "$DEVELOPMENT_PROJECT_REF" --schema public \
  > src/lib/supabase/database.types.ts
```

- الحركات المطبّقة على `hmzxismketuqiracixhm`: `20261213210429_init_schema` → `20261214090000_payment_settings_and_antifraud` (8 حركات متطابقة محلياً وبعيداً). تحقّق من `supabase migration list --remote` قبل أي `db push` لاحقاً.
- البيانات الموجودة حالياً في `hmzxismketuqiracixhm`: موسم `2026-2027` + خطة 2000 دج + `app_settings` + محتوى الوحدات الـ 18 مستورداً عبر `scripts/import-sot.ts` (في حالة `draft` بانتظار النشر من CMS، مع ضبط `U01` و`U02` كمجانيتين).
- **لا تشغّل `supabase db reset` على الإنتاج.**

## 4. المصادقة (Google OAuth)

1. في Supabase → Authentication → Providers → Google: فعّل وأدخل Client ID/Secret.
2. Redirect URLs:
   - `https://diraya.hichamdevpro.workers.dev/auth/callback`
   - `https://dirayadz.com/auth/callback` (عند تفعيل النطاق النهائي)
   - `http://localhost:3000/auth/callback`
3. لا يوجد أي نموذج تسجيل إضافي: بعد أول دخول يذهب الطالب مباشرة إلى `/today`.
4. أول حساب مالك: أنشئ الحساب ثم:
   ```sql
   insert into public.admin_roles (user_id, role)
   select id, 'owner' from auth.users where email = 'owner@dirayadz.com';
   ```
5. فعّل TOTP للمالك، ثم افتح `/admin` وأكمل التفعيل من شاشة `MfaGate`.

- في مشروع التطوير الحالي، موفّر Google مفعّل، لكن `site_url` وقائمة Redirect URLs لا تتضمن `https://diraya.hichamdevpro.workers.dev/auth/callback` ولا `dirayadz.com` بعد. لم نغيّر إعدادات Auth في هذه الجلسة؛ أضف عنوان `workers.dev` (أو النطاق النهائي عند شرائه) قبل اختبار تسجيل الدخول.

## 5. النشر

```bash
bun run qa          # Biome + tsc + اختبارات
vp build            # بناء Cloudflare (worker + assets)
bun run deploy      # wrangler deploy
```

- ربط النطاق: Cloudflare → Workers → Custom Domains → `dirayadz.com` و`www`.
- `wrangler.jsonc` يفعّل `nodejs_compat` وobservability.
- لا تنشر للإنتاج دون إذن صريح من المالك.

## 6. الاستيراد الأول للمحتوى

```bash
# معاينة دون كتابة
bun scripts/import-sot.ts

# كتابة (يتطلب SUPABASE_URL و SUPABASE_SECRET_KEY في البيئة)
SUPABASE_URL=... SUPABASE_SECRET_KEY=... bun scripts/import-sot.ts --apply
```

- كل ما يُستورد يكون `draft` بانتظار المراجعة العلمية.
- حالة مشروع التطوير الحالي: لم يُنفّذ `--apply`؛ جداول المحتوى و`import_runs` ما زالت فارغة. الأعداد في dry-run ليست دليلاً على وجود البيانات عن بُعد.
- التشغيل يتطلب `SUPABASE_URL` و`SUPABASE_SECRET_KEY` في بيئة موثوقة متصلة بالمشروع. لا ترسل المفتاح في المحادثة أو تضعه في Git؛ بيئة هذا العمل لا تحتويهما، وموصل Supabase لا يوفّر رفع ملف المحتوى الكبير، لذلك لم يُستورد أي جزء.
- اكتُشفت 34 ممارسة بلا مفتاح إجابة (28 قالباً و6 أسئلة فهم مفتوحة)؛ تبقى مسودات وتحتاج معالجة قبل النشر التفاعلي.
- إعادة التشغيل آمنة (idempotent) ولا تستبدل تعديلات المحرر. بعد الاستيراد، طابق الأعداد في الجداول مع dry-run ثم راجع `import_runs`.

## 7. PWA

- `public/manifest.webmanifest` + `public/icons/*` + `public/sw.js` (يُسجّل في الإنتاج فقط).
- صفحات التنقل network-only؛ عند الانقطاع تظهر صفحة «لا يوجد اتصال». لا تُخزَّن صفحات الحساب/الإدارة أو إجابات المحاولات.
- الأصول الثابتة `/assets` و`/icons` والـmanifest cache-first؛ لا تُخزَّن ردود API أو دوال الخادم.
- استبدل أيقونات placeholder بأصول هوية دِراية النهائية من حزمة العلامة عند تسلّمها.

## 8. الدفع

- بيانات CCP/BaridiMob تبقى فارغة حتى يزوّدنا المالك بالأرقام الرسمية؛ الواجهة تعرض رسالة بديلة عبر قنوات الدعم.
- رفع الوصول: يجب موافقة المالك + `aal2` على الخادم (`approve_payment_order`)، ثم يُولَّد الكود ويُعرض مرة واحدة.
- COD: يُحجز كود مطبوع ثم يؤكد التسليم (`confirm_cod_delivery`) لتفعيل الاشتراك؛ الإرجاع يعيد الكود إلى المخزون.

## 9. المراقبة والنسخ الاحتياطي

- فعّل تنبيهات الأخطاء في Cloudflare Observability وSupabase Logs.
- نسخ احتياطي يومي: `supabase db dump` (انظر `POSTGRES_SCHEMA.md §7`).
- راقب `admin_audit_logs` أسبوعياً و`content_reports` يومياً.
