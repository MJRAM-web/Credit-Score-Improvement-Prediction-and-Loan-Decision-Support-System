"""Module 05. Python 3.12. Run with the Module 04 tables directory as argument."""
import os
for k in ['OMP_NUM_THREADS','MKL_NUM_THREADS','OPENBLAS_NUM_THREADS']:os.environ[k]='2'
from pathlib import Path
import warnings,sys,json,hashlib
import pandas as pd,numpy as np,joblib
from sklearn.metrics import (log_loss,precision_recall_fscore_support,confusion_matrix,roc_auc_score,average_precision_score)
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.linear_model import LogisticRegression
from sklearn.tree import DecisionTreeClassifier
from sklearn.neural_network import MLPClassifier
from sklearn.ensemble import RandomForestClassifier,ExtraTreesClassifier,GradientBoostingClassifier,HistGradientBoostingClassifier
base=Path(__file__).resolve().parent
out=base/'results';out.mkdir(exist_ok=True)
sets=json.loads((base/'policy.json').read_text())['score']['sets']
hashes=json.loads((base/'checks.json').read_text())['sha256']
labels=[-1,0,1];seed=115
def read(name):
    f=Path(sys.argv[1])/('score_'+name+'.csv')
    assert hashlib.sha256(f.read_bytes()).hexdigest()==hashes[f.name]
    return pd.read_csv(f)
def restrict(p,b):
    p=np.maximum(p,1e-10)
    p[b==0,0]=0;p[b==2,2]=0
    return p/p.sum(axis=1,keepdims=True)
def metrics(y,p,w):
    pred=np.argmax(p*[w,1,w],axis=1)-1
    pr,re,f,s=precision_recall_fscore_support(y,pred,labels=labels,zero_division=0)
    return dict(weight=w,accuracy=np.mean(y==pred),macro_precision=pr.mean(),macro_recall=re.mean(),macro_f1=f.mean(),improve_recall=re[2],decline_recall=re[0],improve_precision=pr[2],decline_precision=pr[0],improve_AP=average_precision_score(y==1,p[:,2]),decline_AP=average_precision_score(y==-1,p[:,0]),auc=roc_auc_score(y,p,multi_class='ovr'),loss=log_loss(y,p,labels=labels),brier=np.mean(np.sum((p-np.eye(3)[y+1])**2,axis=1)))
def detail(y,p,w):
    pred=np.argmax(p*[w,1,w],axis=1)-1
    pr,re,f,s=precision_recall_fscore_support(y,pred,labels=labels,zero_division=0)
    return dict(**metrics(y,p,w),matrix=confusion_matrix(y,pred,labels=labels).tolist(),classes=[dict(precision=a,recall=b,f1=c,count=int(t)) for a,b,c,t in zip(pr,re,f,s)])
def candidates():
    yield 'Band only','baseline',DecisionTreeClassifier(max_depth=2,random_state=seed)
    for name in ['single_record','with_history','without_external','no_interactions']:
        yield 'Histogram boosting',name,HistGradientBoostingClassifier(learning_rate=.075,max_iter=85,max_leaf_nodes=12,min_samples_leaf=65,l2_regularization=3,early_stopping=False,random_state=seed)
    yield 'Logistic regression','without_external',make_pipeline(StandardScaler(),LogisticRegression(max_iter=600,C=.5))
    yield 'Decision tree','without_external',DecisionTreeClassifier(max_depth=7,min_samples_leaf=100,random_state=seed)
    for key,cls in [('Random forest',RandomForestClassifier),('Extra trees',ExtraTreesClassifier)]:
        yield key,'without_external',cls(n_estimators=100,n_jobs=3,min_samples_leaf=20,max_depth=14,random_state=seed)
    yield 'Neural network','without_external',make_pipeline(StandardScaler(),MLPClassifier(hidden_layer_sizes=(40,16),batch_size=256,alpha=.1,max_iter=100,tol=.0004,n_iter_no_change=5,random_state=seed))
    yield 'Gradient boosting','without_external',GradientBoostingClassifier(n_estimators=45,learning_rate=.1,max_depth=3,min_samples_leaf=65,random_state=seed)
sets['no_interactions']=[k for k in sets['without_external'] if k not in ['standard_delay','poor_delay']]
def run():
    a=read('fit');v=read('validation')
    rows=[];mats={};best=None
    def compare(name,group,p,clf):
        nonlocal best
        tag=name+' / '+group
        mats[tag]={}
        for w in [1,1.5,2,2.5,3,4,5,6,8,10]:
            row=dict(model=name,features=group,**metrics(v.y.values,p,w))
            rows.append(row)
            mats[tag][str(w)]=confusion_matrix(v.y,np.argmax(p*[w,1,w],axis=1)-1,labels=labels).tolist()
            rank=(row['macro_f1'],-row['loss'],-w)
            if clf is not None and (best is None or rank>best[0]):best=(rank,clf,row)
        print(tag,round(max(r['macro_f1'] for r in rows[-10:]),4),flush=True)
    # Fixed comparator. Prior probabilities are used only for the probability metrics.
    prior=np.bincount(a.y.values+1)/len(a)
    for name,group,clf in candidates():
        cols=sets[group];clf.fit(a[cols],a.y)
        assert list(clf.classes_)==labels
        compare(name,group,restrict(clf.predict_proba(v[cols]),v.band.values),clf)
    df=pd.DataFrame(rows);df.to_csv(out/'validation_grid.csv',index=False)
    df.sort_values(['macro_f1','loss','weight'],ascending=[False,True,True]).drop_duplicates(['model','features']).to_csv(out/'validation_best.csv',index=False)
    (out/'validation_matrices.json').write_text(json.dumps(mats))
    _,clf,choice=best
    (out/'selection.json').write_text(json.dumps(choice,indent=2))
    joblib.dump(clf,out/'model.joblib',compress=3)
    # Selection frozen. Holdout predictors and labels first accessed here in this run.
    test=read('holdout');ids=[set(read(k+'_groups').panel) for k in ['fit','validation','holdout']]
    assert sum(map(len,ids))==len(set.union(*ids))==12500
    cols=sets[choice['features']];w=choice['weight']
    y=test.y.values
    p=restrict(clf.predict_proba(test[cols]),test.band.values)
    result=dict(choice=choice,columns=cols,alert=detail(y,p,w),argmax=detail(y,p,1),majority=detail(y,np.tile(prior,(len(y),1)),1))
    result['groups']={}
    for b in range(3):
        take=test.band.values==b
        pred=np.argmax(p[take]*[w,1,w],axis=1)-1
        result['groups'][['Poor','Standard','Good'][b]]=confusion_matrix(y[take],pred,labels=labels).tolist()
    rng=np.random.default_rng(seed);boot=[]
    for i in range(1500):
        ix=rng.integers(0,len(y),size=len(y));yy=y[ix]
        def mf(pred):
            cm=np.bincount((yy+1)*3+pred,minlength=9).reshape(3,3)
            return np.mean(2*cm.diagonal()/np.maximum(1,cm.sum(0)+cm.sum(1)))
        score=mf((p[ix]*[w,1,w]).argmax(1))
        boot.append([score,score-mf(np.ones_like(yy)),score-mf(p[ix].argmax(1))])
    result['intervals']=np.quantile(boot,[.025,.975],axis=0).T.tolist()
    (out/'evaluation.json').write_text(json.dumps(result,indent=2))
    print(choice,result['alert'],flush=True)
if __name__=='__main__':run()
