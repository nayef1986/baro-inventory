import assert from 'node:assert/strict'
import { test } from 'node:test'

import { packageLabel, unitWord } from './units.ts'

test('كلمة المكوّن تسبق الكلمة العامة', () => {
  assert.equal(unitWord({ base_unit: 'piece', unit_label: 'علبة' }), 'علبة')
  assert.equal(unitWord({ base_unit: 'piece', unit_label: 'صباع' }), 'صباع')
})

test('بلا كلمةٍ خاصة: الكلمة العامة لوحدة القياس', () => {
  assert.equal(unitWord({ base_unit: 'piece', unit_label: null }), 'قطعة')
  assert.equal(unitWord({ base_unit: 'g', unit_label: null }), 'جرام')
  assert.equal(unitWord({ base_unit: 'ml' }), 'مل')
})

// الفراغ يصل من حقلٍ فُتح ثم مُسح، ولو مرّ لظهرت الوحدة بلا اسم:
// «0.0719 ر.س / ».
test('الفراغ والمسافات تُعامل كأنها لا كلمة', () => {
  assert.equal(unitWord({ base_unit: 'piece', unit_label: '' }), 'قطعة')
  assert.equal(unitWord({ base_unit: 'piece', unit_label: '   ' }), 'قطعة')
})

test('المسافات حول الكلمة تُقلَّم', () => {
  assert.equal(unitWord({ base_unit: 'piece', unit_label: ' علبة ' }), 'علبة')
})

// ─── packageLabel ────────────────────────────────────────────

test('العبوة تُسمّى بكلمة المكوّن حين تُعدّ بوحدة قياسه', () => {
  assert.equal(packageLabel(6, 'piece', 'piece', 'علبة'), '6 علبة')
  assert.equal(packageLabel(30, 'piece', 'piece', 'بيضة'), '30 بيضة')
  assert.equal(packageLabel(48, 'piece', 'piece', null), '48 قطعة')
})

// الصندوق 13,600 جم يُقرأ «13.6 كجم» لا «13600 جرام»: الكلمة
// الخاصة لا تُزيح وحدة الشراء، إنما تسمّي وحدة القياس.
test('وحدة الشراء المختلفة تبقى هي المعروضة', () => {
  assert.equal(packageLabel(13600, 'kg', 'g', 'حبة'), '13.6 كجم')
  assert.equal(packageLabel(500, 'g', 'g', null), '500 جرام')
  assert.equal(packageLabel(710, 'ml', 'ml', null), '710 مل')
})

test('العلبة تحمل كلمة ما بداخلها', () => {
  assert.equal(packageLabel(200, 'pack', 'g', null), 'علبة 200 جرام')
  assert.equal(packageLabel(6, 'pack', 'piece', 'علبة'), 'علبة 6 علبة')
})
