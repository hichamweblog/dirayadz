function toVideoTarget(
  rawUrl: string,
):
  | { kind: 'iframe'; src: string }
  | { kind: 'video'; src: string }
  | { kind: 'link'; href: string }
  | null {
  try {
    const parsed = new URL(rawUrl.trim())
    if (parsed.protocol !== 'https:') return null
    const host = parsed.hostname.replace(/^www\./, '')
    if (host === 'youtu.be') {
      const id = parsed.pathname.slice(1).split('/')[0]
      if (id) return { kind: 'iframe', src: `https://www.youtube-nocookie.com/embed/${id}` }
    }
    if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
      if (parsed.pathname.startsWith('/embed/')) {
        const id = parsed.pathname.split('/')[2]
        if (id) return { kind: 'iframe', src: `https://www.youtube-nocookie.com/embed/${id}` }
      }
      const id = parsed.searchParams.get('v')
      if (id) return { kind: 'iframe', src: `https://www.youtube-nocookie.com/embed/${id}` }
    }
    if (host === 'vimeo.com') {
      const id = parsed.pathname.split('/').filter(Boolean)[0]
      if (id && /^\d+$/.test(id)) {
        return { kind: 'iframe', src: `https://player.vimeo.com/video/${id}` }
      }
    }
    if (host === 'player.vimeo.com' && parsed.pathname.startsWith('/video/')) {
      return { kind: 'iframe', src: parsed.toString() }
    }
    if (/\.(mp4|webm|m3u8)(\?|$)/i.test(parsed.pathname)) {
      return { kind: 'video', src: parsed.toString() }
    }
    return { kind: 'link', href: parsed.toString() }
  } catch {
    return null
  }
}

export function LessonVideoCard({
  videoUrl,
  unitTitle,
}: {
  videoUrl: string | null | undefined
  unitTitle: string
}) {
  if (!videoUrl?.trim()) return null
  const target = toVideoTarget(videoUrl)
  if (!target) return null

  return (
    <section
      aria-label="فيديو شرح الدرس"
      className="rounded-card border-2 border-text bg-surface p-4 shadow-hard-sm sm:p-5"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-heading text-lg font-extrabold text-primary">فيديو شرح الدرس</p>
          <p className="text-[15px] text-muted">شرح تكميلي لـ «{unitTitle}»</p>
        </div>
      </div>
      {target.kind === 'iframe' ? (
        <div className="aspect-video w-full overflow-hidden rounded-control border-2 border-border bg-canvas">
          <iframe
            src={target.src}
            title={`شرح ${unitTitle}`}
            className="h-full w-full"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            loading="lazy"
          />
        </div>
      ) : target.kind === 'video' ? (
        <video
          controls
          preload="metadata"
          className="aspect-video w-full rounded-control border-2 border-border bg-canvas"
        >
          <source src={target.src} />
          <track kind="captions" />
        </video>
      ) : (
        <a
          href={target.href}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-12 items-center rounded-control border-2 border-text bg-primary px-4 font-bold text-on-primary shadow-hard-sm hover:bg-primary-hover"
        >
          فتح فيديو الشرح ←
        </a>
      )}
    </section>
  )
}
