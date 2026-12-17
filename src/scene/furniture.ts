import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

type XYZ = [number, number, number]
type Finish = THREE.MeshStandardMaterial

function finish(color: THREE.ColorRepresentation, roughness = 0.72, metalness = 0): Finish {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness })
}

// 浅色木纹沿板面延展。使用确定性的本地像素，离线、导出和重复试摆时纹理都一致。
function timber(color: THREE.ColorRepresentation): Finish {
  const width = 96
  const height = 64
  const pixels = new Uint8Array(width * height * 4)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const u = (2 * Math.PI * x) / width
      const v = (2 * Math.PI * y) / height
      const strand = v + 0.038 * Math.sin(u + v * 2) + 0.012 * Math.cos(2 * u - v)
      const tone = Math.round(
        241 + 6 * Math.cos(11 * strand) + 5 * Math.sin(23 * strand) + 3 * Math.cos(4 * v)
      )
      pixels.set([tone, tone, tone, 255], (y * width + x) * 4)
    }
  }
  const texture = new THREE.DataTexture(pixels, width, height)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.magFilter = THREE.LinearFilter
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
  const wood = finish(color, 0.59)
  wood.map = texture
  wood.addEventListener('dispose', () => texture.dispose())
  return wood
}

function signedPower(value: number, exponent: number): number {
  return Math.sign(value) * Math.pow(Math.abs(value), exponent)
}

// 超椭球截面让软包有柔和的鼓面。倾斜发生在包围盒内部，始终保留给定外廓。
function cushion(fullness: number, lean: number): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.5, 24, 16)
  const position = geo.getAttribute('position')
  for (let i = 0; i < position.count; i++) {
    const x = signedPower(2 * position.getX(i), fullness)
    const y = signedPower(2 * position.getY(i), fullness)
    const z = signedPower(2 * position.getZ(i), fullness)
    position.setXYZ(i, x / 2, y / 2, (z * (1 - Math.abs(lean)) + y * lean) / 2)
  }
  geo.computeVertexNormals()
  return geo
}

export function furniture(kind: string, w: number, d: number, h: number, color: string): THREE.Group {
  const root = new THREE.Group()
  root.name = kind
  const groups = new Map<Finish, THREE.BufferGeometry[]>()
  const base = new THREE.Color(color)
  const paint = finish(base)
  const shadow = finish(base.clone().multiplyScalar(0.72))
  const light = finish(base.clone().lerp(new THREE.Color('#fff7e8'), 0.34))
  const linen = finish('#f7f2e8', 0.92)
  const iron = finish('#494741', 0.45, 0.28)
  const brass = finish('#b29160', 0.4, 0.46)
  const oak = timber('#c9996d')
  const ends = [-1, 1] as const

  // 所有部件在单位家具空间内定位；各轴分别转成厘米后合批，根组只用于外部摆放。
  const point = ([x, y, z]: XYZ) => new THREE.Vector3(x * w, y * h, z * d)
  function part(geo: THREE.BufferGeometry, material: Finish): void {
    const pieces = groups.get(material) ?? []
    pieces.push(geo.index ? geo.toNonIndexed() : geo)
    groups.set(material, pieces)
  }

  function board(at: XYZ, size: XYZ, material: Finish, radius = 0.45): void {
    const [x, y, z] = point(at).toArray()
    const [width, height, depth] = point(size).toArray()
    const bevel = Math.min(radius, 0.46 * Math.min(width, height, depth))
    const geometry =
      bevel > 0
        ? new RoundedBoxGeometry(width, height, depth, 1, bevel)
        : new THREE.BoxGeometry(width, height, depth)
    part(geometry.translate(x, y, z), material)
  }

  function pillow(at: XYZ, size: XYZ, material: Finish, fullness = 0.37, lean = 0): void {
    const geo = cushion(fullness, lean)
    geo.scale(...point(size).toArray())
    geo.translate(...point(at).toArray())
    part(geo, material)
  }

  function spindle(
    at: XYZ,
    width: number,
    height: number,
    depth: number,
    material: Finish,
    taper = 1
  ): void {
    const geo = new THREE.CylinderGeometry(0.5, 0.5 * taper, 1, 24)
    geo.scale(width * w, height * h, depth * d)
    geo.translate(...point(at).toArray())
    part(geo, material)
  }

  function bar(from: XYZ, to: XYZ, radius: number, material: Finish, foot = 1): void {
    const start = point(from)
    const end = point(to)
    const direction = end.clone().sub(start)
    const geo = new THREE.CylinderGeometry(radius, radius * foot, direction.length(), 12)
    geo.applyQuaternion(
      new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize())
    )
    geo.translate(...start.lerp(end, 0.5).toArray())
    part(geo, material)
  }

  function feet(top: number, size: number, spread: number, material = oak): void {
    const radius = Math.min(w, d, h) * size
    for (const sx of ends) {
      for (const sz of ends) {
        const x = sx * 0.425
        const z = sz * 0.407
        const lift = (radius * 0.85) / h
        // 水平脚垫在 y=0 落地，消除倾斜圆柱端面穿过地板的情况。
        spindle([x, lift / 2, z], (1.45 * radius) / w, lift, (1.45 * radius) / d, material)
        bar([x, lift, z], [x * (1 - spread), top, z * (1 - spread)], radius, material, 0.72)
      }
    }
  }

  function storage(doors: boolean): void {
    const count = THREE.MathUtils.clamp(Math.round(w / (doors ? 50 : 65)), 2, 6)
    const step = 1 / count
    board([0, 0.037, 0], [0.94, 0.074, 0.91], shadow)
    board([0, 0.527, -0.027], [1, 0.906, 0.946], shadow)
    board([0, 0.985, 0], [1, 0.03, 1], doors ? paint : oak)
    for (let i = 0; i < count; i++) {
      const center = -0.5 + (i + 0.5) * step
      if (doors) {
        board([center, 0.526, 0.462], [step * 0.98, 0.886, 0.056], paint, 0.32)
        const side = i % 2 === 0 ? 1 : -1
        board([center + side * step * 0.373, 0.48, 0.494], [step * 0.035, 0.138, 0.012], brass)
      } else {
        for (const y of [0.302, 0.749]) {
          board([center, y, 0.461], [step * 0.982, 0.437, 0.056], paint)
          board([center, y + 0.121, 0.493], [step * 0.25, 0.026, 0.014], iron)
        }
      }
    }
  }

  switch (kind) {
    case 'bed': {
      feet(0.22, 0.029, 0.045)
      board([0, 0.254, 0], [1, 0.173, 1], oak, 1.55)
      board([0, 0.595, -0.469], [1, 0.81, 0.062], oak, 2.3)
      board([0, 0.737, -0.43], [0.93, 0.444, 0.036], light, 3)
      board([0, 0.429, 0.03], [0.984, 0.197, 0.92], linen, 4)
      const count = w < 118 ? 1 : 2
      for (let i = 0; i < count; i++) {
        const x = (i - (count - 1) / 2) * 0.456
        pillow([x, 0.588, -0.273], [count === 1 ? 0.73 : 0.433, 0.159, 0.225], linen, 0.46)
      }
      pillow([0, 0.535, 0.166], [0.999, 0.164, 0.668], paint, 0.225)
      pillow([0, 0.606, -0.103], [0.998, 0.078, 0.139], light, 0.285)
      pillow([0, 0.622, 0.344], [1, 0.046, 0.169], shadow, 0.23)
      for (const z of [0.28, 0.293]) {
        board([0, 0.645, z], [0.942, 0.003, 0.004], light, 0)
      }
      break
    }
    case 'stool': {
      // 旋转剖面保留圆凳的鼓面和包边，分别按外径和高度缩放。
      const profile = [
        [0, 0.74],
        [0.41, 0.74],
        [0.468, 0.75],
        [0.491, 0.775],
        [0.5, 0.82],
        [0.5, 0.91],
        [0.491, 0.949],
        [0.467, 0.974],
        [0.407, 0.987],
        [0.24, 0.997],
        [0, 1]
      ]
      const seat = new THREE.LatheGeometry(
        profile.map(([r, y]) => new THREE.Vector2(r, y)),
        48
      )
      part(seat.scale(w, h, d), paint)
      for (const y of [0.79, 0.94]) {
        const seam = new THREE.TorusGeometry(0.494, 0.006, 6, 48)
        part(
          seam
            .rotateX(Math.PI / 2)
            .scale(w, h, d)
            .translate(0, y * h, 0),
          shadow
        )
      }
      spindle([0, 0.716, 0], 0.89, 0.064, 0.89, oak)
      for (const sx of ends)
        for (const sz of ends) {
          const r = Math.min(w, d, h) * 0.052
          const lift = r / h
          spindle([sx * 0.294, lift / 2, sz * 0.294], (1.35 * r) / w, lift, (1.35 * r) / d, iron)
          bar([sx * 0.294, lift, sz * 0.294], [sx * 0.217, 0.7, sz * 0.217], r, oak, 0.72)
        }
      break
    }
    case 'armchair':
    case 'sofa': {
      feet(0.188, 0.033, 0.13)
      board([0, 0.256, -0.012], [0.969, 0.22, 0.94], shadow, 4)
      board([0, 0.62, -0.398], [0.975, 0.681, 0.204], paint, 6)
      for (const side of ends) {
        board([0.451 * side, 0.457, 0.007], [0.098, 0.575, 0.962], paint, 6)
      }
      const count = THREE.MathUtils.clamp(Math.round(w / 74), 1, 4)
      for (let i = 0; i < count; i++) {
        const x = ((i + 0.5) / count - 0.5) * 0.809
        pillow([x, 0.423, 0.089], [0.801 / count, 0.207, 0.822], paint, 0.275)
        pillow([x, 0.723, -0.253], [0.804 / count, 0.554, 0.326], paint, 0.32, -0.21)
      }
      if (kind === 'armchair') {
        pillow([0, 0.622, -0.013], [0.55, 0.236, 0.204], linen, 0.58, -0.23)
        break
      }
      for (const side of ends) {
        pillow([side * 0.293, 0.681, -0.009], [0.205, 0.362, 0.291], side > 0 ? light : linen, 0.49, -0.24)
      }
      break
    }
    case 'wardrobe':
    case 'cabinet':
      storage(kind === 'wardrobe')
      break
    case 'desk':
    case 'table': {
      const desk = kind === 'desk'
      const finishLeg = desk ? paint : oak
      const thick = THREE.MathUtils.clamp(3.1 / h, 0.035, 0.12)
      const apron = 1 - thick - 0.039
      for (const side of ends) {
        board([side * 0.425, apron, 0], [0.027, 0.08, 0.814], finishLeg)
        board([0, apron, side * 0.407], [0.85, 0.08, 0.033], finishLeg)
      }
      if (desk) {
        for (const x of ends)
          for (const z of ends) {
            board([0.425 * x, (1 - thick) / 2, 0.407 * z], [0.039, 1 - thick, 0.057], paint)
          }
      } else {
        feet(1 - thick, 0.038, 0.065)
      }
      board([0, 1 - thick / 2, 0], [1, thick, 1], paint, desk ? 0.65 : 2.1)
      break
    }
    case 'chair': {
      feet(0.444, 0.042, 0.26)
      board([0, 0.435, 0.052], [0.708, 0.067, 0.683], oak, 1.6)
      pillow([0, 0.501, 0.047], [1, 0.142, 0.906], paint, 0.32)
      pillow([0, 0.739, -0.363], [0.968, 0.522, 0.274], paint, 0.39, -0.344)
      for (const side of ends) {
        pillow([side * 0.436, 0.572, -0.134], [0.128, 0.219, 0.568], paint, 0.43, -0.45)
      }
      break
    }
    case 'shelf': {
      const rows = THREE.MathUtils.clamp(Math.round(h / 36), 2, 7)
      const columns = THREE.MathUtils.clamp(Math.round(w / 48), 1, 5)
      const thickness = Math.min(0.075, 1.9 / h)
      const side = Math.min(0.09, 1.9 / w)
      for (let i = 0; i <= columns; i++) {
        const x = (i / columns - 0.5) * (1 - side)
        board([x, 0.5, 0], [side, 1, 1], paint)
      }
      for (let i = 0; i <= rows; i++) {
        const y = ((1 - thickness) * i) / rows + thickness / 2
        board([0, y, 0], [1 - 2 * side, thickness, 0.99], paint)
      }
      break
    }
    case 'rack': {
      const diameter = Math.min(2.5, 0.068 * Math.min(w, d, h))
      const radius = diameter / 2
      const height = 1 - radius / h
      for (const side of ends) {
        const x = (0.5 - radius / w) * side
        bar([x, radius / h, -0.5], [x, radius / h, 0.5], radius, iron)
        bar([x, radius / h, 0], [x, height, 0], radius, paint)
      }
      bar([-0.5, height, 0], [0.5, height, 0], radius, paint)
      board([0, diameter / h + 0.016, 0], [0.93, 0.032, 0.91], oak)
      break
    }
    case 'carton': {
      board([0, 0.494, 0], [1, 0.988, 1], paint, 0.55)
      board([0, 0.991, 0], [0.995, 0.006, 0.011], shadow, 0)
      for (const x of [-0.324, 0.324]) {
        board([x, 0.994, 0], [0.094, 0.012, 0.996], light, 0)
      }
      break
    }
    case 'rug': {
      board([0, 0.315, 0], [1, 0.63, 1], shadow, 0.55)
      board([0, 0.735, 0], [0.986, 0.49, 0.986], paint)
      for (const end of ends)
        for (const distance of [0.43, 0.451]) {
          board([0, 0.99, end * distance], [0.944, 0.02, 0.006], light, 0)
        }
      break
    }
    case 'plant': {
      const ceramic = finish('#e9d9be', 0.83)
      spindle([0, 0.14, 0], 0.447, 0.28, 0.447, ceramic, 0.735)
      spindle([0, 0.267, 0], 0.464, 0.041, 0.464, ceramic)
      spindle([0, 0.288, 0], 0.414, 0.006, 0.414, finish('#564636'))
      const stem = Math.min(w, h, d) * 0.008
      for (let i = 0; i < 13; i++) {
        const angle = i * 2.39996
        const length = 0.42 - i * 0.019
        const top = 0.56 + i * 0.036
        const tipX = Math.cos(angle) * length
        const tipZ = Math.sin(angle) * length
        const start: XYZ = [tipX * 0.365, top - 0.198, tipZ * 0.365]
        bar([0, 0.283, 0], start, stem, shadow)
        const leaf = new THREE.SphereGeometry(1, 12, 8)
        const vertices = leaf.getAttribute('position')
        for (let j = 0; j < vertices.count; j++) {
          const t = (vertices.getY(j) + 1) / 2
          const along = 0.365 + 0.635 * t
          const side = 0.072 * vertices.getX(j)
          const rise = top - 0.198 * (1 - t) + 0.046 * Math.sin(t * Math.PI)
          vertices.setXYZ(
            j,
            w * (tipX * along - side * Math.sin(angle)),
            h * (rise + 0.012 * vertices.getZ(j)),
            d * (tipZ * along + side * Math.cos(angle))
          )
        }
        leaf.computeVertexNormals()
        part(leaf, i % 3 === 0 ? shadow : paint)
      }
      break
    }
    case 'lamp': {
      spindle([0, 0.021, 0], 0.66, 0.042, 0.66, brass)
      spindle([0, 0.407, 0], 0.06, 0.738, 0.06, brass)
      spindle([0, 0.865, 0], 0.695, 0.27, 0.695, paint, 1 / 0.695)
      spindle([0, 0.731, 0], 0.968, 0.006, 0.968, linen)
      break
    }
    default:
      board([0, 0.5, 0], [1, 1, 1], paint, 0.65)
  }

  for (const [material, pieces] of groups) {
    const geometry = pieces.length === 1 ? pieces[0] : mergeGeometries(pieces, false)
    const mesh = new THREE.Mesh(geometry, material)
    mesh.castShadow = true
    mesh.receiveShadow = true
    root.add(mesh)
  }
  return root
}
