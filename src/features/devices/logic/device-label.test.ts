import { describe, expect, it } from 'vite-plus/test'
import { describeUserAgent, hasReachedDeviceLimit, MAX_ACTIVE_DEVICES } from './device-label'

describe('device-label', () => {
  it('describes common mobile and desktop user agents without fingerprinting', () => {
    expect(
      describeUserAgent(
        'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 Chrome/130.0.0.0 Mobile Safari/537.36',
      ),
    ).toBe('Chrome على Android')

    expect(
      describeUserAgent(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Version/17.5 Mobile/15E148 Safari/604.1',
      ),
    ).toBe('Safari على iPhone')

    expect(
      describeUserAgent(
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:132.0) Gecko/20100101 Firefox/132.0',
      ),
    ).toBe('Firefox على Windows')

    expect(describeUserAgent(null)).toBe('جهاز غير معروف')
  })

  it('enforces the 4-device limit without automatic eviction', () => {
    expect(MAX_ACTIVE_DEVICES).toBe(4)
    expect(hasReachedDeviceLimit(3)).toBe(false)
    expect(hasReachedDeviceLimit(4)).toBe(true)
    expect(hasReachedDeviceLimit(5)).toBe(true)
  })
})
