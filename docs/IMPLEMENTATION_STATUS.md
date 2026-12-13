# حالة التنفيذ — منصة دِراية (`Diraya`)

> آخر تحديث: 13 ديسمبر 2026 · النشر النشط: `https://diraya.hichamdevpro.workers.dev` (Worker باسم `diraya` إلى حين ربط `dirayadz.com`).

## 1. ما أُنجز برمجياً

- **النواة والهوية والتصميم:** Tailwind v4 مع رموز الألوان المحددة في `AGENTS.md` وخطوط `Tajawal` و`Readex Pro` و`Amiri` / `Amiri Quran` عند الطلب، وتطبيق تخطيط RTL بالعربية الفصحى على `320px` فأعلى بدون التمرير الأفقي، وPWA Online-First (`public/manifest.webmanifest` و`public/sw.js` لتخزين الأصول الثابتة فقط دون أي بيانات شخصية أو مفاتيح إجابة).
- **المصادقة والأجهزة (`src/features/auth`, `src/features/devices`):**
  - تسجيل دخول Google OAuth فقط عبر `@supabase/ssr` مع التحقق من JWT via `getClaims()` داخل كل Server Function.
  - استخراج اسم الجهاز المقروء تلقائياً via `describeUserAgent(userAgent)` في `session.ts`.
  - دعم حد 4 أجهزة بدون حذف تلقائي (FIFO)، وإظهار قائمة الأجهزة لإدارة وإلغاء أحدها عند الوصول للحد (`DevicesPanel.tsx` و`account.devices.tsx`) مع زر استعادة بتسجيل الخروج المحلي عند سحب صلاحية الجهاز الحالي.
- **الاشتراكات والمدفوعات والأكواد (`src/features/billing`):**
  - إنشاء طلبات CCP / BaridiMob / الدفع عند الاستلام (COD)، ورفع/إعادة رفع وصل الدفع إلى Storage الخاص مع رقم وتاريخ معاملة BaridiMob (`ReceiptUploadForm.tsx`) عبر دالة `submit_payment_receipt` الآمنة (`20261213225000_receipt_and_voucher_rpcs.sql`).
  - عرض حالة الكود الصادر عن كل طلب (`get_my_orders_voucher_status`) مع زر التفعيل المباشر «تفعيل اشتراكي» أو عرض وفك تشفير الكود المملوك للمُشتري (`getOrderVoucherCodeFn`) للإهداء عبر AES-GCM + HMAC-SHA256 على الخادم فقط.
- **تجربة التعلّم (`src/features/learning`, `src/features/dashboard`, `src/features/units`):**
  - صفحة «اليوم» وقائمة الوحدات الـ 18 (مع توضيح دمج الوحدة الوزارية 13 في الوحدة 12) وبقاء الوحدتين 01 و02 مجانيتين وحماية البقية باشتراك الموسم.
  - قارئ الدرس (`LessonReader.tsx`): تتبع إتمام المحاور (`user_section_progress`) وشريط التقدّم الفصلي + حفظ آخر موضع (`touch_unit_progress`)، مع فصل النصوص الشرعية والمصطلحات والجداول والفوائد والأنماط.
  - المراجعة المتباعدة (`ts-fsrs` على الخادم فقط + `buildReviewQueue` و`Africa/Algiers` وتسميات التقييم الأربع): خريطة ذهنية + ملخصات + بطاقات مع عرض اسم الوحدة (`unitTitle`) في المراجعة الشاملة (`review.tsx`) وموعد المراجعة القادمة عند فراغ الطابور.
  - التدريب والامتحان (`PracticeRunner.tsx`, `ExamRunner.tsx`): صفر تسريب للإجابات قبل الإرسال أو الكشف، تصحيح فوري وشرح للمصيب والمخطئ، الأسئلة المفتوحة بالكشف + التقييم الذاتي الثلاثي، وإعادة المحاولة بمعرفات `idempotencyKey` جديدة.
  - زر الإبلاغ عن خطأ مع التقاط `unitId` والتبويب و`itemId`.
- **لوحة الإدارة وCMS (`src/features/admin`, `src/routes/admin/*`):**
  - مصفوفة الصلاحيات (`owner` مع MFA `aal2` و`order_manager` معزول للطلبات والشحنات) وسجل التدقيق `admin_audit_logs`.
  - محرر CMS الشامل (`UnitContentEditor.tsx` والمكونات الفرعية تحت `cms/`): تحرير الوحدات (مع إنشاء وحدة جديدة)، المحاور، العناصر، عقد التعلم، الفقرات، الملخصات، الجداول، التمييزات، النصوص الشرعية، القواعد، الفوائد، البطاقات، الأسئلة، الامتحانات (مع إمكانية حفظ مسودة قبل كتابة الإجابة النموذجية)، وعقد الخريطة الذهنية، مع معاينة الطالب والبحث والتصفية وحفظ واستعادة `content_revisions` دون مسح السجل، والربط المباشر من صفحة البلاغات (`?entity=...&itemId=...`).
  - إدارة الطلبات والأكواد: اختيار كود مطبوع لكل طلب COD على حدة، منع الإجراءات المكررة بعد التسليم/الإرجاع، تصدير CSV لطلبات COD بترميز UTF-8 BOM، والبحث المباشر عن أي كود via `lookupVoucherFn`.
  - إدارة الطلبة والتحليلات: لوحة تفاصيل الطالب (الاشتراكات والطلبات والأجهزة + سحب صلاحية الجهاز وتوثيقه في `admin_audit_logs` + توثيق آلية التجميد) ومؤشرات الأداء (نسبة التحويل، تقدم هدف 2000 مشترك، الإيرادات حسب القناة، نسبة إرجاع COD، أصعب الأسئلة والبطاقات).

## 2. خطوات مطلوبة من المالك لتشغيل الإنتاج الكامل

الكود منشور على Worker `diraya` (`https://diraya.hichamdevpro.workers.dev`)، وتبقى خطوات الاعتماد والبيانات التي تتطلب صلاحيات المالك على Supabase وCloudflare:

1. **تطبيق الحركة الجديدة على Supabase (`hmzxismketuqiracixhm`):**
   ```bash
   supabase link --project-ref hmzxismketuqiracixhm
   supabase db push
   ```
   (لتفعيل `submit_payment_receipt` و`get_my_orders_voucher_status` و`get_purchased_order_voucher` وتحديث `reserve_cod_voucher`).
2. **استيراد محتوى الوحدات الـ 18 (بعد إعداد `SUPABASE_SECRET_KEY` مؤقتاً محلياً فقط أو في `.env.local`):**
   ```bash
   bun scripts/import-sot.ts --apply
   ```
3. **إعداد أسرار Cloudflare Worker (`diraya`):**
   ```bash
   bunx wrangler secret put SUPABASE_SECRET_KEY
   bunx wrangler secret put VOUCHER_HMAC_SECRET
   bunx wrangler secret put VOUCHER_ENCRYPTION_KEY
   bunx wrangler secret put VOUCHER_ENCRYPTION_KEY_VERSION
   ```
   مع حفظ نسخ احتياطية آمنة من مفاتيح `VOUCHER_*` لدى المالك.
4. **إعداد Supabase Auth Redirect URLs (Authentication → URL Configuration):**
   - إضافة `https://diraya.hichamdevpro.workers.dev/auth/callback` (و`https://dirayadz.com/auth/callback` لاحقاً عند شراء النطاق) و`http://localhost:3000/auth/callback`.
5. **تعيين حساب المالك في جدول `admin_roles` وتفعيل TOTP MFA (`aal2`)، وضبط معلومات الدفع في إعدادات `/admin/settings`، وتوفير أيقونات PWA النهائية في `public/icons/`.**
