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
  const units=fields.filter(([code])=>!mixed(code)).reduce((sum,[,,prior,current,nav])=>
    sum+BigInt(current-prior)*BigInt(Math.round(nav*10000)),0n);
  console.log("Reconciled 2026-12-11:",fields.length,"ETFs",String(units),"x 0.0001 CNY");
  return Number(units)/1e12;
}

const START="2026-08-03";
const readSnapshot = async name => JSON.parse(await readFile(new URL("../site/data/"+name+".json",import.meta.url),"utf8"));
const latest=await readSnapshot("latest");
const end=latest.tradeDate;
const flows=new Map(),missingNav=new Map();
// Domestic rollups from 8d26abdc40efe7263c7c4f767ad2f3c70c19d61b, 0.0001 yuan.
const august=[
 {
  "date": "2026-08-03",
  "counts": "686,547",
  "sse": "212764019650000",
  "szse": "72441873900000",
  "sha256": "13868315126aa15b07735f0ced9770d69b2375202b4510ec2623766cf031d160"
 },
 {
  "date": "2026-08-04",
  "counts": "688,547",
  "sse": "-152518586400000",
  "szse": "-90636576400000",
  "sha256": "7c776c5e5805099cbdff1d6982a2e044cc36e07a3844341e8dea1add740fa1a2"
 },
 {
  "date": "2026-08-05",
  "counts": "689,547",
  "sse": "-251503528150000",
  "szse": "-58112059800000",
  "sha256": "18ee269cdbbe56f183674a2398c0bc65cb6aaff24f2bdb8ff814c8f4dbfeb76a"
 },
 {
  "date": "2026-08-06",
  "counts": "690,548",
  "sse": "-171317648600000",
  "szse": "-67012129150000",
  "sha256": "51e0c96441506e7adc89e3f92f9882de8dc70ee85dde0dbe8cc00c50fcf1cb39"
 },
 {
  "date": "2026-08-07",
  "counts": "690,549",
  "sse": "-187200814250000",
  "szse": "-100749655100000",
  "sha256": "c37f1fe567d1b614c32eaec5f1a93581ed44c381a45e11b33882085565e04b0f"
 },
 {
  "date": "2026-08-10",
  "counts": "693,549",
  "sse": "-105742314100000",
  "szse": "-19425634300000",
  "sha256": "b08b376135bedbac126b1ac2fab658736d4b5cce412df74ef96773ad45010b23"
 },
 {
  "date": "2026-08-11",
  "counts": "693,549",
  "sse": "-34512352900000",
  "szse": "-32064978700000",
  "sha256": "fe184c2c29fac2c9620041aa030d740572fa0b2bc5e4065628b2c4a86053bd79"
 },
 {
  "date": "2026-08-12",
  "counts": "693,550",
  "sse": "-100556706000000",
  "szse": "-32822277100000",
  "sha256": "f1c17bcd03d54a988198fbf29fa07ad1d8736dbf4590ef0eed465d2aa0cc3384"
 },
 {
  "date": "2026-08-13",
  "counts": "693,552",
  "sse": "-91261483850000",
  "szse": "-62719518100000",
  "sha256": "e2f6a4cca17e3471c8a228f5f28c75764c296feee9128bf2188dffd0c64035f5"
 }
];
// Eastmoney same-date historical unit NAV only. Never carry values forward.
const supplement={
 "2026-08-17159822": 0.6028,
 "2026-08-19159822": 0.5994,
 "2026-08-20159822": 0.604,
 "2026-08-21159822": 0.6075,
 "2026-08-24159822": 0.5937,
 "2026-08-26159822": 0.5995,
 "2026-08-27159822": 0.5987,
 "2026-08-28159822": 0.598,
 "2026-09-01159822": 0.5891,
 "2026-09-02159822": 0.5857,
 "2026-09-04159822": 0.5928,
 "2026-09-10159822": 0.5722,
 "2026-09-11159822": 0.5708,
 "2026-09-18159822": 0.5709,
 "2026-09-21159822": 0.5782,
 "2026-09-22159822": 0.5806,
 "2026-09-23159822": 0.5745,
 "2026-09-24159822": 0.5707,
 "2026-09-28159822": 0.5644,
 "2026-09-29159822": 0.562,
 "2026-10-08159822": 0.5493,
 "2026-10-09159822": 0.559,
 "2026-10-12159822": 0.5589,
 "2026-10-13159822": 0.5579,
 "2026-10-14159822": 0.5568,
 "2026-10-15159822": 0.5506,
 "2026-10-22159822": 0.5253,
 "2026-10-26159822": 0.5323,
 "2026-10-28159822": 0.5294,
 "2026-10-29159822": 0.5239,
 "2026-10-30159822": 0.5291,
 "2026-11-02159822": 0.5368,
 "2026-11-04159822": 0.5492,
 "2026-11-05159822": 0.5708,
 "2026-11-06159822": 0.5638,
 "2026-11-11159822": 0.5561,
 "2026-11-13159822": 0.5364,
 "2026-11-17159822": 0.5295,
 "2026-11-18159822": 0.5251,
 "2026-11-19159822": 0.5182,
 "2026-11-20159822": 0.5071,
 "2026-11-23159822": 0.509,
 "2026-11-24159822": 0.5062,
 "2026-11-25159822": 0.5027,
 "2026-11-27159822": 0.5233,
 "2026-11-30159822": 0.5297,
 "2026-12-01159822": 0.5255,
 "2026-12-02159822": 0.522,
 "2026-12-09159822": 0.5226,
 "2026-12-16159822": 0.5156,
 "2026-12-10561580": 1.2972,
 "2026-12-18561580": 1.2915,
 "2026-12-10563300": 1.188,
 "2026-12-18563300": 1.1841,
 "2026-12-18512990": 1.7613,
 "2026-09-21158038": 1.0158,
 "2026-12-18158038": 0.8446
};
function domestic(x){
 return (x.assetScope==="aShareStockEtf"||"512390 159528 512970 530080 563280 515450 560390 561380 561450 562060 563210 159188 159320".split(" ").includes(x.code))&&!mixed(x.code)
}
function mixed(code){return /^(517|513|520|159315$|159321$|159322$|159562$)/.test(code)}
function leaf(e){
 const n=e.name,c=e.code;
 if(/^(159912|512150|512550|512260|515590|510010|159578)$/.test(c))return "other_a_share_stock_etf";
 if(/^(563000|159602|159601|560050)$/.test(c))return "msci_a";
 if(/增强/.test(n))return "enhanced";
 if(/红利低波/.test(n))return "dividend_lowvol";
 if(/央企红利|国企红利|标普A股红利|红利质量|质量红利/.test(n))return "dividend";
 if(/人工智能/.test(n))return "comp_ai";
 if(/科创创业|双创50/.test(n))return "dual_innovation50";
 if(/科创100ETF/.test(n))return "star100";
 if(/科创综指ETF/.test(n))return "star_composite";
 if(/A500ETF/.test(n))return "csi_a500";
 if(/智能汽车|智能网联汽车/.test(n))return "auto_smart";
 if(/汽车零部件/.test(n))return "sw_auto";
 if(/科创医药|生物医药|生物科技/.test(n))return "sw_pharma_bio";
 if(/半导体设备/.test(n))return "elec_semiconductor";
 return e.groupId
}
function units(e,key){
 if(!Number.isSafeInteger(e[key])||!Number.isSafeInteger(e.shares)||!(e.nav>0))throw Error("Invalid comparable units "+e.code);
 return BigInt(e.shares-e[key])*BigInt(Math.round(e.nav*10000))
}
function historical(snap){
 const seen=new Set();let sum=0n;
 for(const e of snap.universe.filter(domestic)){
   if(seen.has(e.code))throw Error("Duplicate "+e.code);
   seen.add(e.code);
   if(e.previousComparableShares==null||e.shares===e.previousComparableShares)continue;
   const nav=e.nav||supplement[snap.tradeDate+e.code];
   if(!nav){
     missingNav.set(snap.tradeDate,[...(missingNav.get(snap.tradeDate)||[]),e.code]);console.warn("Excluded pending NAV",snap.tradeDate,e.code,e.shares,e.previousComparableShares);
     if(e.code==="512390"&&snap.tradeDate==="2026-10-26")continue; // termination, no dealing NAV
     if(snap.tradeDate>end)throw Error("Unexpected future date");
     if(snap.tradeDate>"2026-12-18")continue;
     return null
   }
   sum+=units({...e,nav},"previousComparableShares");
 }
 if(!seen.size)throw Error("No domestic ETFs "+snap.tradeDate);
 return Number(sum)/1e12
}
function summarize(rows){
 const result={etfCount:rows.length,aum:rows.reduce((n,x)=>n+x.aum,0)};
 for(const [p,k] of [["1d","previousComparableShares"],["5d","shares5dAgoComparable"],["20d","shares20dAgoComparable"]]){
  const valid=rows.filter(x=>Number.isSafeInteger(x[k]));
  const amount=valid.reduce((n,x)=>n+units(x,k),0n);
  const base=valid.reduce((n,x)=>n+x[k]*x.nav,0);
  result["etfCount"+p]=valid.length;
  result["flow"+p]=valid.length?Number(amount)/1e12:null;
  result["flowIntensity"+p+"Pct"]=base>0?Number(amount)/100/base:null;
  for(const [label,s] of [["increase",1],["decrease",-1],["unchanged",0]])result[label+"EtfCount"+p]=valid.filter(x=>Math.sign(x.shares-x[k])===s).length;
 }
 return result
}
function state(r){
 const f=r.flow5d,v=r.relativeReturn20d;
 if(v==null||f==null)return "暂无可比";
 if(!v||!f)return (v===0?"持平基准":v>0?"跑赢":"跑输")+"·"+(!f?"净额为零":f>0?"流入":"流出");
 return v>0?(f>0?"跑赢且流入":"跑赢但流出"):(f>0?"跑输但流入":"跑输且流出")
}
async function proxy(x,backup=false){
 try{
 const code=(x.exchange==="SSE"?"sh":"sz")+x.code;
 const url="https://web.ifzq.gtimg.cn/appstock/app/fqkline/get?param="+code+",day,"+latest.windowStartDate+","+end+",60,";
 const data=(await (await fetch(url,{signal:AbortSignal.timeout(6500)})).json()).data[code].day;
 const close=date=>Number(data.find(row=>row[0]===date)?.[2]);
 if(close(end)>0&&close(latest.windowStartDate)>0)return +((close(end)/close(latest.windowStartDate)-1)*100).toFixed(2)
 }catch{}
 if(backup)try{
   const code=(x.exchange==="SSE"?"sh":"sz")+x.code;
   const url="https://money.finance.sina.com.cn/quotes_service/api/json_v2.php/CN_MarketData.getKLineData?symbol="+code+"&scale=240&ma=no&datalen=90";
   const bars=await (await fetch(url,{signal:AbortSignal.timeout(7000)})).json();
   const close=date=>Number(bars.find(row=>row.day===date)?.close);
   if(close(end)>0&&close(latest.windowStartDate)>0)return +((close(end)/close(latest.windowStartDate)-1)*100).toFixed(2)
 }catch{}
 return null
}
function marketContext(series,i,previousDate){
 const here=series[i],prev=series[i-1],n=here[1];
 const linked=prev&&(!previousDate||previousDate===prev[0]);
 const close=here[3]?.[3],prior=linked&&prev[3]?.[3];
 const change=close>0&&prior>0?Math.round((close/prior-1)*10000)/100:null;
 const previous=linked&&Number.isFinite(prev[1])?prev[1]:null;
 const history=series.slice(Math.max(0,i-20),i).map(x=>x[1]);
 const extreme=Number.isFinite(n)&&n!==0&&linked&&history.length===20&&history.every(v=>Number.isFinite(v)&&Math.abs(v)<Math.abs(n));
 return {change,previous,extreme}
}
function contextLine(ctx,market,groups,etfs){
 const {change,previous,extreme}=ctx,n=market.flow1d;
 const dir=n>0?"净流入":"净流出",flat=v=>Math.abs(v)<Math.max(.005,(market.aum||0)*.0001);
 const both=list=>list.some(x=>x.flow1d>=.005)&&list.some(x=>x.flow1d<=-.005);
 const index=Number.isFinite(change)?"上证指数"+(change===0?"收平":(change>0?"上涨":"下跌")+Math.abs(change).toFixed(2)+"%"):"";
 if(flat(n)){
  if(both(groups)&&groups.reduce((v,x)=>v+Math.abs(x.flow1d),0)>=Math.max(.1,market.aum*.001))return "总量接近平衡，组间大额流入与流出相互抵消。";
  if(index&&Math.abs(change)>=2)return index+"，ETF净申赎接近平衡。";
  if(!both(groups)&&both(etfs))return "部分产品的申赎在组内相互抵消。";
  return ""
 }
 const reversed=Number.isFinite(previous)&&!flat(previous)&&previous*n<0;
 const turn=reversed?"由昨日"+(n>0?"净流出":"净流入")+"转为"+dir:"录得"+dir;
 if(index&&Math.abs(change)>=1)return index+(change*n<0?"，ETF逆势":"，ETF同步")+(reversed?"转为":"")+dir+"。";
 if(extreme)return (reversed?"当日转为"+dir+"，":"")+"净申赎绝对金额超过此前20个交易日的单日水平。";
 if(reversed)return "ETF"+turn.replace("昨日","上一交易日")+"。";
 return ""
}
function replayCheck(){
 const fail=m=>{throw Error("Scenario "+m)};
 let count=0;
 const levels=[-1000,-10,-.001,0,.001,10,1000],moves=[null,-5,-2,-1,-.1,0,.1,1,2,5];
 for(const change of moves)for(const n of levels)for(const previous of levels)for(const rate of [null,-9,-3,-1,-.1,0,.1,1,3,9])for(const coverage of [89,90]){
   const market={flow1d:n,aum:10000,etfCount:100};
   const list=[{name:"测试",id:"hs300",kind:"broad",flow1d:n,aum:10000}];
   const view=brief(market,list,list,{count:coverage,net:rate,ratio:rate},{change,previous,extreme:false}).headline;
   if(view.includes("逆势")!==(Math.abs(change)>=1&&Math.abs(n)>=1&&change*n<0))fail("index");
   if(view.includes("同步")!==(Math.abs(change)>=1&&Math.abs(n)>=1&&change*n>0))fail("same index");
   if(view.includes("转为")!==(Math.abs(n)>=1&&Math.abs(previous)>=1&&previous*n<0))fail("turn");
   if(view.includes("方向一致")!==(Math.abs(n)>=1&&coverage>=90&&Math.abs(rate)>=.2&&n*rate>0))fail("order flow");
   if(/undefined|NaN|null|，。/.test(view))fail("invalid text");
   count++;
 }
 console.log("Regime matrix",count)
}
async function tradesFor(day,codes){
 const order=await readSnapshot("order_flow/"+day).catch(()=>null);
 const covered=new Set();let turnover=0,net=0;
 if(order?.tradeDate===day&&Array.isArray(order.etfs))for(const x of order.etfs){
  const {code,outerVolume:a,innerVolume:b,rawAmountYuan:v}=x;
  if(!codes.has(code)||![a,b,v].every(Number.isFinite)||a<0||b<0||a+b<=0||v<=0)continue;
  if(covered.has(code))return {count:0,missing:[...codes],net:null,ratio:null};
  covered.add(code);turnover+=v;net+=v*(a-b)/(a+b)
 }
 return {count:covered.size,missing:[...codes].filter(c=>!covered.has(c)),net:turnover?net/1e8:null,ratio:turnover?100*net/turnover:null};
}

async function replayHistory(){
 const audit={days:series.length,primary:0,quotes:0,detail:0,aggregateOnly:0,completeTrades:0,partialTrades:0,noTrades:0,missing:0};
 const regimes={};
 for(const [i,[day,net,,quote]] of series.entries()){
  if(quote)audit.quotes++;
  if(!Number.isFinite(net)){audit.missing++;continue}
  audit.primary++;
  const snap=day===end?latest:sessions.includes(day)?await readSnapshot("history/"+day):null;
  const ctx=marketContext(series,i,snap?.previousTradeDate);
  if(!snap?.universe?.length){audit.aggregateOnly++;continue}
  const meta=new Map((snap.groups||[]).map(g=>[g.id,g]));
  const buckets=new Map(),etfs=[];
  for(const e of snap.universe.filter(domestic)){
   const nav=e.nav||supplement[day+e.code];
   if(!(nav>0)||e.previousComparableShares==null)continue;
   const id=leaf(e)||"other_a_share_stock_etf",g=meta.get(id);
   const f=units({...e,nav},"previousComparableShares"),aum=e.shares*nav/1e8;
   etfs.push({name:e.name,code:e.code,flow1d:Number(f)/1e12,aum});
   if(!buckets.has(id))buckets.set(id,{id,name:g?.name||e.groupName||"其他",kind:g?.kind||e.kind||"other",aum:0,total:0n});
   const b=buckets.get(id);b.total+=f;b.aum+=aum
  }
  const groups=[...buckets.values()].map(b=>({id:b.id,name:b.name,kind:b.kind,aum:b.aum,flow1d:Number(b.total)/1e12}));
  const market={flow1d:net,aum:groups.reduce((v,g)=>v+g.aum,0),etfCount:etfs.length};
  if(Math.abs(net-groups.reduce((v,g)=>v+g.flow1d,0))>.000001)throw Error("Replay totals "+day);
  const aux=await tradesFor(day,new Set(etfs.map(e=>e.code)));
  const result=brief(market,groups,etfs,aux,ctx);
  if(/NaN|undefined|null/.test(JSON.stringify(result))||!result.headline.includes(net===0?"净额为零":net>0?"净流入":"净流出"))throw Error("Replay language "+day);
  audit.detail++;
  if(aux.net==null)audit.noTrades++;
  else if(aux.count<market.etfCount*.9)audit.partialTrades++;
  else {
    audit.completeTrades++;
    const k=Math.sign(net)+"/"+Math.sign(aux.net);
    regimes[k]=(regimes[k]||0)+1
  }
 }
 console.log("ARCHIVE",JSON.stringify(audit),JSON.stringify(regimes))
}
function brief(market,groups,etfs,auxiliary,ctx={}){
 if([...groups,...etfs].some(x=>!Number.isFinite(x.flow1d)))throw Error("Invalid component flow");
 if(!Number.isFinite(market.flow1d)||!market.etfCount||!groups.length||!etfs.length)throw Error("Incomplete primary data");
 const amount=n=>Math.abs(n)<.005?"不足0.01":Math.abs(n).toFixed(2);
 const dir=n=>n>0?"流入":"流出";
 const flow=n=>n===0?"净额为零":"净"+dir(n)+amount(n)+"亿元";
 const leaders=(rows,s,count=2)=>rows.filter(x=>s*x.flow1d>0).sort((a,b)=>s*(b.flow1d-a.flow1d)).slice(0,count);
 const rows=k=>groups.filter(g=>g.kind===k);
 const facts=(list,count=2)=>!list.length?"本类暂无可比产品。":[1,-1].map(s=>{
  
  const a=leaders(list,s,count);
  if(a.length){
    const ties=list.filter(x=>x.flow1d===a[0].flow1d);
    if(ties.length>count)return a[0].name+"等"+ties.length+(count===1?"只产品":"组")+"并列"+dir(s)+"首位，各"+amount(a[0].flow1d)+"亿";
  }
  return a.length?dir(s)+(count===1?"最多":"居前")+"："+a.map(x=>x.name+(s>0?"+":"−")+amount(x.flow1d)+"亿").join("、"):"无净"+dir(s)+(count===1?"产品":"组")
 }).join("；")+"。";

 const n=market.flow1d,t=auxiliary.net,rate=auxiliary.ratio;
 const enough=auxiliary.count>=market.etfCount*.9;
 const valid=auxiliary.count<=market.etfCount&&Number.isFinite(t)&&Number.isFinite(rate)&&auxiliary.count>0&&Math.abs(rate)<=100.000001&&Math.sign(t)===Math.sign(rate);
 const trade=!valid?"盘中数据暂缺":(enough?"":"已覆盖产品")+(t===0?"盘中主动买卖净额为零":"盘中主动"+(t>0?"买入":"卖出")+"净额"+(Math.abs(t)<.005?"":"约")+amount(t)+"亿元");
 const headline="A股ETF份额对应资金"+flow(n)+"；"+trade+"。";
 const quiet=(v,aum)=>Math.abs(v)<Math.max(.005,(aum||0)*.0001);
 const flat=quiet(n,market.aum);
 const buy=t>0,action=buy?"买入":"卖出",side=buy?"买盘":"卖盘";
 const strength=Math.abs(rate);
 let view="";
 if(!valid)view="仅根据份额变化判断资金流向。";
 else if(!enough)view="盘中数据覆盖不足，暂不判断买卖方向。";
 else if(strength<.2||Math.abs(t)<.005)view=(flat?"份额净申赎接近平衡，":"")+"盘中主动买卖基本均衡。";
 else {
  if(flat)view="份额净申赎接近平衡，盘中"+side+"占优";
  else if(n*t>0)view="净"+dir(n)+"与盘中"+side+"方向一致";
  else view="份额净"+dir(n)+"，盘中则以主动"+action+"为主";
  if(strength<2)view+="，盘中"+action+"力度相对有限";
  else if(strength>=5)view+="，盘中"+action+"力度较强";
  view+="。";
 }
 const sum=list=>Math.round(list.reduce((v,x)=>v+x.flow1d,0)*1e12)/1e12;
 view+=contextLine(ctx,market,groups,etfs);
 const ranked=groups.filter(x=>x.kind!=="other");
 const directions=(n<0?[-1,1]:[1,-1]).map(s=>{
  const pool=ranked.filter(x=>x.flow1d*s>0),top=leaders(pool,s).filter(x=>Math.abs(x.flow1d)>=.005);
  if(!top.length)return "";
  const equal=pool.filter(x=>x.flow1d===top[0].flow1d).length;
  if(equal>2)return top[0].name+"等"+equal+"组并列净"+dir(s)+"首位";
  if(top.length===2&&pool.filter(x=>x.flow1d===top[1].flow1d).length>1&&equal===1)top.pop();
  const concentrated=pool.length>1&&Math.abs(sum(top))>=Math.abs(sum(pool))*.5;
  const wide=top.every(x=>x.kind==="broad")&&Math.abs(sum(top))>=Math.abs(sum(pool.filter(x=>x.kind==="broad")))*.5;
  const names=top.map(x=>x.id==="growth"?"成长策略ETF":x.name).join("与");
  if(pool.length===1)return "仅"+names+"净"+dir(s);
  if(equal===2)return names+"并列净"+dir(s)+"首位";
  if(concentrated||wide)return (!concentrated?"宽基":"")+(s>0?"资金主要流向":"流出集中于")+names;
  return names+"净"+dir(s)+"居前"
 }).filter(Boolean);
 if(directions.length)view+=directions.join("，")+"。";
 else if(ranked.some(x=>x.flow1d))view+="各排名组净额均不足0.01亿元。";
 else if(ranked.length)view+="各排名组净额均为零。";
 else view+="当日仅有其他A股ETF可比。";
 const other=sum(rows("other"));
 if(ranked.length&&!flat&&n*other>0&&Math.abs(other)>=Math.abs(n)*.5)view+="单列的其他A股ETF"+flow(other)+"。";
 const dominant=leaders(etfs,Math.sign(n),1)[0];
 if(etfs.length>1&&!flat&&dominant&&Math.abs(dominant.flow1d)>=Math.abs(n)){
  const rest=Math.round((n-dominant.flow1d)*1e12)/1e12;
  view+="剔除"+dominant.name+"后，其余ETF合计"+flow(rest)+"。";
 }
 const basket=ids=>rows("broad").filter(x=>ids.includes(x.id));
 const bias=list=>{
   const net=sum(list),aum=list.reduce((v,x)=>v+(x.aum||0),0);
   return quiet(net,aum)?0:Math.sign(net)
 };
 const large=bias(basket(["hs300","sse50","csi_a50","csi_a500"]));
 const growth=bias(basket(["chinext","chinext50","star50","star100","dual_innovation50"]));
 const small=basket(["csi500","csi1000","csi2000","cni2000"]);
 const moves=[];
 if(large*growth>0)moves.push("大盘宽基与成长方向"+(large>0?"获增配":"遭净赎回"));
 else {
  if(large)moves.push("大盘宽基净"+dir(large));
  if(growth)moves.push("成长方向净"+dir(growth))
 }
 if(small.some(x=>bias([x])>0)&&small.some(x=>bias([x])<0))moves.push("中小盘内部有所分化");
 else if(bias(small))moves.push("中小盘宽基净"+dir(sum(small)));
 const sectors=rows("industry"),industry=bias(sectors);
 if(moves.length)view+=(moves.length>1?"整体呈现"+moves.join("、")+"的特征":moves[0])+(sectors.length?"，":"。");
 if(sectors.length)view+=industry?"行业主题资金整体"+(industry>0?"偏强":"偏弱")+"。":"行业主题净申赎接近平衡。";
 const broad=rows("broad"),counts=[1,-1,0].map(s=>broad.filter(x=>Math.sign(x.flow1d)===s).length);
 return {headline:headline+"\n—— "+view,facts:[counts[0]+"组流入、"+counts[1]+"组流出、"+counts[2]+"组持平。"+facts(broad),facts(rows("style")),facts(rows("industry")),facts(etfs,1)]}
}
function checkCommentary(){
 let count=0;
 const assert=(ok,msg)=>{if(!ok)throw Error("Daily commentary: "+msg)};
 for(const n of [-100,-.001,0,.001,100]){
  for(const rate of [null,-6,-5,-2,-1,-.2,-.01,0,.01,.2,1,2,5,6]){
   for(const coverage of [89,90,100]){
    const row={id:"hs300",name:"沪深300",kind:"broad",flow1d:n,aum:10000};
    const {headline}=brief({flow1d:n,aum:10000,etfCount:100},[row],[{...row,name:"示例ETF"}],{net:rate,ratio:rate,count:coverage});
    const view=headline.split("\n—— ")[1];
    assert(view&&!/NaN|undefined|null|，。/.test(headline),"empty");
    const comparable=coverage>=90&&rate!=null&&Math.abs(rate)>=.2&&Math.abs(n)>=1;
    assert(view.includes("方向一致")===(comparable&&n*rate>0),"agreement");
    assert(view.includes("盘中则")===(comparable&&n*rate<0),"divergence");
    assert(view.includes("力度较强")===(coverage>=90&&Math.abs(rate)>=5),"strength");
    assert(view.includes("力度相对有限")===(coverage>=90&&Math.abs(rate)>=.2&&Math.abs(rate)<2),"limited");
    assert(view.includes("覆盖不足")===(coverage<90&&rate!=null),"coverage");
    assert(headline.includes("盘中数据暂缺")===(rate==null),"missing trades");
    count++;
   }
  }
 }
 const sample=(values,products=values)=>{
   const list=values.map((flow1d,i)=>({flow1d,name:"组"+i,id:["hs300","star50","csi500","csi1000","sw_auto","sw_banks"][i],kind:i<4?"broad":"industry",aum:100}));
   return brief({flow1d:values.reduce((a,b)=>a+b,0),aum:600,etfCount:products.length},list,products.map((flow1d,i)=>({name:"产品"+i,flow1d})),{count:0,net:null,ratio:null}).headline
 };
 assert(sample([4,3,2,-1,-1,0]).includes("中小盘内部有所分化"),"small dispersion");
 assert(sample([4,3,2,-1,-1,0]).includes("行业主题资金整体偏弱"),"sector out");
 assert(sample([-4,-3,-2,1,1,0]).includes("行业主题资金整体偏强"),"sector in");
 assert(sample([4,3,0,0,0,0]).includes("大盘宽基与成长方向获增配"),"allocation");
 assert(sample([1,1,1,1,1,1]).includes("并列净流入首位"),"ties");
 assert(!sample([0,0,0,0,0,0]).includes("获增配"),"zero");
 assert(sample([10,-9]).includes("剔除产品0后，其余ETF合计净流出9.00亿元"),"reversal");
 assert(!sample([10,8,7,6,9,5]).includes("资金主要流向"),"dispersed");
 console.log("Daily commentary cases passed",count,"plus 8 structural checks")
}
function verifyStructure(){
 const ids=["hs300","chinext","csi500","csi1000","sw_auto","sw_banks","dividend","other_a_share_stock_etf"];
 const kinds=["broad","broad","broad","broad","industry","industry","style","other"];
 let cases=0;
 for(let code=0;code<3**ids.length;code++){
  const rows=ids.map((id,i)=>({id,kind:kinds[i],name:"样本"+i,aum:100,flow1d:(Math.floor(code/3**i)%3-1)*(i+1)}));
  const n=rows.reduce((s,r)=>s+r.flow1d,0);
  const out=brief({flow1d:n,aum:800,etfCount:8},rows,rows,{net:null,ratio:null,count:0});
  const view=out.headline.split("\n—— ")[1];
  const check=(v,msg)=>{if(!v)throw Error("Structure "+code+" "+msg)};
  check(view.includes("中小盘内部有所分化")===(rows[2].flow1d*rows[3].flow1d<0),"mixed small");
  const sector=rows[4].flow1d+rows[5].flow1d;
  check(view.includes("行业主题资金整体偏强")===(sector>0),"sector +");
  check(view.includes("行业主题资金整体偏弱")===(sector<0),"sector -");
  check(!view.includes("方向一致")&&!view.includes("盘中则"),"missing trade");
  check(!out.facts.slice(0,3).join("").includes("样本7"),"other ranked");
  check(!/NaN|null|undefined|，。|。。/.test(view),"render");
  cases++
 }
 console.log("Structure matrix",cases)
}
verifyStructure();
checkCommentary();
replayCheck();
async function report(){
 const {schemaVersion,status,sourceMode,tradeDate,previousTradeDate,windowStartDate,generatedAt,universeAudit}=latest;
 const meta=new Map(latest.groups.map(g=>[g.id,{...g}]));
 if(meta.has("comp_ai"))meta.get("comp_ai").name="人工智能与算力";
 if(meta.has("msci_a"))meta.get("msci_a").name="MSCI中国A股系列";
 const etfs=latest.etfs.filter(domestic).map(e=>{
  const g=meta.get(leaf(e))||meta.get("other_a_share_stock_etf");
  const {code,name,exchange,shares,nav,previousComparableShares,shares5dAgoComparable,shares20dAgoComparable}=e;
  return {code,name,exchange,shares,nav,previousComparableShares,shares5dAgoComparable,shares20dAgoComparable,groupId:g.id,groupName:g.name,kind:g.kind,aum:shares*nav/1e8,referencePriceType:"NAV",flow1d:Number(units(e,"previousComparableShares"))/1e12}
 }).sort((a,b)=>Math.abs(b.flow1d)-Math.abs(a.flow1d));
 const codes=new Set(etfs.map(e=>e.code)),market=summarize(etfs);
 if(codes.size!==etfs.length||market.flow1d!==flows.get(end))throw Error("Daily total mismatch "+market.flow1d+" vs "+flows.get(end));
 const bench=meta.get("hs300");
 if(!bench||!etfs.some(e=>e.groupId===bench.id&&e.code===bench.representative?.code))throw Error("Missing benchmark");
 const groups=(await Promise.all([...meta.values()].map(async g=>{
  const {id,name,kind,parent}=g,rows=etfs.filter(e=>e.groupId===id);
  if(!rows.length)return;
  const orig=rows.find(e=>e.code===g.representative?.code);
  const rep=orig||rows.reduce((a,b)=>a.aum>b.aum?a:b);
  const ret=orig&&Number.isFinite(g.return20d)?g.return20d:await proxy(rep,true);
  const relativeReturn20d=ret==null||!Number.isFinite(bench.return20d)?null:+(ret-bench.return20d).toFixed(2);
  const gross=rows.reduce((s,e)=>s+Math.abs(e.flow1d),0);
  const r={id,name,kind,parent,...summarize(rows),representative:{code:rep.code,name:rep.name},return20d:ret,relativeReturn20d,concentration1d:gross?100*Math.abs(rows[0].flow1d)/gross:null};
  return {...r,priceFlowState:state(r)}
 }))).filter(Boolean).sort((a,b)=>b.flow1d-a.flow1d);
 for(const p of ["1d","5d","20d"]){
  if(Math.abs(groups.reduce((n,g)=>n+g["flow"+p],0)-market["flow"+p])>1e-7||groups.reduce((n,g)=>n+g["etfCount"+p],0)!==market["etfCount"+p])throw Error("Group reconciliation "+p)
 }
 // Independently check the archived price proxies on the baseline release.
 if(end==="2026-12-18"){
   const queue=groups.slice(),diff=[];let checked=0;
   await Promise.all(Array.from({length:5},async()=>{
    while(queue.length){
     const g=queue.shift(),v=await proxy(etfs.find(x=>x.code===g.representative.code));
     if(v==null)continue;
     checked++;
     if(g.return20d==null||Math.abs(v-g.return20d)>.011)diff.push([g.id,g.representative.code,v,g.return20d])
    }
   }));
   console.log("PROXY CHECK",checked,JSON.stringify(diff))
 }
 console.log("Group prices",groups.filter(g=>["dividend","sw_auto","csi_a50"].includes(g.id)).map(g=>[g.representative.code,g.return20d].join("=")).join(","));
 const auxiliary=await tradesFor(end,codes);
 const conclusion=brief(market,groups,etfs,auxiliary,marketContext(series,series.length-1,previousTradeDate));
 const pending=latest.universe.filter(x=>domestic(x)&&!codes.has(x.code)).map(x=>x.code);
 const methodology={classification:"按基金代码与名称映射，每只只计入一个观察组。行业组剔除已单列主题，其他A股组不参与排行。风格判断按以下代表组合计净额划分。大盘看沪深300、上证50、中证A50与A500，成长看创业板指、创业板50、科创50、科创100与双创50，中小盘看中证500、1000、2000与国证2000。市场和各风格、行业主题的净额绝对值不足对应规模的0.01%或不足0.005亿元时视为接近平衡。",flow:"日净申赎按调整后份额增减乘当日单位净值折算。5日、20日按可比端点份额差乘期末净值，不等于逐日金额之和。盘中净额按各只成交额乘（外盘−内盘）÷（外盘＋内盘）后加总，无法识别投资者身份。盘中覆盖不足90%时不比较方向。净额占覆盖成交额的绝对比例低于0.2%或绝对净额不足0.005亿元视为基本均衡，其他情况低于2%称力度有限，达到5%称力度较强。前两组占参与排名组同侧净额至少50%称集中，仅宽基范围达到时标明宽基。上证指数按收盘涨跌幅与ETF净额比较，涨跌达到1%时提示同向或逆势。方向转换按前一交易日与本日净额判断，均须超过平衡区间。以上为本站描述规则。",return:"以组内代表ETF的20日价格涨跌幅减去"+bench.representative.code+"的同期涨跌幅，单位为百分点，不含分红再投资。",coordinates:"纵轴为5日端点金额除以5日前可比份额按本日净值折算的规模。缺少可比数据不进坐标图。",scope:"仅统计有可比份额和当日净值的A股股票ETF，剔除跨境及沪深港混合产品。"+(pending.length?"未计入（份额或净值缺失） "+pending.join("、")+"。":"")+(auxiliary.missing.length?"内外盘另缺 "+auxiliary.missing.slice(0,8).join("、")+(auxiliary.missing.length>8?"等":"")+"。":"")};
 const quality={completeUniverseCount:latest.universe.length,officialSessions:latest.quality.officialSessions,industryEtfCount:etfs.filter(x=>x.kind==="industry").length};
 console.log("RECONCILED",market.flow1d,market.flow5d,market.flow20d,codes.size,auxiliary.count,groups.length,groups.filter(x=>x.return20d==null).map(x=>x.name).join(","),conclusion.headline.replace("\n"," "));
 return {schemaVersion,status,sourceMode,tradeDate,previousTradeDate,windowStartDate,generatedAt,universeAudit,market,groups,etfs,auxiliary,conclusion,methodology,quality}
}
for(const r of august) flows.set(r.date,Number(BigInt(r.sse)+BigInt(r.szse))/1e12);
// Enumerate archives independently so a missing publication cannot erase earlier days.
const historyNames=await readdir(new URL("../site/data/history/",import.meta.url));
const sessions=historyNames.filter(x=>/^\d{4}-\d{2}-\d{2}\.json$/.test(x)).map(x=>x.slice(0,10))
  .filter(d=>d>="2026-08-14"&&d<end).sort();
for(const day of [...sessions,end]){
  const snap=day===end?latest:await readSnapshot("history/"+day);
  const legacy=snap.schemaVersion===5 && snap.market?.name==="A股股票ETF统计范围";
  const valid=snap.tradeDate===day && snap.status==="verified" && snap.sourceMode==="REAL" &&
    (legacy||snap.market?.name==="A股股票ETF") && Number.isFinite(snap.market.flow1d);
  flows.set(day,valid?historical(snap):null);
  const prev=snap.previousTradeDate;
  if(valid&&prev>=START&&prev<day&&!flows.has(prev)){
    const value=prev==="2026-12-11"&&flows.has("2026-12-10")?
      dec11Flow(await readSnapshot("history/2026-12-10"),snap):null;
    flows.set(prev,value);
  }
}
const series=[...flows].filter(([d])=>d>=START&&d<=end).sort(([a],[b])=>a.localeCompare(b));
if(series[0]?.[0]!==START||series.at(-1)?.[0]!==end)throw Error("Invalid ETF chart dates");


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
for(const row of series){
 row[2]=missingNav.get(row[0])||null;
 row[3]=quotes.get(row[0])||null;
}
await replayHistory();
await writeFile(new URL("data/report.json",out),JSON.stringify(await report()));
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
    const total=valid.reduce((sum,r)=>sum+r[1],0);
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
      out.textContent=(locked?"已锁定 · ":"")+value+(e?.length?"（剔除"+e.length+"只缺净值）":"");
      out.title=e?.join("、")||"";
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
      {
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

function clean(page){
 return page.replace('data/latest.json','data/report.json')
 .replace(/const visibleHeadline=[\s\S]*?const pct=/,`const visibleHeadline=data=>data.conclusion.headline;
  const money=n=>n==null?"—":n===0?"0.00亿":(n>0?"+":"−")+(Math.abs(n)<.005?"<0.01":Math.abs(n).toFixed(2))+"亿";
  const pct=`)
 .replace('n>0.05?"up":n<-0.05','n>0?"up":n<0')
 .replace('ETF份额净申赎—机构主导（一级市场）<br>ETF盘中净额—全体投资者（二级市场）','一级市场 · 份额变化按净值折算<br>二级市场 · 内外盘估算（覆盖${data.auxiliary.count}/${data.market.etfCount}只）')
 .replace('观察是否连续','同口径可比 ${data.market.etfCount5d} 只').replace('观察中期方向','同口径可比 ${data.market.etfCount20d} 只')
 .replace('本期统计${data.market.etfCount}只','本期${data.market.etfCount}只 · 持平${data.market.unchangedEtfCount1d}只')
 .replace('用于观察持续性','均按期末净值折算，不代表连续流入或流出')
 .replaceAll('>5日<','>5日端点<').replaceAll('>20日<','>20日端点<')
 .replace('"5d":"近5日","20d":"近20日"','"5d":"5日端点","20d":"20日端点"')
 .replace('${groupTag(r)} · ${r.priceFlowState}','${groupTag(r)}')
 .replaceAll('ranking(data.groups,','ranking(data.groups.filter(r=>r.kind!=="other"),')
 .replaceAll('[...data.groups].sort','data.groups.filter(r=>r.kind!=="other").sort')
 .replace('r=>r.priceFlowState===state','r=>r.kind!=="other"&&r.priceFlowState===state')
 .replace('20日相对沪深300收益 →','相对沪深300ETF（百分点）→')
 .replace('占5日前规模','期末净值折算').replace('近20日价格 × 近5日资金','20日价格 × 5日端点')
 .replaceAll('相对沪深300表现','相对沪深300ETF表现').replaceAll('跑赢沪深300，','跑赢沪深300ETF，').replaceAll('跑输沪深300，','跑输沪深300ETF，')
 .replaceAll('近5日资金','5日端点资金').replaceAll('5日净流','5日端点净流')
 .replaceAll('5日份额增加','5日端点净额为正').replaceAll('5日份额减少','5日端点净额为负')
 .replaceAll('${pct(r.relativeReturn20d)}','${pct(r.relativeReturn20d).replace("%","个百分点")}')
 .replace(/<dt>更新时间[\s\S]*?<dt>分类口径/,'<dt>统计范围</dt><dd>交易所名单 ${data.quality.completeUniverseCount} 只，进入当日申赎分析 ${data.market.etfCount} 只，盘中覆盖 ${data.auxiliary.count} 只。</dd><dt>分类口径>')
 .replace('<dt>统计范围</dt><dd>${esc','<dt>缺失处理</dt><dd>${esc')
 .replaceAll('北京时间22:30起持续检查','按计划检查').replace('东方财富、新浪公开行情','东方财富、同花顺、新浪及腾讯公开行情')
 .replace('1日净申赎估算','1日净申赎折算')
 .replace(/当日最大单只产品贡献[\s\S]*?<\/p>/,'${r.concentration1d==null?"当日无净变化。":"最大单只占全组绝对变化之和 "+r.concentration1d.toFixed(1)+"%。"}</p>')
 .replace(/成交均价只作为Wind[\s\S]*?；收益代理为/,'组内产品互斥归类。收益代理为')
 .replace('每只ETF按主要暴露行业归入唯一观察组','行业与主题互斥分组')
}
function chart(rows,title){
 const bins=[[],[],[],[],[],[],[]];
 for(const r of rows){
  const x=r.relativeReturn20d,y=flowRate(r);
  const slot=![x,y].every(Number.isFinite)?6:y===0?5:x===0?4:(y>0?0:2)+(x>0?1:0);
  bins[slot].push(r)
 }
 const [a,b,c,d]=bins.map(list=>list.length);
 const tilt=b>=2*a&&d>=2*c&&b+d>=12?"more-right":a>=2*b&&c>=2*d&&a+c>=12?"more-left":"";
 const labels=["跑输 · 流入","跑赢 · 流入","跑输 · 流出","跑赢 · 流出","与基准持平","资金持平","暂无可比数据"];
 const metric=v=>!Number.isFinite(v)?"—":!v?"0.00%":Math.abs(v)<.005?(v>0?"<0.01%":"−<0.01%"):pct(v);
 const cell=r=>{
  const x=r.relativeReturn20d,y=flowRate(r);
  const tip=esc(`${r.name}｜20日相对收益 ${Number.isFinite(x)?x.toFixed(2)+" 个百分点":"—"}｜5日资金变化率 ${metric(y)}｜5日端点 ${money(r.flow5d)}`);
  return `<button type="button" data-id="${esc(r.id)}" class="fund-slot" title="${tip}" aria-label="${tip}"><b>${esc(r.name)}</b><span class="${tone(y)}">${esc(metric(y))}</span></button>`
 };
 const box=(items,i)=>{
  if(i>=4&&!items.length)return "";
  items.sort((a,b)=>Math.abs(flowRate(b)??0)-Math.abs(flowRate(a)??0)||Math.abs(b.flow5d??0)-Math.abs(a.flow5d??0));
  return `<section class="fund-box ${i<2?"cash-in":i<4?"cash-out":"cash-even"}"><div class="fund-label"><strong>${labels[i]}</strong><span>${items.length}组</span></div><div class="fund-tiles">${items.map(cell).join("")||'<span class="fund-empty">暂无</span>'}</div></section>`
 };
 return `<article class="panel chart-card fund-matrix"><div class="section-head"><div><span>PRICE × FLOW</span><h2>${esc(title)}</h2><p>20日表现对比沪深300ETF · 格内为5日资金变化率</p></div></div><div class="fund-board ${tilt}">${bins.map(box).join("")}</div></article>`
}
page=clean(page).replace("系统自按计划检查","系统按计划检查");
const from=page.indexOf("  function bubbleDiameter("),to=page.indexOf("  function summaryCard(");
if(from<0||to<=from)throw Error("Missing chart section");
page=page.slice(0,from)+chart.toString()+"\n"+page.slice(to);
page=page.replace("requestAnimationFrame(layoutBubbleLabels);","").replace('addEventListener("resize",()=>requestAnimationFrame(layoutBubbleLabels));',"");

await writeFile(new URL("index.html", out), page, "utf8");
await writeFile(new URL("styles.css", out), css+flowCss+`
#maps{scroll-margin-top:65px;grid-template-columns:repeat(2,minmax(0,1fr));align-items:start}
#maps .fund-matrix{container-type:inline-size;min-width:0}
#maps .section-head p{font-size:13px;line-height:1.55;color:#58636c;margin:5px 0 0}
.fund-board{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}
.fund-box{--stripe:#8a929a;--wash:#f4f5f6;--accent:#505b66;background:var(--wash);border-top:3px solid var(--stripe);padding:0 9px 9px;min-width:0}
.cash-in{--stripe:#b23949;--wash:#fbf1f2;--accent:#922433}
.cash-out{--stripe:#307b63;--wash:#edf6f2;--accent:#1f644f}
.cash-even{grid-column:1/-1;display:grid;grid-template-columns:max-content 1fr;align-items:center;gap:12px;border-top:0;padding:7px 9px}
.fund-label{display:flex;align-items:center;justify-content:space-between;gap:6px;padding:10px 1px;color:var(--accent);font-size:15px;line-height:1.3}
.fund-label span{font-size:12px;font-weight:500}
.fund-tiles{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px;align-content:start}
.cash-even .fund-tiles{grid-template-columns:repeat(auto-fill,minmax(min(100%,108px),1fr))}
.fund-slot{min-width:0;cursor:pointer;background:#fff;border:1px solid #17222b1c;border-radius:4px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;line-height:1.3;padding:7px 2px;color:#212a32;text-align:center;font-size:14px;overflow-wrap:anywhere}
.fund-slot span{font-size:13px;font-weight:650;letter-spacing:-.02em;font-variant-numeric:tabular-nums}
.fund-slot:hover,.fund-slot:focus-visible{border-color:var(--accent);outline:1px solid var(--accent)}
.fund-empty{grid-column:1/-1;color:#69757a;text-align:center;padding:10px;font-size:13px}
@media(max-width:1199px){#maps{grid-template-columns:minmax(0,1fr)}}
@container (min-width:810px){.fund-tiles:not(.cash-even .fund-tiles){grid-template-columns:repeat(4,minmax(0,1fr))}.fund-slot{font-size:15px}.fund-slot span{font-size:14px}}
@container (max-width:609px){.fund-tiles{grid-template-columns:repeat(2,minmax(0,1fr))}.fund-box{padding:0 5px 5px}.cash-even{padding:5px;display:block}.fund-board{gap:6px}.fund-label{font-size:14px;padding:7px 1px}}
@container (max-width:414px){.fund-tiles,.cash-even .fund-tiles{grid-template-columns:minmax(0,1fr);gap:3px}.fund-slot{flex-direction:row;justify-content:space-between;padding:7px 4px;font-size:12px;gap:2px;text-align:left}.fund-slot span{flex:none;font-size:11.5px}.fund-label{font-size:13px}.fund-label span{font-size:11px}.cash-even .fund-tiles{grid-template-columns:repeat(2,minmax(0,1fr))}#maps .section-head p{font-size:12px}}
.exporting #maps{grid-template-columns:minmax(0,1fr);gap:2px}
.exporting .fund-box:not(.cash-even) .fund-tiles{grid-template-columns:repeat(4,minmax(0,1fr))}
.exporting .fund-slot{font-size:15px;line-height:1.2;padding:5px 2px;gap:2px;flex-direction:column;justify-content:center;text-align:center}
.exporting .fund-slot span{font-size:14px}
.exporting .fund-label{font-size:17px}
@container (min-width:610px){
 .fund-board.more-right{grid-template-columns:1fr 2fr}
 .fund-board.more-left{grid-template-columns:2fr 1fr}
 .more-right .fund-box:nth-child(odd):not(.cash-even) .fund-tiles,.more-left .fund-box:nth-child(even):not(.cash-even) .fund-tiles{grid-template-columns:repeat(2,minmax(0,1fr))}
 .more-right .fund-box:nth-child(even):not(.cash-even) .fund-tiles,.more-left .fund-box:nth-child(odd):not(.cash-even) .fund-tiles{grid-template-columns:repeat(4,minmax(0,1fr))}
}
@container (min-width:810px){
 .more-right .fund-box:nth-child(even):not(.cash-even) .fund-tiles,.more-left .fund-box:nth-child(odd):not(.cash-even) .fund-tiles{grid-template-columns:repeat(5,minmax(0,1fr))}
}
@container (max-width:510px){
 .fund-board .fund-box:not(.cash-even) .fund-tiles{grid-template-columns:minmax(0,1fr)}
 .fund-board .fund-slot{display:flex;flex-direction:row;justify-content:space-between;padding:8px 4px;gap:3px;min-height:36px;font-size:13px}
 .fund-board .fund-slot span{font-size:12px;flex-shrink:0}
 .fund-slot b{min-width:0;text-align:left}
}
.fund-slot b{text-wrap:balance}
.market-strip strong,.summary-card strong{overflow-wrap:anywhere}
`, "utf8");
await writeFile(new URL("html-to-image.js", out), htmlToImage, "utf8");
await cp(new URL("../site/favicon.svg", import.meta.url), new URL("favicon.svg", out));
await writeFile(new URL(".nojekyll", out), "", "utf8");

console.log(`Static site bundle created at ${out.pathname}`);
