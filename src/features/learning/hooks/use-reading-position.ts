import { useEffect, useRef, useState } from 'react'

// A tab-local bookmark complements the server's cross-device section ID.
export function useReadingPosition(key: string) {
  const article = useRef<HTMLElement>(null)
  const [bookmark, setBookmark] = useState(0)
  useEffect(() => {
    const el = article.current
    if (!el) return
    try {
      const saved = Number(sessionStorage.getItem(key))
      setBookmark(saved > 0 && saved < 1 ? saved : 0)
    } catch {
      return
    }
    let timer: number | undefined
    function save() {
      if (!el?.isConnected) return
      const rect = el.getBoundingClientRect()
      const offset = 144 - rect.top
      if (offset < 300) return
      try {
        if (rect.bottom < window.innerHeight) sessionStorage.removeItem(key)
        else sessionStorage.setItem(key, String(offset / rect.height))
      } catch {
        /* Storage may be disabled by the browser. */
      }
      setBookmark(0)
    }
    function queue() {
      window.clearTimeout(timer)
      timer = window.setTimeout(save, 180)
    }
    window.addEventListener('scroll', queue, { passive: true })
    window.addEventListener('pagehide', save)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('scroll', queue)
      window.removeEventListener('pagehide', save)
    }
  }, [key])
  function resume() {
    const rect = article.current?.getBoundingClientRect()
    if (rect) window.scrollBy({ top: rect.top + bookmark * rect.height - 144, behavior: 'instant' })
    setBookmark(0)
  }
  return { article, bookmark, resume }
}
