// ============================================================
// ImportArchive.jsx — تصفير واستيراد أرشيف المبيعات ٢٠٢٥–٢٠٢٦
//
// البيانات مرفقة مع الموقع في public/import/، والمتصفح هو الذي
// يكتب على Supabase بجلسة المستخدم — لا خادم وسيط.
// ============================================================

import { useState } from "react";
import {
  deleteAllPeriods, deleteAllSeasonPeriods, savePeriods,
  saveSeasonPeriodsBulk, saveBranchCounts, saveWhCounts,
  saveTransfers, saveSeasonMeta,
} from "../lib/storage.js";

const SRC = {
  daily:   "/import/season-2026.json",
  monthly: "/import/monthly-2026.json",
};

const C = { gold:"#d4a853", green:"#8aab8e", red:"#e8855a",
            txt:"#e8edf4", dim:"#6b788c", line:"rgba(255,255,255,.08)" };

const WIPE = [
  { key:"sales",   label:"المبيعات (الفترات + أرشيف المواسم)", on:true },
  { key:"wh",      label:"المستودعات (جرد الفروع والمستودع)",   on:true },
  { key:"transfer",label:"التوزيع (التحويلات بين الفروع)",      on:true },
];

const KEPT = ["المنتجات", "الكونتينرات والمشتريات", "الصور", "الإعدادات"];

export default function ImportArchive({ onDone }) {
  const [wipe,  setWipe]  = useState(() => Object.fromEntries(WIPE.map(w => [w.key, w.on])));
  const [daily, setDaily] = useState(true);
  const [month, setMonth] = useState(true);
  const [busy,  setBusy]  = useState(false);
  const [log,   setLog]   = useState([]);
  const [prog,  setProg]  = useState(null);
  const [done,  setDone]  = useState(false);
  const [confirmText, setConfirmText] = useState("");

  const say = (t, kind="info") => setLog(L => [...L, { t, kind, at: Date.now() }]);

  async function run() {
    if (busy) return;
    setBusy(true); setLog([]); setDone(false); setProg(null);
    try {
      // ١ — التصفير
      if (wipe.sales) {
        say("تصفير المبيعات…");
        await deleteAllPeriods();
        await deleteAllSeasonPeriods();
        say("✓ المبيعات وأرشيف المواسم صُفِّرت", "ok");
      }
      if (wipe.wh) {
        say("تصفير المستودعات…");
        await saveBranchCounts({});
        await saveWhCounts({});
        say("✓ جرد الفروع والمستودع صُفِّر", "ok");
      }
      if (wipe.transfer) {
        say("تصفير التوزيع…");
        await saveTransfers([]);
        say("✓ التحويلات صُفِّرت", "ok");
      }

      // ٢ — الاستيراد
      if (month) {
        say("تحميل الفترات الشهرية…");
        const r = await fetch(SRC.monthly, { cache: "no-store" });
        if (!r.ok) throw new Error(`تعذّر تحميل الملف الشهري (${r.status})`);
        const list = await r.json();
        await savePeriods(list);
        say(`✓ ${list.length} فترة شهرية في المبيعات`, "ok");
      }
      if (daily) {
        say("تحميل الأرشيف اليومي (٨ ميجا)…");
        const r = await fetch(SRC.daily, { cache: "no-store" });
        if (!r.ok) throw new Error(`تعذّر تحميل الأرشيف اليومي (${r.status})`);
        const list = await r.json();
        say(`كتابة ${list.length} فترة يومية…`);
        const res = await saveSeasonPeriodsBulk(list, (d, t) => setProg({ d, t }));
        setProg(null);
        if (res.failed.length)
          say(`⚠ فشلت ${res.failed.length} فترة: ${res.failed.slice(0,3).join("، ")}…`, "warn");
        say(`✓ ${res.done - res.failed.length} فترة يومية في الأرشيف`, "ok");
        await saveSeasonMeta({ name:"أرشيف ٢٠٢٥–٢٠٢٦",
          note:"١٨ ديسمبر ٢٠٢٥ → ٢٠ نوفمبر ٢٠٢٦ · مبيعات على مستوى الشركة" });
      }

      say("تم. أعد تحميل الصفحة لترى البيانات.", "ok");
      setDone(true);
      onDone?.();
    } catch (e) {
      say(`✗ توقّف: ${e?.message || e}`, "err");
    } finally {
      setBusy(false); setProg(null);
    }
  }

  const anyWipe = Object.values(wipe).some(Boolean);
  const ready = confirmText.trim() === "تصفير" && (daily || month);

  return (
    <div style={{display:"grid",gap:12}}>

      <div style={{background:"rgba(232,133,90,.08)",border:"1px solid rgba(232,133,90,.3)",
        borderRadius:14,padding:"12px 13px"}}>
        <div style={{fontSize:15,fontWeight:900,color:C.red,marginBottom:5}}>
          ⚠️ عملية لا رجعة فيها
        </div>
        <div style={{fontSize:12.5,color:C.txt,lineHeight:1.7}}>
          تُمسح البيانات المحدَّدة من Supabase نهائيًا ثم يُرفع الأرشيف مكانها.
        </div>
      </div>

      <div style={{background:"rgba(255,255,255,.03)",border:`1px solid ${C.line}`,
        borderRadius:14,padding:"12px 13px"}}>
        <div style={{fontSize:14,fontWeight:800,color:C.txt,marginBottom:9}}>١ · ماذا يُمسح</div>
        {WIPE.map(w => (
          <label key={w.key} style={{display:"flex",alignItems:"center",gap:9,
            padding:"7px 0",cursor:"pointer",fontSize:13,color:C.txt}}>
            <input type="checkbox" checked={!!wipe[w.key]} disabled={busy}
              onChange={e => setWipe(s => ({ ...s, [w.key]: e.target.checked }))}
              style={{width:17,height:17,accentColor:"#e8855a"}} />
            {w.label}
          </label>
        ))}
        <div style={{marginTop:9,paddingTop:9,borderTop:`1px solid ${C.line}`,
          fontSize:12,color:C.dim,lineHeight:1.7}}>
          <b style={{color:C.green}}>يبقى سليمًا:</b> {KEPT.join(" · ")}
        </div>
      </div>

      <div style={{background:"rgba(255,255,255,.03)",border:`1px solid ${C.line}`,
        borderRadius:14,padding:"12px 13px"}}>
        <div style={{fontSize:14,fontWeight:800,color:C.txt,marginBottom:9}}>٢ · ماذا يُرفع</div>
        {[
          [daily, setDaily, "٣٣٨ فترة يومية → أرشيف المواسم",
           "١٨ ديسمبر ٢٠٢٥ → ٢٠ نوفمبر ٢٠٢٦ · يشغّل تبويب التوقيت"],
          [month, setMonth, "١٢ فترة شهرية → المبيعات العادية",
           "لتعمل شاشات الفروع والتقارير واحتياج المنتجات"],
        ].map(([v, set, title, note], i) => (
          <label key={i} style={{display:"flex",alignItems:"flex-start",gap:9,
            padding:"7px 0",cursor:"pointer"}}>
            <input type="checkbox" checked={v} disabled={busy}
              onChange={e => set(e.target.checked)}
              style={{width:17,height:17,marginTop:2,accentColor:"#8aab8e"}} />
            <span>
              <span style={{fontSize:13,color:C.txt,fontWeight:700}}>{title}</span>
              <span style={{display:"block",fontSize:11.5,color:C.dim,marginTop:2}}>{note}</span>
            </span>
          </label>
        ))}
        <div style={{marginTop:9,paddingTop:9,borderTop:`1px solid ${C.line}`,
          fontSize:11.5,color:C.dim,lineHeight:1.7}}>
          المبيعات على مستوى الشركة (بلا تقسيم فروع) — ملفات نقطة البيع المصدر لا تحوي بُعد الفروع.
          مستبعد منها: تجهيزات المعارض ومواد التغليف، والمصنعان <span dir="ltr">25231</span> و <span dir="ltr">26178</span>.
        </div>
      </div>

      {!done && (
        <div style={{background:"rgba(255,255,255,.03)",border:`1px solid ${C.line}`,
          borderRadius:14,padding:"12px 13px"}}>
          <div style={{fontSize:13,color:C.txt,marginBottom:7}}>
            للتأكيد اكتب <b style={{color:C.red}}>تصفير</b> في الخانة:
          </div>
          <input value={confirmText} onChange={e => setConfirmText(e.target.value)}
            disabled={busy} placeholder="تصفير"
            style={{width:"100%",background:"rgba(0,0,0,.3)",border:`1px solid ${C.line}`,
              borderRadius:10,padding:"9px 11px",color:C.txt,fontFamily:"Cairo,sans-serif",
              fontSize:14,textAlign:"center"}} />
        </div>
      )}

      <button onClick={run} disabled={busy || !ready}
        style={{padding:"13px",borderRadius:13,border:"none",
          cursor: busy || !ready ? "not-allowed" : "pointer",
          fontFamily:"Cairo,sans-serif",fontSize:15,fontWeight:900,
          background: busy ? "rgba(255,255,255,.08)" : !ready ? "rgba(255,255,255,.05)" : "#e8855a",
          color: busy || !ready ? C.dim : "#1a0f08"}}>
        {busy ? "جارٍ التنفيذ…" : anyWipe ? "صفّر وارفع الأرشيف" : "ارفع الأرشيف"}
      </button>

      {prog && (
        <div>
          <div style={{height:8,background:"rgba(255,255,255,.07)",borderRadius:5,overflow:"hidden"}}>
            <div style={{width:`${(prog.d/prog.t)*100}%`,height:"100%",background:C.gold,
              borderRadius:5,transition:"width .2s"}} />
          </div>
          <div style={{textAlign:"center",fontSize:12,color:C.dim,marginTop:5}}>
            {prog.d} من {prog.t} فترة
          </div>
        </div>
      )}

      {log.length > 0 && (
        <div style={{background:"rgba(0,0,0,.25)",border:`1px solid ${C.line}`,
          borderRadius:14,padding:"11px 13px",maxHeight:260,overflowY:"auto"}}>
          {log.map((l, i) => (
            <div key={i} style={{fontSize:12.5,lineHeight:1.9,
              color: l.kind==="ok" ? C.green : l.kind==="err" ? C.red
                   : l.kind==="warn" ? C.gold : C.dim}}>{l.t}</div>
          ))}
        </div>
      )}

      {done && (
        <button onClick={() => location.reload()}
          style={{padding:"12px",borderRadius:13,border:"none",cursor:"pointer",
            fontFamily:"Cairo,sans-serif",fontSize:14,fontWeight:800,
            background:"#8aab8e",color:"#0b1510"}}>
          🔄 أعد تحميل الصفحة
        </button>
      )}
    </div>
  );
}
