/**
 * Web Crypto helpers (Workers-compatible): no Bun/Node-only APIs.
 * Voucher codes are verified by HMAC-SHA256 and, when they must be redisplayed
 * or printed, stored encrypted with AES-GCM under a versioned key.
 */
const VOUCHER_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const CODE_BODY_LENGTH = 12

const encoder = new TextEncoder()

function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary)
}

export function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
  return bytes
}

export async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(value))
  return toHex(digest)
}

export async function hmacSha256Hex(secret: string, value: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(value))
  return toHex(signature)
}

async function deriveAesKey(secret: string): Promise<CryptoKey> {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(secret))
  return crypto.subtle.importKey('raw', digest, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt'])
}

/** Output format: base64(iv) . base64(ciphertext) */
export async function encryptSecret(secret: string, plaintext: string): Promise<string> {
  const key = await deriveAesKey(secret)
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    encoder.encode(plaintext),
  )
  return `${bytesToBase64(iv)}.${bytesToBase64(new Uint8Array(ciphertext))}`
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const buffer = new ArrayBuffer(bytes.byteLength)
  new Uint8Array(buffer).set(bytes)
  return buffer
}

export async function decryptSecret(secret: string, payload: string): Promise<string> {
  const [ivPart, dataPart] = payload.split('.')
  if (!ivPart || !dataPart) throw new Error('INVALID_CIPHERTEXT')
  const key = await deriveAesKey(secret)
  const plaintext = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(base64ToBytes(ivPart)) },
    key,
    toArrayBuffer(base64ToBytes(dataPart)),
  )
  return new TextDecoder().decode(plaintext)
}

/** Generates an unambiguous 12-symbol body: `XXXX-XXXX-XXXX`. */
export function generateVoucherBody(): string {
  const random = crypto.getRandomValues(new Uint8Array(CODE_BODY_LENGTH))
  const chars = Array.from(random, (byte) => VOUCHER_ALPHABET[byte % VOUCHER_ALPHABET.length])
  return [chars.slice(0, 4).join(''), chars.slice(4, 8).join(''), chars.slice(8, 12).join('')].join(
    '-',
  )
}

export function formatVoucherCode(body: string): string {
  return `DRY-${body.toUpperCase()}`
}

/** Normalizes student input before hashing (spaces, dashes, Arabic-Indic digits). */
export function normalizeVoucherInput(input: string): string {
  const western = input
    .replace(/[\u0660-\u0669]/g, (d) => String.fromCharCode(d.charCodeAt(0) - 0x0660 + 48))
    .replace(/[\u06f0-\u06f9]/g, (d) => String.fromCharCode(d.charCodeAt(0) - 0x06f0 + 48))
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')

  const withoutPrefix =
    western.startsWith('DRY') && western.length > 12 ? western.slice(3) : western
  if (withoutPrefix.length !== CODE_BODY_LENGTH) return western
  return `DRY${withoutPrefix}`
}

export async function hashVoucherCode(secret: string, input: string): Promise<string> {
  return hmacSha256Hex(secret, normalizeVoucherInput(input))
}

export async function hashIp(ip: string): Promise<string> {
  return sha256Hex(`diraya-ip:${ip}`)
}
