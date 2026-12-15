import { createStartHandler, defaultStreamHandler } from '@tanstack/react-start/server'
import { createServerEntry } from '@tanstack/react-start/server-entry'

// Static assets are handled upstream. HTML and server functions can carry session data.
const handle = createStartHandler(defaultStreamHandler)
export default createServerEntry({
  async fetch(request, options) {
    const response = await handle(request, options)
    const result = new Response(response.body, response)
    result.headers.set('Cache-Control', 'private, no-store')
    return result
  },
})
