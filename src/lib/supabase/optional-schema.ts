/**
 * Returns true strictly for Postgres/PostgREST missing-table or missing-column
 * errors so the app can run read-compatibly before an additive migration is pushed.
 * Permission, auth, network, and constraint errors are never swallowed.
 */
export function isMissingSchemaResource(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false
  const code = 'code' in error && typeof error.code === 'string' ? error.code : ''
  if (code === '42P01' || code === '42703' || code === 'PGRST204' || code === 'PGRST205') {
    return true
  }
  const msg = 'message' in error && typeof error.message === 'string' ? error.message : ''
  return (
    msg.includes('Could not find the table') ||
    msg.includes('Could not find the column') ||
    (msg.includes('relation') && msg.includes('does not exist')) ||
    (msg.includes('column') && msg.includes('does not exist'))
  )
}
