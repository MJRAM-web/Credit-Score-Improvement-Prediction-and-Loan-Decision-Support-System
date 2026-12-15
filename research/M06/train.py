"""Separate binary tasks. Selection uses average precision on validation only."""
import os
for var in ('OMP_NUM_THREADS','OPENBLAS_NUM_THREADS','MKL_NUM_THREADS'):os.environ[var]='2'
from pathlib import Path
import json,sys,hashlib,joblib
import numpy as np,pandas as pd
from sklearn.tree import DecisionTreeClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.ensemble import RandomForestClassifier, ExtraTreesClassifier, HistGradientBoostingClassifier
from sklearn.preprocessing import StandardScaler
from sklearn.pipeline import make_pipeline
from sklearn.metrics import roc_auc_score, average_precision_score, log_loss, brier_score_loss, precision_recall_curve,confusion_matrix
base=Path(__file__).resolve().parent
out=base/'results';out.mkdir(exist_ok=True)
seed=115
policy=json.loads((base/'policy.json').read_text())
hashes=json.loads((base/'checks.json').read_text())['sha256']
plans={'core':('home','single_record'),'expanded':('home','without_external'),'external':('home','full'),'card':('card','without_external'),'card_ratio':('card','single_record')}
def read(task,part):
    f=Path(sys.argv[1])/f'{task}_{part}.csv'
    with f.open('rb') as s:assert hashlib.file_digest(s,'sha256').hexdigest()==hashes[f.name]
    d=pd.read_csv(f)
    assert np.isfinite(d.values).all() and set(d.y)=={0,1}
    return d
def models():
    yield 'Logistic',make_pipeline(StandardScaler(),LogisticRegression(max_iter=1000,C=.5))
    yield 'Decision tree',DecisionTreeClassifier(max_depth=6,min_samples_leaf=80,random_state=seed)
    yield 'Histogram boosting',HistGradientBoostingClassifier(max_iter=90,max_leaf_nodes=12,min_samples_leaf=80,learning_rate=.075,l2_regularization=4,early_stopping=False,random_state=seed)
    for name,cls in [('Random forest',RandomForestClassifier),('Extra trees',ExtraTreesClassifier)]:
        yield name,cls(n_estimators=60,max_depth=10,n_jobs=3,min_samples_leaf=40,random_state=seed)
def metrics(y,p):
    return dict(auc=roc_auc_score(y,p),ap=average_precision_score(y,p),brier=brier_score_loss(y,p),loss=log_loss(y,p),mean=float(p.mean()))
def threshold(y,p):
    pr,re,t=precision_recall_curve(y,p)
    f=2*pr*re/np.maximum(pr+re,1e-15)
    ix=np.argmax(f[:-1])
    return float(t[ix]),float(f[ix])
def classify(y,p,t):
    tn,fp,fn,tp=map(int,confusion_matrix(y,p>=t,labels=[0,1]).ravel())
    return dict(t=t,tn=tn,fp=fp,fn=fn,tp=tp,accuracy=(tn+tp)/len(y),precision=tp/max(1,tp+fp),recall=tp/(tp+fn),specificity=tn/(tn+fp),f1=2*tp/(2*tp+fn+fp))
def fit():
    results=[];selected={}
    for task in ['card','home']:
        tr=read(task,'fit');v=read(task,'validation')
        for key,(which,group) in plans.items():
            if task!=which:continue
            cols=policy[task]['sets'][group]; best=None
            for name,model in models():
                model.fit(tr[cols],tr.y)
                assert list(model.classes_)==[0,1]
                p=model.predict_proba(v[cols])[:,1]
                t,f=threshold(v.y,p)
                row=dict(key=key,model=name,inputs=len(cols),threshold=t,f1=f,**metrics(v.y,p))
                print(key,name,round(row['ap'],4),flush=True)
                results.append(row)
                rank=(row['ap'],-row['loss'])
                if best is None or rank>best[0]:best=(rank,model,row)
            joblib.dump(best[1],out/(key+'.joblib'),compress=3)
            selected[key]=dict(**best[2],fields=cols,task=task,fit=len(tr),validation=len(v),prior=float(tr.y.mean()))
            pd.DataFrame(results).to_csv(out/'validation.csv',index=False)
    (out/'selected.json').write_text(json.dumps(selected,indent=2))
def evaluate():
    chosen=json.loads((out/'selected.json').read_text())
    ev={};cal=[];cuts=[]
    for task in ['card','home']:
        test=read(task,'holdout');y=test.y.values
        for k,m in chosen.items():
            if m['task']!=task:continue
            p=joblib.load(out/(k+'.joblib')).predict_proba(test[m['fields']])[:,1]
            assert ((p>=0)&(p<=1)).all()
            z=dict(model=m['model'],test=len(y),positive=int(y.sum()),rate=float(y.mean()),**metrics(y,p),screen=classify(y,p,m['threshold']),standard=classify(y,p,.5),constant=metrics(y,np.full(len(y),m['prior'])))
            # Equal size rank bins. Identical scores break ties in source order.
            bins=np.array_split(np.argsort(p,kind='stable'),10)
            z['top_rate']=float(y[bins[-1]].mean());z['top_captured']=float(y[bins[-1]].sum()/y.sum())
            z['ece']=float(sum(abs(p[ix].sum()-y[ix].sum()) for ix in bins)/len(y))
            for i,ix in enumerate(bins):
                cal.append(dict(key=k,decile=i+1,n=len(ix),events=int(y[ix].sum()),predicted=float(p[ix].mean()),observed=float(y[ix].mean())))
            for t in sorted(set([m['threshold'],.05,.1,.15,.2,.25,.3,.4,.5,.6,.7,.8])):
                cuts.append(dict(key=k,**classify(y,p,t)))
            ev[k]=z
    pd.DataFrame(cal).to_csv(out/'calibration.csv',index=False)
    pd.DataFrame(cuts).to_csv(out/'thresholds.csv',index=False)
    (out/'test.json').write_text(json.dumps(ev,indent=2))
if __name__=='__main__':
    fit()
    evaluate()
