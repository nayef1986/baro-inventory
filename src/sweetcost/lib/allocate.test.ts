import assert from 'node:assert/strict'
import { test } from 'node:test'

import { allocatePayment, type Payable } from './allocate.ts'

function inv(no: string, on: string, balance: number): Payable {
  return { id: `id-${no}`, invoiceNo: no, issuedOn: on, balance }
}

/** حساب حليم كافيه كما هو: ١٬٦٢٠ على خمس فواتير */
const HALIM = [
  inv('CC-010', '2026-10-01', 24),
  inv('CC-014', '2026-11-11', 528),
  inv('CC-015', '2026-11-17', 252),
  inv('CC-016', '2026-11-26', 516),
  inv('CC-017', '2026-11-27', 300),
]

test('التوزيع يبدأ بالأقدم ويقف حيث ينفد المبلغ', () => {
  const r = allocatePayment(800, HALIM)

  assert.deepEqual(
    r.rows.map((x) => [x.invoiceNo, x.amount]),
    [
      ['CC-010', 24],
      ['CC-014', 528],
      ['CC-015', 248],
    ],
  )
  assert.equal(r.allocated, 800)
  assert.equal(r.remainder, 0)
  assert.equal(r.outstanding, 1620)
})

test('ترتيب المصفوفة لا يغيّر النتيجة — التاريخ هو الحَكَم', () => {
  const shuffled = [HALIM[3]!, HALIM[0]!, HALIM[4]!, HALIM[1]!, HALIM[2]!]
  assert.deepEqual(allocatePayment(800, shuffled).rows, allocatePayment(800, HALIM).rows)
})

test('المبلغ المطابق للمستحق يُسدّد كل شيء بلا فائض', () => {
  const r = allocatePayment(1620, HALIM)
  assert.equal(r.rows.length, 5)
  assert.equal(r.allocated, 1620)
  assert.equal(r.remainder, 0)
})

test('الفائض يُعلَن ولا يُلصق بفاتورة', () => {
  const r = allocatePayment(2000, HALIM)
  assert.equal(r.allocated, 1620)
  assert.equal(r.remainder, 380)
})

test('الفواتير المسدَّدة تُتخطّى', () => {
  const r = allocatePayment(100, [inv('A', '2026-10-01', 0), inv('B', '2026-10-05', 300)])
  assert.deepEqual(
    r.rows.map((x) => x.invoiceNo),
    ['B'],
  )
})

test('مبلغ صفر أو سالب لا يوزّع شيئاً', () => {
  for (const amount of [0, -50]) {
    const r = allocatePayment(amount, HALIM)
    assert.equal(r.rows.length, 0)
    assert.equal(r.allocated, 0)
  }
})

test('بلا فواتير مفتوحة: كل المبلغ فائض', () => {
  const r = allocatePayment(500, [])
  assert.equal(r.outstanding, 0)
  assert.equal(r.remainder, 500)
})

// ─── الهللات ─────────────────────────────────────────────────

test('الكسور لا تترك غباراً — المجموع يطابق المبلغ تماماً', () => {
  const thirds = [
    inv('A', '2026-01-01', 33.33),
    inv('B', '2026-01-02', 33.33),
    inv('C', '2026-01-03', 33.34),
  ]
  const r = allocatePayment(100, thirds)
  assert.equal(
    r.rows.reduce((s, x) => s + x.amount, 0),
    100,
  )
  assert.equal(r.remainder, 0)
})

test('التسديد الجزئي يترك المتبقي بالهللة الصحيحة', () => {
  const r = allocatePayment(10.1, [inv('A', '2026-01-01', 25.55)])
  assert.equal(r.rows[0]?.amount, 10.1)
  assert.equal(r.allocated, 10.1)
})
