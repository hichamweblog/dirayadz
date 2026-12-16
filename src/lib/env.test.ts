import { afterEach, describe, expect, it } from 'vite-plus/test'
import { getSecretKey, getVoucherSecrets } from './env'

describe('env dynamic runtime lookup', () => {
  const prevSecret = process.env.SUPABASE_SECRET_KEY
  const prevHmac = process.env.VOUCHER_HMAC_SECRET
  const prevEnc = process.env.VOUCHER_ENCRYPTION_KEY

  afterEach(() => {
    if (prevSecret === undefined) delete process.env.SUPABASE_SECRET_KEY
    else process.env.SUPABASE_SECRET_KEY = prevSecret
    if (prevHmac === undefined) delete process.env.VOUCHER_HMAC_SECRET
    else process.env.VOUCHER_HMAC_SECRET = prevHmac
    if (prevEnc === undefined) delete process.env.VOUCHER_ENCRYPTION_KEY
    else process.env.VOUCHER_ENCRYPTION_KEY = prevEnc
  })

  it('reads secrets populated at request time and trims accidental whitespace/newlines', () => {
    process.env.SUPABASE_SECRET_KEY = '  sb_secret_test_key\n'
    expect(getSecretKey()).toBe('sb_secret_test_key')

    process.env.SUPABASE_SECRET_KEY = '   \n  '
    expect(getSecretKey()).toBeNull()

    process.env.VOUCHER_HMAC_SECRET = ' hmac-val\r\n'
    process.env.VOUCHER_ENCRYPTION_KEY = ' enc-val '
    expect(getVoucherSecrets()).toEqual({
      hmacSecret: 'hmac-val',
      encryptionKey: 'enc-val',
      keyVersion: expect.any(String),
    })
  })
})
