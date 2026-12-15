import { describe, expect, it } from 'vite-plus/test'
import { formatRevisionPreview } from './revision-preview'

describe('formatRevisionPreview', () => {
  it('renders full choices, answer markers, criteria, and explanation for practice revisions', () => {
    const lines = formatRevisionPreview('practice_items', {
      status: 'published',
      selectionMode: 'multiple',
      source: 'بكالوريا 2024',
      prompt: 'اختر الإجابات الصحيحة حول المقاصد.',
      choices: [
        { id: 'a', body: 'حفظ الدين' },
        { id: 'b', body: 'إلغاء العقل' },
        { id: 'c', body: 'حفظ النفس' },
      ],
      correctChoiceIds: ['a', 'c'],
      explanation: 'الضروريات الخمس تشمل حفظ الدين والنفس.',
    })

    expect(lines).toContain('الحالة: منشور')
    expect(lines).toContain('طريقة الإجابة: اختيارات متعددة')
    expect(lines).toContain('• a: حفظ الدين [صحيح]')
    expect(lines).toContain('• b: إلغاء العقل')
    expect(lines).toContain('• c: حفظ النفس [صحيح]')
    expect(lines).toContain('التفسير / التوجيه: الضروريات الخمس تشمل حفظ الدين والنفس.')
  })

  it('renders passage, prompt, sub-questions, and model answers for exam revisions', () => {
    const lines = formatRevisionPreview('exam_questions', {
      status: 'draft',
      kind: 'bac',
      year: 2023,
      topic: 'الموضوع الأول',
      passage: 'قال تعالى...',
      prompt: 'أجب عن الأسئلة الآتية:',
      methodologyTip: 'اذكر الدليل مع الشرح.',
      subQuestions: [
        {
          label: 'أ',
          commandVerb: 'استخرج',
          prompt: 'استخرج وسيلة من وسائل القرآن.',
          modelAnswer: 'إثارة العقل والوجدان.',
          criteria: ['ذكر الوسيلة', 'الربط بالآية'],
        },
      ],
    })

    expect(lines).toContain('الحالة: مسودة')
    expect(lines).toContain('السياق / النص: قال تعالى...')
    expect(lines).toContain('الفرعي أ (استخرج): استخرج وسيلة من وسائل القرآن.')
    expect(lines).toContain('نموذج أ: إثارة العقل والوجدان.')
    expect(lines).toContain('معايير أ: ذكر الوسيلة · الربط بالآية')
  })

  it('renders distinction table headers, rows, and golden rule', () => {
    const lines = formatRevisionPreview('distinction_tables', {
      title: 'الفرق بين الفرض والواجب',
      columns: ['النوع', 'الحكم'],
      rows: [{ col_1: 'الفرض', col_2: 'قطعي' }],
      golden_rule: 'الجمهور لا يفرقان.',
    })

    expect(lines).toContain('العنوان: الفرق بين الفرض والواجب')
    expect(lines).toContain('الأعمدة: النوع | الحكم')
    expect(lines).toContain('• الفرض | قطعي')
    expect(lines).toContain('القاعدة الذهبية: الجمهور لا يفرقان.')
  })
})
