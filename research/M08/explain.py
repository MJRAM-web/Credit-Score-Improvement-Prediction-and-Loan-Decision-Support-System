"""Grouped interventional Shapley values on final probabilities."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent.parent/"M07"))
from optimise import plans,load,digest,features,predict,normalize,old,out,read
import numpy as np,pandas as pd,joblib,json,sys,math
from pathlib import Path
from sklearn.metrics import log_loss
from functools import lru_cache
root=Path(__file__).resolve().parent
(root/'results').mkdir(exist_ok=True)
groups={
'score':{'Current category':'band','Recent history':'band_change delay delay_change delay_sd ontime_share observed_periods util_change util_2m_pp','Payment record':'late_count min_yes min_other','Card utilisation':'util_pct','Debt and instalments':'debt_income emi_salary','Credit experience':'history_months loans enquiries mix_bad mix_good mix_unknown'},
'home':{'Loan amounts and ratios':'credit_income annuity_income credit_annuity credit_log income_log price_log_na','Employment duration':'employment_years','Contract type':'revolving','Bureau enquiries':'bureau_year','External scores':'external_2 external_3'},
'card':{'Repayment status':'recent_status high_status_3 high_status_6 worst_status recent_shift','Statement balances':'bill_limit bill_change bill_spread','Payment amounts':'paid_limit mean_paid_limit zero_payment_share','Credit limit':'limit_log'}}
def partition(k):
    fields=plans[k]['fields']
    g={n:[f for f in fields if f in s.split() or f.removesuffix('_na') in s.split()] for n,s in groups[plans[k]['task']].items()}
    assert sorted(sum(g.values(),[]))==sorted(fields)
    return {n:v for n,v in g.items() if v}
@lru_cache(None)
def get(k,v):
    if v=='original':return [(joblib.load(old/(k+'.joblib')),1)],1,plans[k]['threshold']
    if v!='candidate':raise ValueError(v)
    f=out/(k+'.json')
    assert digest(f)==load(out/'lock.json')[k]
    cfg=load(f)
    return joblib.load(out/(k+'.joblib')),cfg['T'],cfg['t']
def prob(k,v,x):
    models,T,_=get(k,v)
    z=x[plans[k]['fields']]
    if v=='candidate':z=features(z,plans[k]['fields'])
    return normalize(predict(models,z)**(1/T))
def explain(k,v,x,ref):
    g=partition(k)
    fields=plans[k]['fields']
    x=x[fields].reset_index(drop=True)
    ref=ref[fields].reset_index(drop=True)
    for z in (x,ref):
        if not len(z) or not np.isfinite(z.to_numpy(float)).all():raise ValueError('Invalid numeric features')
        for f in fields:
            if f.endswith('_na') or f=='revolving':
                if not z[f].isin([0,1]).all():raise ValueError(f)
        if k=='score' and not z.band.isin([0,1,2]).all():raise ValueError('band')
    n=len(g)
    ids=[next(i for i,a in enumerate(g.values()) if f in a) for f in fields]
    masks=((np.arange(2**n)[:,None]>>ids)&1).astype(bool)
    mix=np.where(masks[None,:,None,:],x.values[:,None,None,:],ref.values[None,None,:,:])
    p=prob(k,v,pd.DataFrame(mix.reshape(-1,len(fields)),columns=fields))
    values=p.reshape(len(x),2**n,len(ref),-1).mean(2)
    phi=np.zeros((len(x),n,p.shape[1]))
    for i in range(n):
        for s in range(2**n):
            if not s&(1<<i):
                phi[:,i]+=(values[:,s|(1<<i)]-values[:,s])/(n*math.comb(n-1,s.bit_count()))
    y=prob(k,v,x)
    err=np.abs(values[:,0]+phi.sum(1)-y)
    assert err.max()<1e-10 and np.abs(phi.sum(2)).max()<1e-10
    assert np.allclose(values[:,0],prob(k,v,ref).mean(0))
    return [dict(base=a.tolist(),parts=b.tolist(),p=c.tolist(),error=float(e.max())) for a,b,c,e in zip(values[:,0],phi,y,err)]
def study(k):
    task=plans[k]['task']
    train=read(task+'_fit')
    ref=train.sample(n=64,random_state=815)
    d=read(task+'_holdout')
    ev=d.sample(n=min(len(d),3000),random_state=816)
    y=d.y.values+int(k=='score')
    p=prob(k,'original',d)
    if k=='score':
        subsets={'Observed decline':y==0,'Observed stable':y==1,'Observed improvement':y==2,
                 'Missed improvement':(y==2)&(p.argmax(1)!=2),'False improvement':(y!=2)&(p.argmax(1)==2)}
    else:
        pos=p[:,1]>=plans[k]['threshold']
        subsets={'True positive':pos&(y==1),'True negative':~pos&(y==0),'False positive':pos&(y==0),'False negative':~pos&(y==1)}
    ids=[np.flatnonzero(a)[0] for a in subsets.values()]
    if k!='score':
        ids.append(np.argmin(abs(p[:,1]-plans[k]['threshold'])))
        subsets['Near cutoff']=None
    else:
        ids[0],ids[1],ids[2]=[np.flatnonzero((y==j)&(p.argmax(1)==j))[0] for j in range(3)]
    result=dict(groups=partition(k),cases=list(subsets),actual=y[ids].tolist(),n=len(ev))
    for v in ['original','candidate']:
        rng=np.random.default_rng(815)
        loss=lambda a:log_loss(ev.y,prob(k,v,a))
        base=loss(ev)
        changes=[]
        for cols in partition(k).values():
            runs=[]
            for _ in range(7):
                z=ev.copy()
                z[cols]=ev[cols].values[rng.permutation(len(ev))]
                runs.append(float(loss(z)-base))
            changes.append(runs)
        local=explain(k,v,d.iloc[ids],ref)
        result[v]=dict(loss=base,importance=changes,local=local,t=get(k,v)[2])
        print(k,v,list(partition(k))[np.argmax(np.mean(changes,axis=1))],max(j['error'] for j in local),flush=True)
    (root/'results'/f'{k}.json').write_text(json.dumps(result,indent=2,allow_nan=False))
if __name__=='__main__':
    from multiprocessing import Pool
    with Pool(3) as pool:pool.map(study,list(plans))
