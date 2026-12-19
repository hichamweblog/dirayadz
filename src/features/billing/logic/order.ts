import { z } from 'zod'
import type { DeliveryInput } from './delivery'
import { deliverySchema } from './delivery'

export type { DeliveryInput }

export const CONTRACT_VERSION = 'season-pass-2027-v1'

export const createOrderSchema = z
  .object({
    method: z.enum(['ccp', 'baridimob', 'cod']),
    acceptContract: z.literal(true),
    planId: z.string().uuid(),
    priceDzd: z.number().int().positive(),
    delivery: deliverySchema.optional(),
  })
  .refine((input) => input.method !== 'cod' || input.delivery !== undefined, {
    message: 'بيانات التوصيل مطلوبة للدفع عند الاستلام',
  })

export const CONTRACT_SUMMARY_AR =
  'أوافق على أن الاشتراك شخصي ولا يجوز مشاركته، وأن صلاحيته تمتد حتى نهاية السنة الدراسية الحالية، وأن الحساب يبقى محفوظاً مع بداية تقدم جديد في السنة الدراسية التالية.'

export type CreateOrderInput = {
  method: 'ccp' | 'baridimob' | 'cod'
  acceptContract: boolean
  delivery?: DeliveryInput
}

/** Short, human-readable order reference printed on CCP receipts. */
export function generateOrderReference(random = crypto.randomUUID()): string {
  const digits = random
    .replace(/[^0-9a-f]/gi, '')
    .slice(0, 8)
    .toUpperCase()
  return `DR-${digits}`
}

export function orderTotal(amount: number, deliveryFee: number): number {
  return Math.max(0, amount) + Math.max(0, deliveryFee)
}

export function canCancelUnpaidOrder(status: string, hasReceipt: boolean): boolean {
  return status === 'awaiting_payment' && !hasReceipt
}

export const ORDER_STATUS_LABELS: Record<string, string> = {
  awaiting_payment: 'بانتظار الدفع',
  pending_review: 'قيد المراجعة',
  approved: 'مقبول',
  rejected: 'مرفوض',
  cancelled: 'ملغى',
}

export const SHIPMENT_STATUS_LABELS: Record<string, string> = {
  pending: 'بانتظار التأكيد',
  confirmed: 'مؤكد',
  shipped: 'تم الشحن',
  delivered: 'تم التسليم',
  returned: 'مرتجع',
}
