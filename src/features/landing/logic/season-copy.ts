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
    .replaceAll(`إلى غاية ${endDateLabel}`, 'حتى نهاية السنة الدراسية')
    .replaceAll(`إلى ${endDateLabel}`, 'حتى نهاية السنة الدراسية')
    .replaceAll(`حتى ${endDateLabel}`, 'حتى نهاية السنة الدراسية')
    .replaceAll(endDateLabel, 'نهاية السنة الدراسية')
    .replaceAll('الموسم', 'السنة الدراسية')
    .replace(
      /اشتراك السنة الدراسية (?:صالح|ساري) حتى نهاية السنة الدراسية/g,
      'الاشتراك ساري حتى نهاية السنة الدراسية',
    )
}
