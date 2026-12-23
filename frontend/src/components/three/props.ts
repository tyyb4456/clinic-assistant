import { CylinderGeometry, Group, Shape, TorusGeometry, Vector3 } from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { blob, bubbleShape, slab, solid, tube, type ClayColor, type Palette } from './clay'

const box = (w: number, h: number, d: number, r: number) => new RoundedBoxGeometry(w, h, d, 4, Math.min(r, w / 2, h / 2, d / 2))

/** A line of "text": a raised pill. */
function line(clay: Palette, color: ClayColor, width: number, x: number, y: number, z: number, height = 0.055) {
  return solid(box(width, height, 0.04, 0.02), clay(color), x + width / 2, y, z)
}

/** One of the clinic's documents. */
export function createDocument(clay: Palette, accent: ClayColor = 'skyDeep', paper: ClayColor = 'white'): Group {
  const group = new Group()
  group.add(solid(box(0.78, 1, 0.1, 0.05), clay(paper)))
  group.add(solid(box(0.22, 0.2, 0.05, 0.025), clay(accent), -0.2, 0.28, 0.055))
  group.add(line(clay, accent, 0.26, 0, 0.33, 0.055))
  group.add(line(clay, 'sand', 0.2, 0, 0.23, 0.055))
  for (const [i, width] of [0.54, 0.46, 0.54, 0.34].entries()) group.add(line(clay, 'sand', width, -0.28, 0.03 - i * 0.12, 0.055))
  return group
}

export function createCheck(clay: Palette, size = 1): Group {
  const group = new Group()
  group.add(solid(new CylinderGeometry(0.22, 0.22, 0.1, 36).rotateX(Math.PI / 2), clay('mint')))
  group.add(solid(tube([new Vector3(-0.1, 0, 0.07), new Vector3(-0.03, -0.075, 0.07), new Vector3(0.11, 0.085, 0.07)], 0.028, false, 20), clay('white')))
  group.scale.setScalar(size)
  return group
}

export function createBubble(clay: Palette, width: number, height: number, color: ClayColor, tail: 'left' | 'right', lines: number[], ink: ClayColor): Group {
  const group = new Group()
  group.add(solid(slab(bubbleShape(width, height, tail), 0.16, 0.055), clay(color)))
  const top = ((lines.length - 1) * 0.14) / 2
  lines.forEach((w, i) => group.add(line(clay, ink, w, -width / 2 + 0.16, top - i * 0.14, 0.085)))
  return group
}

/** The chat window: patient's question, then the assistant's answer. */
export function createChatWindow(clay: Palette) {
  const root = new Group()
  root.add(solid(box(2.5, 2.5, 0.2, 0.1), clay('white')))
  root.add(solid(box(2.5, 0.4, 0.24, 0.1), clay('sand'), 0, 1.05, 0.01))
  for (const [i, color] of (['skyDeep', 'peach', 'mintDeep'] as const).entries()) root.add(solid(blob(0.12, 0.12, 0.1, 2, 20), clay(color), -1.04 + i * 0.18, 1.05, 0.13))

  const question = createBubble(clay, 1.35, 0.52, 'sky', 'right', [0.95, 0.6], 'white')
  question.position.set(0.4, 0.42, 0.2)
  const answer = createBubble(clay, 1.55, 0.66, 'butter', 'left', [1.15, 1.22, 0.7], 'sand')
  answer.position.set(-0.32, -0.46, 0.2)
  const typing = new Group()
  const dots = [-0.15, 0, 0.15].map((x) => solid(blob(0.1, 0.1, 0.1, 2, 16), clay('mintDeep'), x, 0, 0))
  typing.add(...dots)
  typing.position.set(-0.78, -0.46, 0.2)
  root.add(question, answer, typing)
  return { root, question, answer, typing, dots }
}

export function createCalendar(clay: Palette): Group {
  const group = new Group()
  group.add(solid(box(0.95, 0.9, 0.14, 0.07), clay('white')))
  group.add(solid(box(0.95, 0.24, 0.17, 0.07), clay('peach'), 0, 0.33, 0.005))
  for (const x of [-0.26, 0.26]) group.add(solid(new TorusGeometry(0.075, 0.028, 10, 24).rotateY(Math.PI / 2), clay('mintDeep'), x, 0.46, 0))
  for (let row = 0; row < 3; row++)
    for (let col = 0; col < 4; col++) {
      group.add(solid(box(0.13, 0.12, 0.05, 0.025), clay(row === 1 && col === 2 ? 'mintDeep' : 'sand'), -0.3 + col * 0.2, 0.08 - row * 0.18, 0.075))
    }
  return group
}

/** A wall clock that shows the visitor's own time. */
export function createClock(clay: Palette) {
  const root = new Group()
  root.add(solid(new CylinderGeometry(0.48, 0.48, 0.12, 56).rotateX(Math.PI / 2), clay('white')))
  root.add(solid(new TorusGeometry(0.48, 0.09, 18, 64), clay('sand')))
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2
    root.add(solid(blob(0.06, 0.06, 0.04, 2, 12), clay('sand'), Math.cos(a) * 0.33, Math.sin(a) * 0.33, 0.07))
  }
  const hand = (length: number, width: number) => {
    const pivot = new Group()
    pivot.add(solid(box(width, length, 0.04, 0.02), clay('mintDeep'), 0, length / 2 - 0.03, 0.09))
    root.add(pivot)
    return pivot
  }
  const hour = hand(0.23, 0.065)
  const minute = hand(0.32, 0.045)
  root.add(solid(blob(0.1, 0.1, 0.08, 2, 16), clay('brown'), 0, 0, 0.1))
  function setTime(date: Date) {
    const minutes = date.getMinutes() + date.getSeconds() / 60
    minute.rotation.z = (-minutes / 60) * Math.PI * 2
    hour.rotation.z = (-(date.getHours() + minutes / 60) / 12) * Math.PI * 2
  }
  return { root, setTime }
}

/** Safety: a shield with a heart. */
export function createShield(clay: Palette): Group {
  const shieldShape = (s: number) => {
    const shape = new Shape()
    shape.moveTo(0, 0.52 * s)
    shape.bezierCurveTo(0.14 * s, 0.42 * s, 0.3 * s, 0.38 * s, 0.44 * s, 0.38 * s)
    shape.bezierCurveTo(0.48 * s, -0.08 * s, 0.32 * s, -0.36 * s, 0, -0.54 * s)
    shape.bezierCurveTo(-0.32 * s, -0.36 * s, -0.48 * s, -0.08 * s, -0.44 * s, 0.38 * s)
    shape.bezierCurveTo(-0.3 * s, 0.38 * s, -0.14 * s, 0.42 * s, 0, 0.52 * s)
    return shape
  }
  const heart = new Shape()
  heart.moveTo(0, -0.18)
  heart.bezierCurveTo(-0.28, 0.02, -0.2, 0.2, -0.09, 0.19)
  heart.bezierCurveTo(-0.03, 0.18, 0, 0.13, 0, 0.09)
  heart.bezierCurveTo(0, 0.13, 0.03, 0.18, 0.09, 0.19)
  heart.bezierCurveTo(0.2, 0.2, 0.28, 0.02, 0, -0.18)
  const group = new Group()
  group.add(solid(slab(shieldShape(1.1), 0.2, 0.07), clay('mintDeep')))
  group.add(solid(slab(shieldShape(0.84), 0.12, 0.04), clay('cream'), 0, 0, 0.08))
  group.add(solid(slab(heart, 0.12, 0.035), clay('peach'), 0, 0, 0.15))
  return group
}

/** An open tray the documents land in. */
export function createTray(clay: Palette): Group {
  const group = new Group()
  group.add(solid(box(1.5, 0.14, 1, 0.06), clay('mintDeep'), 0, 0, 0))
  group.add(solid(box(1.5, 0.42, 0.12, 0.06), clay('mint'), 0, 0.15, 0.48))
  group.add(solid(box(1.5, 0.72, 0.12, 0.06), clay('mintDeep'), 0, 0.3, -0.48))
  for (const x of [-0.72, 0.72]) group.add(solid(box(0.12, 0.42, 1, 0.06), clay('mint'), x, 0.15, 0))
  return group
}

/** A magnifying glass, for the page that isn't there. */
export function createMagnifier(clay: Palette): Group {
  const group = new Group()
  group.add(solid(new TorusGeometry(0.32, 0.07, 16, 48), clay('skyDeep')))
  group.add(solid(new CylinderGeometry(0.3, 0.3, 0.03, 40).rotateX(Math.PI / 2), clay('sky')))
  group.add(solid(new CylinderGeometry(0.055, 0.075, 0.55, 20), clay('sand'), 0, -0.66, 0))
  return group
}
