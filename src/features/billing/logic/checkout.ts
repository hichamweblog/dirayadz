import { algiersDayKey } from '#/lib/dates'

export function canEnroll(
  season: { endsOn: string; enrollmentOpen: boolean } | null,
  price: number | null,
  now = new Date(),
) {
  return Boolean(
    season?.enrollmentOpen && season.endsOn >= algiersDayKey(now) && price !== null && price > 0,
  )
}

export function returnDestination(timestamp: string | null, limit: boolean, now = Date.now()) {
  if (limit) return '/account/devices'
  const elapsed = now - Number(timestamp)
  return timestamp && elapsed >= 0 && elapsed < 30 * 60 * 1000 ? '/account/subscription' : '/today'
}

export function orderStep(order: {
  status: string
  voucherStatus: string | null
  payment_method: string
  shipmentStatus?: string | null
}) {
  if (order.status === 'cancelled') return 'cancelled'
  if (order.voucherStatus === 'revoked') return 'revoked'
  if (order.voucherStatus === 'redeemed') return 'redeemed'
  if (order.status === 'rejected') return order.payment_method === 'cod' ? 'returned' : 'correct'
  if (order.shipmentStatus === 'returned') return 'returned'
  if (order.payment_method === 'cod')
    return order.shipmentStatus === 'delivered' || order.voucherStatus === 'active'
      ? 'card'
      : 'delivery'
  if (order.status === 'pending_review') return 'review'
  if (order.status === 'awaiting_payment') return 'upload'
  return order.status === 'approved' && order.voucherStatus === 'active' ? 'activate' : 'verify'
}

export const nextAction = {
  cancelled: 'أُلغي الطلب. يمكنك اختيار وسيلة أخرى عند فتح التسجيل.',
  revoked: 'أُبطل الكود. راجع تفاصيل الطلب أو تواصل مع الدعم.',
  returned: 'لم يكتمل تسليم البطاقة. راجع سبب الإرجاع.',
  correct: 'راجع سبب الرفض وأرسل وصلاً صحيحاً لهذا الطلب.',
  upload: 'حوّل المبلغ مرة واحدة ثم أرفق الوصل هنا.',
  delivery: 'تابع تسليم البطاقة هنا. ادفع عند الاستلام وانتظر تأكيد التسليم قبل إدخال الكود.',
  card: 'تأكّد التسليم. أدخل الكود المطبوع على البطاقة لتفعيل اشتراكك.',
  review: 'وصلنا الإيصال. نطابقه مع كشف الحساب. تابع النتيجة هنا دون إعادة الدفع.',
  activate: 'تم التحقق من الدفع. الكود جاهز للتفعيل أو الإهداء.',
  verify:
    'نحتاج إلى التحقق من حالة الكود. حدّث الصفحة أو تواصل مع الدعم بمرجع الطلب قبل أي دفع جديد.',
  redeemed: 'تم استخدام الكود.',
}
