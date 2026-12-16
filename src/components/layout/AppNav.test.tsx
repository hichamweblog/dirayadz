import type { AnchorHTMLAttributes, ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vite-plus/test'

type MockLinkProps = {
  children?: ReactNode
  to?: string
  className?: string
  activeProps?: {
    className?: string
    'aria-current'?: AnchorHTMLAttributes<HTMLAnchorElement>['aria-current']
  }
  inactiveProps?: { className?: string }
}

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, className, activeProps, inactiveProps }: MockLinkProps) => {
    const isActive = to === '/review'
    const stateProps = isActive ? activeProps : inactiveProps
    const combinedClassName = [className, stateProps?.className].filter(Boolean).join(' ')
    const ariaCurrent = isActive ? activeProps?.['aria-current'] : undefined
    return (
      <a href={to ?? '#'} className={combinedClassName} aria-current={ariaCurrent}>
        {children}
      </a>
    )
  },
}))

import { LessonElementStepper } from '#/features/learning/components/lesson/LessonElementStepper'
import { AppHeader, BottomNav } from './AppNav'

function extractClassNames(html: string): string[] {
  return [...html.matchAll(/class="([^"]*)"/g)].map((m) => m[1] ?? '')
}

describe('navigation hover accessibility', () => {
  it('never mixes white active text (text-on-primary) with light hover background (hover:bg-surface-soft) in AppHeader or BottomNav', () => {
    for (const element of [
      <AppHeader key="h" name="Hicham" isSubscribed={false} endsOnLabel={null} isAdmin={false} />,
      <BottomNav key="b" />,
    ]) {
      const html = renderToStaticMarkup(element)
      const classLists = extractClassNames(html)
      const activeClasses = classLists.filter((c) => c.includes('text-on-primary'))
      const inactiveNavClasses = classLists.filter((c) => c.includes('text-muted'))

      expect(activeClasses.length).toBeGreaterThan(0)
      for (const cls of activeClasses) {
        expect(cls).not.toContain('hover:bg-surface-soft')
        expect(cls).toContain('hover:bg-primary-hover')
      }

      expect(inactiveNavClasses.length).toBeGreaterThan(0)
      for (const cls of inactiveNavClasses) {
        expect(cls).toContain('hover:bg-surface-soft')
        expect(cls).toContain('hover:text-link')
      }
    }
  })

  it('uses distinct hover styles for active vs inactive LessonElementStepper items', () => {
    const html = renderToStaticMarkup(
      <LessonElementStepper
        unitTitle="الوحدة الأولى"
        objective={null}
        officialUnitNumbers={[1]}
        activeIndex={0}
        onSelectStep={() => undefined}
        steps={[
          { id: 's1', title: 'العنصر الأول', isDone: true },
          { id: 's2', title: 'العنصر الثاني', isDone: false },
        ]}
      />,
    )
    const classLists = extractClassNames(html)
    const activeButtons = classLists.filter((c) => c.includes('text-on-primary'))
    const inactiveButtons = classLists.filter((c) => c.includes('hover:bg-surface-soft'))

    expect(activeButtons.length).toBeGreaterThan(0)
    for (const cls of activeButtons) {
      expect(cls).not.toContain('hover:bg-surface-soft')
      expect(cls).toContain('hover:bg-primary-hover')
    }
    expect(inactiveButtons.length).toBeGreaterThan(0)
  })
})
