import test from 'node:test'
import assert from 'node:assert/strict'
import { sample, initial, validateRoom, clip, envelope, findPlace, item } from '../src/lib/model.ts'
import { inspect } from '../src/lib/geometry.ts'

test('旋转后平面尺寸互换、面积守恒、贴墙位置受限', () => {
  const p = item(0)
  const w = envelope(p).w,
    d = envelope(p).d
  p.turn = 1
  p.x = 600
  p.z = -2
  clip(p, sample)
  const b = envelope(p)
  assert.equal(b.w, d)
  assert.equal(b.d, w)
  assert.equal(b.w * b.d, w * d)
  assert.equal(b.x + b.w, sample.width)
  assert.equal(b.z, 0)
})
test('添加另一件物品时寻找无冲突的位置', () => {
  const first = envelope(initial(sample).products[0])
  const p = item(0)
  findPlace(p, sample, [first])
  assert.equal(inspect(sample, envelope(p), [first]).level, 'ok')
})
test('无效模型元数据被拒绝，合法样板间可通过校验', () => {
  assert.equal(validateRoom(sample), sample)
  for (const bad of [
    undefined,
    {},
    { ...sample, width: NaN },
    { ...sample, door: { x: 2, r: 99 } },
    { ...sample, fixed: [{ x: 0 }] }
  ])
    assert.throws(() => validateRoom(bad))
})
