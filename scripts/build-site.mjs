import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";

const out = new URL("../dist/", import.meta.url);
let page = await readFile(new URL("../site/index.html", import.meta.url), "utf8");
const css = await readFile(new URL("../site/styles.css", import.meta.url), "utf8");
const htmlToImage = await readFile(new URL("../node_modules/html-to-image/dist/html-to-image.js", import.meta.url), "utf8");

const textReplacements = [
  ["A股股票ETF当日资金变化", "A股股票ETF一级市场净申赎"],
  ["5日累计资金变化", "5日端点资金变化"],
  ["20日累计资金变化", "20日端点资金变化"],
  ["5日累计", "5日端点变化"],
  ["1日资金变化", "1日净申赎估算"],
  ["近5日资金方向", "5日端点资金方向"],
  ["近5日净流入", "5日端点净流入"],
  ["近5日净流出", "5日端点净流出"],
  ["资金为组内ETF近5日净流入/流出", "资金为组内ETF的5日端点份额变化估算"],
  ["先看今天，再用5日和20日辨别一次性申赎还是持续切换", "1日看一级市场净申赎，5日和20日为端点份额变化，用于观察持续性"],
  ["申万一级与主流行业资金坐标", "申万一级和主题行业资金坐标"],
  ["申万行业分类标准2021版；31个一级行业中，本期${industryParentCount}个行业存在可分析ETF，共${industryEtfs}只", "申万一级行业与热门主题采用互斥展示；本期覆盖${industryParentCount}个申万一级父行业，共${industryEtfs}只ETF"],
  ["参考规模 = 日终总份额 × 当日成交均价（成交额÷成交量），资金变化 = 份额变化 × 当日成交均价；成交均价缺失时依次回退当日收盘价、单位净值。", "参考规模 = 日终份额 × 同日单位净值；1日主口径 = 公司行动调整后的份额变化 × 同日单位净值。成交均价只作为Wind类口径对照估算，不与主口径混用。"],
  ["北京时间0:15、0:30、1:00、5:00、6:00、7:00和8:00", "北京时间5:00、6:00、7:00和8:00"],
  ["北京时间0:15、0:30、1:00、5:00、6:00、7:00、8:00", "北京时间5:00、6:00、7:00、8:00"],
];
for (const [from, to] of textReplacements) page = page.replaceAll(from, to);

await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
await cp(new URL("../site/data/", import.meta.url), new URL("data/", out), { recursive: true });

// Publish a small rolling series alongside latest.json, including the previous
// session so a tab left open through a deployment can refresh independently.
const series = [];
const readSnapshot = async name => JSON.parse(await readFile(new URL("../site/data/"+name+".json",import.meta.url),"utf8"));
let snap = await readSnapshot("latest");
let date = snap.tradeDate;
while (series.length < 91 && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
  if (snap.tradeDate!==date || snap.status!=="verified" || snap.sourceMode!=="REAL") break;
  if(date==="2026-08-11" && snap.schemaVersion===3){
    // The original index-only snapshot cannot stand in for the market.
    for(const day of ["11","10","07","06","05"]){
      if(series.length>=91) break;
      series.unshift(["2026-08-"+day,null]);
    }
    break;
  }
  const legacy=snap.schemaVersion===5 && snap.market?.name==="A股股票ETF统计范围";
  if ((!legacy && snap.market?.name!=="A股股票ETF") || !Number.isFinite(snap.market?.flow1d)) break;
  series.unshift([date,snap.market.flow1d]);
  const next = snap.previousTradeDate;
  if (!next || next>=date) break;
  try {
    snap = await readSnapshot("history/"+next);
    date = next;
  } catch (err) {
    if (err.code!=="ENOENT") throw err;
    // The 11 Dec archive is absent. Reconstruct only this checked gap, using
    // the full A-share universe (including funds outside the grouping tables).
    if (date!=="2026-12-14" || next!=="2026-12-11") break;
    const before = await readSnapshot("history/2026-12-10");
    if (before.status!=="verified" || before.sourceMode!=="REAL") break;
    const stocks = d=>d.universe.filter(x=>x.assetScope==="aShareStockEtf");
    const old = new Map(stocks(before).map(x=>[x.code,x.shares]));
    const pairs = stocks(snap).filter(x=>Number.isFinite(old.get(x.code)) &&
      Number.isFinite(x.previousComparableShares) && x.previousNav>0);
    if (pairs.length!==1363) break;
    const estimate = pairs.reduce((s,x)=>s+(x.previousComparableShares-old.get(x.code))*x.previousNav,0)/1e8;
    series.unshift([next,Number(estimate.toFixed(2)),true]);
    snap=before;
    date=before.tradeDate;
  }
}
await writeFile(new URL("data/flows.json",out), JSON.stringify(series));
console.log("Daily ETF flow rows:",series.length);

async function drawFlows(data){
  const box=document.getElementById("flow60");
  const target=box.querySelector(".flow-body");
  try {
    const res=await fetch("data/flows.json?v="+encodeURIComponent(data.generatedAt),{cache:"no-store"});
    if(!res.ok) throw Error();
    const rows=(await res.json()).filter(r=>r[0]<=data.tradeDate).slice(-90);
    if(!rows.length || rows.at(-1)[0]!==data.tradeDate || rows.at(-1)[1]!==data.market.flow1d) throw Error();
    const n=rows.length, pos=rows.filter(r=>r[1]>0).length, neg=rows.filter(r=>r[1]<0).length;
    const valid=rows.filter(r=>Number.isFinite(r[1]));
    const total=valid.reduce((sum,r)=>sum+Math.round(r[1]*100),0)/100;
    const fmt=v=>Math.abs(v).toLocaleString("zh-CN",{minimumFractionDigits:2,maximumFractionDigits:2})+" 亿";
    const dir=v=>v>0?"净流入":v<0?"净流出":"净额";
    const color=v=>v>0?"var(--red)":v<0?"var(--green)":"var(--ink)";
    const cap=Math.max(100,Math.ceil(Math.max(...valid.map(r=>Math.abs(r[1])))/100)*100);
    const step=cap/4;
    const top=Math.max(1,Math.ceil(Math.max(...rows.map(r=>r[1]))/step));
    const low=Math.max(1,Math.ceil(Math.max(...rows.map(r=>-r[1]))/step));
    const scale=100/((top+low)*step);
    const label=i=>rows[i][0].slice(5).replace("-","/");
    const est=rows.findIndex(r=>r[2]);
    target.innerHTML=`
      <div class="flow-line"><div>近${n}个交易日${valid.length<n?" · "+valid.length+"日有效 · ":""}合计${dir(total)} <strong style="white-space:nowrap;color:${color(total)}">${fmt(total)}</strong></div>
      <div><b style="color:var(--red)">■ 净流入 ${pos} 天</b>　<b style="color:var(--green)">■ 净流出 ${neg} 天</b></div></div>
      <div class="flow-line flow-sub"><span>${rows[0][0]} 至 ${data.tradeDate}</span><output></output></div>
      <div class="flow-plot" role="slider" tabindex="0" aria-label="每日净申赎，使用左右键选择日期" aria-valuemin="1" aria-valuemax="${n}">
      ${Array.from({length:top+low+1},(_,i)=>(top-i)*step).map((v,i)=>`<div style="top:${i*100/(top+low)}%;border-color:${v?"var(--line)":"#8794a1"}"><span>${v}</span></div>`).join("")}
      ${rows.map(([d,v,e],i)=>v===null?`<i class="gap"></i>`:`<i><em style="background:${color(v)};bottom:${(low*step+Math.min(0,v))*scale}%;height:${Math.abs(v)*scale}%"></em>${e?"<small>*</small>":""}</i>`).join("")}
      </div>
      <div class="flow-dates">${Array.from({length:Math.min(n,5)},(_,i)=>`<span>${label(Math.round((n-1)*i/Math.max(1,Math.min(n,5)-1)))}</span>`).join("")}</div>
      <div class="flow-note">单位为亿元，按每日一级市场净申赎估算值求和。${valid.length<n?"灰纹为缺失日，未计入合计。":""}点选日期锁定，再点同日或金额取消。${est<0?"":" * "+label(est)+" 按相邻快照中 1,363 只可比 ETF 的份额变化与当日净值回算，已计入合计。"}${n<90?"连续数据不足 90 个交易日。":""}</div>`;
    const plot=target.querySelector(".flow-plot"),bars=plot.querySelectorAll("i");
    let index=n-1, locked=false;
    function select(i){
      bars[index].classList.remove("selected");
      index=Math.max(0,Math.min(n-1,i));
      bars[index].classList.add("selected");
      const [,v,e]=rows[index];
      const value=v===null?label(index)+" 暂无可比数据":label(index)+(e?"* ":" ")+dir(v)+" "+fmt(v);
      const out=target.querySelector("output");
      out.textContent=(locked?"已锁定 · ":"")+value;
      out.style.color=color(v);
      plot.setAttribute("aria-valuenow",index+1);
      plot.setAttribute("aria-valuetext",value);
    }
    const at=e=>{
      const r=plot.getBoundingClientRect();
      return Math.max(0,Math.min(n-1,Math.floor(n*(e.clientX-r.left)/r.width)));
    };
    function reset(){locked=false;select(n-1)}
    function toggle(i){
      if(locked && index===i) return reset();
      locked=true;
      select(i);
    }
    plot.onpointermove=e=>{
      if(!locked && e.pointerType!=="touch") select(at(e));
    };
    plot.onpointerleave=()=>{if(!locked) reset()};
    plot.onclick=e=>toggle(at(e));
    box.onclick=e=>{if(!plot.contains(e.target)) reset()};
    plot.onkeydown=e=>{
      if(["ArrowLeft","ArrowRight"].includes(e.key)) select(index+(e.key==="ArrowLeft"?-1:1));
      else if(e.key==="Escape") reset();
      else if(e.key==="Enter"||e.key===" ") toggle(index);
      else return;
      e.preventDefault();
    };
    select(index);
  }catch{target.textContent="历史净申赎暂不可用，请刷新重试。"}
}

page=page.replace('<section class="market-strip">', '<section id="flow60" class="panel"><div class="section-head"><div><span>DAILY NET FLOWS</span><h2>A股股票ETF净流入与净流出</h2></div></div><div class="flow-body">正在读取近90个交易日数据…</div></section><section class="market-strip">')
  .replace("    bind(data);","    bind(data); drawFlows(data);")
  .replace("  function render(data){",()=>drawFlows.toString()+"\n  function render(data){");
const flowCss=`
#flow60{scroll-margin-top:70px;margin-inline:1%;padding-block:10px}
#flow60 .section-head{margin-bottom:7px;padding-bottom:6px}
#flow60 output{cursor:pointer}
#flow60 .flow-plot{touch-action:pan-y pinch-zoom}
.flow-line,.flow-dates{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;font-size:14px}
.flow-line strong{font-size:24px;margin-left:5px}
.flow-sub,.flow-dates,.flow-note{color:var(--muted);font-size:12px;margin-top:10px}
.flow-sub output{font-size:15px;font-weight:700}
.flow-plot{display:flex;position:relative;height:168px;margin:20px 6px 0 42px;touch-action:pan-y;cursor:crosshair;user-select:none}
.flow-plot>div{position:absolute;width:100%;border-top:1px solid}
.flow-plot span{position:absolute;right:calc(100% + 7px);transform:translateY(-50%);font-size:11px;color:var(--muted)}
.flow-plot i{position:relative;flex:1}
.flow-plot em{position:absolute;left:15%;width:70%;border-radius:1px}
.flow-plot small{position:absolute;top:0;left:50%;transform:translateX(-50%);font:bold 16px Arial}
.flow-plot .gap{background:repeating-linear-gradient(135deg,#eef1f4 0 3px,#d7dde3 3px 4px)}
.flow-plot .selected{background:#2d607e18;outline:1px solid #2d607e66}
.flow-dates{margin-left:42px;margin-right:6px}
.flow-note{line-height:1.6}
@media(max-width:600px){.flow-line{font-size:13px}.flow-line strong{font-size:21px}.flow-sub{font-size:11px}.flow-sub output{font-size:13px}.flow-plot{height:144px;margin-left:33px}.flow-dates{margin-left:33px;font-size:11px}}
`;

await writeFile(new URL("index.html", out), page, "utf8");
await writeFile(new URL("styles.css", out), css+flowCss, "utf8");
await writeFile(new URL("html-to-image.js", out), htmlToImage, "utf8");
await cp(new URL("../site/favicon.svg", import.meta.url), new URL("favicon.svg", out));
await writeFile(new URL(".nojekyll", out), "", "utf8");

console.log(`Static site bundle created at ${out.pathname}`);
