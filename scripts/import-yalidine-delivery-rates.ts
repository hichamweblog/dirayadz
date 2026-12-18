import { createClient } from '@supabase/supabase-js'
import { z } from 'zod'
import {
  getYalidineRetryDelayMs,
  parseYalidineFeeResponse,
} from '../src/features/billing/logic/delivery-rates'
import type { Database } from '../src/lib/supabase/database.types'

const API_BASE = 'https://api.yalidine.app/v1/'
const ORIGIN_WILAYA_ID = 13
const EXPECTED_WILAYA_COUNT = 58
const MAX_RETRIES = 5
const REQUEST_DELAY_MS = 2_500
const requestHeaders = {
  Accept: 'application/json',
  'X-API-ID': process.env.YALIDINE_API_ID ?? '',
  'X-API-TOKEN': process.env.YALIDINE_API_TOKEN ?? '',
}

const wilayaSchema = z.object({
  id: z.number().int().min(1).max(EXPECTED_WILAYA_COUNT),
  name: z.string().trim().min(1),
})

function collection(payload: unknown, key: string): unknown[] {
  if (Array.isArray(payload)) return payload
  if (payload && typeof payload === 'object') {
    const record = payload as Record<string, unknown>
    for (const candidate of [record[key], record.data, record.results]) {
      if (Array.isArray(candidate)) return candidate
    }
  }
  throw new Error(`Yalidine returned an unexpected ${key} response`)
}

async function requestJson(path: string): Promise<unknown> {
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
    const response = await fetch(new URL(path, API_BASE), {
      headers: requestHeaders,
      signal: AbortSignal.timeout(20_000),
    })
    if (response.ok) return response.json()
    if (attempt === MAX_RETRIES || (response.status !== 429 && response.status < 500)) {
      throw new Error(`Yalidine request failed with HTTP ${response.status}: ${path}`)
    }
    await new Promise((resolve) =>
      setTimeout(resolve, getYalidineRetryDelayMs(response.headers.get('Retry-After'), attempt)),
    )
  }
  throw new Error('Yalidine request retry limit reached')
}

async function loadSnapshot() {
  const wilayas = collection(await requestJson('wilayas/'), 'wilayas').map((row) =>
    wilayaSchema.parse(row),
  )
  const wilayaIds = new Set(wilayas.map((wilaya) => wilaya.id))
  const origin = wilayas.find((wilaya) => wilaya.id === ORIGIN_WILAYA_ID)
  if (
    wilayas.length !== EXPECTED_WILAYA_COUNT ||
    wilayaIds.size !== EXPECTED_WILAYA_COUNT ||
    !origin ||
    origin.name.toLowerCase() !== 'tlemcen'
  ) {
    throw new Error('Yalidine wilaya catalogue does not match the expected 58-wilaya snapshot')
  }

  const rows: ReturnType<typeof parseYalidineFeeResponse> = []
  for (const wilaya of wilayas) {
    const feePayload = await requestJson(
      `fees/?from_wilaya_id=${ORIGIN_WILAYA_ID}&to_wilaya_id=${wilaya.id}`,
    )
    const rates = parseYalidineFeeResponse(wilaya.id, feePayload)
    if (rates.some((rate) => rate.toWilayaName !== wilaya.name)) {
      throw new Error(`Yalidine fee response names do not match wilaya ${wilaya.id}`)
    }
    rows.push(...rates)
    await new Promise((resolve) => setTimeout(resolve, REQUEST_DELAY_MS))
  }
  if (
    new Set(rows.map((row) => row.toWilayaId)).size !== EXPECTED_WILAYA_COUNT ||
    rows.length < EXPECTED_WILAYA_COUNT
  ) {
    throw new Error('Yalidine tariff snapshot is missing destination wilayas')
  }
  return { wilayas, rows }
}

async function main() {
  if (!requestHeaders['X-API-ID'] || !requestHeaders['X-API-TOKEN']) {
    throw new Error('YALIDINE_API_ID and YALIDINE_API_TOKEN are required')
  }
  const unknownArgs = process.argv.slice(2).filter((arg) => arg !== '--apply')
  if (unknownArgs.length)
    throw new Error('Usage: bun scripts/import-yalidine-delivery-rates.ts [--apply]')

  const snapshot = await loadSnapshot()
  console.log(
    `Validated ${snapshot.rows.length} commune tariffs across ${EXPECTED_WILAYA_COUNT} wilayas from Tlemcen.`,
  )
  if (!process.argv.includes('--apply')) {
    console.log('Dry run only. Re-run with --apply to replace the stored tariff snapshot.')
    return
  }

  const url = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL
  const secret = process.env.SUPABASE_SECRET_KEY
  if (!url || !secret)
    throw new Error('SUPABASE_URL and SUPABASE_SECRET_KEY are required with --apply')
  const supabase = createClient<Database>(url, secret, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data, error } = await supabase.rpc('replace_yalidine_delivery_rates', {
    p_wilayas: snapshot.wilayas.map((wilaya) => ({
      wilaya_id: wilaya.id,
      wilaya_name: wilaya.name,
    })),
    p_rows: snapshot.rows.map((row) => ({
      to_wilaya_id: row.toWilayaId,
      to_wilaya_name: row.toWilayaName,
      commune_id: row.communeId,
      commune_name: row.communeName,
      express_home_dzd: row.expressHomeDzd,
      express_desk_dzd: row.expressDeskDzd,
    })),
  })
  if (error)
    throw new Error(`Supabase tariff import failed (${error.code ?? 'unknown'}): ${error.message}`)
  if (data !== snapshot.rows.length) {
    throw new Error(`Supabase stored ${data} tariffs; expected ${snapshot.rows.length}`)
  }
  console.log(`Stored ${data} commune tariffs.`)
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'Yalidine tariff import failed')
  process.exitCode = 1
})
