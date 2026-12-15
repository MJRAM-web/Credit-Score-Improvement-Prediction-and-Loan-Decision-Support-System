'use strict';
const study=require('./assets/loan.json');
function predict(x,i){
  const model=study.models[i];
  let z=model.bias;
  for(const tree of model.trees){
    let n=tree[0];
    while(Array.isArray(n)){
      const v=x[n[0]];
      n=tree[(Number.isNaN(v)?n[4]:v<=n[1])?n[2]:n[3]];
    }
    z+=n;
  }
  return 1/(1+Math.exp(-z));
}
function features([income,credit,annuity,years,type]){
  return [credit/income,annuity/income,credit/annuity,years,type,0,0];
}
function check(values,rules){
  if(values.length!==rules.length)throw Error('Incomplete record');
  values.forEach((x,i)=>{
    const [lo,hi,factor]=rules[i];
    if(!Number.isFinite(x)||x<lo||x>hi||!Number.isInteger(x*factor))throw Error('Invalid field '+i);
  });
}
const sourceRules=[[1,1e9,1],[1,1e9,1],[1,1e9,1],[0,80,10],[0,1,1]];
const budgetRules=[[1,1e8,1],[0,1e8,1],[0,1e8,1],[0,1e8,1],[1,1e8,1],[1,1e8,1],[0,100,1]];
const reference=[180000,540000,27000,6,0];
function explain(x,i){
  const ref=features(reference);
  const p=Array.from({length:8},(_,mask)=>predict(x.map((v,j)=>mask&(j<3?1:j===3?2:4)?v:ref[j]),i));
  const parts=[1,2,4].map(bit=>p.reduce((s,v,m)=>s+((m&bit)?0:(p[m|bit]-v)/(m===0||m+bit===7?3:6)),0));
  return {base:p[0],parts};
}
function screen(p,cuts=study.cuts){
  const flags=p.map((v,i)=>v>=cuts[i]);
  return flags.every(Boolean)?'both':flags.some(Boolean)?'split':'neither';
}
function assess(values){
  check(values,sourceRules);
  const x=features(values);
  const outside=[],edge=[];
  study.limits.forEach(([lo,q1,q99,hi],i)=>{
    if(x[i]<lo||x[i]>hi)outside.push(i);
    else if(x[i]<q1||x[i]>q99)edge.push(i);
  });
  if(outside.length)return {x,outside,edge,state:'unsupported'};
  const p=[predict(x,0),predict(x,1)];
  return {x,outside,edge,p,state:screen(p),why:[explain(x,0),explain(x,1)]};
}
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
if(typeof module!=='undefined')module.exports={study,features,predict,assess,compare,screen};
