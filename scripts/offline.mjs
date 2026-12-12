import { open, readFile, realpath, unlink } from 'node:fs/promises'
import { basename, dirname, extname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = await realpath(fileURLToPath(new URL('..', import.meta.url)))
const dist = join(root, 'dist')
const usage = '用法：先运行 npm run build，再运行 node scripts/offline.mjs <仓库外的目标.html> [私有.glb]。'
const policy = [
  "default-src 'none'",
  "script-src 'unsafe-inline'",
  "style-src 'unsafe-inline'",
  'img-src data: blob:',
  'font-src data:',
  'worker-src blob:',
  'connect-src data: blob:',
  "base-uri 'none'",
  "form-action 'none'"
].join('; ')

async function destinationPath(target) {
  if (extname(target).toLowerCase() !== '.html') throw new Error('目标文件的扩展名须为 .html。')
  const folder = await realpath(dirname(resolve(target)))
  const fromRoot = relative(root, folder)
  if (fromRoot !== '..' && !fromRoot.startsWith('..' + sep)) {
    throw new Error('请将离线文件保存到仓库外的已有文件夹。')
  }
  return join(folder, basename(target))
}

async function readAsset(tag, attribute, extension) {
  const url = tag.match(new RegExp('\\s' + attribute + '\\s*=\\s*["\']([^"\']+)["\']', 'i'))?.[1]
  const name = url?.match(/^(?:\.\/|\/)?assets\/([\w.-]+)$/)?.[1]
  if (!name || extname(name) !== extension) throw new Error('仅支持 dist/assets 内的单个 JS 和 CSS 文件。')
  const path = join(dist, 'assets', name)
  if ((await realpath(path)) !== path) throw new Error('请使用构建产生的本地资源文件。')
  return readFile(path, 'utf8')
}

async function embedModel(path) {
  if (!path) return ''
  const bytes = await readFile(path)
  if (
    bytes.length > 40 * 1024 * 1024 ||
    bytes.length < 20 ||
    bytes.toString('ascii', 0, 4) !== 'glTF' ||
    bytes.readUInt32LE(4) !== 2 ||
    bytes.readUInt32LE(8) !== bytes.length ||
    bytes.toString('ascii', 16, 20) !== 'JSON'
  ) {
    throw new Error('请选择完整的 GLB 2.0 文件。')
  }
  const model = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)))
  for (const asset of [...(model.buffers ?? []), ...(model.images ?? [])]) {
    if (asset.uri !== undefined) throw new Error('GLB 包含外部资源，请先将贴图和缓冲区嵌入模型。')
  }
  return (
    '<script id="local-space" type="application/octet-stream">' + bytes.toString('base64') + '</script>'
  )
}

async function singlePage(modelPath) {
  const html = await readFile(join(dist, 'index.html'), 'utf8')
  const scripts = html.match(/<script\b[^>]*>\s*<\/script\s*>/gi) ?? []
  const styles = html.match(/<link\b[^>]*\brel=["']stylesheet["'][^>]*>/gi) ?? []
  if (scripts.length !== 1 || styles.length !== 1 || !/<head\b[^>]*>/i.test(html)) {
    throw new Error('需要 Vite 生成的单入口 HTML、一个 JS 和一个 CSS 文件。')
  }
  const rest = html.replace(scripts[0], '').replace(styles[0], '')
  if (
    /<(?:base|link|script)\b|\b(?:src|href|srcset|poster|action)\s*=\s*["']?(?![#"']|data:)/i.test(rest)
  ) {
    throw new Error('页面中有额外的资源引用，请先将其内联。')
  }
  const [js, css, model] = await Promise.all([
    readAsset(scripts[0], 'src', '.js'),
    readAsset(styles[0], 'href', '.css'),
    embedModel(modelPath)
  ])
  if (/@import\b|url\(\s*["']?(?![#"']|data:)/i.test(css)) {
    throw new Error('样式含有外部资源，请先内联。')
  }
  // 回调替换可保留编译产物中的 $&、$1 等字面量，转义结束标签以免浏览器提前截断。
  const licenses = await readFile(join(dist, 'THIRD-PARTY.md'), 'utf8')
  const credits =
    '<script type="text/plain" id="third-party">' + licenses.replaceAll('<', '&lt;') + '</script>'
  const safeJS = js.replace(/<\/script/gi, (tag) => '<\\/' + tag.slice(2))
  const safeCSS = css.replace(/<\/style/gi, (tag) => '<\\/' + tag.slice(2))
  return html
    .replace(
      /<head\b[^>]*>/i,
      (head) => head + '<meta http-equiv="Content-Security-Policy" content="' + policy + '">'
    )
    .replace(styles[0], () => '<style>' + safeCSS + '</style>')
    .replace(scripts[0], () => credits + model + '<script type="module">' + safeJS + '</script>')
}

async function run() {
  const args = process.argv.slice(2)
  if (args.length < 1 || args.length > 2) throw new Error(usage)
  const dest = await destinationPath(args[0])
  const content = await singlePage(args[1])
  const file = await open(dest, 'wx', 0o600)
  try {
    await file.writeFile(content, 'utf8')
  } catch (error) {
    await unlink(dest)
    throw error
  } finally {
    await file.close()
  }
  console.log('离线文件已生成：' + dest)
}

run().catch((error) => {
  const messages = {
    EEXIST: '目标文件已存在，请使用新的文件名。',
    ENOENT: '请确认构建已完成、目标文件夹已存在，并检查输入路径。'
  }
  console.error(messages[error.code] ?? error.message)
  process.exitCode = 1
})
