type PostgrestErrorLike = {
  code?: string | null
  message?: string | null
} | null

/**
 * Returns true strictly for Postgres/PostgREST missing-table or missing-column
 * errors so the app can run read-compatibly before an additive migration is pushed.
 * Permission, auth, network, and constraint errors are never swallowed.
 */
export function isMissingSchemaResource(error: PostgrestErrorLike): boolean {
  if (!error) return false
  const code = error.code ?? ''
  if (code === '42P01' || code === '42703' || code === 'PGRST204' || code === 'PGRST205') {
    return true
  }
  const msg = error.message ?? ''
  return (
    msg.includes('Could not find the table') ||
    msg.includes('Could not find the column') ||
    (msg.includes('relation') && msg.includes('does not exist')) ||
    (msg.includes('column') && msg.includes('does not exist'))
  )
}
