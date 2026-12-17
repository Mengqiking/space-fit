import { catalog, type Product } from './model.ts'

// 中文原文是界面文案的键。模型、物品和用户存档始终使用原始数据。
const messages = {
  空间试摆: 'Room planner',
  纸箱试装: 'Box packing',
  '用真实尺寸在房间里试摆家具，比较摆放间距与纸箱装箱方案。':
    'Try furniture at actual size, check clearances and see how items fit in a box.',
  工具: 'Tools',
  本机保存: 'Saved locally',
  仅本次使用: 'Session only',
  操作说明: 'Help',
  纸箱内视图: 'Inside the box',
  缓冲层过厚: 'Too much padding',
  可用: 'Usable space',
  立体: '3D',
  俯视: 'Top view',
  第一视角: 'Walk',
  退出漫游: 'Exit walk',
  回到门口: 'Entrance',
  看选中物品: 'View item',
  拖动画面环视: 'Drag to look around',
  '按 WASD 或方向键移动': 'Move with WASD or arrow keys',
  '按 Esc 退出': 'Esc to exit',
  长按箭头移动: 'Hold arrows to move',
  '没有足够的站立空间，请先移动物品': 'Move an item to make room for walking.',
  前进: 'Walk forward',
  后退: 'Walk backward',
  左移: 'Step left',
  右移: 'Step right',
  隐藏层架和手机夹: 'Hide shelves & mount',
  恢复层架和手机夹: 'Restore shelves & mount',
  同时切换床边和桌边的黑色三层架及床头手机夹:
    'Toggle both black shelving units and the bedside phone mount',
  试摆圆凳: 'Try stool',
  通道估算:
    'Clearance is estimated using a 45 cm wide footprint from the door to the window. This is a floor plan estimate. Check the actual space before buying.',
  试摆单人沙发: 'Try armchair',
  漫游说明:
    'Enter at the door. Drag to look around, then hold the on-screen arrows or use WASD to walk. Tap an item to select it. View item turns toward the selected piece. Return to 3D or Top view to drag furniture.',
  '交互式空间，可旋转缩放，选中物品可用方向键移动':
    'Interactive view. Rotate and zoom, or move the selected item with the arrow keys.',
  '当前浏览器未启用 WebGL 2，请开启图形加速后重新打开。':
    'WebGL 2 is unavailable. Enable graphics acceleration and reopen this page.',
  '正在准备空间…': 'Loading scene…',
  缩小: 'Zoom out',
  放大: 'Zoom in',
  视图复位: 'Reset view',
  撤销: 'Undo',
  重做: 'Redo',
  看窗: 'Window view',
  开门范围: 'Door swing',
  物品: 'Item',
  俯视测量: 'Top view measurements',
  拖动空白处旋转: 'Drag empty space to rotate',
  拖动物品试摆: 'Drag an item to move it',
  滚轮或双指缩放: 'Scroll or pinch to zoom',
  试摆物品: 'Items',
  添加物品: 'Add item',
  查看试摆清单: 'View item list',
  商品正面: 'Front of product',
  物品名称: 'Item name',
  占地: 'Footprint',
  复制物品: 'Duplicate item',
  删除物品: 'Delete item',
  外部尺寸: 'Dimensions',
  净空: 'Clearance',
  厘米: 'cm',
  长: 'Length',
  宽: 'Width',
  高: 'Height',
  距左墙: 'Left wall',
  距上墙: 'Back wall',
  '快捷键 R': 'Shortcut R',
  '转 90°': 'Rotate 90°',
  '四向净空，单位厘米': 'Clearance on each side in centimeters',
  左方净空: 'Left',
  右方净空: 'Right',
  前方净空: 'Front',
  后方净空: 'Back',
  外观: 'Appearance',
  仅保存在本机: 'Local only',
  设为: 'Set color to',
  自定义颜色: 'Custom color',
  更换正面图: 'Replace front image',
  选择或粘贴商品图: 'Add or paste product photo',
  移除图片: 'Remove image',
  按纸箱内尺寸试装: 'Try packing this box',
  添加第一件试摆物品: 'Add your first item',
  '选择物品类型，填入商品详情里的尺寸。':
    'Choose an item type and enter the dimensions from the product listing.',
  切换或导入房间: 'Switch or import a room',
  纸箱内尺寸: 'Inner dimensions',
  每面缓冲: 'Padding per side',
  件已放入: 'packed',
  件数: 'Qty',
  允许侧放和倒置: 'Allow items on their side or upside down',
  分层查看: 'View by layer',
  全部物品: 'All items',
  '按规则长方体和完整底面支撑估算。未找到完整摆法时，仍可能存在其他可行方案。':
    'This estimate assumes rectangular items with fully supported bases. Other arrangements may work even if the planner cannot fit everything.',
  试摆清单: 'Item list',
  我的房间: 'My rooms',
  关闭: 'Close',
  晴日公寓: 'Sunny apartment',
  公共样板间: 'Demo room',
  内置私用房间: 'Built-in private room',
  导入本地房间: 'Import a room',
  'GLB · 最大 40 MB': 'GLB · up to 40 MB',
  房间导入说明:
    'Use a self-contained GLB with SpaceFit door, window and furniture footprint data. Each room keeps its own layout. Imported models and product images stay in this browser.',
  先确认尺寸: 'Check the dimensions',
  尺寸说明:
    'Use the outside dimensions of each item for the room and the inside dimensions of the box for packing. Photos appear on the front only. Crop out the background for a clearer preview. Existing furniture sizes and positions may be estimates, so measure again before buying.',
  试摆与测量: 'Move and measure',
  试摆说明:
    'Drag an item or move it with the arrow keys. Press R to rotate. Hold Shift with an arrow key to move 10 cm at a time. Existing furniture stays in place. Distances follow the top view, with the back at the top and the front at the bottom. Orange areas mark the space needed to open doors and cabinets.',
  核对结果: 'Check the fit',
  结果说明:
    'Fit checks use rectangular outlines and exclude the delivery path, handles and hinges. Changes are saved in this browser. Clearing site data removes them.',
  '单个布局最多预览 24 件物品': 'Each layout can hold up to 24 items.',
  '请选择 16 MB 内的 JPG、PNG 或 WebP 图片': 'Choose a JPG, PNG or WebP file up to 16 MB.',
  缓冲层已占满箱内空间: 'Padding takes up all the available space.',
  待添加物品: 'No items yet',
  已找到可行摆法: 'Everything fits',
  当前条件装不下: 'Items will not fit',
  暂未找到完整摆法: 'Only a partial fit found',
  填写物品数量即可试装: 'Enter item quantities to try packing.',
  '请按商家标注填写纸箱内尺寸，外尺寸不能直接用于装箱':
    'Enter the inside dimensions from the listing. Outside dimensions include the box walls.',
  '本地房间无法读取，已打开样板间': 'Could not load the saved room. The demo room is open.',
  '请选择 40 MB 以内的房间 GLB': 'Choose a GLB room file up to 40 MB.',
  '请使用二进制 glTF 2.0 文件': 'Choose a binary glTF 2.0 file.',
  '请使用包含有效 spaceFit 尺寸、门窗和家具占地的房间 GLB':
    'Choose a GLB with valid SpaceFit dimensions, door, window and furniture footprints.',
  '为保护本地数据，房间模型必须自包含': 'Use a self-contained model with all assets embedded.',
  模型含外部资源: 'The model contains external resources.',
  '模型不兼容，请检查 GLB 和 spaceFit 场景信息':
    'Incompatible model. Check the GLB file and its SpaceFit scene data.'
}

const paragraphs = {
  通道估算: '用直径 45 厘米的圆，从房门向窗边试走。仅按家具矩形外廓和地面网格估算，购买前请实测。',
  漫游说明:
    '从门口进入后，拖动画面环视，长按屏幕箭头或使用 WASD 行走。点家具选中，点“看选中物品”转向它。切回立体或俯视可以拖动家具。',
  房间导入说明:
    '房间模型需自包含，并带有 SpaceFit 门窗和家具占地数据。更换房间会保留各自的试摆布局。导入的模型与商品图仅存于当前浏览器。',
  尺寸说明:
    '试摆采用商品外尺寸，装箱使用纸箱内部净尺寸。照片只用于正面预览，建议先裁掉背景。原有家具位置与尺寸可能来自估算，购买前请复测。',
  试摆说明:
    '拖动物品或使用方向键微调，按 R 旋转，按住 Shift 每次移动 10 cm。固定家具不可移动。位置与净空按俯视图计算，上为后，下为前。橙色区域表示门和柜子的开启范围。',
  结果说明:
    '碰撞检查使用矩形外廓，暂未包含搬入路径、门把手和铰链厚度。每次修改会自动保存在当前设备，清除站点数据会移除这些本地更改。'
}
export type Message = keyof typeof messages
export function translate(key: Message, english: boolean) {
  if (english) return messages[key]
  return Object.hasOwn(paragraphs, key) ? paragraphs[key as keyof typeof paragraphs] : key
}
export function importError(error: unknown): Message {
  return error instanceof Error && Object.hasOwn(messages, error.message)
    ? (error.message as Message)
    : '模型不兼容，请检查 GLB 和 spaceFit 场景信息'
}

const names = new Map(
  Object.entries({
    晴日公寓: 'Sunny apartment',
    床: 'Bed',
    双人床: 'Double bed',
    单人床: 'Single bed',
    床头柜: 'Nightstand',
    衣柜: 'Wardrobe',
    吊柜: 'Overhead cabinet',
    沙发: 'Sofa',
    双人沙发: 'Loveseat',
    书桌: 'Desk',
    椅子: 'Chair',
    盆栽: 'Potted plant',
    衣架: 'Clothes rack',
    落地衣架: 'Clothes rack',
    床边层架: 'Bedside shelves',
    桌边层架: 'Desk shelves',
    打包纸箱: 'Packing box',
    收纳矮柜: 'Low cabinet',
    置物架: 'Shelving unit',
    小方桌: 'Side table',
    自定义物品: 'Custom item',
    餐椅: 'Dining chair',
    软垫圆凳: 'Padded stool',
    单人沙发: 'Armchair',
    落地灯: 'Floor lamp'
  })
)
export function stockName(name: string, english: boolean) {
  if (!english) return name
  return names.get(name) ?? name.replace(/^卧室\s*([A-Z0-9]+)$/, 'Bedroom $1')
}

// 识别旧存档里的预设及副本名称。用户自定义的名字在两种语言下原样显示。
export function productName(p: Product, english: boolean) {
  if (!english || p.customName) return p.name
  const base = catalog.find(([kind]) => kind === p.kind)?.[1]
  if (!base || p.name.replace(/( 副本)+$/, '') !== base) return p.name
  return stockName(base, true) + p.name.slice(base.length).replaceAll(' 副本', ' copy')
}

export function copyName(p: Product, english: boolean) {
  // 预设名称的副本使用统一后缀，显示时再翻译。自定义名称的副本保留创建时所用语言。
  const preset = productName(p, true) !== p.name
  if (preset) return p.name.length <= 22 ? p.name + ' 副本' : p.name
  return p.name.slice(0, 20) + (english ? ' copy' : ' 副本')
}

const preference = 'space-fit:language'
export function readLanguage() {
  try {
    return localStorage.getItem(preference) === 'en'
  } catch {
    return false
  }
}
export function rememberLanguage(english: boolean) {
  try {
    localStorage.setItem(preference, english ? 'en' : 'zh-CN')
  } catch {
    // 浏览器禁用存储时仍可在本页切换。
  }
}
