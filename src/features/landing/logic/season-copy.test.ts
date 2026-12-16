import { describe, expect, it } from 'vite-plus/test'
import { formatSchoolYearMessage } from './season-copy'

describe('formatSchoolYearMessage', () => {
  it('replaces season wording and the exact expiry date with school-year copy', () => {
    expect(
      formatSchoolYearMessage('اشتراك موسم البكالوريا صالح إلى غاية 30 جوان 2027.', '30 جوان 2027'),
    ).toBe('الاشتراك ساري حتى نهاية السنة الدراسية.')
  })

  it('keeps an absent optional message absent', () => {
    expect(formatSchoolYearMessage(null, '30 جوان 2027')).toBeNull()
  })
})
