import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { requestIp, requireUser, type SupabaseServer } from '#/features/auth/server/session'
import { getActiveSeason, getSubscription } from '#/features/learning/server/access'
import { getVoucherSecrets } from '#/lib/env'
import { AppError, actionFailure, actionSuccess, toAppError } from '#/lib/errors'
import { decryptSecret, hashIp, hashVoucherCode } from '#/lib/security/crypto'
import { createSupabaseAdminClient } from '#/lib/supabase/server'
import { canEnroll } from '../logic/checkout'
import { deliverySchema } from '../logic/delivery'
import { CONTRACT_VERSION, generateOrderReference } from '../logic/order'
import {
  evaluateTimestampFlags,
  inspectReceiptBytes,
  normalizeTransactionRef,
  type PaymentInfo,
  type ReceiptMetadata,
} from '../logic/receipt'

const createOrderSchema = z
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

type OrderVoucherStatusRow = {
  order_id: string
  status: 'available' | 'reserved' | 'active' | 'redeemed' | 'revoked'
  redeemed_at: string | null
  redeemed_by_self: boolean
}

async function loadPaymentSettings(supabase: SupabaseServer): Promise<PaymentInfo> {
  const { data, error } = await supabase
    .from('app_settings')
    .select('value')
    .eq('key', 'payment')
    .maybeSingle()
  if (error) throw toAppError(error)
  const value = (data?.value ?? {}) as Partial<PaymentInfo>
  return {
    baridimobRip: value.baridimobRip ?? '',
    ccpAccount: value.ccpAccount ?? '',
    ccpKey: value.ccpKey ?? '',
    ccpHolderName: value.ccpHolderName ?? '',
    ccpWilaya: value.ccpWilaya ?? '',
    baridimobPhone: value.baridimobPhone ?? '',
    instructionsAr: value.instructionsAr ?? '',
  }
}

async function billingSeason(db: SupabaseServer) {
  try {
    return await getActiveSeason(db)
  } catch (error) {
    if (error instanceof AppError && error.code === 'NO_ACTIVE_SEASON') return null
    throw error
  }
}

export const getSubscriptionPageFn = createServerFn({ method: 'GET' }).handler(async () => {
  try {
    const context = await requireUser()
    const season = await billingSeason(context.supabase)
    const history = await context.supabase
      .from('subscriptions')
      .select('id,season_id,starts_at,ends_at')
      .eq('user_id', context.userId)
      .order('starts_at', { ascending: false })
      .limit(20)
    if (history.error) throw toAppError(history.error)
    const pastPasses = (history.data ?? []).filter((row) => row.season_id !== season?.id)
    const pastQuery = context.supabase
      .from('orders')
      .select('id,reference,payment_method,status,amount_dzd,delivery_fee_dzd,created_at')
      .eq('user_id', context.userId)
      .order('created_at', { ascending: false })
      .limit(30)
    const past = await (season ? pastQuery.neq('season_id', season.id) : pastQuery)
    if (past.error) throw toAppError(past.error)
    const archive = { pastPasses, pastOrders: past.data ?? [] }
    if (!season) return actionSuccess({ ...archive, season: null })
    const [planResult, subscription, ordersResult, settings, voucherStatusesResult] =
      await Promise.all([
        context.supabase
          .from('plans')
          .select('id, name_ar, price_dzd')
          .eq('season_id', season.id)
          .eq('is_active', true)
          .maybeSingle(),
        getSubscription(context.supabase, context.userId, season.id),
        context.supabase
          .from('orders')
          .select(
            'id, reference, payment_method, status, amount_dzd, delivery_fee_dzd, created_at, rejection_reason',
          )
          .eq('season_id', season.id)
          .eq('user_id', context.userId)
          .order('created_at', { ascending: false }),
        loadPaymentSettings(context.supabase),
        context.supabase.rpc('get_my_orders_voucher_status'),
      ])

    if (planResult.error) throw toAppError(planResult.error)
    if (ordersResult.error) throw toAppError(ordersResult.error)
    if (voucherStatusesResult.error) throw toAppError(voucherStatusesResult.error)

    const orderIds = (ordersResult.data ?? []).map((order) => order.id)
    const shipments = orderIds.length
      ? await context.supabase
          .from('cod_shipments')
          .select('order_id,status')
          .in('order_id', orderIds)
      : { data: [], error: null }
    if (shipments.error) throw toAppError(shipments.error)
    const submissionsResult = orderIds.length
      ? await context.supabase.from('ccp_submissions').select('order_id').in('order_id', orderIds)
      : { data: [], error: null }
    if (submissionsResult.error) throw toAppError(submissionsResult.error)

    const voucherStatuses = Array.isArray(voucherStatusesResult.data)
      ? (voucherStatusesResult.data as unknown as OrderVoucherStatusRow[])
      : []

    const voucherByOrder = new Map(voucherStatuses.map((item) => [item.order_id, item]))
    const submissionByOrder = new Map(
      (submissionsResult.data ?? []).map((item) => [item.order_id, item]),
    )

    return actionSuccess({
      ...archive,
      userId: context.userId,
      season,
      plan: planResult.data
        ? {
            id: planResult.data.id,
            name: planResult.data.name_ar,
            priceDzd: planResult.data.price_dzd,
          }
        : null,
      subscription,
      orders: (ordersResult.data ?? []).map((order) => {
        const voucher = voucherByOrder.get(order.id)
        const submission = submissionByOrder.get(order.id)
        return {
          ...order,
          voucherStatus: voucher?.status ?? null,
          voucherRedeemedAt: voucher?.redeemed_at ?? null,
          voucherRedeemedBySelf: voucher?.redeemed_by_self ?? false,
          hasReceipt: Boolean(submission),
          shipmentStatus: shipments.data?.find((row) => row.order_id === order.id)?.status ?? null,
        }
      }),
      payment: settings,
      contractVersion: CONTRACT_VERSION,
    })
  } catch (error) {
    return actionFailure(error)
  }
})

export const getDeliveryWilayasFn = createServerFn({ method: 'GET' }).handler(async () => {
  try {
    const context = await requireUser()
    const { data, error } = await context.supabase
      .from('yalidine_wilayas')
      .select('wilaya_id,wilaya_name')
      .order('wilaya_id')
    if (error) throw toAppError(error)
    if (data.length !== 58) {
      throw new AppError('CONFIGURATION_MISSING', 'بيانات الولايات المدعومة غير مكتملة.')
    }
    return actionSuccess({
      wilayas: data.map((wilaya) => ({ id: wilaya.wilaya_id, name: wilaya.wilaya_name })),
    })
  } catch (error) {
    return actionFailure(error)
  }
})

export const getDeliveryRatesFn = createServerFn({ method: 'GET' })
  .validator((input: unknown) =>
    z.object({ wilayaId: z.number().int().min(1).max(58) }).parse(input),
  )
  .handler(async ({ data }) => {
    try {
      const context = await requireUser()
      const { data: rates, error } = await context.supabase
        .from('yalidine_delivery_rates')
        .select('commune_id,commune_name,express_home_dzd,express_desk_dzd')
        .eq('from_wilaya_id', 13)
        .eq('to_wilaya_id', data.wilayaId)
        .order('commune_name')
      if (error) throw toAppError(error)
      if (!rates.length) {
        throw new AppError('CONFIGURATION_MISSING', 'لا تتوفر رسوم توصيل لهذه الولاية حاليًا.')
      }
      return actionSuccess({
        rates: rates.map((rate) => ({
          communeId: rate.commune_id,
          communeName: rate.commune_name,
          homeDzd: rate.express_home_dzd,
          deskDzd: rate.express_desk_dzd,
        })),
      })
    } catch (error) {
      return actionFailure(error)
    }
  })

export const createOrderFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => createOrderSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const context = await requireUser()
      const season = await getActiveSeason(context.supabase)
      const offer = await context.supabase
        .from('plans')
        .select('price_dzd')
        .eq('id', data.planId)
        .eq('season_id', season.id)
        .eq('is_active', true)
        .maybeSingle()
      if (offer.error) throw toAppError(offer.error)
      if (
        !offer.data ||
        !canEnroll(season, offer.data.price_dzd) ||
        data.priceDzd !== offer.data.price_dzd
      )
        throw new AppError('OFFER_CHANGED')
      if (data.method !== 'cod') {
        const settings = await loadPaymentSettings(context.supabase)
        if (
          data.method === 'ccp' ? !settings.ccpAccount || !settings.ccpKey : !settings.baridimobRip
        )
          throw new AppError('CONFIGURATION_MISSING', 'بيانات الدفع غير متاحة حاليًا')
      }
      const d = data.method === 'cod' ? data.delivery : undefined
      let deliveryLocation: { wilaya: string; commune: string } | null = null
      if (data.method === 'cod') {
        if (!d) throw new AppError('VALIDATION_FAILED')
        const { data: rate, error: rateError } = await context.supabase
          .from('yalidine_delivery_rates')
          .select('to_wilaya_name,commune_name')
          .eq('from_wilaya_id', 13)
          .eq('to_wilaya_id', d.wilayaId)
          .eq('commune_id', d.communeId)
          .maybeSingle()
        if (rateError) throw toAppError(rateError)
        if (!rate) {
          throw new AppError(
            'VALIDATION_FAILED',
            'بلدية التوصيل المختارة غير متاحة ضمن قائمة ياليدين.',
          )
        }
        deliveryLocation = { wilaya: rate.to_wilaya_name, commune: rate.commune_name }
      }
      if (data.method === 'cod' && (!d || !deliveryLocation)) {
        throw new AppError('VALIDATION_FAILED')
      }
      const { data: result, error } = await context.supabase.rpc('create_payment_order', {
        p_method: data.method,
        p_reference: generateOrderReference(),
        p_contract_version: CONTRACT_VERSION,
        ...(d && deliveryLocation
          ? {
              p_full_name: d.fullName,
              p_phone: d.phone,
              p_wilaya: deliveryLocation.wilaya,
              p_commune: deliveryLocation.commune,
              p_delivery_type: d.deliveryType,
              p_address: d.address,
            }
          : {}),
      })
      if (error) throw toAppError(error)
      const order = z
        .object({
          order_id: z.string().uuid(),
          reference: z.string(),
          method: z.enum(['ccp', 'baridimob', 'cod']),
          reused: z.boolean(),
        })
        .parse(result)
      return actionSuccess({
        orderId: order.order_id,
        reference: order.reference,
        method: order.method,
        reused: order.reused,
      })
    } catch (error) {
      return actionFailure(error)
    }
  })

export const cancelOrderFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => z.object({ orderId: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    try {
      const context = await requireUser()
      const { data: result, error } = await context.supabase.rpc('cancel_unpaid_order', {
        p_order_id: data.orderId,
      })
      if (error) throw toAppError(error)
      const payload = z
        .object({ ok: z.literal(true), already_cancelled: z.boolean() })
        .safeParse(result)
      if (!payload.success) throw new AppError('UNKNOWN')

      return actionSuccess({
        cancelled: true,
        alreadyCancelled: payload.data.already_cancelled,
      })
    } catch (error) {
      return actionFailure(error)
    }
  })

const receiptSchema = z.object({
  orderId: z.string().uuid(),
  receiptPath: z.string().min(5).max(300),
  receiptMime: z.string().max(100).optional(),
  transactionRef: z.string().trim().max(60).optional(),
  transactionAt: z.string().datetime().optional(),
})

function serializeReceiptMeta(meta: ReceiptMetadata): Record<string, string | number> {
  const out: Record<string, string | number> = {
    detectedMime: meta.detectedMime,
    bytes: meta.bytes,
  }
  if (meta.pdfProducer) out.pdfProducer = meta.pdfProducer
  if (meta.pdfCreator) out.pdfCreator = meta.pdfCreator
  if (meta.pdfCreationDate) out.pdfCreationDate = meta.pdfCreationDate
  if (meta.pdfModDate) out.pdfModDate = meta.pdfModDate
  if (meta.editorMatch) out.editorMatch = meta.editorMatch
  return out
}

async function removeStorageReceipt(supabase: SupabaseServer, receiptPath: string) {
  const client = createSupabaseAdminClient() ?? supabase
  await client.storage
    .from('payment-receipts')
    .remove([receiptPath])
    .catch(() => undefined)
}

export const submitReceiptFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => receiptSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const context = await requireUser()
      const expectedPrefix = `${context.userId}/${data.orderId}/`
      if (!data.receiptPath.startsWith(expectedPrefix) || data.receiptPath.includes('..')) {
        throw new AppError('VALIDATION_FAILED', 'مسار الملف غير صالح')
      }

      const { data: order, error: orderError } = await context.supabase
        .from('orders')
        .select('id, payment_method, status, created_at')
        .eq('id', data.orderId)
        .eq('user_id', context.userId)
        .maybeSingle()

      if (orderError) throw toAppError(orderError)
      if (!order) throw new AppError('ORDER_NOT_FOUND')
      if (
        (order.payment_method !== 'ccp' && order.payment_method !== 'baridimob') ||
        !['awaiting_payment', 'rejected', 'pending_review'].includes(order.status)
      ) {
        throw new AppError('ORDER_NOT_REVIEWABLE')
      }

      const normalizedRef = normalizeTransactionRef(data.transactionRef)
      if (order.payment_method === 'baridimob' && (!normalizedRef || normalizedRef.length < 6)) {
        await removeStorageReceipt(context.supabase, data.receiptPath)
        throw new AppError(
          'VALIDATION_FAILED',
          'أدخل رقم العملية الظاهر في وصل بريدي موب (6 أحرف/أرقام على الأقل).',
        )
      }

      const { data: fileBlob, error: downloadError } = await context.supabase.storage
        .from('payment-receipts')
        .download(data.receiptPath)
      if (downloadError || !fileBlob) {
        throw new AppError('INVALID_RECEIPT_FILE', 'تعذّر قراءة ملف الوصل المرفوع. أعد الرفع.')
      }

      const bytes = new Uint8Array(await fileBlob.arrayBuffer())
      const inspection = await inspectReceiptBytes(bytes)
      if (!inspection.ok) {
        await removeStorageReceipt(context.supabase, data.receiptPath)
        throw new AppError(
          'INVALID_RECEIPT_FILE',
          inspection.reason === 'invalid_size'
            ? 'حجم ملف الوصل غير صالح (الحد الأقصى 8 ميجابايت).'
            : 'صيغة الملف غير معتمدة أو تالفة. ارفع صورة أصلية أو ملف PDF رسمي.',
        )
      }

      const fraudFlags = [
        ...inspection.flags,
        ...evaluateTimestampFlags(order.payment_method, data.transactionAt, order.created_at),
      ]

      const { error } = await context.supabase.rpc('submit_payment_receipt', {
        p_order_id: data.orderId,
        p_receipt_path: data.receiptPath,
        p_receipt_mime: inspection.meta.detectedMime,
        p_receipt_sha256: inspection.sha256,
        ...(data.transactionRef ? { p_transaction_ref: data.transactionRef } : {}),
        ...(data.transactionAt ? { p_transaction_at: data.transactionAt } : {}),
      })

      if (error) {
        const mapped = toAppError(error)
        if (mapped.code === 'DUPLICATE_RECEIPT' || mapped.code === 'DUPLICATE_TRANSACTION_REF') {
          await removeStorageReceipt(context.supabase, data.receiptPath)
        }
        throw mapped
      }

      const adminClient = createSupabaseAdminClient()
      if (adminClient) {
        await adminClient
          .from('ccp_submissions')
          .update({
            receipt_mime: inspection.meta.detectedMime,
            receipt_bytes: inspection.meta.bytes,
            fraud_flags: fraudFlags,
            receipt_meta: serializeReceiptMeta(inspection.meta),
            server_verified_at: new Date().toISOString(),
          })
          .eq('order_id', data.orderId)
      }

      return actionSuccess({ ok: true })
    } catch (error) {
      return actionFailure(error)
    }
  })

export const activateOrderFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => z.object({ orderId: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    try {
      const context = await requireUser()
      const { data: result, error } = await context.supabase.rpc('activate_order_voucher', {
        p_order_id: data.orderId,
      })
      if (error) throw toAppError(error)
      const payload = result as Record<string, unknown> | null
      return actionSuccess({
        endsAt: typeof payload?.ends_at === 'string' ? payload.ends_at : null,
      })
    } catch (error) {
      return actionFailure(error)
    }
  })

export const getOrderVoucherCodeFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => z.object({ orderId: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    try {
      const context = await requireUser()
      const secrets = getVoucherSecrets()
      if (!secrets) throw new AppError('CONFIGURATION_MISSING')

      const { data: result, error } = await context.supabase.rpc('get_purchased_order_voucher', {
        p_order_id: data.orderId,
      })
      if (error) throw toAppError(error)
      if (!result || typeof result !== 'object') throw new AppError('VOUCHER_NOT_FOUND')

      const payload = result as Record<string, unknown>
      const status = typeof payload.status === 'string' ? payload.status : 'unknown'
      const encrypted = typeof payload.code_encrypted === 'string' ? payload.code_encrypted : null
      if (status !== 'active' || !encrypted) {
        return actionSuccess({
          status,
          code: null as string | null,
          redeemedAt: typeof payload.redeemed_at === 'string' ? payload.redeemed_at : null,
        })
      }

      const code = await decryptSecret(secrets.encryptionKey, encrypted)
      return actionSuccess({
        status,
        code,
        redeemedAt: null as string | null,
      })
    } catch (error) {
      return actionFailure(error)
    }
  })

export const redeemCodeFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) =>
    z
      .object({ code: z.string().trim().min(8).max(40), acceptContract: z.literal(true) })
      .parse(input),
  )
  .handler(async ({ data }) => {
    try {
      const context = await requireUser()
      const secrets = getVoucherSecrets()
      if (!secrets) throw new AppError('CONFIGURATION_MISSING')

      const codeHash = await hashVoucherCode(secrets.hmacSecret, data.code)
      const ip = requestIp()
      const ipHash = ip ? await hashIp(ip) : null

      const { data: result, error } = await context.supabase.rpc('redeem_voucher', {
        p_code_hash: codeHash,
        ...(ipHash ? { p_ip_hash: ipHash } : {}),
      })
      if (error) throw toAppError(error)

      const payload = result as Record<string, unknown> | null
      return actionSuccess({
        endsAt: typeof payload?.ends_at === 'string' ? payload.ends_at : null,
      })
    } catch (error) {
      return actionFailure(error)
    }
  })

export const getAccountOverviewFn = createServerFn({ method: 'GET' }).handler(async () => {
  try {
    const context = await requireUser({ allowUnregisteredDevice: true })
    const season = await billingSeason(context.supabase)
    const [profile, subscription, orders, devices, reports] = await Promise.all([
      context.supabase
        .from('profiles')
        .select('full_name, email, avatar_url')
        .eq('id', context.userId)
        .maybeSingle(),
      season ? getSubscription(context.supabase, context.userId, season.id) : null,
      context.supabase
        .from('orders')
        .select('id, reference, payment_method, status, amount_dzd, delivery_fee_dzd, created_at')
        .eq('user_id', context.userId)
        .order('created_at', { ascending: false })
        .limit(10),
      context.supabase
        .from('registered_devices')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', context.userId)
        .is('revoked_at', null),
      context.supabase
        .from('content_reports')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', context.userId),
    ])

    for (const result of [profile, orders, devices, reports]) {
      if (result.error) throw toAppError(result.error)
    }

    return actionSuccess({
      season,
      profile: profile.data ?? null,
      subscription,
      orders: orders.data ?? [],
      deviceCount: devices.count ?? 0,
      reportCount: reports.count ?? 0,
      deviceRegistered: Boolean(context.deviceId),
    })
  } catch (error) {
    return actionFailure(error)
  }
})
