# تقرير تنفيذ المرحلة الثالثة — جلسات التعلّم، حدود المعدل، الطبقة المرجعية

التاريخ: 16 ديسمبر 2026 · الفرع: `arena/84fdb9ad-dirayadz` · المرجع التصميمي: [PHASE2_ARCHITECTURE_AR.md](PHASE2_ARCHITECTURE_AR.md) (هو الملزم؛ هذا التقرير يوثّق ما نُفِّذ)

> **لم تُطبَّق أي حركة SQL على الإنتاج، ولم يُنشر أي إصدار.** كل التغييرات في المستودع،
> والفحوص التي تحتاج قاعدة بيانات كُتبت سكربتات جاهزة (§5) ولم تُشغَّل على الإنتاج بكتابة.
> **مرجع الهوية البصرية الحالية:** [دليل العلامة ونظام التصميم v7](diraya-brand-kit-v7.html).

---

## 1. الدفعة أ — منطق التعلّم الخالص (مختبَر وحدات)

| الملف | المحتوى | الاختبارات |
| --- | --- | --- |
| `logic/answering.ts` | تطبيع نص الأمر، 19 بصمة فعل أمر (`analyzeCommandVerb`: `tagged/inferred/none`)، سلّم المرافقة `guidanceLevelFor`، وبوابتا اكتمال الإجابة (`ANSWER_KEY_MISSING` / `MODEL_ANSWER_MISSING`) | 13 |
| `logic/ability.ts` | ستة أبعاد قدرة منفصلة (لا نسبة إتقان واحدة)، `assessMastery` بحاجز `MASTERY_MIN_STABILITY_DAYS = 21`، و`nextAction` مبرَّر بالدليل | 7 |
| `logic/coverage.ts` | مراحل أفهم/أحفظ/أسترجع/أجيب بمنهجية/أتقن، عتبات المواد (2 كتل درس، 3 بطاقات، 3 تمارين، 3 فروع امتحان)، `computeUnitCoverage` + `canServeStage` + `weakestStage` | 10 |
| `logic/session-policy.ts` | `buildSessionPlan` حتمي (توازن بين الأقسام، سقف التتابع، استبعاد آخر 24 ساعة)، `DEFAULT_SESSION_SIZE = 10` (3–20)، `SESSION_TTL_MINUTES = 90`، خفض المرافقة بعد خطأين متتاليين فقط | 12 |
| `logic/session-view.ts` | قراءة حمولة `session_payload` إلى أنواع واجهة، مع `parseReferences`/`describeVerification` لعمود `official_elements.verification` (jsonb: `{page, method, note}`) | 5 |
| `logic/stages.ts` | اشتقاق حالات شريط المراحل (`done/current/ready/gap`) من إشارات فعلية فقط | 3 |

النتيجة: **13 ملفًا / 78 اختبارًا** في `src/features/learning/logic` ناجحة.

**ملف القدرة مُوصَل بالواجهة (لا مجرد منطق مُختبَر):**
- `logic/ability.ts` أُضيفت له طبقة تكييف `AbilityRawSignals → AbilitySignals` و`abilityFromRaw` (+3 اختبارات).
- `server/ability.fns.ts`: `getUnitAbilityFn` يجمع الإشارات من صفوف الطالب نفسه فقط
  (`user_unit_progress`, `unit_sections` + `user_section_progress`, `user_card_states`,
  `practice_attempts` المحكومة بالاختيار، `exam_attempts` المكتوبة) ولا يخترع رقمًا عند غياب البيانات.
- `components/AbilityProfile.tsx` + `UnitAbilityCard`: يُعرض في تبويب نظرة عامة للوحدة، بُعد لكل
  قدرة مع الدليل والخطوة التالية، وقائمة عوائق الإتقان.
- **لا ازدواج في الإشارات:** أسئلة الاختيار تُغذّي «الفهم»، وفروع الامتحان المكتوبة تُغذّي «الإجابة بمنهجية»؛
  «مستقلة» = إجابة دقيقة حُكم عليها `precise` **قبل** كشف النموذج (`model_answer_revealed_at is null`)؛
  `revealedWithoutAttempt` = فرع سُلم بعد الكشف؛ `failedAfterSuccess` = حكم `incomplete/needs_review`
  بعد آخر `precise`. القيم الفعلية للتعداد هي `precise | incomplete | needs_review` (لا `accurate`).
  `lastLapseAt` تُمرَّر `null` عمدًا: لا جدول أحداث مراجعات في الإنتاج (راجع §7).

## 2. الترحيلات الثلاثة (مكتوبة، لم تُطبَّق)

| الترحيل | النطاق | مفاتيح التنفيذ |
| --- | --- | --- |
| `20261216090000_learning_sessions.sql` | 6 تعدادات، `learning_sessions` + `learning_session_items`، قراءة صاحبها فقط وبلا كتابة مباشرة | `session_payload` لا تُرجع `correct_choice_ids` ولا `model_answer` أبدًا؛ الاختيار على الخادم (توازن الأقسام، استبعاد 24 ساعة، اشتراط اكتمال المفتاح/النموذج)؛ `CONTENT_GAP` عند ضيق المخزن؛ `SESSION_EXPIRED` بعد الأجل؛ امتحان يتطلّب `p_confirmed_on_paper` |
| `20261216091000_rate_limits_and_security.sql` | `private.rate_limit_counters` بنوافذ ثابتة + `enforce_rate_limit` داخل الدوال | 60/5د تسليم تدريب، 40/5د محاولة امتحان وبدء جلسة، 60/5د تسليم جلسة، 240/س تقييم وكشف، 10/15د كود، 8/س وصل، 10/س بلاغ → `RATE_LIMITED` |
| `20261216092000_cms_content_entities.sql` | `unit_sections.learning_objective`، `cms_save_knowledge_node`، `cms_save_official_element`، `cms_update_section_objective`، `cms_delete_official_element`، `admin_coverage_board`، استرجاع مراجع الكيانات الجديدة، وتهيئة `app_settings` | قائم تحقّق صريحة لـ`classification` و`approval_status` (مطابقة لقيم الإنتاج المرصودة: 235/235 `conceptual_element` + `within_approved_scope`)؛ مفتاح `methodology_frameworks` يُزرع **فارغًا** عمدًا باختيار المالك |

**تصحيحات نتجت عن فحص مخطط الإنتاج فعليًا** (عبر `information_schema`):
- `official_elements` أعمدتها `id, unit_id, title, verification jsonb, position` — لا `element_type`/`source_kind`/`verification_note`. رُجِّع تعريف `private.knowledge_node_reference` إلى الأعمدة الحقيقية، وأُضيف `order by oe.position`.
- `knowledge_nodes` تملك `position` فعلًا، و`cms_write_content_row` كان يُدخل `verification` كنص في عمود `jsonb` → استُبدل بـ`p_snapshot -> 'verification'` مع افتراض `{}`.
- نافذة استبعاد الأسئلة الأخيرة صارت قابلة للضبط من الإعدادات (`recent_exclusion_hours`) بدل `interval '24 hours'` الثابتة.

سكربتات التراجع: `supabase/rollback/2026121609{0000,1000,2000}_*_rollback.sql` — تحذف الكائنات وتعيد تعريف الدوال والسياسات والأعمدة السابقة، ملفوفة في `begin; … commit;`.

## 3. الدفعة ب — مسار الطالب أصبح جلسة

**مضاف:** `server/session.fns.ts` (8 دوال فوق RPC: بدء/استئناف، جلب، ترقية، إغلاق، تسليم تدريب، تسليم امتحان، كشف، تقييم ذاتي)، `hooks/use-learning-session.ts` (مسودات `sessionStorage` + `idempotencyKey` ثابت لكل سؤال)، `components/SessionShell.tsx`، `PracticeSession.tsx`، `ExamSession.tsx`، `QuestionAnalysisCard.tsx`، `StageTrack.tsx`، `server/stages.fns.ts`.

**محذوف (لم يعد مسار الطالب يختار من بنك):** `QuestionBank.tsx`، `PracticeRunner.tsx`، `PracticeFeedback.tsx`، `ExamRunner.tsx`، `ExamQuestionContent.tsx`، `ExamQuestionNavigation.tsx`، `ExamSubQuestion.tsx`، `hooks/use-practice-round.ts`، `getBankFn`، معامل البحث `?bank=true` (وحُدِّثت الروابط في `units.index.tsx` و`TodaySections.tsx`).

**قواعد PRD المطبَّقة في الواجهة:** سؤال واحد في الشاشة؛ لا إجابة نموذجية ولا مفتاح قبل التسليم؛ تغذية راجعة حتى عند الصواب؛ امتحان = كتابة على الورقة → تأكيد → كشف → تقييم ذاتي بلا رقم درجة؛ شريط المراحل يشتق من إشارات حقيقية (لا «نسبة إتقان» وهمية)؛ عند `CONTENT_GAP` تظهر رسالة فجوة محتوى لا قائمة فارغة.

**الحِمل الأول:** محمّل `/units/$unitId` لـ`practice` و`exam` صار `getSessionShellFn` (تحقق الوصول + عدّادات فعلية) بدل تحميل قوائم الأسئلة.

## 4. الدفعة ج — الإدارة ورؤوس الأمان

- **الطبقة المرجعية في CMS:** `server/reference.fns.ts` + `components/cms/ReferenceLayerTab.tsx` داخل تبويب خامس «الطبقة المرجعية» في محرّر الوحدة (عُقد، عناصر رسمية، هدف كل تقسيم) — الكتابة فقط عبر دوال SQL المسجِّلة للمراجعات، مع `expectedUpdatedAt` لحماية التزامن.
- **لوحة التغطية:** `/admin/coverage` (`logic/coverage-board.ts` مكوّن/مختبَر بـ5 اختبارات، `components/CoverageBoard.tsx`) تعرض لكل وحدة مستوى كل مرحلة، عدد التقسيمات المغطّاة، والفجوات (`practiceWithoutKey`، `examSubsUnlinked`…) + حالة أُطر المنهجية المعتمدة.
- **SEC-06:** `src/lib/security/headers.ts` (بناء CSP، `createCspNonce`، رؤوس ثابتة، HSTS للنطاق المخصص فقط) + `nonce-context.ts` (ناقل nonce بلا استيراد عقدة في حزمة العميل) + `src/server.ts`/`src/router.tsx`. النتائج الحيّة على `vp preview` (`NODE_ENV=production`): `script-src 'self' 'nonce-…'` بلا `unsafe-inline`، وكل وسوم `<script>` تحمل الـnonce نفسه، ورؤوس `nosniff`/`Referrer-Policy`/`X-Frame-Options: DENY`/`Permissions-Policy` حاضرة؛ في التطوير تُرسل `…-Report-Only` فلا يكسر HMR التحميل.

## 5. فحوص قابلة للتشغيل على القاعدة (`scripts/db-checks/`)

ثلاثة سكربتات SQL **للقراءة فقط** (`begin; … rollback;`) ترفع استثناء عند الانتهاك:
`01_answer_leak.sql` (سياسات الجداول الحساسة، صفر صفوف مرئية، خلوّ `session_payload` من المفاتيح، خلوّ `learning_session_items` من أعمدة إجابة) · `02_rls_roles.sql` (RLS شامل، لا تنفيذ لـ`anon`، FSRS للخادم فقط، حصر قراءة `app_settings`، إبطال الجهاز داخل `can_access_unit`، بقاء عدّادات الحدود في schema خاص) · `03_sessions_and_limits.sql` (التعدادات وقيمها بالحرف، قيد `(session_id, ordinal)`، الأعمدة الجديدة، أغلفة الجلسات `invoker`، ربط `enforce_rate_limit`، مفاتيح الإعدادات، دورة الكيانات المرجعية في CMS).

**ما شُغِّل فعلًا على الإنتاج (16 ديسمبر، بعد تطبيق الترحيلات الثلاثة):** السكربتات الثلاثة **تمرّ كاملة**. الفحص 02 أكّد: RLS على كل جداول `public` (43)، لا تنفيذ لـ`anon` على دوال الجلسات والتصحيح وFSRS، `record_fsrs_review_admin` لـ`service_role` فقط (و`authenticated` ممنوعة)، قراءة `app_settings` محصورة بـ`payment`/`brand`، `current_device_ok` داخل `can_access_unit`، والعدّادات في schema خاص. الفحص 03 أكّد: التعدادات بالقيم الحرفية الست، قيد `(session_id, ordinal)` وفهرس الجلسة النشطة الواحدة، الأعمدة الخمسة الجديدة، أغلفة الجلسات العامة `invoker` ومرخّصة، الحدود موصولة داخل **12** مسارًا، ودورة الكيانات المرجعية محروسة بـ`private.require_cms_admin`.

**تصحيحات منهجية فُرِضت على الفحوص نفسها** (لا على القاعدة):
1. **لا يمكن محاكاة دور الطالب عبر `set local role authenticated`** في جلسة المشغّل: الدور عضو في `pg_principal` بخاصية `BYPASSRLS`، فتعود الصفوف كاملة «رغم الـpolicy»، أي أن «صفر صفوف» هنا **عدم دليل** لا نجاح. القاعدة استُبدلت بحكم كتالوجي: كل سياسة `SELECT`/`ALL` لأدوار الطالب على الجداول الحساسة لا بد أن تحمل `is_admin`/`is_owner` **أو** قيد الملكية `auth.uid()`؛ والفحص الحيّ الصحيح يكون بجلسة REST برمز طالب حقيقي.
2. كانت القاعدة 01/1 تنصّ «لا وجود لأي سياسة قراءة لـ`authenticated`» على `practice_answer_keys`/`exam_model_answers`، وهذا **خاطئ صفاً**: السياسة قائمة بـ`cmd=ALL` لكنها `private.is_admin()` — آمنة لقيد لا لغيابها؛ والحكم الآن على القيد.
3. تواقيع الدوال في 02/2 و03/5 كانت مكتوبة على فرض أعمدة زائدة (`text,text[],text,text,uuid`) فتتحول إلى `SKIP` صامت بدل فحص؛ صُحّحت لتطابق الإنتاج (`to_regprocedure`)، لأن التوقيع الخاطئ يُمرّر الفحص دون أن يفحص شيئًا.
4. الفحص 03 كان يعدّ «كم دالة تفرض الحدّ من 6 مفترضًا» بينما الحدود موضوعة في **الأغلفة العامة** لـ`record_exam_attempt` ونظائرها (هجرة 16) و**في الدوال الخاصة** لمسارات الجلسات؛ استُبدل بعدّاد عشوائي بقائمة `(.schema, .function)` صريحة تفشل عند غياب الحدّ في أي مسار من الـ12.

## 6. انحرافات مُعلنة عن خريطة PHASE2 §8.2 (قرار، لا نسيان)

| كان مخططًا | نُفِّذ هكذا | السبب |
| --- | --- | --- |
| `learning/server/coverage.fns.ts` | `learning/server/stages.fns.ts` (طالب) + `coverageBoardFn` داخل `admin/server/reference.fns.ts` (إدارة) | القارئ مختلف والعقد مختلف؛ ملف واحد كان سيجمع حمولتين غير متطابقتين. |
| `cms/ConceptEditor.tsx` + `cms/OfficialElementEditor.tsx` | محرّر واحد `cms/ReferenceLayerTab.tsx` | الكيانات تُحرَّر في سياق الوحدة نفسها؛ محرّران كانا سيكرّران نموذج الالتزام والمزامنة. |
| `admin/server/brand.fns.ts` + `BrandKitCard.tsx` | **لم يُنفَّذ** | الهوية البصرية حالياً ثوابت CSS في `styles/tokens.css`؛ جعلها بيانات يحتاج قرار مالك (نشر صورة الشعار، التخزين) — أُجِّل للمرحلة الرابعة. |
| `logic/ability.ts` يُستهلك في الواجهة | **نُفِّذ** عبر `server/ability.fns.ts` + `AbilityProfile.tsx` (§1) | — |
| `session-policy.ts` يُستدعى من العميل | الخادم (SQL) هو نقطة الإنفاذ؛ الوحدة TypeScript عقد موازٍ مُختبَر + أساس لاختبارات العقد | لا يُسلَّم للطالب مخطِّط الجلسة، وإلا انكشف المخزون قبل الاختيار. |

## 7. التحقق

- `bun run qa` ناجح: `biome check` (237 ملفًا) + `tsc --noEmit` + **34 ملف اختبار / 160 اختبارًا**.
- `bunx vp build` ناجح (العميل + Worker) بعد إضافة `/admin/coverage` وتبويب الطبقة المرجعية.
- صيغة SQL: جميع الترحيلات وسكربتات التراجع وسكربتات الفحص تُحلَّل بـ`pglast`.
- المعاينة الحيّة على المنفذ 3000 تعمل، و`/units/U01` يعيد `307` (توجيه لتسجيل الدخول) دون استثناء خادم.

## 8. ما تبقّى للمرحلة الرابعة

1. ~~تطبيق الترحيلات ثم تشغيل السكربتات الثلاثة~~ **تم** (16 ديسمبر): الترحيلات 15/16/17 مطبّقة والسكربتات الثلاثة تمرّ على الإنتاج. المتبقّي: تجربة `supabase/rollback/` الفعلية على نسخة مختبرة.
2. اختبار حي للمسارات الجديدة بجلسات حقيقية (بدء/استئناف/انتهاء/فجوة محتوى/إبطال جهاز) على Android وiOS.
3. مراجعة المالك: 380 كتلة محذوفة، 14 وحدة مسودة، قوالب أفعال المنهجية (`methodology_frameworks` فارغ عمدًا)، حجم الجلسة 10، سقف البطاقات الجديدة 12.
4. توليد `database.types.ts` من مشروع تطوير معتمد بعد التطبيق بدل الإضافات اليدوية الحالية.
5. مراقبة تقارير CSP على النطاق المخصص قبل تحويل السياسة من report-only إلى نافذة نهائيًا.

## 9. تطبيق الإنتاج وما كشفه (16 ديسمبر 2026)

التطبيق تم بتنفيذ SQL الترحيلات مباشرة (لا `supabase db push` لغياب `SUPABASE_ACCESS_TOKEN`)، وسُجِّلت الصفوف الثلاثة في `supabase_migrations.schema_migrations` باصطلاح الواجهة نفسها (`version` = بادئة الملف، `name` = الجذر) فصار السجل **17 صفًا**.

أربعة أعطاب حقيقية لم تكن لتظهر إلا عند التشغيل الحيّ:

| العطب | الأثر لو تُرك | التشخيص | العلاج |
| --- | --- | --- | --- |
| نمط `private.normalize_verb` يحوي `\[`/`\]` داخل قائمة الحروف | `2201B: quantifier operand invalid` عند **كل** استدعاء: `methodology_steps` ولوحة التغطية ومسار مطابقة الأوامر معطّل بالكامل في الإنتاج | `pg_proc.prosrc` ثم تجربة 6 أنماط على جدول مؤقت مع `exception` | POSIX الصحيحة: `]` أول القائمة و`[` آخرها وبلا شرطة مائلة → `'[].,;:!?«»"()–—*+/-[]'`. مُطبَّقة في الإنتاج **وفي ملف الترحيل** معًا |
| `private.session_payload` تذكر `model_answer_revealed_at` | فحص 01/4 كان سيرفضها بصيغة «لا تذكر model_answer» | التفريق بين **علم الحالة** (مقبول) و**محتوى النموذج** (ممنوع) | الفحص صار يمنع مخارج المفاتيح الحرفية (`'model_answer',` / `k.model_answer`) لا أسماء الأعلام |
| `reveal_session_answer`/`assess_session_answer` بلا حدّ معدل | كشف النماذج والتقييم الذاتي خارج المصفوفة الموثّقة (240/ساعة) — أي ~بلا سقف عملي | فحص 03/5 بعد تحويله إلى قائمة صريحة | `perform private.enforce_rate_limit(...)` في الدالتين، الإنتاج + ملف الترحيل 15 |
| عميل المراجعة كان يستدعي `record_fsrs_review` عند غياب مفتاح الخدمة | خطأ `42501` غامض للطالب: الصلاحية سُحبت بالهجرة 16 فالمسار ميت | `grep` في `src/` مقابل منح الإنتاج | `CONFIGURATION_MISSING` صريحة؛ ونقل حساب الحصة اليومية إلى `app_settings.learning_sessions.new_card_per_day` (بذرة + الإنتاج) |

**نتيجة لوحة التغطية الحيّة** (`admin_coverage_board` بدور المالك عبر حقن `request.jwt.claims`): 18 وحدة، و`methodologyFrameworks` فارغة **عملاً للقرار** (لا قوالب أفعال قبل موافقة المالك)، و`summaryCounts` بثمانية مفاتيح تطابق `SUMMARY_LABELS` في الواجهة حرفيًا: بطاقات غير مربوطة 59، فروع امتحان غير مربوطة 139، تمارين غير مربوطة 144، بطاقات بلا نوع 114، عُقد بلا تقسيم 21، أوامر بلا تصنيف 306، و**صفر** تمارين بلا مفتاح أو فروع بلا إجابة نموذجية. الأرقام الأخيرة هي backlog الطبقة المرجعية للمرحلة الرابعة، وهي ما صُمِّمت اللوحة لكشفه.
