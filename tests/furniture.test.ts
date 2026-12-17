import assert from 'node:assert/strict'
import test from 'node:test'
import { Box3, Matrix4, Vector3 } from 'three'
import { furniture } from '../src/scene/furniture.ts'

const models: Record<string, [number, number, number]> = {
  bed: [150, 200, 95],
  sofa: [205, 88, 85],
  wardrobe: [180, 58, 220],
  desk: [120, 80, 75],
  stool: [40, 40, 44],
  armchair: [72, 68, 78],
  chair: [52, 54, 86],
  shelf: [85, 32, 190],
  plant: [48, 48, 110],
  rug: [200, 160, 1.5],
  carton: [48, 36, 32],
  cabinet: [100, 45, 85],
  table: [130, 70, 74],
  box: [25, 20, 12],
  rack: [90, 48, 164],
  lamp: [38, 38, 155]
}

for (const [kind, dimensions] of Object.entries(models)) {
  test(kind + ' 的模型落地、可独立摆放且不超出输入的尺寸', () => {
    for (const [w, d, h] of [dimensions, [35, 80, 20] as const]) {
      const model = furniture(kind, w, d, h, '#91a696')
      model.updateMatrix()
      assert.ok(model.matrix.equals(new Matrix4()))
      const bounds = new Box3().setFromObject(model, true)
      const limit = new Box3(new Vector3(-w / 2, 0, -d / 2), new Vector3(w / 2, h, d / 2))
      // 顶点按 float32 存储，容许不到一百分之一毫米的舍入误差。
      assert.ok(!bounds.isEmpty() && limit.expandByScalar(0.0001).containsBox(bounds))
      assert.ok(Math.abs(bounds.min.y) < 0.0001)
    }
  })
}
