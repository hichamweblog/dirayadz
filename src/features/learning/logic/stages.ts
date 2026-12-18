/**
 * شريط المراحل الخمس: اشتقاق الحالة من إشارات فعلية فقط (لا نسبة إتقان).
 * منطق خالص قابل للاختبار؛ العرض في components/StageTrack.tsx.
 */
import type { LearningStage } from './coverage'
import { isLessonComplete } from './pillar-progress'

export type { LearningStage } from './coverage'

export type StageState = 'done' | 'current' | 'ready' | 'gap'

export type StageEntry = {
  stage: LearningStage
  state: StageState
  hint: string | null
  tab: 'lesson' | 'review' | 'practice' | 'exam' | null
}

export type StageProgressInput = {
  readingDone: boolean
  memorizationDone: boolean
  recallDue: boolean
  practiceAnswered: number
  examAnswered: number
  sectionCount?: number
  sectionsCompleted?: number
  gapStages?: readonly LearningStage[]
  currentStage?: LearningStage | null
}

const TAB_BY_STAGE: Record<LearningStage, StageEntry['tab']> = {
  understand: 'lesson',
  memorize: 'review',
  recall: 'review',
  answer: 'practice',
  master: 'exam',
}

export function buildStageEntries(input: StageProgressInput): StageEntry[] {
  const gaps = new Set(input.gapStages ?? [])
  const current = input.currentStage ?? null
  const sectionsDone = `${input.sectionsCompleted ?? 0}/${input.sectionCount ?? 0}`
  const lessonDone = isLessonComplete({
    sectionsTotal: input.sectionCount ?? 0,
    sectionsCompleted: input.sectionsCompleted ?? 0,
    readingDone: input.readingDone,
  })
  const lessonHint = input.readingDone
    ? 'قرأت الدرس'
    : lessonDone
      ? 'أكملت محاور الدرس'
      : `الأقسام: ${sectionsDone}`

  const entry = (stage: LearningStage, done: boolean, hint: string): StageEntry => ({
    stage,
    tab: TAB_BY_STAGE[stage],
    hint,
    state: gaps.has(stage) ? 'gap' : current === stage ? 'current' : done ? 'done' : 'ready',
  })

  return [
    entry('understand', lessonDone, lessonHint),
    entry(
      'memorize',
      input.memorizationDone,
      input.memorizationDone ? 'بداية الحفظ مسجّلة' : 'احفظ بالنص والمخططة الذهنية',
    ),
    entry(
      'recall',
      input.recallDue,
      input.recallDue ? 'مراجعة مستحقة اليوم' : 'الاسترجاع بعد الحفظ بيوم',
    ),
    entry(
      'answer',
      input.practiceAnswered > 0,
      input.practiceAnswered > 0 ? `${input.practiceAnswered} سؤال مصحّح` : 'تدريب بالتصحيح الفوري',
    ),
    entry(
      'master',
      input.examAnswered > 0,
      input.examAnswered > 0
        ? `${input.examAnswered} فرع على ورقة الإجابة`
        : 'أجب على الورقة ثم قيّم نفسك',
    ),
  ]
}
