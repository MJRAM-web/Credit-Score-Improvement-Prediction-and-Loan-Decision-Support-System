"""Module 04. Deterministic transformations followed by a fit-only feature policy."""
import pandas as pd
import numpy as np
bands={'Poor':0,'Standard':1,'Good':2}
def ratio(a,b):
    return a.div(b.where(b>0)).replace([np.inf,-np.inf],np.nan)
def make(task,d):
    """Accept Module 02 records. No targets or split markers required."""
    d=d.copy()
    for k in d.filter(regex='__missing$'):
        if k[:-9] in d:d[k[:-9]]=d[k[:-9]].mask(d[k].eq(1))
    x=pd.DataFrame(index=d.index);book={}
    def add(k,v,desc,block='core'):
        x[k]=v.astype(float);book[k]=[block,desc]
    if task=='score':
        if d.duplicated(['panel','month']).any():raise ValueError('Repeated customer-month')
        d=d.sort_values(['panel','month'])
        def lag(v,i):
            back=lambda a:a.groupby(d.panel).shift(i)
            return back(v).where(back(d.month).eq(d.month-i))
        b=d.Credit_Score.map(bands)
        if b.isna().any():raise ValueError('Current observed credit band required')
        delay=d.Delay_from_due_date;util=d.Credit_Utilization_Ratio
        add('band',b,'Current category. Poor 0, Standard 1, Good 2','baseline')
        add('delay',delay,'Signed days from due date. Early payments remain negative')
        add('util_pct',util,'Current utilisation in percentage points')
        add('history_months',d.HistoryMonths,'Credit history in months')
        add('debt_income',ratio(d.Outstanding_Debt,d.Annual_Income),'Outstanding balance / annual income. A stock to flow ratio')
        add('emi_salary',ratio(d.Total_EMI_per_month,d.Monthly_Inhand_Salary),'Monthly EMI / take-home salary')
        add('loans',d.Num_of_Loan,'Number of loans')
        add('enquiries',d.Num_Credit_Inquiries,'Reported count of credit enquiries')
        add('late_count',d.Num_of_Delayed_Payment,'Reported number of delayed payments')
        add('standard_delay',delay.clip(lower=0)*b.eq(1),'Days late × Standard indicator. Tests the Module 03 interaction','interaction')
        add('poor_delay',delay.clip(lower=0)*b.eq(0),'Days late × Poor indicator','interaction')
        add('min_yes',d.Payment_of_Min_Amount.eq('Yes'),'Minimum payment field equals Yes. No is the reference','source')
        add('min_other',~d.Payment_of_Min_Amount.isin(['No','Yes']),'Minimum payment code is NM or unknown','source')
        add('mix_bad',d.Credit_Mix.eq('Bad'),'Credit mix coded Bad. Standard is reference','source')
        add('mix_good',d.Credit_Mix.eq('Good'),'Credit mix coded Good','source')
        add('mix_unknown',~d.Credit_Mix.isin(['Bad','Good','Standard']),'Credit mix missing or unrecognised','source')
        for k,v,description in [('util_change',util,'Utilisation change in percentage points'),('delay_change',delay,'Change in signed payment delay in days'),('debt_change',d.Outstanding_Debt,'Outstanding debt change in source units'),('band_change',b,'Most recent observed movement in ordered band')]:
            add(k,v-lag(v,1),description+' from previous month to current','history')
        window=pd.concat([delay,lag(delay,1),lag(delay,2)],axis=1)
        add('observed_periods',window.count(axis=1),'Observed delays in current and two prior months','history')
        add('ontime_share',window.le(0).sum(axis=1)/window.count(axis=1).replace(0,np.nan),'Share of observed delays ≤ 0 within the three-period window','history')
        add('delay_sd',window.std(axis=1,ddof=0).where(window.count(axis=1)>=2),'Population SD of observed delays, at least two observations','history')
        add('util_2m_pp',util-lag(util,2),'Utilisation change over two months, percentage points','history')
    elif task=='home':
        income=d.AMT_INCOME_TOTAL;loan=d.AMT_CREDIT;ann=d.AMT_ANNUITY
        add('credit_income',ratio(loan,income),'Credit amount / total reported income, same currency')
        add('annuity_income',ratio(ann,income),'Annuity / reported income, original dataset periods, no annualisation')
        add('credit_annuity',ratio(loan,ann),'Credit / annuity, a payment multiple, not contractual tenure')
        add('employment_years',-d.DAYS_EMPLOYED.where(d.DAYS_EMPLOYED<=0)/365.25,'Recorded employment duration in years')
        add('revolving',d.NAME_CONTRACT_TYPE.eq('Revolving loans'),'Revolving contract indicator. Cash loans are reference')
        add('income_log',np.log1p(income.where(income>=0)),'Natural log of 1 + income in source units','source')
        add('credit_log',np.log1p(loan.where(loan>=0)),'Natural log of 1 + requested credit in source units','source')
        add('price_log',np.log1p(d.AMT_GOODS_PRICE.where(d.AMT_GOODS_PRICE>=0)),'Natural log of 1 + goods price. Screen after credit','source')
        add('bureau_year',d.AMT_REQ_CREDIT_BUREAU_YEAR,'Annual bureau enquiry field as supplied','source')
        for i in [2,3]:
            add('external_'+str(i),d['EXT_SOURCE_'+str(i)],'External source '+str(i)+' in original units, benchmark only','external')
    elif task=='card':
        status=d[['PAY_0','PAY_2','PAY_3','PAY_4','PAY_5','PAY_6']]
        bills=d[['BILL_AMT'+str(i) for i in range(1,7)]]
        payments=d[['PAY_AMT'+str(i) for i in range(1,7)]]
        limit=d.LIMIT_BAL
        add('recent_status',status.iloc[:,0],'Latest reported payment status code')
        add('high_status_3',status.iloc[:,:3].ge(2).sum(axis=1),'Number of recent three status codes ≥ 2')
        add('high_status_6',status.ge(2).sum(axis=1),'Number of six status codes ≥ 2')
        add('worst_status',status.max(axis=1),'Maximum status code across six periods')
        add('recent_shift',status.iloc[:,:3].ge(2).mean(axis=1)-status.iloc[:,3:].ge(2).mean(axis=1),'Recent minus previous three-period share of codes ≥ 2')
        add('bill_limit',ratio(bills.iloc[:,0],limit),'Latest bill / credit limit. Credits can be negative')
        add('bill_change',ratio(bills.iloc[:,0]-bills.iloc[:,1],limit),'Most recent bill change / limit')
        add('bill_spread',ratio(bills.std(axis=1,ddof=0),limit),'Six-period bill population SD / limit')
        add('paid_limit',ratio(payments.iloc[:,0],limit),'Latest payment / limit')
        add('mean_paid_limit',ratio(payments.mean(axis=1),limit),'Mean payment over six periods / limit')
        add('zero_payment_share',payments.eq(0).mean(axis=1),'Fraction of six periods with zero recorded payment')
        add('limit_log',np.log1p(limit.where(limit>0)),'Natural log of 1 + limit in source units','source')
    else:raise KeyError(task)
    return x.replace([np.inf,-np.inf],np.nan),book

def fit(x,book):
    # Supply training rows only. No outcome argument is accepted.
    med=x.median().to_dict()
    if pd.isna(list(med.values())).any():raise ValueError('Entirely missing training feature')
    full=x.fillna(med)
    for k in x:
        if x[k].isna().any():
            full[k+'_na']=x[k].isna().astype(float)
            book[k+'_na']=[book[k][0],'Missing or undefined before replacement for '+k]
    corr=full.corr(method='spearman')
    kept=[];removed={}
    for k in full:
        if full[k].nunique()<2:removed[k]='Constant';continue
        matches=[p for p in kept if abs(corr.loc[p,k])>=.97]
        if matches:
            p=matches[0];removed[k]=f'Overlaps {p} (rho {corr.loc[p,k]:.4f})'
        else:kept.append(k)
    sets={}
    for label,groups in [('baseline',['baseline']),('single_record',['baseline','core','interaction']),('with_history',['baseline','core','interaction','history']),('without_external',['baseline','core','interaction','source','history']),('full',['baseline','core','interaction','source','history','external'])]:
        names=[k for k in kept if book[k][0] in groups]
        if names and names not in sets.values():sets[label]=names
    return dict(medians=med,kept=kept,removed=removed,book=book,sets=sets),corr

def transform(x,policy):
    f=x.fillna(policy['medians'])
    for k in policy['kept']:
        if k.endswith('_na'):f[k]=x[k[:-3]].isna().astype(float)
    return f[policy['kept']]
