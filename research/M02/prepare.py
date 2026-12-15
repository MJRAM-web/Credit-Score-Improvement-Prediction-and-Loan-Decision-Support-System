"""Run with python prepare.py /path/to/original-zips. No network access."""
import sys,json,io,zipfile,hashlib,gc
from pathlib import Path
import pandas as pd
import numpy as np
from sklearn.model_selection import train_test_split,StratifiedGroupKFold
base=Path(__file__).resolve().parent
dest=base/'data'
dest.mkdir(exist_ok=True)
src=json.loads((base/'sources.json').read_text())
seed=115
results={};ledger=[]

def load(key,zname):
    with zipfile.ZipFile(Path(sys.argv[1])/zname) as z:
        raw=z.read(src[key]['file'])
    if hashlib.sha256(raw).hexdigest()!=src[key]['sha256']:raise ValueError('Input changed: '+key)
    return pd.read_excel(io.BytesIO(raw),header=1) if key=='Card' else pd.read_csv(io.BytesIO(raw),low_memory=False)

def save(key,x,meta,target,cut,exclude,limits=None):
    # No IDs or target columns reach this function as candidate features.
    fit=meta['split'].eq('fit')
    assert fit.sum()>0 and not set(meta.columns)&set(x.columns)
    num=x.select_dtypes(include='number').columns.tolist()
    flags={}; medians={}; levels={}
    for name in x:
        s=x[name]; miss=s.isna()
        if name in num:
            m=s[fit].median()
            assert np.isfinite(m)
            medians[name]=float(m)
            x[name]=s.fillna(m)
            # Flag schema is fixed for every numeric feature, even if complete in fit.
            flags[name+'__missing']=miss.astype('int8')
        else:
            known=sorted(s[fit].dropna().unique().tolist())
            levels[name]=known
            assert not {'__MISSING__','__UNSEEN__'}.intersection(known)
            x[name]=s.where(s.isin(known),'__UNSEEN__').mask(miss,'__MISSING__')
        ledger.append([key,name,'median' if name in num else 'explicit category',int(miss[fit].sum()),int(miss.sum()),int((x[name]=='__UNSEEN__').sum()) if name not in num else 0])
    assert not x.isna().any().any() and np.isfinite(x[num].values).all()
    # Keep missing flags in the CSV for auditing. Constant fit flags are excluded from predictors.
    mask=pd.DataFrame(flags)
    candidates=[f for f in x if f not in exclude]
    active=[f for f in candidates if x.loc[fit,f].nunique()>1]
    active+= [f for f in mask if f[:-9] in active and mask.loc[fit,f].nunique()>1]
    df=pd.concat([meta,x,mask],axis=1)
    assert df.columns.is_unique
    for label,sub in [('labelled',df.iloc[:cut]),('unlabelled',df.iloc[cut:])]:
        if not len(sub): continue
        if label=='unlabelled': sub=sub.drop(columns=target)
        assert not sub.isna().any().any()
        sub.to_csv(dest/f'{key}_{label}.csv',index=False,chunksize=20000)
    result=dict(medians=medians,levels=levels,features=active,excluded=exclude,
        splits=meta.split.value_counts().to_dict(),target=target,rows=len(df),limits=limits or {},
        target_counts={str(t):int(n) for t,n in meta.iloc[:cut][target].value_counts().items()},flags=int(mask.sum().sum()))
    results[key]=result
    print(key,result['splits'],len(active),result['flags'],flush=True)

def score():
    a=load('Score train','archive.zip');b=load('Score test','archive.zip')
    d=pd.concat([a,b],ignore_index=True)
    month=pd.to_datetime(d.Month,format='%B').dt.month
    groups=np.random.default_rng(seed).permutation(sorted(a.Customer_ID.unique()))
    codes=d.Customer_ID.map(dict(zip(groups,range(len(groups)))))
    assert codes.notna().all()
    split=np.select([(codes<8750)&(month<=5),codes.between(8750,10624)&month.eq(6),(codes>=10625)&month.eq(7),month>=9],['fit','validation','holdout','unlabelled'],default='context')
    meta=pd.DataFrame(dict(panel=codes,month=month,split=split,Credit_Score=d.Credit_Score))
    x=d.drop(columns=['ID','Customer_ID','Month','SSN','Name','Credit_Score']).copy()
    for f in ['Occupation','Credit_Mix','Payment_Behaviour','Type_of_Loan','Payment_of_Min_Amount']:
        x[f]=x[f].str.strip().replace({'_______':np.nan,'_':np.nan,'!@9#%8':np.nan})
    period=x.pop('Credit_History_Age').str.extract(r'^(\d+) Years? and (\d+) Months?$').astype(float)
    x['HistoryMonths']=period[0]*12+period[1]
    x['Amount_invested_monthly']=x.Amount_invested_monthly.replace('__10000__',np.nan)
    limits={'Age':[0,110],'Num_Bank_Accounts':[0,100],'Num_Credit_Card':[0,100],'Num_of_Loan':[0,100],
        'Interest_Rate':[0,100],'Num_of_Delayed_Payment':[0,120],'Num_Credit_Inquiries':[0,120],
        'Credit_Utilization_Ratio':[0,100],'Monthly_Balance':[-1e12,1e12]}
    for f in x:
        if f in ['Occupation','Type_of_Loan','Credit_Mix','Payment_Behaviour','Payment_of_Min_Amount']:continue
        v=pd.to_numeric(x[f].astype(str).str.strip().str.strip('_'),errors='coerce').astype(float)
        if f in ['Annual_Income','Total_EMI_per_month']:
            # Conservative review fence, fitted separately on development records.
            q1,q3=v[meta.split.eq('fit')].quantile([.25,.75])
            limits[f]=[0,float(q3+20*(q3-q1))]
        if f in limits:v=v.where(v.between(*limits[f]))
        x[f]=v
    save('score',x,meta,'Credit_Score',len(a),['Age','Occupation','Type_of_Loan'],limits)

def card():
    d=load('Card','default+of+credit+card+clients.zip')
    y=d.iloc[:,-1]
    x=d.iloc[:,1:-1].copy()
    x['EDUCATION']=x.EDUCATION.replace({0:4,5:4,6:4})
    x['MARRIAGE']=x.MARRIAGE.replace(0,3)
    exclude=['AGE','MARRIAGE','EDUCATION','SEX']
    g=pd.util.hash_pandas_object(x.drop(columns=exclude),index=False)
    split=np.full(len(x),'fit',dtype=object)
    for i,(_,ids) in enumerate(StratifiedGroupKFold(7,shuffle=True,random_state=seed).split(x,y,g)):
        if i<2:split[ids]=['validation','holdout'][i]
    assert pd.DataFrame(dict(group=g,s=split)).groupby('group').s.nunique().max()==1
    meta=pd.DataFrame(dict(split=split,default_next_month=y))
    save('card',x,meta,'default_next_month',len(d),exclude)

def home():
    a=load('Home train','application_train.csv.zip');b=load('Home test','application_test.csv.zip')
    ix,rest=train_test_split(np.arange(len(a)),test_size=.30,stratify=a.TARGET,random_state=seed)
    va,te=train_test_split(rest,test_size=.5,stratify=a.TARGET.iloc[rest],random_state=seed)
    d=pd.concat([a,b],ignore_index=True)
    split=np.full(len(d),'unlabelled',dtype=object)
    split[ix]='fit';split[va]='validation';split[te]='holdout'
    meta=pd.DataFrame(dict(split=split,TARGET=d.pop('TARGET').astype('Int64')))
    d.pop('SK_ID_CURR')
    d['DAYS_EMPLOYED']=d.DAYS_EMPLOYED.mask(d.DAYS_EMPLOYED==365243)
    for f in d.select_dtypes(include='object'):
        d[f]=d[f].str.strip().replace({'XNA':np.nan,'XAP':np.nan})
    d['OWN_CAR_AGE']=d.OWN_CAR_AGE.mask(d.FLAG_OWN_CAR.eq('N'),0)
    exclude=['CODE_GENDER','DAYS_BIRTH','NAME_FAMILY_STATUS','NAME_EDUCATION_TYPE','OCCUPATION_TYPE','ORGANIZATION_TYPE','NAME_INCOME_TYPE']
    save('home',d,meta,'TARGET',len(a),exclude)
if __name__=='__main__':
    for func in [score,card,home]:func();gc.collect()
    pd.DataFrame(ledger,columns=['source','field','treatment','fit_nulls','all_nulls_before_fill','unseen_values']).to_csv(base/'treatments.csv',index=False)
    (base/'schema.json').write_text(json.dumps(results,indent=2,default=int))
