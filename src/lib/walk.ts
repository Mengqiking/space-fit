import { inspect, type Rect, type Room } from './geometry.ts'
import { clamp, envelope, round, type Product } from './model.ts'

type Point = { x: number; z: number }
export const passageWidth = 45
const radius = passageWidth / 2

// 行走和通道测算使用同一个圆形占地。门扇提示区和头顶吊柜不占地。
export function walkingSpace(room: Room, items: Rect[]) {
  const eye = Math.min(155, room.height - 15)
  const obstacles = [...room.fixed, ...items].filter((f) => (f.bottom ?? 0) < eye + 12)
  function clear(x: number, z: number) {
    if (x < radius || z < radius || x > room.width - radius || z > room.depth - radius) return false
    return !obstacles.some((f) => {
      const dx = x - clamp(x, f.x, f.x + f.w)
      const dz = z - clamp(z, f.z, f.z + f.d)
      return dx * dx + dz * dz < radius * radius
    })
  }
  function stand(at: Point = { x: room.door.x - room.door.r / 2, z: 28 }): Point | undefined {
    if (clear(at.x, at.z)) return { x: at.x, z: at.z }
    // 门口被占用或恢复层架后重新找落脚点，只在原位不可用时搜索。
    const step = Math.max(5, Math.max(room.width, room.depth) / 180)
    let best = Infinity,
      result
    for (let z = radius; z <= room.depth - radius; z += step) {
      for (let x = radius; x <= room.width - radius; x += step) {
        const distance = (at.x - x) ** 2 + (at.z - z) ** 2
        if (distance < best && clear(x, z)) {
          result = { x, z }
          best = distance
        }
      }
    }
    return result
  }
  function move(pos: Point, dx: number, dz: number) {
    // 分步检测，沿未受阻的轴滑动，避免低帧率时穿越较薄的家具。
    const n = Math.ceil(Math.hypot(dx, dz) / 4)
    for (let i = 0; i < n; i++) {
      if (clear(pos.x + dx / n, pos.z)) pos.x += dx / n
      if (clear(pos.x, pos.z + dz / n)) pos.z += dz / n
    }
  }
  return { eye, stand, move, clear }
}

// 在门口至窗边搜索连续的圆形落脚区域。网格离散可能漏掉很窄的斜向通道。
export function reachesWindow(room: Room, items: Rect[]) {
  if (room.door.r < passageWidth) return false
  const { clear } = walkingSpace(room, items)
  const step = Math.max(3, Math.max(room.width, room.depth) / 180)
  const cols = Math.ceil(room.width / step)
  const rows = Math.ceil(room.depth / step)
  const visited = new Uint8Array(cols * rows)
  const queue = new Int32Array(cols * rows)
  let end = 0
  const left = room.door.x - room.door.r
  const origin = left + room.door.r / 2
  const offset = origin % step
  function consider(col: number, row: number) {
    const i = row * cols + col
    if (col < 0 || row < 0 || col >= cols || row >= rows || visited[i]) return
    visited[i] = 1
    if (clear(offset + col * step, radius + row * step)) queue[end++] = i
  }
  for (let col = 0; col < cols; col++) {
    const x = offset + col * step
    if (x >= left + radius - 1e-6 && x <= room.door.x - radius + 1e-6) consider(col, 0)
  }
  for (let start = 0; start < end; start++) {
    const col = queue[start] % cols,
      row = Math.floor(queue[start] / cols)
    const x = offset + col * step
    if (
      radius + row * step >= room.depth - passageWidth &&
      x >= room.window.x &&
      x <= room.window.x + room.window.w
    )
      return true
    consider(col, row + 1)
    consider(col - 1, row)
    consider(col + 1, row)
    consider(col, row - 1)
  }
  return false
}

// 初选位置挡住通道时，再尝试靠窗的空位。没有更好的位置时保留原有碰撞提示。
export function keepPassage(p: Product, room: Room, others: Rect[]) {
  const box = envelope(p)
  if (reachesWindow(room, [...others, box]) || !reachesWindow(room, others)) return
  for (const fraction of [0.5, 0.25, 0.75]) {
    const x = round(room.window.x + room.window.w * fraction - box.w / 2)
    const z = round(room.depth - box.d - 10)
    const candidate = { ...box, x, z }
    if (inspect(room, candidate, others).level === 'ok' && reachesWindow(room, [...others, candidate])) {
      p.x = x
      p.z = z
      return
    }
  }
}
