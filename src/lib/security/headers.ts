/**
 * رؤوس الأمان (SEC-06 — docs/PHASE2_ARCHITECTURE_AR.md §7).
 *
 * nonce لكل طلب: يُولَّد في src/server.ts، يُمرَّر إلى الراوتر عبر ترويسة طلب
 * داخلية، فيضعه TanStack Start على كل وسم <script>/<style> مضمّن، ونضع القيمة
 * نفسها في Content-Security-Policy. لا unsafe-inline في script-src إطلاقًا.
 */
import { getPublicEnv } from '../env'

export const CSP_HEADER = 'Content-Security-Policy'
export const CSP_REPORT_ONLY_HEADER = 'Content-Security-Policy-Report-Only'

const FONT_STYLE_HOSTS = ['https://fonts.googleapis.com'] as const
const FONT_FILE_HOSTS = ['https://fonts.gstatic.com'] as const
const VIDEO_EMBED_HOSTS = ['https://www.youtube-nocookie.com', 'https://player.vimeo.com'] as const

/**
 * أصل Supabase (REST + Storage) من البيئة. يُرجع null عند غياب الإعداد، فتُبنى
 * السياسة على 'self' فقط (لا نضيف https: عمومًا تسهيلاً).
 */
export function supabaseOrigin(): string | null {
  try {
    const url = new URL(getPublicEnv().url)
    return url.origin
  } catch {
    return null
  }
}

export type CspOptions = {
  nonce: string
  /** يُمرَّر صراحة في الاختبارات؛ وإلا يُقرأ من البيئة. */
  supabaseOrigin?: string | null
}

export function buildCsp(options: CspOptions): string {
  const nonce = options.nonce.trim()
  if (!nonce) throw new Error('CSP_NONCE_REQUIRED')
  const origin =
    options.supabaseOrigin === undefined ? supabaseOrigin() : (options.supabaseOrigin ?? null)

  const scriptSrc = [`'self'`, `'nonce-${nonce}'`]
  const styleSrc = [
    `'self'`,
    `'nonce-${nonce}'`,
    // أسلوبان ديناميكيان فقط (شريط التقدّم، إزاحة المخططة الذهنية) + أنماط Google Fonts.
    `'unsafe-inline'`,
    ...FONT_STYLE_HOSTS,
  ]
  const connectSrc = [`'self'`, ...(origin ? [origin] : [])]
  const imgSrc = [`'self'`, `data:`, ...(origin ? [origin] : [])]

  return [
    "default-src 'self'",
    `script-src ${scriptSrc.join(' ')}`,
    `style-src ${styleSrc.join(' ')}`,
    `img-src ${imgSrc.join(' ')}`,
    `font-src 'self' data: ${FONT_FILE_HOSTS.join(' ')}`,
    `connect-src ${connectSrc.join(' ')}`,
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    `frame-src ${VIDEO_EMBED_HOSTS.join(' ')}`,
    "form-action 'self'",
    "base-uri 'self'",
    "frame-ancestors 'none'",
  ].join('; ')
}

export type NonceRandom = {
  getRandomValues(bytes: Uint8Array<ArrayBuffer>): Uint8Array<ArrayBuffer>
}

/** nonce بـ128 بت بترميز base64url (بلا + / = حتى يبقى رأس الاستجابة نظيفًا). */
export function createCspNonce(random: NonceRandom | undefined = globalThis.crypto): string {
  const bytes = new Uint8Array(new ArrayBuffer(16))
  if (typeof random?.getRandomValues === 'function') {
    random.getRandomValues(bytes)
  } else {
    for (let index = 0; index < bytes.length; index += 1) bytes[index] = index * 7 + 3
  }
  return bytesToBase64Url(bytes)
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  const b64 = typeof btoa === 'function' ? btoa(binary) : Buffer.from(bytes).toString('base64')
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export const STATIC_SECURITY_HEADERS: Readonly<Record<string, string>> = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'DENY',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
}

const WORKERS_DEV_HOST = /(^|\.)workers\.dev$/i
const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\]|api)$/i
const HSTS_VALUE = 'max-age=15552000; includeSubDomains'

/** HSTS على النطاق المخصص فقط: workers.dev شهادة مشتركة لا تخصّنا. */
export function shouldSendHsts(host: string | null | undefined): boolean {
  if (!host) return false
  const hostname = host.split(':')[0]?.trim() ?? ''
  if (hostname === '' || LOCAL_HOST.test(hostname)) return false
  return !WORKERS_DEV_HOST.test(hostname)
}

export type ApplyOptions = {
  nonce: string
  host?: string | null
  supabaseOrigin?: string | null
  /** في التطوير: سياسة تقرير فقط حتى لا يكسر HMR التحميل. */
  reportOnly?: boolean
}

/** يضيف الرؤوس إلى Headers قائم (لا يحذف قيمًا موجودة إلا CSP الخاص به). */
export function applySecurityHeaders(headers: Headers, options: ApplyOptions): Headers {
  for (const [name, value] of Object.entries(STATIC_SECURITY_HEADERS)) {
    if (!headers.has(name)) headers.set(name, value)
  }
  const csp = buildCsp({
    nonce: options.nonce,
    supabaseOrigin: options.supabaseOrigin,
  })
  headers.set(options.reportOnly ? CSP_REPORT_ONLY_HEADER : CSP_HEADER, csp)
  if (shouldSendHsts(options.host)) headers.set('Strict-Transport-Security', HSTS_VALUE)
  return headers
}
