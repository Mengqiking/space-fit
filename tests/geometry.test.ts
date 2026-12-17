import assert from 'node:assert/strict'
import test from 'node:test'
import { inspect, openings, type Rect, type Room } from '../src/lib/geometry.ts'

const room: Room = {
  name: '测试空间',
  width: 420,
  depth: 320,
  height: 260,
  door: { x: 380, r: 80 },
  window: { x: 130, w: 120, bottom: 90, h: 130 },
  fixed: []
}
const item: Rect = { name: '边几', x: 100, z: 100, w: 40, d: 50, h: 70 }

function check(patch: Partial<Rect>, fixed: Rect[] = [], others: Rect[] = []) {
  return inspect({ ...room, fixed }, { ...item, ...patch }, others)
}

test('四面墙、地板和天花板允许贴合，超出一毫米就报错', () => {
  assert.equal(check({ x: 0, z: 0, h: room.height }).level, 'ok')
  assert.equal(check({ x: 380, z: 270 }).level, 'ok')
  for (const patch of [
    { x: -0.1 },
    { z: -0.1 },
    { x: 380.1 },
    { z: 270.1 },
    { bottom: -0.1 },
    { h: 260.1 },
    { bottom: 100, h: 160.1 }
  ]) {
    assert.equal(check(patch).level, 'error')
  }
  for (const patch of [{ x: Number.NaN }, { w: -1 }, { d: 0 }, { h: Infinity }]) {
    assert.equal(check(patch).level, 'error')
  }
})

test('固定家具与可移动物品按三维外廓检查，接触边界不算重叠', () => {
  const desk = { ...item, name: '长桌', x: 140 }
  assert.equal(check({}, [desk]).level, 'ok')
  assert.equal(check({}, [], [desk]).nearest, 0)
  assert.match(check({ x: 100.1 }, [desk]).title, /长桌/)
  assert.equal(check({ x: 100.1 }, [], [desk]).level, 'error')
  assert.equal(check({ x: 0.1, w: 0.2 }, [{ ...desk, x: 0.3 }]).level, 'ok')
  assert.equal(check({ x: 110, bottom: desk.h }, [desk]).level, 'ok')
})

test('能通过吊柜下方，只有超过柜底才碰撞', () => {
  const overhead = { ...item, name: '吊柜', bottom: 200, h: 60 }
  assert.equal(check({ h: 200 }, [overhead]).level, 'ok')
  const tooTall = check({ h: 200.1 }, [overhead])
  assert.equal(tooTall.level, 'error')
  assert.match(tooTall.title, /吊柜/)
  assert.match(tooTall.detail, /0.1 cm/)
})

test('门轴左下方按四分之一圆检查，包含跨轴的物件，排除圆弧外的角落', () => {
  assert.match(check({ x: 310, z: 10 }).title, /房门/)
  assert.equal(check({ x: 370, z: 60 }).level, 'error')
  assert.equal(check({ x: 380, z: 10 }).level, 'ok')
  assert.equal(check({ x: 265, z: 65 }).level, 'ok')
  // 距门轴横向 48、纵向 64，恰好与半径 80 的弧线相切。
  assert.equal(check({ x: 292, z: 64 }).level, 'ok')
  assert.equal(check({ x: 292, z: 63.9 }).level, 'error')
})

test('柜门只向前预留空间，实际碰撞优先于警告', () => {
  const cabinet = { ...item, name: '收纳柜', x: 100, z: 10, d: 40, h: 160, clearance: 50 }
  assert.equal(check({ z: 100 }, [cabinet]).level, 'ok')
  assert.equal(check({ z: 99 }, [cabinet]).level, 'warn')
  assert.equal(check({ z: 99, x: 140 }, [cabinet]).level, 'ok')
  assert.equal(check({ z: 99, bottom: 160 }, [cabinet]).level, 'ok')
  assert.equal(check({ z: 49 }, [cabinet]).level, 'error')
  assert.equal(check({ z: 99 }, [cabinet], [item]).level, 'error')
  assert.equal(inspect(room, cabinet, [{ ...item, z: 90 }]).level, 'warn')
})

test('靠窗预警要求平面位置、窗台高度和距墙距离同时满足', () => {
  assert.equal(check({ z: 270, h: 90 }).level, 'ok')
  assert.equal(check({ z: 270, h: 100 }).level, 'warn')
  assert.equal(check({ z: 255, h: 100 }).level, 'warn')
  assert.equal(check({ z: 254, h: 100 }).level, 'ok')
  assert.equal(check({ x: 90, z: 270, h: 100 }).level, 'ok')
  assert.equal(check({ z: 270, h: 30, bottom: 220 }).level, 'ok')
})

test('最近家具可在斜角，四面直线净空只计算正对物品，前方为 +Z', () => {
  const diagonal = { ...item, name: '书报架', x: 143, z: 154 }
  assert.equal(check({}).nearest, 100)
  assert.equal(check({}, [diagonal]).nearest, 5)
  assert.match(check({}, [], [diagonal]).detail, /书报架/)
  assert.deepEqual(openings(room, item, [diagonal]), { left: 100, right: 280, front: 170, back: 100 })
  const fixed = [
    { ...item, x: 30 },
    { ...item, z: 30 },
    { ...item, x: 145, bottom: 80 }
  ]
  const others = [{ ...item, x: 160 }, { ...item, z: 190 }, { ...item, x: 200 }, diagonal]
  assert.deepEqual(openings({ ...room, fixed }, item, others), { left: 30, right: 20, front: 40, back: 20 })
  assert.equal(openings(room, item, [{ ...item, x: 135 }]).right, 0)
  assert.equal(openings(room, { ...item, z: -1 }, []).back, 0)
})

test('默认中文保持不变，英文可显示最近墙面、固定家具和可移动物品', () => {
  const englishRoom = { ...room, name: 'Studio' }
  const table = { ...item, name: 'Side table' }
  const rack = { ...item, name: 'Shelf', x: 143, z: 154 }
  const original = inspect(englishRoom, table, [])
  assert.deepEqual(original, inspect(englishRoom, table, [], false))
  assert.equal(original.title, '外廓无冲突')
  assert.equal(original.detail, '距最近的墙面 100 cm')
  assert.deepEqual(inspect(englishRoom, table, [], true), {
    level: 'ok', title: 'No overlap', detail: '100 cm from the nearest wall', nearest: 100
  })
  const fixed = inspect({ ...englishRoom, fixed: [rack] }, table, [], true)
  assert.equal(fixed.detail, '5 cm from Shelf')
  assert.deepEqual(inspect(englishRoom, table, [rack], true), fixed)
})

test('英文提示覆盖尺寸、边界、碰撞和门窗，语言切换不改变判定和净距', () => {
  const table = { ...item, name: 'Side table' }
  const cabinet = { ...table, name: 'Cabinet', z: 10, d: 40, clearance: 50 }
  const cases: [Partial<Rect>, Rect[], RegExp, RegExp][] = [
    [{ w: 0 }, [], /Invalid dimensions/, /position/],
    [{ x: -2.5 }, [], /Outside the room/, /2\.5 cm/],
    [{ bottom: -1 }, [], /Below floor/, /1 cm/],
    [{ h: 270 }, [], /ceiling/, /10 cm/],
    [{}, [{ ...table, name: 'Sofa' }], /Overlaps with Sofa/, /rotate/],
    [{ h: 210 }, [{ ...table, name: 'Wall cabinet', bottom: 200, h: 60 }], /Wall cabinet/, /10 cm too tall/],
    [{ x: 310, z: 10 }, [], /Door blocked/, /open fully/],
    [{ z: 99 }, [cabinet], /Cabinet may not open fully/, /50 cm/],
    [{ z: 270, h: 100 }, [], /Window may be blocked/, /90 cm/]
  ]
  for (const [patch, fixed, title, detail] of cases) {
    const space = { ...room, name: 'Studio', fixed }
    const product = { ...table, ...patch }
    const zh = inspect(space, product, [])
    const en = inspect(space, product, [], true)
    assert.equal(en.level, zh.level)
    assert.equal(en.nearest, zh.nearest)
    assert.match(en.title, title)
    assert.match(en.detail, detail)
    assert.doesNotMatch(en.title + en.detail, /\p{Script=Han}/u)
  }
})
