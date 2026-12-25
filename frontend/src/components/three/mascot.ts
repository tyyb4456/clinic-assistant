import { CylinderGeometry, Group, LatheGeometry, MathUtils, SphereGeometry, Vector3, type Mesh } from 'three'
import { moving } from './bake'
import { blob, blobFront, cloth, damp, loft, ramp, roundedShape, smooth, solid, stroke, type Palette } from './clay'

/** Coat outline, from inside the hem round its edge and up to the collar: [radius, y]. */
const COAT = smooth(
  [[0.72, -1.2], [0.8, -1.275], [0.89, -1.28], [0.945, -1.21], [0.935, -1.08], [0.88, -0.8], [0.8, -0.4], [0.71, -0.02], [0.59, 0.19], [0.36, 0.33]],
  38,
)
const COAT_DEPTH = 0.82
const SKULL = { w: 2.3, h: 1.84, d: 1.8, n: 2.7 }
const FACE = { w: 1.86, h: 1.32, d: 0.9, n: 3.2, z: 0.5 }

/** The coat's front surface at (x, y), so buttons, pockets and lapels lie on it. */
function coatFront(x: number, y: number): number {
  let radius = COAT[COAT.length - 1].x
  // From the top down, so the outside of the hem wins over its inside
  for (let i = COAT.length - 1; i > 0; i--) {
    const [low, high] = [COAT[i - 1], COAT[i]]
    if (y >= low.y && y <= high.y) {
      radius = MathUtils.lerp(low.x, high.x, (y - low.y) / (high.y - low.y))
      break
    }
  }
  return COAT_DEPTH * Math.sqrt(Math.max(radius * radius - x * x, 0))
}
const onCoat = (x: number, y: number, lift: number) => new Vector3(x, y, coatFront(x, y) + lift)

const skullFront = (x: number, y: number) => blobFront(x, y, SKULL.w, SKULL.h, SKULL.d, SKULL.n)
const onFace = (x: number, y: number, lift = 0.004) => new Vector3(x, y, FACE.z + blobFront(x, y, FACE.w, FACE.h, FACE.d, FACE.n) + lift)

/** A point of a superellipse with half axes 1: n = 2 is a circle, higher n a softer and softer box. */
function squircle(angle: number, n: number): [number, number] {
  const round = (v: number) => Math.sign(v) * Math.abs(v) ** (2 / n)
  return [round(Math.cos(angle)), round(Math.sin(angle))]
}
const turn = (i: number, steps: number) => (i / steps) * Math.PI * 2

function arc(cx: number, cy: number, rx: number, ry: number, from: number, to: number): Vector3[] {
  return Array.from({ length: 13 }, (_, i) => {
    const a = MathUtils.lerp(from, to, i / 12)
    return onFace(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry)
  })
}

/** The rim of the visor: it grows out of the helmet without a crease and rolls in over the screen. */
function visorRim() {
  // [in from the outer edge, height above the helmet]
  const profile = smooth([[-0.03, -0.012], [0, -0.004], [0.035, 0.008], [0.085, 0.06], [0.135, 0.13], [0.175, 0.155], [0.208, 0.135], [0.222, 0.085], [0.222, 0]], 22)
  return loft(
    profile.map(({ x: inset, y: height }) =>
      Array.from({ length: 96 }, (_, i) => {
        const [c, s] = squircle(turn(i, 96), 3.4)
        const [x, y] = [c * (1.04 - inset), s * (0.78 - inset)]
        return new Vector3(x, y, skullFront(x, y) + height)
      }),
    ),
  )
}

/** The headband: a strap lying on the helmet, a little higher in front. */
function headband() {
  // [across the strap, height above the helmet]
  const profile = smooth([[-0.09, -0.02], [-0.08, 0.003], [-0.05, 0.013], [0, 0.017], [0.05, 0.013], [0.08, 0.003], [0.09, -0.02]], 12)
  const { w, h, d, n } = SKULL
  const slope = (v: number, half: number) => (Math.sign(v) * Math.abs(v / half) ** (n - 1)) / half
  return loft(
    profile.map(({ x: across, y: height }) =>
      Array.from({ length: 96 }, (_, i) => {
        const [c, s] = squircle(-turn(i, 96), n)
        const y = 0.63 + s * 0.09 + across
        const size = (1 - (y / (h / 2)) ** n) ** (1 / n)
        const point = new Vector3((c * size * w) / 2, y, (s * size * d) / 2)
        const normal = new Vector3(slope(point.x, w / 2), slope(point.y, h / 2), slope(point.z, d / 2)).normalize()
        return point.addScaledVector(normal, height)
      }),
    ),
  )
}

/** A soft round patch on the face. */
function cheek(cx: number, cy: number, rx: number, ry: number) {
  return loft(
    [1, 0.94, 0.8, 0.55, 0.28, 0.001].map((r) =>
      Array.from({ length: 36 }, (_, i) => onFace(cx + Math.cos(turn(i, 36)) * rx * r, cy + Math.sin(turn(i, 36)) * ry * r, 0.018 * (1 - r ** 6) - 0.004)),
    ),
  )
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
  const shell = clay('mint', 'satin')
  const shellDeep = clay('mintDeep', 'satin')
  const ink = clay('brown', 'gloss')
  const tubing = clay('skyDeep', 'gloss')
  const coat = clay('coat')
  const steel = clay('steel')

  // ---- Body
  const coatGeometry = new LatheGeometry(COAT, 56)
  coatGeometry.scale(1, 1, COAT_DEPTH)
  coatGeometry.computeVertexNormals()
  root.add(solid(coatGeometry, coat))
  root.add(solid(blob(1.5, 1.0, 1.22, 2.1), shell, 0, -1.2, 0))
  root.add(solid(new CylinderGeometry(0.33, 0.38, 0.34, 40), shellDeep, 0, 0.34, 0))

  // Shirt in the coat's opening, collar and lapels over it, the placket below
  root.add(solid(cloth(roundedShape([[-0.27, 0.325], [0.27, 0.325], [0, -0.4]], 0.02), 0.012, (x, y) => coatFront(x, y) + 0.02), shell))
  for (const side of [-1, 1]) {
    const piece = (points: [number, number][], thickness: number, lift: number) =>
      solid(cloth(roundedShape(points.map(([x, y]) => [side * x, y]), 0.045), thickness, (x, y) => coatFront(x, y) + lift), coat)
    root.add(piece([[0.13, 0.08], [0.27, 0], [0.46, -0.03], [0.41, -0.16], [0.03, -0.47], [-0.005, -0.42]], 0.06, 0.03))
    root.add(piece([[0.21, 0.3], [0.33, 0.27], [0.5, 0.05], [0.31, -0.02], [0.12, 0.05]], 0.06, 0.055))
    root.add(piece([[0.27, -0.72], [0.63, -0.72], [0.62, -1.04], [0.28, -1.04]], 0.045, 0.01))
    root.add(piece([[0.26, -0.7], [0.64, -0.7], [0.64, -0.785], [0.26, -0.785]], 0.05, 0.03))
  }
  // The collar round the back of the neck
  const nape = Array.from({ length: 15 }, (_, i) => {
    const a = MathUtils.lerp(-0.2, Math.PI + 0.2, i / 14)
    return new Vector3(Math.cos(a) * 0.41, 0.3 + Math.sin(a) * 0.05, -Math.sin(a) * 0.36)
  })
  root.add(solid(stroke(nape, 0.07, 28), coat))
  root.add(solid(stroke(Array.from({ length: 8 }, (_, i) => onCoat(0, MathUtils.lerp(-0.5, -1.17, i / 7), -0.004)), 0.011, 16), clay('sand')))
  for (const y of [-0.63, -0.9]) root.add(solid(blob(0.12, 0.12, 0.07, 2, 20), clay('sand', 'satin'), 0.11, y, coatFront(0.11, y) + 0.015))

  // Stethoscope: round the collar and down both sides, lying on the coat
  const side = (s: number, end: number) => ([[0.44, 0.19], [0.485, 0.03], [0.485, -0.15], [0.45, end]] as const).map(([x, y]) => onCoat(s * x, y, 0.1))
  const behind = [[-0.4, 0.37, 0.05], [-0.33, 0.42, -0.28], [0, 0.44, -0.42], [0.33, 0.42, -0.28], [0.4, 0.37, 0.05]].map(([x, y, z]) => new Vector3(x, y, z))
  root.add(solid(stroke([...side(-1, -0.34).reverse(), ...behind, ...side(1, -0.4)], 0.042, 84), tubing))
  const chestPiece = new Group()
  const bell = smooth([[0, 0.05], [0.09, 0.05], [0.135, 0.035], [0.15, 0], [0.135, -0.035], [0, -0.04]], 18).reverse()
  chestPiece.add(solid(new LatheGeometry(bell, 30), steel))
  chestPiece.add(solid(blob(0.18, 0.05, 0.18, 2, 24), tubing, 0, 0.045, 0))
  chestPiece.position.copy(onCoat(0.45, -0.5, 0.09))
  chestPiece.rotation.set(Math.PI / 2 - 0.16, 0, -0.45)
  root.add(chestPiece)
  const fork = [[-0.56, -0.62], [-0.565, -0.5], [-0.52, -0.39], [-0.45, -0.345], [-0.38, -0.39], [-0.335, -0.5], [-0.34, -0.62]].map(([x, y]) => onCoat(x, y, 0.085))
  root.add(solid(stroke(fork, 0.025), steel))
  root.add(solid(blob(0.12, 0.13, 0.11, 2.3, 24), tubing, ...onCoat(-0.45, -0.345, 0.09).toArray()))
  for (const tip of [fork[0], fork[6]]) root.add(solid(new SphereGeometry(0.045, 16, 12), ink, tip.x, tip.y, tip.z))

  // ---- Arms: each hangs from its shoulder, so turning the group swings it
  const sleeve = smooth([[0, 0.2], [0.11, 0.17], [0.19, 0.06], [0.205, -0.15], [0.215, -0.4], [0.24, -0.6], [0.235, -0.665], [0.2, -0.68], [0.17, -0.64], [0.15, -0.5]], 28).reverse()
  function createArm(side: number) {
    const arm = new Group()
    arm.position.set(side * 0.62, 0.02, 0.05)
    arm.add(solid(new LatheGeometry(sleeve, 32), coat))
    const hand = new Group()
    hand.position.y = -0.8
    hand.add(solid(blob(0.37, 0.44, 0.27, 2.2, 32), shell, 0, -0.04, 0))
    const thumb = solid(blob(0.15, 0.3, 0.16, 2.1, 22), shell, -side * 0.19, -0.03, 0.03)
    thumb.rotation.z = -side * 0.55
    hand.add(thumb)
    arm.add(hand)
    arm.rotation.z = side * ARM_REST
    root.add(arm)
    return { arm, hand }
  }
  const { arm: armL, hand: handL } = createArm(-1)
  const { arm: armR, hand: handR } = createArm(1)

  // ---- Head, turning on the neck
  const head = new Group()
  head.position.y = 0.42
  const skull = new Group()
  skull.position.y = 0.82
  head.add(skull)
  root.add(head)

  skull.add(solid(blob(SKULL.w, SKULL.h, SKULL.d, SKULL.n, 64), shell))
  skull.add(solid(blob(FACE.w, FACE.h, FACE.d, FACE.n, 56), clay('cream', 'gloss'), 0, 0, FACE.z))
  skull.add(solid(visorRim(), shell))
  skull.add(solid(headband(), shellDeep))

  const mirror = new Group()
  const dish = smooth([[0, 0.005], [0.12, 0.012], [0.24, 0.05], [0.305, 0.085], [0.345, 0.06], [0.345, -0.01], [0.27, -0.06], [0, -0.07]], 32).reverse()
  mirror.add(solid(new LatheGeometry(dish, 44), steel))
  mirror.add(solid(blob(0.19, 0.13, 0.19, 2.1, 24), shellDeep, 0, 0.03, 0))
  mirror.add(solid(new CylinderGeometry(0.13, 0.16, 0.22, 32), shellDeep, 0, -0.16, 0))
  mirror.position.set(0, 0.8, 0.93)
  mirror.rotation.x = Math.PI / 2 - 0.28
  mirror.scale.setScalar(0.94)
  skull.add(mirror)

  // Ear pads: a rounded puck with a lighter cap
  const pad = smooth([[0, 0.12], [0.2, 0.12], [0.31, 0.095], [0.36, 0.02], [0.36, -0.12]], 16).reverse()
  for (const side of [-1, 1]) {
    const ear = new Group()
    ear.add(solid(new LatheGeometry(pad, 36), shellDeep))
    ear.add(solid(blob(0.42, 0.08, 0.42, 2, 28), shell, 0, 0.115, 0))
    ear.position.set(side * 1.15, -0.04, 0)
    ear.rotation.z = -side * (Math.PI / 2)
    skull.add(ear)
  }

  // Face
  const eyes: Mesh[] = []
  for (const side of [-1, 1]) {
    const cx = side * 0.4
    const eye =
      mood === 'happy'
        ? solid(stroke(arc(cx, 0.03, 0.15, 0.15, Math.PI * 0.97, Math.PI * 0.03), 0.037, 28), ink)
        : solid(blob(0.17, 0.25, 0.08, 2, 32), ink, ...onFace(cx, 0.07, 0).toArray())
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
      ? solid(stroke(arc(0, -0.13, 0.17, 0.14, Math.PI * 1.06, Math.PI * 1.94), 0.034, 28), ink)
      : solid(blob(0.17, 0.12, 0.07, 2, 20), ink, ...onFace(0, -0.25, 0).toArray()),
  )
  for (const side of [-1, 1]) skull.add(solid(cheek(side * 0.6, -0.17, 0.115, 0.07), clay('peach')))

  /** A raised hand turns its thumb up, towards the head. */
  const twist = (arm: Group, hand: Group, side: number) => {
    hand.rotation.y = side * Math.PI * ramp(Math.abs(arm.rotation.z), 0.9, 1.6)
  }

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

      twist(armL, handL, -1)
      twist(armR, handR, 1)

      if (t > nextBlink + 0.16) nextBlink = t + 2.2 + Math.random() * 3.2
      const open = t < nextBlink ? 1 : Math.abs(((t - nextBlink) / 0.16) * 2 - 1)
      for (const eye of eyes) eye.scale.y = 0.12 + 0.88 * Math.min(open, 1)
    },
  }
  return mascot
}
