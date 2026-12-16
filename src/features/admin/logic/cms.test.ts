import { describe, expect, it } from 'vite-plus/test'
import { linesToStringMatrix, pctRatio, reportTabToCmsEntity, tableRowsToLines } from './cms'
import {
  applyBookSnippet,
  entityToWorkspaceTab,
  gridToRowLines,
  normalizeEditableGrid,
  toDistinctionTables,
} from './wysiwyg'

describe('admin cms helpers', () => {
  it('converts both string matrices and col_N distinction objects into editable lines', () => {
    expect(
      tableRowsToLines([
        ['ألف', 'باء'],
        ['جيم', 'دال'],
      ]),
    ).toEqual(['ألف | باء', 'جيم | دال'])

    expect(
      tableRowsToLines(
        [
          { col_2: 'الضابط', col_1: 'الربوبية', col_3: 'أمثلة' },
          { col_1: 'الألوهية', col_2: 'التوجه' },
        ],
        3,
      ),
    ).toEqual(['الربوبية | الضابط | أمثلة', 'الألوهية | التوجه | '])

    expect(linesToStringMatrix([' الربوبية | الضابط ', '', 'الألوهية | التوجه'])).toEqual([
      ['الربوبية', 'الضابط'],
      ['الألوهية', 'التوجه'],
    ])
  })

  it('maps student report tabs to CMS entities', () => {
    expect(reportTabToCmsEntity('lesson')).toBe('lesson_block')
    expect(reportTabToCmsEntity('review')).toBe('flashcard')
    expect(reportTabToCmsEntity('practice')).toBe('practice')
    expect(reportTabToCmsEntity('exam')).toBe('exam_question')
    expect(reportTabToCmsEntity(null)).toBe('lesson_block')
  })

  it('computes safe analytics ratios', () => {
    expect(pctRatio(0, 0)).toBe(0)
    expect(pctRatio(25, 200)).toBe(12.5)
  })
})

describe('admin wysiwyg helpers', () => {
  it('maps all CMS entities to the corresponding student workspace tab', () => {
    expect(entityToWorkspaceTab('section')).toBe('lesson')
    expect(entityToWorkspaceTab('lesson_block')).toBe('lesson')
    expect(entityToWorkspaceTab('content_table')).toBe('lesson')
    expect(entityToWorkspaceTab('distinction_table')).toBe('lesson')
    expect(entityToWorkspaceTab('religious_text')).toBe('lesson')
    expect(entityToWorkspaceTab('rule')).toBe('lesson')
    expect(entityToWorkspaceTab('benefit')).toBe('lesson')
    expect(entityToWorkspaceTab('memorization')).toBe('review')
    expect(entityToWorkspaceTab('flashcard')).toBe('review')
    expect(entityToWorkspaceTab('mindmap')).toBe('review')
    expect(entityToWorkspaceTab('practice')).toBe('practice')
    expect(entityToWorkspaceTab('exam_question')).toBe('exam')
  })

  it('inserts formatted book snippets inline and wraps selections accurately', () => {
    const wrappedQuran = applyBookSnippet('قال تعالى: والله عليم حكيم.', 'quran', 11, 26)
    expect(wrappedQuran.nextText).toBe('قال تعالى: ﴿والله عليم حكيم﴾ [السورة: 0].')

    const newlineHeading = applyBookSnippet('سطر تمهيدي', 'heading', 10, 10)
    expect(newlineHeading.nextText).toBe('سطر تمهيدي\nأولاً: عنوان العنصر')
  })

  it('normalizes uneven editable table grids and serializes pipe cells safely', () => {
    const normalized = normalizeEditableGrid(['الوجه'], ['ألف | باء | جيم', 'دال'])
    expect(normalized.columns).toEqual(['الوجه', 'العمود 2', 'العمود 3'])
    expect(normalized.grid).toEqual([
      ['ألف', 'باء', 'جيم'],
      ['دال', '', ''],
    ])

    expect(
      gridToRowLines([
        ['قيمة 1', 'نص | فيه فاصل'],
        ['قيمة 2', 'سليم'],
      ]),
    ).toEqual(['قيمة 1 | نص / فيه فاصل', 'قيمة 2 | سليم'])
  })

  it('projects CMS distinction tables into student col_N view models', () => {
    const projected = toDistinctionTables([
      {
        id: 'DT1',
        section_id: 'S1',
        title: 'الفرق بين التوحيد والشرك',
        columns: ['التوحيد', 'الشرك'],
        rows: [{ col_1: 'إفراد الله', col_2: 'صرف العبادة لغيره' }],
        golden_rule: 'العبادة حق خالص لله',
        position: 1,
      },
    ])
    expect(projected[0]).toEqual({
      id: 'DT1',
      sectionId: 'S1',
      title: 'الفرق بين التوحيد والشرك',
      columns: ['التوحيد', 'الشرك'],
      rows: [{ col_1: 'إفراد الله', col_2: 'صرف العبادة لغيره' }],
      goldenRule: 'العبادة حق خالص لله',
    })
  })
})
