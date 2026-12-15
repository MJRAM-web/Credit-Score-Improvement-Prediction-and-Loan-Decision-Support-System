const {models}=require("./models");
function values(a){
 const [band,prev,delay,d1,d2,util,u1,u2,months,debt,emi,loans,enquiries,late,minimum,mix]=a;
 const ds=[delay,d1,d2],mean=(delay+d1+d2)/3;
 const row={band,delay,util_pct:util,history_months:months,debt_income:debt/100,emi_salary:emi/100,loans,enquiries,late_count:late,
 min_yes:+(minimum===1),min_other:+(minimum===2),mix_bad:+(mix===0),mix_good:+(mix===2),mix_unknown:+(mix===3),
 util_change:util-u1,delay_change:delay-d1,band_change:band-prev,observed_periods:3,ontime_share:ds.filter(v=>v<=0).length/3,
 delay_sd:Math.sqrt(ds.reduce((sum,v)=>sum+(v-mean)**2,0)/3),util_2m_pp:util-u2};
 return models.score.fields.map(k=>k.endsWith('_na')?0:row[k]);
}
function loanVector(income,credit,payment,years,contract,queries,priceMissing,s2,s3){
 return {credit_income:credit/income,annuity_income:payment/income,credit_annuity:credit/payment,employment_years:years,revolving:contract,annuity_income_na:0,employment_years_na:0,income_log:Math.log1p(income),credit_log:Math.log1p(credit),bureau_year:queries,price_log_na:priceMissing,bureau_year_na:0,external_2:s2,external_3:s3,external_2_na:0,external_3_na:0}
}
function cardVector(limit,status,bills,paid){
 const mean=a=>a.reduce((s,v)=>s+v,0)/a.length, n=a=>a.filter(x=>x>=2).length;
 return {recent_status:status[0],high_status_3:n(status.slice(0,3)),high_status_6:n(status),worst_status:Math.max(...status),recent_shift:n(status.slice(0,3))/3-n(status.slice(3))/3,bill_limit:bills[0]/limit,bill_change:(bills[0]-bills[1])/limit,bill_spread:Math.sqrt(mean(bills.map(b=>(b-mean(bills))**2)))/limit,paid_limit:paid[0]/limit,mean_paid_limit:mean(paid)/limit,zero_payment_share:paid.filter(v=>v===0).length/6,limit_log:Math.log1p(limit)}
}
module.exports={values,loanVector,cardVector};
