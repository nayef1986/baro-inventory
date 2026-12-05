// ============================================================
// derive.test.ts — اشتقاق تكلفة مكوّن من وصفة
//
// الحالة الحقيقية: صاحب المتجر يصنع عجينة التارت بنفسه، ثم
// يستعملها مكوّناً في وصفة التارت. فتكلفة العجينة يجب أن تتبع
// أسعار الدقيق والزبدة لحظياً، لا رقماً مكتوباً بيده يجمد.
// ============================================================

import assert from 'node:assert/strict'
import { test } from 'node:test'

import { basisFor, recipeCostFor, unitCostFor } from './derive.ts'
import { effectiveUnitCost } from './cost.ts'
import type {
  Ingredient,
  IngredientLatest,
  Recipe,
  RecipeItem,
  SweetCostData,
  Unit,
} from '../types.ts'

function ing(
  id: string,
  name: string,
  packageSize: number,
  sourceRecipeId: string | null = null,
  wastePercent = 0,
): Ingredient {
  return {
    id,
    name,
    purchase_unit: 'g',
    base_unit: 'g',
    unit_label: null,
    package_size: packageSize,
    waste_percent: wastePercent,
    supplier_id: null,
    source_recipe_id: sourceRecipeId,
    created_at: '',
    updated_at: '',
  }
}

function latest(id: string, price: number, size: number): IngredientLatest {
  return {
    id,
    last_price: price,
    last_package_size: size,
    last_unit_cost: price / size,
    last_purchase_date: '2026-11-24',
    avg_unit_cost: size > 0 ? price / size : null,
    price_count: 1,
  }
}

function recipe(id: string, name: string, yieldUnits = 1): Recipe {
  return {
    id,
    name,
    batch_label: 'صينية',
    yield_units: yieldUnits,
    yield_unit_label: 'قطعة',
    sell_price: 0,
    notes: null,
    created_at: '',
    updated_at: '',
  }
}

function item(recipeId: string, ingredientId: string, quantity: number, unit: Unit = 'g'): RecipeItem {
  return {
    id: `${recipeId}-${ingredientId}`,
    recipe_id: recipeId,
    ingredient_id: ingredientId,
    quantity,
    unit,
    created_at: '',
  }
}

function build(partial: Partial<SweetCostData>): SweetCostData {
  return {
    suppliers: [],
    ingredients: [],
    latest: {},
    prices: [],
    purchases: [],
    purchaseItems: [],
    recipes: [],
    recipeItems: [],
    productions: [],
    productionItems: [],
    waste: [],
    customers: [],
    invoices: [],
    invoiceItems: [],
    invoicePayments: [],
    invoiceTotals: {},
    settings: {} as SweetCostData['settings'],
    ...partial,
  }
}

/**
 * عجينة التارت كما هي في قاعدة المتجر:
 * دقيق ٢ كجم + زبدة ١ كجم + جبنة ٤٢٠ + سكر ٢٠٠ = ٣٬٦٢٠ جرام
 */
function dough() {
  const data = build({
    ingredients: [
      ing('flour', 'دقيق', 1000),
      ing('butter', 'زبدة', 500),
      ing('dough', 'عجينة التارت', 3620, 'r-dough'),
    ],
    latest: {
      flour: latest('flour', 2, 1000), // 0.002 / جرام
      butter: latest('butter', 29, 500), // 0.058 / جرام
    },
    recipes: [recipe('r-dough', 'مقادير عجينة التارت')],
    recipeItems: [item('r-dough', 'flour', 2000), item('r-dough', 'butter', 1000)],
  })
  return data
}

// ─── الاشتقاق ────────────────────────────────────────────────

test('تكلفة المكوّن تُحسب من وصفته لا من شراء', () => {
  const data = dough()
  // 2000×0.002 + 1000×0.058 = 4 + 58 = 62 ريالاً للدفعة
  // على 3620 جرام = 0.017127… للجرام
  assert.equal(basisFor(data, 'dough')?.packagePrice, 62)
  assert.equal(basisFor(data, 'dough')?.packageSize, 3620)
  assert.ok(Math.abs(unitCostFor(data, 'dough') - 62 / 3620) < 1e-9)
})

test('غلاء الدقيق يسري إلى العجينة بلا تدخّل', () => {
  const data = dough()
  const before = unitCostFor(data, 'dough')

  data.latest.flour = latest('flour', 4, 1000) // تضاعف سعر الدقيق
  const after = unitCostFor(data, 'dough')

  // 2000×0.004 + 58 = 66
  assert.ok(Math.abs(after - 66 / 3620) < 1e-9)
  assert.ok(after > before)
})

test('المكوّن المشتق يدخل وصفةً أخرى فتتبعه', () => {
  const data = dough()
  data.recipes.push(recipe('r-tart', 'تارت البيكان', 12))
  data.recipeItems.push(item('r-tart', 'dough', 288))

  const cost = recipeCostFor(data, data.recipes[1]!)
  assert.equal(cost.incompleteCount, 0)
  assert.ok(Math.abs(cost.total - 288 * (62 / 3620)) < 1e-9)
})

test('نسبة هدر المكوّن المشتق تُطبَّق فوق تكلفة الوصفة', () => {
  const data = dough()
  data.ingredients[2] = ing('dough', 'عجينة التارت', 3620, 'r-dough', 10)

  const basis = basisFor(data, 'dough')!
  assert.equal(basis.wastePercent, 10)
  // الهدر يرفع تكلفة الوحدة الفعلية فوق الخام
  assert.ok(effectiveUnitCost(basis) > 62 / 3620)
})

// ─── ما لا يُحسب يبقى غير محسوب ──────────────────────────────

test('وصفة فيها مكوّن بلا سعر تجعل المشتقّ بلا سعر — لا صفراً', () => {
  const data = dough()
  delete data.latest.butter

  assert.equal(basisFor(data, 'dough'), null)
  assert.equal(unitCostFor(data, 'dough'), 0)
})

test('وصفة بلا مكوّنات لا تُعطي مكوّناً مجانياً', () => {
  const data = dough()
  data.recipeItems = []
  assert.equal(basisFor(data, 'dough'), null)
})

test('وصفة محذوفة أو حجم دفعة صفر يُعيدان null', () => {
  const gone = dough()
  gone.recipes = []
  assert.equal(basisFor(gone, 'dough'), null)

  const zero = dough()
  zero.ingredients[2] = ing('dough', 'عجينة التارت', 0, 'r-dough')
  assert.equal(basisFor(zero, 'dough'), null)
})

// ─── الدوائر ─────────────────────────────────────────────────

test('وصفة تُنتج مكوّناً يدخل فيها لا تُعلّق الحساب', () => {
  const data = dough()
  data.recipeItems.push(item('r-dough', 'dough', 100)) // العجينة داخل وصفتها

  // لا تعليق ولا تجاوز للمكدّس: الدائرة «بلا سعر»
  assert.equal(basisFor(data, 'dough'), null)
  const cost = recipeCostFor(data, data.recipes[0]!)
  assert.equal(cost.incompleteCount, 1)
})

test('الدائرة غير المباشرة تُكشف كذلك', () => {
  const data = build({
    ingredients: [ing('a', 'أ', 100, 'r-b'), ing('b', 'ب', 100, 'r-a')],
    recipes: [recipe('r-a', 'وصفة أ'), recipe('r-b', 'وصفة ب')],
    recipeItems: [item('r-a', 'a', 10), item('r-b', 'b', 10)],
  })

  assert.equal(basisFor(data, 'a'), null)
  assert.equal(basisFor(data, 'b'), null)
})

test('المكوّن غير المرتبط بوصفة يبقى على سعر الشراء', () => {
  const data = dough()
  assert.ok(Math.abs(unitCostFor(data, 'flour') - 0.002) < 1e-9)
})

// ─── مشتقّان في وصفة واحدة ───────────────────────────────────

test('وصفة تجمع مشتقَّين — عجينة وخلطة — يُحسبان معاً', () => {
  const data = dough()

  // خلطة التارت: بيكان + زبدة، دفعتها 740 جراماً
  data.ingredients.push(ing('pecan', 'بيكان', 1000), ing('filling', 'خلطة التارت', 740, 'r-filling'))
  data.latest.pecan = latest('pecan', 80, 1000) // 0.08 / جرام
  data.recipes.push(recipe('r-filling', 'خلطة التارت'))
  data.recipeItems.push(item('r-filling', 'pecan', 500), item('r-filling', 'butter', 240))

  // 500×0.08 + 240×0.058 = 40 + 13.92 = 53.92 للدفعة
  assert.ok(Math.abs(basisFor(data, 'filling')!.packagePrice - 53.92) < 1e-9)

  // تارت يستعمل الاثنين
  data.recipes.push(recipe('r-tart', 'تارت البيكان', 12))
  data.recipeItems.push(item('r-tart', 'dough', 288), item('r-tart', 'filling', 370))

  const cost = recipeCostFor(data, data.recipes[2]!)
  const expected = 288 * (62 / 3620) + 370 * (53.92 / 740)
  assert.equal(cost.incompleteCount, 0)
  assert.ok(Math.abs(cost.total - expected) < 1e-9)
})

test('نقص في خلطة واحدة لا يُسقط حساب الأخرى', () => {
  const data = dough()
  data.ingredients.push(ing('filling', 'خلطة', 500, 'r-filling'), ing('x', 'مكوّن بلا سعر', 100))
  data.recipes.push(recipe('r-filling', 'خلطة'), recipe('r-tart', 'تارت', 1))
  data.recipeItems.push(item('r-filling', 'x', 10), item('r-tart', 'dough', 100), item('r-tart', 'filling', 50))

  const cost = recipeCostFor(data, data.recipes[2]!)
  assert.equal(cost.incompleteCount, 1) // الخلطة وحدها
  assert.ok(Math.abs(cost.total - 100 * (62 / 3620)) < 1e-9) // العجينة محسوبة
})
