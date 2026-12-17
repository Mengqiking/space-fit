<script setup lang="ts">
import { computed, nextTick, onMounted, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import {
  Box,
  Languages,
  Footprints,
  Eye,
  EyeOff,
  Focus,
  ArrowUp,
  ArrowLeft,
  ArrowDown,
  ArrowRight,
  Boxes,
  PackageOpen,
  Plus,
  Minus,
  Maximize,
  Copy,
  Trash2,
  RotateCw,
  Undo2,
  Redo2,
  ImagePlus,
  SlidersHorizontal,
  Upload,
  Check,
  ChevronDown,
  Armchair,
  BedDouble,
  DoorOpen,
  Sofa,
  Layers,
  Grid2x2,
  ScanLine,
  CheckCircle2,
  AlertTriangle,
  Archive,
  Table2,
  Flower2,
  Shirt,
  LampFloor,
  X,
  Move3d,
  Move,
  ArrowUpRight,
  HelpCircle,
  FolderOpen,
  House,
  PanelTop,
  HardDrive,
  Mouse,
  Ruler,
  SquareStack,
  Package
} from '@lucide/vue'
import { inspect, openings, nearestObject } from './lib/geometry'
import { keepPassage, passageWidth, reachesWindow } from './lib/walk'
import { pack, type Dimensions } from './lib/pack'
import {
  sample,
  initial,
  accessories,
  visibleRoom,
  catalog,
  clip,
  envelope,
  findPlace,
  item,
  defaultPack,
  round,
  clamp,
  type Layout,
  type Product,
  type Packing
} from './lib/model'
import { localStore, photo } from './lib/save'
import { stage } from './scene/stage'
import { parseRoom } from './scene/room'
import StoolIcon from './StoolIcon.vue'
import Num from './NumberField.vue'
import {
  translate,
  productName,
  copyName,
  stockName,
  readLanguage,
  rememberLanguage,
  importError,
  type Message
} from './lib/language'

const english = ref(readLanguage())
const t = (key: Message) => translate(key, english.value)
const itemLabel = (p: Product) => productName(p, english.value)
const toggleLabel = computed(() => (english.value ? 'Switch to Chinese' : 'Switch to English'))
function toggleLanguage() {
  english.value = !english.value
  rememberLanguage(english.value)
}
watch(
  english,
  (en) => {
    document.documentElement.lang = en ? 'en' : 'zh-CN'
    document.title = 'SpaceFit · ' + t('空间试摆')
    document
      .querySelector('meta[name="description"]')
      ?.setAttribute('content', t('用真实尺寸在房间里试摆家具，比较摆放间距与纸箱装箱方案。'))
  },
  { immediate: true }
)

const icons = [
  Package,
  Archive,
  Layers,
  Table2,
  Box,
  Armchair,
  Shirt,
  Sofa,
  PanelTop,
  BedDouble,
  DoorOpen,
  Flower2,
  LampFloor,
  StoolIcon,
  Armchair
]
const trials = [
  { index: catalog.findIndex(([key]) => key === 'stool'), label: '试摆圆凳' },
  { index: catalog.findIndex(([key]) => key === 'armchair'), label: '试摆单人沙发' }
] as const
const steps = [
  ['w', '前进', ArrowUp],
  ['a', '左移', ArrowLeft],
  ['s', '后退', ArrowDown],
  ['d', '右移', ArrowRight]
] as const
const palette = ['#C69257', '#D1B78D', '#F0EBDE', '#9CA792', '#92604A', '#565856']
const canvas = ref<HTMLCanvasElement>(),
  file = ref<HTMLInputElement>(),
  picture = ref<HTMLInputElement>(),
  modal = ref<HTMLDialogElement>()
const tab = ref<'room' | 'pack'>('room'),
  isBox = computed(() => tab.value === 'pack')
const pop = ref<'library' | 'help' | 'model' | 'list'>('library')
const top = ref(false),
  zones = ref(true),
  busy = ref(true),
  fatal = ref(false),
  toast = ref<Message | ''>(''),
  saved = ref<Message>('本机保存')
const embedded = document.getElementById('local-space')?.textContent?.trim()
const sourceRoom = shallowRef(sample),
  canHide = ref(false),
  walking = ref(false),
  layout = ref<Layout>(initial(sample)),
  cart = ref(defaultPack()),
  level = ref(-1)
const cleared = computed(() => canHide.value && !!layout.value.accessoriesHidden)
const room = computed(() => visibleRoom(sourceRoom.value, cleared.value))
const current = computed(() => layout.value.products.find((i) => i.id === layout.value.active))
// 只替换测量提示里的名称，保留模型内的网格名称、用户存档和撤销记录。
const displayRoom = computed(() => {
  const r = room.value
  if (!english.value) return r
  return {
    ...r,
    name: stockName(r.name, true),
    fixed: r.fixed.map((f) => ({ ...f, name: stockName(f.name, true) }))
  }
})
const rest = computed(() =>
  layout.value.products
    .filter((p) => p.id !== layout.value.active)
    .map((p) => ({ ...envelope(p), name: itemLabel(p) }))
)
const footprint = computed(() => current.value && envelope(current.value))
const status = computed(
  () => footprint.value && inspect(displayRoom.value, footprint.value, rest.value, english.value)
)
const nearestFurniture = computed(() => {
  if (!footprint.value) return
  const group = displayRoom.value.fixed
  const obj = nearestObject(footprint.value, [...group, ...rest.value]).closest
  if (!obj) return
  return english.value && group.includes(obj) ? 'the ' + obj.name.toLowerCase() : obj.name
})
const space = computed(() => footprint.value && openings(room.value, footprint.value, rest.value))
const passage = computed(() => reachesWindow(room.value, layout.value.products.map(envelope)))
const passageNote = computed(() => {
  const d = passageWidth + ' cm'
  if (english.value)
    return passage.value ? 'Door to window · ' + d + ' path estimated' : 'No ' + d + ' path found to window'
  return passage.value ? '门口到窗边 · 预计可留 ' + d + ' 通道' : '门口到窗边 · 未找到 ' + d + ' 通道'
})
const dims = computed(() => [t('长'), t('宽'), t('高')])
const reversible = ['w', 'd', 'h'] as const
const db = localStore()
let scene: ReturnType<typeof stage> | undefined,
  key = 'sample',
  timer = 0,
  record = '',
  mem = true
const history = shallowRef<string[]>([]),
  future = shallowRef<string[]>([])
const keyModel = embedded ? 'offline' : 'visitor'
const show = (text: Message) => {
  toast.value = text
  clearTimeout(timer)
  timer = window.setTimeout(() => (toast.value = ''), 4300)
}
const failSave = () => {
  mem = false
  saved.value = '仅本次使用'
}
function write(k: string, o: unknown) {
  if (mem) db.put(k, o).catch(failSave)
}
async function read<T>(k: string) {
  try {
    return await db.get<T>(k)
  } catch {
    failSave()
    return undefined
  }
}
function change() {
  const now = JSON.stringify(layout.value)
  if (now === record) return
  if (record) history.value = [...history.value.slice(-19), record]
  future.value = []
  record = now
  write(key, JSON.parse(now))
}
function reverse(redo = false) {
  const source = redo ? future : history,
    target = redo ? history : future
  if (!source.value.length) return
  target.value = [...target.value, record]
  record = source.value.at(-1)!
  source.value = source.value.slice(0, -1)
  layout.value = JSON.parse(record)
  write(key, JSON.parse(record))
}
function dialog(mode: typeof pop.value) {
  scene?.stop()
  pop.value = mode
  modal.value?.showModal()
}
function select(id: string) {
  layout.value.active = id
  modal.value?.close()
}
function remove() {
  const arr = layout.value.products.filter((p) => p.id !== layout.value.active)
  layout.value = { ...layout.value, products: arr, active: arr.at(-1)?.id || '' }
  change()
}
function add(index: number, origin?: Product) {
  if (layout.value.products.length >= 24) {
    show('单个布局最多预览 24 件物品')
    return
  }
  const p = origin
    ? {
        ...origin,
        id: crypto.randomUUID(),
        name: copyName(origin, english.value)
      }
    : item(index)
  const others = layout.value.products.map(envelope)
  findPlace(p, room.value, others)
  if (!origin && (p.kind === 'armchair' || p.kind === 'stool')) {
    keepPassage(p, room.value, others)
    if (p.kind === 'armchair' && p.z > room.value.depth / 2) p.turn = 2
  }
  layout.value.products.push(p)
  select(p.id)
  change()
  if (walking.value) nextTick(() => scene?.focusItem())
}
function move(cx: number, cz: number) {
  const p = current.value,
    b = footprint.value
  if (!p || !b) return
  function snap(v: number, max: number) {
    return round(Math.abs(v) < 2 ? 0 : Math.abs(max - v) < 2 ? max : clamp(v, 0, max))
  }
  p.x = snap(cx - b.w / 2, room.value.width - b.w)
  p.z = snap(cz - b.d / 2, room.value.depth - b.d)
}
function rotate() {
  const p = current.value,
    b = footprint.value
  if (!p || !b) return
  p.turn = (p.turn + 1) % 4
  move(b.x + b.w / 2, b.z + b.d / 2)
  change()
}
function edit(k: 'w' | 'd' | 'h' | 'x' | 'z', val: number) {
  const p = current.value
  if (p) {
    p[k] = val
    clip(p, room.value)
    change()
  }
}
function toggleAccessories() {
  layout.value.accessoriesHidden = !cleared.value
  if (!cleared.value) {
    // 恢复层架时即使当前选中了别的物品，也让冲突的物品显示在尺寸面板里。
    const parts = room.value.fixed.filter((f) => accessories.includes(f.name))
    const conflict = layout.value.products.find((p) => {
      const f = envelope(p)
      return parts.some((s) => f.x < s.x + s.w && f.x + f.w > s.x && f.z < s.z + s.d && f.z + f.d > s.z)
    })
    if (conflict) select(conflict.id)
  }
  change()
}
function blocked() {
  scene?.walk(false)
  walking.value = false
  show('没有足够的站立空间，请先移动物品')
}
function view(mode: 'top' | '3d' | 'walk') {
  if (mode === 'walk') {
    if (!scene?.walk(true)) return blocked()
    walking.value = true
  } else if (walking.value) {
    scene?.walk(false)
    walking.value = false
  }
  top.value = mode === 'top'
}
function startStep(event: PointerEvent, dir: string) {
  if (event.button !== 0) return
  const button = event.currentTarget as HTMLButtonElement
  button.setPointerCapture(event.pointerId)
  scene?.press(dir, 'pad' + event.pointerId)
}
function endStep(event: PointerEvent) {
  scene?.release('pad' + event.pointerId)
}
function keyup(e: KeyboardEvent) {
  scene?.release(e.key.toLowerCase())
}
function stopSteps() {
  scene?.stop()
}
function lookAtWindow() {
  scene?.reset()
  scene?.windowSide()
}
function appearance(patch: Pick<Partial<Product>, 'color' | 'image'>) {
  if (!current.value) return
  Object.assign(current.value, patch)
  change()
}
function chooseItem(id: string) {
  select(id)
  change()
  if (walking.value) nextTick(() => scene?.focusItem())
}
function rename(e: Event) {
  const input = e.target as HTMLInputElement,
    p = current.value
  if (!p) return
  const value = input.value.trim()
  if (value && value !== itemLabel(p)) {
    p.name = value
    p.customName = true
    change()
  }
  input.value = itemLabel(p)
}
async function attach(f?: File) {
  if (!f || isBox.value || !current.value) return
  const p = current.value
  try {
    const img = await photo(f)
    if (p !== current.value) return
    p.image = img
    p.turn %= 2
    change()
  } catch {
    show('请选择 16 MB 内的 JPG、PNG 或 WebP 图片')
  }
  if (picture.value) picture.value.value = ''
}
function paste(e: ClipboardEvent) {
  const f = e.clipboardData?.files[0]
  if (f?.type.startsWith('image/') && !modal.value?.open && !isBox.value) {
    e.preventDefault()
    attach(f)
  }
}
function keys(e: KeyboardEvent) {
  if (
    isBox.value ||
    modal.value?.open ||
    ['INPUT', 'SELECT', 'TEXTAREA'].includes((e.target as Element).tagName)
  )
    return
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
    e.preventDefault()
    reverse(e.shiftKey)
    return
  }
  if (e.metaKey || e.ctrlKey || e.altKey) return
  if (walking.value) {
    if (e.key === 'Escape') view('3d')
    else if (scene?.press(e.key.toLowerCase())) e.preventDefault()
    return
  }
  const p = current.value
  if (!p) return
  if (e.key.toLowerCase() === 'r') rotate()
  if (e.key === 'Delete' || e.key === 'Backspace') remove()
  if (e.key.startsWith('Arrow')) {
    e.preventDefault()
    const step = e.shiftKey ? 10 : 1
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight')
      edit('x', p.x + (e.key === 'ArrowLeft' ? -step : step))
    else edit('z', p.z + (e.key === 'ArrowUp' ? -step : step))
  }
}
const inner = computed(() => cart.value.bin.map((d) => round(d - 2 * cart.value.pad)) as Dimensions)
const results = computed(() =>
  inner.value.some((d) => d <= 0)
    ? { items: [], impossible: t('缓冲层已占满箱内空间') }
    : pack(inner.value, cart.value.groups, cart.value.flip, english.value)
)
const total = computed(() => cart.value.groups.reduce((a, g) => a + g[3], 0))
const levels = computed(() => [...new Set(results.value.items.map((o) => o.z))].sort((a, b) => a - b))
const lid = computed(() =>
  round(inner.value[2] - Math.max(0, ...results.value.items.map((o) => o.z + o.h)))
)
const complete = computed(() => total.value > 0 && results.value.items.length === total.value)
const packTitle = computed(() =>
  !total.value
    ? t('待添加物品')
    : complete.value
      ? t('已找到可行摆法')
      : results.value.impossible
        ? t('当前条件装不下')
        : t('暂未找到完整摆法')
)
const packNote = computed(() => {
  if (results.value.impossible) return results.value.impossible
  if (!total.value) return t('填写物品数量即可试装')
  const count = results.value.items.length + ' / ' + total.value
  return english.value
    ? `${count} packed · ${lid.value} cm above items`
    : `已放入 ${count} 件 · 顶部剩余 ${lid.value} cm`
})
function refresh() {
  if (!scene || busy.value) return
  if (isBox.value) {
    const list = results.value.items.filter((o) => level.value < 0 || o.z === level.value)
    scene.packView(cart.value.bin, cart.value.pad, list)
  } else
    scene.items(
      layout.value.products,
      layout.value.active,
      status.value?.level || 'ok',
      room.value,
      cleared.value
    )
}
watch([layout, level], refresh, { deep: true })
watch(
  cart,
  () => {
    level.value = -1
    refresh()
    if (!busy.value) write('packing', JSON.parse(JSON.stringify(cart.value)))
  },
  { deep: true }
)
watch(tab, () => {
  if (walking.value) view('3d')
  if (!isBox.value) scene?.showRoom(room.value)
  refresh()
})
watch(top, (v) => scene?.planar(v))
watch(zones, (v) => scene?.mark(v))
function fromBox() {
  if (!current.value) return
  tab.value = 'pack'
  show('请按商家标注填写纸箱内尺寸，外尺寸不能直接用于装箱')
}
async function load(buf?: ArrayBuffer) {
  const source = buf ? await parseRoom(buf) : undefined
  let hash = 'sample'
  if (buf) {
    const bytes = await crypto.subtle.digest('SHA-256', buf)
    hash = 'model-' + Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('')
  }
  const r = source?.room ?? sample
  const stored = await read<Layout>(hash)
  key = hash
  if (walking.value) view('3d')
  canHide.value = !!source?.canHideAccessories
  sourceRoom.value = r
  layout.value = stored && Array.isArray(stored.products) ? stored : initial(r)
  history.value = []
  future.value = []
  record = JSON.stringify(layout.value)
  tab.value = 'room'
  top.value = false
  scene?.setRoom(r, source?.group)
}
function localBytes() {
  if (!embedded) return
  return Uint8Array.from(atob(embedded), (c) => c.charCodeAt(0)).buffer
}
async function replace(source: File | 'demo' | 'original') {
  modal.value?.close()
  busy.value = true
  try {
    if (source instanceof File && source.size > 40 * 1024 * 1024)
      throw new Error('请选择 40 MB 以内的房间 GLB')
    const data =
      source === 'demo' ? undefined : source === 'original' ? localBytes() : await source.arrayBuffer()
    await load(data)
    write(keyModel, source === 'demo' ? 'demo' : source === 'original' ? undefined : data)
  } catch (e) {
    show(importError(e))
  } finally {
    if (file.value) file.value.value = ''
    busy.value = false
    refresh()
  }
}
onMounted(async () => {
  window.addEventListener('paste', paste)
  window.addEventListener('keydown', keys)
  window.addEventListener('keyup', keyup)
  window.addEventListener('blur', stopSteps)
  document.addEventListener('visibilitychange', stopSteps)
  try {
    scene = stage(canvas.value!, { choose: select, move, finish: change, blocked })
  } catch {
    busy.value = false
    fatal.value = true
    return
  }
  const c = await read<Packing>('packing')
  if (c) cart.value = c
  try {
    const cache = await read<ArrayBuffer | string>(keyModel)
    await load(cache === 'demo' ? undefined : cache instanceof ArrayBuffer ? cache : localBytes())
  } catch {
    await load()
    show('本地房间无法读取，已打开样板间')
  }
  busy.value = false
  refresh()
})
onBeforeUnmount(() => {
  scene?.destroy()
  window.removeEventListener('paste', paste)
  window.removeEventListener('keydown', keys)
  window.removeEventListener('keyup', keyup)
  window.removeEventListener('blur', stopSteps)
  document.removeEventListener('visibilitychange', stopSteps)
})
</script>
<template>
  <header>
    <div class="brand">
      <span class="icon"><Box :size="24" /></span>SpaceFit
    </div>
    <nav :aria-label="t('工具')">
      <button :class="{ on: !isBox }" @click="tab = 'room'"><House />{{ t('空间试摆') }}</button>
      <button :class="{ on: isBox }" @click="tab = 'pack'"><PackageOpen />{{ t('纸箱试装') }}</button>
    </nav>
    <div class="utility">
      <span class="saved"><HardDrive />{{ t(saved) }}</span>
      <button
        class="language"
        type="button"
        :title="toggleLabel"
        :aria-label="toggleLabel"
        lang="en"
        @click="toggleLanguage"
      >
        <Languages aria-hidden="true" />
        <span class="lang-long"
          ><b :class="{ chosen: english }">EN</b> / <b :class="{ chosen: !english }">ZH</b></span
        >
        <span class="lang-short">{{ english ? 'ZH' : 'EN' }}</span>
      </button>
      <button class="square" :title="t('操作说明')" :aria-label="t('操作说明')" @click="dialog('help')">
        <HelpCircle />
      </button>
    </div>
  </header>
  <main>
    <section class="viewport" :class="{ planar: top, walking }">
      <div class="stage-head">
        <div v-if="isBox">
          <h1>{{ t('纸箱内视图') }}</h1>
          <div class="muted">
            {{ inner.some((v) => v <= 0) ? t('缓冲层过厚') : t('可用') + ' ' + inner.join(' × ') + ' cm' }}
          </div>
        </div>
        <div v-else>
          <div class="room-title">
            <button class="name" @click="dialog('model')">{{ displayRoom.name }}<ChevronDown /></button>
            <button
              v-if="canHide"
              class="clear-parts"
              :aria-pressed="cleared"
              :aria-label="cleared ? t('恢复层架和手机夹') : t('隐藏层架和手机夹')"
              :title="cleared ? t('恢复层架和手机夹') : t('隐藏层架和手机夹')"
              :aria-description="t('同时切换床边和桌边的黑色三层架及床头手机夹')"
              @click="toggleAccessories"
            >
              <Eye v-if="cleared" aria-hidden="true" /><EyeOff v-else aria-hidden="true" />
            </button>
          </div>
          <div v-if="walking" class="muted"><Move3d />{{ t('拖动画面环视') }}</div>
          <div v-else class="muted">
            <Ruler />{{ room.width }} × {{ room.depth }} cm <i></i>
            {{ round((room.width * room.depth) / 10000) }} m²
          </div>
        </div>
        <div class="views">
          <button :class="{ on: !top && !walking }" @click="view('3d')"><Box />{{ t('立体') }}</button>
          <button :class="{ on: top }" @click="view('top')"><Grid2x2 />{{ t('俯视') }}</button>
          <button
            v-if="!isBox"
            :disabled="busy || fatal"
            class="walk-button"
            :class="{ on: walking }"
            :aria-pressed="walking"
            @click="view(walking ? '3d' : 'walk')"
          >
            <Footprints />{{ walking ? t('退出漫游') : t('第一视角') }}
          </button>
        </div>
      </div>
      <div class="stage">
        <canvas
          ref="canvas"
          :aria-label="walking ? t('漫游说明') : t('交互式空间，可旋转缩放，选中物品可用方向键移动')"
        ></canvas>
        <div class="message" role="status" v-if="busy || fatal">
          {{ fatal ? t('当前浏览器未启用 WebGL 2，请开启图形加速后重新打开。') : t('正在准备空间…') }}
        </div>
        <div class="message toast" role="status" v-if="toast">{{ t(toast) }}</div>
      </div>
      <div v-if="walking" class="walk-controls">
        <div class="pad">
          <button
            v-for="[dir, label, icon] in steps"
            :key="dir"
            :aria-label="t(label)"
            :title="t(label)"
            @pointerdown="startStep($event, dir)"
            @pointerup="endStep"
            @pointercancel="endStep"
            @lostpointercapture="endStep"
            @keydown.enter.prevent="scene?.press(dir)"
            @keyup.enter.prevent="scene?.release(dir)"
            @keydown.space.prevent="scene?.press(dir)"
            @keyup.space.prevent="scene?.release(dir)"
            @blur="scene?.release(dir)"
            @contextmenu.prevent
          >
            <component :is="icon" />
          </button>
        </div>
        <div class="walk-actions">
          <button v-if="current" class="toolzone" @click="scene?.focusItem()">
            <Focus />{{ t('看选中物品') }}
          </button>
          <button class="toolzone" @click="view('walk')"><DoorOpen />{{ t('回到门口') }}</button>
        </div>
      </div>
      <div v-else class="toolbar">
        <div class="tools">
          <button class="square" :title="t('缩小')" :aria-label="t('缩小')" @click="scene?.zoom(0.83)">
            <Minus />
          </button>
          <button class="square" :title="t('放大')" :aria-label="t('放大')" @click="scene?.zoom(1.2)">
            <Plus />
          </button>
          <button class="square" :title="t('视图复位')" :aria-label="t('视图复位')" @click="scene?.reset()">
            <Maximize />
          </button>
          <template v-if="!isBox">
            <i></i
            ><button
              class="square"
              :title="t('撤销')"
              :aria-label="t('撤销')"
              :disabled="!history.length"
              @click="reverse()"
            >
              <Undo2 />
            </button>
            <button
              class="square"
              :title="t('重做')"
              :aria-label="t('重做')"
              :disabled="!future.length"
              @click="reverse(true)"
            >
              <Redo2 />
            </button>
          </template>
        </div>
        <div v-if="!isBox" class="line preset">
          <button v-if="!top" class="toolzone" @click="lookAtWindow()"><PanelTop />{{ t('看窗') }}</button>
          <button class="toolzone" @click="zones = !zones" :class="{ active: zones }" :aria-pressed="zones">
            <ScanLine />{{ t('开门范围') }}
          </button>
        </div>
        <div v-else class="muted legend"><i></i>{{ t('物品') }} A<i></i>{{ t('物品') }} B</div>
      </div>
      <div v-if="walking" class="hint">
        <Footprints />{{ t('按 WASD 或方向键移动') }}<span>·</span>{{ t('长按箭头移动') }}<span>·</span
        >{{ t('按 Esc 退出') }}
      </div>
      <div v-else class="hint">
        <Move3d />{{ top ? t('俯视测量') : t('拖动空白处旋转')
        }}<template v-if="!isBox"><span>·</span><Move />{{ t('拖动物品试摆') }}</template
        ><span>·</span><Mouse />{{ t('滚轮或双指缩放') }}
      </div>
    </section>
    <aside v-if="!isBox" class="properties">
      <div class="row">
        <button class="section-title" @click="dialog('list')">
          {{ t('试摆物品') }} <span class="count">{{ layout.products.length }}</span
          ><ChevronDown />
        </button>
        <button class="primary" @click="dialog('library')"><Plus />{{ t('添加物品') }}</button>
      </div>
      <div class="trials">
        <button
          v-for="trial in trials"
          :key="trial.index"
          class="secondary"
          :title="catalog[trial.index].slice(2, 5).join(' × ') + ' cm'"
          @click="add(trial.index)"
        >
          <component :is="icons[trial.index]" />{{ t(trial.label) }}<Plus />
        </button>
      </div>
      <template v-if="current && status && space && footprint">
        <div class="picked">
          <button class="product" :title="t('查看试摆清单')" @click="dialog('list')">
            <img v-if="current.image" :src="current.image" :alt="t('商品正面')" />
            <component v-else :is="icons[catalog.findIndex((c) => c[0] === current!.kind)] || Box" />
          </button>
          <div class="editable">
            <input
              :value="itemLabel(current)"
              maxlength="25"
              :aria-label="t('物品名称')"
              @change="rename"
              @keydown.enter="($event.target as HTMLInputElement).blur()"
            /><small
              >{{ current.turn * 90 }}° · {{ t('占地') }}
              {{ Number(((current.w * current.d) / 10000).toFixed(3)) }} m²</small
            >
          </div>
          <button
            class="square"
            :title="t('复制物品')"
            :aria-label="t('复制物品')"
            @click="add(0, current)"
          >
            <Copy />
          </button>
          <button class="square" :title="t('删除物品')" :aria-label="t('删除物品')" @click="remove">
            <Trash2 />
          </button>
        </div>
        <div class="row">
          <h2>{{ t('外部尺寸') }}</h2>
          <small>{{ t('厘米') }}</small>
        </div>
        <div class="grid">
          <Num
            v-for="(k, i) in reversible"
            :key="k"
            :label="dims[i]"
            :value="current[k]"
            @change="edit(k, $event)"
          />
        </div>
        <div class="position">
          <Num
            :label="t('距左墙')"
            :min="0"
            :max="Math.max(0, room.width - footprint.w)"
            :value="current.x"
            @change="edit('x', $event)"
          />
          <Num
            :label="t('距上墙')"
            :min="0"
            :max="Math.max(0, room.depth - footprint.d)"
            :value="current.z"
            @change="edit('z', $event)"
          />
          <button class="secondary" :title="t('快捷键 R')" @click="rotate">
            <RotateCw />{{ t('转 90°') }}
          </button>
        </div>
        <div class="result" :class="status.level" aria-live="polite">
          <div class="row">
            <h2>{{ t('净空') }}</h2>
            <div v-if="status.level === 'ok'" class="line valid"><CheckCircle2 />{{ status.title }}</div>
          </div>
          <div v-if="status.level === 'ok'" class="distance">
            <strong>{{ round(status.nearest) }}</strong
            ><span>cm</span>
            <span v-if="nearestFurniture">{{
              english ? 'to ' + nearestFurniture : '距' + nearestFurniture
            }}</span>
            <span v-else>{{ english ? 'to the nearest wall' : '距最近的墙面' }}</span>
          </div>
          <template v-else>
            <div class="line">
              <AlertTriangle /><b>{{ status.title }}</b>
            </div>
            <p>{{ status.detail }}</p>
          </template>
          <div
            v-if="status.level === 'ok'"
            class="line route"
            :class="{ narrow: !passage }"
            :title="t('通道估算')"
          >
            <Footprints v-if="passage" /><AlertTriangle v-else />{{ passageNote }}
          </div>
          <div class="gaps" :aria-label="t('四向净空，单位厘米')">
            <div
              v-for="[label, n] in [
                [t('左方净空'), space.left],
                [t('右方净空'), space.right],
                [t('前方净空'), space.front],
                [t('后方净空'), space.back]
              ]"
              :key="label"
            >
              <small>{{ label }}</small
              ><b>{{ round(Number(n)) }}</b>
            </div>
          </div>
        </div>
        <div class="row">
          <h2>{{ t('外观') }}</h2>
          <small>{{ t('仅保存在本机') }}</small>
        </div>
        <div class="palette">
          <button
            v-for="color in palette"
            :key="color"
            :style="{ background: color }"
            :aria-label="t('设为') + ' ' + color"
            :class="{ selected: current.color === color }"
            @click="appearance({ color })"
          >
            <Check v-if="current.color === color" /></button
          ><label class="custom" :title="t('自定义颜色')"
            ><Plus /><input
              type="color"
              :aria-label="t('自定义颜色')"
              :value="current.color"
              @change="appearance({ color: ($event.target as HTMLInputElement).value })"
          /></label>
        </div>
        <div class="line">
          <button class="upload" @click="picture?.click()">
            <ImagePlus />{{ current.image ? t('更换正面图') : t('选择或粘贴商品图') }}</button
          ><button
            v-if="current.image"
            class="square"
            :title="t('移除图片')"
            :aria-label="t('移除图片')"
            @click="appearance({ image: undefined })"
          >
            <X />
          </button>
        </div>
        <button v-if="current.kind === 'carton'" class="secondary wide" @click="fromBox">
          <PackageOpen />{{ t('按纸箱内尺寸试装') }}<ArrowUpRight />
        </button>
      </template>
      <div v-else class="empty">
        <Boxes :size="42" />
        <h2>{{ t('添加第一件试摆物品') }}</h2>
        <p>{{ t('选择物品类型，填入商品详情里的尺寸。') }}</p>
      </div>
      <div class="foot">
        <button class="text" @click="dialog('model')"><FolderOpen />{{ t('切换或导入房间') }}</button>
      </div>
    </aside>
    <aside v-else>
      <div class="row">
        <h2 class="section-title">{{ t('纸箱内尺寸') }}</h2>
        <small>{{ t('厘米') }}</small>
      </div>
      <div class="grid">
        <Num
          v-for="(n, i) in cart.bin"
          :key="i"
          :label="dims[i]"
          :value="n"
          @change="cart.bin[i] = $event"
        />
      </div>
      <div class="row">
        <label for="pad">{{ t('每面缓冲') }}</label
        ><input id="pad" type="range" v-model.number="cart.pad" min="0" max="10" step=".5" /><b
          >{{ cart.pad }} cm</b
        >
      </div>
      <div class="result" aria-live="polite" :class="{ warn: !complete }">
        <div class="line">
          <CheckCircle2 v-if="complete" /><AlertTriangle v-else /><b>{{ packTitle }}</b>
        </div>
        <p>{{ packNote }}</p>
      </div>
      <div v-for="(g, j) in cart.groups" :key="j" class="goods">
        <div class="row">
          <h2 class="line">
            <span :class="['dot', { orange: j === 1 }]"></span>{{ t('物品') }} {{ j ? 'B' : 'A' }}
          </h2>
          <small
            >{{ results.items.filter((o) => o.k === j).length }} / {{ g[3] }} {{ t('件已放入') }}</small
          >
        </div>
        <div class="grid four">
          <Num
            v-for="(n, i) in g"
            :key="i"
            :label="i === 3 ? t('件数') : dims[i]"
            :min="i === 3 ? 0 : 0.1"
            :max="i === 3 ? 16 : 600"
            :integer="i === 3"
            :value="n"
            @change="cart.groups[j][i] = $event"
          />
        </div>
      </div>
      <label class="line"><input type="checkbox" v-model="cart.flip" />{{ t('允许侧放和倒置') }}</label>
      <label class="row"
        >{{ t('分层查看')
        }}<select v-model.number="level">
          <option :value="-1">{{ t('全部物品') }}</option>
          <option v-for="z in levels" :key="z" :value="z">
            {{ english ? round(z + cart.pad) + ' cm from base' : '距箱底 ' + round(z + cart.pad) + ' cm' }}
          </option>
        </select></label
      >
      <p class="small">
        {{ t('按规则长方体和完整底面支撑估算。未找到完整摆法时，仍可能存在其他可行方案。') }}
      </p>
    </aside>
  </main>
  <input
    ref="file"
    hidden
    type="file"
    accept=".glb"
    @change="
      (e) => {
        const f = (e.target as HTMLInputElement).files?.[0]
        if (f) replace(f)
      }
    "
  />
  <input
    ref="picture"
    hidden
    type="file"
    accept="image/jpeg,image/webp,image/png"
    @change="attach(($event.target as HTMLInputElement).files?.[0])"
  />
  <dialog ref="modal" @click.self="modal?.close()">
    <div class="sheet">
      <div class="row">
        <h2 class="section-title">
          {{
            { library: t('添加物品'), list: t('试摆清单'), model: t('我的房间'), help: t('操作说明') }[pop]
          }}
        </h2>
        <button class="square" :aria-label="t('关闭')" @click="modal?.close()"><X /></button>
      </div>
      <div v-if="pop === 'library'" class="catalog">
        <button v-for="(c, i) in catalog" :key="c[0]" @click="add(i)">
          <component :is="icons[i]" />{{ stockName(c[1], english)
          }}<small>{{ c.slice(2, 5).join(' × ') }} cm</small>
        </button>
      </div>
      <div v-if="pop === 'list'" class="list">
        <button v-for="p in layout.products" :key="p.id" @click="chooseItem(p.id)">
          <Box :style="{ color: p.color }" />{{ itemLabel(p)
          }}<small>{{ p.w }} × {{ p.d }} × {{ p.h }} cm</small
          ><Check v-if="p.id === layout.active" /></button
        ><button @click="pop = 'library'"><Plus />{{ t('添加物品') }}</button>
      </div>
      <div v-if="pop === 'model'" class="list">
        <button @click="replace('demo')">
          <House />{{ t('晴日公寓') }}<small>{{ t('公共样板间') }}</small>
        </button>
        <button v-if="embedded" @click="replace('original')"><HardDrive />{{ t('内置私用房间') }}</button>
        <button @click="file?.click()">
          <Upload />{{ t('导入本地房间') }}<small>{{ t('GLB · 最大 40 MB') }}</small>
        </button>
        <p class="small">
          {{ t('房间导入说明') }}
        </p>
      </div>
      <div v-if="pop === 'help'" class="guides">
        <h3><SlidersHorizontal />{{ t('先确认尺寸') }}</h3>
        <p>
          {{ t('尺寸说明') }}
        </p>
        <h3><Move />{{ t('试摆与测量') }}</h3>
        <p>
          {{ t('试摆说明') }}
        </p>
        <h3><Footprints />{{ t('第一视角') }}</h3>
        <p>{{ t('漫游说明') }}</p>
        <h3><SquareStack />{{ t('核对结果') }}</h3>
        <p>{{ t('结果说明') }}{{ english ? ' ' : '' }}{{ t('通道估算') }}</p>
      </div>
    </div>
  </dialog>
</template>
