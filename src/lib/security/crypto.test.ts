import { describe, expect, it } from 'vite-plus/test'
import {
  decryptSecret,
  encryptSecret,
  formatVoucherCode,
  hashVoucherCode,
  normalizeVoucherInput,
} from './crypto'

describe('voucher crypto', () => {
  it('normalizes lowercase, spaces, dashes, and Arabic-Indic digits', () => {
    expect(normalizeVoucherInput('dry-abcd-2345-efgh')).toBe('DRYABCD2345EFGH')
    expect(normalizeVoucherInput('  abcd ٢٣٤٥ efgh  ')).toBe('DRYABCD2345EFGH')
  })

  it('produces identical HMAC hashes for formatted and normalized inputs', async () => {
    const formatted = formatVoucherCode('ABCD-2345-EFGH')
    const h1 = await hashVoucherCode('test-hmac-secret-32-bytes-minimum', formatted)
    const h2 = await hashVoucherCode('test-hmac-secret-32-bytes-minimum', 'abcd ٢٣٤٥ efgh')
    expect(h1).toBe(h2)
    expect(h1).toHaveLength(64)
  })

  it('encrypts and decrypts voucher plaintext with AES-GCM', async () => {
    const secret = 'test-encryption-key-material-32-bytes'
    const code = 'DRY-ABCD-2345-EFGH'
    const cipher = await encryptSecret(secret, code)
    expect(cipher).not.toContain('ABCD')
    expect(await decryptSecret(secret, cipher)).toBe(code)
  })
})
