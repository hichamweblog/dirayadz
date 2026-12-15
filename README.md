# دِراية — العلوم الإسلامية لبكالوريا الجزائر

تطبيق عربي RTL مبني بـ React 19 وTanStack Start وTailwind CSS 4. تعمل أدوات Vite+ على Node، ويعمل التطبيق على Cloudflare Workers. قاعدة Supabase هي المصدر التشغيلي للمحتوى والتقدّم والاشتراكات بعد الاستيراد.

## التشغيل المحلي

استخدم Bun المثبّت في `package.json` وVite+، واضبط بيئة التطوير محليًا وفق `.env.example`. لا تضع أسرار الخادم في متغيرات العميل. استخدم حسابات اختبار مخصصة عند الاتصال بالبيئة المشتركة قبل الإطلاق.

```sh
bun install --frozen-lockfile
vp dev
```

يفتح التطبيق على `http://localhost:3000`. يلزم السماح بعنوان `/auth/callback` المطابق في إعدادات المصادقة. الدخول عبر Google؛ الإدارة تتطلب دوراً مسجلاً وتحققاً ثنائياً.

| الأمر                 | الاستخدام                      |
| -------------------- | ----------------------------- |
| `bun run qa`         | Biome ثم TypeScript ثم Vitest |
| `vp test --run`      | الاختبارات فقط                 |
| `vp build`           | بناء العميل وWorker محلياً     |
| `bun run cf-typegen` | توليد أنواع بيئة Workers      |

## أين أجد التفاصيل؟

- [المتطلبات المرجعية](docs/PRD_v4.1.1_Diraya.md) · [خط الأساس](docs/IMPLEMENTATION_STATUS.md) · [خطة التطوير](tasks/plan.md) · [متابعة التنفيذ](tasks/todo.md).
- [تقرير تجربة الطالب والاشتراك والإدارة ونتائج التحقق](docs/EXPERIENCE_REPORT.md).
- [مسار التعلم](docs/LEARNING_PATH.md) · [بنية البيانات](docs/POSTGRES_SCHEMA.md) · [البيئة والنشر](docs/DEPLOYMENT.md) · [تحقق الإطلاق](docs/LAUNCH_READINESS_CHECKLIST.md).
- `src/routes` للتوجيه، و`src/features` للمكونات والمنطق ودوال الخادم، و`src/components/ui` للعناصر المشتركة، و`supabase/migrations` لتاريخ المخطط. لا تعِد استيراد الأرشيف لتحديث CMS.
