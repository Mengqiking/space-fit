import { Vector3, type OrthographicCamera } from 'three'
import { openings, type Rect, type Room } from '../lib/geometry'
import { round } from '../lib/model'

// 将俯视测量投影到独立图层，标尺线宽和文字大小不随镜头缩放。
export function drawGaps(
  canvas: HTMLCanvasElement,
  camera: OrthographicCamera,
  room: Room,
  item: Rect,
  others: Rect[]
) {
  const w = canvas.clientWidth,
    h = canvas.clientHeight
  const scale = Math.min(window.devicePixelRatio || 1, 2)
  canvas.width = w * scale
  canvas.height = h * scale
  const ctx = canvas.getContext('2d')!
  ctx.scale(scale, scale)
  ctx.font = '500 12px system-ui'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const p = (x: number, z: number) => {
    const v = new Vector3(x, 0, z).project(camera)
    return [((v.x + 1) * w) / 2, ((1 - v.y) * h) / 2]
  }
  const { left, right, front, back } = openings(room, item, others)
  const { x, z, w: a, d: b } = item
  const taken: number[][] = []
  function rule(cx: number, cz: number, dx: number, dz: number) {
    const [u, v] = p(cx, cz),
      [endX, endY] = p(cx + dx, cz + dz)
    const horizontal = dz === 0,
      length = Math.hypot(endX - u, endY - v)
    if (length < 10) return
    const label = round(Math.abs(dx + dz)) + ' cm'
    const width = ctx.measureText(label).width + 14
    const midX = (u + endX) / 2,
      midY = (v + endY) / 2
    const tx = horizontal ? midX : midX + width / 2 + 7,
      ty = horizontal ? midY - 17 : midY
    if (
      tx - width / 2 < 0 ||
      tx + width / 2 > w ||
      ty - 12 < 0 ||
      ty + 12 > h ||
      taken.some(([l, t]) => Math.abs(tx - l) < width + 6 && Math.abs(ty - t) < 26)
    )
      return
    taken.push([tx, ty])
    const i = horizontal ? 0 : 4,
      j = horizontal ? 4 : 0
    ctx.beginPath()
    ctx.moveTo(u, v)
    ctx.lineTo(endX, endY)
    ctx.moveTo(u - i, v - j)
    ctx.lineTo(u + i, v + j)
    ctx.moveTo(endX - i, endY - j)
    ctx.lineTo(endX + i, endY + j)
    ctx.strokeStyle = '#ffffffde'
    ctx.lineWidth = 3
    ctx.stroke()
    ctx.strokeStyle = '#125041'
    ctx.lineWidth = 1.4
    ctx.stroke()
    ctx.beginPath()
    ctx.roundRect(tx - width / 2, ty - 10, width, 20, 5)
    ctx.fillStyle = '#19483feb'
    ctx.fill()
    ctx.fillStyle = '#fff'
    ctx.fillText(label, tx, ty + 0.5)
  }
  rule(x, z + b / 2, -left, 0)
  rule(x + a, z + b / 2, right, 0)
  rule(x + a / 2, z, 0, -back)
  rule(x + a / 2, z + b, 0, front)
}
