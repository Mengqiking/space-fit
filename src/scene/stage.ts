import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { buildRoom, dispose } from './room'
import { drawGaps } from './measure'
import { furniture } from './furniture'
import { envelope, round, type Product } from '../lib/model'
import type { Dimensions, PackedItem } from '../lib/pack'
import type { Room } from '../lib/geometry'

type Actions = { choose: (id: string) => void; move: (x: number, z: number) => void; finish: () => void }
const plane = new T.Plane(new T.Vector3(0, 1, 0), 0)
const scaler = (i: number) => Math.max(0.1, i)
const UP = new T.Vector3(0, 1, 0)

export function stage(canvas: HTMLCanvasElement, actions: Actions) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    preserveDrawingBuffer: true
  })
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  const labels = document.createElement('canvas')
  labels.setAttribute('aria-hidden', 'true')
  labels.style.pointerEvents = 'none'
  canvas.after(labels)
  let dimensions: Room,
    highlight: Product | undefined,
    goods: Product[] = []
  const scene = new T.Scene()
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 30000)
  const orbit = new OrbitControls(camera, canvas)
  orbit.enablePan = false
  orbit.maxPolarAngle = 1.405
  orbit.minPolarAngle = 0.00001
  orbit.minZoom = 0.52
  orbit.maxZoom = 5
  const light = new T.DirectionalLight(0xfff6e8, 2.03)
  const fill = new T.DirectionalLight(0xe1f2ff, 0.74)
  fill.position.set(-0.7, 0.8, -0.52)
  light.castShadow = true
  light.shadow.mapSize.set(2048, 2048)
  light.shadow.bias = -0.00025
  light.shadow.normalBias = 0.7
  light.shadow.radius = 3.4
  const ambient = new T.HemisphereLight(0xfffffa, 0xf2e4dc, 1.7)
  const root = new T.Group(),
    packages = new T.Group(),
    additions = new T.Group()
  root.add(additions)
  scene.add(root, packages, ambient, fill, light, light.target)
  const ray = new T.Raycaster()
  let size = [400, 350, 260],
    top = false,
    inBox = false,
    zones = true,
    animation = 0,
    dead = false
  let roomGroup: T.Group | undefined
  let walls: T.Object3D[] = []
  let selected: T.Box3Helper | undefined
  let drag: { id: number; dx: number; dz: number } | null = null
  const models = new Map<string, { mesh: T.Group; props: string; image?: string }>()
  const ground = new T.Mesh(new T.PlaneGeometry(15000, 15000), new T.ShadowMaterial({ opacity: 0.115 }))
  ground.rotation.x = -Math.PI / 2
  scene.add(ground)
  function draw() {
    if (animation || dead) return
    animation = requestAnimationFrame(() => {
      animation = 0
      const eye = camera.position.clone().sub(orbit.target).normalize()
      for (const o of walls) {
        if (o.userData.backCut) {
          o.visible = top || eye.z >= -0.02
          continue
        }
        const v = ({ north: eye.z, south: -eye.z, east: -eye.x, west: eye.x } as Record<string, number>)[
          o.userData.wall
        ]
        o.visible = !top && v > 0.023
      }
      if (!inBox && roomGroup) roomGroup.getObjectByName('zones')!.visible = zones
      renderer.render(scene, camera)
      labels.hidden = inBox || !top || !highlight
      if (!labels.hidden && highlight) {
        drawGaps(
          labels,
          camera,
          dimensions,
          envelope(highlight),
          goods.filter((p) => p.id !== highlight?.id).map(envelope)
        )
      }
    })
  }
  function resize() {
    const width = canvas.clientWidth,
      height = canvas.clientHeight
    if (!width || !height) return
    renderer.setSize(width, height, false)
    const aspect = width / height,
      [w, d, h] = size
    const span = top
      ? Math.max(w / aspect, d) * 1.19
      : Math.max(Math.hypot(w, d) / aspect, Math.hypot(w, d) * 0.56 + h * 0.82) * (inBox ? 1.26 : 1.145)
    camera.left = (-span * aspect) / 2
    camera.right = (span * aspect) / 2
    camera.top = span / 2
    camera.bottom = -span / 2
    camera.updateProjectionMatrix()
    draw()
  }
  function reset() {
    const [w, d, h] = size,
      span = Math.max(w, d, h)
    orbit.target.set(w / 2, top ? 0 : h * (inBox ? 0.5 : 0.42), d / 2)
    camera.position
      .copy(orbit.target)
      .addScaledVector(top ? new T.Vector3(0, 2, 0.00002) : new T.Vector3(1.45, 1.86, 2.47), span)
    camera.up.copy(UP)
    camera.zoom = 1
    light.target.position.set(w / 2, 0, d / 2)
    light.position.copy(light.target.position).addScaledVector(new T.Vector3(0.55, 1.75, 0.93), span)
    const rad = span * 1.18
    Object.assign(light.shadow.camera, {
      left: -rad,
      right: rad,
      top: rad,
      bottom: -rad,
      near: 0.01,
      far: span * 5
    })
    light.shadow.normalBias = 0.0012 * span
    light.shadow.camera.updateProjectionMatrix()
    ground.position.y = inBox ? -0.1 : -13.3
    orbit.enableRotate = !top
    orbit.update()
    resize()
  }
  orbit.addEventListener('change', draw)
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  function setRoom(room: Room, glb?: T.Group) {
    if (roomGroup) {
      root.remove(roomGroup)
      dispose(roomGroup)
    }
    dimensions = room
    roomGroup = buildRoom(room, glb)
    root.add(roomGroup)
    walls = []
    roomGroup.traverse((o) => {
      if (o.userData.wall || o.userData.backCut) walls.push(o)
    })
    size = [room.width, room.depth, room.height]
    inBox = false
    root.visible = true
    packages.visible = false
    reset()
  }
  function items(list: Product[], id: string, status: string) {
    highlight = list.find((p) => p.id === id)
    goods = list
    if (selected) {
      scene.remove(selected)
      selected.dispose()
      selected = undefined
    }
    for (const [key, value] of models)
      if (!list.some((p) => p.id === key)) {
        additions.remove(value.mesh)
        dispose(value.mesh)
        models.delete(key)
      }
    for (const p of list) {
      const props = [p.kind, p.w, p.d, p.h, p.color].join('|')
      const old = models.get(p.id)
      if (!old || props !== old.props || p.image !== old.image) {
        if (old) {
          additions.remove(old.mesh)
          dispose(old.mesh)
        }
        const mesh = furniture(p.kind, p.w, p.d, p.h, p.color)
        mesh.userData.uid = p.id
        if (p.image && p.image.startsWith('data:image/')) {
          const map = new T.TextureLoader().load(p.image, draw)
          map.colorSpace = T.SRGBColorSpace
          const sticker = new T.Mesh(
            new T.PlaneGeometry(p.w * 0.985, p.h * 0.985),
            new T.MeshBasicMaterial({ map, transparent: true, alphaTest: 0.05 })
          )
          sticker.position.set(0, p.h / 2, p.d / 2 + 0.08)
          mesh.add(sticker)
        }
        additions.add(mesh)
        models.set(p.id, { mesh, props, image: p.image })
      }
      const mesh = models.get(p.id)!.mesh
      const { x, z, w, d } = envelope(p)
      mesh.position.set(x + w / 2, 0, z + d / 2)
      mesh.rotation.y = (p.turn * Math.PI) / 2
      if (p.id === id && !inBox) {
        const bounds = new T.Box3(
          new T.Vector3(x - 1, 0.7, z - 1),
          new T.Vector3(x + w + 1, p.h + 1, z + d + 1)
        )
        selected = new T.Box3Helper(
          bounds,
          new T.Color(status === 'error' ? '#e14e29' : status === 'warn' ? '#cf7817' : '#007d69')
        )
        const mat = selected.material as T.LineBasicMaterial
        mat.depthTest = false
        mat.transparent = true
        selected.renderOrder = 8
        scene.add(selected)
      }
    }
    draw()
  }
  function packView(dims: Dimensions, pad: number, list: PackedItem[]) {
    const change = !inBox || size.some((u, i) => u !== dims[i])
    inBox = true
    root.visible = false
    packages.visible = true
    if (selected) selected.visible = false
    size = [...dims]
    dispose(packages)
    const [w, d, h] = size
    const cube = new T.BoxGeometry(w, h, d)
    const frame = new T.LineSegments(
      new T.EdgesGeometry(cube),
      new T.LineBasicMaterial({ color: '#6c553d', transparent: true, opacity: 0.85, depthTest: false })
    )
    frame.renderOrder = 5
    frame.position.set(w / 2, h / 2, d / 2)
    packages.add(frame)
    const shell = new T.Mesh(
      cube,
      new T.MeshStandardMaterial({
        color: '#d8b888',
        transparent: true,
        opacity: 0.32,
        side: T.BackSide,
        depthWrite: false
      })
    )
    shell.position.copy(frame.position)
    packages.add(shell)
    const base = new T.Mesh(
      new T.BoxGeometry(w, scaler(pad), d),
      new T.MeshStandardMaterial({ color: '#ddc5a3' })
    )
    base.position.set(w / 2, pad / 2 - 0.05, d / 2)
    base.receiveShadow = true
    packages.add(base)
    for (const o of list) {
      const m = new T.Mesh(
        new RoundedBoxGeometry(o.w * 0.992, o.h * 0.992, o.d * 0.992, 2, 0.35),
        new T.MeshStandardMaterial({ color: o.k ? '#e5965e' : '#579e97' })
      )
      m.position.set(pad + o.x + o.w / 2, pad + o.z + o.h / 2, d - pad - o.y - o.d / 2)
      m.castShadow = true
      m.receiveShadow = true
      packages.add(m)
      const border = new T.BoxHelper(m, new T.Color(o.k ? '#ffce9e' : '#9bcfc6'))
      packages.add(border)
    }
    if (change) reset()
    else draw()
  }
  function locate(e: PointerEvent) {
    const rect = canvas.getBoundingClientRect()
    ray.setFromCamera(
      new T.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        1 - ((e.clientY - rect.top) / rect.height) * 2
      ),
      camera
    )
    return ray.ray.intersectPlane(plane, new T.Vector3())
  }
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      if (inBox || e.button !== 0 || drag) return
      const pos = locate(e)
      if (!pos) return
      let hit: T.Object3D | undefined = ray.intersectObjects(additions.children, true)[0]?.object
      while (hit && !hit.userData.uid) hit = hit.parent ?? undefined
      if (!hit) return
      e.stopImmediatePropagation()
      actions.choose(hit.userData.uid)
      drag = { id: e.pointerId, dx: pos.x - hit.position.x, dz: pos.z - hit.position.z }
      canvas.setPointerCapture(e.pointerId)
      orbit.enabled = false
      canvas.classList.add('moving')
    },
    true
  )
  canvas.addEventListener('pointermove', (e) => {
    const pos = locate(e)
    if (drag && pos && e.pointerId === drag.id) {
      actions.move(round(pos.x - drag.dx), round(pos.z - drag.dz))
    } else if (!inBox && e.buttons === 0)
      canvas.classList.toggle('pick', !!ray.intersectObjects(additions.children, true).length)
  })
  const end = (e: PointerEvent) => {
    if (drag?.id === e.pointerId) {
      drag = null
      orbit.enabled = true
      canvas.classList.remove('moving')
      actions.finish()
    }
  }
  canvas.onlostpointercapture = canvas.onpointerup = canvas.onpointercancel = end
  return {
    setRoom,
    items,
    packView,
    windowSide() {
      const vector = camera.position.clone().sub(orbit.target)
      vector.z = -Math.abs(vector.z)
      vector.x = -Math.abs(vector.x)
      camera.position.copy(orbit.target).add(vector)
      orbit.update()
      draw()
    },
    showRoom(r: Room) {
      inBox = false
      root.visible = true
      packages.visible = false
      size = [r.width, r.depth, r.height]
      reset()
    },
    planar(value: boolean) {
      top = value
      reset()
    },
    mark(value: boolean) {
      zones = value
      draw()
    },
    reset,
    zoom(n: number) {
      camera.zoom = T.MathUtils.clamp(camera.zoom * n, 0.52, 5)
      camera.updateProjectionMatrix()
      draw()
    },
    destroy() {
      dead = true
      cancelAnimationFrame(animation)
      observer.disconnect()
      orbit.dispose()
      labels.remove()
      dispose(scene)
      light.shadow.dispose()
      renderer.dispose()
    }
  }
}
