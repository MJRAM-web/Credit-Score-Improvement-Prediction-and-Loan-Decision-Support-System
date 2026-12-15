from pathlib import Path
import json,hashlib,sys
import pandas as pd
import numpy as np
from features import bands,make,fit,transform
base=Path(__file__).resolve().parent
data=Path(sys.argv[1]);dest=base/'tables';out=base/'outputs'
for p in [dest,out]:p.mkdir(exist_ok=True)
manifest=json.loads((base/'inputs.json').read_text())
policies={};dictionary=[];counts={}
def read(name,cols=None):
    file=data/(name+'.csv')
    with file.open('rb') as stream:assert hashlib.file_digest(stream,'sha256').hexdigest()==manifest[file.name]['sha256']
    return pd.read_csv(file,low_memory=False,usecols=None if cols is None else lambda k:k.removesuffix('__missing') in cols)
for task in ['score','card','home']:
    if task=='home':
        cols='split TARGET AMT_INCOME_TOTAL AMT_CREDIT AMT_ANNUITY AMT_GOODS_PRICE DAYS_EMPLOYED EXT_SOURCE_2 EXT_SOURCE_3 NAME_CONTRACT_TYPE AMT_REQ_CREDIT_BUREAU_YEAR'.split()
        d=pd.concat([read('home_labelled',cols),read('home_unlabelled',cols)],ignore_index=True)
        target=d.pop('TARGET')
    elif task=='card':
        d=read('card_labelled');target=d.pop('default_next_month')
    else:
        d=read('score_labelled')
        # The label uses only the next recorded category for the same customer.
        lookup=d.set_index(['panel','month']).Credit_Score.map(bands)
        future=lookup.reindex(pd.MultiIndex.from_arrays([d.panel,d.month+1])).to_numpy()
        target=np.sign(future-d.Credit_Score.map(bands))
    x,book=make(task,d.drop(columns='split'))
    mask=d.split.eq('fit')
    policy,corr=fit(x.loc[mask],book)
    policies[task]=policy
    corr.to_csv(out/(task+'_spearman.csv'))
    for k,(group,desc) in book.items():
        dictionary.append([task,k,group,desc,policy['removed'].get(k,'Keep'),int(x.loc[mask,k].isna().sum()) if k in x else 0,policy['medians'].get(k,'')])
    final=transform(x,policy)
    for split in ['fit','validation','holdout','unlabelled']:
        take=d.split.eq(split)
        if not take.any():continue
        part=final.loc[take].copy()
        if split!='unlabelled':part['y']=target[take].astype(int)
        assert np.isfinite(part.values).all()
        key=task+'_'+split
        if task=='score':d.loc[take,['panel','month']].to_csv(dest/(key+'_groups.csv'),index=False)
        part.to_csv(dest/(key+'.csv'),index=False,float_format='%.12g')
        counts[key]=len(part)
    print(task,policy['removed'],len(policy['kept']),flush=True)
pd.DataFrame(dictionary,columns=['task','feature','block','definition','screen','fit_gaps','fit_median']).to_csv(out/'dictionary.csv',index=False)
(out/'policy.json').write_text(json.dumps(policies,indent=2))
(out/'counts.json').write_text(json.dumps(counts,indent=2))
