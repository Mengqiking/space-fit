export type Dimensions = [length: number, width: number, height: number]
export type PackGroup = [...Dimensions, count: number]

export interface PackedItem {
  x: number
  y: number
  z: number
  w: number
  d: number
  h: number
  k: 0 | 1
}

export interface PackResult {
  items: PackedItem[]
  /** 只有尺寸或体积能证明无法装完时才有消息。 */
  impossible: string
}

interface Pose {
  w: number
  d: number
  h: number
  fit: number
}

interface Kind {
  k: 0 | 1
  count: number
  volume: number
  poses: Pose[]
}

interface Strategy {
  score: (row: number, column: number, z: number, h: number) => number
  mix?: boolean
  preferFit?: boolean
}

interface Trial {
  items: PackedItem[]
  volume: number
  height: number
}

// 用整数毫米比较接触面积。容许扣除两侧缓冲时产生的浮点误差。
function millimetres(value: number): number {
  const mm = Math.round(value * 10)
  if (!Number.isFinite(value) || !Number.isSafeInteger(mm) || mm <= 0 || Math.abs(value * 10 - mm) > 1e-7) {
    throw new RangeError('尺寸须为正数，单位为厘米，最多保留一位小数')
  }
  return mm
}

function makeKind(group: PackGroup, k: 0 | 1, bin: Dimensions, flip: boolean): Kind {
  if (!Array.isArray(group) || group.length !== 4) {
    throw new TypeError('每组需要长、宽、高和数量')
  }
  const [length, width, height, count] = group
  if (!Number.isInteger(count) || count < 0 || count > 16) {
    throw new RangeError('每组数量须为 0 到 16 的整数')
  }
  const a = millimetres(length)
  const b = millimetres(width)
  const c = millimetres(height)
  const [W, D, H] = bin
  const rotations: Dimensions[] = [
    [a, b, c],
    [b, a, c]
  ]
  if (flip) rotations.push([a, c, b], [c, a, b], [b, c, a], [c, b, a])

  const poses: Pose[] = []
  for (const [w, d, h] of rotations) {
    if (w > W || d > D || h > H) continue
    if (poses.some((p) => p.w === w && p.d === d && p.h === h)) continue
    const fit = Math.floor(W / w) * Math.floor(D / d) * Math.floor(H / h)
    poses.push({ w, d, h, fit })
  }
  return { k, count, poses, volume: a * b * c }
}

function landing(items: PackedItem[], x: number, y: number, pose: Pose, ceiling: number): number {
  const { w, d, h } = pose
  let top = 0
  let covered = 0
  for (const box of items) {
    const level = box.z + box.h
    if (level < top) continue
    const dx = Math.min(x + w, box.x + box.w) - Math.max(x, box.x)
    if (dx <= 0) continue
    const dy = Math.min(y + d, box.y + box.d) - Math.max(y, box.y)
    if (dy <= 0) continue
    if (level + h > ceiling) return -1
    if (level > top) {
      top = level
      covered = 0
    }
    covered += dx * dy
  }
  // 最高一层中与底面接触的矩形互不重叠，可直接累计面积。
  return top === 0 || covered === w * d ? top : -1
}

function trial(bin: Dimensions, order: Kind[], strategy: Strategy, limit: number): Trial {
  const [W, D, H] = bin
  const items: PackedItem[] = []
  const xs = new Set([0])
  const ys = new Set([0])
  const remaining: [number, number] = [0, 0]
  for (const kind of order) remaining[kind.k] = kind.count

  let volume = 0
  let height = 0
  // 仅考察箱壁和已放物品边缘，候选位置数量不随箱子的实际尺寸增长。
  while (items.length < limit) {
    let best: PackedItem | undefined
    let bestScore = Infinity
    let bestFit = 0
    for (const { k, poses } of order) {
      if (!remaining[k]) continue
      for (const pose of poses) {
        const { w, d, h, fit } = pose
        for (const y of ys) {
          if (y + d > D) continue
          for (const x of xs) {
            if (x + w > W) continue
            const z = landing(items, x, y, pose, H)
            if (z < 0) continue
            const row = y * (W + 1) + x
            const column = x * (D + 1) + y
            const score = strategy.score(row, column, z, h)
            const winsTie = strategy.preferFit && fit > bestFit
            if (score > bestScore || (score === bestScore && !winsTie)) continue
            bestScore = score
            bestFit = fit
            best = { x, y, z, w, d, h, k }
          }
        }
      }
      if (best && !strategy.mix) break
    }
    if (!best) break
    items.push(best)
    xs.add(best.x + best.w)
    ys.add(best.y + best.d)
    remaining[best.k]--
    volume += best.w * best.d * best.h
    height = Math.max(height, best.z + best.h)
  }
  return { items, volume, height }
}

function better(candidate: Trial, current: Trial): boolean {
  if (candidate.items.length !== current.items.length) return candidate.items.length > current.items.length
  if (candidate.volume !== current.volume) return candidate.volume > current.volume
  return candidate.height < current.height
}

/**
 * 接受扣除缓冲后的内尺寸和两组物品，输入输出单位均为厘米。
 * 默认只绕竖轴旋转。允许翻转时尝试六种朝向。
 * 返回从下到上、从后到前、从左到右的放置顺序。搜索可能只找到部分摆法。
 */
export function pack(bin: Dimensions, groups: PackGroup[], flip: boolean, english = false): PackResult {
  if (
    !Array.isArray(bin) ||
    bin.length !== 3 ||
    !Array.isArray(groups) ||
    groups.length !== 2 ||
    !groups[0] ||
    !groups[1] ||
    typeof flip !== 'boolean'
  ) {
    throw new TypeError('请提供三项内尺寸、两组物品和是否允许翻转')
  }
  const W = millimetres(bin[0])
  const D = millimetres(bin[1])
  const H = millimetres(bin[2])
  const bounds: Dimensions = [W, D, H]
  const plane = (W + 1) * (D + 1)
  if (!Number.isSafeInteger(plane * (H + 1))) {
    throw new RangeError('内尺寸过大，超出精确计算范围')
  }
  const capacity = W * D * H
  const a = makeKind(groups[0], 0, bounds, flip)
  const b = makeKind(groups[1], 1, bounds, flip)
  const blocked = [a, b].find((kind) => kind.count > 0 && !kind.poses.length)
  let impossible = ''
  if (blocked) {
    impossible = english
      ? `Item ${blocked.k === 0 ? 'A' : 'B'} is too large to fit`
      : `第${blocked.k + 1}组单件尺寸超出可用空间`
  } else if (a.volume * a.count + b.volume * b.count > capacity) {
    impossible = english ? 'Total item volume exceeds the available space' : '物品总体积超过可用空间'
  }

  // 优先扣除小件的体积，得到能装下的件数上界。最多试 12 种排列策略，每次放 32 件。
  const largeFirst = a.volume >= b.volume ? [a, b] : [b, a]
  const smallFirst = [...largeFirst].reverse()
  let limit = 0
  let free = capacity
  for (const kind of smallFirst) {
    if (!kind.poses.length) continue
    const n = Math.min(kind.count, Math.floor(free / kind.volume))
    limit += n
    free -= n * kind.volume
  }

  const strategies: Strategy[] = [
    { score: (row, _, z, h) => (z + h) * plane + row },
    { score: (_, col, z) => col * (H + 1) + z },
    { score: (_, col, z) => z * plane + col, preferFit: true },
    { score: (row, _, z) => row * (H + 1) + z, preferFit: true },
    { score: (row, _, z) => z * plane + row, mix: true },
    { score: (_, col, z, h) => (z + h) * plane + col, mix: true }
  ]
  let chosen: Trial = { items: [], volume: 0, height: 0 }
  for (const strategy of strategies) {
    if (chosen.items.length === limit) break
    for (const order of [largeFirst, smallFirst]) {
      const candidate = trial(bounds, order, strategy, limit)
      if (better(candidate, chosen)) chosen = candidate
      if (chosen.items.length === limit) break
    }
  }

  const items = chosen.items.map(({ x, y, z, w, d, h, k }) => ({
    x: x / 10,
    y: (D - y - d) / 10,
    z: z / 10,
    w: w / 10,
    d: d / 10,
    h: h / 10,
    k
  }))
  items.sort((a, b) => a.z - b.z || b.y - a.y || a.x - b.x)
  return { items, impossible }
}
