<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import {
  Box,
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
  SquareStack,
  Package
} from '@lucide/vue'
import { inspect, openings } from './lib/geometry'
import { pack, type Dimensions } from './lib/pack'
import {
  sample,
  initial,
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
import Num from './NumberField.vue'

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
  LampFloor
]
const palette = ['#78A59C', '#B2C7D7', '#D4AD80', '#BE7557', '#E6DFCE', '#525E6C']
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
  toast = ref(''),
  saved = ref('本机保存')
const embedded = document.getElementById('local-space')?.textContent?.trim()
const room = shallowRef(sample),
  layout = ref<Layout>(initial(sample)),
  cart = ref(defaultPack()),
  level = ref(-1)
const current = computed(() => layout.value.products.find((i) => i.id === layout.value.active))
const rest = computed(() => layout.value.products.filter((p) => p.id !== layout.value.active).map(envelope))
const footprint = computed(() => current.value && envelope(current.value))
const status = computed(() => footprint.value && inspect(room.value, footprint.value, rest.value))
const space = computed(() => footprint.value && openings(room.value, footprint.value, rest.value))
const dims = ['长', '宽', '高'] as const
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
const show = (text: string) => {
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
  pop.value = mode
  modal.value?.showModal()
}
function select(id: string) {
  layout.value.active = id
  modal.value?.close()
}
function remove() {
  const arr = layout.value.products.filter((p) => p.id !== layout.value.active)
  layout.value = { products: arr, active: arr.at(-1)?.id || '' }
  change()
}
function add(index: number, origin?: Product) {
  if (layout.value.products.length >= 24) {
    show('单个布局最多预览 24 件物品')
    return
  }
  const p = origin
    ? { ...origin, id: crypto.randomUUID(), name: origin.name.slice(0, 16) + ' 副本' }
    : item(index)
  findPlace(p, room.value, layout.value.products.map(envelope))
  layout.value.products.push(p)
  select(p.id)
  change()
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
}
function rename(e: Event) {
  const input = e.target as HTMLInputElement,
    p = current.value
  if (!p) return
  p.name = input.value.trim() || p.name
  input.value = p.name
  change()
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
    ? { items: [], impossible: '缓冲层已占满箱内空间' }
    : pack(inner.value, cart.value.groups, cart.value.flip)
)
const total = computed(() => cart.value.groups.reduce((a, g) => a + g[3], 0))
const levels = computed(() => [...new Set(results.value.items.map((o) => o.z))].sort((a, b) => a - b))
const lid = computed(() =>
  round(inner.value[2] - Math.max(0, ...results.value.items.map((o) => o.z + o.h)))
)
const complete = computed(() => total.value > 0 && results.value.items.length === total.value)
const packTitle = computed(() =>
  !total.value
    ? '待添加物品'
    : complete.value
      ? '已找到可行摆法'
      : results.value.impossible
        ? '当前条件装不下'
        : '暂未找到完整摆法'
)
const packNote = computed(
  () =>
    results.value.impossible ||
    (!total.value
      ? '填写物品数量即可试装'
      : '已放入 ' +
        results.value.items.length +
        ' / ' +
        total.value +
        ' 件 · 顶部剩余 ' +
        lid.value +
        ' cm')
)
function refresh() {
  if (!scene || busy.value) return
  if (isBox.value) {
    const list = results.value.items.filter((o) => level.value < 0 || o.z === level.value)
    scene.packView(cart.value.bin, cart.value.pad, list)
  } else scene.items(layout.value.products, layout.value.active, status.value?.level || 'ok')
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
  room.value = r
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
    if (source instanceof File && source.size > 40 * 1024 * 1024) throw new Error('模型不得超过 40 MB')
    const data =
      source === 'demo' ? undefined : source === 'original' ? localBytes() : await source.arrayBuffer()
    await load(data)
    write(keyModel, source === 'demo' ? 'demo' : source === 'original' ? undefined : data)
  } catch (e) {
    show(
      e instanceof Error && e.message.includes('请')
        ? e.message
        : '模型不兼容，请检查 GLB 和 spaceFit 场景信息'
    )
  } finally {
    if (file.value) file.value.value = ''
    busy.value = false
    refresh()
  }
}
onMounted(async () => {
  window.addEventListener('paste', paste)
  window.addEventListener('keydown', keys)
  try {
    scene = stage(canvas.value!, { choose: select, move, finish: change })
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
})
</script>
<template>
  <header>
    <div class="brand">
      <span class="icon"><Box :size="24" /></span>SpaceFit
    </div>
    <nav aria-label="工具">
      <button :class="{ on: !isBox }" @click="tab = 'room'"><House />空间试摆</button>
      <button :class="{ on: isBox }" @click="tab = 'pack'"><PackageOpen />纸箱试装</button>
    </nav>
    <div class="utility">
      <span class="saved"><HardDrive />{{ saved }}</span
      ><button class="square" title="操作说明" aria-label="操作说明" @click="dialog('help')">
        <HelpCircle />
      </button>
    </div>
  </header>
  <main>
    <section class="viewport">
      <div class="stage-head">
        <div v-if="isBox">
          <h1>纸箱内视图</h1>
          <div class="muted">
            {{ inner.some((v) => v <= 0) ? '缓冲层过厚' : '可用 ' + inner.join(' × ') + ' cm' }}
          </div>
        </div>
        <div v-else>
          <button class="name" @click="dialog('model')">{{ room.name }}<ChevronDown /></button>
          <div class="muted">
            {{ room.width }} × {{ room.depth }} cm · {{ round((room.width * room.depth) / 10000) }} m²
          </div>
        </div>
        <div class="views">
          <button :class="{ on: !top }" @click="top = false"><Box />立体</button
          ><button :class="{ on: top }" @click="top = true"><Grid2x2 />俯视</button>
        </div>
      </div>
      <div class="stage">
        <canvas ref="canvas" aria-label="交互式空间，可旋转缩放，选中物品可用方向键移动"></canvas>
        <div class="message" role="status" v-if="busy || fatal">
          {{ fatal ? '当前浏览器未启用 WebGL 2，请开启图形加速后重新打开。' : '正在准备空间…' }}
        </div>
        <div class="message toast" role="status" v-if="toast">{{ toast }}</div>
      </div>
      <div class="toolbar">
        <div class="tools">
          <button class="square" title="缩小" aria-label="缩小" @click="scene?.zoom(0.83)">
            <Minus />
          </button>
          <button class="square" title="放大" aria-label="放大" @click="scene?.zoom(1.2)"><Plus /></button>
          <button class="square" title="视图复位" aria-label="视图复位" @click="scene?.reset()">
            <Maximize />
          </button>
          <template v-if="!isBox">
            <i></i
            ><button
              class="square"
              title="撤销"
              aria-label="撤销"
              :disabled="!history.length"
              @click="reverse()"
            >
              <Undo2 />
            </button>
            <button
              class="square"
              title="重做"
              aria-label="重做"
              :disabled="!future.length"
              @click="reverse(true)"
            >
              <Redo2 />
            </button>
          </template>
        </div>
        <div v-if="!isBox" class="line preset">
          <button v-if="!top" class="toolzone" @click="lookAtWindow()"><PanelTop />看窗</button>
          <button class="toolzone" @click="zones = !zones" :class="{ active: zones }" :aria-pressed="zones">
            <ScanLine />开门范围
          </button>
        </div>
        <div v-else class="muted legend"><i></i>物品 A<i></i>物品 B</div>
      </div>
      <div class="hint">
        <Move3d />{{ top ? '俯视测量' : '拖动空白处旋转'
        }}<template v-if="!isBox"><span>·</span><Move />拖动物品试摆</template><span>·</span>滚轮或双指缩放
      </div>
    </section>
    <aside v-if="!isBox">
      <div class="row">
        <button class="section-title" @click="dialog('list')">
          试摆物品 <span class="count">{{ layout.products.length }}</span
          ><ChevronDown />
        </button>
        <button class="primary" @click="dialog('library')"><Plus />添加物品</button>
      </div>
      <template v-if="current && status && space && footprint">
        <div class="picked">
          <button class="product" title="查看试摆清单" @click="dialog('list')">
            <img v-if="current.image" :src="current.image" alt="商品正面" />
            <component v-else :is="icons[catalog.findIndex((c) => c[0] === current!.kind)] || Box" />
          </button>
          <div class="editable">
            <input
              :value="current.name"
              maxlength="25"
              aria-label="物品名称"
              @change="rename"
              @keydown.enter="($event.target as HTMLInputElement).blur()"
            /><small
              >{{ current.turn * 90 }}° · 占地
              {{ Number(((current.w * current.d) / 10000).toFixed(3)) }} m²</small
            >
          </div>
          <button class="square" title="复制物品" aria-label="复制物品" @click="add(0, current)">
            <Copy />
          </button>
          <button class="square" title="删除物品" aria-label="删除物品" @click="remove"><Trash2 /></button>
        </div>
        <div class="row">
          <h2>外部尺寸</h2>
          <small>厘米</small>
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
            label="距左墙"
            :min="0"
            :max="Math.max(0, room.width - footprint.w)"
            :value="current.x"
            @change="edit('x', $event)"
          />
          <Num
            label="距上墙"
            :min="0"
            :max="Math.max(0, room.depth - footprint.d)"
            :value="current.z"
            @change="edit('z', $event)"
          />
          <button class="secondary" title="快捷键 R" @click="rotate"><RotateCw />转 90°</button>
        </div>
        <div class="result" :class="status.level" aria-live="polite">
          <div class="line">
            <CheckCircle2 v-if="status.level === 'ok'" /><AlertTriangle v-else /><b>{{ status.title }}</b>
          </div>
          <p>{{ status.detail }}</p>
          <div class="gaps" aria-label="四向净空，单位厘米">
            <div
              v-for="[label, n] in [
                ['左', space.left],
                ['右', space.right],
                ['前', space.front],
                ['后', space.back]
              ]"
              :key="label"
            >
              <small>{{ label }}方净空</small><b>{{ round(Number(n)) }}</b>
            </div>
          </div>
        </div>
        <div class="row">
          <h2>外观</h2>
          <small>仅保存在本机</small>
        </div>
        <div class="palette">
          <button
            v-for="color in palette"
            :key="color"
            :style="{ background: color }"
            :aria-label="'设为 ' + color"
            :class="{ selected: current.color === color }"
            @click="appearance({ color })"
          >
            <Check v-if="current.color === color" /></button
          ><label class="custom" title="自定义颜色"
            ><Plus /><input
              type="color"
              aria-label="自定义颜色"
              :value="current.color"
              @change="appearance({ color: ($event.target as HTMLInputElement).value })"
          /></label>
        </div>
        <div class="line">
          <button class="upload" @click="picture?.click()">
            <ImagePlus />{{ current.image ? '更换正面图' : '选择或粘贴商品图' }}</button
          ><button
            v-if="current.image"
            class="square"
            title="移除图片"
            aria-label="移除图片"
            @click="appearance({ image: undefined })"
          >
            <X />
          </button>
        </div>
        <button v-if="current.kind === 'carton'" class="secondary wide" @click="fromBox">
          <PackageOpen />按纸箱内尺寸试装<ArrowUpRight />
        </button>
      </template>
      <div v-else class="empty">
        <Boxes :size="42" />
        <h2>添加第一件试摆物品</h2>
        <p>选择物品类型，填入商品详情里的尺寸。</p>
      </div>
      <div class="foot">
        <button class="text" @click="dialog('model')"><FolderOpen />切换或导入房间</button>
      </div>
    </aside>
    <aside v-else>
      <div class="row">
        <h2 class="section-title">纸箱内尺寸</h2>
        <small>厘米</small>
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
        <label for="pad">每面缓冲</label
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
          <h2 class="line"><span :class="['dot', { orange: j === 1 }]"></span>物品 {{ j ? 'B' : 'A' }}</h2>
          <small>{{ results.items.filter((o) => o.k === j).length }} / {{ g[3] }} 件已放入</small>
        </div>
        <div class="grid four">
          <Num
            v-for="(n, i) in g"
            :key="i"
            :label="i === 3 ? '件数' : dims[i]"
            :min="i === 3 ? 0 : 0.1"
            :max="i === 3 ? 16 : 600"
            :integer="i === 3"
            :value="n"
            @change="cart.groups[j][i] = $event"
          />
        </div>
      </div>
      <label class="line"><input type="checkbox" v-model="cart.flip" />允许侧放和倒置</label>
      <label class="row"
        >分层查看<select v-model.number="level">
          <option :value="-1">全部物品</option>
          <option v-for="z in levels" :key="z" :value="z">距箱底 {{ round(z + cart.pad) }} cm</option>
        </select></label
      >
      <p class="small">按规则长方体和完整底面支撑估算。未找到完整摆法时，仍可能存在其他可行方案。</p>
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
          {{ { library: '添加物品', list: '试摆清单', model: '我的房间', help: '操作说明' }[pop] }}
        </h2>
        <button class="square" aria-label="关闭" @click="modal?.close()"><X /></button>
      </div>
      <div v-if="pop === 'library'" class="catalog">
        <button v-for="(c, i) in catalog" :key="c[0]" @click="add(i)">
          <component :is="icons[i]" />{{ c[1] }}<small>{{ c.slice(2, 5).join(' × ') }} cm</small>
        </button>
      </div>
      <div v-if="pop === 'list'" class="list">
        <button v-for="p in layout.products" :key="p.id" @click="chooseItem(p.id)">
          <Box :style="{ color: p.color }" />{{ p.name }}<small>{{ p.w }} × {{ p.d }} × {{ p.h }} cm</small
          ><Check v-if="p.id === layout.active" /></button
        ><button @click="pop = 'library'"><Plus />添加物品</button>
      </div>
      <div v-if="pop === 'model'" class="list">
        <button @click="replace('demo')"><House />晴日公寓<small>公共样板间</small></button>
        <button v-if="embedded" @click="replace('original')"><HardDrive />内置私用房间</button>
        <button @click="file?.click()"><Upload />导入本地房间<small>GLB · 最大 40 MB</small></button>
        <p class="small">
          房间模型需自包含，并带有 SpaceFit
          门窗和家具占地数据。更换房间会保留各自的试摆布局。模型与商品图仅存于当前浏览器。
        </p>
      </div>
      <div v-if="pop === 'help'" class="guides">
        <h3><SlidersHorizontal />先确认尺寸</h3>
        <p>
          试摆采用商品外尺寸，装箱使用纸箱内部净尺寸。照片只用于正面预览，建议先裁掉背景。原有家具位置与尺寸可能来自估算，购买前请复测。
        </p>
        <h3><Move />试摆与测量</h3>
        <p>
          拖动物品或使用方向键微调，按 R 旋转，按住 Shift 每次移动 10
          cm。固定家具不可移动。位置与净空按俯视图计算，上为后，下为前。橙色区域表示门和柜子的开启范围。
        </p>
        <h3><SquareStack />核对结果</h3>
        <p>
          碰撞检查使用矩形外廓，暂未包含搬入路径、门把手和铰链厚度。每次修改会自动保存在当前设备，清除站点数据会移除这些本地更改。
        </p>
      </div>
    </div>
  </dialog>
</template>
