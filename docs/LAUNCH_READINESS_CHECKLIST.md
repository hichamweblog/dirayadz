# قائمة جاهزية الإطلاق

آخر تحديث: 16 ديسمبر 2026 (المرحلة الثالثة — جلسات التعلّم، حدود المعدل، الطبقة المرجعية في CMS)

> توثّق هذه القائمة ما تم التحقق منه محليًا مقابل ما لا يزال مشروطًا بحسابات Google فعلية، أو إذن المالك للدفع والنشر، أو تجربة على هاتف فعلي وشبكة ميدانية.

## 1. قيد التنفيذ الخارجي وإذن المالك

| البند | الحالة الحالية | المتطلب للإغلاق |
| --- | --- | --- |
| ربط النطاق الرسمي | مؤجّل بوضوح | شراء `dirayadz.com` وربطه بـ Cloudflare Worker (تحديث `site_url` وRedirect URLs). |
| Google OAuth والعودة إلى `/auth/callback` | مسار الزر ومُعالج العودة مفحوصان؛ يتطلب جلسات حية | حسابات Google اختبارية منفصلة على البيئة المنشورة (`طالب`، `مشترك`، `مالك`، `order_manager`). |
| عزل الطلاب والتعلّم عبر الأجهزة | معزول ومختبر بالكامل في PostgreSQL محليًا (`ALL_DB_INVARIANTS_PASSED`) | التحقق الحي في المتصفح بجلسات Google متعددة الأجهزة. |
| اشتراك <bdi>CCP / BaridiMob</bdi> والوصولات | اختُبرت المعاملات وبصمة `receipt_sha256` والرفض والإهداء في القاعدة محليًا | وصل اختبار ومراجعة وموافقة حية عبر لوحة الإدارة. |
| <bdi>COD</bdi> والتسليم والإرجاع (<bdi>Yalidine</bdi>) | اختُبر الحجز والمنع قبل التسليم والتفعيل والإبطال (`revoked`) في القاعدة محليًا | طلب تجريبي حي ومراجعة قالب CSV مع حساب التاجر الفعلي. |
| التزامن و<bdi>Idempotency</bdi> | أُثبتت معاملات القاعدة (`ROLLBACK`، `CONCURRENT_EDIT`، إعادة الموافقة/التفعيل) | اختبار إعادة الإرسال والشبكة الضعيفة على Worker المنشور. |
| الأجهزة وتعليق الحساب | أُثبت حد 4 أجهزة (<bdi>NO FIFO</bdi>) ومنع فك الحظر وتعليق الموقوف في القاعدة | جلسات متصفح متعددة بحسابات فعلية. |
| <bdi>MFA</bdi> للمالك والصلاحيات | أُثبت قيد `aal2` وعزل `order_manager` على دوال `private.*` محليًا | تفعيل TOTP فعلي على حساب المالك والتحقق عبر `MfaGate`. |
| <bdi>CMS</bdi> الذرّي والنشر والترحيل رقم 14 | دُفع الترحيل رقم 14 للإنتاج؛ ورُفعت نسخة Worker `7e97b069...` على المعاينة؛ تفعيل المرور محجوب مؤقتًا من Cloudflare (`500 / code: 10013`) | إعادة `bun run deploy` أو تفعيل النسخة من لوحة Cloudflare عند تعافي `/deployments`، ثم اختبار حي مع MFA. |
| الإتاحة والأداء والراحة على هاتف حقيقي | اجتازت الفحوص الآلية (`pa11y` = 0، `axe-core` = 0، `Lighthouse 96/100/100`، `320–1366px`) | قراءة بشرية متصلة وفحص `TalkBack`/`VoiceOver` وشبكة 3G/4G حقيقية على هاتف فعلي. |
| النسخ الاحتياطي والاستعادة | لم يُنفّذ | أخذ نسخة `supabase db dump` وتجربة استعادة في مشروع اختبار مستقل. |
| التنبيهات والمراقبة وقنوات الدعم | `observability` مفعّل في `wrangler.jsonc` | ربط تنبيهات Cloudflare/Supabase ومراجعة قنوات الدعم وبيانات التحويل الرسمية. |
| المراجعة القانونية والخطوط | صفحتا `/terms` و`/privacy` مفعّلتان كمسودة داخلية | مراجعة قانونية جزائرية ومراجعة ترخيص الخطوط قبل فتح البيع. |
| **ترحيلات المرحلة الثالثة (15/16/17)** | مكتوبة ومحقَّقة نحويًا بـ`pglast` + سكربتات تراجع في `supabase/rollback/`؛ **لم تُطبَّق على الإنتاج** | `bunx supabase db push` على فرع/ staging، ثم تشغيل `scripts/db-checks/*.sql`، ثم إذن المالك للدفع للإنتاج. |
| **فحوص SQL الحيّة (`scripts/db-checks`)** | صيغت 3 سكربتات؛ نُفِّذت فحوص السياسات على الإنتاج قراءة-only ونجحت (لا سياسات قراءة مفتوحة، لا كتابة لـ`anon`، صفر صفوف حساسة مرئية لـ`authenticated`) | إعادة تشغيل السكربتات الثلاثة كاملة **بعد** تطبيق الترحيلات (بعضها يفشل عمدًا قبلها) على staging. |
| **رؤوس الأمان (SEC-06)** | مُطبَّقة: CSP بـ`nonce` لكل طلب في `src/server.ts` + رؤوس ثابتة في `public/_headers`؛ تحقّق محلي على `vp preview` (`NODE_ENV=production`): السكربتات المضمّنة تحمل nonce ولا `unsafe-inline` في `script-src` | إعادة الفحص على النطاق الحقيقي (HSTS يُرسل للنطاق المخصص فقط) ومراقبة تقارير CSP أسبوع قبل التحويل من report-only. |
| **إبطال الجهاز في RLS (SEC-03)** | `registered_devices.auth_session_id` + `private.current_device_ok()` داخل `can_access_unit` (الهجرة 15) | تطبيق الترحيل، ثم اختبار إبطال جهاز من لوحة الإدارة ومحاولة قراءة محتوى مدفوع بنفس JWT قبل انتهائه. |
| **جدولة FSRS من الخادم (SEC-02)** | `record_fsrs_review_admin` بصلاحية `service_role`؛ سُحبت `record_fsrs_review` من `authenticated`/`anon` (الهجرة 16) | تطبيق الترحيل + تشغيل `scripts/db-checks/02_rls_roles.sql` + مراجعة المصادقة عبر واجهة المراجعة الحية. |

---

## 2. الفحوص الآلية والمحلية المنجزة (16 ديسمبر 2026)

- **`bun run qa`:** نجاح (`biome check` على 237 ملفًا دون ملاحظات + `tsc --noEmit` + 34 ملف اختبار / 160 اختبارًا عبر Vitest).
- **`bunx vp build`:** نجاح بناء العميل + Worker (شمل مسارات المرحلة الثالثة `/units/$unitId` بجلسات و`/admin/coverage`).
- **تحقق رؤوس الأمان محليًا:** على `vp preview` مع `NODE_ENV=production` أعادت `/` ترويسة
  `Content-Security-Policy` فيها `script-src 'self' 'nonce-…'` دون `unsafe-inline`، ووسوم
  `<script nonce=…>` المطابقة، إضافة إلى `X-Content-Type-Options` و`Referrer-Policy` و`X-Frame-Options`
  و`Permissions-Policy`؛ وفي التطوير تُرسل السياسة `…-Report-Only` حتى لا يكسر HMR التحميل.
- **فحوص السياسات على الإنتاج (قراءة فقط، عبر `supabase` API):** RLS مفعّل على 43 جدولًا، لا سياسة
  قراءة بلا شرط، لا سياسة كتابة لـ`anon`، وصفر صفوف من `practice_answer_keys`/`exam_model_answers`/
  `practice_attempts`/`vouchers` مرئية بدور `authenticated`.
- **`bun run launch:check`:** نجاح التحقق من تهيئة متغيرات Supabase وأسرار الأكواد وObservability دون طباعة الأسرار.
- **`vp build` و`wrangler deploy --dry-run`:** نجاح بناء حزمة العميل وCloudflare Worker SSR (`2873.02 KiB` / `631.46 KiB gzip`) دون نشر.
- **قواعد PostgreSQL المحلية (`ALL_DB_INVARIANTS_PASSED`):** التحقق الكامل عبر الترحيلات الـ14 من RBAC/`aal2`، التزامن، حذف/استرجاع المركب، RLS المحتوى ومفاتيح الإجابات، 4 أجهزة، CCP/COD، الإهداء، وتجديد الموسم.
- **الإتاحة والأداء الآلي على `wrangler dev` (`http://127.0.0.1:3000`):**
  - مسارات `/` و`/terms` و`/privacy` و`/health` تعيد `200 OK`، وإعادة توجيه `/today` دون جلسة تعمل دون تسريب أو تجاوز أفقي.
  - `pa11y@9.1.1` (`WCAG2AA`): `0` مخالفات عبر جميع المسارات العامة الأربع.
  - `axe-core` (`wcag22aa`): `0` مخالفات عبر المقاسات `320px` و`390px` و`640px` (تكبير `200%`) و`1366px` مع `CLS = 0` و`LCP = 384ms` محليًا.
  - `Lighthouse` على `/`: الأداء **`96`**، الإتاحة **`100`**، أفضل الممارسات **`100`** (`LCP 1.6s`، `FCP 1.6s`، `TBT 200ms`، `CLS 0`).

---

## 3. أوامر التحقق والنشر المرجعية

```bash
bun run qa
bun run launch:check
vp build
bunx supabase migration list --remote

# بعد إذن المالك فقط — الترتيب إلزامي: الترحيلات ثم الفحوص ثم النشر
# bunx supabase db push
# supabase db query --linked -f scripts/db-checks/01_answer_leak.sql
# supabase db query --linked -f scripts/db-checks/02_rls_roles.sql
# supabase db query --linked -f scripts/db-checks/03_sessions_and_limits.sql
# bun run deploy
```

> الترحيلات 15/16/17 **لا تُطبَّق تلقائيًا**؛ وسكربتات `scripts/db-checks` تفشل عمدًا قبل تطبيقها
> (تفتقد جداول الجلسات وحدود المعدل). التراجع المتوفر لكل ترحيل في `supabase/rollback/`.
