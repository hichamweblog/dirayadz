import { describe, expect, it } from 'vite-plus/test'
import { formatSchoolYearMessage } from './season-copy'

describe('formatSchoolYearMessage', () => {
  it('replaces season wording and preserves the exact expiry date', () => {
    expect(
      formatSchoolYearMessage('اشتراك موسم البكالوريا صالح إلى غاية 30 جوان 2027.', '30 جوان 2027'),
    ).toBe('اشتراك السنة الدراسية صالح حتى 30 جوان 2027.')
  })

  it('keeps an absent optional message absent', () => {
    expect(formatSchoolYearMessage(null, '30 جوان 2027')).toBeNull()
  })
})
