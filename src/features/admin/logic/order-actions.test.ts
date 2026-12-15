import { expect, it } from 'vite-plus/test'
import { bankApproval, csvCell, deliveryConfirmation } from './order-actions'

it('accepts a delivery without bank reconciliation but requires it for transfers', () => {
  const input = { orderId: crypto.randomUUID() }
  expect(deliveryConfirmation.parse(input)).toEqual(input)
  expect(bankApproval.safeParse(input).success).toBe(false)
  expect(bankApproval.safeParse({ ...input, confirmedReconciled: true }).success).toBe(true)
})
it('exports quoted spreadsheet text and retains Arabic punctuation', () => {
  expect(csvCell('  =1')).toBe(`"'  =1"`)
  expect(csvCell('حي "الزيتون", 2')).toBe('"حي ""الزيتون"", 2"')
})
