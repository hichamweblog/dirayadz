import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vite-plus/test'
import { LandingHero } from './LandingHero'

describe('LandingHero', () => {
  it('keeps the Google-first CTA, vertically stacked benefits, and requested differentiators', () => {
    const html = renderToStaticMarkup(
      <LandingHero signIn={() => undefined} loading={false} error={null} units={[]} />,
    )

    expect(html).toContain('ابدأ مجانًا عبر')
    expect(html).toContain('تبدأ مجانًا بتجريب الوحدة الأولى والثانية.')
    expect(html).toContain('تسجيل فوري بـ')
    expect(html).toContain('دون طلب معلومات إضافية')
    expect(html).toContain('الوحدتان 01 و02 مجانيتان بالكامل.')
    expect(html).not.toContain('دون طلب شعبة أو بطاقة بنكية')
    expect(html).toContain('تفكيك الأسئلة')
    expect(html).toContain('لتتقن منهجية الإجابة')
  })
})
