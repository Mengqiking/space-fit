import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector3 } from 'three'
import { sample } from '../src/lib/model.ts'
import { walkthrough } from '../src/scene/walk.ts'

test('第一视角拖动时，固定物体跟随手势，视点不平移', () => {
  const walk = walkthrough(() => {})
  walk.resize(1.5)
  assert.ok(walk.update(sample, []))
  const camera = walk.camera
  const position = camera.position.clone()
  const landmark = camera.getWorldDirection(new Vector3()).multiplyScalar(160).add(position)
  function project() {
    camera.updateMatrixWorld()
    const p = landmark.clone().project(camera)
    return { x: p.x, y: -p.y }
  }
  function pointer(x: number, y: number) {
    return {
      pointerId: 1,
      clientX: x,
      clientY: y,
      type: 'pointerup',
      currentTarget: { clientHeight: 600, setPointerCapture() {} }
    } as unknown as PointerEvent
  }
  const center = project()
  walk.start(pointer(300, 300))
  walk.turn(pointer(240, 300))
  assert.ok(project().x < center.x)
  walk.turn(pointer(360, 300))
  assert.ok(project().x > center.x)
  walk.turn(pointer(300, 240))
  assert.ok(project().y < center.y)
  walk.turn(pointer(300, 360))
  assert.ok(project().y > center.y)
  assert.equal(walk.end(pointer(300, 360)), false)
  assert.deepEqual(camera.position, position)
  walk.start(pointer(100, 100))
  walk.turn(pointer(101, 101))
  assert.ok(walk.end(pointer(101, 101)))
})
