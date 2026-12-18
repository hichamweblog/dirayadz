import { describe, expect, it } from 'vite-plus/test'
import {
  applySecurityHeaders,
  buildCsp,
  createCspNonce,
  STATIC_SECURITY_HEADERS,
  shouldSendHsts,
} from './headers'

function scriptSrc(csp: string): string {
  return csp.split('; ').find((part) => part.startsWith('script-src ')) ?? ''
}
function directive(csp: string, name: string): string {
  return csp.split('; ').find((part) => part.startsWith(`${name} `)) ?? ''
}

describe('buildCsp', () => {
  it('requires a nonce instead of falling back to unsafe-inline', () => {
    expect(() => buildCsp({ nonce: '  ' })).toThrow('CSP_NONCE_REQUIRED')
  })

  it('keeps script-src to self + nonce only', () => {
    const csp = buildCsp({ nonce: 'abc123', supabaseOrigin: 'https://proj.supabase.co' })
    expect(scriptSrc(csp)).toBe("script-src 'self' 'nonce-abc123'")
    expect(scriptSrc(csp)).not.toContain('unsafe-eval')
    expect(directive(csp, 'style-src')).toContain("'nonce-abc123'")
    expect(csp).toContain("default-src 'self'")
    expect(csp).toContain("object-src 'none'")
    expect(csp).toContain("frame-ancestors 'none'")
    expect(csp).toContain("base-uri 'self'")
    expect(csp).toContain("form-action 'self'")
  })

  it('pins network sources to the project origin and the font hosts', () => {
    const csp = buildCsp({ nonce: 'n', supabaseOrigin: 'https://proj.supabase.co' })
    expect(directive(csp, 'connect-src')).toBe("connect-src 'self' https://proj.supabase.co")
    expect(directive(csp, 'img-src')).toBe("img-src 'self' data: https://proj.supabase.co")
    expect(directive(csp, 'font-src')).toContain('https://fonts.gstatic.com')
    expect(directive(csp, 'style-src')).toContain('https://fonts.googleapis.com')
    expect(directive(csp, 'frame-src')).toBe(
      'frame-src https://www.youtube-nocookie.com https://player.vimeo.com',
    )
    expect(directive(csp, 'worker-src')).toBe("worker-src 'self'")
  })

  it('does not open the policy when the project origin is unknown', () => {
    const csp = buildCsp({ nonce: 'n', supabaseOrigin: null })
    expect(directive(csp, 'connect-src')).toBe("connect-src 'self'")
    expect(directive(csp, 'img-src')).toBe("img-src 'self' data:")
  })
})

describe('createCspNonce', () => {
  it('is url-safe and derived from the injected randomness', () => {
    const nonce = createCspNonce({
      getRandomValues: (bytes) => {
        for (let index = 0; index < bytes.length; index += 1) bytes[index] = index * 16
        return bytes
      },
    })
    expect(nonce).toMatch(/^[A-Za-z0-9_-]+$/)
    expect(nonce).toHaveLength(22)
  })

  it('fails closed when a cryptographically secure random source is unavailable', () => {
    expect(() => createCspNonce({} as never)).toThrow('SECURE_RANDOM_UNAVAILABLE')
  })

  it('differs between calls when real randomness is available', () => {
    const first = createCspNonce()
    const second = createCspNonce()
    expect(first).not.toBe(second)
  })
})

describe('shouldSendHsts', () => {
  it('is sent only on a custom host', () => {
    expect(shouldSendHsts('diraya.dz')).toBe(true)
    expect(shouldSendHsts('www.diraya.dz')).toBe(true)
    expect(shouldSendHsts('diraya.example.workers.dev')).toBe(false)
    expect(shouldSendHsts('localhost:3000')).toBe(false)
    expect(shouldSendHsts(null)).toBe(false)
  })
})

describe('applySecurityHeaders', () => {
  it('adds the security headers and the enforcing CSP', () => {
    const headers = applySecurityHeaders(new Headers(), {
      nonce: 'n1',
      host: 'diraya.dz',
      supabaseOrigin: 'https://proj.supabase.co',
    })
    for (const [name, value] of Object.entries(STATIC_SECURITY_HEADERS)) {
      expect(headers.get(name)).toBe(value)
    }
    expect(headers.get('Content-Security-Policy')).toContain("'nonce-n1'")
    expect(headers.get('Content-Security-Policy-Report-Only')).toBeNull()
    expect(headers.get('Strict-Transport-Security')).toContain('max-age=')
  })

  it('switches to report-only so dev HMR keeps working', () => {
    const headers = applySecurityHeaders(new Headers(), { nonce: 'n2', reportOnly: true })
    expect(headers.get('Content-Security-Policy')).toBeNull()
    expect(headers.get('Content-Security-Policy-Report-Only')).toContain("'nonce-n2'")
  })

  it('never sets HSTS on the workers.dev preview host', () => {
    const headers = applySecurityHeaders(new Headers(), { nonce: 'n3', host: 'a.workers.dev' })
    expect(headers.get('Strict-Transport-Security')).toBeNull()
  })
})
