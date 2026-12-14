import { describe, expect, it } from 'vite-plus/test'
import {
  detectReceiptMime,
  evaluateTimestampFlags,
  inspectReceiptBytes,
  normalizeTransactionRef,
} from './receipt'

function padBytes(prefix: number[], extraText = '', totalSize = 1400): Uint8Array {
  const bytes = new Uint8Array(totalSize)
  bytes.set(prefix, 0)
  const encoded = new TextEncoder().encode(extraText)
  bytes.set(encoded, prefix.length)
  return bytes
}

describe('receipt anti-fraud inspection', () => {
  it('normalizes transaction references uniformly', () => {
    expect(normalizeTransactionRef('  ab-123 45/6  ')).toBe('AB123456')
    expect(normalizeTransactionRef('   ')).toBeNull()
    expect(normalizeTransactionRef(null)).toBeNull()
  })

  it('detects magic bytes and rejects disguised non-image/non-pdf files', async () => {
    const fakeHtml = new TextEncoder().encode('<html><script>alert(1)</script></html>'.repeat(40))
    expect(detectReceiptMime(fakeHtml)).toBeNull()
    expect(await inspectReceiptBytes(fakeHtml)).toEqual({ ok: false, reason: 'invalid_magic' })

    const tinyPng = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0])
    expect(await inspectReceiptBytes(tinyPng)).toEqual({ ok: false, reason: 'invalid_size' })
  })

  it('flags editing software traces and modified PDFs', async () => {
    const editedPdf = padBytes(
      [0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37, 0x0a],
      '/Producer (Canva) /CreationDate (D:20261214080000) /ModDate (D:20261214081500)',
    )
    const result = await inspectReceiptBytes(editedPdf)
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.meta.detectedMime).toBe('application/pdf')
      expect(result.sha256).toHaveLength(64)
      expect(result.flags).toContain('edited_software:canva')
      expect(result.flags).toContain('pdf_modified_after_creation')
    }
  })

  it('accepts clean JPEG receipts without spurious flags', async () => {
    const cleanJpeg = padBytes([0xff, 0xd8, 0xff, 0xe0], 'JFIF')
    const result = await inspectReceiptBytes(cleanJpeg)
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.meta.detectedMime).toBe('image/jpeg')
      expect(result.flags).toEqual([])
    }
  })

  it('evaluates future and stale transaction timestamps', () => {
    const now = new Date('2026-12-14T10:00:00Z')
    expect(
      evaluateTimestampFlags('baridimob', '2026-12-14T11:30:00Z', '2026-12-14T09:00:00Z', now),
    ).toContain('tx_in_future')
    expect(
      evaluateTimestampFlags('ccp', '2026-12-01T09:00:00Z', '2026-12-14T09:00:00Z', now),
    ).toContain('tx_before_order')
    expect(evaluateTimestampFlags('baridimob', undefined, '2026-12-14T09:00:00Z', now)).toEqual([
      'tx_missing',
    ])
  })
})
