# دِراية (<bdi>Diraya</bdi>) — العلوم الإسلامية لبكالوريا الجزائر

منصة ويب تعليمية عربية (<bdi>RTL</bdi>) مصمّمة وفق نهج **الهاتف أولًا (<bdi>Mobile-First</bdi>)** لطلبة السنة الثالثة ثانوي (بكالوريا الجزائر) في مادة **العلوم الإسلامية**.

> **العنوان الرئيسي:** «تعلّم كيف تُجيب، لا ماذا تحفظ فقط.» · **وعد العلامة:** «دِراية: من الحفظ إلى الإجابة المنهجية.» · **منهج التعلّم:** «افهم. احفظ. تدرب. أجب بمنهجية.»

---

## الهوية البصرية (<bdi>Neo-Brutalism</bdi>)

مرجع الهوية البصرية وصوت العلامة هو [دليل دِراية v7](docs/diraya-brand-kit-v7.html)؛ أما قيم التصميم المنفّذة فتُدار في الملفات المشار إليها أدناه. تعتمد دِراية نظام **نيو-بروتاليست مسطّح (<bdi>Flat Neo-Brutalism</bdi>)** في الوضع النهاري فقط دون وضع ليلي أو تدرجات أو صور:

- **ألوان ورقية وحبرية عالية التباين:** خلفية ورقية كريمية (`#FBF7EE`)، بطاقات بيضاء (`#FFFFFF`) وناعمة (`#EAF0FF` / `#F5EFE2`)، حبر داكن (`#122D52`)، أزرق أساسي (`#2F55E0`)، ثانوي (`#006575`)، ولمسات محدودة من الأصفر (`#FFD34D`) والسماوي (`#39D5DC`) مع نص حبر `#122D52` فوقهما.
- **حدود وظلال صلبة وتفاعل ملموس:** حدود حبرية بسمك `2px` (`--color-border`)، زوايا `8px` للأزرار والحقول و`12px` للبطاقات، وظلال إزاحة صلبة دون تمويه (`--shadow-hard-sm` `3px`، `--shadow-hard` `4px`، `--shadow-hard-lg` `6px`) مع حركة دفع/ضغط ملموسة تحترم `prefers-reduced-motion`.
- **الخطوط والزخرفة:** عناوين بـ <bdi>Tajawal</bdi> (`700/800`)، واجهة ومتن بـ <bdi>Readex Pro</bdi> (`16–20px`)، وخطّا <bdi>Amiri Quran</bdi> و<bdi>Amiri</bdi> عند الطلب فقط لبطاقات الآيات والأحاديث، مع زخارف <bdi>SVG</bdi> هندسية داخلية في [`Decorative.tsx`](src/components/ui/Decorative.tsx).
- **المصدر الحي للتصميم:** [`src/styles/tokens.css`](src/styles/tokens.css)، [`src/styles.css`](src/styles.css)، [`src/components/ui/primitives.tsx`](src/components/ui/primitives.tsx)، و[`src/components/ui/Sheet.tsx`](src/components/ui/Sheet.tsx).

---

## المعمارية والتقنيات

- **الواجهة والخادم (<bdi>SSR / Server Functions</bdi>):** <bdi>React 19</bdi> + <bdi>TanStack Start</bdi> + <bdi>Tailwind CSS v4</bdi> + <bdi>Zod v4</bdi>.
- **أدوات التطوير ومدير الحزم:** <bdi>Bun</bdi> مدير الحزم (`bun.lock`) + <bdi>Vite+</bdi> (`vp`) على <bdi>Node.js</bdi> + <bdi>Biome</bdi> للتنسيق والفحص (`oxlint`/`oxfmt` مستبعدان لقيود المعالج).
- **بيئة الإنتاج:** <bdi>Cloudflare Workers (`workerd`)</bdi> عبر `@cloudflare/vite-plugin` و`wrangler`.
- **قاعدة البيانات والمصادقة والتخزين:** <bdi>Supabase PostgreSQL</bdi> (مع تفعيل <bdi>RLS</bdi> على جميع الجداول المكشوفة) + <bdi>Google OAuth (PKCE + @supabase/ssr)</bdi> + <bdi>Private Storage</bdi> لوصولات الدفع.
- **التكرار المتباعد:** <bdi>`ts-fsrs`</bdi> بحساب خادمي وحدود يومية مضبوطة بتوقيت <bdi>`Africa/Algiers`</bdi>.

---

## الحالة الحالية للوحدات والمزايا

- **مسارات عامة:** الصفحة التعريفية `/` (استعراض المنهج والسعر المباشر من القاعدة دون كشف محتوى مدفوع)، `/terms`، `/privacy`، `/health`.
- **تجربة الطالب (`src/routes/_app/*`):**
  - الوجهات الأربع: **اليوم** (`/today`)، **الوحدات** (`/units`: فهرس الوحدات؛ التدريب والامتحان عبر **جلسات** يبنيها الخادم، بلا بنك أسئلة يختار منه الطالب)، **المراجعة** (`/review`)، **حسابي** (`/account`، `/account/subscription`، `/account/devices`).
  - صفحة الوحدة (`/units/$unitId`) بنظرة عامة `?tab=overview` وتبويبات: `الدرس`، `المراجعة` (خريطة ذهنية تفاعلية + ملخص حفظ + بطاقات ثلاثية الأبعاد)، `التدريب` (سؤال بسؤال وتعليل فوري)، `الامتحان` (محاولة ثم كشف النموذج ثم تقييم ذاتي دون تسريب إجابات)، مع زر البلاغات الموحد.
  - حد أقصى **4 أجهزة مسجّلة** دون طرد تلقائي (<bdi>NO FIFO</bdi>).
- **الاشتراك والأكواد:**
  - **اشتراك موسم البكالوريا** (`2,000` دج افتراضيًا من القاعدة، صالح حتى **30 جوان**؛ الوحدتان `01` و`02` مجانيتان).
  - محرك أكواد موحّد `DRY-XXXX-XXXX-XXXX` (<bdi>HMAC-SHA256</bdi> + <bdi>AES-GCM</bdi>) يدعم الإهداء، ومراجعة وصولات <bdi>CCP/BaridiMob</bdi> الخاصة (مع بصمة <bdi>SHA-256</bdi> ومنع تكرار رقم العملية)، وتأكيد تسليم وإرجاع <bdi>Yalidine COD</bdi> يدويًا في معاملات ذرّية.
- **الإدارة ونظام إدارة المحتوى (`/admin/*`):**
  - صلاحيات `owner` / `admin` / `order_manager` مع تحقق <bdi>TOTP (`aal2`)</bdi> وسجل تدقيق `admin_audit_logs`.
  - محرر <bdi>WYSIWYG</bdi> متكامل بـ **9 دوال <bdi>PostgreSQL</bdi> ذرّية (`cms_*`)**، حفظ فوري للمحتوى مع نسخ تاريخية قابلة للاستعادة `content_revisions` (بما فيها حذف واستعادة التدريب والامتحان المركب)، حماية تزامن المحررين (`CONCURRENT_EDIT`)، حماية المسودات، لوحة تغطية الطبقة المرجعية (`/admin/coverage`)، ومحرّر العُقد المعرفية والعناصر الرسمية داخل تبويب «الطبقة المرجعية» لكل وحدة.

---

## هيكل المشروع

```text
src/
  routes/          # مسارات TanStack Start العامة والطالب (_app) والإدارة (admin)
  features/        # شرائح عمودية: access, admin, auth, billing, dashboard, devices, landing, learning, legal, units
  components/
    layout/        # AppNav, Brand, icons
    ui/            # primitives, Sheet, Decorative
  lib/             # dates, env, errors, launch-readiness, support-links, fsrs/, security/, supabase/
  styles/          # tokens.css (Newbrutalism design tokens)
supabase/
  migrations/      # 17 ملف ترحيل SQL (المصدر المعتمد للبنية والسياسات والدوال) — 14 مطبّقة، و3 للمرحلة الثالثة لم تُطبَّق
  rollback/        # تراجع مكتوب لكل ترحيل من الثلاثة الجديدة
scripts/           # import-sot.ts (استيراد أولي فقط), launch-check.ts, db-checks/ (فحوص SQL للقراءة فقط)
source_of_truth/   # ملفات JSON الأرشيفية للاستيراد الأولي فقط
```

---

## التشغيل المحلي والأوامر

اضبط متغيرات البيئة وفق `.env.example` (ولا تضع أسرار الخادم في متغيرات `VITE_*`)، مع السماح بـ `/auth/callback` في إعدادات <bdi>Google OAuth / Supabase</bdi>:

```sh
bun install --frozen-lockfile
vp dev
```

| الأمر                   | الاستخدام                                                                  |
| ---------------------- | ------------------------------------------------------------------------- |
| `vp dev`               | تشغيل خادم التطوير المحلي (`http://localhost:3000`)                       |
| `bun run qa`           | بوابة الجودة الكاملة (`biome check .` + `tsc --noEmit` + `vp test --run`) |
| `vp test --run`        | تشغيل اختبارات الوحدات عبر <bdi>Vitest</bdi>                              |
| `bun run launch:check` | التحقق من تهيئة متغيرات الإطلاق والأسرار (دون طباعتها)                       |
| `vp build`             | بناء حزمة العميل و<bdi>Cloudflare Worker SSR</bdi>                        |
| `bun run cf-typegen`   | إعادة توليد أنواع روابط <bdi>Cloudflare Workers</bdi>                     |
| `bun run deploy`       | النشر عبر `wrangler deploy` (**يتطلب إذن المالك الصريح**)                 |

---

## الوثائق المرجعية

- [دليل الوكلاء والمعايير الهندسية](AGENTS.md)
- [دليل العلامة ونظام التصميم v7](docs/diraya-brand-kit-v7.html)
- [وثيقة متطلبات المنتج (PRD v4.1.1)](docs/PRD_v4.1.1_Diraya.md)
- [بنية قاعدة البيانات والدوال (PostgreSQL / Supabase)](docs/POSTGRES_SCHEMA.md)
- [النشر والبيئة (Cloudflare Workers + Supabase)](docs/DEPLOYMENT.md)
- [تقرير التجربة والتحقق](docs/EXPERIENCE_REPORT.md)
- [قائمة جاهزية الإطلاق](docs/LAUNCH_READINESS_CHECKLIST.md)
- [خطة التنفيذ ومعايير القبول](tasks/plan.md) · [متابعة البنود](tasks/todo.md)
