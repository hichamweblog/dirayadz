# تقرير تنفيذ المرحلة الثالثة — جلسات التعلّم، حدود المعدل، الطبقة المرجعية

التاريخ: 16 ديسمبر 2026 · الفرع: `arena/84fdb9ad-dirayadz` · المرجع التصميمي: [PHASE2_ARCHITECTURE_AR.md](PHASE2_ARCHITECTURE_AR.md) (هو الملزم؛ هذا التقرير يوثّق ما نُفِّذ)

> **لم تُطبَّق أي حركة SQL على الإنتاج، ولم يُنشر أي إصدار.** كل التغييرات في المستودع،
> والفحوص التي تحتاج قاعدة بيانات كُتبت سكربتات جاهزة (§5) ولم تُشغَّل على الإنتاج بكتابة.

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

**ما شُغِّل فعلًا على الإنتاج (قراءة فقط، 16 ديسمبر):** RLS مفعّل على 43 جدولًا؛ لا سياسة كتابة لـ`anon`؛ لا سياسة قراءة بلا شرط؛ صفر صفوف من `practice_answer_keys`/`exam_model_answers`/`practice_attempts`/`vouchers` مرئية بدور `authenticated`. ملاحظة منهجية أُدرجت في السكربت: RLS **يُخفي** الصفوف عند SELECT ولا يرفع خطأ، لذا الفحص الصحيح هو «عدد الصفوف المرئية = 0» لا «الاستثناء متوقع».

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

1. تطبيق الترحيلات على staging ثم تشغيل السكربتات الثلاثة كاملة (بعضها يفشل عمدًا قبل التطبيق).
2. اختبار حي للمسارات الجديدة بجلسات حقيقية (بدء/استئناف/انتهاء/فجوة محتوى/إبطال جهاز) على Android وiOS.
3. مراجعة المالك: 380 كتلة محذوفة، 14 وحدة مسودة، قوالب أفعال المنهجية (`methodology_frameworks` فارغ عمدًا)، حجم الجلسة 10، سقف البطاقات الجديدة 12.
4. توليد `database.types.ts` من مشروع تطوير معتمد بعد التطبيق بدل الإضافات اليدوية الحالية.
5. مراقبة تقارير CSP على النطاق المخصص قبل تحويل السياسة من report-only إلى نافذة نهائيًا.
