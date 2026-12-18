import { describe, expect, it } from 'vite-plus/test'
import { cleanLandingFooterNote } from './landing-copy'

describe('landing copy', () => {
  it('removes the legal disclaimer from the public footer while preserving the brand note', () => {
    expect(
      cleanLandingFooterNote(
        'دِراية — دروس العلوم الإسلامية لبكالوريا الجزائر بإشراف ومراجعة أستاذ مختص. ليست جهة رسمية ولا تضمن علامة معينة.',
      ),
    ).toBe('دِراية — دروس العلوم الإسلامية لبكالوريا الجزائر بإشراف ومراجعة أستاذ مختص.')
  })
})
