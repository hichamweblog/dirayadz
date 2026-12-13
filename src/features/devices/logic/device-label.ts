/**
 * Derives a short, human label from a User-Agent string.
 * No fingerprinting: only coarse platform/browser families are used.
 */
export function describeUserAgent(userAgent: string | null | undefined): string {
  if (!userAgent) return 'جهاز غير معروف'
  const ua = userAgent.toLowerCase()

  const platform = /iphone/.test(ua)
    ? 'iPhone'
    : /ipad/.test(ua)
      ? 'iPad'
      : /android/.test(ua)
        ? 'Android'
        : /windows/.test(ua)
          ? 'Windows'
          : /macintosh|mac os x/.test(ua)
            ? 'Mac'
            : /linux/.test(ua)
              ? 'Linux'
              : null

  const browser = /edg\//.test(ua)
    ? 'Edge'
    : /chrome|crios/.test(ua)
      ? 'Chrome'
      : /firefox|fxios/.test(ua)
        ? 'Firefox'
        : /safari/.test(ua)
          ? 'Safari'
          : null

  if (platform && browser) return `${browser} على ${platform}`
  return platform ?? browser ?? 'جهاز غير معروف'
}

export const MAX_ACTIVE_DEVICES = 4

export function hasReachedDeviceLimit(activeCount: number): boolean {
  return activeCount >= MAX_ACTIVE_DEVICES
}
