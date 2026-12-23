import { Scene3D } from '../three/Scene3D'

/**
 * A still of the 3D scene's first frame, on a transparent background: it paints with the page, and
 * the live scene takes over in the same pose. Also what visitors without WebGL keep.
 */
const POSTER = { src: '/hero-3d.webp', width: 1220, height: 1000 }
const LABEL = 'The clinic assistant, a friendly robot in a white coat, waving next to a chat window, with a document, a calendar, a clock and a shield around it'

export function HeroVisual() {
  return (
    <Scene3D
      scene="hero"
      label={LABEL}
      className="aspect-[1220/1000] w-full cursor-pointer"
      fallback={<img {...POSTER} alt="" fetchPriority="high" decoding="async" draggable={false} className="h-auto w-full select-none dark:brightness-[0.85]" />}
    />
  )
}
