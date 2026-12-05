// ============================================================
// Suppliers.tsx — الموردين والمشتريات
// ============================================================

import { useRef, useState } from 'react'

import type { ScreenProps } from '../App.tsx'
import {
  ACTION_ICONS,
  ActionButton,
  ActionGroup,
  Button,
  Card,
  CardTitle,
  DateField,
  EmptyState,
  Field,
  Modal,
  NumberInput,
  PageHeader,
  ReadOnlyValue,
  Select,
  TextInput,
} from '../components/UI.tsx'
import {
  deletePurchase,
  deleteSupplier,
  saveSupplier,
  savePurchase,
  type PurchaseLineInput,
} from '../lib/api.ts'
import { round } from '../lib/cost.ts'
import {
  draftLineFrom,
  fileToDataUrl,
  matchIngredient,
  scanInvoice,
} from '../lib/invoiceScan.ts'
import { arabicDateShort, money, quantity, todayISO, unitPrice } from '../lib/format.ts'
import { dbErrorMessage } from '../lib/supabase.ts'
import {
  UNIT_LABELS,
  baseToPackageSize,
  packageLabel,
  packageSizeToBase,
  unitWord,
} from '../lib/units.ts'
import type { Ingredient, Purchase, Supplier } from '../types.ts'

/** تمييز العدد: بند واحد، بندان، ٣-١٠ بنود، ١١+ بنداً */
function countLabel(count: number): string {
  if (count === 1) return 'بند واحد'
  if (count === 2) return 'بندان'
  if (count <= 10) return `${count} بنود`
  return `${count} بنداً`
}

export default function SuppliersScreen({ data, reload, onError }: ScreenProps) {
  const [showPurchase, setShowPurchase] = useState(false)
  const [editingPurchase, setEditingPurchase] = useState<Purchase | null>(null)
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null)
  const [showSupplier, setShowSupplier] = useState(false)

  const periodTotal = data.purchaseItems.reduce((sum, item) => sum + item.total_price, 0)

  async function removeSupplier(supplier: Supplier) {
    if (!window.confirm(`حذف المورد «${supplier.name}»؟`)) return
    try {
      await deleteSupplier(supplier.id)
      await reload()
    } catch (e) {
      onError(dbErrorMessage(e))
    }
  }

  async function removePurchase(id: string, invoice: string | null) {
    if (
      !window.confirm(
        `حذف الفاتورة ${invoice ?? ''}؟ تُحذف معها أسعارُ بنودها، فقد يعود مكوّنٌ «بلا سعر».`,
      )
    )
      return
    try {
      await deletePurchase(id)
      await reload()
    } catch (e) {
      onError(dbErrorMessage(e))
    }
  }

  return (
    <>
      <PageHeader
        title="الموردين والمشتريات"
        subtitle={`${data.suppliers.length} مورد · إجمالي المشتريات المسجّلة ${money(periodTotal)} ر.س`}
        action={
          <Button
            onClick={() => {
              setEditingPurchase(null)
              setShowPurchase(true)
            }}
            disabled={data.ingredients.length === 0}
          >
            تسجيل فاتورة شراء
          </Button>
        }
      />

      <div className="grid grid-cols-1 xl:grid-cols-[1fr_320px] gap-5 items-start">
        <Card pad={false} className="overflow-hidden">
          <div className="px-5 pt-4 pb-3">
            <CardTitle title="آخر المشتريات" subtitle="كل بند يضيف سجل سعر جديد للمكوّن تلقائياً" />
          </div>

          {data.purchases.length === 0 ? (
            <EmptyState
              title="لا توجد مشتريات بعد"
              hint="سجّل أول فاتورة — وسيتحدّث سعر المكوّن وتكلفة كل وصفة تستخدمه."
            />
          ) : (
            <div className="flex flex-col gap-3 px-4 pb-4 sm:px-5 sm:pb-5">
              {data.purchases.map((purchase) => {
                const items = data.purchaseItems.filter((i) => i.purchase_id === purchase.id)
                const total = items.reduce((s, i) => s + i.total_price, 0)
                const supplier = data.suppliers.find((s) => s.id === purchase.supplier_id)

                return (
                  <article
                    key={purchase.id}
                    className="rounded-2xl border border-line bg-surface overflow-hidden"
                  >
                    <header className="flex items-start justify-between gap-3 px-4 py-3 bg-cream border-b border-line">
                      <div className="min-w-0">
                        <div className="num font-semibold text-[14.5px]">
                          {purchase.invoice_no ?? 'فاتورة بلا رقم'}
                        </div>
                        <div className="text-[12.5px] text-muted mt-1 leading-relaxed">
                          {arabicDateShort(purchase.purchased_on)}
                          {supplier ? ` — ${supplier.name}` : ''}
                        </div>
                      </div>
                      <div className="num font-bold text-[18px] shrink-0">{money(total)}</div>
                    </header>

                    <ul className="list-none m-0 p-0">
                      {items.map((item) => {
                        const ingredient = data.ingredients.find((x) => x.id === item.ingredient_id)
                        return (
                          <li
                            key={item.id}
                            className="flex items-baseline justify-between gap-3 px-4 py-2.5 border-b border-line-soft last:border-b-0"
                          >
                            <span className="text-[13.5px] font-medium min-w-0">
                              {ingredient?.name ?? 'مكوّن محذوف'}
                            </span>
                            <span className="flex items-baseline gap-3 shrink-0">
                              <span className="num text-[12.5px] text-muted">
                                {round(item.quantity, 2)} ×{' '}
                                {ingredient
                                  ? packageLabel(
                                      item.package_size,
                                      ingredient.purchase_unit,
                                      ingredient.base_unit,
                                      ingredient.unit_label,
                                    )
                                  : ''}{' · '}
                                {money(item.package_price)}
                              </span>
                              <span className="num text-[13.5px] font-semibold">
                                {money(item.total_price)}
                              </span>
                            </span>
                          </li>
                        )
                      })}
                    </ul>

                    <footer className="flex items-center justify-between gap-3 px-4 py-2.5 bg-cream border-t border-line">
                      <span className="text-[12.5px] text-muted">{countLabel(items.length)}</span>
                      <ActionGroup>
                        <ActionButton
                          icon={ACTION_ICONS.edit}
                          label="تعديل"
                          onClick={() => {
                            setEditingPurchase(purchase)
                            setShowPurchase(true)
                          }}
                        />
                        <ActionButton
                          icon={ACTION_ICONS.remove}
                          label="حذف"
                          tone="danger"
                          onClick={() => void removePurchase(purchase.id, purchase.invoice_no)}
                        />
                      </ActionGroup>
                    </footer>
                  </article>
                )
              })}
            </div>
          )}
        </Card>

        <Card>
          <CardTitle
            title="الموردين"
            action={
              <Button
                variant="secondary"
                className="!px-3 !text-[13px]"
                onClick={() => {
                  setEditingSupplier(null)
                  setShowSupplier(true)
                }}
              >
                مورد جديد
              </Button>
            }
          />

          {data.suppliers.length === 0 ? (
            <EmptyState title="لا يوجد موردون" hint="أضف مورداً لربط المكونات والفواتير به." />
          ) : (
            <ul className="list-none m-0 p-0">
              {data.suppliers.map((supplier) => (
                <li key={supplier.id} className="py-3 border-b border-line-soft last:border-0">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[14px] font-semibold">{supplier.name}</div>
                      {supplier.phone ? (
                        <div className="text-[12.5px] text-muted mt-0.5 num" dir="ltr">
                          {supplier.phone}
                        </div>
                      ) : null}
                      {supplier.notes ? (
                        <p className="m-0 mt-1 text-[12.5px] text-muted leading-relaxed">{supplier.notes}</p>
                      ) : null}
                    </div>
                    <div className="flex gap-1 shrink-0">
                      <Button
                        variant="ghost"
                        className="!px-2 !text-[12.5px]"
                        onClick={() => {
                          setEditingSupplier(supplier)
                          setShowSupplier(true)
                        }}
                      >
                        تعديل
                      </Button>
                      <Button
                        variant="ghost"
                        className="!px-2 !text-[12.5px] !text-bad"
                        onClick={() => void removeSupplier(supplier)}
                      >
                        حذف
                      </Button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {showSupplier ? (
        <SupplierModal
          supplier={editingSupplier}
          onClose={() => setShowSupplier(false)}
          onSaved={async () => {
            setShowSupplier(false)
            await reload()
          }}
        />
      ) : null}

      {showPurchase ? (
        <PurchaseModal
          data={data}
          purchase={editingPurchase}
          onClose={() => {
            setShowPurchase(false)
            setEditingPurchase(null)
          }}
          onSaved={async () => {
            setShowPurchase(false)
            setEditingPurchase(null)
            await reload()
          }}
        />
      ) : null}
    </>
  )
}

// ─── نموذج المورد ────────────────────────────────────────────

function SupplierModal({
  supplier,
  onClose,
  onSaved,
}: {
  supplier: Supplier | null
  onClose: () => void
  onSaved: () => Promise<void>
}) {
  const [name, setName] = useState(supplier?.name ?? '')
  const [phone, setPhone] = useState(supplier?.phone ?? '')
  const [notes, setNotes] = useState(supplier?.notes ?? '')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit() {
    if (!name.trim()) return setError('اسم المورد مطلوب.')
    setBusy(true)
    try {
      await saveSupplier(
        { name: name.trim(), phone: phone.trim() || null, notes: notes.trim() || null },
        supplier?.id,
      )
      await onSaved()
    } catch (e) {
      setError(dbErrorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      title={supplier ? `تعديل «${supplier.name}»` : 'مورد جديد'}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button onClick={() => void submit()} disabled={busy}>
            {busy ? 'جاري الحفظ…' : 'حفظ'}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Field label="اسم المورد" htmlFor="s-name">
          <TextInput id="s-name" value={name} onChange={setName} />
        </Field>
        <Field label="رقم التواصل" htmlFor="s-phone">
          <TextInput id="s-phone" type="tel" value={phone} onChange={setPhone} />
        </Field>
        <div className="sm:col-span-2">
          <Field label="ملاحظات" htmlFor="s-notes">
            <TextInput id="s-notes" value={notes} onChange={setNotes} />
          </Field>
        </div>
      </div>
      {error ? <p className="mt-4 mb-0 text-[13px] text-bad">{error}</p> : null}
    </Modal>
  )
}

// ─── نموذج فاتورة الشراء ─────────────────────────────────────

interface DraftLine {
  /** معرّف البند المحفوظ — غيابه يعني بنداً جديداً */
  id?: string
  ingredientId: string
  quantity: string
  packageSize: string
  packagePrice: string
}

/**
 * ما يقوله البند بعد أن يُملأ: كم وحدةً دخلت، وبكم الوحدة.
 *
 * الحقول تصف الصفقة كما تُشترى — ثلاث ربطاتٍ في كلٍّ ستُّ علب
 * بـ11.50 — ولا تقول كم علبةً صارت ولا بكم العلبة. وصاحب المتجر
 * يحتاجهما: الأولى ليطابق ما استلمه، والثانية لأنها هي التي تدخل
 * تكلفة الوصفة. فكان يحسبهما بيده في كل بند.
 */
function LineSummary({
  line,
  ingredient,
}: {
  line: { quantity: string; packageSize: string; packagePrice: string }
  ingredient: Ingredient | undefined
}) {
  const count = Number(line.quantity)
  const size = Number(line.packageSize)
  const price = Number(line.packagePrice)
  const ok = (n: number) => Number.isFinite(n) && n > 0

  if (!ingredient || !ok(count) || !ok(size) || !ok(price)) return <span />

  const unit = unitWord(ingredient)

  return (
    <span className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-[12.5px] text-soft num">
      <span>
        {quantity(count * size)} {unit}
      </span>
      <span className="text-muted">·</span>
      <span>
        {unitPrice(price / size)} ر.س / {unit}
      </span>
      <span className="text-muted">·</span>
      <span className="font-semibold text-ink">{money(count * price)} ر.س</span>
    </span>
  )
}

function PurchaseModal({
  data,
  purchase,
  onClose,
  onSaved,
}: {
  data: ScreenProps['data']
  /** فاتورة قائمة تُعدَّل، أو null لفاتورة جديدة */
  purchase: Purchase | null
  onClose: () => void
  onSaved: () => Promise<void>
}) {
  const firstIngredient = data.ingredients[0]
  const [supplierId, setSupplierId] = useState(purchase?.supplier_id ?? '')
  const [invoiceNo, setInvoiceNo] = useState(purchase?.invoice_no ?? '')
  const [date, setDate] = useState(purchase?.purchased_on ?? todayISO())
  const [lines, setLines] = useState<DraftLine[]>(() => {
    if (purchase) {
      const saved = data.purchaseItems
        .filter((i) => i.purchase_id === purchase.id)
        .map((item) => {
          const ingredient = data.ingredients.find((x) => x.id === item.ingredient_id)
          return {
            id: item.id,
            ingredientId: item.ingredient_id,
            quantity: String(round(item.quantity, 4)),
            // المخزَّن بالوحدة الأساسية، والمعروض بوحدة الشراء
            packageSize: ingredient
              ? String(
                  round(
                    baseToPackageSize(
                      item.package_size,
                      ingredient.purchase_unit,
                      ingredient.base_unit,
                    ),
                    4,
                  ),
                )
              : String(item.package_size),
            packagePrice: String(round(item.package_price, 4)),
          }
        })
      if (saved.length > 0) return saved
    }
    return [
      {
        ingredientId: firstIngredient?.id ?? '',
        quantity: '1',
        packageSize: firstIngredient
          ? String(
              round(
                baseToPackageSize(
                  firstIngredient.package_size,
                  firstIngredient.purchase_unit,
                  firstIngredient.base_unit,
                ),
                4,
              ),
            )
          : '',
        packagePrice: '',
      },
    ]
  })
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [scanning, setScanning] = useState(false)
  const [scanNote, setScanNote] = useState<string | null>(null)
  const fileInput = useRef<HTMLInputElement | null>(null)

  /**
   * يقرأ صورة الفاتورة ويملأ النموذج بما فُهم منها.
   * لا يحفظ شيئاً: القراءة الآلية تخطئ، والمراجعة قبل الحفظ هي
   * ما يمنع سعراً خاطئاً من إفساد كل تكلفة بعده.
   */
  async function readPhoto(file: File) {
    setScanning(true)
    setError(null)
    setScanNote(null)
    try {
      const scan = await scanInvoice(await fileToDataUrl(file))

      if (scan.items.length === 0) {
        setScanNote('ما قدرت أقرأ بنوداً من الصورة. جرّب صورة أوضح، أو اكتبها يدوياً.')
        return
      }

      if (scan.invoiceNo) setInvoiceNo(scan.invoiceNo)
      if (scan.purchasedOn) setDate(scan.purchasedOn)
      if (scan.supplierName) {
        const supplier = data.suppliers.find((s) =>
          s.name.trim().toLowerCase().includes(scan.supplierName!.trim().toLowerCase()),
        )
        if (supplier) setSupplierId(supplier.id)
      }

      const drafts = scan.items.map((item) =>
        draftLineFrom(item, matchIngredient(item.name, data.ingredients)),
      )
      setLines(drafts)

      const unmatched = scan.items.filter((_, i) => !drafts[i]?.ingredientId)
      setScanNote(
        unmatched.length === 0
          ? `قرأت ${scan.items.length} بنداً وطابقتها كلها. راجع الأرقام قبل الحفظ.`
          : `قرأت ${scan.items.length} بنداً. ${unmatched.length} منها بلا مكوّن مطابق — اخترها بنفسك: ${unmatched
              .map((u) => u.name)
              .join('، ')}`,
      )
    } catch (e) {
      setError(e instanceof Error ? e.message : 'تعذّرت قراءة الصورة.')
    } finally {
      setScanning(false)
      if (fileInput.current) fileInput.current.value = ''
    }
  }

  function updateLine(index: number, patch: Partial<DraftLine>) {
    setLines((prev) => prev.map((line, i) => (i === index ? { ...line, ...patch } : line)))
  }

  function onIngredientChange(index: number, ingredientId: string) {
    const ingredient = data.ingredients.find((i) => i.id === ingredientId)
    updateLine(index, {
      ingredientId,
      packageSize: ingredient
        ? String(
            round(baseToPackageSize(ingredient.package_size, ingredient.purchase_unit, ingredient.base_unit), 4),
          )
        : '',
    })
  }

  const total = lines.reduce((sum, line) => {
    const q = Number(line.quantity)
    const p = Number(line.packagePrice)
    return sum + (Number.isFinite(q) && Number.isFinite(p) ? q * p : 0)
  }, 0)

  async function submit() {
    if (!date) return setError('تاريخ الشراء مطلوب.')

    const parsed: PurchaseLineInput[] = []
    for (const [index, line] of lines.entries()) {
      const ingredient = data.ingredients.find((i) => i.id === line.ingredientId)
      if (!ingredient) return setError(`البند ${index + 1}: اختر المكوّن.`)

      const quantity = Number(line.quantity)
      const sizeInput = Number(line.packageSize)
      const price = Number(line.packagePrice)

      if (!Number.isFinite(quantity) || quantity <= 0) return setError(`البند ${index + 1}: الكمية لازم تكون أكبر من صفر.`)
      if (!Number.isFinite(sizeInput) || sizeInput <= 0) return setError(`البند ${index + 1}: حجم العبوة لازم يكون أكبر من صفر.`)
      if (!Number.isFinite(price) || price < 0) return setError(`البند ${index + 1}: السعر لازم يكون رقماً موجباً.`)

      const packageSize = packageSizeToBase(sizeInput, ingredient.purchase_unit, ingredient.base_unit)
      if (packageSize === null || packageSize <= 0) return setError(`البند ${index + 1}: وحدة الشراء غير متوافقة.`)

      parsed.push({
        id: line.id,
        ingredient_id: ingredient.id,
        quantity,
        package_size: packageSize,
        package_price: price,
      })
    }

    setBusy(true)
    try {
      await savePurchase(
        {
          supplier_id: supplierId || null,
          invoice_no: invoiceNo.trim() || null,
          purchased_on: date,
          notes: null,
        },
        parsed,
        purchase?.id,
      )
      await onSaved()
    } catch (e) {
      setError(dbErrorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      title={purchase ? `تعديل فاتورة الشراء ${purchase.invoice_no ?? ''}`.trim() : 'فاتورة شراء جديدة'}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button onClick={() => void submit()} disabled={busy}>
            {busy ? 'جاري الحفظ…' : 'حفظ الفاتورة'}
          </Button>
        </>
      }
    >
      <div className="mb-4 p-3 border border-line rounded-xl bg-cream">
        <div className="flex flex-wrap items-center gap-3">
          <Button
            variant="secondary"
            onClick={() => fileInput.current?.click()}
            disabled={scanning || busy || data.ingredients.length === 0}
          >
            {scanning ? 'جاري القراءة…' : '📷 صوّر الفاتورة'}
          </Button>
          <span className="text-[12.5px] text-muted leading-relaxed min-w-0">
            تُملأ البنود تلقائياً من الصورة — ثم راجعها واحفظ بنفسك.
          </span>
        </div>
        <input
          ref={fileInput}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) void readPhoto(file)
          }}
        />
        {scanNote ? (
          <p className="m-0 mt-2.5 text-[12.5px] text-accent leading-relaxed">{scanNote}</p>
        ) : null}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Field label="المورد" htmlFor="pu-supplier">
          <Select
            id="pu-supplier"
            value={supplierId}
            onChange={setSupplierId}
            placeholder="بدون مورد"
            options={data.suppliers.map((s) => ({ value: s.id, label: s.name }))}
          />
        </Field>
        <Field label="رقم الفاتورة" htmlFor="pu-invoice">
          <TextInput id="pu-invoice" value={invoiceNo} onChange={setInvoiceNo} />
        </Field>
        <DateField label="تاريخ الشراء" id="pu-date" value={date} onChange={setDate} />
      </div>

      <h3 className="mt-6 mb-3 text-[14.5px] font-bold">البنود</h3>

      <div className="flex flex-col gap-3">
        {lines.map((line, index) => {
          const ingredient = data.ingredients.find((i) => i.id === line.ingredientId)
          const sizeHint = ingredient
            ? ingredient.purchase_unit === 'pack'
              ? `عدد الـ${unitWord(ingredient)}`
              : UNIT_LABELS[ingredient.purchase_unit]
            : ''

          return (
            <div key={index} className="grid grid-cols-2 sm:grid-cols-5 gap-3 items-start bg-cream rounded-xl p-3">
              <div className="col-span-2 sm:col-span-2">
                <Field label="المكون" htmlFor={`pl-ing-${index}`}>
                  <Select
                    id={`pl-ing-${index}`}
                    value={line.ingredientId}
                    onChange={(v) => onIngredientChange(index, v)}
                    placeholder="اختر مكوناً"
                    options={data.ingredients.map((i) => ({ value: i.id, label: i.name }))}
                  />
                </Field>
              </div>
              <Field label="عدد العبوات" htmlFor={`pl-qty-${index}`}>
                <NumberInput
                  id={`pl-qty-${index}`}
                  value={line.quantity}
                  onChange={(v) => updateLine(index, { quantity: v })}
                />
              </Field>
              <Field label="حجم العبوة" htmlFor={`pl-size-${index}`} hint={sizeHint}>
                <NumberInput
                  id={`pl-size-${index}`}
                  value={line.packageSize}
                  onChange={(v) => updateLine(index, { packageSize: v })}
                />
              </Field>
              <Field label="سعر العبوة" htmlFor={`pl-price-${index}`}>
                <NumberInput
                  id={`pl-price-${index}`}
                  value={line.packagePrice}
                  onChange={(v) => updateLine(index, { packagePrice: v })}
                  step="0.01"
                />
              </Field>

              <div className="col-span-2 sm:col-span-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-line pt-2.5 mt-0.5">
                <LineSummary line={line} ingredient={ingredient} />
                {lines.length > 1 ? (
                  <Button
                    variant="ghost"
                    className="!px-2 !text-[12.5px] !text-bad !min-h-9"
                    onClick={() => setLines((prev) => prev.filter((_, i) => i !== index))}
                  >
                    حذف البند
                  </Button>
                ) : null}
              </div>
            </div>
          )
        })}
      </div>

      <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
        <Button
          variant="secondary"
          onClick={() =>
            setLines((prev) => [...prev, { ingredientId: '', quantity: '1', packageSize: '', packagePrice: '' }])
          }
        >
          إضافة بند
        </Button>
        <div className="w-[190px]">
          <ReadOnlyValue label="إجمالي الفاتورة">{money(total)} ر.س</ReadOnlyValue>
        </div>
      </div>

      <p className="mt-4 mb-0 text-[12.5px] text-muted leading-relaxed">
        عند الحفظ يُضاف سجل سعر جديد لكل مكوّن ويصبح هو السعر المعتمد. السجلات السابقة تبقى محفوظة.
      </p>

      {error ? <p className="mt-3 mb-0 text-[13px] text-bad">{error}</p> : null}
    </Modal>
  )
}
