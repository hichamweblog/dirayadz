/**
 * أبعاد القدرة: لا نخرج برقم «نسبة إتقان» وهمي (PRD §9.4). بدلاً من ذلك ست
 * أبعاد مستقلة، لكل بُعد حالة ودليل وعقبة واحدة قابلة للتنفيذ.
 *
 * القراءة والفهم والحفظ والاسترجاع والإجابة تُشتق من إشارات سلوكية فعلية؛
 * الإتقان حكم مشروط لا متوسط.
 */

export type AbilityDimension =
  | 'reading'
  | 'understanding'
  | 'memorization'
  | 'recall'
  | 'answering'
  | 'mastery'

export type DimensionStatus = 'not_started' | 'developing' | 'solid'

export const ABILITY_LABELS: Record<AbilityDimension, string> = {
  reading: 'القراءة',
  understanding: 'الفهم',
  memorization: 'الحفظ',
  recall: 'الاسترجاع',
  answering: 'الإجابة بمنهجية',
  mastery: 'الإتقان',
}

/** ترتيب العرض في المسار/لوحة اليوم. */
export const ABILITY_ORDER: readonly AbilityDimension[] = [
  'reading',
  'understanding',
  'memorization',
  'recall',
  'answering',
  'mastery',
]

/** أقل ثباتية بطاقة (بالأيام) للحكم على الاسترجاع طويل المدى. */
export const MASTERY_MIN_STABILITY_DAYS = 21

export type ReadingSignal = {
  /** هل أنهى قراءة كل فقرة الدرس (موضع القراءة بلغ النهاية)؟ */
  readonly finished: boolean
  /** هل فتح الدرس أصلاً؟ */
  readonly opened: boolean
}

export type UnderstandingSignal = {
  /** عدد إشارات الفهم الصحيحة/الدقيقة في هذا التقسيم. */
  readonly correctCount: number
  /** عدد محاولات الفهم إجمالاً. */
  readonly attemptCount: number
}

export type MemorizationSignal = {
  /** بطاقات هذا التقسيم التي راجعها المتعلم مرة واحدة على الأقل. */
  readonly reviewedCardCount: number
  /** بطاقات التقسيم الصالحة للمراجعة. */
  readonly totalCardCount: number
  /** بطاقات وصل ثباتيتها إلى حد الإتقان. */
  readonly stableCardCount: number
}

export type RecallSignal = {
  /** مراجعات FSRS في مدة التقسيم. */
  readonly reviewCount: number
  /** أعلى ثباتية recorded (أيام). */
  readonly maxStabilityDays: number
  /** آخر إخفاق (rating = Again) أو null. */
  readonly lastLapseAt: string | null
}

export type AnsweringSignal = {
  /** إجابات تدريبية/امتحانية صح أو دقيقة. */
  readonly correctCount: number
  /** إجابات مستقلة (guidance = independent) صح أو دقيقة. */
  readonly independentCorrectCount: number
  /** كل المحاولات. */
  readonly attemptCount: number
  /** آخر محاولة خاطئة بعد آخر نجاح مستقل. */
  readonly hasFailureAfterLastSuccess: boolean
  /** هل كشف النموذج قبل أن يحاول؟ (يخفض لا يلغي) */
  readonly revealedWithoutAttempt: boolean
}

export type AbilitySignals = {
  readonly reading: ReadingSignal
  readonly understanding: UnderstandingSignal
  readonly memorization: MemorizationSignal
  readonly recall: RecallSignal
  readonly answering: AnsweringSignal
}

export type DimensionAssessment = {
  readonly dimension: AbilityDimension
  readonly status: DimensionStatus
  /** عدد صحيح مُلاحَظ يُعرض للمتعلم (لا نسبة مئوية مركّبة). */
  readonly evidence: string
  /** الخطوة التالية الوحيدة؛ null عند اكتمال البُعد. */
  readonly nextAction: string | null
}

export type AbilityProfile = {
  readonly dimensions: Record<AbilityDimension, DimensionAssessment>
  /** الإتقان حكم: تاريخ تحقيقه أو null مع العوائق. */
  readonly mastery: MasteryVerdict
}

export type MasteryVerdict = {
  readonly achievedAt: string | null
  readonly blockers: readonly string[]
}

/**
 * حكم الإتقان (لا يُحسب متوسطاً): التقسيم مكتمل، وإجابة مستقلة واحدة دقيقة على
 * الأقل، وثباتية بطاقة ≥ 21 يوماً، ولا إخفاق أحدث من آخر نجاح مستقل.
 */
export function assessMastery(input: {
  readonly sectionCompleted: boolean
  readonly signals: AbilitySignals
  readonly now: string
}): MasteryVerdict {
  const blockers: string[] = []
  if (!input.sectionCompleted) {
    blockers.push('لم تُكمل أقسام هذا التقسيم بعد.')
  }
  if (input.signals.answering.independentCorrectCount === 0) {
    blockers.push('أجب إجابة واحدة على الأقل وحدك ثم قيّمها دقيقة مقابل النموذج.')
  }
  if (input.signals.memorization.stableCardCount === 0) {
    blockers.push(`ثبّت بطاقة واحدة على الأقل بمراجعات FSRS إلى ${MASTERY_MIN_STABILITY_DAYS} يوماً.`)
  }
  if (input.signals.answering.hasFailureAfterLastSuccess) {
    blockers.push('آخر ما سجّلناه إخفاق بعد نجاحك المستقل؛ راجع المنهجية ثم أعد المحاولة.')
  }
  if (input.signals.answering.revealedWithoutAttempt) {
    blockers.push('أجبت مرة بعد كشف النموذج؛ أعِد المحاولة دون كشف مسبق.')
  }
  return {
    achievedAt: blockers.length === 0 ? input.now : null,
    blockers,
  }
}

/** اشتقاق الأبعاد الخمسة + الإتقان من الإشارات. */
export function assessAbility(input: {
  readonly signals: AbilitySignals
  readonly sectionCompleted: boolean
  readonly now: string
}): AbilityProfile {
  const { reading, understanding, memorization, recall, answering } = input.signals

  const dimensions: Record<AbilityDimension, DimensionAssessment> = {
    reading: {
      dimension: 'reading',
      status: reading.finished ? 'solid' : reading.opened ? 'developing' : 'not_started',
      evidence: reading.finished ? 'قرأت الدرس كاملاً.' : 'لم تبلغ نهاية الدرس.',
      nextAction: reading.finished ? null : 'أكمل قراءة الدرس حتى آخر فقرة.',
    },
    understanding: {
      dimension: 'understanding',
      status: dimensionStatus(understanding.correctCount, understanding.attemptCount),
      evidence:
        understanding.attemptCount === 0
          ? 'لم تجب عن أسئلة الفهم بعد.'
          : `${understanding.correctCount} من ${understanding.attemptCount} إجابات فهم دقيقة.`,
      nextAction: understanding.correctCount > 0 ? null : 'أجب عن أسئلة الفهم بعد كل فقرة مقروءة.',
    },
    memorization: {
      dimension: 'memorization',
      status: cardStatus(memorization.reviewedCardCount, memorization.totalCardCount),
      evidence:
        memorization.totalCardCount === 0
          ? 'لا بطاقات حفظ لهذا التقسيم بعد.'
          : `راجعت ${memorization.reviewedCardCount} من ${memorization.totalCardCount} بطاقة.`,
      nextAction: memorization.totalCardCount === 0 ? null : 'راجع البطاقات المستحقة اليوم.',
    },
    recall: {
      dimension: 'recall',
      status:
        recall.maxStabilityDays >= MASTERY_MIN_STABILITY_DAYS
          ? 'solid'
          : recall.reviewCount > 0
            ? 'developing'
            : 'not_started',
      evidence:
        recall.reviewCount === 0
          ? 'لا مراجعات FSRS مسجّلة.'
          : `أعلى ثباتية ${Math.floor(recall.maxStabilityDays)} يوماً.`,
      nextAction:
        recall.maxStabilityDays >= MASTERY_MIN_STABILITY_DAYS
          ? null
          : 'واظب على المراجعات المستحقة لرفع ثباتية البطاقات.',
    },
    answering: {
      dimension: 'answering',
      status: answeringStatus(answering),
      evidence:
        answering.attemptCount === 0
          ? 'لم تجب عن أسئلة تدريبية أو امتحانية بعد.'
          : `${answering.correctCount} إجابة دقيقة من ${answering.attemptCount}، منها ${answering.independentCorrectCount} مستقلة.`,
      nextAction:
        answering.independentCorrectCount > 0 && !answering.hasFailureAfterLastSuccess
          ? null
          : 'أجب سؤالاً واحداً وحدك قبل كشف النموذج.',
    },
    mastery: {
      dimension: 'mastery',
      status: 'not_started',
      evidence: '',
      nextAction: null,
    },
  }

  const mastery = assessMastery({
    sectionCompleted: input.sectionCompleted,
    signals: input.signals,
    now: input.now,
  })
  dimensions.mastery = {
    dimension: 'mastery',
    status:
      mastery.achievedAt !== null
        ? 'solid'
        : mastery.blockers.length > 0
          ? 'developing'
          : 'not_started',
    evidence:
      mastery.achievedAt !== null
        ? 'تحقق إتقان هذا التقسيم.'
        : `الإتقان يحتاج: ${mastery.blockers[0] ?? 'متابعة التقدّم'}`,
    nextAction: mastery.achievedAt !== null ? null : (mastery.blockers[0] ?? null),
  }

  return { dimensions, mastery }
}

function dimensionStatus(correct: number, attempts: number): DimensionStatus {
  if (attempts === 0 || correct === 0) return correct > 0 ? 'developing' : 'not_started'
  return correct >= 2 ? 'solid' : 'developing'
}

function cardStatus(reviewed: number, total: number): DimensionStatus {
  if (total === 0) return 'not_started'
  if (reviewed === 0) return 'not_started'
  return reviewed >= total ? 'solid' : 'developing'
}

function answeringStatus(signal: AnsweringSignal): DimensionStatus {
  if (signal.attemptCount === 0) return 'not_started'
  if (signal.independentCorrectCount > 0 && !signal.hasFailureAfterLastSuccess) return 'solid'
  return 'developing'
}

/**
 * الإشارات المسطّحة كما تجمعها طبقة الخادم من جداول الطالب. الأسماء صريحة
 * عمدًا: كل حقل إشارة خام واحدة، ولا حقل يُشتق من حقل آخر هنا.
 */
export type AbilityRawSignals = {
  /** هل فتح المتعلم الدرس؟ */
  readonly lessonOpened: boolean
  /** هل بلغ نهاية الدرس (علامة القراءة على الخادم)؟ */
  readonly lessonFinished: boolean
  readonly understandingCorrect: number
  readonly understandingAttempts: number
  readonly reviewedCards: number
  readonly totalCards: number
  readonly stableCards: number
  readonly fsrsReviews: number
  /** أعلى ثباتية بطاقة بالأيام. */
  readonly maxStabilityDays: number
  /** آخر انتكاسة (ISO) أو null. */
  readonly lastLapseAt: string | null
  readonly answeredCorrect: number
  readonly answeredAttempts: number
  /** إجابات دقيقة حُكمت دقيقة دون كشف النموذج قبل المحاولة. */
  readonly independentCorrect: number
  /** إخفاق مسجَّل بعد آخر نجاح مستقل. */
  readonly failedAfterSuccess: boolean
  /** تسليم بعد كشف النموذج في نفس المحاولة. */
  readonly revealedWithoutAttempt: boolean
}

/** تكييف الإشارات الخام إلى عقد `AbilitySignals` المعتمد في المحرك. */
export function toAbilitySignals(raw: AbilityRawSignals): AbilitySignals {
  return {
    reading: { finished: raw.lessonFinished, opened: raw.lessonOpened },
    understanding: {
      correctCount: raw.understandingCorrect,
      attemptCount: raw.understandingAttempts,
    },
    memorization: {
      reviewedCardCount: raw.reviewedCards,
      totalCardCount: raw.totalCards,
      stableCardCount: raw.stableCards,
    },
    recall: {
      reviewCount: raw.fsrsReviews,
      maxStabilityDays: raw.maxStabilityDays,
      lastLapseAt: raw.lastLapseAt,
    },
    answering: {
      correctCount: raw.answeredCorrect,
      independentCorrectCount: raw.independentCorrect,
      attemptCount: raw.answeredAttempts,
      hasFailureAfterLastSuccess: raw.failedAfterSuccess,
      revealedWithoutAttempt: raw.revealedWithoutAttempt,
    },
  }
}

/** المحرك كاملًا من إشارات خام: ملف القدرة + حكم الإتقان. */
export function abilityFromRaw(
  raw: AbilityRawSignals,
  input: { readonly sectionCompleted: boolean; readonly now: string },
): AbilityProfile {
  return assessAbility({
    signals: toAbilitySignals(raw),
    sectionCompleted: input.sectionCompleted,
    now: input.now,
  })
}

export type AbilityDbInput = {
  readonly lessonOpened: boolean
  readonly lessonFinished: boolean
  readonly visibleCardIds: readonly string[]
  readonly cardStates: readonly {
    readonly card_id: string
    readonly reps: number | null
    readonly stability: number | null
    readonly last_review_at: string | null
  }[]
  readonly lastLapseAt: string | null
  readonly comprehensionItemIds: readonly string[]
  readonly practiceAttempts: readonly {
    readonly practice_item_id: string
    readonly is_correct: boolean | null
    readonly self_assessment: string | null
  }[]
  readonly examAttempts: readonly {
    readonly student_answer: string | null
    readonly confirmed_on_paper: boolean
    readonly attempted_at: string | null
    readonly model_answer_revealed_at: string | null
    readonly self_assessment: string | null
  }[]
}

/** تجميع الإشارات الخام بدقة من صفوف قاعدة البيانات دون تزوير المقام أو البسط. */
export function buildAbilityRawSignals(input: AbilityDbInput): AbilityRawSignals {
  const cardSet = new Set(input.visibleCardIds)
  const scopedCards =
    cardSet.size > 0 ? input.cardStates.filter((row) => cardSet.has(row.card_id)) : input.cardStates

  const compSet = new Set(input.comprehensionItemIds)
  const understandingRows = input.practiceAttempts.filter(
    (row) =>
      compSet.has(row.practice_item_id) &&
      (row.is_correct !== null || row.self_assessment !== null),
  )

  const writtenExam = input.examAttempts.filter(
    (row) => row.confirmed_on_paper || Boolean(row.student_answer?.trim()),
  )
  const accurateExam = writtenExam.filter((row) => row.self_assessment === 'precise')
  const independentAccurate = accurateExam.filter(
    (row) =>
      row.attempted_at !== null &&
      (row.model_answer_revealed_at === null || row.attempted_at <= row.model_answer_revealed_at),
  )
  const lateExam = writtenExam.filter(
    (row) =>
      row.model_answer_revealed_at !== null &&
      row.attempted_at !== null &&
      row.model_answer_revealed_at < row.attempted_at,
  )
  const lastIndependentAt =
    independentAccurate
      .map((row) => row.attempted_at ?? '')
      .sort()
      .at(-1) ?? ''
  const failedAfterSuccess =
    independentAccurate.length > 0 &&
    writtenExam.some(
      (row) =>
        row.self_assessment !== null &&
        row.self_assessment !== 'precise' &&
        (row.attempted_at ?? '') > lastIndependentAt,
    )

  return {
    lessonOpened: input.lessonOpened,
    lessonFinished: input.lessonFinished,
    understandingCorrect: understandingRows.filter(
      (row) => row.is_correct === true || row.self_assessment === 'precise',
    ).length,
    understandingAttempts: understandingRows.length,
    reviewedCards: scopedCards.filter((row) => row.last_review_at !== null).length,
    totalCards: input.visibleCardIds.length,
    stableCards: scopedCards.filter((row) => (row.stability ?? 0) >= MASTERY_MIN_STABILITY_DAYS)
      .length,
    fsrsReviews: scopedCards.reduce((sum, row) => sum + (row.reps ?? 0), 0),
    maxStabilityDays: scopedCards.reduce((max, row) => Math.max(max, row.stability ?? 0), 0),
    lastLapseAt: input.lastLapseAt,
    answeredCorrect: accurateExam.length,
    answeredAttempts: writtenExam.length,
    independentCorrect: independentAccurate.length,
    failedAfterSuccess,
    revealedWithoutAttempt: lateExam.length > 0,
  }
}
