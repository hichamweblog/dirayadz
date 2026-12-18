import { z } from 'zod'

export const deliverySchema = z
  .object({
    fullName: z.string().trim().min(3, 'الاسم الكامل مطلوب').max(80),
    phone: z
      .string()
      .trim()
      .regex(/^(0)(5|6|7)[0-9]{8}$/, 'رقم الهاتف الجزائري غير صحيح'),
    wilayaId: z
      .string()
      .regex(/^(?:[1-9]|[1-4][0-9]|5[0-8])$/, 'اختر ولاية صحيحة')
      .transform(Number),
    communeId: z
      .string()
      .regex(/^[1-9]\d{0,7}$/, 'اختر بلدية صحيحة')
      .transform(Number),
    deliveryType: z.enum(['office', 'home']),
    address: z.string().trim().max(160).optional().default(''),
  })
  .superRefine(({ deliveryType, address }, context) => {
    if (deliveryType === 'home' && !address)
      context.addIssue({ code: 'custom', path: ['address'], message: 'عنوان المنزل مطلوب' })
  })

export type DeliveryInput = z.input<typeof deliverySchema>
