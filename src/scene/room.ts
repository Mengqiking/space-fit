import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { accessories, validateRoom } from '../lib/model'
import type { Room } from '../lib/geometry'
import { furniture } from './furniture'
import { studioFinish, contactMap, daylight } from './studio'

export async function parseRoom(buf: ArrayBuffer) {
  if (buf.byteLength > 40 * 1024 * 1024 || buf.byteLength < 24)
    throw new Error('请选择 40 MB 以内的房间 GLB')
  const v = new DataView(buf)
  if (
    v.getUint32(0, true) !== 0x46546c67 ||
    v.getUint32(4, true) !== 2 ||
    v.getUint32(16, true) !== 0x4e4f534a
  )
    throw new Error('请使用二进制 glTF 2.0 文件')
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, v.getUint32(12, true))))
  const room = validateRoom(json.scenes?.[json.scene ?? 0]?.extras?.spaceFit)
  const external = (r: { uri?: string }) => r.uri !== undefined
  if (json.buffers?.some(external) || json.images?.some(external))
    throw new Error('为保护本地数据，房间模型必须自包含')
  const manager = new T.LoadingManager()
  manager.setURLModifier((url) => {
    if (!url.startsWith('blob:')) throw new Error('模型含外部资源')
    return url
  })
  const gltf = await new GLTFLoader(manager).parseAsync(buf, '')
  const group = gltf.scene
  group.scale.setScalar(100)
  const tall = new Set(room.fixed.filter((f) => f.z < 5 && f.h > room.height * 0.65).map((f) => f.name))
  group.traverse((o) => {
    if (tall.has(o.name) && !o.userData.wall) o.userData.backCut = true
    if (o instanceof T.Mesh) {
      if (o.material instanceof T.MeshStandardMaterial) {
        studioFinish(o.material)
        if (o.material.map) daylight(o.material, room)
      }
      o.castShadow = true
      o.receiveShadow = true
    }
  })
  const canHideAccessories = accessories.every((name) => group.getObjectByName(name))
  return { room, group, canHideAccessories }
}
export function dispose(g: T.Object3D) {
  g.traverse((o) => {
    if (o instanceof T.Mesh || o instanceof T.Line || o instanceof T.Sprite) {
      if (!(o instanceof T.Sprite)) o.geometry.dispose()
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        if (m.map) m.map.dispose()
        if (m.aoMap) m.aoMap.dispose()
        m.dispose()
      }
    }
  })
  g.clear()
}
function panel(
  g: T.Group,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  color: string
) {
  const mesh = new T.Mesh(
    new T.BoxGeometry(w, h, d),
    new T.MeshStandardMaterial({ color, roughness: 0.88 })
  )
  mesh.position.set(x, y, z)
  mesh.receiveShadow = true
  g.add(mesh)
  return mesh
}
function plankTexture(privateRoom: boolean) {
  const c = document.createElement('canvas')
  c.width = 1536
  c.height = 1024
  const ctx = c.getContext('2d')!
  let seed = 7321
  const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  ctx.fillStyle = privateRoom ? '#524034' : '#bb966e'
  ctx.fillRect(0, 0, c.width, c.height)
  const colors = privateRoom
    ? ['#b6926d', '#b08c68', '#b79673', '#ad8761', '#c09e7b']
    : ['#e2c099', '#e4c9a7', '#ebceaf', '#e6c5a0', '#dfbf98']
  for (let y = 0; y < 1024; y += 44) {
    for (let x = -330 * next(); x < 1536; x += 336) {
      ctx.fillStyle = colors[Math.floor(next() * 5)]
      ctx.fillRect(x, y, 334.6, 42.8)
      for (let i = 0; i < 45; i++) {
        const p = x + next() * 120,
          q = y + next() * 40
        ctx.beginPath()
        ctx.moveTo(p, q)
        ctx.bezierCurveTo(
          p + 63,
          q + next() * 6 - 3,
          p + 88,
          q + next() * 7 - 4,
          p + 122 + next() * 84,
          q + 2
        )
        ctx.strokeStyle = next() > 0.5 ? 'rgba(75,42,18,.045)' : 'rgba(255,255,255,.12)'
        ctx.stroke()
      }
    }
  }
  const t = new T.CanvasTexture(c)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 4
  return t
}

function artwork(wall: T.Group, x: number, y: number, w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = 300
  c.height = 400
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#fcf3df'
  ctx.fillRect(0, 0, 300, 400)
  const palette =
    x === 0 ? ['#b65b39', '#e5ac6f', '#bb644a', '#713d36'] : ['#d87b4e', '#e8bc84', '#87a399', '#345e55']
  if (!x) {
    ctx.translate(300, 0)
    ctx.scale(-1, 1)
  }
  ctx.fillStyle = palette[0]
  ctx.beginPath()
  ctx.arc(182, 132, 61, 0, 2 * Math.PI)
  ctx.fill()
  for (let i = 1; i < 4; i++) {
    ctx.fillStyle = palette[i]
    ctx.beginPath()
    ctx.moveTo(0, 145 + i * 42)
    ctx.bezierCurveTo(140, 72 + i * 82, 145, 355 - i * 28, 300, 115 + i * 59)
    ctx.lineTo(300, 400)
    ctx.lineTo(0, 400)
    ctx.fill()
  }
  if (!x) {
    ctx.fillStyle = '#f3dec1'
    ctx.fillRect(0, 0, 300, 400)
    ctx.fillStyle = '#bd6040'
    ctx.beginPath()
    ctx.arc(150, 162, 95, Math.PI, 0)
    ctx.lineTo(245, 400)
    ctx.lineTo(55, 400)
    ctx.fill()
    ctx.fillStyle = '#f1bc86'
    ctx.fillRect(106, 162, 88, 238)
    ctx.beginPath()
    ctx.arc(150, 162, 44, 0, 2 * Math.PI)
    ctx.fill()
    ctx.beginPath()
    ctx.arc(78, 65, 36, 0, 2 * Math.PI)
    ctx.fillStyle = '#e2984d'
    ctx.fill()
  }
  const t = new T.CanvasTexture(c)
  t.colorSpace = T.SRGBColorSpace
  panel(wall, x, y, 1.8, w, h, 3, '#7c573a')
  panel(wall, x, y, 3.5, w - 3, h - 3, 1, '#fffefa')
  panel(wall, x, y, 4.2, w - 13, h - 13, 1, '#ffffff').material.map = t
}
export function buildRoom(r: Room, custom?: T.Group) {
  const room = new T.Group(),
    { width: w, depth: d, height: h, door, window: win } = r
  const walls: Record<string, T.Group> = {}
  for (const name of ['north', 'south', 'west', 'east']) {
    const g = new T.Group()
    g.userData.wall = name
    walls[name] = g
    room.add(g)
  }
  const { north, south, west, east } = walls
  panel(room, w / 2, -7, d / 2, w + 16, 12, d + 16, '#f3eadd')
  const floor = panel(room, w / 2, -0.6, d / 2, w, 1.2, d, '#ffffff')
  floor.material.map = plankTexture(!!custom)
  floor.material.aoMap = contactMap(r)
  floor.material.aoMapIntensity = 1.03
  const base = custom ? '#e0dbce' : '#f5efe4'
  panel(west, -4, h / 2, d / 2, 8, h, d + 16, custom ? '#d0cec5' : '#b2c8bc')
  panel(east, w + 4, h / 2, d / 2, 8, h, d + 16, base)
  const left = door.x - door.r,
    dh = Math.min(h, custom ? 200 : 215)
  if (left > 0) panel(north, left / 2, h / 2, -4, left, h, 8, base)
  if (w > door.x) panel(north, (door.x + w) / 2, h / 2, -4, w - door.x, h, 8, base)
  if (h > dh) panel(north, door.x - door.r / 2, (h + dh) / 2, -4, door.r, h - dh, 8, base)
  const wx = win.x + win.w / 2
  panel(south, win.x / 2, h / 2, d + 4, win.x, h, 8, base)
  panel(south, (w + win.x + win.w) / 2, h / 2, d + 4, w - win.x - win.w, h, 8, base)
  panel(south, wx, win.bottom / 2, d + 4, win.w, win.bottom, 8, base)
  panel(south, wx, (h + win.bottom + win.h) / 2, d + 4, win.w, h - win.bottom - win.h, 8, base)
  for (const wall of Object.values(walls)) {
    for (const part of wall.children) if (part instanceof T.Mesh) daylight(part.material, r)
  }
  if (custom) room.add(custom)
  else {
    for (const wall of [west, east]) {
      const x = wall === west ? 1 : w - 1
      panel(wall, x, 4, d / 2, 2, 8, d, '#efeae1')
      panel(wall, x, h - 3, d / 2, 3, 6, d, '#faf5eb')
    }
    panel(north, w / 2, h - 3, 1, w, 6, 2, '#fcf8f1')
    panel(north, door.x - door.r / 2, dh / 2, -1, door.r, dh, 4, '#b58965')
    for (const x of [door.x, left]) panel(north, x, dh / 2, 1, 5, dh, 6, '#93694b')
    panel(north, door.x - door.r / 2, dh + 2, 1, door.r + 5, 5, 6, '#93694b')
    panel(north, left + 12, 99, 4, 14, 3, 6, '#554538')
    panel(south, wx, win.bottom + win.h / 2, d + 4, win.w, win.h, 1, '#b5dceb')
    for (const x of [win.x, wx, win.x + win.w])
      panel(south, x, win.bottom + win.h / 2, d, 5, win.h, 5, '#faf9f6')
    for (const y of [win.bottom, win.bottom + win.h])
      panel(south, wx, y, d - 1, win.w + 12, 5, 12, '#faf9f6')
    artwork(north, 269, 164, 68, 85)
    const framed = new T.Group()
    framed.rotation.y = Math.PI / 2
    framed.position.z = 231
    artwork(framed, 0, 161, 78, 92)
    west.add(framed)
    const styles: [string, string, number][] = [
      ['bed', '#A5BEC9', 1],
      ['wardrobe', '#D6B48F', 0],
      ['sofa', '#87a794', 0],
      ['desk', '#B48357', -1],
      ['chair', '#9ca7ad', 1],
      ['cabinet', '#d4a478', 1],
      ['plant', '#598063', 0]
    ]
    r.fixed.forEach((f, i) => {
      const [kind, color, t] = styles[i]
      const o = furniture(kind, t ? f.d : f.w, t ? f.w : f.d, f.h, color)
      if (kind === 'wardrobe') o.userData.backCut = true
      o.rotation.y = (t * Math.PI) / 2
      o.position.set(f.x + f.w / 2, 0, f.z + f.d / 2)
      room.add(o)
    })
    const lamp = furniture('lamp', 27, 27, 45, '#e2b781')
    lamp.position.set(22, 51, 122)
    room.add(lamp)
    panel(room, 450, 78, 200, 22, 5, 28, '#45494a')
    panel(room, 452, 91, 200, 4, 24, 7, '#36393b')
    panel(room, 452, 111, 200, 3, 39, 68, '#373e40')
    panel(room, 450, 111, 200, 1, 35, 64, '#6c888c')
    panel(room, 429, 76, 200, 12, 2, 42, '#efeae1')
  }
  const zones = new T.Group()
  zones.name = 'zones'
  room.add(zones)
  const shape = new T.Shape()
  shape.moveTo(0, 0)
  shape.lineTo(-door.r, 0)
  shape.absarc(0, 0, door.r, Math.PI, 1.5 * Math.PI, false)
  shape.lineTo(0, 0)
  const arc = new T.Mesh(
    new T.ShapeGeometry(shape),
    new T.MeshBasicMaterial({
      color: '#d18824',
      opacity: 0.18,
      transparent: true,
      side: T.DoubleSide,
      depthWrite: false
    })
  )
  arc.rotation.x = -Math.PI / 2
  arc.position.set(door.x, 0.5, 0)
  zones.add(arc)
  const edge = new T.Line(
    new T.BufferGeometry().setFromPoints(
      shape.getPoints(40).map((v) => new T.Vector3(door.x + v.x, 1, -v.y))
    ),
    new T.LineDashedMaterial({ color: '#895b2b', dashSize: 5, gapSize: 3 })
  )
  edge.computeLineDistances()
  zones.add(edge)
  for (const f of r.fixed.filter((o) => o.clearance)) {
    const plane = new T.Mesh(new T.PlaneGeometry(f.w, f.clearance), arc.material)
    plane.rotation.x = -Math.PI / 2
    plane.position.set(f.x + f.w / 2, 0.4, f.z + f.d + f.clearance! / 2)
    zones.add(plane)
  }
  const ceiling = new T.Mesh(
    new T.PlaneGeometry(w + 16, d + 16),
    new T.MeshBasicMaterial({ color: '#efece5' })
  )
  ceiling.position.set(w / 2, h, d / 2)
  ceiling.rotation.x = Math.PI / 2
  ceiling.visible = false
  room.add(ceiling)
  const parts = accessories.map((name) => custom?.getObjectByName(name))
  function setAccessories(current: Room, hidden: boolean) {
    for (const part of parts) if (part) part.visible = !hidden
    floor.material.aoMap?.dispose()
    floor.material.aoMap = contactMap(current)
  }
  return { room, ceiling, zones, setAccessories }
}
