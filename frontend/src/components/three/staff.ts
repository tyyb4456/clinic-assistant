import { CapsuleGeometry, CylinderGeometry, Group, TorusGeometry, Vector3 } from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { blob, blobFront, damp, solid, tube, type Palette } from './clay'

const FACE = { w: 1.02, h: 1.06, d: 0.94, n: 2.3 }
const onFace = (x: number, y: number, lift = 0.01) => new Vector3(x, y, blobFront(x, y, FACE.w, FACE.h, FACE.d, FACE.n) + lift)

export interface Staff {
  root: Group
  head: Group
  /** 0: at rest. 1: turned to the assistant with a hand raised. */
  greeting: number
  update(t: number, dt: number): void
}

/** The clinic's own person at the front desk: headset on, ready to take over. */
export function createStaff(clay: Palette): Staff {
  const root = new Group()
  root.add(solid(blob(1.2, 1.3, 0.8, 2.6), clay('sky'), 0, -0.1, 0))
  root.add(solid(new CylinderGeometry(0.17, 0.2, 0.3, 24), clay('skin'), 0, 0.6, 0))
  for (const side of [-1, 1]) {
    const collar = solid(blob(0.34, 0.16, 0.16, 2.4, 24), clay('white'), side * 0.16, 0.45, 0.27)
    collar.rotation.z = side * 0.5
    root.add(collar)
  }
  root.add(solid(new RoundedBoxGeometry(0.26, 0.12, 0.04, 3, 0.02), clay('white'), 0.28, 0.16, 0.39))

  function createArm(side: number): Group {
    const arm = new Group()
    arm.position.set(side * 0.52, 0.28, 0.05)
    arm.add(solid(new CapsuleGeometry(0.15, 0.4, 8, 24), clay('sky'), 0, -0.26, 0))
    arm.add(solid(blob(0.25, 0.3, 0.2, 2.2, 24), clay('skin'), 0, -0.64, 0))
    root.add(arm)
    return arm
  }
  const near = createArm(-1)
  const far = createArm(1)
  // The other hand rests on the desk
  far.rotation.set(-0.75, 0, -0.2)

  const head = new Group()
  head.position.y = 1.12
  root.add(head)
  head.add(solid(blob(FACE.w, FACE.h, FACE.d, FACE.n), clay('skin')))
  head.add(solid(blob(1.2, 1.12, 1.0, 2.4), clay('hair'), 0, 0.1, -0.17))
  const fringe = solid(blob(1.06, 0.4, 0.5, 2.3, 36), clay('hair'), 0.03, 0.42, 0.2)
  fringe.rotation.z = -0.1
  head.add(fringe)
  for (const side of [-1, 1]) head.add(solid(blob(0.24, 0.86, 0.56, 2.4, 32), clay('hair'), side * 0.5, -0.12, -0.02))

  for (const side of [-1, 1]) {
    head.add(solid(blob(0.1, 0.14, 0.05, 2, 20), clay('brown'), ...onFace(side * 0.19, 0.04, 0).toArray()))
    head.add(solid(blob(0.15, 0.09, 0.04, 2, 20), clay('alert'), ...onFace(side * 0.3, -0.12, -0.004).toArray()))
  }
  const smile = [-0.13, -0.07, 0, 0.07, 0.13].map((x) => onFace(x, -0.21 + x * x * 3.6))
  head.add(solid(tube(smile, 0.022, false, 20), clay('brown')))

  // Headset
  head.add(solid(new TorusGeometry(0.64, 0.05, 12, 40, Math.PI), clay('white'), 0, 0.06, -0.02))
  for (const side of [-1, 1]) head.add(solid(blob(0.18, 0.38, 0.36, 2.4, 28), clay('mintDeep'), side * 0.64, 0, 0))
  head.add(solid(tube([new Vector3(-0.66, -0.14, 0.08), new Vector3(-0.56, -0.32, 0.34), new Vector3(-0.26, -0.33, 0.52)], 0.022, false, 24), clay('steel')))
  head.add(solid(blob(0.12, 0.09, 0.09, 2, 16), clay('brown'), -0.24, -0.33, 0.53))

  const staff: Staff = {
    root,
    head,
    greeting: 0,
    update(t, dt) {
      const g = staff.greeting
      head.rotation.y = damp(head.rotation.y, -0.25 - g * 0.3, 5, dt)
      head.rotation.z = damp(head.rotation.z, g * 0.07 + Math.sin(t * 1.1) * 0.02, 5, dt)
      near.rotation.z = damp(near.rotation.z, -0.3 - g * (1.55 + Math.sin(t * 7) * 0.1), 7, dt)
      near.rotation.x = damp(near.rotation.x, -0.35 * (1 - g), 7, dt)
    },
  }
  return staff
}
