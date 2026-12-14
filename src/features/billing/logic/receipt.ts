export const MAX_RECEIPT_BYTES = 8 * 1024 * 1024
export const MIN_RECEIPT_BYTES = 1024

export type DetectedReceiptMime =
  | 'application/pdf'
  | 'image/jpeg'
  | 'image/png'
  | 'image/webp'
  | 'image/heic'

export type ReceiptMetadata = {
  detectedMime: DetectedReceiptMime
  bytes: number
  pdfProducer?: string
  pdfCreator?: string
  pdfCreationDate?: string
  pdfModDate?: string
  editorMatch?: string
}

export type ReceiptInspection =
  | { ok: true; sha256: string; meta: ReceiptMetadata; flags: string[] }
  | { ok: false; reason: 'invalid_size' | 'invalid_magic' }

const EDITOR_TOKENS = [
  'photoshop',
  'canva',
  'gimp',
  'picsart',
  'pixellab',
  'snapseed',
  'lightroom',
  'ilovepdf',
  'smallpdf',
  'pdf24',
  'sejda',
  'foxit',
  'libreoffice',
  'microsoft word',
  'figma',
  'inkscape',
  'krita',
  'paint.net',
] as const

const SYNTHETIC_PDF_TOKENS = ['chromium', 'skia', 'puppeteer', 'playwright', 'wkhtmltopdf'] as const

export type PaymentInfo = {
  baridimobRip: string
  ccpAccount: string
  ccpKey: string
  ccpHolderName: string
  ccpWilaya: string
  baridimobPhone: string
  instructionsAr: string
}

export function normalizeTransactionRef(value: string | null | undefined): string | null {
  if (!value) return null
  const normalized = value
    .trim()
    .replace(/[\s\-_/.]+/g, '')
    .toUpperCase()
  return normalized.length > 0 ? normalized : null
}

export function detectReceiptMime(bytes: Uint8Array): DetectedReceiptMime | null {
  if (bytes.length < 12) return null

  // PDF: %PDF-
  if (
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  ) {
    return 'application/pdf'
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png'
  }

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg'
  }

  // WebP: RIFF....WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp'
  }

  // HEIC / HEIF: ....ftyp(heic|heix|hevc|mif1|msf1)
  if (bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) {
    const brand = String.fromCharCode(bytes[8] ?? 0, bytes[9] ?? 0, bytes[10] ?? 0, bytes[11] ?? 0)
    if (['heic', 'heix', 'hevc', 'hevx', 'mif1', 'msf1'].includes(brand)) {
      return 'image/heic'
    }
  }

  return null
}

function decodeMetadataSample(bytes: Uint8Array): string {
  const decoder = new TextDecoder('latin1')
  if (bytes.length <= 131072) return decoder.decode(bytes)
  const head = decoder.decode(bytes.subarray(0, 65536))
  const tail = decoder.decode(bytes.subarray(bytes.length - 65536))
  return `${head}\n${tail}`
}

function matchPdfField(sample: string, field: string): string | undefined {
  const escaped = field.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const match = sample.match(new RegExp(`/${escaped}\\s*\\(([^)]{1,160})\\)`))
  return match?.[1]?.replace(/[^\x20-\x7e]/g, '').trim() || undefined
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes.byteLength)
  copy.set(bytes)
  const digest = await crypto.subtle.digest('SHA-256', copy.buffer)
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

export async function inspectReceiptBytes(bytes: Uint8Array): Promise<ReceiptInspection> {
  if (bytes.byteLength < MIN_RECEIPT_BYTES || bytes.byteLength > MAX_RECEIPT_BYTES) {
    return { ok: false, reason: 'invalid_size' }
  }

  const detectedMime = detectReceiptMime(bytes)
  if (!detectedMime) {
    return { ok: false, reason: 'invalid_magic' }
  }

  const sha256 = await sha256Hex(bytes)
  const sample = decodeMetadataSample(bytes)
  const sampleLower = sample.toLowerCase()
  const flags: string[] = []
  const meta: ReceiptMetadata = { detectedMime, bytes: bytes.byteLength }

  const editorMatch = EDITOR_TOKENS.find((token) => sampleLower.includes(token))
  if (editorMatch) {
    meta.editorMatch = editorMatch
    flags.push(`edited_software:${editorMatch}`)
  }

  if (detectedMime === 'application/pdf') {
    meta.pdfProducer = matchPdfField(sample, 'Producer')
    meta.pdfCreator = matchPdfField(sample, 'Creator')
    meta.pdfCreationDate = matchPdfField(sample, 'CreationDate')
    meta.pdfModDate = matchPdfField(sample, 'ModDate')

    if (meta.pdfCreationDate && meta.pdfModDate && meta.pdfCreationDate !== meta.pdfModDate) {
      flags.push('pdf_modified_after_creation')
    }

    const producerCombined = `${meta.pdfProducer ?? ''} ${meta.pdfCreator ?? ''}`.toLowerCase()
    if (SYNTHETIC_PDF_TOKENS.some((token) => producerCombined.includes(token))) {
      flags.push('pdf_synthetic_render')
    }
  }

  return { ok: true, sha256, meta, flags }
}

export function evaluateTimestampFlags(
  method: 'ccp' | 'baridimob',
  transactionAtIso: string | undefined,
  orderCreatedAtIso: string,
  now: Date = new Date(),
): string[] {
  const flags: string[] = []
  if (!transactionAtIso) {
    if (method === 'baridimob') flags.push('tx_missing')
    return flags
  }
  const txMs = Date.parse(transactionAtIso)
  const createdMs = Date.parse(orderCreatedAtIso)
  if (Number.isNaN(txMs)) return flags

  if (txMs > now.getTime() + 15 * 60 * 1000) {
    flags.push('tx_in_future')
  }
  if (!Number.isNaN(createdMs) && txMs < createdMs - 7 * 24 * 60 * 60 * 1000) {
    flags.push('tx_before_order')
  }
  return flags
}

export function formatFraudFlagAr(flag: string): { label: string; severity: 'high' | 'medium' } {
  if (flag.startsWith('edited_software:')) {
    const tool = flag.slice('edited_software:'.length)
    return { label: `رُصد أثر برنامج تعديل (${tool})`, severity: 'high' }
  }
  switch (flag) {
    case 'pdf_modified_after_creation':
      return { label: 'ملف PDF معدّل بعد تاريخ إنشائه', severity: 'high' }
    case 'pdf_synthetic_render':
      return { label: 'PDF مولّد عبر متصفح/محرر — قارنه بكشف بريدي موب', severity: 'medium' }
    case 'tx_in_future':
      return { label: 'توقيت العملية المدخل في المستقبل', severity: 'high' }
    case 'tx_before_order':
      return { label: 'تاريخ العملية أقدم من الطلب بأكثر من 7 أيام', severity: 'medium' }
    case 'tx_missing':
      return { label: 'لم يُدخل الطالب توقيت عملية BaridiMob', severity: 'medium' }
    case 'unverified_direct_rpc':
      return { label: 'إرسال خارج مسار التحقق الكامل (يتطلب تدقيقاً دقيقاً)', severity: 'high' }
    default:
      return { label: flag, severity: 'medium' }
  }
}
