import type { Rect, Room } from './geometry.ts'
import { inspect } from './geometry.ts'
import type { Dimensions, PackGroup } from './pack.ts'

export type Product = Rect & {
  id: string
  color: string
  kind: string
  turn: number
  image?: string
  customName?: boolean
}
export type Layout = { products: Product[]; active: string; accessoriesHidden?: boolean }

export const accessories = ['床边层架', '桌边层架', '床头支架']
export function visibleRoom(room: Room, hidden: boolean): Room {
  return hidden ? { ...room, fixed: room.fixed.filter((f) => !accessories.includes(f.name)) } : room
}
export type Packing = { bin: Dimensions; groups: [PackGroup, PackGroup]; flip: boolean; pad: number }
export const sample: Room = {
  name: '晴日公寓',
  width: 480,
  depth: 375,
  height: 275,
  door: { x: 458, r: 86 },
  window: { x: 148, w: 194, bottom: 78, h: 158 },
  fixed: [
    { name: '双人床', x: 3, z: 155, w: 200, d: 150, h: 94 },
    { name: '衣柜', x: 2, z: 2, w: 154, d: 56, h: 222, clearance: 48 },
    { name: '沙发', x: 190, z: 6, w: 158, d: 76, h: 82 },
    { name: '书桌', x: 411, z: 139, w: 67, d: 126, h: 75 },
    { name: '椅子', x: 371, z: 179, w: 48, d: 48, h: 87 },
    { name: '床头柜', x: 4, z: 100, w: 42, d: 45, h: 51 },
    { name: '盆栽', x: 414, z: 295, w: 52, d: 52, h: 133 }
  ]
}

export const catalog: [string, string, number, number, number, string][] = [
  ['carton', '打包纸箱', 60, 40, 40, '#C69257'],
  ['cabinet', '收纳矮柜', 80, 38, 75, '#78A59C'],
  ['shelf', '置物架', 72, 34, 132, '#BD926C'],
  ['table', '小方桌', 66, 60, 58, '#D6B382'],
  ['box', '自定义物品', 50, 38, 45, '#87AAC2'],
  ['chair', '餐椅', 48, 48, 86, '#CD825E'],
  ['rack', '落地衣架', 98, 42, 155, '#474F5B'],
  ['sofa', '双人沙发', 150, 76, 82, '#91A696'],
  ['desk', '书桌', 110, 62, 75, '#D5AD80'],
  ['bed', '单人床', 98, 200, 92, '#9EB9C8'],
  ['wardrobe', '衣柜', 100, 55, 210, '#CAA578'],
  ['plant', '盆栽', 44, 44, 94, '#588775'],
  ['lamp', '落地灯', 36, 36, 152, '#C5B590'],
  ['stool', '软垫圆凳', 40, 40, 44, '#9CA792'],
  ['armchair', '单人沙发', 72, 68, 78, '#B87351']
]
export function envelope(p: Product): Rect {
  const [w, d] = p.turn % 2 ? [p.d, p.w] : [p.w, p.d]
  return { name: p.name, x: p.x, z: p.z, w, d, h: p.h }
}
export function item(index: number): Product {
  const [kind, name, w, d, h, color] = catalog[index]
  return { kind, name, id: crypto.randomUUID(), x: 0, z: 0, w, d, h, color, turn: 0 }
}

export const round = (n: number) => Math.round(n * 10) / 10
export const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(n, max))
export function clip(p: Product, r: Room) {
  const e = envelope(p)
  p.x = round(clamp(p.x, 0, r.width - e.w))
  p.z = round(clamp(p.z, 0, r.depth - e.d))
}

// 先找无碰撞、无活动区域冲突的位置，再考虑最接近目标点的位置。
export function findPlace(p: Product, r: Room, others: Rect[]) {
  const e = envelope(p)
  let best = Infinity
  const step = Math.max(5, Math.ceil(Math.max(r.width, r.depth) / 100))
  for (let z = 0; z <= r.depth - e.d; z += step)
    for (let x = 0; x <= r.width - e.w; x += step) {
      const score = Math.hypot(x + e.w / 2 - r.width * 0.58, z + e.d / 2 - r.depth * 0.68)
      if (score >= best) continue
      const check = inspect(r, { ...e, x, z }, others)
      const cost =
        score +
        (check.level === 'error' ? 20000 : check.level === 'warn' ? 10000 : 0) +
        Math.max(0, 15 - check.nearest) * 3
      if (cost < best) {
        best = cost
        p.x = x
        p.z = z
      }
    }
  clip(p, r)
}
export function initial(r: Room): Layout {
  const p = item(r === sample ? 1 : 0)
  findPlace(p, r, [])
  if (r !== sample) {
    const preferred = { ...p, x: round(r.width * 0.23), z: r.depth - p.d - 6 }
    if (inspect(r, envelope(preferred), []).level === 'ok') Object.assign(p, preferred)
  }
  return { products: [p], active: p.id }
}
export const defaultPack = (): Packing => ({
  bin: [58, 38, 38],
  groups: [
    [32, 20, 12, 3],
    [24, 16, 10, 2]
  ],
  pad: 1,
  flip: false
})

// 本机导入只接受含有限数值、合法墙面开口和占地的房间。
export function validateRoom(value: unknown): Room {
  const r = value as Room
  const n = (v: number, min = 0, max = 3000) => Number.isFinite(v) && v >= min && v <= max
  const label = (s: string) => typeof s === 'string' && s.trim().length > 0 && s.length <= 80
  if (
    !r ||
    !label(r.name) ||
    !n(r.width, 100) ||
    !n(r.depth, 100) ||
    !n(r.height, 100) ||
    !r.door ||
    !n(r.door.x, 1, r.width) ||
    !n(r.door.r, 1, Math.min(r.depth, r.door.x)) ||
    !r.window ||
    !n(r.window.x) ||
    !n(r.window.w, 1, r.width - r.window.x) ||
    !n(r.window.bottom) ||
    !n(r.window.h, 1, r.height - r.window.bottom) ||
    !Array.isArray(r.fixed) ||
    r.fixed.length > 150 ||
    r.fixed.some(
      (f) =>
        !f ||
        !label(f.name) ||
        !n(f.x) ||
        !n(f.z) ||
        !n(f.w, 0.1, r.width - f.x + 0.05) ||
        !n(f.d, 0.1, r.depth - f.z + 0.05) ||
        !n(f.bottom ?? 0) ||
        !n(f.h, 0.1, r.height - (f.bottom ?? 0) + 0.05) ||
        !n(f.clearance ?? 0)
    )
  ) {
    throw new Error('请使用包含有效 spaceFit 尺寸、门窗和家具占地的房间 GLB')
  }
  return r
}
