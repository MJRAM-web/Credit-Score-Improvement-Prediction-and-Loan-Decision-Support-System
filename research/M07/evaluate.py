from optimise import *
from sklearn.base import clone

def compare(y,b,a):
    # Resample joint outcomes, keeping before and after on the same rows.
    q=3 if y.min()==-1 else 2
    i=np.ravel_multi_index((y-y.min(),b-y.min(),a-y.min()),(q,q,q))
    counts=np.bincount(i,minlength=q**3)
    sims=np.random.default_rng(7115).multinomial(len(y),counts/len(y),3000).reshape(-1,q,q,q)
    def f(cm):
        v=2*np.diagonal(cm,axis1=1,axis2=2)/np.maximum(1,cm.sum(1)+cm.sum(2))
        return v.mean(1) if q==3 else v[:,1]
    return np.quantile(f(sims.sum(2))-f(sims.sum(3)),[.025,.975]).tolist()
def run(k):
    fp=out/(k+'.json')
    assert load(out/'lock.json')[k]==digest(fp)
    cfg=load(fp)
    assert cfg['specs']=={k:list(v) for k,v in specs.items()}
    fields=cfg['fields']
    t,T=cfg['t'],cfg['T']
    base=joblib.load(old/(k+'.joblib'))
    b=plans[k]['threshold']
    d,dev,audit,ids,g=data(k)
    names=list(specs) if cfg['config']=='blend' else [cfg['config']]
    def train(df):
        return [fit(features(df,fields),df.y.to_numpy(int),n) for n in names]
    def prob(ms,df):return normalize(predict(ms,features(df,fields))**(1/T))
    def pair(df,prior,ms):
        y=df.y.to_numpy(int)
        p=predict([(prior,1)],df[fields])
        r=prob(ms,df)
        assert np.isfinite(r).all() and np.allclose(r.sum(1),1)
        z=dict(before=metrics(y,p,b),after=metrics(y,r,t),ci=compare(y,decide(p,b),decide(r,t)))
        if k=='score':
            z.update(default=metrics(y,p,1),default_ci=compare(y,decide(p,1),decide(r,t)))
        return z
    refit=clone(base).fit(d.iloc[dev][fields],d.y.iloc[dev])
    results=dict(old_t=b,audit=pair(d.iloc[audit],refit,train(d.iloc[dev])))
    ms=train(d)
    joblib.dump(ms,out/(k+'.joblib'),compress=3)
    ms=joblib.load(out/(k+'.joblib'))
    results['train']=metrics(d.y.to_numpy(int),prob(ms,d),t)
    for part in ['validation','holdout']:
        df=read(plans[k]['task']+'_'+part)
        results[part]=pair(df,base,ms)
    expected=ref['alert']['macro_f1'] if k=='score' else load(old/'test.json')[k]['screen']['f1']
    assert abs(results['holdout']['before']['f1']-expected)<1e-10
    save(out/(k+'_eval.json'),results)
    print(k,[(p,round(results[p]['before']['f1'],4),round(results[p]['after']['f1'],4)) for p in ['audit','validation','holdout']],flush=True)
if __name__=='__main__':
    from multiprocessing import Pool
    with Pool(4) as pool:pool.map(run,list(plans))
