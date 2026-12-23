import { BufferAttribute, Mesh, MeshPhysicalMaterial, type BufferGeometry, type Material, type Object3D } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

/** Mark a mesh that is animated on its own, so `bake` leaves it alone. Groups never need it. */
export function moving<T extends Object3D>(object: T): T {
  object.userData.moves = true
  return object
}

/**
 * Join the clay meshes that sit in the same group and share a colour into one. The models are built
 * from hundreds of small parts; the GPU then gets a few dozen draw calls instead, and groups still
 * move as before.
 */
export function bake(parent: Object3D): void {
  const byMaterial = new Map<Material, Mesh[]>()
  for (const child of [...parent.children]) {
    if (child instanceof Mesh) {
      if (child.userData.moves || child.children.length || !(child.material instanceof MeshPhysicalMaterial)) continue
      const list = byMaterial.get(child.material)
      if (list) list.push(child)
      else byMaterial.set(child.material, [child])
    } else bake(child)
  }
  for (const [material, meshes] of byMaterial) {
    if (meshes.length < 2) continue
    const merged = mergeGeometries(meshes.map(flatten))
    parent.remove(...meshes)
    const mesh = new Mesh(merged, material)
    mesh.castShadow = mesh.receiveShadow = true
    parent.add(mesh)
  }
}

/** The mesh's geometry in its parent's space, with the same attributes for every shape. */
function flatten(mesh: Mesh): BufferGeometry {
  mesh.updateMatrix()
  const geometry = mesh.geometry.applyMatrix4(mesh.matrix)
  geometry.deleteAttribute('uv')
  if (!geometry.index) {
    const count = geometry.attributes.position.count
    geometry.setIndex(new BufferAttribute(Uint32Array.from({ length: count }, (_, i) => i), 1))
  }
  return geometry
}
