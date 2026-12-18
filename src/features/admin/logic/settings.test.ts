import { describe, expect, it } from 'vite-plus/test'
import {
  brandSettingsSchema,
  DEFAULT_BRAND_SETTINGS,
  DEFAULT_METHODOLOGY_FRAMEWORKS,
  methodologyFrameworksPayloadSchema,
  parseBrandSettings,
  parseMethodologyFrameworks,
} from './settings'

describe('admin settings schemas and parsers', () => {
  it('fills defaults when brand settings are empty or partial', () => {
    expect(parseBrandSettings(null)).toEqual(DEFAULT_BRAND_SETTINGS)
    expect(parseBrandSettings({ promiseHighlightAr: 'أجب بمنهجية.' })).toEqual({
      ...DEFAULT_BRAND_SETTINGS,
      promiseHighlightAr: 'أجب بمنهجية.',
    })
  })

  it('validates complete brand settings strictly', () => {
    const valid = brandSettingsSchema.safeParse(DEFAULT_BRAND_SETTINGS)
    expect(valid.success).toBe(true)

    const invalid = brandSettingsSchema.safeParse({ ...DEFAULT_BRAND_SETTINGS, subtitleAr: 'أ' })
    expect(invalid.success).toBe(false)
  })

  it('identifies the supervising teacher without claiming unverified credentials', () => {
    expect(DEFAULT_BRAND_SETTINGS.heroEyebrowAr).toContain('الأستاذ عبد الرحيم هشام')
    expect(DEFAULT_BRAND_SETTINGS.heroEyebrowAr).not.toContain('مختص')
  })

  it('parses methodology frameworks supporting snake_case and camelCase', () => {
    const parsed = parseMethodologyFrameworks({
      frameworks: [
        {
          id: 'fw-1',
          command_verb: 'عرّف',
          approved: true,
          steps: ['  الخطوة الأولى  ', '', 'الخطوة الثانية'],
        },
        {
          id: 'fw-2',
          commandVerb: 'علّل',
          approved: false,
          steps: [{ title: 'اذكر العلّة' }],
        },
        {
          id: 'broken',
          command_verb: '',
          steps: ['تجربة'],
        },
      ],
    })

    expect(parsed).toEqual([
      {
        id: 'fw-1',
        command_verb: 'عرّف',
        approved: true,
        steps: ['الخطوة الأولى', 'الخطوة الثانية'],
      },
      {
        id: 'fw-2',
        command_verb: 'علّل',
        approved: false,
        steps: ['اذكر العلّة'],
      },
    ])
  })

  it('validates default methodology frameworks payload for all core command verbs', () => {
    const result = methodologyFrameworksPayloadSchema.safeParse({
      frameworks: DEFAULT_METHODOLOGY_FRAMEWORKS.map((item) => ({ ...item, approved: true })),
    })
    expect(result.success).toBe(true)
    expect(DEFAULT_METHODOLOGY_FRAMEWORKS.map((f) => f.command_verb)).toContain('وظّف')
  })
})
