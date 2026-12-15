function check(values,rules){
  if(values.length!==rules.length)throw Error('Incomplete record');
  values.forEach((x,i)=>{
    const [lo,hi,factor]=rules[i];
    if(!Number.isFinite(x)||x<lo||x>hi||!Number.isInteger(x*factor))throw Error('Invalid field '+i);
  });
}
const budgetRules=[[1,1e8,1],[0,1e8,1],[0,1e8,1],[0,1e8,1],[1,1e8,1],[1,1e8,1],[0,100,1]];
function compare(values){
  check(values,budgetRules);
  const [take,essentials,current,reserve,a,b,drop]=values;
  const free=take-essentials-current-reserve;
  const loss=Math.round(take*drop/100);
  const offers=[a,b].map(emi=>{
    const left=free-emi,stress=left-loss;
    return {emi,left,stress,share:(current+emi)/take,state:left<0?'short':left===0?'exact':stress<0?'exposed':stress===0?'tight':'positive'};
  });
  return {free,loss,offers};
}
'use strict';
function factor(rate,n){
 const r=rate/1200;
 return r===0?n:-Math.expm1(-n*Math.log1p(r))/r
}
function limit(cap,rate,n){
 return Math.max(0,Math.floor(cap*factor(rate,n)+1e-8))
}
function valid(x,min,max,scale=1){
 return Number.isFinite(x)&&x>=min&&x<=max&&Math.abs(x*scale-Math.round(x*scale))<1e-8
}
function schedule(P,rate,n,month=1,extra=0){
 if(!valid(P,10000,50000000)||!valid(rate,0,24,100)||!valid(n,1,360)||!valid(month,1,n)||!valid(extra,0,50000000))throw Error('Invalid loan terms');
 const r=rate/1200,emi=P/factor(rate,n),rows=[];
 const cents=v=>Math.round(v*100+1e-6);
 let opening=P*100,interest=0,used=0;
 for(let m=1;m<=n&&opening>0;m++){
   // Remaining annuity value avoids accumulation of monthly rounding errors.
   const scheduled=emi*factor(rate,n-m);
   const balance=Math.max(0,scheduled-used*(1+r)**(m-month)/100);
   const before=m===1?P:Math.max(0,emi*factor(rate,n-m+1)-used*(1+r)**(m-month-1)/100);
   const fee=cents(before*r);
   const after=Math.min(opening,cents(balance));
   const lump=m===month?Math.min(extra*100,after):0;
   used+=lump;
   const principal=opening-after,close=after-lump;
   rows.push({month:m,opening,principal,interest:fee,extra:lump,total:principal+fee+lump,close});
   opening=close;interest+=fee
 }
 return {P,rate,n,emi,rows,interest,used,total:P*100+interest,months:rows.length}
}
function pair(P,rate,n,alt,month,extra,house){
 const a=schedule(P,rate,n),b=schedule(P,rate,alt),early=schedule(P,rate,n,month,extra);
 const quote=e=>Math.ceil(e-1e-8);
 const payload=[...house.slice(0,4),quote(a.emi),quote(b.emi),house[4]];
 const budget=compare(payload);
 return {a,b,early,payload,budget}
}
module.exports={compare,schedule,pair,limit};
