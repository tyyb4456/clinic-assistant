import { NeutralToneMapping, PMREMGenerator, WebGLRenderer, type Camera, type Scene, type Texture } from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'

/**
 * One WebGL context for every scene on the page. Each scene is drawn here, then copied onto its own
 * 2D canvas. Shaders and the light map are made once instead of once per scene, which is what made
 * the page stall when a scene came into view.
 */
export interface SharedGL {
  environment: Texture
  /** Draw a scene at width x height device pixels and copy it to `target`. */
  draw(scene: Scene, camera: Camera, width: number, height: number, target: CanvasRenderingContext2D): void
  /** Scenes that are running take part in the turns below. */
  setRunning(running: boolean): void
  /** May this scene draw in the frame at `now`? While the page scrolls, only one scene draws per frame. */
  claim(now: number): boolean
  release(): void
}

interface Shared {
  renderer: WebGLRenderer
  environment: ReturnType<PMREMGenerator['fromScene']>
  users: Set<() => void>
  /** Running scenes, the next to draw first. */
  turns: object[]
}

const SCROLL_MS = 120
let lastScroll = -Infinity
let lastDraw = -1
const onScroll = () => {
  lastScroll = performance.now()
}

let shared: Shared | null = null

function create(): Shared {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true })
  renderer.toneMapping = NeutralToneMapping
  renderer.shadowMap.enabled = true
  renderer.setScissorTest(true)
  const pmrem = new PMREMGenerator(renderer)
  const room = new RoomEnvironment()
  const environment = pmrem.fromScene(room, 0.04)
  room.dispose()
  pmrem.dispose()

  const users = new Set<() => void>()
  renderer.domElement.addEventListener('webglcontextlost', () => users.forEach((onLost) => onLost()))
  window.addEventListener('scroll', onScroll, { passive: true, capture: true })
  return { renderer, environment, users, turns: [] }
}

/** Throws if WebGL is not available. onLost: the GPU dropped the context, so nothing can be drawn. */
export function acquireGL(onLost: () => void): SharedGL {
  shared ??= create()
  const { renderer, environment, users, turns } = shared
  const id = {}
  const leave = () => {
    const index = turns.indexOf(id)
    if (index >= 0) turns.splice(index, 1)
  }
  const canvas = renderer.domElement
  users.add(onLost)

  return {
    environment: environment.texture,
    draw(scene, camera, width, height, target) {
      // Only ever grows: two scenes on screen together must not resize it back and forth
      if (canvas.width < width || canvas.height < height) {
        renderer.setSize(Math.max(canvas.width, width), Math.max(canvas.height, height), false)
      }
      renderer.setViewport(0, 0, width, height)
      renderer.setScissor(0, 0, width, height)
      renderer.render(scene, camera)
      target.globalCompositeOperation = 'copy'
      target.drawImage(canvas, 0, canvas.height - height, width, height, 0, 0, width, height)
    },
    setRunning(running) {
      leave()
      if (running) turns.push(id)
    },
    claim(now) {
      if (turns.length < 2 || now - lastScroll > SCROLL_MS) return true
      if (now === lastDraw || turns[0] !== id) return false
      lastDraw = now
      leave()
      turns.push(id)
      return true
    },
    release() {
      leave()
      users.delete(onLost)
      if (users.size || shared?.users !== users) return
      shared = null
      window.removeEventListener('scroll', onScroll, { capture: true })
      environment.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
    },
  }
}
