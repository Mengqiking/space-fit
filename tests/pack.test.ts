import assert from 'node:assert/strict'
import test from 'node:test'
import { pack, type Dimensions, type PackGroup, type PackedItem } from '../src/lib/pack.ts'

const empty: PackGroup = [1, 1, 1, 0]
const mm = (cm: number) => Math.round(cm * 10)

function checkPlacement(
  bin: Dimensions,
  groups: [PackGroup, PackGroup],
  flip: boolean,
  items: PackedItem[]
) {
  const [W, D, H] = bin
  const used: [number, number] = [0, 0]
  const prior: PackedItem[] = []
  for (const item of items) {
    const { k } = item
    const group = groups[k]
    assert.ok(++used[k] <= group[3])
    assert.deepEqual([item.w, item.d, item.h].sort(), group.slice(0, 3).sort())
    if (!flip) assert.equal(item.h, group[2])

    const x = mm(item.x),
      y = mm(item.y),
      z = mm(item.z)
    const w = mm(item.w),
      d = mm(item.d),
      h = mm(item.h)
    assert.ok(x >= 0 && y >= 0 && z >= 0)
    assert.ok(x + w <= mm(W) && y + d <= mm(D) && z + h <= mm(H))
    const last = prior.at(-1)
    if (last) assert.ok(last.z < z || (last.z === z && (last.y > y || (last.y === y && last.x <= x))))

    let support = 0
    for (const other of prior) {
      const dx = Math.min(x + w, other.x + other.w) - Math.max(x, other.x)
      const dy = Math.min(y + d, other.y + other.d) - Math.max(y, other.y)
      if (dx <= 0 || dy <= 0) continue
      assert.ok(other.z + other.h <= z, '物品不可穿插')
      if (other.z + other.h === z) support += dx * dy
    }
    if (z > 0) assert.equal(support, w * d, '底面应完全受支撑')
    prior.push({ x, y, z, w, d, h, k })
  }
}

test('默认混装放下五件，结果可复现且输入保持原值', () => {
  const bin: Dimensions = [56, 36, 36]
  const groups: [PackGroup, PackGroup] = [
    [32, 20, 12, 3],
    [24, 16, 10, 2]
  ]
  const before = structuredClone({ bin, groups })
  const result = pack(bin, groups, false)
  assert.equal(result.items.length, 5)
  assert.equal(result.impossible, '')
  checkPlacement(bin, groups, false, result.items)
  assert.deepEqual(result, pack(bin, groups, false))
  assert.deepEqual({ bin, groups }, before)
})

test('支持水平旋转，只有允许翻转才能把高度换成侧边', () => {
  const bin: Dimensions = [5, 4, 3]
  assert.deepEqual(pack(bin, [[4, 5, 3, 1], empty], false).items, [
    { x: 0, y: 0, z: 0, w: 5, d: 4, h: 3, k: 0 }
  ])
  const groups: PackGroup[] = [empty, [5, 3, 4, 1]]
  assert.match(pack(bin, groups, false).impossible, /第2组/)
  assert.equal(pack(bin, groups, true).items.length, 1)
})

test('两件同高的物品可共同支撑上层大件', () => {
  const bin: Dimensions = [10, 5, 11]
  const groups: [PackGroup, PackGroup] = [
    [5, 5, 8, 2],
    [10, 5, 3, 1]
  ]
  const { items } = pack(bin, groups, false)
  assert.deepEqual(
    items.map((item) => item.z),
    [0, 0, 8]
  )
  checkPlacement(bin, groups, false, items)
})

test('仅在单件或总体积明确超限时标明原因，仍给出部分可行摆法', () => {
  const bin: Dimensions = [10, 10, 10]
  const oversized = pack(
    bin,
    [
      [12, 1, 1, 2],
      [5, 5, 5, 1]
    ],
    true
  )
  assert.match(oversized.impossible, /第1组/)
  assert.equal(oversized.items.length, 1)
  const crowded = pack(bin, [[5, 5, 5, 9], empty], false)
  assert.match(crowded.impossible, /体积/)
  assert.equal(crowded.items.length, 8)
  const unresolved = pack(bin, [[6, 6, 6, 2], empty], true)
  assert.equal(unresolved.items.length, 1)
  assert.equal(unresolved.impossible, '')
})

test('切换英文只改变超限提示，保留组号、部分摆法和未判定结果', () => {
  const bin: Dimensions = [10, 10, 10]
  const oversized: PackGroup[] = [[5, 5, 5, 1], [12, 1, 1, 2]]
  const original = pack(bin, oversized, true)
  assert.equal(original.impossible, '第2组单件尺寸超出可用空间')
  assert.deepEqual(pack(bin, oversized, true, false), original)
  assert.deepEqual(pack(bin, oversized, true, true), {
    items: original.items,
    impossible: 'Item B is too large to fit'
  })
  const crowded: PackGroup[] = [[5, 5, 5, 9], empty]
  assert.deepEqual(pack(bin, crowded, false, true), {
    items: pack(bin, crowded, false).items,
    impossible: 'Total item volume exceeds the available space'
  })
  assert.equal(pack(bin, [[6, 6, 6, 2], empty], true, true).impossible, '')
})

test('数量为零的组不占空间，支持毫米边界、浮点扣减和两组最大数量', () => {
  assert.deepEqual(pack([1, 1, 1], [empty, [99, 99, 99, 0]], false), { items: [], impossible: '' })
  assert.equal(pack([0.7 - 0.4, 1, 1], [[0.1, 1, 1, 3], empty], false).items.length, 3)
  const groups: [PackGroup, PackGroup] = [
    [0.1, 0.1, 0.1, 16],
    [0.1, 0.1, 0.1, 16]
  ]
  const bin: Dimensions = [0.4, 0.4, 0.2]
  const result = pack(bin, groups, true)
  assert.equal(result.items.length, 32)
  assert.equal(result.impossible, '')
  checkPlacement(bin, groups, true, result.items)
})

test('非法尺寸、数量、组数和翻转选项会在搜索前报错', () => {
  const bin: Dimensions = [5, 5, 5]
  for (const bad of [NaN, Infinity, -1, 0, 0.02, 1.23, Number.MAX_VALUE]) {
    assert.throws(() => pack([bad, 1, 1], [empty, empty], false), RangeError)
    assert.throws(() => pack(bin, [[1, 1, bad, 1], empty], false), RangeError)
  }
  for (const count of [NaN, Infinity, -1, 17, 0.4]) {
    assert.throws(() => pack(bin, [empty, [1, 1, 1, count]], true), RangeError)
  }
  assert.throws(() => pack(bin, [empty], false), TypeError)
  assert.throws(() => pack(bin, [empty, empty, empty], false), TypeError)
  assert.throws(() => pack(bin, [empty, empty], 'true' as unknown as boolean), TypeError)
})

test('固定种子的随机混装检查边界、支撑、顺序、数量与朝向', () => {
  let seed = 20261212
  function random(n: number) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return Math.floor((seed / 4294967296) * n)
  }
  function group(): PackGroup {
    return [(10 + random(240)) / 10, (10 + random(220)) / 10, (10 + random(180)) / 10, random(17)]
  }
  for (let i = 0; i < 500; i++) {
    const bin: Dimensions = [(100 + random(700)) / 10, (100 + random(550)) / 10, (100 + random(450)) / 10]
    const groups: [PackGroup, PackGroup] = [group(), group()]
    const flip = i % 2 === 0
    checkPlacement(bin, groups, flip, pack(bin, groups, flip).items)
  }
})
