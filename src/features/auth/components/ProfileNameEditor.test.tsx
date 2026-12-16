import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vite-plus/test'
import { ProfileNameEditor } from './ProfileNameEditor'

describe('ProfileNameEditor', () => {
  it('shows the saved name and an accessible edit action', () => {
    const html = renderToStaticMarkup(<ProfileNameEditor initialName="هشام" />)

    expect(html).toContain('هشام')
    expect(html).toContain('تعديل الاسم')
  })
})
