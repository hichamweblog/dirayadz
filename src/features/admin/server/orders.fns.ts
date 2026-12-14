import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { getVoucherSecrets } from '#/lib/env'
import { AppError, actionFailure, actionSuccess, toAppError } from '#/lib/errors'
import {
  encryptSecret,
  formatVoucherCode,
  generateVoucherBody,
  hashVoucherCode,
} from '#/lib/security/crypto'
import { requireAdmin } from './guard'

export const listOrdersFn = createServerFn({ method: 'GET' }).handler(async () => {
  try {
    const admin = await requireAdmin()
    const [orders, submissions, shipments, vouchers, units] = await Promise.all([
      admin.supabase
        .from('orders')
        .select(
          'id, reference, user_id, payment_method, status, amount_dzd, delivery_fee_dzd, created_at, rejection_reason',
        )
        .order('created_at', { ascending: false })
        .limit(100),
      admin.supabase
        .from('ccp_submissions')
        .select(
          'order_id, receipt_path, receipt_mime, receipt_sha256, receipt_bytes, transaction_ref, transaction_at, fraud_flags, server_verified_at, submitted_at',
        ),
      admin.supabase
        .from('cod_shipments')
        .select(
          'order_id, full_name, phone, wilaya, commune, delivery_type, address, status, tracking_code',
        ),
      admin.supabase.from('vouchers').select('id, order_id, status, code_hash'),
      admin.supabase.from('profiles').select('id, email, full_name'),
    ])

    for (const result of [orders, submissions, shipments, vouchers, units]) {
      if (result.error) throw toAppError(result.error)
    }

    const profileById = new Map((units.data ?? []).map((profile) => [profile.id, profile]))
    const orderIds = new Set((orders.data ?? []).map((order) => order.id))
    const userIds = [...new Set((orders.data ?? []).map((order) => order.user_id))]

    const rejectedResult = userIds.length
      ? await admin.supabase
          .from('orders')
          .select('user_id')
          .in('user_id', userIds)
          .eq('status', 'rejected')
      : { data: [], error: null }
    if (rejectedResult.error) throw toAppError(rejectedResult.error)

    const rejectedCountByUser = new Map<string, number>()
    for (const row of rejectedResult.data ?? []) {
      rejectedCountByUser.set(row.user_id, (rejectedCountByUser.get(row.user_id) ?? 0) + 1)
    }

    const receiptUrls = new Map<string, string>()
    for (const submission of submissions.data ?? []) {
      if (!orderIds.has(submission.order_id)) continue
      const { data: signed } = await admin.supabase.storage
        .from('payment-receipts')
        .createSignedUrl(submission.receipt_path, 120)
      if (signed?.signedUrl) receiptUrls.set(submission.order_id, signed.signedUrl)
    }

    return actionSuccess({
      orders: (orders.data ?? []).map((order) => {
        const profile = profileById.get(order.user_id)
        const submission = submissions.data?.find((item) => item.order_id === order.id) ?? null
        const rawFlags = submission?.fraud_flags ?? []
        const effectiveFlags =
          submission &&
          !submission.server_verified_at &&
          !rawFlags.includes('unverified_direct_rpc')
            ? ['unverified_direct_rpc', ...rawFlags]
            : rawFlags
        const totalRejected = rejectedCountByUser.get(order.user_id) ?? 0
        const userRejectedCount =
          order.status === 'rejected' ? Math.max(0, totalRejected - 1) : totalRejected

        return {
          ...order,
          email: profile?.email ?? null,
          name: profile?.full_name ?? null,
          userRejectedCount,
          receipt: submission ? { ...submission, effectiveFlags } : null,
          receiptUrl: receiptUrls.get(order.id) ?? null,
          shipment: shipments.data?.find((item) => item.order_id === order.id) ?? null,
          voucherStatus: vouchers.data?.find((item) => item.order_id === order.id)?.status ?? null,
        }
      }),
      availablePrintedVouchers: (vouchers.data ?? [])
        .filter((voucher) => voucher.status === 'available' && voucher.order_id === null)
        .slice(0, 50)
        .map((voucher) => ({ id: voucher.id })),
    })
  } catch (error) {
    return actionFailure(error)
  }
})

const approveSchema = z.object({
  orderId: z.string().uuid(),
  confirmedReconciled: z.literal(true, {
    message: 'أكّد مطابقة المبلغ ورقم العملية في الكشف أولاً.',
  }),
})

export const approvePaymentOrderFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => approveSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const admin = await requireAdmin({ mfa: true })
      const secrets = getVoucherSecrets()
      if (!secrets) throw new AppError('CONFIGURATION_MISSING', 'أسرار الأكواد غير مضبوطة')

      const body = generateVoucherBody()
      const code = formatVoucherCode(body)
      const codeHash = await hashVoucherCode(secrets.hmacSecret, code)
      const codeEncrypted = await encryptSecret(secrets.encryptionKey, code)

      const { data: result, error } = await admin.supabase.rpc('approve_payment_order', {
        p_order_id: data.orderId,
        p_code_hash: codeHash,
        p_code_encrypted: codeEncrypted,
        p_key_version: secrets.keyVersion,
      })
      if (error) throw toAppError(error)

      return actionSuccess({
        voucherId:
          result && typeof result === 'object' && 'voucher_id' in result
            ? String((result as { voucher_id: unknown }).voucher_id)
            : null,
        code,
      })
    } catch (error) {
      return actionFailure(error)
    }
  })

const rejectSchema = z.object({
  orderId: z.string().uuid(),
  reason: z.string().trim().min(5).max(500),
})

export const rejectPaymentOrderFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => rejectSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const admin = await requireAdmin({ mfa: true })
      const { error } = await admin.supabase.rpc('reject_payment_order', {
        p_order_id: data.orderId,
        p_reason: data.reason,
      })
      if (error) throw toAppError(error)
      return actionSuccess({ ok: true })
    } catch (error) {
      return actionFailure(error)
    }
  })

const reserveSchema = z.object({ orderId: z.string().uuid(), voucherId: z.string().uuid() })

export const reserveCodVoucherFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => reserveSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const admin = await requireAdmin({ mfa: true })
      const { error } = await admin.supabase.rpc('reserve_cod_voucher', {
        p_order_id: data.orderId,
        p_voucher_id: data.voucherId,
      })
      if (error) throw toAppError(error)
      return actionSuccess({ ok: true })
    } catch (error) {
      return actionFailure(error)
    }
  })

export const confirmCodDeliveryFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => approveSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const admin = await requireAdmin({ mfa: true })
      const { error } = await admin.supabase.rpc('confirm_cod_delivery', {
        p_order_id: data.orderId,
      })
      if (error) throw toAppError(error)
      return actionSuccess({ ok: true })
    } catch (error) {
      return actionFailure(error)
    }
  })

const returnSchema = z.object({
  orderId: z.string().uuid(),
  reason: z.string().trim().min(3).max(300),
})

export const confirmCodReturnFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => returnSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const admin = await requireAdmin({ mfa: true })
      const { error } = await admin.supabase.rpc('confirm_cod_return', {
        p_order_id: data.orderId,
        p_reason: data.reason,
      })
      if (error) throw toAppError(error)
      return actionSuccess({ ok: true })
    } catch (error) {
      return actionFailure(error)
    }
  })

const batchSchema = z.object({
  label: z.string().trim().min(2).max(80),
  purpose: z.string().trim().min(2).max(120),
  quantity: z.number().int().min(1).max(200),
  printed: z.boolean().default(false),
})

export const createVoucherBatchFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => batchSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const admin = await requireAdmin({ mfa: true })
      const secrets = getVoucherSecrets()
      if (!secrets) throw new AppError('CONFIGURATION_MISSING', 'أسرار الأكواد غير مضبوطة')

      const { data: batch, error: batchError } = await admin.supabase
        .from('voucher_batches')
        .insert({
          label: data.label,
          purpose: data.purpose,
          quantity: data.quantity,
          created_by: admin.userId,
        })
        .select('id')
        .single()

      if (batchError || !batch) throw toAppError(batchError ?? 'UNKNOWN')

      const codes: string[] = []
      const rows: {
        batch_id: string
        code_hash: string
        code_encrypted: string
        encryption_key_version: string
        status: 'available'
      }[] = []

      for (let index = 0; index < data.quantity; index += 1) {
        const code = formatVoucherCode(generateVoucherBody())
        codes.push(code)
        rows.push({
          batch_id: batch.id,
          code_hash: await hashVoucherCode(secrets.hmacSecret, code),
          code_encrypted: await encryptSecret(secrets.encryptionKey, code),
          encryption_key_version: secrets.keyVersion,
          status: 'available',
        })
      }

      const { error: insertError } = await admin.supabase.from('vouchers').insert(rows)
      if (insertError) throw toAppError(insertError)

      const audit = await admin.supabase.from('admin_audit_logs').insert({
        actor_id: admin.userId,
        action: 'voucher.batch_created',
        entity_table: 'voucher_batches',
        entity_id: batch.id,
        metadata: { quantity: data.quantity, printed: data.printed, purpose: data.purpose },
      })
      if (audit.error) throw toAppError(audit.error)

      return actionSuccess({ batchId: batch.id, codes })
    } catch (error) {
      return actionFailure(error)
    }
  })

export const listVouchersFn = createServerFn({ method: 'GET' })
  .validator((input: unknown) => z.object({ status: z.string().optional() }).parse(input))
  .handler(async ({ data }) => {
    try {
      const admin = await requireAdmin()
      let query = admin.supabase
        .from('vouchers')
        .select(
          'id, status, batch_id, order_id, purchased_by, redeemed_by, redeemed_at, created_at',
        )
        .order('created_at', { ascending: false })
        .limit(200)

      if (data.status) query = query.eq('status', data.status as 'available')

      const [vouchers, batches] = await Promise.all([
        query,
        admin.supabase
          .from('voucher_batches')
          .select('id, label, purpose, quantity, created_at')
          .order('created_at', { ascending: false })
          .limit(50),
      ])

      for (const result of [vouchers, batches]) {
        if (result.error) throw toAppError(result.error)
      }

      return actionSuccess({ vouchers: vouchers.data ?? [], batches: batches.data ?? [] })
    } catch (error) {
      return actionFailure(error)
    }
  })

export const lookupVoucherFn = createServerFn({ method: 'GET' })
  .validator((input: unknown) => z.object({ code: z.string().trim().min(8).max(40) }).parse(input))
  .handler(async ({ data }) => {
    try {
      const admin = await requireAdmin()
      const secrets = getVoucherSecrets()
      if (!secrets) throw new AppError('CONFIGURATION_MISSING', 'أسرار الأكواد غير مضبوطة')

      const codeHash = await hashVoucherCode(secrets.hmacSecret, data.code)
      const { data: voucher, error } = await admin.supabase
        .from('vouchers')
        .select(
          'id, status, batch_id, order_id, purchased_by, redeemed_by, redeemed_at, reserved_at, revoked_at, revoke_reason, created_at',
        )
        .eq('code_hash', codeHash)
        .maybeSingle()

      if (error) throw toAppError(error)
      if (!voucher) return actionSuccess({ found: false as const })

      const userIds = [voucher.purchased_by, voucher.redeemed_by].filter(
        (id): id is string => typeof id === 'string',
      )

      const [batchRes, orderRes, profilesRes] = await Promise.all([
        voucher.batch_id
          ? admin.supabase
              .from('voucher_batches')
              .select('label, purpose')
              .eq('id', voucher.batch_id)
              .maybeSingle()
          : Promise.resolve({ data: null, error: null }),
        voucher.order_id
          ? admin.supabase
              .from('orders')
              .select('reference, payment_method, status')
              .eq('id', voucher.order_id)
              .maybeSingle()
          : Promise.resolve({ data: null, error: null }),
        userIds.length
          ? admin.supabase.from('profiles').select('id, email').in('id', userIds)
          : Promise.resolve({ data: [], error: null }),
      ])

      const emailById = new Map((profilesRes.data ?? []).map((p) => [p.id, p.email]))

      return actionSuccess({
        found: true as const,
        voucher: {
          ...voucher,
          batchLabel: batchRes.data?.label ?? null,
          batchPurpose: batchRes.data?.purpose ?? null,
          orderReference: orderRes.data?.reference ?? null,
          orderMethod: orderRes.data?.payment_method ?? null,
          purchasedByEmail: voucher.purchased_by
            ? (emailById.get(voucher.purchased_by) ?? null)
            : null,
          redeemedByEmail: voucher.redeemed_by
            ? (emailById.get(voucher.redeemed_by) ?? null)
            : null,
        },
      })
    } catch (error) {
      return actionFailure(error)
    }
  })

/** Internal CSV export for COD shipments. The exact Yalidine template must be confirmed with the merchant account before production use. */
export const exportCodCsvFn = createServerFn({ method: 'GET' }).handler(async () => {
  try {
    const admin = await requireAdmin()
    const { data, error } = await admin.supabase
      .from('cod_shipments')
      .select('order_id, full_name, phone, wilaya, commune, delivery_type, address, status')

    if (error) throw toAppError(error)

    const header = [
      'order_id',
      'full_name',
      'phone',
      'wilaya',
      'commune',
      'delivery_type',
      'address',
      'status',
    ]
    const lines = (data ?? []).map((row) =>
      [
        row.order_id,
        row.full_name,
        row.phone,
        row.wilaya,
        row.commune,
        row.delivery_type,
        row.address ?? '',
        row.status,
      ]
        .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
        .join(','),
    )

    return actionSuccess({ csv: [header.join(','), ...lines].join('\n') })
  } catch (error) {
    return actionFailure(error)
  }
})
