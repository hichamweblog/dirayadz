import { type AuthContext, requireUser } from '#/features/auth/server/session'
import { AppError, toAppError } from '#/lib/errors'

export type AdminContext = AuthContext & {
  role: 'owner' | 'admin' | 'order_manager'
  aal2: boolean
}

/**
 * Verifies admin RBAC from database tables (never user metadata).
 * AAL2 (TOTP MFA) is required for every admin server function by default.
 */
export async function requireAdmin(
  options: { mfa?: true; orders?: true } = {},
): Promise<AdminContext> {
  const context = await requireUser()

  const { data, error } = await context.supabase
    .from('admin_roles')
    .select('role')
    .eq('user_id', context.userId)
    .maybeSingle()

  if (error) throw toAppError(error)
  if (!data || (data.role === 'order_manager' && !options.orders))
    throw new AppError('ADMIN_REQUIRED')

  const aal2 = context.aal === 'aal2'
  if (!aal2) throw new AppError('ADMIN_AAL2_REQUIRED')

  return { ...context, role: data.role, aal2 }
}

export function assertOwner(context: AdminContext): void {
  if (context.role !== 'owner') throw new AppError('ADMIN_REQUIRED')
}
