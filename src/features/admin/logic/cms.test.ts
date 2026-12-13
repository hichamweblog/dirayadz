import { describe, expect, it } from 'vite-plus/test'
import { linesToStringMatrix, pctRatio, reportTabToCmsEntity, tableRowsToLines } from './cms'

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
