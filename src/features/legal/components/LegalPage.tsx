import { Link } from '@tanstack/react-router'
import { Brand } from '#/components/layout/Brand'
import { DEFAULT_BRAND_SETTINGS } from '#/features/admin/logic/settings'

export function LegalPage({
  title,
  sections,
}: {
  title: string
  sections: Array<{ heading: string; paragraphs: string[] }>
}) {
  return (
    <main className="mx-auto min-h-dvh max-w-[720px] px-4 py-8">
      <div className="mb-6">
        <Brand subtitle={DEFAULT_BRAND_SETTINGS.subtitleAr} />
      </div>
      <article className="rounded-card border-2 border-border bg-surface p-5 md:p-8">
        <h1 className="font-heading text-[28px] font-extrabold text-text">{title}</h1>
        <p className="mt-2 text-[15px] text-muted">آخر تحديث: 16 ديسمبر 2026</p>
        <div className="mt-6 space-y-6">
          {sections.map((section) => (
            <section key={section.heading}>
              <h2 className="text-[20px] font-bold text-text">{section.heading}</h2>
              <div className="mt-2 space-y-2 text-[17px] leading-8 text-muted">
                {section.paragraphs.map((paragraph) => (
                  <p key={paragraph}>{paragraph}</p>
                ))}
              </div>
            </section>
          ))}
        </div>
        <Link
          to="/"
          className="mt-8 inline-flex h-[52px] items-center justify-center rounded-control border-2 border-text bg-primary px-5 font-semibold text-on-primary shadow-hard-sm transition hover:bg-primary-hover"
        >
          العودة إلى الرئيسية
        </Link>
      </article>
    </main>
  )
}
