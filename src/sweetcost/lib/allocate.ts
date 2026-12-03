// ============================================================
// allocate.ts — توزيع الحوالة على فواتير العميل
//
// التاجر لا يحوّل مقابل فاتورة، بل مبلغاً على حسابه. فإلزام
// صاحب المتجر بتفكيكه بنفسه عملٌ حسابي لم يعمله التاجر.
//
// فهنا يُوزَّع المبلغ على الفواتير **من الأقدم**: هو المتعارف
// عليه في الحسابات، وهو الذي يُنقص المتأخرات أولاً. والتوزيع
// يُبقي حقيقةَ كل فاتورة على حدة، فيظل النظام يعرف أيّها متأخرة
// وكم يوماً — وهو ما كان يضيع لو بقي المبلغ رصيداً عائماً.
//
// والحساب بالهللات لا بالريالات: جمع الكسور العشرية يترك غباراً
// (0.1 + 0.2 ≠ 0.3)، فتبقى فاتورةٌ مدينةً بهللةٍ لا وجود لها.
// ============================================================

/** فاتورة عليها متبقٍّ، بالقدر الذي يلزم التوزيع */
export interface Payable {
  id: string
  invoiceNo: string
  issuedOn: string
  balance: number
}

export interface Allocation {
  invoiceId: string
  invoiceNo: string
  amount: number
}

export interface AllocationResult {
  rows: Allocation[]
  /** ما وجد فاتورةً يُسدَّد عليها */
  allocated: number
  /** ما فاض عن المستحق كله */
  remainder: number
  /** مجموع المتبقي قبل التوزيع */
  outstanding: number
}

/** هللة واحدة — ما دونها غبارُ كسورٍ لا دَين */
const EPSILON = 0.005

function halalas(value: number): number {
  return Math.round(value * 100)
}

function riyals(value: number): number {
  return value / 100
}

export function allocatePayment(amount: number, payables: Payable[]): AllocationResult {
  const open = payables
    .filter((p) => p.balance > EPSILON)
    .sort(
      (a, b) => a.issuedOn.localeCompare(b.issuedOn) || a.invoiceNo.localeCompare(b.invoiceNo),
    )

  const outstanding = open.reduce((sum, p) => sum + halalas(p.balance), 0)
  let left = Math.max(halalas(amount), 0)

  const rows: Allocation[] = []
  for (const payable of open) {
    if (left <= 0) break
    const take = Math.min(halalas(payable.balance), left)
    rows.push({ invoiceId: payable.id, invoiceNo: payable.invoiceNo, amount: riyals(take) })
    left -= take
  }

  return {
    rows,
    allocated: riyals(Math.max(halalas(amount), 0) - left),
    remainder: riyals(left),
    outstanding: riyals(outstanding),
  }
}
