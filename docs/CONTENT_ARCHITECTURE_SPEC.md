# هندسة وبنية المحتوى العلمي الجديدة — منصة دِراية (Content Architecture Specification)

> **مرجع الهوية البصرية الحالية:** [دليل العلامة ونظام التصميم v7](diraya-brand-kit-v7.html). تظل هذه الوثيقة مرجع بنية المحتوى.

---

## 1. التسلسل الهرمي للمحتوى في القالب الرباعي

```text
المادة: العلوم الإسلامية (3AS - جميع الشعب، دون تفريع)
 └── الوحدة (units: U01..U19، النمط unit_archetype، رابط الفيديو video_url، الحالة)
       ├── 1. افهم (Understand)
       │     ├── المحاور (unit_sections) + كتل الشرح والمنهجية (lesson_blocks: narrative/introduction/methodology)
       │     ├── الشواهد الشرعية (religious_texts — محفوظة بنصها الموثق)
       │     └── الجداول وجداول التمييز والقواعد والفوائد (content_tables، distinction_tables، unit_rules، unit_benefits)
       ├── 2. احفظ (Memorize — 3 تبويبات فرعية في الوحدة)
       │     ├── الملخص المفاهيمي الرسمي (memorization_summaries: title، is_official_conceptual، hidden_phrases[])
       │     ├── الخريطة الذهنية التفاعلية (mindmaps / mindmap_nodes: summary_content، memorization_id)
       │     └── بطاقات الوحدة (flashcards — تعرض كاملة للوحدة نفسها في الوحدة، وتُجدول بـ FSRS في /review)
       ├── 3. تدرب (Practice)
       │     └── الأسئلة التطبيقية ومفاتيحها المحمية (practice_items / practice_choices / practice_answer_keys)
       │           الأنماط: single | multiple | fill_blank | open
       ├── 4. أجب بمنهجية (Methodology / Exam)
       │     └── أسئلة البكالوريا والمقترحة والاستخراج (exam_questions [bac/suggested/extraction] + exam_sub_questions + exam_model_answers)
       └── الطبقة المرجعية والعلاقات (official_elements، knowledge_nodes، content_relations)
```

---

## 2. الإضافات البنيوية المعتمدة في الترحيل `20261216130000_four_pillar_template.sql`

### أ. الفيديو الاختياري للدرس (`public.units`)
- **`video_url text`** مع قيد فحص (`units_video_url_check`) يقبل `NULL` أو عنوان `https?://` صالح.
- يدار ذريًا عبر الدالة المؤمنة `private.cms_set_unit_video` / `public.cms_set_unit_video` مع التحقق من التعديل المتزامن (`expected_updated_at -> CONCURRENT_EDIT`) وتسجيل التعديل في `admin_audit_logs`.
- يدعم التنسيق في الواجهة (`LessonVideoCard`) تحويل روابط `youtube.com` / `youtu.be` إلى `youtube-nocookie.com/embed/...` وروابط `vimeo.com` إلى `player.vimeo.com/video/...` مع تهيئة `frame-src` في `src/lib/security/headers.ts`.

### ب. الملخص المفاهيمي وإخفاء العبارات (`public.memorization_summaries`)
- **`title text`:** عنوان واضح لكل بطاقة مفاهيمية.
- **`is_official_conceptual boolean not null default true`:** يميّز العناصر المفاهيمية المقررة للحفظ ليعرضها تبويب «ملخص الحفظ» بدقة.
- **`hidden_phrases text[] not null default '{}'`:** مصفوفة عبارات مفتاحية يقوم التلميذ بإخفائها وكشفها بشكل فردي أو جماعي أثناء التسميع النشط عبر `splitParagraphWithCloze` (مطابقة مرنة للتشكيل مع الحفاظ على النص الأصلي حرفيًا).

### ج. الخريطة الذهنية التفاعلية بنمط NotebookLM (`public.mindmap_nodes`)
- **`summary_content text`:** نص الملخص الذي يظهر فورًا عند ضغط التلميذ على الفرع داخل الخريطة التفاعلية.
- **`memorization_id text references public.memorization_summaries(id) on delete set null`:** ربط مباشر اختياري ببطاقة من ملخص الحفظ (مع فهرس جزئي `mindmap_nodes_memorization_idx`).
- **دالة الحل الموحدة (`resolveMindmapNodeSummary`):** `summaryContent` الصريح ← نص عنصر `memorizationId` المرتبط ← الملخصات المرتبطة عبر `nodeIds` ← `knowledge_nodes.core_summary`.

### د. أسئلة إكمال الفراغ (`public.practice_items`)
- توسيع القيد `practice_items_selection_mode_check` ليقبل: `('single', 'multiple', 'fill_blank', 'open')`.
- دوال التطبيع والمطابقة العربية الخادمة (`private.normalize_arabic_fill` و`private.match_fill_blank_answer`) تستخدم نطاقات `chr(1611)..chr(1631), chr(1648), chr(1600)` لإزالة الحركات والتطويل وتوحيد الألف والياء والتاء المربوطة، ومطابقة البدائل المفصولة بـ `|` أو `؛`، داخل `private.submit_session_practice_answer`.
- إزالة تسريب الإجابة: يبقى `practice_answer_keys.model_answer` و`explanation` مخفيين على الخادم حتى يسجّل الطالب إجابته أو يطلب كشفها بعد التصحيح (`session.fns.ts`).

### هـ. إعدادات التكرار المتباعد اليومية للتلميذ (`public.profiles`)
- **`review_daily_new_limit integer` (`3..50`)** و**`review_daily_max_cards integer` (`10..120`)**.
- تعديل آمن ومحدود للصلاحيات via `update_my_review_settings(p_daily_new, p_daily_max)` (مع التحقق `p_daily_max >= p_daily_new` و`auth.uid()`).
- يُطبَّق على الخادم داخل `getReviewQueueFn`, `getMyReviewSettingsFn`, و`reviewFlashcardFn` (عبر `readUserReviewLimits` + `normalizeReviewLimits`).

---

## 3. التوافق الرجعي وسلامة البيانات

- **محافظة تامة على البيانات الأصلية:** جميع أعمدة الترحيل إضافية مع قيم افتراضية آمنة؛ لم تُحذف أو تُعدَّل أي بيانات قرآنية أو حديثية قائمة.
- **توافق مع قاعدة البيانات غير المهاجرة (`optional-schema.ts`):** استعلامات الخادم (`lesson.fns.ts`، `review.fns.ts`، `settings.fns.ts`) تتعامل بأمان عبر `isMissingSchemaResource` للرجوع إلى الأعمدة الأساسية ريثما يعتمد المالك تطبيق الترحيل على البيئة الحية.
- **مسار التراجع (`supabase/rollback/20261216130000_four_pillar_template_rollback.sql`):** متاح لتعكس التغييرات البنيوية بسلامة عند الحاجة.
