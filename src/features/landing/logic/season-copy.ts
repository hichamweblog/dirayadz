export function formatSchoolYearMessage(
  message: string | null,
  endDateLabel: string,
): string | null {
  if (!message) return null

  return message
    .replaceAll('موسم البكالوريا', 'السنة الدراسية')
    .replaceAll('الموسم الحالي', 'السنة الدراسية الحالية')
    .replaceAll('الموسم المقبل', 'السنة الدراسية التالية')
    .replaceAll('الموسم القادم', 'السنة الدراسية التالية')
    .replaceAll(`إلى غاية ${endDateLabel}`, `حتى ${endDateLabel}`)
    .replaceAll(`إلى ${endDateLabel}`, `حتى ${endDateLabel}`)
    .replaceAll('الموسم', 'السنة الدراسية')
}
