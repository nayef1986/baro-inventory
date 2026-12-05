// ============================================================
// PeriodReports.jsx — تقارير الفترات
//   • تقسيم السنة: الوقت مقابل المال
//   • تقويم المواسم بالتقويمين
//   • أبطال الفترات: الموسم · الشهر · الأسبوع · الرواتب · الركود
// كله محسوب حيًّا من أرشيف المبيعات.
// ============================================================

import { useMemo, useState } from "react";
import { parsePeriodDate } from "../lib/season.js";
import {
  toHijri, hijriLabel, ymd, seasonDates, schoolEvents, HIJRI_MONTHS,
  normalDayBaseline,
} from "../lib/hijri.js";

const C = { gold:"#d4a853", green:"#8aab8e", red:"#e8855a", purple:"#a89fc4",
            blue:"#7ba7c4", txt:"#e8edf4", dim:"#6b788c", line:"rgba(255,255,255,.08)" };
const fmtN = n => Number(n||0).toLocaleString("en-US",{maximumFractionDigits:0});
const fmtM = n => fmtN(n) + " ر";
const DM   = d => `${String(d.getDate()).padStart(2,"0")}/${String(d.getMonth()+1).padStart(2,"0")}`;

function ordToDate(ord) {
  if (typeof ord !== "number" || ord < 20000101) return null;
  const y = Math.floor(ord/10000), m = Math.floor(ord/100)%100, d = ord%100;
  if (y < 2015 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const x = new Date(y, m-1, d);
  return isNaN(x) || x.getDate() !== d ? null : x;
}

function Card({ title, note, children }) {
  return (
    <div style={{background:"rgba(255,255,255,.03)",border:`1px solid ${C.line}`,
      borderRadius:14,padding:"13px 12px"}}>
      <div style={{fontSize:15,fontWeight:800,color:C.txt,marginBottom:note?2:9}}>{title}</div>
      {note && <div style={{fontSize:11.5,color:C.dim,marginBottom:9,lineHeight:1.5}}>{note}</div>}
      {children}
    </div>
  );
}

/** بطاقة بطل فترة */
function Hero({ tone, badge, sub, bc, name, img, lines, onOpen }) {
  return (
    <div style={{background:`${tone}0f`,border:`1px solid ${tone}33`,borderRadius:14,
      padding:"11px 12px",display:"flex",gap:11}}>
      {img
        ? <img src={img} alt="" onClick={()=>onOpen?.(img)}
            style={{width:72,height:72,borderRadius:11,objectFit:"cover",flexShrink:0,cursor:"zoom-in"}} />
        : <div style={{width:72,height:72,borderRadius:11,background:"rgba(255,255,255,.06)",
            display:"flex",alignItems:"center",justifyContent:"center",fontSize:28,flexShrink:0}}>📦</div>}
      <div style={{flex:1,minWidth:0}}>
        <div style={{display:"inline-block",background:`${tone}22`,color:tone,fontSize:10.5,
          fontWeight:800,padding:"2px 8px",borderRadius:7,marginBottom:4}}>{badge}</div>
        {sub && <div style={{fontSize:10.5,color:C.dim,marginBottom:3}}>{sub}</div>}
        <div style={{fontSize:13.5,fontWeight:800,color:C.txt,whiteSpace:"nowrap",
          overflow:"hidden",textOverflow:"ellipsis"}}>{name || "—"}</div>
        <div style={{fontSize:10.5,color:C.dim,fontFamily:"monospace",direction:"ltr"}}>{bc}</div>
        <div style={{display:"flex",gap:10,marginTop:5,flexWrap:"wrap"}}>
          {lines.map(([k,v]) => (
            <span key={k} style={{fontSize:11.5,color:C.dim}}>
              {k} <b style={{color:tone}}>{v}</b>
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function PeriodReports({ periods = [], products = [], images = {} }) {
  const [zoom, setZoom] = useState(null);
  const [mTab, setMTab] = useState(0);

  const NAME = useMemo(() => {
    const m = {};
    for (const p of products ?? []) if (p?.barcode) m[p.barcode] = p.name ?? "";
    return m;
  }, [products]);

  const A = useMemo(() => {
    // سلسلة يومية + كمية/إيراد لكل صنف لكل يوم
    const rows = [];
    for (const p of periods) {
      const d = ordToDate(parsePeriodDate(p.label ?? ""));
      if (!d) continue;
      const items = {};
      let v = 0;
      for (const bd of Object.values(p.sales ?? {}))
        for (const [bc, x] of Object.entries(bd ?? {})) {
          const q = Number(Array.isArray(x) ? x[0] : x?.qty) || 0;
          const t = Number(Array.isArray(x) ? x[1] : x?.totalPrice) || 0;
          if (!q && !t) continue;
          const cur = items[bc] || (items[bc] = [0,0]);
          cur[0] += q; cur[1] += t; v += t;
        }
      rows.push({ d, v, items });
    }
    if (rows.length < 20) return { short: true, n: rows.length };
    rows.sort((a,b) => a.d - b.d);

    // نوافذ رمضان من التقويم
    const years = new Set(rows.map(r => toHijri(r.d)?.y).filter(Boolean));
    let ram = null;
    for (const y of [...years].sort()) {
      const s = seasonDates(y);
      if (!s.ramadanStart || !s.eidFitr) continue;
      const n = rows.filter(r => r.d >= s.ramadanStart && r.d <= s.eidFitr).length;
      if (n >= 20) { ram = { y, from: s.ramadanStart, to: s.eidFitr, n }; break; }
    }
    const inRam = d => ram && d >= ram.from && d <= ram.to;
    const isPay = d => d.getDate() >= 26 || d.getDate() <= 4;
    const isWe  = d => d.getDay() === 4 || d.getDay() === 5;   // الخميس والجمعة

    const total = rows.reduce((s,r) => s + r.v, 0);
    const buckets = [
      { key:"ram",  label: ram ? `رمضان والعيد ${ram.y}` : "الموسم", tone:C.gold,
        f: r => inRam(r.d) },
      { key:"pay",  label:"نافذة الرواتب (٢٦ → ٤)", tone:C.green,
        f: r => !inRam(r.d) && isPay(r.d) },
      { key:"we",   label:"الخميس والجمعة", tone:C.blue,
        f: r => !inRam(r.d) && !isPay(r.d) && isWe(r.d) },
      { key:"calm", label:"الركود — باقي الأيام", tone:C.dim,
        f: r => !inRam(r.d) && !isPay(r.d) && !isWe(r.d) },
    ].map(b => {
      const rs = rows.filter(b.f);
      const v  = rs.reduce((s,r)=>s+r.v,0);
      return { ...b, days: rs.length, v, perDay: rs.length ? v/rs.length : 0,
               tShare: rs.length/rows.length, vShare: total ? v/total : 0, rows: rs };
    });

    // مجاميع الأصناف لمجموعة أيام
    const agg = rs => {
      const m = new Map();
      for (const r of rs) for (const [bc,x] of Object.entries(r.items)) {
        const c = m.get(bc) || [0,0]; c[0]+=x[0]; c[1]+=x[1]; m.set(bc,c);
      }
      return m;
    };
    const topOf = (rs, n=1) => [...agg(rs).entries()]
      .sort((a,b) => b[1][1] - a[1][1]).slice(0,n)
      .map(([bc,x]) => ({ bc, qty:x[0], rev:x[1] }));

    // بطل بالتركيز — يُحسب داخل كل شهر على حدة ثم يُؤخذ الوسيط.
    // قياس السنة دفعة واحدة يلتقط صنفًا وُلد في شهر صادف فيه الراتب
    // ويعطيه ١٥× وهمية. اشتراط التكرار عبر ٣ شهور يكشف النمط الحقيقي.
    const monthsOf = rs => {
      const m = new Map();
      for (const r of rs) {
        const k = `${r.d.getFullYear()}-${r.d.getMonth()}`;
        (m.get(k) || m.set(k, []).get(k)).push(r);
      }
      return m;
    };
    const focusTop = (selFn, outFn, { minMonths = 3, minQty = 400 } = {}) => {
      const byM = monthsOf(notRam);
      const per = new Map();                       // bc -> [نسب شهرية]
      const tot = new Map();                       // bc -> [قطع, إيراد]
      for (const rs of byM.values()) {
        const A = rs.filter(selFn), B = rs.filter(outFn);
        if (A.length < 3 || B.length < 5) continue;
        const aA = agg(A), aB = agg(B);
        for (const [bc, x] of aA) {
          const o = aB.get(bc);
          if (!o) continue;
          if (x[0] + o[0] < 40) continue;
          const ra = x[0]/A.length, rb = o[0]/B.length;
          if (rb <= 0) continue;
          (per.get(bc) || per.set(bc, []).get(bc)).push(ra/rb);
          const t = tot.get(bc) || [0,0];
          t[0] += x[0] + o[0]; t[1] += x[1] + o[1]; tot.set(bc, t);
        }
      }
      const med = a => { const s=[...a].sort((x,y)=>x-y), h=s.length>>1;
        return s.length%2 ? s[h] : (s[h-1]+s[h])/2; };
      const out = [];
      for (const [bc, rs] of per) {
        const t = tot.get(bc);
        if (rs.length < minMonths || t[0] < minQty) continue;
        out.push({ bc, focus: med(rs), months: rs.length, qty: t[0], rev: t[1] });
      }
      return out.sort((a,b) => b.focus - a.focus).slice(0,3);
    };

    const B = Object.fromEntries(buckets.map(b => [b.key, b]));
    const notRam = rows.filter(r => !inRam(r.d));

    // منتج الشهر
    const byMonth = new Map();
    for (const r of rows) {
      const k = `${r.d.getFullYear()}-${String(r.d.getMonth()+1).padStart(2,"0")}`;
      (byMonth.get(k) || byMonth.set(k, []).get(k)).push(r);
    }
    const months = [...byMonth.entries()].sort().map(([k, rs]) => {
      const v = rs.reduce((s,r)=>s+r.v,0);
      const h0 = toHijri(rs[0].d), h1 = toHijri(rs[rs.length-1].d);
      return { key:k, days:rs.length, v, top: topOf(rs,1)[0],
               hijri: h0 && h1 ? (h0.m===h1.m ? `${HIJRI_MONTHS[h0.m-1]} ${h0.y}`
                     : `${HIJRI_MONTHS[h0.m-1]}→${HIJRI_MONTHS[h1.m-1]} ${h1.y}`) : "" };
    });

    // تقويم المواسم
    const cal = [];
    for (const y of [...years].sort()) {
      const s = seasonDates(y);
      if (s.ramadanStart && s.eidFitr) {
        cal.push({ label:`رمضان ${y}`, from:s.ramadanStart, to:new Date(s.eidFitr-864e5), kind:"هجري" });
        cal.push({ label:`عيد الفطر ${y}`, from:s.eidFitr, to:new Date(+s.eidFitr+6*864e5), kind:"هجري" });
      }
      if (s.eidAdha)
        cal.push({ label:`عيد الأضحى ${y}`, from:new Date(+s.eidAdha-12*864e5),
                   to:new Date(+s.eidAdha+3*864e5), kind:"هجري" });
      for (const e of schoolEvents(y))
        cal.push({ label:e.label, from:e.from, to:e.to, kind:e.estimated?"مدرسي (تقديري)":"مدرسي" });
    }
    // الأساس من دالة واحدة مشتركة مع تبويب التوقيت — وإلا اختلف رقم
    // رمضان بين تبويبين متجاورين على نفس البيانات.
    const avg = normalDayBaseline(rows.map(r => ({ date: r.d, value: r.v }))).avg
             || total / rows.length;
    const calRows = cal.map(e => {
      const rs = rows.filter(r => r.d >= e.from && r.d <= e.to);
      if (!rs.length) return null;
      const v = rs.reduce((s,r)=>s+r.v,0);
      return { ...e, days:rs.length, v, perDay:v/rs.length, index:v/rs.length/avg };
    }).filter(Boolean).sort((a,b) => a.from - b.from);

    return {
      short:false, rows, total, avg, ram, buckets, months, calRows,
      heroes: {
        season: ram ? topOf(B.ram.rows, 1)[0] : null,
        pay:    focusTop(r => isPay(r.d), r => !isPay(r.d))[0],
        week:   focusTop(r => isWe(r.d)  && !isPay(r.d),
                         r => !isWe(r.d) && !isPay(r.d))[0],
        calm:   topOf(B.calm.rows, 1)[0],
      },
    };
  }, [periods]);

  if (A.short) {
    return <Card title="تقارير الفترات"
      note="تحتاج ٢٠ فترة يومية على الأقل. ارفع أرشيف المبيعات من الإعدادات.">
      <div style={{fontSize:12.5,color:C.dim}}>الفترات المقروءة: {A.n}</div>
    </Card>;
  }

  const H = A.heroes;
  const hero = (k, tone, badge, sub, extra) => {
    const x = H[k]; if (!x) return null;
    return <Hero tone={tone} badge={badge} sub={sub} bc={x.bc} name={NAME[x.bc]}
      img={images[x.bc]} onOpen={setZoom}
      lines={[["قطع", fmtN(x.qty)], ["إيراد", fmtM(x.rev)], ...(extra?extra(x):[])]} />;
  };

  return (
    <div className="space-y-3">

      {/* ══ تقسيم السنة ══ */}
      <Card title="السنة: الوقت مقابل المال"
        note="أين يذهب وقتك وأين يأتي مالك — ليسا في نفس المكان.">
        {A.buckets.map(b => (
          <div key={b.key} style={{padding:"7px 0",borderBottom:`1px solid ${C.line}`}}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"baseline",marginBottom:4}}>
              <span style={{fontSize:13,fontWeight:700,color:b.tone}}>{b.label}</span>
              <span style={{fontSize:11.5,color:C.dim,direction:"ltr"}}>
                {b.days} يوم · {fmtM(b.perDay)}/يوم
              </span>
            </div>
            <div style={{display:"flex",gap:4,alignItems:"center"}}>
              <span style={{width:34,fontSize:10,color:C.dim}}>وقت</span>
              <div style={{flex:1,height:6,background:"rgba(255,255,255,.06)",borderRadius:3}}>
                <div style={{width:`${b.tShare*100}%`,height:"100%",background:"rgba(255,255,255,.22)",borderRadius:3}}/>
              </div>
              <span style={{width:38,textAlign:"left",fontSize:11,color:C.dim}}>{(b.tShare*100).toFixed(0)}%</span>
            </div>
            <div style={{display:"flex",gap:4,alignItems:"center",marginTop:3}}>
              <span style={{width:34,fontSize:10,color:C.dim}}>مال</span>
              <div style={{flex:1,height:6,background:"rgba(255,255,255,.06)",borderRadius:3}}>
                <div style={{width:`${b.vShare*100}%`,height:"100%",background:b.tone,borderRadius:3}}/>
              </div>
              <span style={{width:38,textAlign:"left",fontSize:11,fontWeight:800,color:b.tone}}>
                {(b.vShare*100).toFixed(0)}%</span>
            </div>
          </div>
        ))}
      </Card>

      {/* ══ أبطال الفترات ══ */}
      <Card title="أبطال الفترات"
        note="بطل الموسم والركود بالإيراد. بطل الرواتب والأسبوع بالتركيز — وسيط النسب الشهرية بشرط تكرارها ٣ شهور فأكثر، حتى لا يلتقط صنفًا وُلد في شهر واحد.">
        <div style={{display:"grid",gap:9}}>
          {hero("season", C.gold,  "🌙 منتج الموسم",   A.ram ? `رمضان ${A.ram.y}` : "")}
          {hero("pay",    C.green, "💵 منتج الرواتب",  "٢٦ → ٤ من كل شهر",
                x => [["تركيز", x.focus.toFixed(2)+"×"], ["ثبات", x.months+" شهور"]])}
          {hero("week",   C.blue,  "📅 منتج الأسبوع",  "الخميس والجمعة",
                x => [["تركيز", x.focus.toFixed(2)+"×"], ["ثبات", x.months+" شهور"]])}
          {hero("calm",   C.purple,"🔁 منتج الركود",   "الأيام العادية")}
        </div>
      </Card>

      {/* ══ منتج الشهر ══ */}
      <Card title="منتج الشهر" note="الأعلى إيرادًا في كل شهر، مع الشهر الهجري المقابل.">
        <div style={{display:"flex",gap:5,overflowX:"auto",paddingBottom:6,marginBottom:9}}>
          {A.months.map((m,i) => (
            <button key={m.key} onClick={()=>setMTab(i)}
              style={{flexShrink:0,padding:"5px 10px",borderRadius:8,border:"none",cursor:"pointer",
                fontFamily:"Cairo,sans-serif",fontSize:11.5,fontWeight:700,
                background: i===mTab ? "#e8edf4" : "rgba(255,255,255,.05)",
                color: i===mTab ? "#0b0f16" : C.dim}}>{m.key}</button>
          ))}
        </div>
        {(() => {
          const m = A.months[Math.min(mTab, A.months.length-1)];
          if (!m?.top) return <div style={{fontSize:12.5,color:C.dim}}>لا بيانات</div>;
          return (
            <>
              <div style={{display:"flex",justifyContent:"space-between",fontSize:11.5,
                color:C.dim,marginBottom:8}}>
                <span>{m.hijri}</span>
                <span dir="ltr">{m.days} يوم · {fmtM(m.v)}</span>
              </div>
              <Hero tone={C.gold} badge={`🏆 ${m.key}`} sub=""
                bc={m.top.bc} name={NAME[m.top.bc]} img={images[m.top.bc]} onOpen={setZoom}
                lines={[["قطع",fmtN(m.top.qty)],["إيراد",fmtM(m.top.rev)],
                        ["حصته",(m.top.rev/m.v*100).toFixed(1)+"%"]]} />
            </>
          );
        })()}
      </Card>

      {/* ══ تقويم المواسم ══ */}
      <Card title="تقويم المواسم — هجري وميلادي"
        note="المواسم الهجرية تتقدّم ١١ يومًا كل سنة، والميلادية ثابتة. المؤشر نسبة لمتوسط اليوم.">
        {A.calRows.map((e,i) => (
          <div key={i} style={{padding:"7px 0",borderBottom:`1px solid ${C.line}`}}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"baseline"}}>
              <span style={{fontSize:13,fontWeight:700,
                color: e.index>=3 ? C.gold : e.index>=1.2 ? C.green : e.index>=.8 ? C.txt : C.red}}>
                {e.label}
              </span>
              <span style={{fontSize:13,fontWeight:900,direction:"ltr",
                color: e.index>=3 ? C.gold : e.index>=1.2 ? C.green : C.dim}}>
                {e.index.toFixed(2)}×
              </span>
            </div>
            <div style={{display:"flex",justifyContent:"space-between",fontSize:10.5,
              color:C.dim,marginTop:2}}>
              <span dir="ltr">{DM(e.from)} → {DM(e.to)}</span>
              <span>{hijriLabel(e.from)} → {hijriLabel(e.to)}</span>
            </div>
            <div style={{display:"flex",justifyContent:"space-between",fontSize:10.5,
              color:C.dim,marginTop:1}}>
              <span>{e.kind}</span>
              <span dir="ltr">{e.days} يوم · {fmtM(e.perDay)}/يوم</span>
            </div>
          </div>
        ))}
        <div style={{marginTop:9,fontSize:11,color:C.dim}}>
          متوسط اليوم خارج المواسم: <b style={{color:C.txt}}>{fmtM(A.avg)}</b>
        </div>
      </Card>

      {zoom && (
        <div onClick={()=>setZoom(null)}
          style={{position:"fixed",inset:0,background:"rgba(0,0,0,.92)",zIndex:100,
            display:"flex",alignItems:"center",justifyContent:"center",padding:16}}>
          <img src={zoom} alt="" style={{maxWidth:"100%",maxHeight:"100%",borderRadius:12}} />
        </div>
      )}
    </div>
  );
}
