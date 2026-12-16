# المرحلة الثانية: المعمارية وتصميم التعلّم — منصة دِراية

> **المرجع:** نتائج المرحلة الأولى (`docs/PHASE1_AUDIT_AR.md`) + `docs/PRD_v4.1.1_Diraya.md` (يحكم عند التعارض) + الجرد الحي لقاعدة الإنتاج بتاريخ 15 ديسمبر 2026.
> **الطابع:** وثيقة تصميم قبل التنفيذ. لا تعدّل هذه المرحلة أي بيانات علمية ولا أي سجل طالب.
> **مرجع الهوية البصرية الحالية:** [دليل العلامة ونظام التصميم v7](diraya-brand-kit-v7.html). ما في هذه الوثيقة من اقتراحات إدارية لا يغيّر مرجعية الهوية المرئية.

---

## 1. المبادئ المعمارية الحاكمة

### 1.1 فصل المحتوى القانوني (Canonical) عن طبقة التجربة (Experience)

```
┌──────────────────────────────────────────────────────────────────────┐
│  طبقة المحتوى القانوني (المصدر = source_of_truth ثم قاعدة البيانات)     │
│  units · unit_sections · lesson_blocks · memorization_summaries       │
│  religious_texts · content_tables · distinction_tables · unit_rules   │
│  unit_benefits · knowledge_nodes · official_elements · mindmaps       │
│  flashcards · practice_items/choices/answer_keys · exam_*            │
└──────────────────────────────────────────────────────────────────────┘
                                ▲ معرّفات ثابتة، لا تُعاد كتابتها
┌──────────────────────────────────────────────────────────────────────┐
│  طبقة التجربة والتعلّم (مضافة، قابلة للحذف وإعادة البناء)               │
│  جلسات الأسئلة · حالة التقدّم بُعدًا ببعد · تحليل الأفعال · إرشاد       │
│  الاسترجاع · التدرّج (موجّه→مستقل) · تقارير التغطية · العلامة التجارية   │
└──────────────────────────────────────────────────────────────────────┘
```

**قواعد ملزمة:**
- كل نشاط (سؤال، بطاقة، محطّة فهم، إرشاد) يحمل **مرجع مصدر قابل للتتبع**: `practice_items.id` / `exam_sub_questions.id` / `flashcards.id` / `lesson_blocks.id` / `knowledge_nodes.id` / `unit_rules.id`.
- لا يُنشئ النظام نصًا علميًا أو دينيًا جديدًا. أي محتوى منهجي مُقترح (قوالب تحليل الأفعال، إرشادات الاسترجاع) يُخزَّن **موسومًا `source: 'product_suggestion'`** ولا يُعرض للطالب إلا بعد اعتماد المالك من لوحة الإدارة.
- «التغطية» تُحسب من البيانات الفعلية وتُعرض كنواقص صريحة؛ لا تُملأ فراغات ولا تُولَّد أسئلة آلية.

### 1.2 حالة البيانات الحالية التي يبني عليها التصميم (من الجرد الحي)

| المعطى | القيمة | أثره في التصميم |
|---|---|---|
| وحدات منشورة | 4 من 18 (U01–U04) | مصفوفة التغطية ومحرك الجلسات يخدمان المنشور فقط للطلاب |
| أسئلة فرعية بأفعال أوامر | 269/650، معظمها «استخرج» (264) | تحليل الأفعال يعمل على النص عند غياب الوسم، ويُبلَّغ الفرق |
| أسئلة فرعية بلا نموذج | 70 (كلها في مسودات/وحدات غير منشورة جزئيًا) | التغذية الراجعة تظهر النموذج فقط عند وجوده |
| معايير تحقق (`self_check_criteria`) | 0 مفاتيح تدريب · 6 نماذج امتحانية | لا تُختلق معايير؛ تُعرض رسالة «لم تُضف بعد» + زر إبلاغ + لوحة نقص إدارية |
| `methodology_tip` | 33/648 | الإرشاد المنهجي العام يظهر فقط من القواعد والقوالب المعتمدة |
| `counts_for_mastery` | 459 عنصرًا، غير مستخدم في الكود | يُستخدم كمرشّح لعناصر قياس الإتقان |
| `primary_node_id` على التدريب | 5 عناصر فقط (كلها U01) | التدرّج والإتقان يعملان حيث الربط موجود، ويُبلغ النقص |
| روابط الأسئلة بالعقد (`node_ids`) | 38/650 سؤالًا فرعيًا | نفس المعالجة |
| `knowledge_nodes` مربوطة بأقسام | 214/235 | تُستخدم لربط «محطات الفهم» بالمحاور |

---

## 2. نموذج المراحل الخمس

الوعد المركزي: **من الفهم إلى الحفظ إلى الإجابة بمنهجية**. يصبح كل درس (وحدة) مسارًا من خمس مراحل، وكل مرحلة قابلة للقياس منفصلة:

| المرحلة | الاسم للطالب | ما تعنيه | مصدر الأدلة (موجود مسبقًا + مضاف) |
|---|---|---|---|
| 1 | **أفهم** | قراءة الشرح والأقسام والسندات والجداول والخرائط | `lesson_blocks` حية · `unit_sections` · `religious_texts` · `content_tables` · `distinction_tables` · `mindmaps` · `user_section_progress` · `user_unit_progress.reading_completed_at` · **محطات فهم** (أسئلة `kind='comprehension'`) |
| 2 | **أحفظ** | تثبيت ملخصات الحفظ والبطاقات | `memorization_summaries` · `flashcards` · `user_card_states` |
| 3 | **أسترجع** | استرجاع نشط بجدولة FSRS | `fsrs_review_logs` · `user_card_states` (reps, lapses, stability) |
| 4 | **أجيب بمنهجية** | تحليل السؤال، إرشاد الاسترجاع، تدرّج موجّه→مستقل، تقييم ذاتي بالمعايير | `practice_items` (open/single/multiple) · `exam_sub_questions` · `practice_answer_keys.model_answer/self_check_criteria` · `exam_model_answers` · `command_verb` أو استدلال نصي · **جلسات معتمدة على الخادم** |
| 5 | **أتقن** | إثبات القدرة عبر معايير أدلة مركّبة | **قواعد إتقان جديدة** (القسم 6) مبنية على محاولات/بطاقات/قراءة فعلية فقط |

**لا يوجد «نسبة إتقان» رقمية في أي مكان.** المراحل تُعرض بحالات مختصرة (لم تبدأ / تتقدّم / أدلة مكتملة) مع سبب واضح لكل حالة.

### 2.1 مصفوفة تغطية المنهج (Content Coverage Matrix)

**وحدة الحساب:** لكل وحدة × لكل مرحلة → `full | partial | missing` + قائمة نواقص مُسمّاة. تُحسب في الخادم من استعلامات عدّ حقيقية، لا من ثوابت.

**قواعد التصنيف (دالة نقية `computeStageCoverage`):**

| المرحلة | full | partial | missing |
|---|---|---|---|
| أفهم | ≥1 كتلة شرح حية، وكل قسم حي له ≥1 كتلة، و≥1 قسم | يوجد شرح لكن أقسام بلا كتل أو لا أقسام | 0 كتل حية |
| أحفظ | ≥3 فقرات حفظ حية غير فارغة **و** ≥5 بطاقات | أحدهما فقط أو أعداد أقل | لا حفظ ولا بطاقات |
| أسترجع | ≥5 بطاقات ذات وجه وظهر | 1–4 بطاقات | 0 بطاقات |
| أجيب بمنهجية | ≥1 سؤال (تدريب مفتوح أو فرعي امتحاني) له: نموذج إجابة **و** معايير تحقق **و** فعل أمر محدد **و** ربط بعقدة | توجد أسئلة لكن عنصر من الأربعة ناقص على الأقل | 0 أسئلة |
| أتقن | ≥1 عنصر `counts_for_mastery` **و** ≥1 سؤال مرتبط بعقدة **و** قواعد الإتقان قابلة للتقييم (توجد أدلة كافية) | عناصر موجودة بلا ربط/تغطية عقد | 0 عناصر |

**عرضها:**
- **للطالب:** لا تُعرض النواقص الداخلية ولا أعداد المخزون. يظهر على مسار الوحدة شريط المراحل الخمس؛ المرحلة الفارغة تظهر «قيد الإعداد» بدل تدفق مكسور. لا تُعرض أي عدادات لمجموع الأسئلة.
- **للمدير:** صفحة جديدة **`/admin/coverage`** («تغطية المنهج»): جدول 18 وحدة × 5 مراحل بالألوان + قائمة النواقص القابلة للنقر (تفتح عنصر CMS مباشرة) + تصدير. تُستخدم نفس الدالة النقية.

---

## 3. محرك الأسئلة المتحكم به من الخادم (بديل بنك الأسئلة)

### 3.1 ما يُحذف / يُعاد بناؤه

| العنصر الحالي | القرار |
|---|---|
| `/units?bank=true` و`search.bank` و`QuestionBank.tsx` و`getBankFn` وكتالوج `catalog.ts` المخصص للبنك | **حذف من واجهة الطالب**. لا يبقى أي مسار يسترجع كل الأسئلة. `Entry` في `path.ts` يُبسّط (يُحتفظ بمنطق الحالة لمسار الوحدة فقط) |
| رابط «بنك الأسئلة ومراجعة الأخطاء» في `TodaySections` | حذف؛ يُستبدل برابط «تابع جلستك» إن وُجدت جلسة نشطة |
| `getUnitPracticeFn` (يرسل كل العناصر والخيارات) | **يُحذف** من واجهة الطالب؛ يبقى مكافئ إداري للمالك فقط (معاينة) |
| `getUnitExamFn` (يرسل كل الأسئلة والأجزاء) | **يُحذف** من واجهة الطالب؛ يُستبدل بجلسة امتحان سؤالًا بسؤال |
| بنك الأسئلة الإداري `/admin/questions` + جداول المحاولات | **يبقى كما هو** (لا حذف لأسئلة أو محاولات تاريخية) |

### 3.2 نموذج البيانات المضاف (ترحيل إضافي فقط، لا حذف ولا تغيير لأعمدة قائمة)

```sql
-- جلسات التعلّم: وحدة واحدة، وضع واحد، حالة على الخادم
create table public.learning_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  season_id uuid not null references public.seasons(id) on delete cascade,
  unit_id text not null references public.units(id) on delete cascade,
  mode text not null check (mode in ('practice', 'exam', 'understanding')),
  stage text not null default 'answering' check (stage in ('understanding', 'answering')),
  status text not null default 'active' check (status in ('active', 'completed', 'abandoned')),
  cursor integer not null default 0,          -- موضع الطالب في قائمة العناصر
  total integer not null default 0,            -- محسوب على الخادم؛ لا يُرسل للطالب
  policy jsonb not null default '{}'::jsonb,   -- تصفية/ترتيب مختار من الخادم
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz
);

-- عناصر الجلسة: تُملأ على الخادم عند الإنشاء، وتُخزَّن حالة كل عنصر
create table public.learning_session_items (
  session_id uuid not null references public.learning_sessions(id) on delete cascade,
  ordinal integer not null,
  item_type text not null check (item_type in ('practice', 'exam_sub')),
  item_id text not null,
  served_at timestamptz,
  submitted_at timestamptz,
  attempt_id uuid,                  -- مرجع المحاولة في practice_attempts/exam_attempts
  outcome text check (outcome in ('correct', 'incorrect', 'open', 'precise', 'incomplete', 'needs_review')),
  guidance_level text check (guidance_level in ('guided', 'semi_guided', 'independent')),
  primary key (session_id, ordinal)
);

-- ربط الجلسة بالمحاولة (عمود إضافي مسموح به على الجداول التاريخية)
alter table public.practice_attempts add column if not exists session_id uuid references public.learning_sessions(id) on delete set null;
alter table public.exam_attempts   add column if not exists session_id uuid references public.learning_sessions(id) on delete set null;

-- تأكيد المحاولة على الورق (بديل خادمي لـ confirmedOnPaper الحالي)
alter table public.exam_attempts add column if not exists confirmed_on_paper boolean not null default false;

-- ربط جلسة المصادقة بالجهاز: يجعل إبطال الجهاز نافذًا في RLS
alter table public.registered_devices add column if not exists auth_session_id uuid;
create index if not exists registered_devices_session_idx on public.registered_devices (user_id, auth_session_id);
```

**RLS للجداول الجديدة:**
- `learning_sessions` / `learning_session_items`: `select` للمالك `auth.uid() = user_id`؛ **لا insert/update/delete مباشر من العميل**. كل التعديل عبر دوال `security definer` تتحقق من `auth.uid()` + صلاحية الوحدة + الجهاز.
- لا تُرسل `total` ولا `policy` ولا `cursor` للطالب في الحمولة.

### 3.3 دوال قاعدة البيانات (RPC) الجديدة

| الدالة (private ثم غلاف public) | الوظيفة |
|---|---|
| `start_learning_session(p_unit_id, p_mode, p_stage, p_reset)` | تتحقق من الصلاحية؛ تُغلق جلسة نشطة سابقة إن طُلب `reset`؛ تنشئ جلسة وتُدرج العناصر بحسب سياسة الخادم (أدناه)؛ تعيد `session_id` فقط |
| `advance_learning_session(p_session_id)` | تقفل الجلسة `FOR UPDATE`؛ تُرجع العنصر الحالي إن لم يُرسل بعد؛ إن أُرسل تتحرك للموضع التالي وتعيد `ordered_item_id` للعنصر التالي (أو `completed`) |
| `submit_session_practice_answer(p_session_id, p_choice_ids, p_student_answer, p_idempotency_key)` | تتحقق أن `p_practice_id` = العنصر الحالي للجلسة (لا يمكن الإجابة عن سؤال مستقبلي)؛ تنفّذ نفس منطق `submit_practice_attempt`؛ تربط `attempt_id` بالعنصر؛ **لا تعيد** أي شيء عن العنصر التالي |
| `submit_session_exam_attempt(p_session_id, p_sub_question_id, p_student_answer, p_confirmed_on_paper, p_idempotency_key)` | تتحقق أن الجزء ينتمي للسؤال الحالي في الجلسة؛ تتطلب إجابة غير فارغة **أو** `confirmed_on_paper = true`؛ تسجّل المحاولة وتربطها |
| `record_exam_self_assessment` / `reveal_...` | تبقى `reveal_exam_model_answer` و`assess_exam_attempt` كما هما (مع بوابة «لا كشف دون محاولة مسجّلة» المطبقة أصلًا) |
| `session_payload(p_session_id)` | (داخلية) تجهّز حمولة العنصر الحالي فقط: نص السؤال، السند، الخيارات، مستوى التوجيه، ملخّص تقدم الجلسة **دون أي ردود أو أسئلة أخرى** |

**سياسة الترتيب (على الخادم — `policy.ts` نقي ومختبر):**
1. ترتيب الهدف: في `understanding`: أسئلة `comprehension` المرتبطة بمحور قُرئ أولًا (عبر `primary_node_id → section_id`)، ثم البقية. في `answering`: open أولًا للعقد الضعيفة (آخر محاولة خاطئة/تحتاج مراجعة)، ثم غير المُعتمد، ثم البقية؛ لا تكرار متتالٍ لنفس العقدة إن أمكن.
2. حجم الجلسة: افتراضيًا 10 عناصر كحد أقصى لكل جلسة (قابل للضبط من `app_settings` لاحقًا)؛ لا يُعاد ترتيب العناصر بعد بدء الجلسة.
3. عند استئناف جلسة نشطة: يعيد الخادم العنصر الحالي (وإن كان مُرسلًا ولم يُستكمل الانتقال، يعيد نتيجته المخزّنة ثم ينتظر «التالي»).

### 3.4 عقود Server Functions الجديدة (`src/features/learning/server/session.fns.ts`)

| الدالة | المدخلات | المخرجات (لا تحتوي أجوبة/أسئلة مستقبلية) |
|---|---|---|
| `getOrStartSessionFn` | `{ unitId, mode, stage?, reset? }` | `{ sessionId, mode, stage, status, currentItem: { kind, prompt, sourceText, label?, commandVerb?, selectionMode?, choices?, guidance } , progress: { answeredInSession, correctInSession, openInSession? } , resume?: { submitted: true, attemptId, feedbackReady } }` أو `{ currentItem: null, status: 'completed' }` |
| `submitSessionAnswerFn` | `{ sessionId, itemId, choiceIds?, studentAnswer?, idempotencyKey }` | تغذية راجعة كاملة للعنصر **المُرسل فقط** (يُعاد استخدام رد `submit_practice_attempt` القائم: `isCorrect`, `correctChoiceIds`, `explanation`, `modelAnswer`, `selfCheckCriteria`, `selfAssessment`) + `verbAnalysis` + `guidanceLevel` |
| `nextSessionItemFn` | `{ sessionId }` | العنصر التالي فقط أو `{ completed: true, summary: {...} }` |
| `submitSessionExamAnswerFn` | `{ sessionId, questionId, subQuestionId, studentAnswer?, confirmedOnPaper?, idempotencyKey }` | `{ attemptId }` فقط (لا نموذج) |
| `revealExamAttemptFn` / `assessExamAttemptFn` | كما هما حاليًا | كما هما (مع تحقق الجلسة اختياريًا) |

**ضمانات:**
- **لا تسريب مسبق:** استعلامات حمولة العنصر تقرأ `practice_items`+`practice_choices` (بلا مفاتيح) أو `exam_questions`+`exam_sub_questions` (بلا `exam_model_answers`). مفاتيح الإجابة تُقرأ فقط داخل RPC التسليم وتُعاد بعد التسليم.
- **استعادة التحديث:** حالة الجلسة كلها على الخادم؛ تحديث الصفحة ينادي `getOrStartSessionFn` فيستأنف نفس `sessionId` بنفس العنصر/الحالة. المسودة المحلية (`sessionStorage`) تبقى فقط لنص الإجابة غير المُرسل ولنفس `idempotencyKey`.
- **Idempotency:** إعادة الإرسال بنفس المفتاح تعيد نفس النتيجة (`already_submitted: true`) دون محاولة جديدة.
- **تحقق الخادم:** حجم الخيارات، انتماء الخيارات للسؤال، نمط الاختيار، نص ≤4000، تزامن الجلسة.
- **الأداء:** لا تحميل إضافي للكتالوج الكامل (`catalog.ts` يُحذف من مسار الطالب).

---

## 4. نظام الإجابة المنهجية

### 4.1 تحليل أفعال الأوامر (`logic/answering.ts` نقي + اختبارات)

```ts
type VerbKey = 'define' | 'explain' | 'justify' | 'clarify' | 'infer' | 'analyze'
             | 'compare' | 'extract' | 'apply' | 'mention' | 'classify' | 'prove'
export type VerbAnalysis = {
  verb: VerbKey | null
  labelAr: string | null
  source: 'tagged' | 'inferred' | 'none'   // tagged = من command_verb، inferred = من نص السؤال
  confidence: 'high' | 'medium' | 'none'
  matchedText: string | null
}
```
- معجم عربي مشتق حرفيًا من الأفعال الواردة في المنهج (عرّف/اشرح/علّل/بيّن/استنتج/حلّل/قارن/استخرج/وظّف/اذكر/حدّد/صنّف/استدل…) مع مطابقة الجذر بعد التطبيع (إزالة التشكيل، توحيد الهمزات والتاء المربوطة).
- الأولوية：`command_verb` الموسوم في قاعدة البيانات؛ عند غيابه يُستدل من نص السؤال؛ وإلا `none` (ولا يُخترع فعل).
- لا يُعدّل هذا التحليل أي حقل مخزّن؛ يُحسب عند العرض فقط + يُخزَّن `guidance_level` في عنصر الجلسة.

### 4.2 قوالب الخطوات المنهجية (مقترح منتج — يحتاج اعتماد المالك)

- **لا تُنشأ من فراغ معرفي ديني**: هي هياكل إجابة عامة (إجراءات) لكل فعل أمر، مثل: «عرّف: حدّد المفهوم، ثم الجنس القريب، ثم الفصل المميز» — تُخزَّن في `app_settings` تحت المفتاح `methodology_frameworks` مع حالة كل قالب `approved: boolean` (تبدأ `false`) و`source: 'product_suggestion'`، وتُدار من صفحة إدارية.
- في واجهة الطالب:
  - إن وُجد `methodology_tip` مخزّن للسؤال → يُعرض كما هو.
  - إن وُجدت `unit_rules` في الوحدة → رابط «قواعد المنهجية لهذه الوحدة».
  - إن وُجد قالب فعل **معتمد** → يُعرض كـ«إطار عام للإجابة» مع وسمه بأنه إطار منهجي.
  - إن لا شيء → رسالة صريحة «لا يوجد إرشاد منهجي مضاف لهذا السؤال بعد» + زر الإبلاغ. **لا نصوص مولّدة.**
- الإطار الظاهر يُخصَّص حسب **الفعل** فقط، وليس حسب مادة السؤال؛ المحتوى العلمي يبقى من نموذج الإجابة الرسمي حيث وُجد.

### 4.3 التدرّج الثلاثي (موجّه → شبه موجّه → مستقل)

يحدده الخادم لكل عنصر جلسة عبر دالة نقية `guidanceLevel(evidence)`:

| المستوى | ما يراه الطالب قبل الإرسال |
|---|---|
| **موجّه** | نص السؤال + تحليل الفعل + خطوات الإطار (إن اعتمد) + تلميح «أين تجد المعلومة» يشتق من السند أو العقدة المرتبطة (`knowledge_node.core_summary` إن وُجد) |
| **شبه موجّه** | نص السؤال + تحليل الفعل + عناوين الخطوات فقط |
| **مستقل** | نص السؤال فقط |

**القاعدة (مبنية على أدلة، منطقية ومختبرة):**
- لا سجل محاولات للعقدة/السؤال → `guided`.
- آخر نتيجة: صحيحة أو `precise` → يرتقي مستوى؛ `incorrect` أو `needs_review` أو `incomplete` → يبقى/ينزل مستوى؛ غير ذلك (open بلا تقييم) → يبقى.
- مستوى السؤال يبدأ من مستوى العقدة المحسوب من تاريخ المحاولات، ما لم يخزّن سجل الجلسة خلافه.
- تُخزَّن المستويات في `learning_session_items.guidance_level` لأغراض التحليل الإداري لاحقًا.

### 4.4 التغذية الراجعة (قواعد صارمة)

- تصحيح الاختيار فورًا + التعليل **لكل إجابة حتى الصحيحة** (PRD §4.5-ج؛ البيانات الحالية: تعليل في 85/147 منشورًا — عند غيابه يظهر النص البديل «لا يوجد تعليل مضاف بعد» ولا يُخترع).
- الأسئلة المفتوحة: حفظ المحاولة أولًا، ثم إظهار النموذج (إن وُجد)، ثم **معايير التحقق فقط إن وُجدت** (0 حاليًا في التدريب؛ 6 في الامتحان)؛ ثم التقييم الذاتي بثلاثة خيارات. إن غابت المعايير: رسالة صريحة + زر الإبلاغ، دون أي معايير بديلة مولّدة.
- عند الخطأ: التعليل + اقتراح عنصر آخر من نفس `primary_node_id` (المنطق موجود؛ يبقى) أو إرجاع الطالب للمحور المرتبط.
- **لا تنقيط رقمي ولا «درجة»** في أي مكان.

---

## 5. التقدم القائم على الأدلة (Ability-based Progress)

### 5.1 الأبعاد الستة لكل وحدة (منفصلة، بلا دمج في «نسبة إتقان»)

تُحسب في `logic/ability.ts` (نقية + اختبارات) من صفوف خام يجلبها الخادم:

| البُعد | المصدر | قاعدة الحالة |
|---|---|---|
| **القراءة** | `user_section_progress` / عدد الأقسام الحية (للخادم فقط) | لم تبدأ / قرأت محاور (n) / أتممت الدرس |
| **الفهم** | محاولات `kind='comprehension'` (+ محطات الفهم) | لم تبدأ / تُختبر / أدلة فهم (كل محطات المحاور المربوطة صحيحة) |
| **الحفظ** | `memorization_summaries` + بطاقات مُدخلة (`user_card_states`) | لم تبدأ / حفظ جزئي (introduced < cards) / غطّيت البطاقات |
| **الاسترجاع** | `fsrs_review_logs` (نسبة good+easy إلى الكل، وعدد البطاقات المستقرة stability ≥ 21 يومًا) | لم تبدأ / تُراجع / استرجاع مستقر |
| **الإجابة** | `practice_attempts` (اختياري) + `exam_attempts` (مفتوح + تقييم ذاتي) + جلسات | لم تبدأ / أجب بمساعدة / أجب باستقلال (آخر محاولة لكل عنصر precise/صحيحة، وبلا تلميحات) |
| **الإتقان** | تجميع الأدلة لكل عقدة معرفية (القسم 5.2) | لا أدلة كافية / أدلة جزئية / عقدة متقنة (n) |

### 5.2 قاعدة الإتقان (لا تُعلن دون أدلة)

**عقدة معرفية `N` تُعدّ «متقنة» للطالب في الموسم إذا تحقّق:**
1. المحور المرتبط بها (`knowledge_nodes.section_id`) أُتمّ في `user_section_progress` (إن وُجد قسم).
2. ≥1 سؤال تدريب/امتحان مرتبط بها (`primary_node_id = N` أو `N = any(node_ids)`) أُجيب **صحيحًا أو `precise`** في **مستوى التوجيه `independent`** (أو دون تلميح إن كان السؤال اختيارًا).
3. ≥1 بطاقة مرتبطة بها (`flashcards.node_ids`) لها حالة `user_card_states` بـ `stability >= 21` يومًا.
4. لا محاولة **أحدث** لنفس العقدة نتيجة `incorrect/needs_review` (فقدان الإتقان عند الانتكاس).

- إن لم توجد عقدة مربوطة بأدلة كافية → لا تُعرض «متقنة»، بل «قيد البناء» مع بيان السبب.
- تُعرض النتيجة: `masteredNodes / linkedNodes` **فقط داخل لوحة الإدارة**؛ للطالب يُعرض: «عقد متقنة: n» مع قائمة العقد وحالتها (بدون مقام مخزون) — أو بلا أعداد إن كان الربط ناقصًا، مع نص «الربط بالعقد لم يكتمل لهذه الوحدة بعد».

### 5.3 أين تُعرض

- **مسار الوحدة (`UnitPath`)**: شريط المراحل الخمس (أفهم/أحفظ/أسترجع/أجيب بمنهجية/أتقن) مع حالة كل مرحلة ونص سبب مختصر + زر الخطوة التالية (يبقى منطق `nextStep` مع إعادة تسمية المراحل).
- **`TodaySections`**: يبقى التقدم المنفصل (قراءة/تدريب/ذاكرة/امتحان) ويُضاف سطر «جلستك النشطة» إن وُجدت.
- **`UnitsGrid`**: تفصيل التقدم يعرض الأبعاد الستة بدل النصوص الحالية.
- **إزالة كل عدّادات المخزون** من واجهة الطالب (`{index+1}/{items.length}`, «حاولت X من Y», «منشور للطلبة المؤهلين: X من Y» للمالك تبقى للمالك فقط).

---

## 6. لوحة الإدارة كـ CMS تعليمي مهني

| التحسين | التفصيل |
|---|---|
| **كيانات CMS جديدة** | `knowledge_node` (العنوان، الملخص الجوهري، الشرح، المثال، الكلمات المفتاحية، القسم، الدرجة) و`official_element` (العنوان، التحقق، الترتيب) و`learning_objective` (هدف الوحدة موجود؛ أهداف الأقسام عبر حقل جديد اختياري `unit_sections.learning_objective text`) — تُضاف إلى `CMS_ENTITIES` و`cms_save_content`/`cms_write_generic_row`/`cms_delete_content`/`cms_restore_revision` بقواعد الصلاحيات والنسخ والتزامن نفسها |
| **محرر الدرس المنظّم** | يبقى `UnitContentEditor` (تبويبات درس/مراجعة/تدريب/امتحان + WYSIWYG) ويُضاف: محرر الخريطة/العقد، حقول «أهداف التعلم» للوحدة والأقسام |
| **مراقبة الجودة** | توسيع `content-quality.ts`: فعل أمر غير محدد، معايير تحقق ناقصة، ربط عقدة ناقص، تعليل ناقص، سؤال فهم غير مرتبط بمحور، سؤال بلا نموذج، بطاقة بلا ربط |
| **لوحة التغطية** | `/admin/coverage` (القسم 2.1) + ملخص على `/admin` |
| **Brand Kit** | صفحة/قسم في `/admin/settings`: الشعار (رفع/مسار `/…`)، الأيقونة، اللون الأساسي/الثانوي/الخلفية/الإبراز، خط العناوين/المتن/القرآن (قائمة مغلقة: Tajawal, Readex Pro, Amiri, Amiri Quran, system). تُخزَّن في `app_settings` مفتاح `brand`، وتُحمَّل في `__root.tsx` عبر server fn وتُطبَّق كمتغيرات CSS (`--brand-*`) مع بديل افتراضي. تحقق صارم: ألوان hex فقط، الخطوط من القائمة، الروابط مسارات محلية فقط |
| **النسخ والاسترجاع** | يبقى كما هو (`content_revisions` + `cms_restore_revision`)؛ الكيانات الجديدة تدخل فيه |
| **أهداف التعلم** | حقل `learning_objective` للقسم يُعرض في رأس المحور بالقارئ إن وُجد |
| **تعديل أسئلة البنك** | يبقى `/admin/questions` بلا تغيير (بحث/تصفية/فتح في المحرر) |

**ملاحظة «المستويات»:** PRD يحصر المنصة في مستوى واحد (3 ثانوي، بلا شعب). هيكل المحتوى المعتمد = المادة (العلوم الإسلامية) ← الوحدات (18) ← الأقسام ← الكتل/الأنشطة. لا نضيف مستويات دراسية متعددة في v1.

---

## 7. المعمارية الأمنية (معالجة نتائج التدقيق)

| المعرّف | المعالجة التصميمية |
|---|---|
| SEC-01 حدود المعدل | جدول `private.rate_limit_counters(user_id, action, window_start, count)` + دالة `private.enforce_rate_limit(p_action text, p_limit int, p_window_sec int)` تُستدعى **داخل** RPC الحساسة (لا يُعتمد على الواجهة): `submit_practice_attempt` 60/5د، `record_exam_attempt` 40/5د، `submit_session_*` 60/5د، `redeem_voucher` 10/15د، `submit_payment_receipt` 8/ساعة، `record_content_report` 10/ساعة، `record_fsrs_review` 240/ساعة. تجاوز → `RATE_LIMITED` (كود خطأ جديد P3 سهل) |
| SEC-02 جدولة FSRS من الخادم | سحب `execute` عن `authenticated/anon` من `record_fsrs_review`; إضافة `record_fsrs_review_admin(p_user_id, …, p_new_card_limit)` بصلاحية `service_role` فقط (تُنفَّذ بـ `createSupabaseAdminClient()` بعد تحقق server fn من المستخدم + الجهاز + صلاحية الوحدة + وجود البطاقة + حد الجديدة اليومي داخل SQL). يحفظ الإدخال idempotent بنفس `review_event_id` |
| SEC-03 إبطال الجهاز في RLS | تخزين `auth_session_id` (من JWT claim `session_id`) في `registered_devices` عند heartbeat؛ دالة `private.is_active_session()` تُدمج في `private.can_access_unit` (وبالتالي كل سياسات المحتوى المدفوع)؛ إبطال الجهاز يمنع جلسته من قراءة المحتوى عبر REST خلال عمر الـJWT |
| SEC-04 إعداد OAuth | توثيق الإجراء (تحديث `site_url`/`uri_allow_list` عند ربط النطاق) — إعداد خارج المستودع، يُنفَّذ مع النطاق |
| SEC-05 تسريب الحمولات | محرك الجلسات (القسم 3) — لا أسئلة مستقبلية ولا أجوبة في أي حمولة |
| SEC-06 رؤوس الأمان | تحديث `public/_headers`: `Content-Security-Policy` (مع nonce/self + fonts.googleapis/gstatic + supabase origin)، `X-Content-Type-Options: nosniff`، `Referrer-Policy: strict-origin-when-cross-origin`، `Permissions-Policy`، `X-Frame-Options: DENY`، HSTS للـworkers.dev؟ (HSTS على نطاق مخصص فقط) — تُختبر محليًا على `wrangler dev` |
| SEC-07 مكافحة الكشط | حدود المعدل أعلاه + رصد: جدول/سجل أحداث إساءة (`rate_limit_counters` يُقرأ إداريًا) + لاحقًا علامات مائية بمعرّف جلسة غير حساس في صفحات الدرس (لا يُنفَّذ الآن؛ يتطلب قرار UX) |
| SEC-08 بوابة الكشف | `record_exam_attempt` يتطلب إجابة غير فارغة أو `confirmed_on_paper=true` على الخادم؛ `submit_practice_attempt` يضبط `model_answer_revealed_at` فقط للأسئلة المفتوحة (يُصحَّح ليُضبط عند التسليم الفعلي للنموذج) |
| SEC-09 `app_settings` | تقييد القراءة العامة إلى مفتاح `payment` العام فقط (view أو RPC عام)، واستبدال السياسة `using(true)` بسياسة تسمح فقط بـ `key in ('payment','brand')` |
| SEC-10 | الحفاظ على RLS/RBAC/aal2 + إضافة اختبارات SQL قابلة للتشغيل (سكربت `scripts/db-checks/*.sql` موثق) |

---

## 8. خطة التنفيذ المرحلية (المرحلة الثالثة)

### 8.1 الترحيلات (كلها إضافية، قابلة للتراجع)

| # | الترحيل | المحتوى |
|---|---|---|
| 15 | `20261216090000_learning_sessions.sql` | جداول الجلسات + الأعمدة الإضافية + RLS + RPC الجلسات + تحديث `submit_practice_attempt`/`record_exam_attempt` (ربط الجلسة + `confirmed_on_paper`) |
| 16 | `20261216091000_rate_limits_and_security.sql` | `rate_limit_counters` + `enforce_rate_limit` + دمجها في RPC الحساسة + `is_active_session` في `can_access_unit` + `record_fsrs_review_admin` وسحب صلاحية القديمة + سياسة `app_settings` |
| 17 | `20261216092000_cms_content_entities.sql` | `knowledge_node`/`official_element` في `cms_save_content`/`cms_write_generic_row`/`cms_delete_content` + `unit_sections.learning_objective` + المراجعات/التزامن |

**خطة التراجع:** كل ترحيل يبدأ بـ`create table if not exists`/`add column if not exists`؛ ملف rollback مرافق لكل ترحيل داخل `supabase/rollback/` (حذف الجداول/الأعمدة المضافة وإعادة تعريف الدوال السابقة) — لا يُطبَّق إلا بموافقة المالك.
**التطبيق على الإنتاج:** لا يتم في هذه المرحلة دون إذن صريح (سياسة AGENTS.md). تُختبر الترحيلات محليًا عبر PostgreSQL 17 مثبت محليًا إن أمكن، أو تُصاغ لتكون قابلة للتحقق عبر فحص SQL ثابت + تشغيل على فرع Supabase إن سمحت الخطة.

### 8.2 الملفات الجديدة/المعدلة (خريطة تنفيذية)

**جديد — منطق نقي مُختبَر:**
- `src/features/learning/logic/answering.ts` (+ test): تحليل الأفعال، مستويات التوجيه، اختيار قوالب الخطوات.
- `src/features/learning/logic/ability.ts` (+ test): الأبعاد الستة + قواعد الإتقان.
- `src/features/learning/logic/coverage.ts` (+ test): مصفوفة التغطية لكل وحدة × مرحلة.
- `src/features/learning/logic/session-policy.ts` (+ test): ترتيب العناصر، حجم الجلسة، الاستئناف.
- `src/features/learning/server/session.fns.ts`: عقود الجلسات (القسم 3.4).
- `src/features/learning/server/coverage.fns.ts`: تغطية الوحدة/المنهج (طالب/إدارة).
- `src/features/learning/components/PracticeSession.tsx` + `ExamSession.tsx` + `QuestionAnalysisCard.tsx` + `StageTrack.tsx` (بديل `PracticeRunner`/`ExamRunner`/`UnitPath` جزئيًا).
- `src/features/admin/server/brand.fns.ts` + `src/features/admin/components/BrandKitCard.tsx`.
- `src/features/admin/components/CoverageBoard.tsx` + `src/routes/admin/coverage.tsx`.
- `src/features/admin/components/cms/ConceptEditor.tsx` و`OfficialElementEditor.tsx` (كيانات CMS).
- `src/features/learning/server/health-progress.ts` (أو داخل `progress.fns.ts`): `getUnitAbilityFn`.

**معدّل:**
- حذف: `QuestionBank.tsx`, `getBankFn`, `catalog.ts` (إن لم يعد مستخدمًا), `use-practice-round.ts`, `PracticeRunner.tsx` (إن استُبدل) — مع تنظيف الإشارات.
- `src/routes/_app/units.index.tsx` (إزالة `bank`)، `TodaySections` (إزالة الرابط)، `UnitScreen.tsx`, `UnitPath.tsx`, `units.$unitId.tsx`, `review.fns.ts`, `path.fns.ts`, `progress.fns.ts`.
- `src/features/auth/server/session.ts` (إضافة `sessionId` وربط الجهاز)، `src/features/billing/server/billing.fns.ts` (حدود المعدل لا تتطلب تغييرًا إن طُبقت في RPC)، `src/features/admin/logic/cms.ts` (+ اختبار)، `content-quality.ts` (+ اختبار)، `content.fns.ts`, `settings.fns.ts`, `routes/admin/settings.tsx`, `__root.tsx`, `public/_headers`, `database.types.ts` (بعد الترحيلات).

### 8.3 الاختبارات المطلوبة

- وحدات منطقية جديدة (`answering`, `ability`, `coverage`, `session-policy`) — اختبارات Vitest ضمن `bun run qa`.
- اختبارات عدم التسريب على مستوى العقد: `session.fns.ts` لا يستورد/يقرأ `practice_answer_keys`/`exam_model_answers` إلا داخل مسار التسليم (يُختبر بفحص منطقي/ثابت).
- تحديث الاختبارات القائمة المتأثرة بحذف البنك (`path.test.ts`, `continuity.test.ts`, `crm`?..).
- سكربتات تحقق SQL في `scripts/db-checks/` (RLS/الأدوار/حدود المعدل/الجلسات) قابلة للتشغيل عند توفر PostgreSQL محلي.
- `bun run qa` أخضر قبل الإنهاء + `bunx tsc --noEmit` صريح.

### 8.4 ترتيب التنفيذ (دفعات)

1. **دفعة أ — منطق نقي أولًا:** `answering`, `ability`, `coverage`, `session-policy` + اختبارات + تحديث `path.ts`/`errors.ts` (كود `RATE_LIMITED`, `SESSION_EXPIRED`, `ITEM_ALREADY_ANSWERED`).
2. **دفعة ب — الترحيلات + أنواع قاعدة البيانات:** ملفات الترحيل الثلاثة + rollback + تحديث `database.types.ts`.
3. **دفعة ج — الخادم:** `session.fns.ts`, `coverage.fns.ts`, `ability` endpoint, `review.fns.ts` (استدعاء `record_fsrs_review_admin`), `session.ts` (session id), `settings.fns.ts` (brand + frameworks), `content.fns.ts` (كيانات جديدة).
4. **دفعة د — واجهة الطالب:** إزالة البنك، `PracticeSession`/`ExamSession`/`StageTrack`، تحديث `UnitScreen`/`UnitPath`/`TodaySections`/`UnitsGrid`، إخفاء عدادات المخزون.
5. **دفعة هـ — الإدارة:** `CoverageBoard`, `BrandKitCard`, `ConceptEditor`/`OfficialElementEditor`, توسيع الجودة.
6. **دفعة و — الأمن والتحسين:** `_headers`, مراجعة النصوص، `bun run qa`, بناء `vp build` إن أمكن، تحديث الوثائق (`docs/IMPLEMENTATION_REPORT_AR.md`).

---

## 9. قرارات تحتاج اعتماد المالك صراحة (مُعلَّمة ولا تُنفَّذ تلقائيًا)

1. **الكتل المحذوفة ناعمًا (380):** هل تُستعاد «الوصايا الذهبية» و«نصائح تطبيقية» إلى الدرس، أم تُنقل إلى «القواعد/الفوائد»؟ وهل تُراجع بقية الكتل المحذوفة أم تُترك (لأنها منقولة إلى جداول التدريب/الامتحان)؟ التصميم لا يعيدها دون قرار.
2. **الوحدات الـ14 المسودة:** نشرها للطلاب يتطلب مراجعة علمية؛ لا يفترض هذا التصميم نشرها.
3. **قوالب الخطوات المنهجية للأفعال:** نصوص إجرائية مقترحة تحتاج موافقة قبل ظهورها (`approved`).
4. **حجم جلسة التدريب اليومي** (افتراضي 10) وسقف البطاقات الجديدة (12) — قابلان للضبط لاحقًا.
5. **حدود المعدل** (القيم أعلاه) — قابلة للتعديل من جدول إعدادات إن رغب المالك.
6. **سياسة الرسوم/الإشعارات/النطاق** خارج نطاق هذه المرحلة.

---

## 10. مخاطر وقيود معروفة

- **بيانات الربط ناقصة:** 5 عناصر تدريب فقط لها `primary_node_id` و38 سؤالًا فرعيًا فقط لها `node_ids` → مرحلتا «الفهم» و«الإتقان» ستظهران «قيد البناء» في معظم الوحدات حتى يربط المالك العناصر (المحرر الإداري يوفّر الربط؛ لا نربط آليًا).
- **معايير التحقق شبه معدومة (0/806 + 6/580):** التغذية الراجعة بالمعايير لن تظهر إلا حيث توجد؛ هذا مقصود ولا يُستبدل بمعايير مولّدة.
- **تطبيق الترحيلات على الإنتاج** خارج هذه المرحلة (يتطلب إذن المالك)، لذا لا يمكن التحقق الحي من RLS الجديدة إلا بعد التطبيق.
- **لا PostgreSQL محلي** في بيئة العمل الحالية → اختبارات الاستعادة/الترحيل تحتاج تجهيز قاعدة محلية أو فرع Supabase.
- **النطاق `dirayadz.com` غير مسجل** و`site_url` لا يزال localhost — يمنع اختبار OAuth الحي ويؤجل رؤوس HSTS للنطاق.
