# النشر والبيئة (Cloudflare Workers + Supabase)

النطاق المؤقت الفعّال: `https://diraya.hichamdevpro.workers.dev` (إلى حين شراء وربط `dirayadz.com`) · المشروع: TanStack Start على Cloudflare Workers · قاعدة البيانات: Supabase (Postgres + Auth + Storage).

> **مرجع الهوية البصرية الحالية:** [دليل العلامة ونظام التصميم v7](diraya-brand-kit-v7.html). هذه الوثيقة مرجع النشر والبيئة.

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
- أسرار Worker مستقلة عن أسرار Supabase. تحقّق من توفر الأسماء المطلوبة في بيئة التشغيل قبل فحص التفعيل. لا تستنتج حالتها من إعدادات المستودع.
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

- تسجل هذه الوثيقة أن SEC-11 `20261217221630_revoke_unsafe_public_table_privileges` وSEC-12 `20261218104458_enforce_enrollment_end_on_payment_rpc` طُبّقا على مشروع الإنتاج، وأن سجلّه كان يحتوي 29 ترحيلًا. تحتوي الشجرة الحالية على **34 ملف ترحيل**؛ توجد خمسة ملفات أحدث من SEC-12، ولم تُطابق حالتها مع قاعدة الإنتاج في هذا التحديث. لا تفترض أنها مطبقة؛ افحص `supabase migration list --linked` على البيئة المعتمدة قبل أي نشر لقاعدة البيانات.
- أحدث ملف في الشجرة هو `20261219081425_fix_yalidine_rate_import_delete.sql`. وجوده في المستودع لا يثبت تطبيقه على أي قاعدة بعيدة.
- ترحيل `20261217221630_revoke_unsafe_public_table_privileges.sql` يسحب `TRUNCATE` و`REFERENCES` و`TRIGGER` و`MAINTAIN` من أدوار API، لأنها تتجاوز حماية RLS أو لا يحتاجها التطبيق. تحقّق بعد تطبيقه من زوال هذه المنح عن الجداول العامة والافتراضية مع بقاء منح `SELECT` و`INSERT` المعتادة. لا تملك هذه الصلاحيات تراجعًا آمنًا؛ لا تعِد منحها لـ`anon` أو`authenticated`. يتضمن `scripts/db-checks/02_rls_roles.sql` فحصًا للمنح الحالية والافتراضية ولشرط SEC-12.
- لا تطبق ترحيلات أخرى للإنتاج دون موافقة صريحة وخطة اختبار.
- لا تطبق ترحيلات أو تنشر تغييرات من هذا الفرع للإنتاج دون موافقة صريحة وخطة اختبار.
- إصلاحات الإنتاج التاريخية الواردة في تقارير المراحل السابقة موثقة كتغييرات سابقة؛ لا تعِد تطبيق SQL يدويًا. قبل أي نشر لقاعدة البيانات، افحص `supabase migration list --linked` على بيئة معتمدة وقارن النتيجة بالملفات الحالية.
- توجد ملفات تراجع **لبعض** الترحيلات فقط في `supabase/rollback/`، وليست تغطية كاملة لكل 34 ترحيلًا. لا تفترض قابلية التراجع عن أي ترحيل، واختبر التراجع على نسخة منفصلة قبل استعماله.
- **الترتيب المرجعي للإصدار:** مراجعة قائمة الترحيلات ← تطبيق الترحيلات المراجعة على بيئة تطوير/اختبار ← تشغيل `scripts/db-checks/*.sql` واختبارات الصلاحيات ← اختبار التطبيق ← نشر الواجهة. لا تنفّذ أي خطوة على قاعدة الإنتاج أو deploy دون إذن صريح.
- `src/lib/supabase/database.types.ts` يحتاج توليدًا دوريًا من مشروع تطوير معتمد ومقارنة التغيير؛ لا تولّده من مشروع الإنتاج.
- **لا تشغّل `supabase db reset` على الإنتاج.**

## 4. المصادقة (Google OAuth)

1. في Supabase → Authentication → Providers → Google: فعّل وأدخل Client ID/Secret.
2. Redirect URLs:
   - `https://diraya.hichamdevpro.workers.dev/auth/callback`
   - `https://dirayadz.com/auth/callback` (عند تفعيل النطاق النهائي)
   - `http://localhost:3000/auth/callback`
3. أكد المالك في 19 ديسمبر 2026 تفعيل تسجيل البريد الإلكتروني في Supabase للتجربة فقط، وليس قرارًا لطريقة الدخول النهائية. واجهة التطبيق الحالية تبدأ Google OAuth فقط؛ تفعيل مزود البريد في Supabase وحده لا يضيف نموذج دخول بالبريد. لا تعتمد على إعداد الاختبار للإنتاج، وتحقق من مزودي الهوية الفعليين على البيئة التي ستُفتح.
4. لا يوجد نموذج بيانات إضافي للتسجيل. الوجهة العادية `/today`، ومع اختيار الشراء `/account/subscription` بعد اجتياز تسجيل الجهاز. عند بلوغ الحد تكون إدارة الأجهزة أولًا.
5. أول حساب مالك: أنشئ الحساب ثم:
   ```sql
   insert into public.admin_roles (user_id, role)
   select id, 'owner' from auth.users where email = 'owner@dirayadz.com';
   ```
6. فعّل TOTP للمالك، ثم افتح `/admin` وأكمل التفعيل من شاشة `MfaGate`.

- راجع `site_url` وقائمة Redirect URLs عند تغيير النطاق. لا يثبت نجاح تحميل الصفحة العامة اكتمال المصادقة.

## 5. النشر

```bash
bun run qa            # Biome + tsc + اختبارات
bun run launch:check  # فحص متغيرات الإطلاق والأسرار
vp build              # بناء Cloudflare (worker + assets)
bun run deploy        # wrangler deploy
```

- ربط النطاق: Cloudflare → Workers → Custom Domains → `dirayadz.com` و`www`.
- `wrangler.jsonc` يفعّل `nodejs_compat` وobservability وsource maps الخادم.
- لا تنشر للإنتاج (`supabase db push` أو `bun run deploy`) دون إذن صريح من المالك.

## 6. الاستيراد الأول للمحتوى

```bash
# معاينة دون كتابة
bun scripts/import-sot.ts

# كتابة (يتطلب SUPABASE_URL و SUPABASE_SECRET_KEY في البيئة)
SUPABASE_URL=... SUPABASE_SECRET_KEY=... bun scripts/import-sot.ts --apply
```

- كل ما يُستورد يكون `draft` بانتظار المراجعة العلمية.
- هذه الخطوات لتهيئة مشروع فارغ فقط. المشروع المرتبط يحتوي بالفعل على محتوى تم تحريره. لا تعِد تشغيل الاستيراد لمطابقة أرقام الأرشيف، ولا تستبدل تعديلات CMS.

## 7. PWA (Online-First)

- `public/manifest.webmanifest` + `public/icons/*` + `public/sw.js` (`diraya-v4`، يُسجّل في الإنتاج فقط) + `public/_headers`:
  - رؤوس أمان ثابتة لكل الأصول (`X-Content-Type-Options: nosniff`، `Referrer-Policy`، `Permissions-Policy`، `Cross-Origin-Resource-Policy`).
  - `Cache-Control: public, max-age=31536000, immutable` لـ`/assets/*`، و`max-age=86400` لـ`/icons/*`، و`no-cache` لـ`/sw.js` و`/manifest.webmanifest`.
  - **CSP ليست في هذا الملف**: تحتاج `nonce` لكل طلب، فتُضبط في `src/server.ts` (تطوير: `…-Report-Only`، إنتاج: سياسة نافذة). راجع `src/lib/security/headers.ts`.
- **لا تُخبَّأ صفحات الجلسة**: كل استجابة ديناميكية تحمل `Cache-Control: private, no-store` (المحاولة السابقة تُستأنف من الخادم عبر `start_learning_session`، والمسودات تبقى في `sessionStorage` فقط).
- طلبات التنقل `network-only`: عند الانقطاع تظهر رسالة عربية («لا يوجد اتصال» على الخلفية `#FBF7EE` والحبر `#122D52`) مع بقاء مسودات التبويب مفتوحة دون تخزين صفحات الحساب/الإدارة أو إجابات المحاولات.
- تُخزّن الأصول الثابتة فقط (`/assets/` و`/icons/` و`/manifest.webmanifest`)؛ لا تُخزّن ردود `/api/` أو `/_serverFn/`.
- أيقونات PWA مولدة من `public/brand-mark.svg` على الخلفية الكريمية `#FBF7EE` (وضع نهاري Neo-Brutalist موحّد).

## 8. الدفع

- بيانات CCP/BaridiMob تبقى محفوظة في إعدادات المنصة (`app_settings`)؛ تعرض الواجهة رسالة بديلة عبر قنوات الدعم عند غيابها.
- رفع الوصول: يتطلب موافقة المالك أو `order_manager` + `aal2` على الخادم (`approve_payment_order`)، ثم يُولَّد الكود ذرّيًا مع زر «تفعيل اشتراكي» وخيار الإهداء.
- COD: يُحجز كود مطبوع (`reserved`) ثم يؤكد التسليم (`confirm_cod_delivery` ← `delivered` وتفعيل الكود `active`)؛ عند الإرجاع ينفّذ `confirm_cod_return` لإبطال الكود نهائيًا (`revoked`) ضمن سجل التدقيق.

## 9. المراقبة والنسخ الاحتياطي

- فعّل تنبيهات الأخطاء في Cloudflare Observability وSupabase Logs.
- نسخ احتياطي يومي: `supabase db dump` (انظر `POSTGRES_SCHEMA.md §7`).
- راقب `admin_audit_logs` أسبوعياً و`content_reports` يومياً.
