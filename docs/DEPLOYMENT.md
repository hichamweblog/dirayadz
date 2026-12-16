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

- يتضمن المستودع **17 ملف ترحيل SQL**، و**جميعها مطبّقة على الإنتاج `hmzxismketuqiracixhm`** (16 ديسمبر 2026): الـ14 الأولى حتى `20261215120000_cms_atomic_transactions.sql`، ثم ملفات المرحلة الثالثة:
  - `20261216090000_learning_sessions.sql` — جداول الجلسات + `session_payload` + دوال الدورة الكاملة + ربط الجهاز بـ`auth_session_id`.
  - `20261216091000_rate_limits_and_security.sql` — حدود المعدل داخل SQL، `record_fsrs_review_admin`، حصر قراءة `app_settings`.
  - `20261216092000_cms_content_entities.sql` — العُقد المعرفية والعناصر الرسمية في CMS + هدف التقسيم + `admin_coverage_board` + تهيئة مفاتيح `learning_sessions` و`methodology_frameworks`.
- **اصلاحان فُرِضا أثناء التطبيق** (مُثبتان في ملفات الترحيل وفي الإنتاج معًا):
  1. كان نمط `private.normalize_verb` `'…[]\[\]…]'`، و`\` داخل قائمة POSIX تُنهيها فيصير `*`/`+` كمّات بلا مؤول → خطأ `2201B` عند كل استدعاء. الصيغة الصحيحة `'[].,;:!?«»"()–—*+/-[]'` (`]` أولًا، `[` أخيرًا، بلا شرطة مائلة).
  2. `app_settings.learning_sessions` زُوّد بمفتاح `new_card_per_day: 12` لأن `reviewFlashcardFn` يقرؤه؛ بدونه بقي سقف البطاقات الجديدة ثابتًا مضمّنًا ولا قرار للمالك فيه أثر.
- سجل الترحيلات في الإنتاج (`supabase_migrations.schema_migrations`) فيه 17 صفًا، والثلاثة الجديدة اتُّبِع فيها اصطلاح السطرCOMMAND: `version` = بادئة الملف، `name` = جذر الاسم.
- **التطبيق تم عبر SQL مُنفَّذ مباشرة** (لا `bunx supabase db push`) لعدم توفر `SUPABASE_ACCESS_TOKEN` في بيئة العمل؛ لذا يجب قبل أي نشر مستقبلي التأكد أن `db pull`/`db push` لن يعيد إنشاء الكائنات المذكورة أعلاه بصيغتها القديمة.
- لكل ترحيل سكربت تراجع مستقل في `supabase/rollback/` (حذف الكائنات واستعادة تعريفات الدوال والسياسات السابقة). كلها **قراءة/تعريف فقط بلا بيانات**، ومُتحقَّق من صيغتها بـ`pglast`.
- **الترتيب الإلزامي للنشر:** `db push` ← تشغيل `scripts/db-checks/*.sql` ← `bun run deploy`. لا تُنشر الواجهة قبل الترحيلات: دوال الجلسات و`admin_coverage_board` غير موجودة في الإنتاج، وستفشل الصفحات الجديدة.
- بعد التطبيق، أعد توليد الأنواع (المرجع أعلاه) لأن `database.types.ts` كُتب يدويًا مقابل الترحيلات الجديدة.
- **لا تشغّل `supabase db reset` على الإنتاج.**

## 4. المصادقة (Google OAuth)

1. في Supabase → Authentication → Providers → Google: فعّل وأدخل Client ID/Secret.
2. Redirect URLs:
   - `https://diraya.hichamdevpro.workers.dev/auth/callback`
   - `https://dirayadz.com/auth/callback` (عند تفعيل النطاق النهائي)
   - `http://localhost:3000/auth/callback`
3. لا يوجد نموذج إضافي. الوجهة العادية `/today`، ومع اختيار الشراء `/account/subscription` بعد اجتياز تسجيل الجهاز. عند بلوغ الحد تكون إدارة الأجهزة أولًا.
4. أول حساب مالك: أنشئ الحساب ثم:
   ```sql
   insert into public.admin_roles (user_id, role)
   select id, 'owner' from auth.users where email = 'owner@dirayadz.com';
   ```
5. فعّل TOTP للمالك، ثم افتح `/admin` وأكمل التفعيل من شاشة `MfaGate`.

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
