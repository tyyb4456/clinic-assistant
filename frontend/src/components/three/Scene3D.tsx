import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useTheme } from '../../theme/theme'
import { buildWhenQuiet } from './quiet'
import type { SceneName } from './scenes'
import type { Stage } from './stage'

interface Props {
  scene: SceneName
  /** What the scene shows, for screen readers. '' when it only decorates. */
  label: string
  /** Sizes the box: the canvas fills it, so nothing shifts when it arrives. */
  className?: string
  /** Shown until the scene has drawn, and for good where WebGL is missing. */
  fallback?: ReactNode
  /** Scroll-driven scenes: reports progress 0..1 to the callback and returns its unsubscribe. */
  progress?: (report: (value: number) => void) => () => void
}

/**
 * A Three.js scene that costs the page nothing up front: the library is its own chunk, and scenes
 * are built one by one while the page is quiet (quiet.ts), so none is built in the middle of a
 * scroll. Everyone else keeps the fallback: no WebGL, data saver on, or the chunk failed to load.
 */
export function Scene3D({ scene, label, className = '', fallback, progress }: Props) {
  const host = useRef<HTMLDivElement>(null)
  const stage = useRef<Stage | null>(null)
  const [ready, setReady] = useState(false)
  const { theme } = useTheme()
  const dark = theme === 'dark'
  const isDark = useRef(dark)

  useEffect(() => {
    isDark.current = dark
    stage.current?.setDark(dark)
  }, [dark])

  useEffect(() => {
    const box = host.current
    if (!box || savesData()) return
    let cancelled = false
    const cancelBuild = buildWhenQuiet(box, async () => {
      try {
        const [{ createStage }, { SCENES }] = await Promise.all([import('./stage'), import('./scenes')])
        if (cancelled) return
        stage.current = createStage(box, SCENES[scene], { dark: isDark.current, onLost: () => setReady(false) })
        setReady(true)
      } catch {
        // No WebGL or no network: the fallback stays
      }
    })
    return () => {
      cancelled = true
      cancelBuild()
      stage.current?.destroy()
      stage.current = null
      setReady(false)
    }
  }, [scene])

  useEffect(() => {
    if (!ready || !progress) return
    return progress((value) => stage.current?.setProgress(value))
  }, [ready, progress])

  return (
    <div className={`relative ${className}`} role={label ? 'img' : undefined} aria-label={label || undefined} aria-hidden={label ? undefined : true}>
      {fallback && <div className={ready ? 'invisible' : undefined}>{fallback}</div>}
      <div ref={host} className={`absolute inset-0 ${ready ? '' : 'invisible'}`} onClick={() => stage.current?.poke()} />
    </div>
  )
}

function savesData(): boolean {
  return (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true
}
