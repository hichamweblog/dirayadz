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

export const GUIDANCE_LABELS: Record<GuidanceLevel, string> = {
  guided: 'المنهجية خطوة بخطوة',
  semi_guided: 'تلميح ثم تقييم ذاتي',
  independent: 'أجب وحدك ثم قارن بالنموذج',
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
 * إعطاء تغذية راجعة (تصحيح مفرد/متعدد، أو نموذج للإجابة المفتوحة).
 */
export function evaluatePracticeAnswerability(input: {
  readonly selectionMode: 'single' | 'multiple' | 'open'
  readonly correctChoiceIds: readonly string[]
  readonly modelAnswer: string | null
}): Answerability {
  if (input.selectionMode === 'open') {
    const hasModel = normalizeCommandText(input.modelAnswer ?? '').length > 0
    return hasModel ? { ok: true } : { ok: false, code: 'MODEL_ANSWER_MISSING' }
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

function emptyToNull(value: string | null | undefined): string | null {
  const trimmed = (value ?? '').trim()
  return trimmed.length > 0 ? trimmed : null
}
