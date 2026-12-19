import { createHash } from "node:crypto";
import { cp, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";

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

// 2026-12-11 primary subscriptions only. No replacement daily report.
// Exact source fields were reconciled with SSE TOT_VOL, SZSE ETF daily
// scale (units) and THS net for Dec 11. Dec 10 is the verified base.
// Pin all inputs, not merely the total. Any revision requires revalidation.
function dec11Flow(before,after){
  if(before.status!=="verified" || before.sourceMode!=="REAL" ||
      before.tradeDate!=="2026-12-10" || after.tradeDate!=="2026-12-14" ||
      after.previousTradeDate!=="2026-12-11")return null;
  const byCode=new Map(after.universe.filter(x=>x.assetScope==="aShareStockEtf").map(x=>[x.code,x]));
  const fields=before.universe.filter(x=>x.assetScope==="aShareStockEtf").map(x=>{
    const y=byCode.get(x.code);
    return [x.code,x.exchange,x.shares,y?.previousComparableShares,y?.previousNav];
  }).sort();
  const digest=createHash("sha256").update(JSON.stringify(fields)).digest("hex");
  if(digest!=="835a38e50158844757f9e9689429b0d2f2a30f352008919606dbf983e4f623d2")return null;
  const units=fields.reduce((sum,[,,prior,current,nav])=>
    sum+BigInt(current-prior)*BigInt(Math.round(nav*10000)),0n);
  console.log("Reconciled 2026-12-11:",fields.length,"ETFs",String(units),"x 0.0001 CNY");
  return Number(units)/1e12;
}

const START="2026-08-03";
const readSnapshot = async name => JSON.parse(await readFile(new URL("../site/data/"+name+".json",import.meta.url),"utf8"));
const latest=await readSnapshot("latest");
const end=latest.tradeDate;
const flows=new Map();
// Aug 3–5: reproduce with scripts/build-site.mjs at 5c9da005faa7f747af9944584842f68c273884d2.
    // Archived August exchange/NAV rollups, in 0.0001 CNY units.
// Reproduction: scripts/build-site.mjs at 813c3ecbd7be5cff406ed89ea1a3245b2e68cbc8.
// SSE daily ETF units, SZSE daily workbook, THS NAV + Eastmoney histories.
// 588920 (Aug 7), 589020 (Aug 10): multiply previous units by two.
// Omit new listings with no previous session. Hash of sorted [code,
// comparable prior units, current units, NAV] retained for revalidation.
    const august = [
  {
    "date": "2026-08-03",
    "counts": "693,551",
    "sse": "216282105650000",
    "szse": "72782661900000",
    "sha256": "0babcf792c798640035726e0772f40ab4807b534f7f9d83041b910ac50277be2"
  },
  {
    "date": "2026-08-04",
    "counts": "695,551",
    "sse": "-149948833400000",
    "szse": "-90073263400000",
    "sha256": "dac86b6496b00b1cb6f158a663ee1806c0a3139953f88662108ce8af19cba5a0"
  },
  {
    "date": "2026-08-05",
    "counts": "696,551",
    "sse": "-246589145650000",
    "szse": "-58219019800000",
    "sha256": "1b62608b9dcfb57a86f28922ec57145b1a1946e671aa94026c482ad26ddb6c25"
  },
  {
    "date": "2026-08-06",
    "counts": "697,552",
    "sse": "-167222774600000",
    "szse": "-64649624150000",
    "sha256": "93655e941d190df93476f52d15ddfe469b95e3bd8fee07697a20ad0217d8dab7"
  },
  {
    "date": "2026-08-07",
    "counts": "697,553",
    "sse": "-179644008250000",
    "szse": "-100096611600000",
    "sha256": "688afa85ab762c3149f590c9fc55948d56b1643d56db85b7fd068612679e60e6"
  },
  {
    "date": "2026-08-10",
    "counts": "700,553",
    "sse": "-99466205600000",
    "szse": "-18383776800000",
    "sha256": "1698ee402e8d4e41491cab2f8babb83843555a289814db91e80bc83d6f26a83e"
  },
  {
    "date": "2026-08-11",
    "counts": "700,553",
    "sse": "-33943190900000",
    "szse": "-29838886200000",
    "sha256": "3347b4e0b293cb2eddcc749d049df18fc4e5707bf547b79016af1be6c417539a"
  }
];

for(const r of august) flows.set(r.date,Number(BigInt(r.sse)+BigInt(r.szse))/1e12);
// Enumerate archives independently so a missing publication cannot erase earlier days.
const historyNames=await readdir(new URL("../site/data/history/",import.meta.url));
const needs=new Set(), extra=new Set();
const anchor=new Set(latest.universe.filter(x=>x.assetScope==="aShareStockEtf").map(x=>x.code));
const sessions=historyNames.filter(x=>/^\d{4}-\d{2}-\d{2}\.json$/.test(x)).map(x=>x.slice(0,10))
  .filter(d=>d>="2026-08-12"&&d<end).sort();
for(const day of [...sessions,end]){
  const snap=day===end?latest:await readSnapshot("history/"+day);
  if(snap.schemaVersion>=6) for(const x of snap.universe){
 if(x.assetScope==="aShareStockEtf"&&!anchor.has(x.code))extra.add(x.code+x.name);
 if((anchor.has(x.code)||["512970","530080","563280"].includes(x.code))&&x.shares!==x.previousComparableShares&&Number.isFinite(x.previousComparableShares)&&!x.nav)needs.add(x.code);
 }
  const legacy=snap.schemaVersion===5 && snap.market?.name==="A股股票ETF统计范围";
  const valid=snap.tradeDate===day && snap.status==="verified" && snap.sourceMode==="REAL" &&
    (legacy||snap.market?.name==="A股股票ETF") && Number.isFinite(snap.market.flow1d);
  flows.set(day,valid?snap.market.flow1d:null);
  const prev=snap.previousTradeDate;
  if(valid&&prev>=START&&prev<day&&!flows.has(prev)){
    const value=prev==="2026-12-11"&&flows.has("2026-12-10")?
      dec11Flow(await readSnapshot("history/2026-12-10"),snap):null;
    flows.set(prev,value);
  }
}
const series=[...flows].filter(([d])=>d>=START&&d<=end).sort(([a],[b])=>a.localeCompare(b));
if(series[0]?.[0]!==START||series.at(-1)?.[0]!==end)throw Error("Invalid ETF chart dates");

console.log("NEEDS",Array.from(needs).join(","),Array.from(extra).join(","));
if(series.some(r=>r[0]==="2026-08-11")){
 const get=async(url,ref)=>{
  const r=await fetch(url,{headers:{Referer:ref,"User-Agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126 Safari/537.36"},signal:AbortSignal.timeout(24000)});
  if(!r.ok)throw Error("HTTP "+r.status);
  return r;
 };
 const {inflateRawSync}=await import("node:zlib");
 const extract=(buf,path)=>{
   const end=buf.lastIndexOf(Buffer.from("504b0506","hex"));
   if(end<0)throw Error("invalid workbook");
   let p=buf.readUInt32LE(end+16);
   while(buf.readUInt32LE(p)===0x02014b50){
     const len=buf.readUInt16LE(p+28);
     if(buf.toString("utf8",p+46,p+46+len)===path){
       const h=buf.readUInt32LE(p+42);
       const start=h+30+buf.readUInt16LE(h+26)+buf.readUInt16LE(h+28);
       const data=buf.subarray(start,start+buf.readUInt32LE(p+20));
       return (buf.readUInt16LE(p+10)===8?inflateRawSync(data,{maxOutputLength:8000000}):data).toString();
     }
     p+=46+len+buf.readUInt16LE(p+30)+buf.readUInt16LE(p+32);
   }
   return "";
 };

 const days=["2026-07-31",...["03","04","05","06","07","10","11","12","13","14"].map(x=>"2026-08-"+x)];
 const retry=async(fn,k)=>{for(let i=0;i<3;i++)try{return await fn(i)}catch(e){console.log("AUG retry",k,e.cause?.code||e.message.slice(0,60))}};
 const sz=async()=>{
  for(const host of ["www.szse.cn","szse.cn","www.szse.cn","szse.cn","www.szse.cn"]){
  try{
   const res=await get("https://"+host+"/api/report/ShowReport?SHOWTYPE=xlsx&CATALOGID=scsj_fund_jjgm&TABKEY=tab1&txtStart=2026-07-31&txtEnd=2026-08-14&jjlb=ETF&random="+Math.random(),"https://www.szse.cn/market/fund/volume/etf/index.html");
   const buf=Buffer.from(await res.arrayBuffer());
   const sh=extract(buf,"xl/worksheets/sheet1.xml");
   const strings=Array.from(extract(buf,"xl/sharedStrings.xml").matchAll(/<si>([\s\S]*?)<\/si>/g),m=>m[1].replace(/<[^>]*>/g,""));
   const records=Array.from(sh.matchAll(/<row\b[^>]*>(.*?)<\/row>/gs),m=>Array.from(m[1].matchAll(/<c\b([^>]*)>(.*?)<\/c>/gs),c=>{
     const v=c[2].replace(/<[^>]*>/g,"");
     return c[1].includes('t="s"')?strings[+v]:v;
   }));

   if(records.length>7400)return records.slice(1);
  }catch(e){console.log("AUG SZ",e.cause?.code||e.message)}
 }return [];
 };
 const sse=async day=>{
    const a=await (await get("https://query.sse.com.cn/commonQuery.do?isPagination=true&pageHelp.pageSize=10000&pageHelp.pageNo=1&pageHelp.beginPage=1&pageHelp.cacheSize=1&pageHelp.endPage=1&sqlId=COMMON_SSE_ZQPZ_ETFZL_XXPL_ETFGM_SEARCH_L&STAT_DATE="+day,"https://www.sse.com.cn/")).json();

 if(a.result.length<800)throw Error("sse count");
 return a.result.filter(x=>x.STAT_DATE===day).map(x=>[day,x.SEC_CODE,x.SEC_NAME,Math.round(Number(x.TOT_VOL)*10000)]);
 };
 const nav=async day=>{
    const a=await (await get("https://fund.10jqka.com.cn/data/Net/info/ETF_rate_desc_"+day+"_0_1_9999_0_0_0_jsonp_g.html","https://fund.10jqka.com.cn/")).text();
   const d=JSON.parse(a.slice(a.indexOf("{"),a.lastIndexOf("}")+1));

 return new Map(Object.values(d.data.data).map(x=>[x.code,x]));
 };
 const panels={},ex={};
 const missing=["512390","512970","530080","563280","159528"];
 const extra=new Map();
 const getExtra=async code=>{
  const t=await (await get("https://fund.eastmoney.com/pingzhongdata/"+code+".js","https://fund.eastmoney.com/")).text();
  const m=t.match(/Data_netWorthTrend\s*=\s*(\[.*?\])\s*;/s);
  if(!m)throw Error("missing trend");
  const hist=JSON.parse(m[1]);
  const rec=new Map(hist.map(b=>[new Date(b.x+28800000).toISOString().slice(0,10),b.y]));
  extra.set(code,rec);
  console.log("EXTRA",code,days.map(d=>rec.get(d)).join(","));
 };
 await Promise.all(missing.map(c=>retry(()=>getExtra(c),c)));
 const szPromise=sz();
 await retry(async()=>{
 const t=await (await get("https://fund.eastmoney.com/js/fundcode_search.js","https://fund.eastmoney.com/")).text();
 const names=new Map(JSON.parse(t.slice(t.indexOf("["),t.lastIndexOf("]")+1)).map(x=>[x[0],x[2]]));
 console.log("SCOPE2",names.size,JSON.stringify(latest.etfs.filter(e=>/港|恒生(?!A)|沪深港|纳斯达克|AH|海外|QDII|中概|美国|日本|东南亚|亚洲|全球/.test(names.get(e.code))).map(e=>[e.code,names.get(e.code)])));
 },"funds");
 for(let i=0;i<days.length;i+=2)await Promise.all(days.slice(i,i+2).map(async day=>{
  [ex[day],panels[day]]=await Promise.all([retry(()=>sse(day),day+" SSE"),day===days[0]?null:retry(()=>nav(day),day+" NAV")]);
 }));
 const szRows=await szPromise;
 const small=await readSnapshot("history/2026-08-11");
 const old=await readSnapshot("history/2026-08-14");
 const ref=new Map(old.universe.map(x=>[x.code,x.assetScope]));
 let last;
 for(const [i,day] of days.entries()){
  const szDay=szRows.filter(x=>x[0]===day);
  const cur=new Map([...(ex[day]||[]),...szDay].map(([d,c,name,v])=>[c,[name,Number(String(v).replaceAll(",",""))]]));
  console.log("AUG inputs",day,ex[day]?.length,szDay.length,cur.size,panels[day]?.size);
  if(i&&last&&panels[day]){
   const sums=[0n,0n],counts=[0,0],issues=[],fields=[];
   for(const [code,[name,v]] of cur){
    let x=panels[day].get(code); if(missing.includes(code))x={net:extra.get(code)?.get(day),net1:extra.get(code)?.get(days[i-1]),typename:"股票型",name};
    const text=name+" "+x?.name;
    const ash=!["513160","513620","520610"].includes(code)&&x?.typename==="股票型"&&(/恒生A股|标普(?:中国)?A股/i.test(text)||!/港股|恒生|中概|纳指|标普|道琼斯|日经|德国|法国|印度|越南|沙特|海外|美国|日本|韩国|东南亚|亚太|QDII|纳斯达克|香港|沪港深|HGS|新兴亚洲|巴西|AH300|AH500|AH科技|物联网AH|H股|^HK|HKC|科技HK|HS科技|^225ETF|恒指|恒科|港科|港信息/i.test(text));
    
    if(!ash||/^517/.test(code)||["159315","159321","159322","159562"].includes(code))continue;
    if(!last.has(code)){issues.push(code+"new");continue}
    let prev=last.get(code)[1],n=Number(x.net);
    if((day==="2026-08-07"&&code==="588920")||(day==="2026-08-10"&&code==="589020"))prev*=2;
    
    if(!(n>0)||!Number.isSafeInteger(v)||!Number.isSafeInteger(prev)){issues.push(code+"invalid");continue}
    if(Math.abs(n/Number(x.net1)-1)>.24)console.log("action",day,code,v,prev,n,x.net1,v/prev,Number(x.net1)/n);
    const next=panels[days[i+1]]?.get(code);
    if(!missing.includes(code)&&next&&Number(next.net1)!==n)issues.push(code+"nav");
    const j=code.startsWith("1")?1:0;
    sums[j]+=BigInt(v-prev)*BigInt(Math.round(n*10000));counts[j]++;
    fields.push([code,prev,v,n]);
   }
   if(day==="2026-08-11"){
     const full=new Map(fields.map(([c,p,v,n])=>[c,[p,v,n]]));
     const mismatches=small.etfs.filter(x=>JSON.stringify(full.get(x.code))!==JSON.stringify([x.previousShares,x.shares,x.referencePrice]));
     console.log("AUG historical comparison",small.etfs.length,mismatches.length,mismatches.map(x=>x.code).join(",").slice(0,120));
   }
   console.log("AUG total",day,counts.join(","),sums.join(","),issues.length,issues.slice(0,20).join(","),createHash("sha256").update(JSON.stringify(fields.sort())).digest("hex"));
  }
  last=cur;
 }
}

// Match Shanghai Composite sessions by exchange date, never by array position.
const dates = new Set(series.map(r=>r[0]));
const quotes = new Map();
const periods=[];
const allDays=[...dates];
for(let i=0;i<allDays.length;i+=400){
  periods.push([allDays[i],allDays[Math.min(i+399,allDays.length-1)]]);
}
const feeds = [
  ...periods.map(([first,last])=>["https://web.ifzq.gtimg.cn/appstock/app/fqkline/get?param=sh000001,day,"+first+","+last+",500,qfq",j=>{
    const a=j.data.sh000001;
    return (a.day||a.qfqday).map(([d,o,c,h,l])=>[d,o,h,l,c]);
  }]),
  ["https://money.finance.sina.com.cn/quotes_service/api/json_v2.php/CN_MarketData.getKLineData?symbol=sh000001&scale=240&ma=no&datalen="+Math.max(180,dates.size+40),j=>j.map(b=>[b.day,b.open,b.high,b.low,b.close])],
  ["https://kchart.onrender.com/api/chart/bars?ts_code=000001.SH&timeframe=1d",j=>j.bars.map(b=>[b.date||b.trade_date||b.time,b.open,b.high,b.low,b.close])],
  ["https://query1.finance.yahoo.com/v8/finance/chart/000001.SS?interval=1d&range=10y",j=>{
    const a=j.chart.result[0],q=a.indicators.quote[0];
    return a.timestamp.map((s,i)=>[new Date((s+28800)*1000).toISOString().slice(0,10),q.open[i],q.high[i],q.low[i],q.close[i]]);
  }]
];
for(const [url,parse] of feeds){
  try{
    const res=await fetch(url,{signal:AbortSignal.timeout(8500),headers:{"User-Agent":"Mozilla/5.0"}});
    if(!res.ok) throw Error(String(res.status));
    for(const [day,...raw] of parse(await res.json())){
      const d=String(day).slice(0,10).replace(/^(\d{4})(\d\d)(\d\d)$/,"$1-$2-$3");
      if(!dates.has(d)||quotes.has(d))continue;
      const values=raw.map(Number),[o,h,l,c]=values;
      if(values.every(Number.isFinite)&&l>0&&l<=Math.min(o,c)&&h>=Math.max(o,c)) quotes.set(d,values);
    }
    console.log("SHCOMP",new URL(url).hostname,quotes.size,"of",dates.size);
    if(quotes.size===dates.size) break;
  }catch(err){console.warn("SHCOMP",new URL(url).hostname,err.message)}
}
for(const row of series) row[3]=quotes.get(row[0])||null;
await writeFile(new URL("data/flows.json",out), JSON.stringify(series));
console.log("Daily ETF flow rows:",series.length);
const recent=series;
console.log("ETF chart",recent[0]?.[0],recent.at(-1)?.[0],recent.filter(r=>Number.isFinite(r[1])).length,"flows",recent.filter(r=>r[3]).length,"candles",recent.filter(r=>r[1]>0).length,"positive",recent.reduce((s,r)=>s+Math.round(r[1]*1e8),0)/1e8);

async function drawFlows(data){
  const box=document.getElementById("flow60");
  const target=box.querySelector(".flow-body");
  try {
    const res=await fetch("data/flows.json?v="+encodeURIComponent(data.generatedAt),{cache:"no-store"});
    if(!res.ok) throw Error();
    const rows=(await res.json()).filter(r=>r[0]<=data.tradeDate);
    if(!rows.length || rows.at(-1)[0]!==data.tradeDate || rows.at(-1)[1]!==data.market.flow1d) throw Error();
    const n=rows.length, pos=rows.filter(r=>r[1]>0).length, neg=rows.filter(r=>r[1]<0).length;
    const valid=rows.filter(r=>Number.isFinite(r[1]));
    const total=valid.reduce((sum,r)=>sum+Math.round(r[1]*1e8),0)/1e8;
    const fmt=v=>Math.abs(v).toLocaleString("zh-CN",{minimumFractionDigits:2,maximumFractionDigits:2})+" 亿";
    const dir=v=>v>0?"净流入":v<0?"净流出":"净额";
    const color=v=>v>0?"var(--red)":v<0?"var(--green)":"var(--ink)";
    const cap=Math.max(100,Math.ceil(Math.max(...valid.map(r=>Math.abs(r[1])))/100)*100);
    const step=cap/4;
    const top=Math.max(1,Math.ceil(Math.max(...rows.map(r=>r[1]))/step));
    const low=Math.max(1,Math.ceil(Math.max(...rows.map(r=>-r[1]))/step));
    const scale=100/((top+low)*step);
    const tickCount=rows[0][0].slice(0,4)===rows.at(-1)[0].slice(0,4)?5:3;
    const label=i=>rows[i][0].slice(rows[0][0].slice(0,4)===rows.at(-1)[0].slice(0,4)?5:2).replaceAll("-","/");
    const candles=rows.map(r=>r[3]).filter(Boolean);
    const high=Math.max(...candles.map(q=>q[1])), bottom=Math.min(...candles.map(q=>q[2]));
    const tick=Math.max(1,Math.ceil((high-bottom)*1.12/4));
    const floor=Math.floor((high+bottom)/2)-2*tick;
    const y=p=>100-(p-floor)*25/tick;
    function candle(q){
      if(!q) return "";
      const [o,h,l,c]=q;
      return `<b class="wick" style="top:${y(h)}%;height:${y(l)-y(h)}%"></b><b class="body-k ${c>=o?"hollow":""}" style="top:${y(Math.max(o,c))}%;height:${Math.abs(y(o)-y(c))}%"></b>`;
    }
    const axis=candles.length?Array.from({length:5},(_,i)=>`<aside style="top:${25*i}%">${floor+(4-i)*tick}</aside>`).join(""):"";

    target.innerHTML=`
      <div class="flow-line"><div><span style="white-space:nowrap">${rows[0][0].replaceAll("-","/")} 起 · ${n}个交易日</span> ${valid.length<n?" · "+valid.length+"日有效 · ":""}合计${dir(total)} <strong style="white-space:nowrap;color:${color(total)}">${fmt(total)}</strong></div>
      <div><b style="color:var(--red)">■ 净流入 ${pos} 天</b>　<b style="color:var(--green)">■ 净流出 ${neg} 天</b></div></div>
      <div class="flow-line flow-sub"><span>按净值折算（亿元）</span><span class="sh-index"></span><output></output></div>
      <div class="flow-plot" role="slider" tabindex="0" aria-label="每日净申赎，使用左右键选择日期" aria-valuemin="1" aria-valuemax="${n}">
      ${Array.from({length:top+low+1},(_,i)=>(top-i)*step).map((v,i)=>`<div style="top:${i*100/(top+low)}%;border-color:${v?"var(--line)":"#8794a1"}"><span>${v}</span></div>`).join("")}
      ${axis}
      ${rows.map(([d,v,e,q])=>`<i class="${v===null?"gap":""}">${v===null?"":`<em style="background:${color(v)};bottom:${(low*step+Math.min(0,v))*scale}%;height:${Math.abs(v)*scale}%"></em>`}${candle(q)}</i>`).join("")}
      </div>
      <div class="flow-dates">${Array.from({length:Math.min(n,tickCount)},(_,i)=>`<span>${label(Math.round((n-1)*i/Math.max(1,Math.min(n,tickCount)-1)))}</span>`).join("")}</div>
      `;
    const plot=target.querySelector(".flow-plot"),bars=plot.querySelectorAll("i");
    let index=n-1, locked=false;
    function select(i){
      bars[index].classList.remove("selected");
      index=Math.max(0,Math.min(n-1,i));
      bars[index].classList.add("selected");
      const [,v,e]=rows[index];
      const value=v===null?label(index)+" 暂无可比数据":label(index)+" "+dir(v)+" "+fmt(v);
      const out=target.querySelector("output");
      out.textContent=(locked?"已锁定 · ":"")+value;
      out.style.color=color(v);
      const q=rows[index][3], info=target.querySelector(".sh-index");
      info.textContent=q?"上证指数 "+q[3].toFixed(2)+" 点":"上证指数 暂缺";
      info.title=q?["开","高","低","收"].map((k,i)=>k+q[i].toFixed(2)).join("  "):"";
      plot.setAttribute("aria-valuenow",index+1);
      plot.setAttribute("aria-valuetext",value+" "+info.textContent);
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

page=page.replace('<section class="market-strip">', '<section id="flow60" class="panel"><div class="section-head"><div><h2>A股股票ETF净申赎折算额 · 上证指数</h2></div></div><div class="flow-body">正在读取自2026年8月3日起的数据…</div></section><section class="market-strip">')
  .replace("    bind(data);","    bind(data); flowReady=drawFlows(data);")
  .replace("  function render(data){",()=>"let flowReady;\n"+drawFlows.toString()+"\n  function render(data){");
page=page.replace('stage=createExportSnapshot($("#report"),mode);',`
      if(mode==="summary"){
        await flowReady;
        const panel=document.querySelector("#report #flow60");
        if(!panel.querySelector(".flow-plot i")){
          flowReady=drawFlows(window.snapshot);
          await flowReady;
        }
        if(!panel.querySelector(".flow-plot i")) throw Error("资金图暂未加载，请稍后重试");
        day=window.snapshot.tradeDate;
      }
      stage=createExportSnapshot($("#report"),mode);
      if(mode==="summary"){
        const chart=stage.snapshot.querySelector("#flow60");
        stage.snapshot.querySelector("#summary").after(chart);
        chart.querySelector("output").textContent=chart.querySelector("output").textContent.replace("已锁定 · ","");
      }`)
  .replace('const width=spec.cssWidth,height=Math.ceil(stage.snapshot.scrollHeight)',`const chart=stage.snapshot.querySelector("#flow60");
      const chartBottom=chart.getBoundingClientRect().bottom-stage.snapshot.getBoundingClientRect().top;
      if(mode==="summary" && !chart.querySelector(".flow-plot").offsetHeight) throw Error("资金图排版未完成，请重试");
      const width=spec.cssWidth,height=Math.ceil(Math.max(stage.snapshot.scrollHeight,chartBottom+18))`)
  .replace('maxPixelHeight:3600,maxCanvasPixels:6.5e6','maxPixelHeight:4600,maxCanvasPixels:8.3e6')
  .replace('?"结论摘要版":"完整客户发送版"','?"结论与资金图":"完整客户发送版"')
  .replace('box.append(title,note,link,footer);',`box.append(title,note,link,footer);
    if(label==="结论与资金图"){
      const preview=document.createElement("img");
      preview.alt="结论与ETF资金图 JPG 预览";
      preview.src=file.url;
      preview.style.cssText="display:block;width:100%;height:auto;max-height:45vh;object-fit:contain;margin:0 auto 14px";
      box.style.maxHeight="calc(100dvh - 40px)";
      box.style.overflowY="auto";
      link.before(preview);
    }`);
const flowCss=`
#flow60{scroll-margin-top:70px;margin-inline:1%;padding-block:10px}
#flow60 .section-head{margin-bottom:7px;padding-bottom:6px}
#flow60 output{cursor:pointer}
#flow60 .flow-plot{touch-action:pan-y pinch-zoom}
.flow-line,.flow-dates{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;font-size:14px}
.flow-line strong{font-size:24px;margin-left:5px}
.flow-sub,.flow-dates,.flow-note{color:var(--muted);font-size:12px;margin-top:10px}
.flow-sub output{font-size:15px;font-weight:700}
.flow-plot{display:flex;position:relative;height:168px;margin:20px 36px 0 42px;touch-action:pan-y;cursor:crosshair;user-select:none}
.flow-plot>div{position:absolute;width:100%;border-top:1px solid}
.flow-plot span{position:absolute;right:calc(100% + 7px);transform:translateY(-50%);font-size:11px;color:var(--muted)}
.flow-plot i{position:relative;flex:1}
.flow-plot em{position:absolute;left:15%;width:70%;border-radius:1px}
.flow-plot small{position:absolute;top:0;left:50%;transform:translateX(-50%);font:bold 16px Arial}
.flow-plot .gap{background:repeating-linear-gradient(135deg,#eef1f4 0 3px,#d7dde3 3px 4px)}
.flow-plot .selected{background:#2d607e18;outline:1px solid #2d607e66}
.flow-dates{margin-left:42px;margin-right:36px}
.flow-plot aside{position:absolute;left:calc(100% + 6px);transform:translateY(-50%);color:#636971;font:11px Arial}
.flow-plot .wick,.flow-plot .body-k{position:absolute;display:block;pointer-events:none;min-height:1px;background:#60656b;z-index:2}
.flow-plot .wick{left:calc(50% - .5px);width:1px}
.flow-plot .body-k{left:15%;width:70%;box-shadow:0 0 0 .45px white}
.flow-plot .hollow{background:white;border:1px solid #60656b}
.flow-plot em{opacity:.74}
.sh-index{font-weight:700;color:#60656b}
.sh-index:before{content:"";display:inline-block;width:6px;height:10px;background:#60656b;margin-right:5px}
@media(max-width:600px){#flow60 .flow-sub>span:first-child{display:none}#flow60 .flow-sub{min-height:32px}#flow60 .flow-plot .body-k{left:6%;width:88%}#flow60 .flow-plot .hollow{border-width:.6px}}
@media(max-width:600px){.flow-line{font-size:13px}.flow-line strong{font-size:21px}.flow-sub{font-size:11px}.flow-sub output{font-size:13px}.flow-plot{height:144px;margin-left:33px}.flow-dates{margin-left:33px;font-size:11px}}
.exporting.export-summary #flow60{display:block!important;margin:10px 0 0;padding:16px 20px 17px;border:1px solid #d9d6cf;background:white;overflow:visible}
.exporting.export-summary #flow60 .flow-plot{height:206px;margin:22px 46px 0 46px}
.exporting.export-summary #flow60 .flow-dates{margin:13px 46px 0;font-size:14px}
.exporting.export-summary #flow60 .flow-plot span,.exporting.export-summary #flow60 .flow-plot aside{font-size:13px}
.exporting.export-summary #flow60 .flow-line{font-size:16px}
.exporting.export-summary #flow60 .flow-sub>span:first-child{display:inline}
.exporting.export-summary #flow60 .flow-sub output{font-size:17px}
.exporting.export-summary #flow60 .flow-plot .body-k{left:15%;width:70%}
`;

await writeFile(new URL("index.html", out), page, "utf8");
await writeFile(new URL("styles.css", out), css+flowCss, "utf8");
await writeFile(new URL("html-to-image.js", out), htmlToImage, "utf8");
await cp(new URL("../site/favicon.svg", import.meta.url), new URL("favicon.svg", out));
await writeFile(new URL(".nojekyll", out), "", "utf8");

console.log(`Static site bundle created at ${out.pathname}`);
