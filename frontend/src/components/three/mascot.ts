import { CapsuleGeometry, CylinderGeometry, Group, LatheGeometry, MathUtils, Shape, SphereGeometry, TorusGeometry, Vector2, Vector3, type Mesh } from 'three'
import { moving } from './bake'
import { blob, blobFront, damp, slab, solid, tube, type Palette } from './clay'

/** Coat outline from hem to collar: [radius, y]. */
const COAT: [number, number][] = [
  [0.8, -1.3],
  [0.93, -1.27],
  [0.95, -1.18],
  [0.88, -0.8],
  [0.8, -0.4],
  [0.71, -0.02],
  [0.58, 0.2],
  [0.36, 0.33],
]
const COAT_DEPTH = 0.82
const FACE = { w: 1.86, h: 1.32, d: 0.9, n: 3.2, z: 0.5 }

/** The coat's front surface at (x, y), so buttons, pockets and lapels lie on it. */
function coatFront(x: number, y: number): number {
  let radius = COAT[0][0]
  for (let i = 1; i < COAT.length; i++) {
    const [r0, y0] = COAT[i - 1]
    const [r1, y1] = COAT[i]
    if (y >= y0 && y <= y1) radius = MathUtils.lerp(r0, r1, (y - y0) / (y1 - y0))
  }
  return COAT_DEPTH * Math.sqrt(Math.max(radius * radius - x * x, 0))
}

const onFace = (x: number, y: number, lift = 0.012) => new Vector3(x, y, FACE.z + blobFront(x, y, FACE.w, FACE.h, FACE.d, FACE.n) + lift)

function arc(cx: number, cy: number, rx: number, ry: number, from: number, to: number): Vector3[] {
  return Array.from({ length: 9 }, (_, i) => {
    const a = MathUtils.lerp(from, to, i / 8)
    return onFace(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry)
  })
}

export interface Mascot {
  root: Group
  head: Group
  /** The arm on the viewer's left (the one that waves) and on the right. */
  armL: Group
  armR: Group
  /** Where to look, -1..1 on each axis. */
  look: { x: number; y: number }
  /** Extra head tilt in radians. */
  tilt: number
  wave(): void
  update(t: number, dt: number): void
}

const ARM_REST = 0.32
const ARM_UP = 1.95
const WAVE_SECONDS = 2.1

/** The clinic assistant from the illustrations, modelled: helmet, happy face, white coat, stethoscope, no legs (it hovers). */
export function createMascot(clay: Palette, { mood = 'happy' }: { mood?: 'happy' | 'lost' } = {}): Mascot {
  const root = new Group()

  // ---- Body
  const coatGeometry = new LatheGeometry(COAT.map(([r, y]) => new Vector2(r, y)), 56)
  coatGeometry.scale(1, 1, COAT_DEPTH)
  coatGeometry.computeVertexNormals()
  root.add(solid(coatGeometry, clay('white')))
  root.add(solid(blob(1.55, 1.0, 1.25, 2.2), clay('mint'), 0, -1.2, 0))
  root.add(solid(new CylinderGeometry(0.34, 0.4, 0.3, 32), clay('mintDeep'), 0, 0.33, 0))

  // Shirt in the coat's opening, lapels beside it, the placket below
  const shirt = new Shape()
  shirt.moveTo(-0.24, 0.28)
  shirt.lineTo(0.24, 0.28)
  shirt.lineTo(0, -0.34)
  const shirtMesh = solid(slab(shirt, 0.16, 0.03), clay('mint'), 0, 0, 0.5)
  shirtMesh.rotation.x = -0.3
  root.add(shirtMesh)
  for (const side of [-1, 1]) {
    const lapel = new Shape()
    lapel.moveTo(side * 0.17, 0.3)
    lapel.lineTo(side * 0.4, 0.17)
    lapel.lineTo(side * 0.43, -0.03)
    lapel.lineTo(side * 0.31, -0.04)
    lapel.lineTo(side * 0.33, -0.12)
    lapel.lineTo(side * 0.02, -0.42)
    const mesh = solid(slab(lapel, 0.13, 0.035), clay('white'), 0, 0, 0.55)
    mesh.rotation.x = -0.3
    mesh.rotation.y = side * 0.16
    root.add(mesh)
    const pocket = solid(blob(0.36, 0.34, 0.1, 5, 32), clay('white'), side * 0.45, -0.88, coatFront(side * 0.45, -0.88) - 0.005)
    pocket.rotation.set(-0.13, side * 0.5, 0)
    root.add(pocket)
  }
  const placket = Array.from({ length: 6 }, (_, i) => {
    const y = MathUtils.lerp(-0.44, -1.26, i / 5)
    return new Vector3(0, y, coatFront(0, y) - 0.004)
  })
  root.add(solid(tube(placket, 0.014), clay('sand')))
  for (const y of [-0.62, -0.9]) root.add(solid(blob(0.11, 0.11, 0.07, 2, 20), clay('sand'), 0.1, y, coatFront(0.1, y) + 0.015))

  // Stethoscope: round the collar, down both sides, the chest piece on the viewer's right
  const drape = (side: number, end: number) =>
    [0.22, 0.05, -0.15, end].map((y, i) => {
      const x = side * [0.4, 0.5, 0.47, 0.42][i]
      return new Vector3(x, y, coatFront(x, y) + 0.09)
    })
  const collar = [new Vector3(-0.38, 0.36, 0.12), new Vector3(-0.3, 0.42, -0.28), new Vector3(0, 0.44, -0.42), new Vector3(0.3, 0.42, -0.28), new Vector3(0.38, 0.36, 0.12)]
  root.add(solid(tube([...drape(-1, -0.34).reverse(), ...collar, ...drape(1, -0.42)], 0.042, false, 90), clay('skyDeep')))
  const chestPiece = new Group()
  chestPiece.add(solid(new CylinderGeometry(0.14, 0.14, 0.07, 32), clay('steel')))
  chestPiece.add(solid(new CylinderGeometry(0.09, 0.09, 0.09, 32), clay('skyDeep')))
  chestPiece.position.set(0.42, -0.52, coatFront(0.42, -0.52) + 0.08)
  chestPiece.rotation.set(Math.PI / 2 - 0.15, 0, -0.45)
  root.add(chestPiece)
  const fork = [new Vector3(-0.54, -0.6, 0.72), new Vector3(-0.53, -0.42, 0.75), new Vector3(-0.42, -0.33, 0.8), new Vector3(-0.31, -0.42, 0.82), new Vector3(-0.3, -0.6, 0.82)]
  root.add(solid(tube(fork, 0.026), clay('steel')))
  for (const tip of [fork[0], fork[4]]) root.add(solid(new SphereGeometry(0.045, 16, 12), clay('brown'), tip.x, tip.y, tip.z))

  // ---- Arms: each hangs from its shoulder, so turning the group swings it
  function createArm(side: number): Group {
    const arm = new Group()
    arm.position.set(side * 0.62, 0.02, 0.05)
    const sleeve = solid(new CapsuleGeometry(0.2, 0.42, 10, 28), clay('white'), 0, -0.32, 0)
    const cuff = solid(new TorusGeometry(0.17, 0.055, 12, 32), clay('white'), 0, -0.62, 0)
    cuff.rotation.x = Math.PI / 2
    const palm = solid(blob(0.36, 0.42, 0.28, 2.2, 32), clay('mint'), 0, -0.82, 0)
    const thumb = solid(blob(0.16, 0.27, 0.17, 2, 24), clay('mint'), -side * 0.17, -0.78, 0.04)
    thumb.rotation.z = -side * 0.6
    arm.add(sleeve, cuff, palm, thumb)
    arm.rotation.z = side * ARM_REST
    root.add(arm)
    return arm
  }
  const armL = createArm(-1)
  const armR = createArm(1)

  // ---- Head, turning on the neck
  const head = new Group()
  head.position.y = 0.42
  const skull = new Group()
  skull.position.y = 0.82
  head.add(skull)
  root.add(head)

  skull.add(solid(blob(2.3, 1.84, 1.8, 2.7, 72), clay('mint')))
  skull.add(solid(blob(FACE.w, FACE.h, FACE.d, FACE.n, 64), clay('cream'), 0, 0, FACE.z))
  const lip = Array.from({ length: 40 }, (_, i) => {
    const a = (i / 40) * Math.PI * 2
    const round = (v: number) => Math.sign(v) * Math.abs(v) ** (2 / 3.4)
    const x = round(Math.cos(a)) * 0.9
    const y = round(Math.sin(a)) * 0.63
    return new Vector3(x, y, blobFront(x, y, 2.3, 1.84, 1.8, 2.7) + 0.02)
  })
  skull.add(solid(tube(lip, 0.085, true, 120), clay('mint')))

  // Headband and mirror
  const band = Array.from({ length: 32 }, (_, i) => {
    const a = (i / 32) * Math.PI * 2
    return new Vector3(Math.cos(a) * 0.99, 0.6 + Math.sin(a) * 0.05, Math.sin(a) * 0.77)
  })
  skull.add(solid(tube(band, 0.075, true, 90), clay('mintDeep')))
  const mirror = new Group()
  const mirrorProfile = [[0.1, 0.02], [0.18, 0.0], [0.27, 0.045], [0.32, 0.09], [0.35, 0.05], [0.34, -0.03], [0.2, -0.07], [0, -0.07]]
  mirror.add(solid(new LatheGeometry(mirrorProfile.map(([r, y]) => new Vector2(r, y)).reverse(), 40), clay('steel')))
  mirror.add(solid(blob(0.2, 0.14, 0.2, 2, 24), clay('mintDeep'), 0, 0.02, 0))
  mirror.position.set(0, 0.74, 0.86)
  mirror.rotation.x = Math.PI / 2 - 0.28
  skull.add(mirror)

  for (const side of [-1, 1]) skull.add(solid(blob(0.3, 0.7, 0.62, 2.6, 36), clay('mintDeep'), side * 1.14, -0.04, 0))

  // Face
  const eyes: Mesh[] = []
  for (const side of [-1, 1]) {
    const cx = side * 0.4
    const eye =
      mood === 'happy'
        ? solid(tube(arc(cx, 0.03, 0.15, 0.16, Math.PI, 0), 0.036), clay('brown'))
        : solid(blob(0.17, 0.25, 0.08, 2, 24), clay('brown'), ...onFace(cx, 0.07, 0).toArray())
    // Blinking squashes the eye towards its own middle, not the centre of the head
    if (mood === 'happy') {
      eye.geometry.translate(0, -0.1, 0)
      eye.position.y = 0.1
    }
    eyes.push(moving(eye))
    skull.add(eye)
  }
  skull.add(
    mood === 'happy'
      ? solid(tube(arc(0, -0.13, 0.2, 0.15, Math.PI, Math.PI * 2), 0.036), clay('brown'))
      : solid(blob(0.17, 0.12, 0.07, 2, 24), clay('brown'), ...onFace(0, -0.25, 0).toArray()),
  )
  for (const side of [-1, 1]) skull.add(solid(blob(0.24, 0.14, 0.05, 2, 24), clay('peach'), ...onFace(side * 0.62, -0.16, -0.005).toArray()))

  let waveStart = -1
  let wantsWave = false
  let nextBlink = 2.4

  const mascot: Mascot = {
    root,
    head,
    armL,
    armR,
    look: { x: 0, y: 0 },
    tilt: 0,
    wave() {
      wantsWave = true
    },
    update(t, dt) {
      head.rotation.y = damp(head.rotation.y, mascot.look.x * 0.5, 5, dt)
      head.rotation.x = damp(head.rotation.x, mascot.look.y * 0.24, 5, dt)
      head.rotation.z = damp(head.rotation.z, mascot.tilt - mascot.look.x * 0.05, 5, dt)

      if (wantsWave) {
        // A second click mid-wave keeps waving instead of jumping back to the start
        if (waveStart < 0 || t - waveStart > WAVE_SECONDS) waveStart = t
        wantsWave = false
      }
      const since = waveStart < 0 ? WAVE_SECONDS : t - waveStart
      const waving = since < WAVE_SECONDS
      armL.rotation.z = damp(armL.rotation.z, -(waving ? ARM_UP + Math.sin(since * 11) * 0.26 : ARM_REST + Math.sin(t * 1.3) * 0.03), waving ? 13 : 7, dt)
      armR.rotation.z = damp(armR.rotation.z, ARM_REST + Math.sin(t * 1.3 + 0.8) * 0.03, 7, dt)

      if (t > nextBlink + 0.16) nextBlink = t + 2.2 + Math.random() * 3.2
      const open = t < nextBlink ? 1 : Math.abs(((t - nextBlink) / 0.16) * 2 - 1)
      for (const eye of eyes) eye.scale.y = 0.12 + 0.88 * Math.min(open, 1)
    },
  }
  return mascot
}
