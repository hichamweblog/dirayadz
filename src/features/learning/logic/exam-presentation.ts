export function buildExamAttemptBatch(
  subQuestions: readonly { id: string }[],
  answers: ReadonlyMap<string, string>,
  existingAttemptIds: ReadonlySet<string>,
): { subQuestionId: string; studentAnswer: string }[] {
  return subQuestions.flatMap(({ id }) =>
    existingAttemptIds.has(id) ? [] : [{ subQuestionId: id, studentAnswer: answers.get(id) ?? '' }],
  )
}

export function getRevealedStudentAnswer(
  revealedAnswer: string | null,
  savedAnswer: string | null,
): string {
  return revealedAnswer ?? savedAnswer ?? ''
}

export function hasAttemptedSubQuestion(
  subQuestionIds: readonly string[],
  attemptedSubQuestionIds: ReadonlySet<string>,
): boolean {
  return subQuestionIds.some((id) => attemptedSubQuestionIds.has(id))
}
