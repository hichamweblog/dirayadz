export function shufflePracticeChoices<T>(
  choices: readonly T[],
  random: () => number = Math.random,
): T[] {
  const shuffled = [...choices]
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1))
    const current = shuffled[index]
    const swap = shuffled[swapIndex]
    if (current !== undefined && swap !== undefined) {
      shuffled[index] = swap
      shuffled[swapIndex] = current
    }
  }
  return shuffled
}

export function visiblePracticeChoices<T>(
  currentItemId: string | null,
  choicesItemId: string | null,
  choices: readonly T[],
): readonly T[] {
  return currentItemId !== null && currentItemId === choicesItemId ? choices : []
}

const POSITIONAL_CHOICE_REFERENCE =
  /(?:الخيار(?:ان|ين|ات)?|الاختيار(?:ان|ين|ات)?)\s*(?:الأول|الأولى|الأولان|الأولين|الثاني|الثانية|الثانيان|الثانيين|الثالث|الثالثة|الرابع|الرابعة|الخامس|الخامسة|السادس|السادسة|الثلاثة\s+الأولى|الثلاثة\s+الأوائل)/u

/** True when legacy rationale depends on the authored visual position of an option. */
export function hasPositionalChoiceReference(explanation: string | null | undefined): boolean {
  return explanation ? POSITIONAL_CHOICE_REFERENCE.test(explanation) : false
}
