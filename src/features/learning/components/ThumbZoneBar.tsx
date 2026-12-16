import type { ReactNode } from 'react'

/**
 * شريط منطقة الإبهام (Thumb Zone) على الهاتف: يثبت في الثلث السفلي أثناء التمرير
 * على الشاشات الصغيرة دون حجب المحتوى، ويعود موضعاً اعتيادياً على الحاسوب.
 */
export function ThumbZoneBar({
  children,
  className = '',
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <div
      className={`sticky bottom-0 z-30 -mx-4 border-t-2 border-text bg-canvas/95 px-4 py-3 shadow-[0_-4px_0_rgba(18,45,82,0.08)] backdrop-blur-sm sm:static sm:mx-0 sm:border-t-0 sm:bg-transparent sm:p-0 sm:shadow-none sm:backdrop-blur-none ${className}`}
    >
      {children}
    </div>
  )
}
