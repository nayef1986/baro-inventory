import React, { Suspense } from "react";
import { createRoot } from "react-dom/client";
import "./src/index.css";
const raw = await (await fetch("/import/season-2026.json")).json();
const bcs=[...new Set(raw.flatMap(p=>Object.keys(p.sales["كل الفروع"])))].slice(0,1200);
const products = bcs.map((b,i)=>({barcode:b,name:"صنف "+b.slice(-5),sellPrice:10+i%50,
  purchases:[{container:"BAR03YW26",qty:48,buyPrice:5,factory:"مصنع "+b.slice(0,5)}]}));
const periods = raw.slice(-40).map(p=>({id:"p"+p.id,label:p.label,
  sales:{"فرع تجريبي":Object.fromEntries(Object.entries(p.sales["كل الفروع"]).slice(0,400)
    .map(([k,v])=>[k,{qty:v[0],totalPrice:v[1]}]))}}));
const settings={brandName:"البارو",minStock:12};
const P={products,periods,settings,images:{},branchSummary:[],
  onUpdateProducts:()=>{},onAddPeriod:()=>{},onDeletePeriod:()=>{},onDeleteAllPeriods:()=>{},
  onGetPeriods:()=>periods,onSaveSettings:()=>{},onSaveImage:()=>{},onRemoveImage:()=>{},onClearAll:()=>{}};
const mods = {
  containers: (await import("./src/screens/Containers.jsx")).default,
  sales:      (await import("./src/screens/Sales.jsx")).default,
  branches:   (await import("./src/screens/Branches.jsx")).default,
  needs:      (await import("./src/screens/ProductNeeds.jsx")).default,
  compare:    (await import("./src/screens/Compare.jsx")).default,
  reports:    (await import("./src/screens/Reports.jsx")).default,
  liquidation:(await import("./src/screens/Liquidation.jsx")).default,
  settings:   (await import("./src/screens/Settings.jsx")).default,
};
window.__screens = Object.keys(mods);
function Wrap(){
  const [k,setK]=React.useState(new URLSearchParams(location.search).get("s")||"containers");
  const C = mods[k];
  React.useEffect(()=>{window.__cur=k;},[k]);
  return <div className="min-h-screen bg-slate-900 text-slate-100">
    <div id="picker" style={{display:"flex",gap:4,flexWrap:"wrap",padding:6}}>
      {Object.keys(mods).map(n=>(<button key={n} data-s={n} onClick={()=>setK(n)}
        style={{fontSize:11,padding:"3px 7px"}}>{n}</button>))}
    </div>
    <main className="px-4 baro-wrap"><Suspense fallback={<div>…</div>}><C {...P}/></Suspense></main>
  </div>;
}
createRoot(document.getElementById("r")).render(<Wrap/>);
