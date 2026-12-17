import * as T from 'three'
import type { Room } from '../lib/geometry'

// 只改变已载入场景的材质，原始 GLB 与贴图不写回。
const finishes: [RegExp, string][] = [
  [/床笠|浅灰白枕套/, '#ede9df'],
  [/浅紫床裙|灰紫床裙/, '#aaa394'],
  [/雾粉包边|亚麻滚边/, '#c6bfb0'],
  [/暖白水洗棉/, '#faf8ee'],
  [/藕粉色印纸/, '#655c49'],
  [/灰粉遮光帘/, '#a9a294'],
  [/浅雾蓝织物|包边织带/, '#818575'],
  [/雾蓝棉布/, '#9b9b87'],
  [/靛蓝棉布/, '#484a46'],
  [/蜜色木皮/, '#b3906d'],
  [/浅柚木|柚木横纹|柚木立纹/, '#997755'],
  [/衣柜.*阴缝/, '#372b20'],
  [/暖白烤漆|象牙白哑光桌面|线脚象牙白/, '#e4e1d9']
]

export function studioFinish(mat: T.MeshStandardMaterial) {
  const match = finishes.find(([pattern]) => pattern.test(mat.name))
  if (match) mat.color.set(match[1])
  if (mat.map) {
    mat.map.anisotropy = 4
    mat.roughness = 0.66
  }
}

// 固定家具的接触阴影按占地生成。低矮实心柜与架空家具的遮蔽程度不同。
export function contactMap(r: Room) {
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = 1024
  const ctx = c.getContext('2d')!
  const sx = c.width / r.width,
    sz = c.height / r.depth
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, c.width, c.height)
  for (const f of r.fixed) {
    if (f.bottom) continue
    const weight = f.clearance ? 0.5 : f.w * f.d > 14000 ? 0.42 : 0.21
    for (const spread of [4, 16]) {
      ctx.filter = 'blur(' + Math.round(spread * sx) + 'px)'
      ctx.fillStyle = 'rgba(39,28,18,' + weight + ')'
      ctx.fillRect(f.x * sx, f.z * sz, f.w * sx, f.d * sz)
    }
  }
  ctx.filter = 'none'
  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  return tex
}

// 网格处于地板底面，随视角旋转和缩放。屏幕导数保证细线抗锯齿。
export function gridPlane() {
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { stepCm: { value: 25 } },
    vertexShader: `
      varying vec2 xy;
      void main(){
        vec4 world = modelMatrix * vec4(position,1.0);
        xy = world.xz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: `
      varying vec2 xy;
      uniform float stepCm;
      float grid(vec2 coord) {
        vec2 dist = abs(fract(coord - 0.5) - 0.5) / fwidth(coord);
        return 1.0 - min(min(dist.x, dist.y), 1.0);
      }
      void main(){
        vec2 uv=xy/stepCm;
        gl_FragColor=vec4(vec3(0.79,0.79,0.72), 0.053*grid(uv)+0.044*grid(uv/4.0));
      }`
  })
  const mesh = new T.Mesh(new T.PlaneGeometry(25000, 25000), mat)
  mesh.rotation.x = -Math.PI / 2
  mesh.renderOrder = -2
  return mesh
}

// 根据窗侧与背墙的相对位置表现室内的漫反射明暗变化。
export function daylight(mat: T.MeshStandardMaterial, room: Room) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.roomSize = { value: new T.Vector3(room.width, room.height, room.depth) }
    shader.vertexShader =
      'varying vec3 roomPosition;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        '#include <project_vertex>\nroomPosition = (modelMatrix * vec4(transformed,1.)).xyz;'
      )
    shader.fragmentShader =
      'varying vec3 roomPosition; uniform vec3 roomSize;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      vec3 uvw = clamp(roomPosition / roomSize, 0., 1.);
      float lightFromWindow = smoothstep(0., 1.1, uvw.z);
      float base = smoothstep(0., 0.35, uvw.y);
      float corner = smoothstep(0., 0.3, uvw.x);
      diffuseColor.rgb *= 0.50 + 0.48*lightFromWindow + 0.16*base + 0.13*corner;
      `
      )
  }
}
