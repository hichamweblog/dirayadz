import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { requestIp, requireUser, type SupabaseServer } from '#/features/auth/server/session'
import { getActiveSeason, getSubscription } from '#/features/learning/server/access'
import { getVoucherSecrets } from '#/lib/env'
import { AppError, actionFailure, actionSuccess, toAppError } from '#/lib/errors'
import { decryptSecret, hashIp, hashVoucherCode } from '#/lib/security/crypto'
import { CONTRACT_VERSION, deliverySchema, generateOrderReference } from '../logic/order'

const createOrderSchema = z
  .object({
    method: z.enum(['ccp', 'baridimob', 'cod']),
    acceptContract: z.literal(true),
    delivery: deliverySchema.optional(),
  })
  .refine((input) => input.method !== 'cod' || input.delivery !== undefined, {
    message: 'بيانات التوصيل مطلوبة للدفع عند الاستلام',
  })

type PaymentSettings = {
  ccpAccount: string
  ccpKey: string
  baridimobPhone: string
  instructionsAr: string
}

type OrderVoucherStatusRow = {
  order_id: string
  status: 'available' | 'reserved' | 'active' | 'redeemed' | 'revoked'
  redeemed_at: string | null
  redeemed_by_self: boolean
}

async function loadPaymentSettings(supabase: SupabaseServer) {
  const { data } = await supabase
    .from('app_settings')
    .select('value')
    .eq('key', 'payment')
    .maybeSingle()
  const value = (data?.value ?? {}) as Partial<PaymentSettings>
  return {
    ccpAccount: value.ccpAccount ?? '',
    ccpKey: value.ccpKey ?? '',
    baridimobPhone: value.baridimobPhone ?? '',
    instructionsAr: value.instructionsAr ?? '',
  }
}

export const getSubscriptionPageFn = createServerFn({ method: 'GET' }).handler(async () => {
  try {
    const context = await requireUser()
    const season = await getActiveSeason(context.supabase)
    const [planResult, subscription, ordersResult, settings, voucherStatusesResult] =
      await Promise.all([
        context.supabase
          .from('plans')
          .select('id, name_ar, price_dzd, delivery_fee_dzd')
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

    const orderIds = (ordersResult.data ?? []).map((order) => order.id)
    const submissionsResult = orderIds.length
      ? await context.supabase
          .from('ccp_submissions')
          .select('order_id, transaction_ref, submitted_at')
          .in('order_id', orderIds)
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
      season,
      plan: planResult.data
        ? {
            id: planResult.data.id,
            name: planResult.data.name_ar,
            priceDzd: planResult.data.price_dzd,
            deliveryFeeDzd: planResult.data.delivery_fee_dzd,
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
          transactionRef: submission?.transaction_ref ?? null,
        }
      }),
      payment: settings,
      contractVersion: CONTRACT_VERSION,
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
      if (!season.enrollmentOpen) {
        throw new AppError('ORDER_NOT_REVIEWABLE', 'الاشتراكات مغلقة حالياً')
      }

      const existingSubscription = await getSubscription(
        context.supabase,
        context.userId,
        season.id,
      )
      if (existingSubscription?.isActive) throw new AppError('ALREADY_SUBSCRIBED')

      const { data: plan, error: planError } = await context.supabase
        .from('plans')
        .select('id, price_dzd, delivery_fee_dzd')
        .eq('season_id', season.id)
        .eq('is_active', true)
        .maybeSingle()

      if (planError) throw toAppError(planError)
      if (!plan) throw new AppError('CONFIGURATION_MISSING', 'لا توجد خطة نشطة')

      const { data: pendingOrder } = await context.supabase
        .from('orders')
        .select('id, reference, payment_method, status')
        .eq('season_id', season.id)
        .eq('user_id', context.userId)
        .in('status', ['awaiting_payment', 'pending_review'])
        .maybeSingle()

      if (pendingOrder) {
        return actionSuccess({
          orderId: pendingOrder.id,
          reference: pendingOrder.reference,
          method: pendingOrder.payment_method,
          reused: true as const,
        })
      }

      const deliveryFee = data.method === 'cod' ? (plan.delivery_fee_dzd ?? 0) : 0

      const { data: order, error: orderError } = await context.supabase
        .from('orders')
        .insert({
          reference: generateOrderReference(),
          user_id: context.userId,
          season_id: season.id,
          plan_id: plan.id,
          payment_method: data.method,
          status: 'awaiting_payment',
          amount_dzd: plan.price_dzd,
          delivery_fee_dzd: deliveryFee,
          contract_version: CONTRACT_VERSION,
          contract_accepted_at: new Date().toISOString(),
        })
        .select('id, reference, payment_method')
        .single()

      if (orderError || !order) throw toAppError(orderError ?? 'UNKNOWN')

      if (data.method === 'cod' && data.delivery) {
        const { error: shipmentError } = await context.supabase.from('cod_shipments').insert({
          order_id: order.id,
          full_name: data.delivery.fullName,
          phone: data.delivery.phone,
          wilaya: data.delivery.wilaya,
          commune: data.delivery.commune,
          delivery_type: data.delivery.deliveryType,
          address: data.delivery.address ?? null,
        })
        if (shipmentError) throw toAppError(shipmentError)
      }

      return actionSuccess({
        orderId: order.id,
        reference: order.reference,
        method: order.payment_method,
        reused: false as const,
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

export const submitReceiptFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => receiptSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const context = await requireUser()
      if (!data.receiptPath.startsWith(`${context.userId}/`)) {
        throw new AppError('VALIDATION_FAILED', 'مسار الملف غير صالح')
      }

      const { error } = await context.supabase.rpc('submit_payment_receipt', {
        p_order_id: data.orderId,
        p_receipt_path: data.receiptPath,
        ...(data.receiptMime ? { p_receipt_mime: data.receiptMime } : {}),
        ...(data.transactionRef ? { p_transaction_ref: data.transactionRef } : {}),
        ...(data.transactionAt ? { p_transaction_at: data.transactionAt } : {}),
      })

      if (error) throw toAppError(error)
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
  .validator((input: unknown) => z.object({ code: z.string().trim().min(8).max(40) }).parse(input))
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
    const season = await getActiveSeason(context.supabase)
    const [profile, subscription, orders, devices, reports] = await Promise.all([
      context.supabase
        .from('profiles')
        .select('full_name, email, avatar_url')
        .eq('id', context.userId)
        .maybeSingle(),
      getSubscription(context.supabase, context.userId, season.id),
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
