import assert from 'node:assert/strict'
import test from 'node:test'
import { walkingSpace, reachesWindow, passageWidth, keepPassage } from '../src/lib/walk.ts'
import { visibleRoom, item, catalog, sample, envelope, findPlace } from '../src/lib/model.ts'
import { inspect, openings } from '../src/lib/geometry.ts'

const shelf = { name: '床边层架', x: 40, z: 40, w: 50, d: 60, h: 80 }
const chair = { name: '衣架', x: 140, z: 40, w: 50, d: 60, h: 150 }
const room = { ...sample, fixed: [shelf, chair, { ...shelf, name: '桌边层架', z: 200 }] }

test('一键整理同步释放两个层架的位置、净空和行走空间，衣架不变，原场景可恢复', () => {
  const tidy = visibleRoom(room, true)
  assert.deepEqual(tidy.fixed, [chair])
  assert.equal(visibleRoom(room, false), room)
  const at = { x: 60, z: 60 }
  assert.notDeepEqual(walkingSpace(room, []).stand(at), at)
  assert.deepEqual(walkingSpace(tidy, []).stand(at), at)
  assert.equal(inspect(tidy, shelf, []).level, 'ok')
  assert.equal(inspect(room, shelf, []).level, 'error')
  const box = { ...shelf, x: 100, w: 20 }
  assert.equal(openings(room, box, []).left, 10)
  assert.equal(openings(tidy, box, []).left, 100)
})

test('可从吊柜下进入。移动不穿过家具和墙，支持贴边滑动', () => {
  const cabinet = { ...shelf, x: 370, z: 0, w: 100, h: 65, bottom: 210 }
  const wall = { ...shelf, x: 100, z: 0, w: 1, d: sample.depth }
  const space = walkingSpace({ ...sample, fixed: [cabinet] }, [wall])
  const pos = space.stand()!
  assert.equal(pos.x, sample.door.x - sample.door.r / 2)
  space.move(pos, -800, 100)
  assert.ok(pos.x >= 101 + passageWidth / 2 && pos.x < 105 + passageWidth / 2)
  assert.ok(Math.abs(pos.z - 128) < 1e-6)
  space.move(pos, 800, -500)
  assert.ok(pos.x <= sample.width - passageWidth / 2 && pos.z >= passageWidth / 2)
})

test('门口被家具挡住时换落脚点，空间占满时拒绝进入', () => {
  const blocked = { ...shelf, x: 0, z: 0, w: sample.width, d: 80 }
  assert.ok(walkingSpace(sample, [blocked]).stand()!.z >= 80 + passageWidth / 2)
  assert.equal(walkingSpace(sample, [{ ...blocked, d: sample.depth }]).stand(), undefined)
})

test('新座椅沿用试摆的尺寸和旋转检测', () => {
  for (const kind of ['stool', 'armchair']) {
    const p = item(catalog.findIndex((c) => c[0] === kind))
    const barrier = { ...shelf, x: 170, z: 170, w: 100, d: 120 }
    findPlace(p, sample, [barrier])
    assert.equal(inspect(sample, envelope(p), [barrier]).level, 'ok')
    p.turn = 1
    assert.equal(envelope(p).w, p.d)
  }
})

test('无重叠的摆法也可能阻断通道。检查可以绕行，排除吊柜', () => {
  const empty = { ...sample, fixed: [] }
  const barrier = { ...shelf, x: 0, z: 170, w: sample.width - 30 }
  assert.equal(inspect(empty, barrier, []).level, 'ok')
  assert.equal(reachesWindow(empty, [barrier]), false)
  assert.equal(reachesWindow(empty, [{ ...barrier, w: sample.width - 60 }]), true)
  assert.equal(reachesWindow(empty, [{ ...barrier, bottom: 185 }]), true)
  assert.equal(reachesWindow({ ...empty, door: { x: 300, r: 40 } }, []), false)
})

test('默认试放会给通道让位，未挡路的物品保持原位', () => {
  const empty = { ...sample, fixed: [] }
  const divider = { ...shelf, x: 0, z: 170, w: empty.width - 75 }
  const p = item(catalog.findIndex(([kind]) => kind === 'stool'))
  p.x = empty.width - p.w
  p.z = divider.z
  assert.equal(reachesWindow(empty, [divider]), true)
  assert.equal(reachesWindow(empty, [divider, envelope(p)]), false)
  keepPassage(p, empty, [divider])
  assert.equal(reachesWindow(empty, [divider, envelope(p)]), true)
  assert.equal(inspect(empty, envelope(p), [divider]).level, 'ok')
  const placed = envelope(p)
  keepPassage(p, empty, [divider])
  assert.deepEqual(envelope(p), placed)
})
