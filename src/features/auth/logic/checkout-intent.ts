import { returnDestination } from '#/features/billing/logic/checkout'

const key = 'diraya:season-checkout'
export function rememberCheckout(selected: boolean) {
  try {
    if (selected) sessionStorage.setItem(key, String(Date.now()))
    else sessionStorage.removeItem(key)
  } catch {
    /* Access to storage is optional for sign-in. */
  }
}
export function afterLogin(limit = false) {
  if (limit) return '/account/devices'
  try {
    const target = returnDestination(sessionStorage.getItem(key), false)
    rememberCheckout(false)
    return target
  } catch {
    return '/today'
  }
}
