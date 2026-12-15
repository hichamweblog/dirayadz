# مخطط قاعدة البيانات (PostgreSQL / Supabase)

آخر تحقق: 2026-12-14 · المشروع: `dirayadz` · 13 ترحيلًا متطابقًا محليًا وعن بُعد حتى `20261214200004_align_checkout_and_account_guards`.

> تحتوي القاعدة على منهج مستورد ومحرّر. أرقام قسم المحتوى هي لقطة أرشيفية، راجع [العدّ الفعلي](IMPLEMENTATION_STATUS.md). الترحيلات هي مرجع التواقيع والسياسات، خصوصًا فصل التنفيذ الخاص عن واجهات RPC، ودور `order_manager` المحصور في عمليات الطلبات والتوصيل، وتصحيح قيمة `office` لتوصيل المكتب.

## 1. المبادئ

1. **قاعدة البيانات هي المصدر الوحيد للحقيقة** بعد الاستيراد الأول؛ لا يُعاد كتابة تعديلات المحرر من ملفات JSON.
2. **كل جدول مكشوف عليه RLS** (43 جدولاً، 85 سياسة). لا يوجد جدول عام بلا سياسة صريحة.
3. **مفاتيح الإجابات معزولة**: لا توجد للطلاب سياسة قراءة على `practice_answer_keys` أو `exam_model_answers`؛ تكشف مفاتيح التدريب/الإجابات النموذجية عبر RPC بعد تسليم المحاولة. `exam_sub_questions` أسئلة ظاهرة فقط إذا كان الامتحان منشوراً والوحدة متاحة.
4. **الأدوار في قاعدة البيانات** (`admin_roles`)، وليست في `user_metadata` أو في رمز JWT.
5. **التقدّم والحالة المعرفية مرتبطة بالموسم** (`season_id`)؛ الحساب يعبر المواسم، أمّا التقدّم فيُعاد ضبطه لكل موسم.
6. **الموسم لا يُحذف**؛ يُؤرشف (`is_active = false`) وتبقى بياناته للتاريخ.

## 2. المجموعات

### الهوية والاشتراك
| الجدول | الغرض |
| --- | --- |
| `profiles` | ملف الطالب (البريد، الاسم من Google، الإيقاف). يُنشأ بمُشغِّل عند التسجيل. |
| `admin_roles` | `owner` / `admin` فقط؛ دور `order_manager` تصميم مستقبلي ولا يُمنح حالياً. |
| `registered_devices` | حد أقصى 4 أجهزة، بلا إخلاء تلقائي؛ الإزالة باختيار المستخدم. |
| `seasons` | مواسم البكالوريا (الموسم الحالي `2026-2027`, ينتهي 2027-06-30). |
| `plans` | خطة السعر لكل موسم (`2000` دج افتراضياً). |
| `subscriptions` | اشتراك نشط واحد لكل (مستخدم، موسم). |
| `orders` | طلب شراء (`ccp` / `baridimob` / `cod`) بحالة ومرجع `DR-XXXXXXXX`. |
| `ccp_submissions` | وصل الدفع CCP/BaridiMob (مسار خاص في `payment-receipts` مع بصمة `receipt_sha256` الفريدة، `transaction_ref_norm` الفريد، وأعلام التحقق `fraud_flags`/`server_verified_at` — `20261214090000`). |
| `cod_shipments` | بيانات التوصيل عند الدفع (بلا FIFO). |
| `voucher_batches`, `vouchers` | أكواد `DRY-XXXX-XXXX-XXXX` (تجزئة HMAC + تشفير AES-GCM). |
| `voucher_redemptions` | أثر استعمال كل كود (مع `ip_hash`). |
| `app_settings` | إعدادات المالك (بيانات الدفع، مفتاح `payment`: `baridimobRip`, `ccpAccount`, `ccpKey`, `ccpHolderName`, `ccpWilaya`, `baridimobPhone`, `instructionsAr`). |

### المحتوى
| الجدول | الغرض |
| --- | --- |
| `units` | 18 وحدة تطبيقية تغطي 19 وحدة وزارية؛ بيانات الاستيراد كلها `draft`. |
| `unit_sections` | 81 قسماً للدرس (العنوان، المقدمة، الترتيب). |
| `knowledge_nodes` | العُقد المفاهيمية (235). |
| `official_elements` | العناصر الوزارية (235) مع بيانات التحقق. |
| `lesson_blocks` | 673 مقطع درس (`introduction`/`methodology`/`narrative`/`memorization`). |
| `memorization_summaries` | 127 ملخص حفظ. |
| `content_tables`, `distinction_tables` | 100 جدولاً و40 جدول تمييز. |
| `religious_texts` | 439 نصاً معيارياً غير محجوز للاستيراد؛ تحتفظ `source_kind` بتصنيف المصدر الأصلي. الأنواع الموحّدة: `quran/hadith/athar/figh_text/historical_document`. |
| `unit_rules`, `unit_benefits` | 57 قاعدة منهجية و5 فوائد. |
| `mindmaps`, `mindmap_nodes` | 18 خريطة و306 عقد ذهنية. |
| `flashcards` | 738 بطاقة FSRS. |
| `practice_items`, `practice_choices`, `practice_answer_keys` | 840 سؤالاً، 2,841 خياراً و806 مفتاحاً؛ اختيار واحد/متعدد أو إجابة مفتوحة، وكلها بانتظار المراجعة. |
| `exam_questions`, `exam_sub_questions`, `exam_model_answers` | 385 سؤالاً و387 سؤالاً فرعياً و316 نموذج إجابة؛ النماذج معزولة وتُكشف بعد تسجيل المحاولة. |
| `content_revisions` | نسخ CMS مرتبطة بـ`unit_id` و`entity_table` و`entity_id`، قابلة للتصفية والاستعادة لكل وحدة. |
| `content_reports` | بلاغات الطلاب (علمية/قرآنية/لغوية/سؤال وجواب/تقنية/اقتراح). |
| `import_runs` | سجل كل عملية استيراد وإحصاءاتها. |
| `admin_audit_logs` | سجل تدقيق للعمليات الإدارية الحساسة. |

### حالة التعلّم
جداول التقدّم والمراجعة والمحاولات مرتبطة بـ`user_id` و`season_id`. يقرأ الطالب محاولاته فقط؛ كتابة محاولات التدريب والامتحان محصورة في RPC التحقق والتصحيح لمنع تزوير الدرجات أو حالة كشف النموذج.

## 3. التعدادات (Enums)

`app_role` (`owner|admin`)، `content_status` (`draft|published|archived`)، `unit_tab` (`lesson|review|practice|exam`)، `lesson_block_kind`، `religious_text_kind`، `practice_kind` (`practice|comprehension|drill`)، `exam_question_kind` (`bac|suggested|extraction`)، `self_assessment` (`precise|incomplete|needs_review`)، `payment_method`، `order_status`، `shipment_status`، `voucher_status`، `subscription_source`، `report_kind`، `report_status`.

## 4. الدوال (RPC)

RPCs التي تقرأ/تكتب بيانات الطالب أو الإدارة هي `SECURITY DEFINER` مع `search_path` فارغ ومثبت، وتتحقق من `auth.uid()`؛ ودوال الإدارة تتطلب كذلك `aal2`. دوال RLS `is_admin`/`is_staff` لا تُرجع true إلا بعد TOTP:

| الدالة | الوسائط | الاستخدام |
| --- | --- | --- |
| `submit_practice_attempt` | `p_practice_id, p_choice_ids, p_student_answer, p_idempotency_key` | تصحيح الاختيار الواحد/المتعدد؛ يحفظ الإجابة المفتوحة ويكشف النموذج بعد التسليم. |
| `assess_practice_attempt` | `p_attempt_id, p_assessment` | حفظ التصحيح الذاتي لإجابة مفتوحة بعد الكشف. |
| `record_exam_attempt` | `p_sub_question_id, p_student_answer, p_idempotency_key` | حفظ المحاولة لسؤال فرعي منشور دون كشف النموذج. |
| `reveal_exam_model_answer` | `p_attempt_id` | كشف النموذج بعد المحاولة، مع إعادة التحقق من نشر السؤال وإتاحة الوحدة. |
| `assess_exam_attempt` | `p_attempt_id, p_assessment` | تقييم ذاتي (دقيق/ناقص/يحتاج مراجعة). |
| `record_fsrs_review` | `p_card_id, p_rating, p_review_event_id, p_state, p_due_at, p_log, p_model_version` | جدولة FSRS على الخادم. |
| `redeem_voucher` | `p_code_hash, p_ip_hash` | تفعيل كود مع منع التكرار. |
| `activate_order_voucher` | `p_order_id` | تفعيل كود الطلب بعد الموافقة. |
| `approve_payment_order` | `p_order_id, p_code_hash, p_code_encrypted, p_key_version` | موافقة المالك (تتطلب `aal2`). |
| `reject_payment_order` | `p_order_id, p_reason` | رفض الطلب. |
| `touch_unit_progress` | `p_unit_id, p_tab, p_item_id` | تسجيل فتح التبويب/العنصر. |
| `submit_payment_receipt` | `p_order_id, p_receipt_path, p_receipt_mime, p_transaction_ref, p_transaction_at, p_receipt_sha256` | حفظ/تحديث وصل CCP أو BaridiMob مع منع تكرار بصمة الملف أو مرجع العملية وتصفير `server_verified_at` لإلزام مسار الفحص الخادمي (`20261214090000`). |
| `get_my_orders_voucher_status` | `—` | إرجاع حالة كود الاشتراك المرتبط بكل طلب للمستخدم فقط دون كشف `code_hash` أو `code_encrypted` (`20261213225000`). |
| `get_purchased_order_voucher` | `p_order_id` | إرجاع بيانات الكود المشفّر للطلب المملوك والمفعل لصاحب الشراء (`purchased_by`) ليُفك تشفيره على الخادم فقط (`20261213225000`). |
| `reserve_cod_voucher` | `p_order_id, p_voucher_id` | حجز كود مطبوع (`available` ← `reserved`) ونقل حالة الشحنة إلى `confirmed` مع منع الحجز المزدوج. هوية المنفّذ من سياق الطلب. |
| `is_owner_account` | `—` | يتحقق من دور `'owner'` في `admin_roles` لمنح المالك معاينة كل الوحدات (المجانية والمدفوعة والمسودات) كطالب (`20261214080000`). |
| مساعدات RLS | `can_access_unit`, `has_active_subscription`, `has_aal2`, `is_admin`, `is_owner_account`, … | تقييم الصلاحيات في السياسات. |

## 5. المشغّلات

- `registered_devices_limit` → يمنع الجهاز الخامس (`SECURITY DEFINER`).
- `*_updated_at` → تحديث `updated_at` لكل جدول ذي عمود زمني.
- `handle_new_user` → إنشاء `profiles` عند أول دخول.

## 6. RLS باختصار

- الطالب يقرأ الوحدات `published` فقط، ومنها `is_free = true` أو باشتراك نشط، بينما يقرأ حساب المالك (`is_owner_account()`) جميع الوحدات غير المحذوفة ومسوداتها لأغراض المراجعة.
- جداول مفاتيح الإجابة: **صفر سياسات قراءة للطلاب**؛ الوصول عبر RPC فقط. محاولات الطالب للقراءة الذاتية؛ لا كتابة مباشرة لمحاولات التدريب/الامتحان.
- `orders`/`ccp_submissions`/`vouchers`: قراءة/كتابة لصاحب الطلب فقط + الموظفين.
- `content_revisions`, `admin_audit_logs`, `import_runs`: قراءة وكتابة إضافة فقط للإدارة؛ لا سياسات تحديث أو حذف للسجل التاريخي.
- التخزين: `payment-receipts` خاص؛ القراءة للمالك/الموظفين وصاحب الطلب فقط.

## 7. النسخ الاحتياطي والاستعادة

```bash
# نسخة دورية (يومياً) بمفتاح الخدمة
supabase db dump --project-ref <ref> -f backups/diraya-$(date +%F).sql
# استعادة إلى مشروع اختبار
psql "$DATABASE_URL" -f backups/diraya-2026-12-13.sql
```

- احتفظ بالنسخ 30 يوماً على الأقل، وخارج نفس المزوّد.
- **لا تُجرى أي عملية حذف/إعادة تعيين على الإنتاج** دون إذن صريح من المالك.
- أسرار الأكواد (`VOUCHER_*`) يجب نسخها في خزنة منفصلة؛ فقدانها يعني تعذّر فك الأكواد المطبوعة.
