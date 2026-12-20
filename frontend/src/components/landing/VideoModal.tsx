import { useEffect, useRef } from 'react'
import { CloseIcon, PlayIcon } from './icons'

/** Set `src` to an .mp4 in /public (for example '/demo.mp4') to replace the placeholder. */
const DEMO_VIDEO = {
  src: '',
  poster: '/how-it-works.webp',
  title: 'ClinicDesk AI in 60 seconds',
  placeholder: 'The 60-second video is coming soon.',
}

/**
 * Native <dialog>: focus moves in and is kept inside, Escape closes it, and focus returns to the
 * button that opened it. Clicking the dimmed backdrop also closes it.
 */
export function VideoModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  return (
    <dialog
      ref={ref}
      aria-label={DEMO_VIDEO.title}
      onClose={onClose}
      onClick={(event) => event.target === ref.current && onClose()}
      className="clay-dialog m-auto w-[min(92vw,960px)] max-w-none rounded-[28px] bg-clay-cream p-0 text-clay-ink shadow-clay-xl"
    >
      <div className="flex items-center justify-between gap-4 px-5 py-3.5">
        <p className="font-bold">{DEMO_VIDEO.title}</p>
        <button
          type="button"
          onClick={onClose}
          className="grid size-11 place-items-center rounded-full bg-clay-canvas shadow-clay hover:shadow-clay-lg"
          aria-label="Close video"
        >
          <CloseIcon />
        </button>
      </div>
      <div className="px-3 pb-3">
        {DEMO_VIDEO.src ? (
          // Only mounted while open, so it never downloads with the page
          open && (
            <video
              src={DEMO_VIDEO.src}
              poster={DEMO_VIDEO.poster}
              controls
              autoPlay
              playsInline
              className="aspect-video w-full rounded-[20px] bg-clay-ink"
            />
          )
        ) : (
          <div className="relative aspect-video overflow-hidden rounded-[20px] bg-clay-canvas">
            {open && (
              <img src={DEMO_VIDEO.poster} alt="" width={1264} height={430} className="size-full object-contain opacity-60" />
            )}
            <div className="absolute inset-0 grid place-items-center">
              <div className="flex flex-col items-center gap-3 rounded-3xl bg-clay-cream/90 px-6 py-5 text-center shadow-clay">
                <span className="grid size-12 place-items-center rounded-full bg-clay-mint text-clay-deep shadow-clay" aria-hidden="true">
                  <PlayIcon className="size-5" />
                </span>
                <p className="font-bold">{DEMO_VIDEO.placeholder}</p>
              </div>
            </div>
          </div>
        )}
      </div>
    </dialog>
  )
}
