import { AsyncLocalStorage } from 'node:async_hooks'
import { createStartHandler, defaultStreamHandler } from '@tanstack/react-start/server'
import { createServerEntry } from '@tanstack/react-start/server-entry'
import { applySecurityHeaders, createCspNonce } from '#/lib/security/headers'
import { setNonceStore } from '#/lib/security/nonce-context'

const nonceStorage = new AsyncLocalStorage<string>()
setNonceStore({ get: () => nonceStorage.getStore() })

const isDev = process.env.NODE_ENV !== 'production'

const handle = createStartHandler(defaultStreamHandler)

/**
 * HTML ودوال الخادم قد تحمل بيانات الجلسة: no-store + رؤوس الأمان (SEC-06).
 * الأصول الساكنة تُدار رؤوسها في public/_headers.
 */
export default createServerEntry({
  async fetch(request, options) {
    const nonce = createCspNonce()
    const response = await nonceStorage.run(nonce, () => handle(request, options))
    const result = new Response(response.body, response)
    result.headers.set('Cache-Control', 'private, no-store')
    applySecurityHeaders(result.headers, {
      nonce,
      host: request.headers.get('host'),
      reportOnly: isDev,
    })
    return result
  },
})
