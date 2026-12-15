"""Local model research service. No customer records or account access."""
import csv, hashlib, json, math, threading, time
from pathlib import Path
from collections import defaultdict
from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field
from typing import Literal

here = Path(__file__).resolve().parent
blob = (here.parent/'lib/assets/models.json').read_bytes()
version = hashlib.sha256(blob).hexdigest()[:12]
models = json.loads(blob)
examples = json.loads((here/'examples.json').read_text())
app = FastAPI(title='Credit Lab • Research API', version=version)
stats = defaultdict(lambda: dict(count=0, total_ms=0., sum_probability=0., max_residual=0.))
lock = threading.Lock()
aliases = dict(credit_annuity='annuity_income',delay_change='util_change',
               band_change='util_change',delay_sd='util_change')

def distribution(key, variant, x):
    spec = models[key]
    model = spec[variant]
    fields = spec['fields']
    row = dict(zip(fields, x, strict=True))
    if variant == 'candidate':
        x = [math.nan if row.get(aliases.get(f,f)+'_na') == 1 else row[f] for f in fields]
    raw = model['bias'].copy()
    for level in model['trees']:
        for j, tree in enumerate(level):
            node = tree[0]
            while isinstance(node,list):
                index, cut, left, right, missing = node
                a = x[index]
                go_left = missing if math.isnan(a) else a <= cut
                node = tree[left if go_left else right]
            raw[j] += node
    if len(raw)==1:
        p=1/(1+math.exp(-raw[0]/model['T']))
        return [1-p,p]
    weights = [math.exp(v-max(raw)) for v in raw]
    p = [max(1e-10,v/sum(weights))**(1/model['T']) for v in weights]
    if x[0]==0: p[0]=0
    if x[0]==2: p[2]=0
    return [v/sum(p) for v in p]

def probability(key,variant,x):
    return distribution(key,variant,x)[-1]

@app.post('/internal/inference/{key}')
def inference(key:str, x:list[float]):
    if key not in models or len(x)!=len(models[key]['fields']) or not all(map(math.isfinite,x)):
        raise HTTPException(422,'Invalid input')
    return {v:distribution(key,v,x) for v in ('original','candidate')}

def shapley(key, variant, x, ref):
    """Exact grouped SHAP with a single explicit reference, in probability units."""
    spec = models[key]
    groups = spec['groups']
    bits = {f:1<<i for i,cols in enumerate(groups.values()) for f in cols}
    n = len(groups)
    values = [probability(key,variant,[a if mask & bits[f] else b
              for f,a,b in zip(spec['fields'],x,ref,strict=True)]) for mask in range(1<<n)]
    parts = {}
    for i,name in enumerate(groups):
        bit=1<<i
        parts[name]=sum((values[m|bit]-values[m])/(n*math.comb(n-1,m.bit_count()))
                        for m in range(1<<n) if not m&bit)
    return dict(estimate=values[-1],reference=values[0],contributions=parts,
                residual=values[-1]-values[0]-sum(parts.values()))

class Query(BaseModel):
    model_config=ConfigDict(extra='forbid',allow_inf_nan=False,strict=True)
    variant: Literal['original','candidate']='candidate'
    features: dict[str,float]=Field(max_length=50)

@app.get('/api/models')
def catalog():
    return {k:dict(title=e['title'],target=e['target'],features=dict(zip(models[k]['fields'],e['x'])),
                   reference=dict(zip(models[k]['fields'],e['r']))) for k,e in examples.items()}

@app.post('/api/predict/{key}')
def predict(key:str, q:Query):
    if key not in models: raise HTTPException(404,'Unknown model')
    fields=models[key]['fields']
    if set(fields)!=set(q.features): raise HTTPException(422,'Use the exact model feature names')
    for f,a in q.features.items():
        if abs(a)>1e8 or (f.endswith('_na') and a not in (0,1)) or (f=='band' and a not in (0,1,2)):
            raise HTTPException(422,'Invalid feature value for '+f)
    t=time.perf_counter()
    result=shapley(key,q.variant,[q.features[f] for f in fields],examples[key]['r'])
    elapsed=(time.perf_counter()-t)*1000
    with lock:
        s=stats[key+'/'+q.variant]
        s['count']+=1
        s['sum_probability']+=result['estimate']
        s['total_ms']+=elapsed
        s['max_residual']=max(abs(result['residual']),s['max_residual'])
    return dict(**result,target=examples[key]['target'],ms=elapsed,version=version)

@app.get('/api/metrics')
def metrics():
    with lock:
        return dict(version=version,series={k:dict(count=s['count'],mean_ms=s['total_ms']/s['count'],
            mean_probability=s['sum_probability']/s['count'],max_residual=s['max_residual']) for k,s in stats.items()})

@app.get('/api/comparison')
def comparison():
    rows=[]
    for path in ['M05/results/validation_best.csv','M06/results/validation.csv']:
        with (here.parent/'research'/path).open() as f:
            for d in csv.DictReader(f):
                rows.append(dict(model=d['model'],task=d.get('key','score'),features=d.get('features',d.get('inputs')),
                                 f1=float(d.get('macro_f1') or d['f1']),auc=float(d['auc']),loss=float(d['loss'])))
    return rows

if (here/'web/dist').is_dir():
    app.mount('/',StaticFiles(directory=here/'web/dist',html=True))
