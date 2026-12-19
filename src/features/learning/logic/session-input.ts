export type SessionInput = { answer: string; selected: string[] }

export const EMPTY_SESSION_INPUT: SessionInput = { answer: '', selected: [] }

export function inputAfterSessionItemChange(
  currentItemId: string | null,
  nextItemId: string | null,
  currentInput: SessionInput,
): SessionInput {
  return currentItemId === nextItemId ? currentInput : EMPTY_SESSION_INPUT
}
