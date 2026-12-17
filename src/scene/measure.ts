import { Vector3, type OrthographicCamera } from 'three'
import { openings, type Rect, type Room } from '../lib/geometry'
import { round } from '../lib/model'

// 将俯视测量投影到独立图层，标尺线宽和文字大小不随镜头缩放。
export function drawGaps(
  canvas: HTMLCanvasElement,
  camera: OrthographicCamera,
  room: Room,
  item: Rect,
  others: Rect[],
  accent: string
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
  const [leftX, topY] = p(x, z),
    [rightX, bottomY] = p(x + a, z + b)
  ctx.lineWidth = 2.5
  ctx.strokeStyle = accent
  ctx.strokeRect(leftX, topY, rightX - leftX, bottomY - topY)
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
    ctx.strokeStyle = '#76480a'
    ctx.lineWidth = 1.4
    ctx.stroke()
    ctx.beginPath()
    ctx.roundRect(tx - width / 2, ty - 10, width, 20, 5)
    ctx.fillStyle = '#312715f5'
    ctx.fill()
    ctx.fillStyle = '#ffca74'
    ctx.fillText(label, tx, ty + 0.5)
  }
  rule(x, z + b / 2, -left, 0)
  rule(x + a, z + b / 2, right, 0)
  rule(x + a / 2, z, 0, -back)
  rule(x + a / 2, z + b, 0, front)
}

// 以视图投影计算房间外侧的尺寸标注和选中物品包围盒，不使用固定屏幕坐标。
export function drawDraft(
  canvas: HTMLCanvasElement,
  camera: OrthographicCamera,
  r: Room,
  item: Rect | undefined,
  accent: string
) {
  const w = canvas.clientWidth,
    h = canvas.clientHeight
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  canvas.width = w * dpr
  canvas.height = h * dpr
  const ctx = canvas.getContext('2d')!
  ctx.scale(dpr, dpr)
  type Point = [number, number]
  const point = (x: number, y: number, z: number): Point => {
    const v = new Vector3(x, y, z).project(camera)
    return [((1 + v.x) * w) / 2, ((1 - v.y) * h) / 2]
  }
  function path(...points: Point[]) {
    ctx.beginPath()
    for (const p of points) ctx.lineTo(...p)
    ctx.stroke()
  }
  const center = point(r.width / 2, -13, r.depth / 2)
  function rule(a: Point, b: Point, cm: number) {
    const mid: Point = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
    const len = Math.hypot(a[0] - b[0], a[1] - b[1])
    if (len < 158) return
    if (b[0] < a[0]) [a, b] = [b, a]
    const angle = Math.atan2(b[1] - a[1], b[0] - a[0])
    const sign = Math.sign((mid[1] - center[1]) * Math.cos(angle) - (mid[0] - center[0]) * Math.sin(angle))
    ctx.save()
    ctx.translate(...mid)
    ctx.rotate(angle)
    ctx.translate(0, sign * 32)
    ctx.strokeStyle = '#c3c1b8ab'
    ctx.lineWidth = 1
    ctx.font = '500 15px system-ui'
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'center'
    const text = cm + ' cm'
    const gap = ctx.measureText(text).width / 2 + 12
    for (const edge of [-1, 1]) {
      const x = (edge * len) / 2
      path([edge * gap, 0], [x, 0])
      path([x, sign * 7], [x, -sign * 22])
      ctx.fillStyle = '#dbd9cf'
      ctx.fillRect(x - 1.7, -1.7, 3.4, 3.4)
    }
    ctx.fillStyle = '#e3e1d7'
    ctx.fillText(text, 0, 0)
    ctx.restore()
  }
  if (w > 670 && h > 455 && camera.zoom < 1.12) {
    const eye = camera.getWorldDirection(new Vector3())
    const x = eye.x < 0 ? r.width : 0,
      z = eye.z < 0 ? r.depth : 0
    rule(point(0, -13, z), point(r.width, -13, z), r.width)
    rule(point(x, -13, 0), point(x, -13, r.depth), r.depth)
  }
  if (!item) return
  const corners: Point[] = []
  for (const x of [item.x, item.x + item.w])
    for (const y of [0, item.h]) for (const z of [item.z, item.z + item.d]) corners.push(point(x, y, z))
  ctx.strokeStyle = accent
  ctx.lineWidth = 1
  ctx.globalAlpha = 0.64
  corners.forEach((v, i) => {
    for (const bit of [1, 2, 4]) if (!(i & bit)) path(v, corners[i + bit])
  })
  ctx.globalAlpha = 1
  corners.sort((a, b) => a[0] - b[0] || a[1] - b[1])
  function hull(points: Point[]) {
    const half: Point[] = []
    for (const p of points) {
      while (half.length >= 2) {
        const a = half[half.length - 2],
          b = half[half.length - 1]
        if ((b[0] - a[0]) * (p[1] - a[1]) > (b[1] - a[1]) * (p[0] - a[0])) break
        half.pop()
      }
      half.push(p)
    }
    half.pop()
    return half
  }
  const outline = [...hull(corners), ...hull([...corners].reverse())]
  ctx.lineJoin = 'round'
  ctx.lineWidth = 2.5
  ctx.shadowColor = '#332308bb'
  ctx.shadowBlur = 4
  path(...outline, outline[0])
  ctx.shadowBlur = 0
  if (w < 730 || h < 540) return
  const [x, y] = corners[0]
  const text = [item.w, item.d, item.h].join(' × ') + ' cm'
  ctx.font = '600 15px system-ui'
  const tw = ctx.measureText(text).width + 24
  if (x < tw + 70 || y < 48 || y > h - 150) return
  const ty = y + 130
  ctx.lineWidth = 1.75
  path([x, y], [x - 48, ty], [x - 60, ty])
  ctx.fillStyle = accent
  ctx.beginPath()
  ctx.arc(x, y, 3.5, 0, 2 * Math.PI)
  ctx.fill()
  ctx.beginPath()
  ctx.roundRect(x - 60 - tw, ty - 17, tw, 34, 6)
  ctx.lineWidth = 1
  ctx.fillStyle = '#211e17'
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = accent
  ctx.textBaseline = 'middle'
  ctx.fillText(text, x - 48 - tw, ty)
}
