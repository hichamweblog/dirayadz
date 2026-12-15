import { z } from 'zod'
export const deliveryConfirmation = z.object({ orderId: z.string().uuid() })
export const bankApproval = deliveryConfirmation.extend({
  confirmedReconciled: z.literal(true, {
    message: 'أكّد مطابقة المبلغ ورقم العملية في الكشف أولاً.',
  }),
})
export function csvCell(value: string) {
  const prefix = /^(?:\s*[=+@-]|[\r\n\t])/.test(value) ? "'" : ''
  return `"${prefix}${value.replaceAll('"', '""')}"`
}
