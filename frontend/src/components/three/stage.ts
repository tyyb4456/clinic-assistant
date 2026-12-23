import { DirectionalLight, HemisphereLight, Mesh, NeutralToneMapping, PerspectiveCamera, PMREMGenerator, Scene, Texture, WebGLRenderer, type Material } from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { createPalette, type Palette } from './clay'

/** What the visitor is doing, as a scene sees it. */
export interface Input {
  /** Pointer relative to the canvas centre, -1..1, clamped. (0, 0) until a mouse moves. */
  pointer: { x: number; y: number }
  /** Scroll progress given to the stage, 0..1 (scroll-driven scenes only). */
  progress: number
}

export interface SceneController {
  /** t: seconds the scene has been running. still: reduced motion, so draw the settled pose for this input. */
  update(t: number, dt: number, input: Input, still: boolean): void
  /** The visitor clicked or tapped the scene. */
  poke?(): void
}

export interface SceneSetup {
  /** The area at z = 0 that must always fit in the canvas, whatever its shape. */
  frame: { width: number; height: number; x?: number; y?: number }
  /** Camera height above the frame's middle, for a look slightly from above. */
  lift?: number
  build(scene: Scene, clay: Palette): SceneController
}

export interface Stage {
  setDark(dark: boolean): void
  setProgress(progress: number): void
  poke(): void
  destroy(): void
}

const FOV = 24
const MAX_DPR = 2

/**
 * One canvas in `host` running one scene. It draws only while on screen in a visible tab, and with
 * reduced motion only when something changed. Throws if WebGL is not available.
 */
export function createStage(host: HTMLElement, setup: SceneSetup, { dark, onLost }: { dark: boolean; onLost: () => void }): Stage {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true })
  renderer.toneMapping = NeutralToneMapping
  renderer.shadowMap.enabled = true
  const canvas = renderer.domElement
  canvas.style.cssText = 'display:block;position:absolute;inset:0;width:100%;height:100%'
  host.append(canvas)

  const scene = new Scene()
  const pmrem = new PMREMGenerator(renderer)
  const room = new RoomEnvironment()
  const environment = pmrem.fromScene(room, 0.04)
  room.dispose()
  pmrem.dispose()
  scene.environment = environment.texture

  const { frame, lift = 0.5 } = setup
  const cx = frame.x ?? 0
  const cy = frame.y ?? 0
  const sky = new HemisphereLight('#ffffff', '#dfeee4', 1)
  const key = new DirectionalLight('#fff4e4', 1)
  key.position.set(cx - 3.2, cy + 5.5, 6)
  key.target.position.set(cx, cy, 0)
  key.castShadow = true
  key.shadow.mapSize.set(1024, 1024)
  key.shadow.radius = 5
  key.shadow.normalBias = 0.03
  const reach = Math.max(frame.width, frame.height) / 2 + 0.6
  Object.assign(key.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 20 })
  scene.add(sky, key, key.target)

  function setLight(isDark: boolean) {
    // At night the same clay under a dimmer, cooler room
    scene.environmentIntensity = isDark ? 0.22 : 0.4
    sky.intensity = isDark ? 0.3 : 0.5
    key.intensity = isDark ? 1.7 : 2.05
  }
  setLight(dark)

  const camera = new PerspectiveCamera(FOV, 1, 0.1, 100)
  const controller = setup.build(scene, createPalette())
  const input: Input = { pointer: { x: 0, y: 0 }, progress: 0 }

  const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
  let time = 0
  let last = 0
  let raf = 0
  let onScreen = false

  function draw(dt: number) {
    controller.update(time, dt, input, motion.matches)
    renderer.render(scene, camera)
  }

  function tick(now: number) {
    raf = requestAnimationFrame(tick)
    // A long gap (tab in the background, a busy page) must not make anything jump
    const dt = last ? Math.min((now - last) / 1000, 0.05) : 0.016
    last = now
    time += dt
    draw(dt)
  }

  /** Start or stop the loop to match what the visitor can see and has asked for. */
  function sync() {
    const run = onScreen && !document.hidden && !motion.matches
    if (run && !raf) {
      last = 0
      raf = requestAnimationFrame(tick)
    } else if (!run && raf) {
      cancelAnimationFrame(raf)
      raf = 0
    }
    if (motion.matches) draw(1)
  }

  function resize() {
    const { clientWidth: width, clientHeight: height } = host
    if (!width || !height) return
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_DPR))
    renderer.setSize(width, height, false)
    camera.aspect = width / height
    const half = Math.tan((FOV * Math.PI) / 360)
    const distance = Math.max(frame.height / 2 / half, frame.width / 2 / (half * camera.aspect))
    camera.position.set(cx, cy + lift, distance)
    camera.lookAt(cx, cy, 0)
    camera.updateProjectionMatrix()
    // Setting the size clears the canvas: fill it again before the browser paints
    draw(motion.matches ? 1 : 0)
  }

  function onPointer(event: PointerEvent) {
    if (event.pointerType !== 'mouse' || !raf) return
    const box = host.getBoundingClientRect()
    const clamp = (v: number) => Math.min(Math.max(v, -1), 1)
    input.pointer.x = clamp((event.clientX - box.left - box.width / 2) / (window.innerWidth * 0.5))
    input.pointer.y = clamp((event.clientY - box.top - box.height / 2) / (window.innerHeight * 0.5))
  }

  function onContextLost(event: Event) {
    event.preventDefault()
    onLost()
  }

  const sizes = new ResizeObserver(resize)
  const sight = new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting
    sync()
  })
  resize()
  sizes.observe(host)
  sight.observe(host)
  window.addEventListener('pointermove', onPointer, { passive: true })
  document.addEventListener('visibilitychange', sync)
  motion.addEventListener('change', sync)
  canvas.addEventListener('webglcontextlost', onContextLost)

  return {
    setDark(isDark) {
      setLight(isDark)
      if (!raf) draw(motion.matches ? 1 : 0)
    },
    setProgress(progress) {
      input.progress = progress
      if (motion.matches) draw(1)
    },
    poke() {
      if (!motion.matches) controller.poke?.()
    },
    destroy() {
      cancelAnimationFrame(raf)
      sizes.disconnect()
      sight.disconnect()
      window.removeEventListener('pointermove', onPointer)
      document.removeEventListener('visibilitychange', sync)
      motion.removeEventListener('change', sync)
      canvas.removeEventListener('webglcontextlost', onContextLost)
      scene.traverse((object) => {
        if (!(object instanceof Mesh)) return
        object.geometry.dispose()
        const material = object.material as Material & { map?: Texture | null }
        material.map?.dispose()
        material.dispose()
      })
      environment.dispose()
      key.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
      canvas.remove()
    },
  }
}
