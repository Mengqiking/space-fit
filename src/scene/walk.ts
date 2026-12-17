import { PerspectiveCamera } from 'three'
import { clamp } from '../lib/model.ts'
import type { Rect, Room } from '../lib/geometry'
import { walkingSpace } from '../lib/walk.ts'

const directions: Record<string, [number, number]> = {
  w: [0, 1],
  s: [0, -1],
  a: [-1, 0],
  d: [1, 0],
  arrowup: [0, 1],
  arrowdown: [0, -1],
  arrowleft: [-1, 0],
  arrowright: [1, 0]
}

export function walkthrough(draw: () => void) {
  const camera = new PerspectiveCamera(72, 1, 0.8, 8000)
  camera.rotation.order = 'YXZ'
  const held = new Map<string, [number, number]>()
  let space: ReturnType<typeof walkingSpace>
  let frame = 0,
    last = 0
  let look: { id: number; x: number; y: number; moved: boolean } | undefined

  function stop() {
    look = undefined
    held.clear()
    cancelAnimationFrame(frame)
    frame = 0
  }
  function update(r: Room, items: Rect[], entry = false) {
    space = walkingSpace(r, items)
    const at = space.stand(entry ? undefined : camera.position)
    if (!at) return false
    camera.position.set(at.x, space.eye, at.z)
    if (entry) {
      stop()
      camera.lookAt(r.width * 0.45, space.eye * 0.55, r.depth * 0.65)
    }
    draw()
    return true
  }
  function focus(p?: Rect) {
    if (!p) return
    camera.lookAt(p.x + p.w / 2, p.h / 2, p.z + p.d / 2)
    draw()
  }
  function tick(now: number) {
    frame = 0
    if (!held.size) return
    let side = 0,
      forward = 0
    for (const [x, z] of held.values()) {
      side += x
      forward += z
    }
    const step = (clamp(now - last, 0, 75) * 0.105) / Math.max(1, Math.hypot(side, forward))
    last = now
    const sin = Math.sin(camera.rotation.y),
      cos = Math.cos(camera.rotation.y)
    space.move(camera.position, (side * cos - forward * sin) * step, (-side * sin - forward * cos) * step)
    draw()
    frame = requestAnimationFrame(tick)
  }
  function press(key: string, source = key) {
    if (!Object.hasOwn(directions, key)) return false
    held.set(source, directions[key])
    if (!frame) {
      last = performance.now()
      tick(last + 16)
    }
    return true
  }
  function release(source: string) {
    held.delete(source)
  }
  function start(e: PointerEvent) {
    if (look) return
    look = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false }
    ;(e.currentTarget as HTMLCanvasElement).setPointerCapture(e.pointerId)
  }
  function turn(e: PointerEvent) {
    if (look?.id !== e.pointerId) return
    const dx = e.clientX - look.x,
      dy = e.clientY - look.y
    if (!look.moved && Math.hypot(dx, dy) < 3) return
    look.moved = true
    const speed = 2.5 / Math.max(320, (e.currentTarget as HTMLCanvasElement).clientHeight)
    // 拖住全景，画面中的物体跟随手指或鼠标移动，镜头向相反方向转动。
    camera.rotation.y += dx * speed
    camera.rotation.x = clamp(camera.rotation.x + dy * speed, -1.51, 1.45)
    look.x = e.clientX
    look.y = e.clientY
    draw()
  }
  function end(e: PointerEvent) {
    if (look?.id !== e.pointerId) return false
    const clicked = !look.moved && e.type === 'pointerup'
    look = undefined
    return clicked
  }
  function resize(aspect: number) {
    camera.aspect = aspect
    camera.fov = clamp(90 / aspect, 62, 88)
    camera.updateProjectionMatrix()
  }
  return { camera, update, focus, press, release, stop, start, turn, end, resize }
}
