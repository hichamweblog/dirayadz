import type { PracticeAnswerSpec, PracticeInteractionData } from '../../logic/interactive-practice'
import { CategorizationQuestion } from './CategorizationQuestion'
import { MatchingQuestion } from './MatchingQuestion'
import { WordBankQuestion } from './WordBankQuestion'

export function PracticeInteractiveRenderer({
  interaction,
  rawAnswer,
  disabled,
  answerSpec,
  onChange,
}: {
  interaction: PracticeInteractionData
  rawAnswer: string
  disabled: boolean
  answerSpec: PracticeAnswerSpec | null | undefined
  onChange: (nextRawAnswer: string) => void
}) {
  if (interaction.mode === 'word_bank') {
    const expectedBlanks = answerSpec && 'blanks' in answerSpec ? answerSpec.blanks : undefined
    return (
      <WordBankQuestion
        interaction={interaction}
        rawAnswer={rawAnswer}
        disabled={disabled}
        expectedBlanks={expectedBlanks}
        onChange={onChange}
      />
    )
  }

  if (interaction.mode === 'categorization') {
    const expectedMapping = answerSpec && 'mapping' in answerSpec ? answerSpec.mapping : undefined
    return (
      <CategorizationQuestion
        interaction={interaction}
        rawAnswer={rawAnswer}
        disabled={disabled}
        expectedMapping={expectedMapping}
        onChange={onChange}
      />
    )
  }

  const expectedPairs = answerSpec && 'pairs' in answerSpec ? answerSpec.pairs : undefined
  return (
    <MatchingQuestion
      interaction={interaction}
      rawAnswer={rawAnswer}
      disabled={disabled}
      expectedPairs={expectedPairs}
      onChange={onChange}
    />
  )
}
