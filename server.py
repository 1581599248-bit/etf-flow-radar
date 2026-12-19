import threading,time,logging,copy
from contextlib import asynccontextmanager
from fastapi import FastAPI,HTTPException
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import create_engine,text
from build import *
from live import spots,chain,months
from cff import cff_month
from research import series
from engine import R
log=logging.getLogger('uvicorn.error')
db=create_engine((os.getenv('DATABASE_URL') or 'sqlite:///cache/radar.db').replace('postgres://','postgresql://'),pool_pre_ping=True)
with db.begin() as con:
 con.execute(text('CREATE TABLE IF NOT EXISTS radar (id varchar(32) PRIMARY KEY, payload text NOT NULL)'))
def load(key):
 with db.connect() as con:return con.execute(text('SELECT payload FROM radar WHERE id=:key'),dict(key=key)).scalar()
def put(key,obj):
 with db.begin() as con:con.execute(text('INSERT INTO radar(id,payload) VALUES(:key,:s) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload'),dict(key=key,s=compress(obj)))
data=unpack(Path('seed.b64').read_text())
previous=load('daily')
if previous:
 old=unpack(previous)
 for a in ['prices','history']:
  for k,v in old[a].items():data[a][k].update({d:o for d,o in v.items() if d not in data[a][k] or d>=max(data[a][k])})
 for p,v in old['snap'].items():
  if v['date']>data['snap'][p]['date']:data['snap'][p]=v
state={'time':None,'error':None,'spot':{},'options':{},'db':db.dialect.name,'rate':R}
def calculate(a):return {p:series(a['prices'][k],a['history'][p]) for p,k in under.items()}
curves=calculate(data)
def refresh():
 global data,curves
 a=copy.deepcopy(data)
 for k in markets:
  try:
   prices(k)
   px=read(ROOT/k)
   for d,row in px.items():
    if d<str(now().date()) or now().hour>=15:a['prices'][k][d]=row[:2]
  except Exception:log.exception('price %s',k)
 dates=set(a['prices']['sh000016']);last=max(dates)
 save(ROOT/'sh000016',a['prices']['sh000016'])
 need=sorted((d for d in dates if d>=max(data['history']['IO'])),reverse=True)
 for m in sorted({d[:7] for d in need},reverse=True):
  if any(d.startswith(m) and d not in a['history']['IO'] for d in need):cff_month(m)
 for d in sorted(dates,reverse=True)[:45]:
  for ex,p in [('sh','510050'),('sz','159915')]:
   if d not in a['history'][p] or d==last:
    daily((ex,d))
    for u,v in read(ROOT/(ex+d)).items():a['history'][u][d]=[v,a['history'][u].get(d,[[],{}])[1]]
  if (ROOT/('cf'+d+'.gz')).exists():
   for p,(r,obj) in cffdata(d,a['prices'],dates).items():
    a['history'][p][d]=[r,obj['metrics']]
    if d==last:a['snap'][p]=obj
 if any(a['snap'][p]['date']<last for p in under if p.isdigit()):
  live_options(True)
  for p,z in state['options'].items():
   if p.isdigit() and z['date']==last and last in a['history'][p]:
    a['snap'][p]=z;a['history'][p][last][1]=z['metrics']
 result=calculate(a);put('daily',a);curves=result;data=a
def live_options(full=False):
 s=spots();state['spot']=s
 jobs=[(p,m) for p in under for m in months(p,now().date())[:(7 if full else 3)]]
 with cf.ThreadPoolExecutor(5) as e:list(e.map(chain,jobs))
 out={}
 for p,k in under.items():
  if k not in s or s[k][1]!=str(now().date()):continue
  if p.isdigit():
   if p not in s:continue
   z=etfdata(p,s)
  else:
   raw=[r for a in ROOT.glob('chain'+p+'*') if time.time()-a.stat().st_mtime<120 for r in read(a)]
   z=features(s[k][0],s[k][1],raw,False)
  if z['rows']:out[p]=z
 state['options']=out
 if out:put('snap-'+str(now().date()),out)
def active():
 n=now()
 return n.weekday()<5 and ('09:25'<=n.strftime('%H:%M')<='11:31' or '13:00'<=n.strftime('%H:%M')<='15:02')
def runner():
 last=None;tick=0
 while True:
  try:
   if active():
    if tick%6==0:live_options(tick%60==0)
    else:state['spot']=spots()
    tick+=1
   else:
    stamp=now().strftime('%Y-%m-%d %H')
    if last!=stamp:
     state['spot']=spots()
     if last==None or now().hour in (8,15,16,17,19,21):refresh()
     last=stamp
   state.update(time=now().isoformat(timespec='seconds'),error=None)
  except Exception as e:
   state['error']=type(e).__name__;log.exception('refresh failed');time.sleep(35)
  time.sleep(5 if active() else 40)
@asynccontextmanager
async def lifespan(app):
 if os.getenv('COLLECT','1')=='1':threading.Thread(target=runner,daemon=True).start()
 yield
app=FastAPI(lifespan=lifespan,docs_url=None,redoc_url=None)
app.add_middleware(GZipMiddleware,minimum_size=1000)
@app.get('/health')
def health():return {'ok':True,'instruments':len(curves),'through':{p:max(t) for p,t in data['history'].items()}}
@app.get('/api/market')
def market():
 return {'markets':markets,'series':curves}
@app.get('/api/status')
def status():
 return {**{k:v for k,v in state.items() if k!='options'},'clock':now().isoformat(timespec='seconds'),'active':active(),'available':list(state['options'])}
@app.get('/api/chain/{p}')
def snapshot(p:str,d:str='',intraday:bool=False):
 if p not in under:raise HTTPException(404)
 if intraday and active() and p in state['options']:return state['options'][p]
 z=data['snap'][p]
 if not d or z['date']==d:return z
 if d not in data['history'][p]:return {}
 val=load('snap-'+d)
 if val:return unpack(val).get(p,{})
 if not p.isdigit() and (ROOT/('cf'+d+'.gz')).exists():return cffdata(d,data['prices'],set(data['prices']['sh000016']))[p][1]
 return {}
app.mount('/',StaticFiles(directory='dist',html=True))
