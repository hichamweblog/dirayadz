import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vite-plus/test'
import type { LandingUnit } from '../server/landing.fns'
import { LandingCurriculum } from './LandingCurriculum'

const units: LandingUnit[] = Array.from({ length: 8 }, (_, index) => ({
  id: `unit-${index + 1}`,
  appNumber: index + 1,
  title: `عنوان الوحدة ${index + 1}`,
  officialUnitNumbers: [index + 1],
  isFree: index < 2,
}))

describe('LandingCurriculum', () => {
  it('shows a small initial set and an accessible control for the remaining units', () => {
    const html = renderToStaticMarkup(<LandingCurriculum units={units} />)

    expect((html.match(/class="landing-unit-card"/g) ?? []).length).toBe(6)
    expect(html).toContain('عنوان الوحدة 6')
    expect(html).not.toContain('عنوان الوحدة 7')
    expect(html).toContain('aria-expanded="false"')
    expect(html).toContain('aria-controls="landing-unit-list"')
    expect(html).toContain('المزيد من الوحدات')
    expect(html).toContain(
      'تغطي الوحدات المنهاج الرسمي المعتمد في الجزائر وفق آخر التدرجات السنوية.',
    )
    expect(html).toContain('الوحدات الوزارية: 1')
    expect(html).not.toContain('الوحدة 13 مدمجة')
  })
})
