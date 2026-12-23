import {
  BufferAttribute,
  CanvasTexture,
  CatmullRomCurve3,
  ExtrudeGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  PlaneGeometry,
  Shape,
  SphereGeometry,
  TubeGeometry,
  Vector3,
  type BufferGeometry,
  type Material,
} from 'three'

/** The clay colours of the page (index.css), as the 3D objects wear them. The same in both themes: only the light changes. */
export const CLAY = {
  mint: '#a3cdbb',
  mintDeep: '#7db29d',
  cream: '#fbeed9',
  sand: '#eed9bd',
  white: '#fbf8f1',
  sky: '#a6c3e2',
  skyDeep: '#7fa3cd',
  peach: '#f3bfa5',
  butter: '#f3e2ba',
  brown: '#4d3a30',
  steel: '#c9cfd4',
  skin: '#dba67f',
  hair: '#54433a',
  alert: '#e88f7c',
} as const

export type ClayColor = keyof typeof CLAY

/** One material per colour and scene: matte, with the soft bright edge that reads as clay. */
export function createPalette() {
  const cache = new Map<ClayColor, MeshPhysicalMaterial>()
  return (color: ClayColor) => {
    let material = cache.get(color)
    if (!material) {
      material = new MeshPhysicalMaterial({
        color: CLAY[color],
        roughness: color === 'steel' ? 0.35 : 0.68,
        metalness: color === 'steel' ? 0.25 : 0,
        sheen: 0.35,
        sheenRoughness: 0.6,
        sheenColor: '#ffffff',
      })
      cache.set(color, material)
    }
    return material
  }
}
export type Palette = ReturnType<typeof createPalette>

export function solid(geometry: BufferGeometry, material: Material, x = 0, y = 0, z = 0): Mesh {
  const mesh = new Mesh(geometry, material)
  mesh.position.set(x, y, z)
  mesh.castShadow = true
  mesh.receiveShadow = true
  return mesh
}

/**
 * A superellipsoid: n = 2 is an egg, higher n is a softer and softer box. Normals come from the
 * surface equation, so it is smooth with no seam.
 */
export function blob(width: number, height: number, depth: number, n = 2.6, segments = 48): BufferGeometry {
  const geometry = new SphereGeometry(1, segments, Math.round(segments * 0.7))
  const position = geometry.attributes.position as BufferAttribute
  const normal = geometry.attributes.normal as BufferAttribute
  const half = [width / 2, height / 2, depth / 2]
  const p = new Vector3()
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i)
    p.multiplyScalar((Math.abs(p.x) ** n + Math.abs(p.y) ** n + Math.abs(p.z) ** n) ** (-1 / n))
    position.setXYZ(i, p.x * half[0], p.y * half[1], p.z * half[2])
    const slope = (v: number, h: number) => (Math.sign(v) * Math.abs(v) ** (n - 1)) / h
    p.set(slope(p.x, half[0]), slope(p.y, half[1]), slope(p.z, half[2])).normalize()
    normal.setXYZ(i, p.x, p.y, p.z)
  }
  return geometry
}

/** Height of a blob's front surface above its centre at (x, y). */
export function blobFront(x: number, y: number, width: number, height: number, depth: number, n: number): number {
  const rest = 1 - Math.abs((2 * x) / width) ** n - Math.abs((2 * y) / height) ** n
  return (depth / 2) * Math.max(rest, 0) ** (1 / n)
}

export function tube(points: Vector3[], radius: number, closed = false, segments = 40): BufferGeometry {
  return new TubeGeometry(new CatmullRomCurve3(points, closed), segments, radius, 10, closed)
}

/** An extruded shape with fat rounded edges, centred on z. */
export function slab(shape: Shape, depth: number, bevel: number): BufferGeometry {
  const geometry = new ExtrudeGeometry(shape, {
    depth: Math.max(depth - bevel * 2, 0.001),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelOffset: -bevel,
    bevelSegments: 5,
    curveSegments: 16,
  })
  geometry.translate(0, 0, -depth / 2 + bevel)
  return geometry
}

/** The page's chat bubble. tail: which bottom corner points at the speaker. */
export function bubbleShape(width: number, height: number, tail: 'left' | 'right'): Shape {
  const s = tail === 'right' ? 1 : -1
  const w = width / 2
  const h = height / 2
  const r = Math.min(0.2, h * 0.7)
  const shape = new Shape()
  shape.moveTo(-s * (w - r), h)
  shape.lineTo(s * (w - r), h)
  shape.quadraticCurveTo(s * w, h, s * w, h - r)
  shape.lineTo(s * w, -h + r * 0.5)
  shape.quadraticCurveTo(s * w, -h - 0.08, s * (w + 0.04), -h - 0.2)
  shape.quadraticCurveTo(s * (w - 0.16), -h - 0.14, s * (w - 0.32), -h)
  shape.lineTo(-s * (w - r), -h)
  shape.quadraticCurveTo(-s * w, -h, -s * w, -h + r)
  shape.lineTo(-s * w, h - r)
  shape.quadraticCurveTo(-s * w, h, -s * (w - r), h)
  return shape
}

/** The soft contact shadow under something that hovers. */
export function groundShadow(width: number, depth: number): Mesh<PlaneGeometry, MeshBasicMaterial> {
  const size = 128
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')
  if (ctx) {
    const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
    gradient.addColorStop(0, 'rgba(4,18,14,1)')
    gradient.addColorStop(0.45, 'rgba(4,18,14,0.45)')
    gradient.addColorStop(1, 'rgba(4,18,14,0)')
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, size, size)
  }
  const material = new MeshBasicMaterial({ map: new CanvasTexture(canvas), transparent: true, depthWrite: false, opacity: 0.3 })
  const mesh = new Mesh(new PlaneGeometry(width, depth), material)
  mesh.rotation.x = -Math.PI / 2
  return mesh
}

/** Move `from` towards `to` at a rate that does not depend on the frame rate. */
export function damp(from: number, to: number, rate: number, dt: number): number {
  return to + (from - to) * Math.exp(-rate * dt)
}

/** 0 before a, 1 after b, eased in between. */
export function ramp(value: number, a: number, b: number): number {
  const t = Math.min(Math.max((value - a) / (b - a), 0), 1)
  return t * t * (3 - 2 * t)
}

/** 0 to 1 with a small overshoot, for things that pop in. */
export function pop(value: number, a: number, b: number): number {
  const t = Math.min(Math.max((value - a) / (b - a), 0), 1)
  return 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2
}
