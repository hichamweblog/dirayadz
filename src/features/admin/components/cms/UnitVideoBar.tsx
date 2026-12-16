import { useState } from 'react'
import { Button, Card, Field, inputClass } from '#/components/ui/primitives'

export function UnitVideoBar({
  initialVideoUrl,
  busy,
  onSaveVideo,
}: {
  initialVideoUrl: string | null
  busy: boolean
  onSaveVideo: (videoUrl: string | null) => Promise<boolean>
}) {
  const [expanded, setExpanded] = useState(Boolean(initialVideoUrl))
  const [urlInput, setUrlInput] = useState(initialVideoUrl ?? '')

  return (
    <Card className="mx-auto max-w-[920px] space-y-3 border-border bg-surface-soft/70">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-heading text-lg font-extrabold text-primary">
            فيديو شرح الدرس (اختياري ضمن ركن «افهم»)
          </h2>
          <p className="text-[15px] text-muted">
            يمكنك إضافة رابط فيديو الشرح (YouTube أو Vimeo أو MP4 بـ HTTPS) أو تركه فارغًا الآن.
          </p>
        </div>
        <Button size="sm" tone="ghost" onClick={() => setExpanded((v) => !v)}>
          {expanded
            ? 'طيّ حقل الفيديو'
            : initialVideoUrl
              ? 'تعديل رابط الفيديو'
              : '+ إضافة رابط فيديو'}
        </Button>
      </div>

      {expanded ? (
        <form
          onSubmit={(event) => {
            event.preventDefault()
            const trimmed = urlInput.trim()
            void onSaveVideo(trimmed ? trimmed : null)
          }}
          className="flex flex-wrap items-end gap-2"
        >
          <div className="min-w-[240px] flex-1">
            <Field label="رابط فيديو شرح الدرس (https://)">
              <input
                type="url"
                dir="ltr"
                value={urlInput}
                disabled={busy}
                onChange={(event) => setUrlInput(event.target.value)}
                placeholder="https://www.youtube.com/watch?v=..."
                className={inputClass}
              />
            </Field>
          </div>
          <Button type="submit" size="sm" disabled={busy}>
            {busy ? 'جارٍ الحفظ…' : 'حفظ الفيديو'}
          </Button>
          {initialVideoUrl ? (
            <Button
              type="button"
              size="sm"
              tone="danger"
              disabled={busy}
              onClick={() => {
                setUrlInput('')
                void onSaveVideo(null)
              }}
            >
              إزالة
            </Button>
          ) : null}
        </form>
      ) : null}
    </Card>
  )
}
