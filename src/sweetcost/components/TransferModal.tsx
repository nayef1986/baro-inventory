// ============================================================
// TransferModal.tsx — استلام حوالة من تاجر
//
// التاجر يحوّل مبلغاً على حسابه لا مقابل فاتورة. فهنا يُدخل
// المبلغ مرةً واحدة، ويتولّى النظام توزيعه على الفواتير من
// الأقدم — وهو عملٌ حسابي كان صاحب المتجر يعمله بيده.
//
// والتوزيع **يُعرَض قبل الحفظ**: مالٌ يُنسب إلى فواتير بعينها،
// ومن حقّه أن يرى أين ذهب قبل أن يلتزم به لا بعده.
// ============================================================

import { useMemo, useState } from 'react'

import { allocatePayment, type Payable } from '../lib/allocate.ts'
import { saveTransfer } from '../lib/api.ts'
import { dueOf } from '../lib/dues.ts'
import { arabicDateShort, money, todayISO } from '../lib/format.ts'
import { dbErrorMessage } from '../lib/supabase.ts'
import type { Customer, PaymentMethod, SweetCostData } from '../types.ts'
import { Button, Field, Modal, NumberInput, Select, TextInput } from './UI.tsx'

const METHODS: { value: PaymentMethod; label: string }[] = [
  { value: 'transfer', label: 'تحويل' },
  { value: 'cash', label: 'نقداً' },
  { value: 'card', label: 'شبكة' },
  { value: 'other', label: 'أخرى' },
]

export function TransferModal({
  data,
  onClose,
  onSaved,
  onError,
}: {
  data: SweetCostData
  onClose: () => void
  onSaved: () => Promise<void>
  onError: (message: string) => void
}) {
  const today = todayISO()
  const [customerId, setCustomerId] = useState(data.customers[0]?.id ?? '')
  const [amount, setAmount] = useState('')
  const [paidOn, setPaidOn] = useState(today)
  const [method, setMethod] = useState<PaymentMethod>('transfer')
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const customer: Customer | null = data.customers.find((c) => c.id === customerId) ?? null

  /** فواتير العميل المفتوحة — الملغاة والمسودات خارجها */
  const payables = useMemo<Payable[]>(
    () =>
      data.invoices
        .filter((invoice) => invoice.customer_id === (customerId || null))
        .filter((invoice) => invoice.status !== 'cancelled' && invoice.status !== 'draft')
        .map((invoice) => ({
          id: invoice.id,
          invoiceNo: invoice.invoice_no,
          issuedOn: invoice.issued_on,
          balance: dueOf(invoice, data.invoiceTotals[invoice.id], today).balance,
        }))
        .filter((p) => p.balance > 0),
    [data.invoices, data.invoiceTotals, customerId, today],
  )

  const value = Number(amount)
  const valid = Number.isFinite(value) && value > 0
  const plan = useMemo(
    () => allocatePayment(valid ? value : 0, payables),
    [valid, value, payables],
  )

  async function submit() {
    if (!valid) return setError('المبلغ لازم يكون أكبر من صفر.')
    if (!paidOn) return setError('تاريخ الاستلام مطلوب.')
    if (payables.length === 0) return setError('ما على هذا العميل فواتير مفتوحة.')
    if (plan.remainder > 0) {
      return setError(
        `المبلغ أكبر من المستحق بـ${money(plan.remainder)} ر.س. المستحق ${money(plan.outstanding)} — عدّل المبلغ أو سجّل الزيادة بعد إصدار الفاتورة القادمة.`,
      )
    }

    setBusy(true)
    try {
      await saveTransfer(
        plan.rows.map((row) => ({ invoice_id: row.invoiceId, amount: row.amount })),
        { paid_on: paidOn, method, note: note.trim() || null },
      )
      await onSaved()
    } catch (e) {
      const message = dbErrorMessage(e)
      setError(message)
      onError(message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      title="استلام حوالة"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button onClick={() => void submit()} disabled={busy || !valid}>
            {busy ? 'جاري الحفظ…' : 'تسجيل الحوالة'}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Field label="العميل" htmlFor="tr-cust">
          <Select
            id="tr-cust"
            value={customerId}
            onChange={setCustomerId}
            placeholder="عميل نقدي"
            options={data.customers.map((c) => ({ value: c.id, label: c.name }))}
          />
        </Field>
        <Field label="المبلغ المستلم" htmlFor="tr-amount" hint="بالريال">
          <NumberInput id="tr-amount" value={amount} onChange={setAmount} step="0.01" />
        </Field>
        <Field label="تاريخ الاستلام" htmlFor="tr-date">
          <TextInput id="tr-date" type="date" value={paidOn} onChange={setPaidOn} />
        </Field>
        <Field label="الطريقة" htmlFor="tr-method">
          <Select
            id="tr-method"
            value={method}
            onChange={(v) => setMethod(v as PaymentMethod)}
            options={METHODS}
          />
        </Field>
      </div>

      <Field label="ملاحظة" htmlFor="tr-note" hint="رقم الحوالة مثلاً — اختياري">
        <TextInput id="tr-note" value={note} onChange={setNote} />
      </Field>

      <div className="mt-5 pt-4 border-t border-line">
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-[13.5px] font-semibold">
            على {customer?.name ?? 'العميل النقدي'}
          </span>
          <span className="num font-bold text-[16px]">{money(plan.outstanding)} ر.س</span>
        </div>

        {payables.length === 0 ? (
          <p className="m-0 mt-3 text-[13.5px] leading-loose text-muted">
            ما على هذا العميل فواتير مفتوحة. اختر عميلاً آخر.
          </p>
        ) : !valid ? (
          <p className="m-0 mt-3 text-[13.5px] leading-loose text-muted">
            اكتب المبلغ، ويظهر لك هنا على أي فواتير سيُوزَّع — من الأقدم.
          </p>
        ) : (
          <>
            <ul className="list-none m-0 mt-3 p-0 border border-line rounded-xl overflow-hidden">
              {payables.map((payable) => {
                const row = plan.rows.find((r) => r.invoiceId === payable.id)
                const left = payable.balance - (row?.amount ?? 0)
                return (
                  <li
                    key={payable.id}
                    className={`flex items-baseline justify-between gap-3 px-3.5 py-2.5 border-b border-line-soft last:border-b-0 ${
                      row ? 'bg-good-soft' : ''
                    }`}
                  >
                    <span className="min-w-0">
                      <span className="num text-[13.5px] font-semibold">{payable.invoiceNo}</span>
                      <span className="block text-[11.5px] text-muted mt-0.5">
                        {arabicDateShort(payable.issuedOn)} — عليها {money(payable.balance)}
                      </span>
                    </span>
                    <span className="num text-[13.5px] shrink-0 text-start">
                      {row ? (
                        <>
                          <span className="font-semibold text-good">{money(row.amount)}</span>
                          <span className="block text-[11.5px] text-muted mt-0.5">
                            {left > 0 ? `يبقى ${money(left)}` : 'سُدّدت'}
                          </span>
                        </>
                      ) : (
                        <span className="text-muted">—</span>
                      )}
                    </span>
                  </li>
                )
              })}
            </ul>

            {plan.remainder > 0 ? (
              <p className="m-0 mt-3 text-[13px] leading-loose text-bad">
                المبلغ أكبر من المستحق بـ{money(plan.remainder)} ر.س. النظام لا يحتفظ برصيدٍ
                لصالح العميل بعد، فعدّل المبلغ إلى {money(plan.outstanding)} وسجّل الباقي مع
                الفاتورة القادمة.
              </p>
            ) : null}
          </>
        )}
      </div>

      {error ? <p className="mt-3 mb-0 text-[13px] text-bad leading-relaxed">{error}</p> : null}
    </Modal>
  )
}
