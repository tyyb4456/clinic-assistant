import { type ReactNode, useLayoutEffect, useRef } from 'react'

/**
 * The quick replies and the message box, as one frosted strip pinned to the bottom of the chat
 * card. The thread scrolls under it, so the glass has something to show. Its height is written
 * to `--chat-dock-h` on the card, and the thread pads its end by that much so the newest message
 * still stops above the strip.
 */
export function ChatDock({ children }: { children: ReactNode }) {
  const dock = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const el = dock.current
    const card = el?.parentElement
    if (!el || !card) return
    const write = () => card.style.setProperty('--chat-dock-h', `${el.offsetHeight}px`)
    write()
    const observer = new ResizeObserver(write)
    observer.observe(el)
    return () => {
      observer.disconnect()
      card.style.removeProperty('--chat-dock-h')
    }
  }, [])

  return (
    <div ref={dock} className="glass-pane glass-dock absolute inset-x-0 bottom-0 z-10">
      {children}
    </div>
  )
}
