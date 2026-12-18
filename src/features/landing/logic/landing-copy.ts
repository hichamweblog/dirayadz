export function cleanLandingFooterNote(note: string): string {
  return note.replace(/\s*ليست جهة رسمية ولا تضمن علامة معينة\.?/u, '').trim()
}
