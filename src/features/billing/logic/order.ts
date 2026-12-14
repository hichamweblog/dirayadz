import { z } from 'zod'
import {
  isValidAlgerianCommune,
  isValidAlgerianWilaya,
} from '../data/algerian-administrative-divisions'

export const CONTRACT_VERSION = 'season-pass-2027-v1'

export const CONTRACT_SUMMARY_AR =
  'أوافق على أن الاشتراك شخصي ولا يجوز مشاركته، وأن صلاحية الاشتراك تنتهي في 30 جوان من الموسم الحالي، وأن الحساب يبقى محفوظاً مع بداية تقدم جديد في الموسم الموالي.'

export const deliverySchema = z
  .object({
    fullName: z.string().trim().min(3, 'الاسم الكامل مطلوب').max(80),
    phone: z
      .string()
      .trim()
      .regex(/^(0)(5|6|7)[0-9]{8}$/, 'رقم الهاتف الجزائري غير صحيح'),
    wilaya: z.string().trim().min(2).max(40),
    commune: z.string().trim().min(2).max(60),
    deliveryType: z.enum(['office', 'home']),
    address: z.string().trim().max(160).optional().default(''),
  })
  .superRefine(({ wilaya, commune }, context) => {
    if (!isValidAlgerianWilaya(wilaya)) {
      context.addIssue({ code: 'custom', path: ['wilaya'], message: 'اختر ولاية صحيحة' })
    } else if (!isValidAlgerianCommune(wilaya, commune)) {
      context.addIssue({ code: 'custom', path: ['commune'], message: 'اختر بلدية تابعة للولاية' })
    }
  })

export type DeliveryInput = z.infer<typeof deliverySchema>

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
