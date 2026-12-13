import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { requestIp, requireUser } from '#/features/auth/server/session'
import { getActiveSeason, getSubscription } from '#/features/learning/server/access'
import { getVoucherSecrets } from '#/lib/env'
import { AppError, actionFailure, actionSuccess, toAppError } from '#/lib/errors'
import { hashIp, hashVoucherCode } from '#/lib/security/crypto'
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

async function loadPaymentSettings(supabase: Awaited<ReturnType<typeof requireUser>>['supabase']) {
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
    const [planResult, subscription, ordersResult, settings] = await Promise.all([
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
    ])

    if (planResult.error) throw toAppError(planResult.error)
    if (ordersResult.error) throw toAppError(ordersResult.error)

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
      orders: ordersResult.data ?? [],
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

      const { data: order, error: orderError } = await context.supabase
        .from('orders')
        .select('id, user_id, status, payment_method')
        .eq('id', data.orderId)
        .maybeSingle()

      if (orderError) throw toAppError(orderError)
      if (!order || order.user_id !== context.userId) throw new AppError('ORDER_NOT_FOUND')
      if (order.payment_method === 'cod') throw new AppError('ORDER_NOT_REVIEWABLE')
      if (!data.receiptPath.startsWith(`${context.userId}/`)) {
        throw new AppError('VALIDATION_FAILED', 'مسار الملف غير صالح')
      }

      const { error: submissionError } = await context.supabase.from('ccp_submissions').upsert(
        {
          order_id: order.id,
          receipt_path: data.receiptPath,
          receipt_mime: data.receiptMime ?? null,
          transaction_ref: data.transactionRef ? data.transactionRef : null,
          transaction_at: data.transactionAt ?? null,
        },
        { onConflict: 'order_id' },
      )

      if (submissionError) throw toAppError(submissionError)

      const { error: updateError } = await context.supabase
        .from('orders')
        .update({ status: 'pending_review' })
        .eq('id', order.id)

      if (updateError) throw toAppError(updateError)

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
