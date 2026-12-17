import assert from 'node:assert/strict'
import test from 'node:test'
import { catalog, item, sample } from '../src/lib/model.ts'
import { copyName, importError, productName, stockName, translate } from '../src/lib/language.ts'

test('所有预设、样板间和卧室的默认名称均可切换，源数据保留', () => {
  for (const [index, [, name]] of catalog.entries()) {
    const p = Object.freeze(item(index))
    assert.doesNotMatch(productName(p, true), /\p{Script=Han}/u)
    assert.equal(productName(p, false), name)
    assert.equal(p.name, name)
  }
  for (const o of [sample, ...sample.fixed]) {
    assert.doesNotMatch(stockName(o.name, true), /\p{Script=Han}/u)
  }
  assert.equal(stockName('卧室 A', true), 'Bedroom A')
  assert.equal(stockName('自定义房间', true), '自定义房间')
})
test('旧版物品副本可以翻译，手动命名保持不变', () => {
  const p = item(0)
  assert.equal(productName({ ...p, name: '打包纸箱 副本' }, true), 'Packing box copy')
  assert.equal(productName({ ...p, name: copyName(p, true) }, false), '打包纸箱 副本')
  assert.equal(productName({ ...p, name: '我的箱子' }, true), '我的箱子')
  assert.equal(productName({ ...p, name: '衣柜' }, true), '衣柜')
  assert.equal(productName({ ...p, customName: true }, true), '打包纸箱')
  assert.equal(copyName({ ...p, name: 'My box' }, true), 'My box copy')
})
test('操作说明与导入异常在当前语言显示，未知错误不泄露原文', () => {
  assert.match(translate('试摆说明', false), /方向键/)
  assert.match(translate('试摆说明', true), /arrow keys/)
  assert.match(translate(importError(new Error('请使用二进制 glTF 2.0 文件')), true), /binary glTF/)
  assert.match(translate(importError(new Error('部件缺失')), true), /Incompatible model/)
  assert.match(translate(importError(new Error('部件缺失')), false), /模型不兼容/)
})
