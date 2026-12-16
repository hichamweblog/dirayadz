import { z } from 'zod'

export const brandSettingsSchema = z.object({
  subtitleAr: z.string().trim().min(3).max(120),
  heroEyebrowAr: z.string().trim().min(3).max(120),
  promiseLeadAr: z.string().trim().min(2).max(60),
  promiseHighlightAr: z.string().trim().min(2).max(60),
  methodTaglineAr: z.string().trim().min(3).max(120),
  footerNoteAr: z.string().trim().min(5).max(240),
})

export type BrandSettings = z.infer<typeof brandSettingsSchema>

export const DEFAULT_BRAND_SETTINGS: BrandSettings = {
  subtitleAr: 'دِراية: من الحفظ إلى الإجابة المنهجية.',
  heroEyebrowAr: 'بإشراف أستاذ في العلوم الإسلامية · بكالوريا الجزائر',
  promiseLeadAr: 'تعلّم كيف تُجيب،',
  promiseHighlightAr: 'لا ماذا تحفظ فقط.',
  methodTaglineAr: 'افهم. احفظ. تدرب. أجب بمنهجية.',
  footerNoteAr:
    'دِراية — دروس العلوم الإسلامية لبكالوريا الجزائر بإشراف ومراجعة أستاذ مختص. ليست جهة رسمية ولا تضمن علامة معينة.',
}

export const methodologyFrameworkSchema = z.object({
  id: z.string().trim().min(2).max(48),
  command_verb: z.string().trim().min(2).max(40),
  approved: z.boolean(),
  steps: z.array(z.string().trim().min(2).max(240)).min(1).max(8),
})

export const methodologyFrameworksPayloadSchema = z.object({
  frameworks: z.array(methodologyFrameworkSchema).max(30),
})

export type MethodologyFramework = z.infer<typeof methodologyFrameworkSchema>

export const DEFAULT_METHODOLOGY_FRAMEWORKS: MethodologyFramework[] = [
  {
    id: 'fw-define',
    command_verb: 'عرّف',
    approved: false,
    steps: [
      'ابدأ بالتعريف اللغوي المختصر المعتمد في الدرس عند وجوده.',
      'أورد التعريف الاصطلاحي بدقة ومصطلحات المقرّر كاملةً.',
      'أضف قيدًا أو مثالًا يميّز المفهوم إذا اقتضى السياق.',
    ],
  },
  {
    id: 'fw-explain',
    command_verb: 'اشرح',
    approved: false,
    steps: [
      'حدّد الفكرة الرئيسة أو المقصود بالمفهوم في عبارة واضحة.',
      'اشرح العناصر الأساسية بشرح منضبط بالدرس.',
      'اربط كل عنصر بالتمثيل أو الشاهد المناسب دون حشو.',
    ],
  },
  {
    id: 'fw-justify',
    command_verb: 'علّل',
    approved: false,
    steps: [
      'اذكر السبب المباشر أو العلّة الشرعية المرتبطة بالمطلوب.',
      'بيّن الحكمة أو المقصد أو الأثر المترتب على الحكم.',
      'أرفق الشاهد القرآني أو النبوي الدال متى طُلب.',
    ],
  },
  {
    id: 'fw-clarify',
    command_verb: 'بيّن',
    approved: false,
    steps: [
      'سمّ الفكرة أو الحكم بوضوح في صدر الجواب.',
      'فصّل أركانه أو وجه تعلّقه بالمسألة في نقاط مرتّبة.',
      'اختم بربط مباشر بصيغة السؤال.',
    ],
  },
  {
    id: 'fw-deduce',
    command_verb: 'استنتج',
    approved: false,
    steps: [
      'اقرأ السند المعطى وحدّد عباراته المفتاحية.',
      'استخرج الدلالة أو الحكم المترتّب على السند بدقة.',
      'اذكر القرينة أو الدليل من النص الذي بُني عليه الاستنتاج.',
    ],
  },
  {
    id: 'fw-analyze',
    command_verb: 'حلّل',
    approved: false,
    steps: [
      'فكّك الفكرة أو النص إلى وحدات وعناصر مترابطة.',
      'اشرح دلالة كل عنصر وعلاقته بالمحور.',
      'لخّص النتيجة التي يقود إليها التحليل.',
    ],
  },
  {
    id: 'fw-compare',
    command_verb: 'قارن',
    approved: false,
    steps: [
      'حدّد بوضوح أوجه الاتفاق بين الطرفين.',
      'اعرض أوجه الاختلاف في معايير متقابلة ومنظّمة.',
      'استخلص الخلاصة المميّزة لكل طرف عند الحاجة.',
    ],
  },
  {
    id: 'fw-extract',
    command_verb: 'استخرج',
    approved: false,
    steps: [
      'ارجع إلى السند وحدّد موضع المطلوب دون زيادة خارجه.',
      'صُغ المستخرَج بعبارة المقرّر (حكم، فائدة، نوع، أو شاهد).',
      'اذكر اللفظ الدال من السند عند الحاجة.',
    ],
  },
  {
    id: 'fw-apply',
    command_verb: 'وظّف',
    approved: false,
    steps: [
      'حدّد المفهوم أو الحكم المطلوب تطبيقه بدقة.',
      'أسقطه مباشرة على الحالة أو الوضعية المطروحة في السؤال.',
      'بيّن النتيجة العملية أو الموقف الصحيح وفق السياق.',
    ],
  },
]

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {}
}

function cleanString(value: unknown, fallback: string): string {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : fallback
}

export function parseBrandSettings(raw: unknown): BrandSettings {
  const row = asRecord(raw)
  return {
    subtitleAr: cleanString(row.subtitleAr, DEFAULT_BRAND_SETTINGS.subtitleAr),
    heroEyebrowAr: cleanString(row.heroEyebrowAr, DEFAULT_BRAND_SETTINGS.heroEyebrowAr),
    promiseLeadAr: cleanString(row.promiseLeadAr, DEFAULT_BRAND_SETTINGS.promiseLeadAr),
    promiseHighlightAr: cleanString(
      row.promiseHighlightAr,
      DEFAULT_BRAND_SETTINGS.promiseHighlightAr,
    ),
    methodTaglineAr: cleanString(row.methodTaglineAr, DEFAULT_BRAND_SETTINGS.methodTaglineAr),
    footerNoteAr: cleanString(row.footerNoteAr, DEFAULT_BRAND_SETTINGS.footerNoteAr),
  }
}

export function parseMethodologyFrameworks(raw: unknown): MethodologyFramework[] {
  const root = asRecord(raw)
  const items = Array.isArray(root.frameworks) ? root.frameworks : []
  return items
    .map((entry, index): MethodologyFramework | null => {
      const row = asRecord(entry)
      const verb = cleanString(row.command_verb ?? row.commandVerb, '')
      if (!verb) return null
      const steps = Array.isArray(row.steps)
        ? row.steps
            .map((step) =>
              typeof step === 'string' ? step.trim() : cleanString(asRecord(step).title, ''),
            )
            .filter(Boolean)
        : []
      if (steps.length === 0) return null
      return {
        id: cleanString(row.id, `fw-${index + 1}`),
        command_verb: verb,
        approved: row.approved === true,
        steps,
      }
    })
    .filter((item): item is MethodologyFramework => item !== null)
}
