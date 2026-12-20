/** The single hero image, cropped to its subject so the headline can never sit on it. */
export const HERO_IMAGE = {
  src: '/hero.webp',
  alt: 'A friendly clinic assistant mascot in a white coat waving next to a chat window, with a calendar, clock and documents around it',
  width: 680,
  height: 600,
}

export interface HeroLayer {
  src: string
  alt: string // '' for purely decorative layers
  width: number // intrinsic pixel size, prevents layout shift
  height: number
  /** Position and size inside the visual box, as percentages of its width and height. */
  left: number
  top: number
  size: number // width, % of the box
  /** Parallax strength 0-1 (1 = the full 12px), float duration and delay in seconds. */
  depth: number
  float: number
  delay: number
}

/**
 * Switch from the single image to separate layers by filling this array: once it has entries,
 * they are drawn instead of HERO_IMAGE. Example, for files in /public/hero/:
 *
 *   { src: '/hero/mascot.png',   alt: HERO_IMAGE.alt, width: 800, height: 900, left: 30, top: 10, size: 48, depth: 0.4, float: 5,   delay: 0 },
 *   { src: '/hero/document.png', alt: '', width: 300, height: 300, left: 8,  top: 18, size: 18, depth: 1,   float: 6,   delay: 0.6 },
 *   { src: '/hero/calendar.png', alt: '', width: 300, height: 300, left: 74, top: 6,  size: 18, depth: 0.8, float: 5.5, delay: 1.2 },
 *   { src: '/hero/shield.png',   alt: '', width: 300, height: 300, left: 80, top: 52, size: 15, depth: 0.9, float: 6.5, delay: 0.3 },
 *   { src: '/hero/clock.png',    alt: '', width: 300, height: 300, left: 12, top: 70, size: 15, depth: 0.7, float: 4.5, delay: 0.9 },
 */
export const HERO_LAYERS: HeroLayer[] = []
