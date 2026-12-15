import { z } from 'zod'
import {
  isValidAlgerianCommune,
  isValidAlgerianWilaya,
} from '../data/algerian-administrative-divisions'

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
  .superRefine(({ wilaya, commune, deliveryType, address }, context) => {
    if (deliveryType === 'home' && !address)
      context.addIssue({ code: 'custom', path: ['address'], message: 'عنوان المنزل مطلوب' })
    if (!isValidAlgerianWilaya(wilaya)) {
      context.addIssue({ code: 'custom', path: ['wilaya'], message: 'اختر ولاية صحيحة' })
    } else if (!isValidAlgerianCommune(wilaya, commune)) {
      context.addIssue({ code: 'custom', path: ['commune'], message: 'اختر بلدية تابعة للولاية' })
    }
  })

export type DeliveryInput = z.infer<typeof deliverySchema>
