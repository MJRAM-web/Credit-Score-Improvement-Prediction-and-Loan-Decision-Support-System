"""Run from the kit with python optimise.py ../M04/tables."""
import os
for var in ('OMP_NUM_THREADS','OPENBLAS_NUM_THREADS','MKL_NUM_THREADS'):os.environ[var]='1'
import sys,json,hashlib,joblib
from pathlib import Path
import numpy as np,pandas as pd
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.model_selection import StratifiedGroupKFold,GroupShuffleSplit
from sklearn.metrics import (log_loss,average_precision_score,roc_auc_score,precision_recall_curve,
                             confusion_matrix,precision_recall_fscore_support)
root=Path(__file__).resolve().parent
out=root/'results'
out.mkdir(exist_ok=True)
old=root/'baseline'
load=lambda f:json.loads(f.read_text())
def save(f,data):
    f.write_text(json.dumps(data,indent=2,allow_nan=False,default=lambda v:v.item()))
hashes=load(root/'checks.json')['sha256']
ref=load(old/'evaluation.json')
plans={'score':dict(fields=ref['columns'],threshold=ref['choice']['weight'],task='score'),**load(old/'selected.json')}
specs={'shallow':(7,65,.09,6),'deep':(19,105,.075,5),'weighted':(12,90,.075,4)}
def digest(f):
    with f.open('rb') as s:return hashlib.file_digest(s,'sha256').hexdigest()
def read(name):
    f=Path(sys.argv[1])/(name+'.csv')
    assert digest(f)==hashes[f.name]
    return pd.read_csv(f)
def features(d,cols):
    x=d[cols].copy()
    aliases=dict(credit_annuity='annuity_income',delay_change='util_change',band_change='util_change',delay_sd='util_change')
    for c in cols:
        flag=aliases.get(c,c)+'_na'
        if flag in cols:x.loc[x[flag]==1,c]=np.nan
    return x
def fit(x,y,name):
    leaves,n,rate,l2=specs[name]
    w=np.ones(len(np.unique(y)))
    if name=='weighted':
        w=np.sqrt(len(y)/(len(w)*np.unique(y,return_counts=True)[1]))
        w/=w[y-y.min()].mean()
    model=HistGradientBoostingClassifier(max_leaf_nodes=leaves,max_iter=n,learning_rate=rate,
        l2_regularization=l2,min_samples_leaf=75,early_stopping=False,random_state=115)
    model.fit(x,y,sample_weight=w[y-y.min()])
    return model,w
def normalize(p):
    return p/p.sum(1,keepdims=True)
def predict(models,x):
    p=np.mean([normalize(m.predict_proba(x)/w) for m,w in models],axis=0)
    if 'band' in x:
        p=np.maximum(p,1e-10)
        p[x.band==0,0]=0
        p[x.band==2,2]=0
    return normalize(p)
def decide(p,t):
    return (p*[t,1,t]).argmax(1)-1 if p.shape[1]==3 else (p[:,1]>=t).astype(int)
def metrics(y,p,t):
    a=decide(p,t)
    multi=p.shape[1]==3
    pr,re,f,_=precision_recall_fscore_support(y,a,average='macro' if multi else 'binary',zero_division=0)
    return dict(n=len(y),f1=f,precision=pr,recall=re,accuracy=np.mean(a==y),loss=log_loss(y,p),
        brier=np.mean(((p-np.eye(3)[y+1])**2).sum(1)) if multi else np.mean((p[:,1]-y)**2),
        ap=average_precision_score(y==1,p[:,-1]),auc=roc_auc_score(y,p,multi_class='ovr') if multi else roc_auc_score(y,p[:,1]),
        cm=confusion_matrix(y,a).tolist())
def data(k):
    task=plans[k]['task']
    d=read(task+'_fit')
    g=read('score_fit_groups') if task=='score' else None
    ids=g.panel.to_numpy() if g is not None else pd.util.hash_pandas_object(d.drop(columns='y'),index=False).to_numpy()
    dev,audit=next(GroupShuffleSplit(n_splits=1,test_size=.15,random_state=7115).split(d,groups=ids))
    assert not set(ids[dev])&set(ids[audit])
    if g is not None:audit=audit[g.month.values[audit]==5]
    return d,dev,audit,ids,g
def folds(d,dev,ids,g):
    if g is not None:
        for t in [3,4,5]:
            m=g.month.values[dev]
            test=ids[dev]%3==t-3
            yield dev[(m<t)&~test],dev[(m==t)&test]
    else:
        for a,b in StratifiedGroupKFold(3,shuffle=True,random_state=115).split(dev,d.y.values[dev],ids[dev]):
            yield dev[a],dev[b]
def tune(k):
    d,dev,audit,ids,g=data(k)
    x=features(d,plans[k]['fields'])
    y=d.y.to_numpy(int)
    pred={n:[] for n in [*specs,'blend']}
    truth=[];runs=[]
    for a,b in folds(d,dev,ids,g):
        assert not set(ids[a])&set(ids[b])
        if g is not None:assert g.month.values[a].max()<g.month.values[b].min()
        truth.append(y[b])
        for name in specs:pred[name].append(predict([fit(x.iloc[a],y[a],name)],x.iloc[b]))
        pred['blend'].append(np.mean([pred[n][-1] for n in specs],axis=0))
        runs.append(dict(train=len(a),check=len(b),loss={n:log_loss(y[b],v[-1]) for n,v in pred.items()}))
    yy=np.concatenate(truth)
    grid={}
    for name,v in pred.items():
        raw=np.vstack(v)
        for T in [.8,.9,1.,1.1,1.25]:
            grid[name,T]=log_loss(yy,normalize(raw**(1/T)))
    name,T=min(grid,key=grid.get)
    p=normalize(np.vstack(pred[name])**(1/T))
    if k=='score':
        cuts=[(t,metrics(yy,p,t)['f1']) for t in np.arange(1,6.01,.25)]
        t=max(cuts,key=lambda c:c[1])[0]
    else:
        pr,re,c=precision_recall_curve(yy,p[:,1])
        t=c[np.argmax((2*pr*re/np.maximum(pr+re,1e-12))[:-1])]
    lock=dict(key=k,config=name,T=T,t=t,fields=plans[k]['fields'],folds=runs,
              grid=[dict(model=n,T=temp,loss=v) for (n,temp),v in grid.items()],
              cv=metrics(yy,p,t),audit_n=len(audit),dev_n=len(dev),specs=specs)
    save(out/(k+'.json'),lock)
    print('locked',k,name,T,t,flush=True)
if __name__=='__main__':
    from multiprocessing import Pool
    with Pool(4) as pool:pool.map(tune,list(plans))
    save(out/'lock.json',{k:digest(out/(k+'.json')) for k in plans})
