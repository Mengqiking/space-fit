/** 单位为厘米。x、z 从俯视图左上角向右、向下增加。 */
export type Rect = {
  name: string
  x: number
  z: number
  w: number
  d: number
  h: number
  bottom?: number
  /** 从物品正面沿 +Z 留出的开门深度。 */
  clearance?: number
}

export type Room = {
  name: string
  width: number
  depth: number
  height: number
  door: { x: number; r: number }
  window: { x: number; w: number; bottom: number; h: number }
  fixed: Rect[]
}

export type Inspection = {
  level: 'ok' | 'warn' | 'error'
  title: string
  detail: string
  nearest: number
}

export type Openings = { left: number; right: number; front: number; back: number }

const EPS = 1e-7
const WINDOW_BUFFER = 15

// 相切时仍可摆放。消除浮点加减在共面边界产生的微小误差。
function overlaps(start: number, size: number, other: number, length: number): boolean {
  return Math.min(start + size, other + length) - Math.max(start, other) > EPS
}

function sameHeight(a: Rect, b: Pick<Rect, 'bottom' | 'h'>): boolean {
  return overlaps(a.bottom ?? 0, a.h, b.bottom ?? 0, b.h)
}

function planarDistance(a: Rect, b: Rect): number {
  const dx = Math.max(0, a.x - b.x - b.w, b.x - a.x - a.w)
  const dz = Math.max(0, a.z - b.z - b.d, b.z - a.z - a.d)
  return Math.hypot(dx, dz)
}

function blocksDoor(door: Room['door'], item: Rect): boolean {
  // 门扇从轴左侧转到轴下方。取矩形在该象限内距门轴最近的点。
  if (door.r <= 0 || item.x >= door.x - EPS || item.z + item.d <= EPS) return false
  const dx = Math.max(0, door.x - item.x - item.w)
  return Math.hypot(dx, Math.max(0, item.z)) < door.r - EPS
}

function blocksCabinet(cabinet: Rect, item: Rect): boolean {
  return (
    overlaps(cabinet.x, cabinet.w, item.x, item.w) &&
    overlaps(cabinet.z + cabinet.d, cabinet.clearance ?? 0, item.z, item.d)
  )
}

function cm(value: number): string {
  return Math.round(value * 10) / 10 + ' cm'
}

export function nearestObject(item: Rect, neighbors: Rect[]) {
  let closest: Rect | undefined
  let distance = Infinity
  for (const other of neighbors) {
    if (!sameHeight(item, other)) continue
    const gap = planarDistance(item, other)
    if (gap < distance) {
      distance = gap
      closest = other
    }
  }
  return { closest, distance }
}

/** 最近距离按同高物品之间的水平净距计算，空房间取最近墙距。 */
export function inspect(room: Room, item: Rect, others: Rect[], english = false): Inspection {
  const bottom = item.bottom ?? 0
  if (
    ![item.x, item.z, bottom, item.w, item.d, item.h].every(Number.isFinite) ||
    item.w <= 0 ||
    item.d <= 0 ||
    item.h <= 0
  ) {
    return {
      level: 'error',
      title: english ? 'Invalid dimensions' : '尺寸无效',
      detail: english ? 'Check the position and dimensions.' : '请检查位置和长宽高',
      nearest: 0
    }
  }

  const walls = Math.min(item.x, item.z, room.width - item.x - item.w, room.depth - item.z - item.d)
  const neighbors = [...room.fixed, ...others].filter((other) => sameHeight(item, other))
  const { closest, distance } = nearestObject(item, neighbors)
  const gap = closest ? distance : walls
  const nearest = gap > EPS ? gap : 0

  if (walls < -EPS) {
    return {
      level: 'error',
      title: english ? 'Outside the room' : '超出房间边界',
      detail: english ? `Extends up to ${cm(-walls)} past the wall.` : '最多越过墙面 ' + cm(-walls),
      nearest
    }
  }
  if (bottom < -EPS) {
    return {
      level: 'error',
      title: english ? 'Below floor level' : '低于地面',
      detail: english ? `The base is ${cm(-bottom)} below the floor.` : '底部低于地面 ' + cm(-bottom),
      nearest
    }
  }
  const excess = bottom + item.h - room.height
  if (excess > EPS) {
    return {
      level: 'error',
      title: english ? 'Above the ceiling' : '超出层高',
      detail: english ? `The top is ${cm(excess)} above the ceiling.` : '顶部超出 ' + cm(excess),
      nearest
    }
  }

  for (const other of neighbors) {
    if (!overlaps(item.x, item.w, other.x, other.w) || !overlaps(item.z, item.d, other.z, other.d)) continue
    const underside = other.bottom ?? 0
    let detail = english ? 'Move or rotate the item to avoid overlap.' : '请移动或旋转物品，避免外廓重叠'
    if (underside > bottom) {
      const difference = cm(bottom + item.h - underside)
      detail = english
        ? `The item is ${difference} too tall to fit underneath.`
        : '物品顶部高出柜底 ' + difference
    }
    return {
      level: 'error',
      title: english ? 'Overlaps with ' + other.name : '与' + other.name + '重叠',
      detail,
      nearest
    }
  }
  if (blocksDoor(room.door, item)) {
    return {
      level: 'error',
      title: english ? 'Door blocked' : '挡住房门',
      detail: english ? 'Move the item so the door can open fully.' : '移出门扇转动范围后才能完全打开',
      nearest
    }
  }
  for (const other of neighbors) {
    const cabinet = blocksCabinet(other, item) ? other : blocksCabinet(item, other) ? item : null
    if (cabinet) {
      const space = cm(cabinet.clearance ?? 0)
      return {
        level: 'warn',
        title: english ? cabinet.name + ' may not open fully' : '影响' + cabinet.name + '开门',
        detail: english ? `Leave ${space} clear in front.` : '正面需预留 ' + space,
        nearest
      }
    }
  }
  const win = room.window
  if (
    room.depth - item.z - item.d <= WINDOW_BUFFER + EPS &&
    overlaps(item.x, item.w, win.x, win.w) &&
    sameHeight(item, win)
  ) {
    return {
      level: 'warn',
      title: english ? 'Window may be blocked' : '可能遮挡窗户',
      detail: english
        ? `The sill is ${cm(win.bottom)} high. Check that the window opens.`
        : '窗台高 ' + cm(win.bottom) + '，请核对开窗空间',
      nearest
    }
  }

  const name = closest ? closest.name : english ? 'the nearest wall' : '墙面'
  return {
    level: 'ok',
    title: english ? 'No overlap' : '外廓无冲突',
    detail: english ? `${cm(nearest)} from ${name}` : '距最近的' + name + ' ' + cm(nearest),
    nearest
  }
}

/** 仅测量四个侧面的直线净空。门扇和柜门预留区由 inspect 另行检查。 */
export function openings(room: Room, item: Rect, others: Rect[]): Openings {
  const right = item.x + item.w
  const front = item.z + item.d
  const gaps = { left: item.x, right: room.width - right, front: room.depth - front, back: item.z }
  for (const other of [...room.fixed, ...others]) {
    if (!sameHeight(item, other)) continue
    if (overlaps(item.z, item.d, other.z, other.d)) {
      if (other.x < item.x) gaps.left = Math.min(gaps.left, item.x - other.x - other.w)
      if (other.x + other.w > right) gaps.right = Math.min(gaps.right, other.x - right)
    }
    if (overlaps(item.x, item.w, other.x, other.w)) {
      if (other.z < item.z) gaps.back = Math.min(gaps.back, item.z - other.z - other.d)
      if (other.z + other.d > front) gaps.front = Math.min(gaps.front, other.z - front)
    }
  }
  for (const side of ['left', 'right', 'front', 'back'] as const) {
    if (gaps[side] < EPS) gaps[side] = 0
  }
  return gaps
}
