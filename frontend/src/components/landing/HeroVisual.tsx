import { m, useMotionValue, useReducedMotion, useSpring, useTransform, type MotionValue } from 'framer-motion'
import type { PointerEvent } from 'react'
import { HERO_IMAGE, HERO_LAYERS, type HeroLayer } from './heroConfig'
import { floatStyle } from './motion'

const PARALLAX_PX = 12

export function HeroVisual() {
  return HERO_LAYERS.length ? <LayeredVisual layers={HERO_LAYERS} /> : <SingleVisual />
}

function SingleVisual() {
  return (
    <div className="clay-float" style={floatStyle(5, 0, -12)}>
      <img
        {...HERO_IMAGE}
        fetchPriority="high"
        decoding="async"
        className="edge-fade h-auto w-full select-none"
        draggable={false}
      />
    </div>
  )
}

function LayeredVisual({ layers }: { layers: HeroLayer[] }) {
  const reduce = useReducedMotion()
  // Pointer position over the box, -1..1 on each axis, smoothed by a soft spring
  const px = useMotionValue(0)
  const py = useMotionValue(0)
  const sx = useSpring(px, { stiffness: 80, damping: 18 })
  const sy = useSpring(py, { stiffness: 80, damping: 18 })

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (reduce || event.pointerType !== 'mouse') return
    const rect = event.currentTarget.getBoundingClientRect()
    px.set(((event.clientX - rect.left) / rect.width) * 2 - 1)
    py.set(((event.clientY - rect.top) / rect.height) * 2 - 1)
  }

  return (
    <div
      className="relative aspect-[680/600] w-full"
      onPointerMove={onPointerMove}
      onPointerLeave={() => {
        px.set(0)
        py.set(0)
      }}
    >
      {layers.map((layer, index) => (
        <Layer key={layer.src} layer={layer} sx={sx} sy={sy} priority={index === 0} />
      ))}
    </div>
  )
}

function Layer({ layer, sx, sy, priority }: { layer: HeroLayer; sx: MotionValue<number>; sy: MotionValue<number>; priority: boolean }) {
  const x = useTransform(sx, (v) => v * PARALLAX_PX * layer.depth)
  const y = useTransform(sy, (v) => v * PARALLAX_PX * layer.depth)
  return (
    <m.div className="absolute" style={{ left: `${layer.left}%`, top: `${layer.top}%`, width: `${layer.size}%`, x, y }}>
      {/* Parallax on the outer box, float loop on the image: two transforms that never fight */}
      <img
        src={layer.src}
        alt={layer.alt}
        width={layer.width}
        height={layer.height}
        fetchPriority={priority ? 'high' : undefined}
        loading={priority ? undefined : 'lazy'}
        decoding="async"
        draggable={false}
        className="clay-float h-auto w-full select-none"
        style={floatStyle(layer.float, layer.delay, -12)}
      />
    </m.div>
  )
}
