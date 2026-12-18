# مخطط قاعدة البيانات (`PostgreSQL` / `Supabase`)

آخر تحديث: 18 ديسمبر 2026 · المشروع: `dirayadz` (`hmzxismketuqiracixhm`). لم يُطبّق ترحيل أسعار ياليدين الجديد على قاعدة الإنتاج بعد، وتعذّر التحقق من سجل الترحيلات البعيد في هذه الجلسة؛ راجع الحالة قبل تطبيق أي ترحيل.

> تحتوي قاعدة البيانات على المنهج المستورد والمحرّر. الترحيلات داخل `supabase/migrations/` هي المرجع النهائي للجداول والسياسات والتواقيع (بما فيها دوال `private.*` المعزولة عن `public.*`، ودور `order_manager`، ومعاملات `cms_*` الذرّية).
> **مرجع الهوية البصرية الحالية:** [دليل العلامة ونظام التصميم v7](diraya-brand-kit-v7.html)؛ لا يغيّر هذا المرجع مسؤولية هذه الوثيقة عن مخطط البيانات.

## 1. المبادئ الحاكمة

1. **قاعدة البيانات هي مصدر الحقيقة التشغيلي الوحيد** بعد الاستيراد الأولي؛ لا يُعاد الكتابة فوق تعديلات محرر CMS من ملفات `source_of_truth/`.
2. **RLS مفعّل على جميع الجداول المكشوفة** (47 جدولًا عامًا + جدول `private.rate_limit_counters`) مع سياسات محكمة في `20261214195416_security_rls_rpc_and_index_hardening.sql` وترحيلات الإضافات اللاحقة.
3. **عزل الإجابات والمحتوى المدفوع:** لا توجد أي سياسات قراءة للطلاب على `practice_answer_keys` أو `exam_model_answers`؛ تكشف مفاتيح التدريب والإجابات النموذجية عبر RPC فقط بعد تسليم المحاولة. تعرض `units` فهرس الوحدات المنشورة فقط، بينما تقيد `private.can_access_unit(unit_id)` قراءة الدروس والبطاقات والأسئلة بالوحدات المجانية أو باشتراك الموسم الفعّال (أو حساب المالك عبر `private.is_owner_account()`).
4. **الأدوار والصلاحيات في القاعدة (`admin_roles`):** `owner`، `admin`، و`order_manager` (ليست في `user_metadata` أو claims حرة)، مع فرض TOTP `aal2` عبر `private.has_aal2()`.
5. **الموسم والأرشيف (`season_id`):** يظل حساب الطالب دائمًا عبر المواسم، بينما يُربط التقدم وحالة FSRS والمحاولات والاشتراك بكل موسم على حدة؛ يُؤرشف الموسم (`is_active = false`) ولا يُحذف.

## 2. الجداول (47 جدولًا عامًا)

### الهوية والأجهزة والاشتراكات والدفع
| الجدول | الغرض |
| --- | --- |
| `profiles` | ملف الطالب (البريد، الاسم من Google، حالة الإيقاف)؛ يُنشأ تلقائيًا عبر `handle_new_user`. |
| `admin_roles` | أدوار الإدارة (`owner` / `admin` / `order_manager`) في قاعدة البيانات. |
| `registered_devices` | حتى 4 أجهزة مسجلة لكل حساب، دون طرد تلقائي (<bdi>NO FIFO</bdi>)، ومنع إعادة تفعيل جهاز ملغى. |
| `seasons` | مواسم البكالوريا (مثل `2026-2027` حتى `2027-06-30`). |
| `plans` | سعر الاشتراك وحالة الخطة لكل موسم (`2000` دج افتراضيًا)؛ العمود القديم `delivery_fee_dzd` غير مستخدم لحساب طلبات COD الجديدة. |
| `yalidine_wilayas` | أسماء الولايات الـ58 ومعرّفاتها في لقطة رسوم ياليدين المحلية. |
| `yalidine_delivery_rates` | رسوم `express_home` و`express_desk` لكل بلدية من مصدر الإرسال تلمسان (13)، مع لقطة وقت الاستيراد؛ القراءة للمستخدم المسجل فقط، والاستبدال الذري عبر `service_role`. |
| `subscriptions` | اشتراك نشط واحد لكل `(user_id, season_id)`. |
| `orders` | طلبات الشراء (`ccp` / `baridimob` / `cod`) بحالة ومرجع `DR-XXXXXXXX`. |
| `ccp_submissions` | وصولات التحويل في Bucket خاص (`payment-receipts`) مع بصمة `receipt_sha256` الفريدة و`transaction_ref_norm` الفريد وأعلام التحقق (`fraud_flags` / `server_verified_at`). |
| `cod_shipments` | بيانات شحنات التوصيل (`home` / `office`) وحالتها (`confirm_cod_delivery` / `confirm_cod_return`). |
| `voucher_batches`, `vouchers` | أكواد `DRY-XXXX-XXXX-XXXX` بصيغة مشفّرة ومهشّرة (`code_hash` HMAC-SHA256 + `code_encrypted` AES-GCM مع `encryption_key_version`). |
| `voucher_redemptions` | سجل استهلاك الأكواد مع `purchased_by` و`redeemed_by` و`ip_hash` لدعم الإهداء. |
| `app_settings` | إعدادات المنصة (مثل مفتاح `payment` لبيانات CCP/BaridiMob وتعليمات التحويل). |

تُحسب رسوم COD من `yalidine_delivery_rates` في الخادم وتُحفظ كلقطة في `orders.delivery_fee_dzd`. استيراد الأسعار صيانة لمرة واحدة/عند التحديث، وليس استدعاءً من واجهة التطبيق: `bun scripts/import-yalidine-delivery-rates.ts` للتحقق دون كتابة، و`bun scripts/import-yalidine-delivery-rates.ts --apply` للاستبدال الذري بعد تطبيق الترحيل. يتطلب الأمر `YALIDINE_API_ID`, `YALIDINE_API_TOKEN` و`SUPABASE_SECRET_KEY` من البيئة، ويحترم `Retry-After`.

### المنهج والمحتوى العلمي والإدارة
| الجدول | الغرض |
| --- | --- |
| `units` | الوحدات الـ18 المغطية لـ19 وحدة وزارية (`status`: `draft`/`published`/`archived` + `is_deleted`). |
| `unit_sections` | أقسام الدرس داخل الوحدة. |
| `knowledge_nodes`, `official_elements` | العُقد المفاهيمية والعناصر الوزارية المرتبطة بالمنهج. |
| `lesson_blocks`, `memorization_summaries` | فقرات الشرح (`narrative` / `memorization` / `introduction` / `methodology`) وملخصات الحفظ. |
| `content_tables`, `distinction_tables` | جداول المحتوى وجداول التمييز (مع `section_id`). |
| `religious_texts` | الآيات والأحاديث والآثار (`quran` / `hadith` / `athar` / `figh_text` / `historical_document`) بنصها المحفوظ. |
| `unit_rules`, `unit_benefits` | القواعد المنهجية والفوائد العلمية. |
| `mindmaps`, `mindmap_nodes` | الخرائط الذهنية التفاعلية وعقدها المتسلسلة (`parent_id`). |
| `flashcards` | بطاقات المراجعة المتباعدة (`concept`/`verse`/`hadith`/`ruling`/`comparison`/`methodology`). |
| `practice_items`, `practice_choices`, `practice_answer_keys` | أسئلة التدريب وخياراتها، مع فصل مفاتيح الإجابة والتعليل في `practice_answer_keys`. |
| `exam_questions`, `exam_sub_questions`, `exam_model_answers` | أسئلة الامتحان الكتابي (`bac` / `suggested` / `extraction`) وأجزاؤها، مع فصل النماذج في `exam_model_answers`. |
| `content_revisions` | سجل اللقطات التاريخية لـCMS (بما فيها اللقطات المركبة لحذف التدريب والامتحان) للإضافة فقط. |
| `content_reports` | بلاغات الطلاب الموحدة مرتبطة بـ`unit_id` و`tab` و`item_id`. |
| `admin_audit_logs`, `import_runs` | سجل التدقيق للعمليات الحساسة وسجلات الاستيراد الأولي (إضافة فقط). |

### التعلّم والتقدّم (مقيدة بـ `user_id` و`season_id`)
- `user_unit_progress` و`user_section_progress` (موضع آخر تبويب وعنصر وقسم مقروء).
- `user_card_states` و`fsrs_review_logs` (حالة FSRS وسجل المراجعات على الخادم؛ الجدولة صارت عبر `record_fsrs_review_admin` بصلاحية `service_role` فقط).
- `practice_attempts` و`exam_attempts` (تسجيل المحاولات وكشف النماذج والتقييم الذاتي عبر RPC فقط). أضيفت لهما `session_id`، و`confirmed_on_paper` في `exam_attempts`.
- `learning_sessions` (20261216090000): جلسة واحدة نشطة لكل `(user, season, unit, mode, section)` بحجم وسياسة مخزّنتين كلقطة `policy`، و`cursor`/`total`، و`expires_at` (90 دقيقة افتراضيًا من مفتاح `app_settings.learning_sessions`).
- `learning_session_items` (20261216090000): items مرتّبة بـ`ordinal` فريد داخل الجلسة، لكل عنصر حالة `outcome` و`guidance` و`submitted_at` و`attempt_id`. القراءة للطالب مسموحة على جلسته فقط، والكتابة كلها عبر RPC.
- `private.rate_limit_counters` (20261216091000): نوافذ ثابتة `(user_id, action, window_start)` بعدّاد ذرّي يرفع `RATE_LIMITED`؛ لا قراءة له من API عام.
- `registered_devices.auth_session_id` (20261216090000): يربط الجهاز بجلسة رموز حقيقية ليصلح الإبطال في RLS عبر `private.current_device_ok()` داخل `can_access_unit`.
- `unit_sections.learning_objective` (20261216092000): هدف التقسيم التعلماتي الذي تُقاس عليه مرحلة «أتقن».

## 3. التعدادات (Enums)

- `app_role`: `owner | admin | order_manager`
- `content_status`: `draft | published | archived`
- `unit_tab`: `lesson | review | practice | exam`
- `lesson_block_kind`: `narrative | memorization | introduction | methodology`
- `religious_text_kind`: `quran | hadith | athar | figh_text | historical_document`
- `practice_kind`: `practice | comprehension | drill`
- `exam_question_kind`: `bac | suggested | extraction`
- `self_assessment`: `precise | incomplete | needs_review`
- `payment_method`: `ccp | baridimob | cod`
- `order_status`: `awaiting_payment | pending_review | approved | rejected | cancelled`
- `shipment_status`: `pending | confirmed | shipped | delivered | returned`
- `voucher_status`: `available | reserved | active | redeemed | revoked`
- `subscription_source`: `ccp | baridimob | cod | voucher | promo | manual`
- `report_kind`: `scientific | quran_hadith | linguistic | question_answer | technical | suggestion`
- `report_status`: `new | reviewing | fixed | rejected`
- `session_mode`: `understanding | practice | exam`
- `session_status`: `active | completed | abandoned | expired`
- `session_stage`: `understand | memorize | recall | answer | master`
- `session_item_type`: `practice | exam_sub`
- `session_outcome`: `pending | correct | incorrect | not_scored | self_assessed | skipped`
- `guidance_level`: `guided | semi_guided | independent`

## 4. الدوال الأساسية (RPCs)

تُنفّذ العمليات الحساسة عبر واجهات `public.*` المفوضة إلى `private.*` (`SECURITY DEFINER` مع `SET search_path = ''` والتحقق من `auth.uid()` والدور و`aal2`):

| المجموعة | الدوال الموثقة | الغرض |
| --- | --- | --- |
| التعلّم والتصحيح | `touch_unit_progress`, `record_fsrs_review` (مقيّدة)، `submit_practice_attempt`, `assess_practice_attempt`, `record_exam_attempt`, `reveal_exam_model_answer`, `assess_exam_attempt` | تتبع التقدم، جدولة FSRS، تصحيح التدريب، حفظ محاولة الامتحان وكشف النموذج والتقييم الذاتي دون تسريب. |
| **الجلسات (20261216090000)** | `start_learning_session`, `session_payload`, `advance_learning_session`, `close_learning_session`, `submit_session_practice_answer`, `submit_session_exam_attempt`, `reveal_session_answer`, `assess_session_answer` | الخادم يختار الأسئلة (توازن بين الأقسام، استبعاد ما أُجب عنه خلال 24 ساعة، اشتراط اكتمال مفتاح/نموذج الإجابة)، ويسلّم سؤالًا واحدًا في كل مرة، ويحوّل `CONTENT_GAP` عند غياب مواد كافية. `session_payload` لا تُرجع `correct_choice_ids` ولا `model_answer` أبدًا. |
| **الحدود والحماية (20261216091000)** | `record_fsrs_review_admin`, `rate_limit_reset`, `record_content_report`, `current_device_ok` | جدولة FSRS من الخادم فقط (بمعرف حدث idempotent)، قراءة إدارية/تصفير حدود المعدل، بلاغات الطلاب، وشرط الجهاز الصالح داخل `can_access_unit`. |
| الدفع والأكواد والأجهزة | `create_payment_order`, `submit_payment_receipt`, `cancel_unpaid_order`, `redeem_voucher`, `activate_order_voucher`, `get_my_orders_voucher_status`, `get_purchased_order_voucher`, `register_device` | إنشاء الطلب، رفع الوصل وفحص التكرار، تفعيل أو إهداء الكود ذرّيًا، وتقييد الأجهزة بـ4 دون FIFO. |
| إدارة الطلبات والأكواد | `approve_payment_order`, `reject_payment_order`, `reserve_cod_voucher`, `confirm_cod_delivery`, `confirm_cod_return`, `create_voucher_batch` | موافقة/رفض CCP، حجز COD، تفعيل الكود عند التسليم فقط أو إبطاله (`revoked`) عند الإرجاع، وإنشاء دفعات الأكواد (`aal2`). |
| **الطبقة المرجعية في CMS (20261216092000)** | `cms_save_knowledge_node`, `cms_save_official_element`, `cms_update_section_objective`, `cms_delete_official_element`, `admin_coverage_board` | تحرير العُقد المعرفية والعناصر الرسمية مع نسخ قابلة للاسترجاع، هدف كل تقسيم، ولوحة تغطية إدارية (`require_cms_admin`). |
| CMS الذرّي (`20261215120000`) | `cms_create_unit`, `cms_update_unit_meta`, `cms_save_mindmap_meta`, `cms_save_content`, `cms_delete_content`, `cms_restore_revision`, `cms_save_practice`, `cms_save_exam`, `cms_publish_unit_drafts` | الحفظ المركب الذرّي للمحتوى والاختبارات، حفظ الأعمدة الوصفية، حماية التزامن (`CONCURRENT_EDIT`)، الحذف والاسترجاع المركبان، والنشر الذرّي (`owner`/`admin` + `aal2`). |
| مساعدات RLS | `can_access_unit`, `has_active_subscription`, `has_aal2`, `is_admin`, `is_order_staff`, `is_owner_account`, `unit_is_published` | عزل الوحدات والبيانات والتحقق من MFA والأدوار. |

## 5. المشغّلات وRLS والنسخ الاحتياطي

- **المشغّلات:** `registered_devices_limit` (يمنع الجهاز الخامس)، `*_updated_at`، و`handle_new_user` (ينشئ `profiles`).
- **حدود المعدل (20261216091000):** تُفرض داخل الدوال الحساسة نفسها (`private.enforce_rate_limit`) لا في الواجهة: تسليم تدريب 60/5د، محاولة امتحان 40/5د، بدء جلسة 40/5د، تسليم جلسة 60/5د، تقييم ذاتي 240/س، كشف إجابة 240/س، كود تفعيل 10/15د، وصل دفع 8/س، بلاغ 10/س.
- **الأرشيف والسجلات:** `content_revisions` و`admin_audit_logs` و`import_runs` للإضافة والقراءة الإدارية فقط دون سياسات تعديل أو حذف؛ Storage `payment-receipts` خاص.
- **النسخ الاحتياطي:**
  ```bash
  supabase db dump --project-ref <ref> -f backups/diraya-$(date +%F).sql
  ```
  يُحتفظ بالنسخ لمدة ≥ 30 يومًا خارج نفس المزوّد مع حفظ نسخة مستقلة لأسرار `VOUCHER_*` وملفات Storage. لا تُجرى أي عملية إعادة تعيين أو حذف على الإنتاج دون إذن صريح من المالك.
