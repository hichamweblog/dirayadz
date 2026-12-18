/**
 * منهجية الإجابة: تحليل فعلي الأمر (command verb) ومستوى Guidance.
 *
 * هذه الطبقة منطق خالص (pure) بلا وصول إلى قاعدة البيانات: تُستعمل في الخادم
 * لبرمجة الجلسة (أي سؤال متى وبأي مستوى مرافقة) وفي الواجهة لشرح السبب.
 *
 * مصدر الحقول: exam_sub_questions.command_verb / methodology_tip و
 * practice_items.selection_mode + مفاتيح الإجابة.
 */

export type VerbCapability = 'recall' | 'understanding' | 'application' | 'analysis'

export type AnswerShape =
  | 'list'
  | 'definition'
  | 'explanation'
  | 'reasoning'
  | 'evidence'
  | 'comparison'
  | 'classification'
  | 'application'
  | 'free'

export type GuidanceLevel = 'guided' | 'semi_guided' | 'independent'

export type CommandVerbProfile = {
  readonly verb: string
  readonly capability: VerbCapability
  readonly answerShape: AnswerShape
  /** الأمر يفترض نصاً يُستخرج منه (فهم/تحديد) لا استرجاعاً من الذاكرة. */
  readonly requiresText: boolean
  /** لا تُقبل إجابة بلا نموذج مرجعي للمقارنة. */
  readonly modelAnswerRequired: boolean
}

/**
 * معجم فعلي الأوامر المعتمد. الاستخراج/البيان… مذكوران في PRD؛ بقية الأوامر
 * مقترحات من المنتج وتُراجع من مالك المحتوى قبل اعتماد قوالب المنهجية.
 */
export const COMMAND_VERB_PROFILES: readonly CommandVerbProfile[] = [
  {
    verb: 'استخرج',
    capability: 'understanding',
    answerShape: 'evidence',
    requiresText: true,
    modelAnswerRequired: true,
  },
  {
    verb: 'حدّد',
    capability: 'understanding',
    answerShape: 'evidence',
    requiresText: true,
    modelAnswerRequired: true,
  },
  {
    verb: 'بيّن',
    capability: 'understanding',
    answerShape: 'explanation',
    requiresText: false,
    modelAnswerRequired: true,
  },
  {
    verb: 'أوضِح',
    capability: 'understanding',
    answerShape: 'explanation',
    requiresText: false,
    modelAnswerRequired: true,
  },
  {
    verb: 'اشرح',
    capability: 'understanding',
    answerShape: 'explanation',
    requiresText: false,
    modelAnswerRequired: true,
  },
  {
    verb: 'علّل',
    capability: 'analysis',
    answerShape: 'reasoning',
    requiresText: false,
    modelAnswerRequired: true,
  },
  {
    verb: 'استنتج',
    capability: 'analysis',
    answerShape: 'reasoning',
    requiresText: true,
    modelAnswerRequired: true,
  },
  {
    verb: 'حلّل',
    capability: 'analysis',
    answerShape: 'reasoning',
    requiresText: true,
    modelAnswerRequired: true,
  },
  {
    verb: 'قارن',
    capability: 'analysis',
    answerShape: 'comparison',
    requiresText: false,
    modelAnswerRequired: true,
  },
  {
    verb: 'صنّف',
    capability: 'application',
    answerShape: 'classification',
    requiresText: true,
    modelAnswerRequired: true,
  },
  {
    verb: 'اذكر',
    capability: 'recall',
    answerShape: 'list',
    requiresText: false,
    modelAnswerRequired: true,
  },
  {
    verb: 'عدّد',
    capability: 'recall',
    answerShape: 'list',
    requiresText: false,
    modelAnswerRequired: true,
  },
  {
    verb: 'عرّف',
    capability: 'recall',
    answerShape: 'definition',
    requiresText: false,
    modelAnswerRequired: true,
  },
  {
    verb: 'سمِّ',
    capability: 'recall',
    answerShape: 'list',
    requiresText: false,
    modelAnswerRequired: true,
  },
  {
    verb: 'طبّق',
    capability: 'application',
    answerShape: 'application',
    requiresText: true,
    modelAnswerRequired: true,
  },
  {
    verb: 'وظّف',
    capability: 'application',
    answerShape: 'application',
    requiresText: false,
    modelAnswerRequired: true,
  },
  {
    verb: 'أعطِ مثالاً',
    capability: 'application',
    answerShape: 'application',
    requiresText: false,
    modelAnswerRequired: true,
  },
  {
    verb: 'ما حكم',
    capability: 'application',
    answerShape: 'reasoning',
    requiresText: true,
    modelAnswerRequired: true,
  },
  {
    verb: 'ما الفرق',
    capability: 'analysis',
    answerShape: 'comparison',
    requiresText: false,
    modelAnswerRequired: true,
  },
  {
    verb: 'لماذا',
    capability: 'analysis',
    answerShape: 'reasoning',
    requiresText: false,
    modelAnswerRequired: true,
  },
]

/** مفتاش الأمر بعد التطبيع (بدون تشكيل، بألف/ياء موحّدة). */
export const COMMAND_VERB_LOOKUP: ReadonlyMap<string, CommandVerbProfile> = new Map(
  COMMAND_VERB_PROFILES.map((profile) => [normalizeCommandText(profile.verb), profile]),
)

/**
 * تطبيع نص عربي للمقارنة: إزالة التشكيل والتطويل، توحيد الألف والياء،
 * و إزالة شرطات التعداد/Fواصل في بداية السطر.
 */
export function normalizeCommandText(value: string): string {
  return value
    .replace(/[\u064B-\u0652\u0640\u0670]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/[ى]/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/[\u060C.,;:!?\-–—*•"'()[\]]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export type VerbAnalysis =
  | {
      readonly status: 'tagged'
      readonly verb: string
      readonly profile: CommandVerbProfile
      readonly templateId: string | null
    }
  | {
      readonly status: 'inferred'
      readonly verb: string
      readonly profile: CommandVerbProfile
      readonly matched: string
    }
  | { readonly status: 'none'; readonly verb: string | null }

export type VerbAnalysisInput = {
  readonly commandVerb?: string | null
  readonly prompt?: string | null
  readonly methodologyTip?: string | null
  readonly templateId?: string | null
}

/**
 * تصنيف فعلي الأمر:
 * - tagged: وُجد الأمر في المعجم كحقل مستقل (تصنيف محرّر موثوق).
 * - inferred: الحقل فارغ لكن أول النص يطابق أمراً معروفاً (افتراض منخفض الثقة).
 * - none: لا أمر محدداً؛ السائل يحتاج مرافقة كاملة.
 */
export function analyzeCommandVerb(input: VerbAnalysisInput): VerbAnalysis {
  const labeled = normalizeCommandText(input.commandVerb ?? '')
  if (labeled.length > 0) {
    const exact = COMMAND_VERB_LOOKUP.get(labeled)
    if (exact) {
      return {
        status: 'tagged',
        verb: exact.verb,
        profile: exact,
        templateId: emptyToNull(input.templateId),
      }
    }
    // أمر مركّب مثل «استخرج وبيّن» أو «علّل مع الدليل»: نلتقط أول أمر معروف.
    for (const profile of COMMAND_VERB_PROFILES) {
      const needle = normalizeCommandText(profile.verb)
      if (labeled.startsWith(needle)) {
        return {
          status: 'tagged',
          verb: profile.verb,
          profile,
          templateId: emptyToNull(input.templateId),
        }
      }
    }
  }

  const prompt = normalizeCommandText(input.prompt ?? '')
  if (prompt.length > 0) {
    const head = prompt.slice(0, 40)
    for (const profile of COMMAND_VERB_PROFILES) {
      const needle = normalizeCommandText(profile.verb)
      if (head.startsWith(needle)) {
        return { status: 'inferred', verb: profile.verb, profile, matched: needle }
      }
    }
  }

  return { status: 'none', verb: labeled.length > 0 ? (input.commandVerb ?? '').trim() : null }
}

/** Return all distinct known command verbs in the instruction, in the order they occur. */
export function analyzeCommandVerbs(input: VerbAnalysisInput): VerbAnalysis[] {
  const prompt = ` ${normalizeCommandText(input.prompt ?? '')} `
  const commandVerb = ` ${normalizeCommandText(input.commandVerb ?? '')} `
  const matches: Array<{ position: number; analysis: VerbAnalysis }> = []

  for (const profile of COMMAND_VERB_PROFILES) {
    const needle = normalizeCommandText(profile.verb)
    const findPosition = (text: string) => {
      const directPosition = text.indexOf(` ${needle} `)
      const joinedPosition = text.indexOf(`و${needle} `)
      if (directPosition < 0) return joinedPosition
      return joinedPosition < 0 ? directPosition : Math.min(directPosition, joinedPosition)
    }
    const promptPosition = findPosition(prompt)
    const commandPosition = findPosition(commandVerb)
    if (
      (promptPosition < 0 && commandPosition < 0) ||
      matches.some((match) => match.analysis.verb === profile.verb)
    ) {
      continue
    }

    matches.push({
      position: promptPosition >= 0 ? promptPosition : prompt.length + commandPosition,
      analysis:
        commandPosition >= 0
          ? {
              status: 'tagged',
              verb: profile.verb,
              profile,
              templateId: emptyToNull(input.templateId),
            }
          : { status: 'inferred', verb: profile.verb, profile, matched: needle },
    })
  }

  return matches.length
    ? matches.sort((a, b) => a.position - b.position).map((match) => match.analysis)
    : [analyzeCommandVerb(input)]
}

export const GUIDANCE_LABELS: Record<GuidanceLevel, string> = {
  guided: 'إجابة موجّهة (خطوة بخطوة)',
  semi_guided: 'إجابة شبه موجّهة (تلميح ثم تقييم)',
  independent: 'بناء مستقل ثم مقارنة بالنموذج',
}

export type GuidanceInput = {
  readonly analysis: VerbAnalysis
  readonly hasModelAnswer: boolean
  readonly hasSelfCheckCriteria: boolean
  /** هل سبق للمتعلم أن أجاب هذا النوع وحده إجابة صحيحة/دقيقة؟ */
  readonly priorIndependentSuccess: boolean
  /** عدد المحاولات السابقة على نفس المهارة (تدريباً أو امتحاناً). */
  readonly priorAttempts: number
}

/**
 * سلّم المرافقة: لا نطلب إجابة مستقلة إلا إذا وُجد نموذج للمقارنة، وكان الأمر
 * محدداً، وقد سبق تطبيق المنهجية. لا نكشف النموذج قبل الإجابة (PRD §9).
 */
export function guidanceLevelFor(input: GuidanceInput): GuidanceLevel {
  if (!input.hasModelAnswer) return 'guided'
  if (input.analysis.status === 'none') return 'guided'
  if (input.analysis.status === 'inferred' && !input.priorIndependentSuccess) {
    return 'semi_guided'
  }
  if (!input.hasSelfCheckCriteria) return 'semi_guided'
  if (input.priorAttempts === 0) return 'semi_guided'
  return input.priorIndependentSuccess ? 'independent' : 'semi_guided'
}

export type Answerability =
  | { readonly ok: true }
  | { readonly ok: false; readonly code: 'ANSWER_KEY_MISSING' | 'MODEL_ANSWER_MISSING' }

/**
 * سؤال تدريبي قابل للتصحيح آلياً أو ذاتياً؟ نرفض تقديمه داخل الجلسة إن لم يمكن
 * إعطاء تغذية راجعة (تصحيح مفرد/متعدد، إكمال فراغ، أو نموذج للإجابة المفتوحة).
 */
export function normalizeArabicFill(value: string): string {
  return value
    .replace(/[\u064B-\u065F\u0670\u0640]/gu, '')
    .toLowerCase()
    .replace(/[أإآ]/gu, 'ا')
    .replace(/ى/gu, 'ي')
    .replace(/ة/gu, 'ه')
    .replace(/\s+/gu, ' ')
    .trim()
}

export function matchFillBlankAnswer(student: string, accepted: string): boolean {
  const cleanStudent = normalizeArabicFill(student)
  if (!cleanStudent) return false
  return accepted
    .split(/[|؛]/u)
    .map((candidate) => normalizeArabicFill(candidate))
    .some((candidate) => candidate.length > 0 && candidate === cleanStudent)
}

import type { PracticeSelectionMode } from './interactive-practice'

export type { PracticeSelectionMode }

export function evaluatePracticeAnswerability(input: {
  readonly selectionMode: PracticeSelectionMode
  readonly correctChoiceIds: readonly string[]
  readonly modelAnswer: string | null
  readonly hasInteractiveKey?: boolean
}): Answerability {
  if (input.selectionMode === 'open' || input.selectionMode === 'fill_blank') {
    const hasModel = normalizeCommandText(input.modelAnswer ?? '').length > 0
    return hasModel ? { ok: true } : { ok: false, code: 'MODEL_ANSWER_MISSING' }
  }
  if (
    input.selectionMode === 'word_bank' ||
    input.selectionMode === 'categorization' ||
    input.selectionMode === 'matching'
  ) {
    return input.hasInteractiveKey ? { ok: true } : { ok: false, code: 'ANSWER_KEY_MISSING' }
  }
  return input.correctChoiceIds.length > 0
    ? { ok: true }
    : { ok: false, code: 'ANSWER_KEY_MISSING' }
}

/** سؤال امتحاني: يحتاج إجابة نموذجية ليُقيَّم ذاتياً بعد الكشف. */
export function evaluateExamAnswerability(input: {
  readonly modelAnswer: string | null
}): Answerability {
  const hasModel = normalizeCommandText(input.modelAnswer ?? '').length > 0
  return hasModel ? { ok: true } : { ok: false, code: 'MODEL_ANSWER_MISSING' }
}

const DEFAULT_STEPS_BY_SHAPE: Record<AnswerShape, readonly string[]> = {
  definition: [
    'اذكر المعنى اللغوي بإيجاز (أصل الكلمة في اللغة).',
    'قدّم التعريف الاصطلاحي بدقة وفق العبارات المعتمدة في الدرس.',
  ],
  explanation: [
    'سمِّ المفهوم أو العنصر المطلوب بالعبارة العلمية الدقيقة.',
    'اشرح المقصود منه بعبارة واضحة مترابطة دون خلط مع عناصر أخرى.',
  ],
  reasoning: [
    'حدّد السبب الشرعي أو المقصد المرتبط بالحكم المطلوب.',
    'اربط التعليل بالنص أو القاعدة الشرعية كلما دعت صيغة السؤال.',
  ],
  evidence: [
    'اقرأ السند الشرعي وحدّد محل الشاهد بدقة (دون نسخ السند كاملًا).',
    'صُغ الحكم أو الفائدة أو الأثر بالعبارة المقررة واربِطه بموضع الاستشهاد.',
  ],
  comparison: [
    'اذكر أوجه التشابه أو المعيار المشترك أولاً.',
    'ميّز أوجه الاختلاف في نقاط متقابلة ومنظمة (أو في جدول عند الحاجة).',
  ],
  classification: [
    'حدّد الصنف الدقيق للعنصر وفق تقسيم الدرس الرسمي.',
    'اذكر مستند التصنيف أو العلامة المميزة لكل صنف.',
  ],
  list: [
    'التزم بالعدد المطلوب ورتّب العناصر في نقاط مرقّمة واضحة.',
    'استخدم العناوين المعتمدة في المنهاج دون اختصار مخلّ.',
  ],
  application: [
    'شخّص الواقعة أو المثال ثم اربطه بالقاعدة أو الحكم الشرعي المناسب.',
    'علّل تطبيقك بذكر الضابط أو الدليل المعتمد.',
  ],
  free: [
    'حدّد المطلوب بدقة من نص السؤال.',
    'رتّب إجابتك في نقاط واضحة واستند إلى عبارات الدرس المعتمدة.',
  ],
}

/** خطوات إرشادية عامة مشتقة من فعل الأمر عند غياب قالب مخصص في قاعدة البيانات. */
export function defaultMethodologySteps(analysis: VerbAnalysis): string[] {
  if (analysis.status === 'none') return [...DEFAULT_STEPS_BY_SHAPE.free]
  return [...DEFAULT_STEPS_BY_SHAPE[analysis.profile.answerShape]]
}

export type ExamGuidanceSection = {
  readonly label: string | null
  readonly subQuestionIndex: number
  readonly commandIndex: number
  readonly verb: string
  readonly steps: string[]
}

export function buildExamGuidanceSections(input: {
  readonly subQuestions: readonly {
    readonly label: string | null
    readonly commandVerb: string | null
    readonly prompt: string
  }[]
  readonly methodologySteps: readonly string[]
}): ExamGuidanceSection[] {
  return input.subQuestions.flatMap((subQuestion, subQuestionIndex) =>
    analyzeCommandVerbs({
      commandVerb: subQuestion.commandVerb,
      prompt: subQuestion.prompt,
    }).map((analysis, analysisIndex) => ({
      label: subQuestion.label,
      subQuestionIndex,
      commandIndex: analysisIndex,
      verb: analysis.verb ?? 'الإجابة المنظمة',
      steps:
        subQuestionIndex === 0 && analysisIndex === 0 && input.methodologySteps.length > 0
          ? [...input.methodologySteps]
          : defaultMethodologySteps(analysis),
    })),
  )
}

export type OpenAnswerFeedback = {
  readonly missingElements: string[]
  readonly irrelevantWarnings: string[]
  readonly improvementSuggestions: string[]
}

const STOP_WORDS = new Set([
  'من',
  'في',
  'على',
  'الى',
  'عن',
  'مع',
  'هو',
  'هي',
  'هم',
  'التي',
  'الذي',
  'التى',
  'الذين',
  'هذا',
  'هذه',
  'ذلك',
  'ان',
  'انها',
  'انه',
  'كان',
  'يكون',
  'تكون',
  'قال',
  'تعالى',
  'الله',
  'بين',
  'عند',
  'بعد',
  'قبل',
  'حيث',
  'كل',
  'لا',
  'ما',
  'او',
  'ثم',
  'بل',
])

function contentTokens(text: string): string[] {
  return normalizeCommandText(text)
    .split(' ')
    .filter((token) => token.length >= 3 && !STOP_WORDS.has(token))
}

function modelBulletPoints(modelAnswer: string): string[] {
  return modelAnswer
    .split(/\n+/)
    .map((line) => line.replace(/^[\s●▪\-–—\d.)]+/, '').trim())
    .filter((line) => {
      if (line.length < 8) return false
      const norm = normalizeCommandText(line)
      return (
        norm !== 'الجواب المنهجي' &&
        norm !== 'الجواب المنهجي النموذجي' &&
        norm !== 'الاجابه النموذجيه'
      )
    })
}

/**
 * تحليل موضوعي غير عددي لإجابة الطالب المكتوبة بعد كشف النموذج:
 * يرصد العناصر الغائبة أو غير المنسجمة مع صيغة السؤال ويقترح التحسين
 * استناداً حصراً إلى النموذج ومعايير التحقق المعتمدة دون اختراع علامة رسمية.
 */
export function evaluateOpenAnswerElements(input: {
  readonly studentAnswer: string
  readonly modelAnswer: string | null
  readonly selfCheckCriteria: readonly string[]
  readonly commandVerb: string | null
  readonly prompt: string
  readonly selfAssessment: string | null
}): OpenAnswerFeedback {
  const answer = input.studentAnswer.trim()
  const missingElements: string[] = []
  const irrelevantWarnings: string[] = []
  const improvementSuggestions: string[] = []
  const analysis = analyzeCommandVerb({ commandVerb: input.commandVerb, prompt: input.prompt })

  const expectedPoints =
    input.selfCheckCriteria.length > 0
      ? input.selfCheckCriteria.map((c) => c.trim()).filter(Boolean)
      : input.modelAnswer
        ? modelBulletPoints(input.modelAnswer)
        : []

  if (answer.length > 0 && expectedPoints.length > 0) {
    const answerSet = new Set(contentTokens(answer))
    for (const point of expectedPoints) {
      const tokens = contentTokens(point)
      if (tokens.length === 0) continue
      const hits = tokens.filter((t) => answerSet.has(t)).length
      const threshold = Math.max(1, Math.ceil(tokens.length * 0.25))
      if (hits < threshold) missingElements.push(point)
    }
  }

  if (answer.length > 0) {
    const normAnswer = normalizeCommandText(answer)
    if (
      analysis.status !== 'none' &&
      analysis.profile.answerShape === 'definition' &&
      normalizeCommandText(input.prompt).includes('لغ') &&
      (!normAnswer.includes('لغ') || !normAnswer.includes('اصطلاح'))
    ) {
      irrelevantWarnings.push(
        'انتبه لصيغة سؤال التعريف: افصل بوضوح بين «لغةً» و«اصطلاحاً» ولا تكتفِ بأحدهما.',
      )
    }
    if (
      analysis.status !== 'none' &&
      analysis.profile.answerShape === 'evidence' &&
      (answer.includes('﴿') || answer.includes('«')) &&
      !/وجوب|استحباب|تحريم|اباح|كراه|جواز|بيان|اهمية|فضل|تحذير|دعوة|مشروعية|الاثر|الحكم/.test(
        normAnswer,
      )
    ) {
      irrelevantWarnings.push(
        'تجنّب الاكتفاء بنسخ الآية أو الحديث؛ صُغ الحكم أو الفائدة أو الأثر ثم عيّن محل الشاهد.',
      )
    }
    if (
      analysis.status !== 'none' &&
      analysis.profile.answerShape === 'comparison' &&
      expectedPoints.length >= 2 &&
      answer.length < 30
    ) {
      irrelevantWarnings.push('جواب المقارنة مختصر جداً وقد يفقد التمييز الدقيق بين الطرفين.')
    }
  }

  if (missingElements.length > 0) {
    improvementSuggestions.push(
      'راجع النقاط غير الظاهرة في خلاصتك أعلاه وتحقّق من إدراجها بعبارات المنهجية الرسمية.',
    )
  }
  if (input.selfAssessment === 'incomplete') {
    improvementSuggestions.push(
      'أكمل العناصر الناقصة في دفترك ثم أعد محاولة سؤال مشابه للتحقق من تثبيت المنهجية.',
    )
  } else if (input.selfAssessment === 'needs_review') {
    improvementSuggestions.push(
      'عُد إلى قسم الدرس وبطاقات الحفظ المرتبطة بهذا المفهوم قبل الانتقال إلى فرع مستقل.',
    )
  } else if (
    improvementSuggestions.length === 0 &&
    analysis.status !== 'none' &&
    answer.length === 0
  ) {
    improvementSuggestions.push(
      'كتابة خلاصة أو كلمات مفتاحية هنا تتيح فحص حضور العناصر الأساسية في إجابتك قبل التقييم الذاتي.',
    )
  }

  return {
    missingElements: missingElements.slice(0, 4),
    irrelevantWarnings: irrelevantWarnings.slice(0, 2),
    improvementSuggestions: improvementSuggestions.slice(0, 2),
  }
}

function emptyToNull(value: string | null | undefined): string | null {
  const trimmed = (value ?? '').trim()
  return trimmed.length > 0 ? trimmed : null
}
