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
import { bankApproval, csvCell, deliveryConfirmation } from '../logic/order-actions'
import { bounds, orderFilters } from '../logic/queues'
import { requireAdmin } from './guard'

export const listOrdersFn = createServerFn({ method: 'GET' })
  .validator((input: unknown) => orderFilters.parse(input))
  .handler(async ({ data }) => {
    try {
      const admin = await requireAdmin({ orders: true })
      let query = admin.supabase
        .from('orders')
        .select(
          'id, reference, user_id, payment_method, status, amount_dzd, delivery_fee_dzd, created_at, rejection_reason, season_id',
          { count: 'exact' },
        )
        .order('created_at', { ascending: false })
        .order('id')
      if (data.status) query = query.eq('status', data.status)
      if (data.method) query = query.eq('payment_method', data.method)
      if (data.query) query = query.ilike('reference', `%${data.query}%`)
      const orders = await query.range(...bounds(data.page))
      if (orders.error) throw toAppError(orders.error)
      const orderIds = orders.data.map((o) => o.id)
      const userIds = [...new Set(orders.data.map((o) => o.user_id))]
      const [submissions, shipments, vouchers, profiles, available, seasons] = await Promise.all([
        admin.supabase
          .from('ccp_submissions')
          .select(
            'order_id, receipt_mime, receipt_sha256, receipt_bytes, transaction_ref, transaction_at, fraud_flags, server_verified_at, submitted_at',
          )
          .in('order_id', orderIds),
        admin.supabase
          .from('cod_shipments')
          .select('order_id, full_name, phone, wilaya, commune, delivery_type, status')
          .in('order_id', orderIds),
        admin.supabase.rpc('order_voucher_inventory', {}).in('order_id', orderIds),
        admin.supabase.from('profiles').select('id, email').in('id', userIds),
        admin.supabase
          .rpc('order_voucher_inventory', {})
          .is('order_id', null)
          .eq('status', 'available')
          .limit(50),
        admin.supabase
          .from('seasons')
          .select('id,name_ar')
          .in('id', [...new Set(orders.data.map((o) => o.season_id))]),
      ])

      for (const result of [submissions, shipments, vouchers, profiles, available, seasons]) {
        if (result.error) throw toAppError(result.error)
      }

      const profileById = new Map((profiles.data ?? []).map((profile) => [profile.id, profile]))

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

      return actionSuccess({
        total: orders.count ?? 0,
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
            season: seasons.data?.find((s) => s.id === order.season_id)?.name_ar,
            userRejectedCount,
            receipt: submission ? { ...submission, effectiveFlags } : null,
            shipment: shipments.data?.find((item) => item.order_id === order.id) ?? null,
            voucherStatus:
              vouchers.data?.find((item) => item.order_id === order.id)?.status ?? null,
          }
        }),
        availablePrintedVouchers: (available.data ?? []).map((voucher) => ({ id: voucher.id })),
      })
    } catch (error) {
      return actionFailure(error)
    }
  })

export const openReceiptFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => z.object({ orderId: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    try {
      const admin = await requireAdmin({ orders: true })
      const receipt = await admin.supabase
        .from('ccp_submissions')
        .select('receipt_path')
        .eq('order_id', data.orderId)
        .single()
      if (receipt.error) throw toAppError(receipt.error)
      const signed = await admin.supabase.storage
        .from('payment-receipts')
        .createSignedUrl(receipt.data.receipt_path, 120)
      if (signed.error) throw toAppError(signed.error)
      return actionSuccess({ url: signed.data.signedUrl })
    } catch (error) {
      return actionFailure(error)
    }
  })

export const approvePaymentOrderFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => bankApproval.parse(input))
  .handler(async ({ data }) => {
    try {
      const admin = await requireAdmin({ orders: true })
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
      const admin = await requireAdmin({ orders: true })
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
      const admin = await requireAdmin({ orders: true })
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
  .validator((input: unknown) => deliveryConfirmation.parse(input))
  .handler(async ({ data }) => {
    try {
      const admin = await requireAdmin({ orders: true })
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
      const admin = await requireAdmin({ orders: true })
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

      const codes: string[] = []
      const rows: {
        code_hash: string
        code_encrypted: string
        encryption_key_version: string
        status: 'available'
      }[] = []

      for (let index = 0; index < data.quantity; index += 1) {
        const code = formatVoucherCode(generateVoucherBody())
        codes.push(code)
        rows.push({
          code_hash: await hashVoucherCode(secrets.hmacSecret, code),
          code_encrypted: await encryptSecret(secrets.encryptionKey, code),
          encryption_key_version: secrets.keyVersion,
          status: 'available',
        })
      }

      const { data: batch, error: insertError } = await admin.supabase.rpc('create_voucher_batch', {
        p_label: data.label,
        p_purpose: data.purpose,
        p_printed: data.printed,
        p_vouchers: rows,
      })
      if (insertError) throw toAppError(insertError)
      return actionSuccess({
        batchId: z.object({ batch_id: z.string().uuid() }).parse(batch).batch_id,
        codes,
      })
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
export const exportCodCsvFn = createServerFn({ method: 'POST' }).handler(async () => {
  try {
    const admin = await requireAdmin({ orders: true })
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
        .map(csvCell)
        .join(','),
    )

    const audit = await admin.supabase.from('admin_audit_logs').insert({
      actor_id: admin.userId,
      action: 'cod.csv_exported',
      entity_table: 'cod_shipments',
      metadata: { rows: lines.length },
    })
    if (audit.error) throw toAppError(audit.error)
    return actionSuccess({ csv: [header.join(','), ...lines].join('\n') })
  } catch (error) {
    return actionFailure(error)
  }
})
