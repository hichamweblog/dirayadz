import { isMissingSchemaResource } from './supabase/optional-schema'

export type AppErrorCode =
  | 'AUTH_REQUIRED'
  | 'DEVICE_NOT_REGISTERED'
  | 'DEVICE_REVOKED'
  | 'DEVICE_LIMIT_REACHED'
  | 'ACCOUNT_SUSPENDED'
  | 'ADMIN_REQUIRED'
  | 'ADMIN_AAL2_REQUIRED'
  | 'UNIT_LOCKED'
  | 'UNIT_NOT_FOUND'
  | 'NO_ACTIVE_SEASON'
  | 'OFFER_CHANGED'
  | 'INVALID_CODE'
  | 'CODE_NOT_ACTIVE'
  | 'ALREADY_SUBSCRIBED'
  | 'NO_ACTIVE_VOUCHER'
  | 'ANSWER_KEY_MISSING'
  | 'MODEL_ANSWER_MISSING'
  | 'ATTEMPT_NOT_FOUND'
  | 'REVEAL_REQUIRED'
  | 'QUESTION_NOT_FOUND'
  | 'CARD_NOT_FOUND'
  | 'NEW_CARD_LIMIT_REACHED'
  | 'ORDER_NOT_FOUND'
  | 'ORDER_NOT_REVIEWABLE'
  | 'DUPLICATE_RECEIPT'
  | 'DUPLICATE_TRANSACTION_REF'
  | 'INVALID_RECEIPT_FILE'
  | 'VOUCHER_NOT_FOUND'
  | 'VOUCHER_NOT_AVAILABLE'
  | 'NO_RESERVED_VOUCHER'
  | 'CONCURRENT_EDIT'
  | 'RATE_LIMITED'
  | 'SESSION_NOT_FOUND'
  | 'SESSION_EXPIRED'
  | 'SESSION_ALREADY_CLOSED'
  | 'SESSION_FULL'
  | 'ITEM_ALREADY_ANSWERED'
  | 'ANSWER_REQUIRED'
  | 'CONTENT_GAP'
  | 'NO_WRONG_ITEMS'
  | 'CONFIRM_PAPER_REQUIRED'
  | 'SCHEMA_OUTDATED'
  | 'CONFIGURATION_MISSING'
  | 'DATABASE_UNAVAILABLE'
  | 'VALIDATION_FAILED'
  | 'UNKNOWN'

const MESSAGES: Record<AppErrorCode, string> = {
  AUTH_REQUIRED: 'يجب تسجيل الدخول للمتابعة.',
  DEVICE_NOT_REGISTERED: 'هذا الجهاز غير مسجّل في حسابك. سجّله من صفحة الأجهزة.',
  DEVICE_REVOKED: 'تم إلغاء تسجيل هذا الجهاز. سجّل الدخول من جديد أو أضف جهازاً آخر.',
  DEVICE_LIMIT_REACHED:
    'بلغت الحد الأقصى لأربعة أجهزة. اختر جهازاً قديماً لإزالته قبل إضافة هذا الجهاز.',
  ACCOUNT_SUSPENDED: 'هذا الحساب موقوف مؤقتاً. تواصل مع الدعم.',
  ADMIN_REQUIRED: 'هذه العملية متاحة لإدارة المنصة فقط.',
  ADMIN_AAL2_REQUIRED: 'يجب التحقق بخطوتين (TOTP) لتنفيذ عملية إدارية حساسة.',
  UNIT_LOCKED: 'هذه الوحدة متاحة ضمن اشتراك السنة الدراسية.',
  UNIT_NOT_FOUND: 'الوحدة المطلوبة غير متاحة.',
  NO_ACTIVE_SEASON: 'لا يوجد تسجيل متاح حالياً.',
  OFFER_CHANGED: 'تغيّرت تفاصيل العرض أو أُغلق التسجيل. حدّث الصفحة وراجع السعر قبل إنشاء الطلب.',
  INVALID_CODE: 'الكود غير صحيح. تحقق من الرموز وأعد المحاولة.',
  CODE_NOT_ACTIVE: 'هذا الكود غير قابل للتفعيل بعد أو تم استعماله.',
  ALREADY_SUBSCRIBED: 'لديك اشتراك نشط لهذه السنة الدراسية بالفعل.',
  NO_ACTIVE_VOUCHER: 'لا يوجد كود جاهز لهذا الطلب بعد. انتظر مراجعة الدفع.',
  ANSWER_KEY_MISSING: 'لا يتوفر تصحيح لهذا السؤال الآن. حاول مجدداً لاحقاً.',
  MODEL_ANSWER_MISSING: 'لا تتوفر إجابة نموذجية لهذا السؤال الآن.',
  ATTEMPT_NOT_FOUND: 'لم نجد محاولتك. أعد إرسال إجابتك.',
  REVEAL_REQUIRED: 'اكشف الإجابة النموذجية قبل التقييم الذاتي.',
  QUESTION_NOT_FOUND: 'السؤال غير متاح حالياً.',
  CARD_NOT_FOUND: 'البطاقة غير متاحة حالياً.',
  NEW_CARD_LIMIT_REACHED: 'بلغت حصة البطاقات الجديدة لهذا اليوم. أكمل البطاقات المستحقة أولاً.',
  ORDER_NOT_FOUND: 'الطلب غير موجود.',
  ORDER_NOT_REVIEWABLE: 'لا يمكن اتخاذ هذا الإجراء على حالة الطلب الحالية.',
  DUPLICATE_RECEIPT: 'هذا الوصل مستعمل مسبقاً في طلب آخر. لا يمكن استخدام نفس الوصل مرتين.',
  DUPLICATE_TRANSACTION_REF: 'رقم العملية هذا مسجّل مسبقاً في طلب آخر. تأكد من الرقم الصحيح.',
  INVALID_RECEIPT_FILE: 'ملف الوصل غير صالح؛ ارفع صورة واضحة أو ملف PDF أصلياً (أقل من 8 ميغابايت).',
  VOUCHER_NOT_FOUND: 'الكود غير موجود.',
  VOUCHER_NOT_AVAILABLE: 'هذا الكود محجوز أو مستعمل.',
  NO_RESERVED_VOUCHER: 'احجز كود البطاقة المطبوعة قبل تأكيد التسليم.',
  CONCURRENT_EDIT: 'عدّل محرر آخر هذا العنصر قبلك. حدّث الصفحة وراجع النسخة الأخيرة قبل الحفظ.',
  RATE_LIMITED: 'عدد المحاولات كبير الآن. انتظر قليلاً ثم أكمل — إجاباتك محفوظة.',
  SESSION_NOT_FOUND: 'لم نعثر على هذه الجلسة. ابدأ جلسة جديدة من الوحدة.',
  SESSION_EXPIRED: 'انقضت مدة هذه الجلسة لأجل التوقف الطويل. ابدأ جلسة جديدة.',
  SESSION_ALREADY_CLOSED: 'هذه الجلسة انتهت بالفعل. ابدأ جلسة جديدة للمتابعة.',
  SESSION_FULL: 'اكتمل عدد عناصر هذه الجلسة. أنهِها ثم ابدأ جلسة أخرى.',
  ITEM_ALREADY_ANSWERED: 'أجبت عن هذا السؤال في هذه الجلسة. انتقل إلى السؤال التالي.',
  ANSWER_REQUIRED: 'اكتب إجابتك أو اختر إجاباتك قبل الإرسال.',
  CONTENT_GAP: 'لا تتوفر تدريبات لهذا الجزء في الوقت الحالي. يمكنك متابعة الدرس أو العودة لاحقاً.',
  NO_WRONG_ITEMS: 'لا توجد أخطاء سابقة لإعادتها الآن — إجاباتك الأخيرة في هذه الوحدة صحيحة.',
  CONFIRM_PAPER_REQUIRED: 'أجب على ورقة الإجابة أولاً، ثم أكّد أنك كتبت عليها لتتمكن من كشف النموذج.',
  SCHEMA_OUTDATED: 'هذه الميزة غير متاحة حالياً. حاول لاحقاً أو تواصل مع الدعم.',
  CONFIGURATION_MISSING: 'تعذّر إتمام العملية حالياً. حاول لاحقاً أو تواصل مع الدعم.',
  DATABASE_UNAVAILABLE: 'تعذّر الاتصال بالخادم حالياً. تحقق من الشبكة وأعد المحاولة.',
  VALIDATION_FAILED: 'المدخلات غير صحيحة. راجع الحقول وأعد المحاولة.',
  UNKNOWN: 'حدث خطأ غير متوقع. أعد المحاولة.',
}

export class AppError extends Error {
  readonly code: AppErrorCode

  constructor(code: AppErrorCode, detail?: string) {
    super(detail ? `${code}: ${detail}` : code)
    this.name = 'AppError'
    this.code = code
  }
}

export function appErrorMessage(code: AppErrorCode): string {
  return MESSAGES[code] ?? MESSAGES.UNKNOWN
}

const KNOWN_CODES = new Set(Object.keys(MESSAGES) as AppErrorCode[])

/** Maps thrown values (Supabase/Postgres errors included) to a stable app code. */
export function toAppError(error: unknown): AppError {
  if (error instanceof AppError) return error
  const raw =
    typeof error === 'object' &&
    error !== null &&
    'message' in error &&
    typeof error.message === 'string'
      ? error.message
      : String(error)
  for (const code of KNOWN_CODES) {
    if (raw.includes(code)) return new AppError(code)
  }
  if (isMissingSchemaResource(error)) return new AppError('SCHEMA_OUTDATED')
  if (
    raw.includes('Failed to fetch') ||
    raw.includes('fetch failed') ||
    raw.includes('ENOTFOUND')
  ) {
    return new AppError('DATABASE_UNAVAILABLE')
  }
  return new AppError('UNKNOWN', raw)
}

export type ActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; code: AppErrorCode; message: string }

export function actionFailure(error: unknown): ActionResult<never> {
  const appError = toAppError(error)
  if (appError.code === 'UNKNOWN') {
    console.error('[AppError:UNKNOWN]', appError.message)
  }
  return { ok: false, code: appError.code, message: appErrorMessage(appError.code) }
}

export function actionSuccess<T>(data: T): ActionResult<T> {
  return { ok: true, data }
}
