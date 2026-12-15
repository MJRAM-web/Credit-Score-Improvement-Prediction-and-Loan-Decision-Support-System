'use strict';
const {models,variants,outcome,labels,explain}=require('./models');
const {values,loanVector,cardVector}=require('./fields');
const {simulate}=require('./scenarios');
const {assess}=require('./review');
const {compare,pair,limit}=require('./payment');
const num=(minimum,maximum,multipleOf=1,description='')=>({type:multipleOf===1?'integer':'number',minimum,maximum,multipleOf,description});
const obj=properties=>({type:'object',additionalProperties:false,required:Object.keys(properties),properties});
const six=items=>({type:'array',items,minItems:6,maxItems:6,description:'Six months, newest first'});
const fail=(field,message)=>{throw Object.assign(Error(message),{field,status:422})};
function validate(rule,x,path='body'){
 if(rule.type==='object'){
  if(!x||typeof x!=='object'||Array.isArray(x))fail(path,'Expected a JSON object');
  if(Object.keys(x).some(k=>!Object.hasOwn(rule.properties,k)))fail(path,'Unexpected field. Use only the documented fields.');
  for(const [k,r] of Object.entries(rule.properties))validate(r,x[k],path+'.'+k)
 }else if(rule.type==='array'){
  if(!Array.isArray(x)||x.length!==6)fail(path,'Expected six monthly values, newest first');
  x.forEach((a,i)=>validate(rule.items,a,path+'['+i+']'))
 }else if(!Number.isFinite(x)||x<rule.minimum||x>rule.maximum||Math.abs(x/rule.multipleOf-Math.round(x/rule.multipleOf))>1e-7){
  fail(path,'Expected '+rule.minimum+' to '+rule.maximum+' in steps of '+rule.multipleOf)
 }
}
const band=num(0,2,1,'0 Poor, 1 Standard, 2 Good'),days=num(-5,67,1,'Signed days late'),use=num(20,50,.1,'Utilisation percent'),pct=num(0,100,.1,'Percent');
const common={debt:pct,emi:pct,loans:num(0,20),queries:num(0,30),late:num(0,40),minimum:num(0,2,1,'0 No, 1 Yes, 2 other'),mix:num(0,3,1,'0 Bad, 1 Standard, 2 Good, 3 unknown')};
const score={band,prev:band,delay:days,d1:days,d2:days,util:use,u1:use,u2:use,months:num(3,401),...common};
const unit=num(1,1e9),core={income:unit,credit:unit,annuity:unit,years:num(0,80,.1),contract:num(0,1,1,'0 cash, 1 revolving')};
const expanded={...core,queries:num(0,1000),priceMissing:num(0,1)},ext=num(0,1,.000001);
const card={limit:unit,status:six(num(-2,8)),bills:six(num(-1e9,1e9)),paid:six(num(0,1e9))};
const schemas={score,core,expanded,external:{...expanded,s2:ext,s3:ext},card,card_ratio:card};
const vals=(shape,x)=>Object.keys(shape).map(k=>x[k]),from=(s,arr)=>Object.fromEntries(Object.keys(s).map((k,i)=>[k,arr[i]]));
const refs={score:from(score,[1,1,10,12,14,33,32,31,180,4,8,3,4,12,0,1]),core:from(core,[180000,540000,27000,6,0]),card:from(card,[100000,[0,0,0,0,0,0],[23000,25000,21500,22000,20000,15000],[3600,4500,3800,3100,3200,2400]])};
const demos={score:from(score,[0,1,26,24,28,34,32,35,135,6,16,5,7,18,1,0]),core:from(core,[135000,450000,32000,1,0]),card:from(card,[100000,[2,2,3,0,0,0],[91000,88000,84000,82000,79000,76000],[0,0,0,2700,3000,4000]])};
for(const z of [refs,demos]){
 z.card_ratio=z.card;z.expanded={...z.core,queries:z===refs?1:4,priceMissing:0};
 z.external={...z.expanded,s2:z===refs?.62:.28,s3:z===refs?.65:.24};
}
function vector(k,a){
 const args=vals(schemas[k],a);
 if(k==='score')return values(args);
 const raw=k.startsWith('card')?cardVector(...args):loanVector(...args);
 return models[k].fields.map(f=>raw[f]);
}
const routes={};
function post(name,title,note,schema,example,run){
 routes['/v1/'+name]={title,note,schema:obj(schema),example,run}
}
const both=fn=>Object.fromEntries(variants.map(v=>[v,fn(v)]));
const titles={score:'Category movement',core:'Repayment difficulty',expanded:'Expanded application',external:'External-score benchmark',card:'Card default',card_ratio:'Card ratios'};
for(const k of Object.keys(schemas)){
 const note=k==='score'?'Three periods ending now. d1 and u1 refer to last month, d2 and u2 to two months ago. Debt and EMI ratios are percentages.':k.startsWith('card')?'Use six periods in newest-first order and one consistent currency.':'Use original Home Credit periods and units. Do not substitute the rupee budget. Flags use research cutoffs only.';
 const guard=a=>{if(k==='core'&&assess(vals(core,a)).state==='unsupported')fail('profile','Outside observed core ranges. Check source units or use /v1/review for details.')};
 post('predict/'+k,titles[k],note,schemas[k],demos[k],(a,probs)=>{
  guard(a);
  const x=vector(k,a);return {model:k,...both(v=>outcome(k,v,x,probs?.[v]))}
 });
 post('explain/'+k,'Explain · '+titles[k],note+' Contributions compare two supplied profiles in probability units. They do not establish causes.',{profile:obj(schemas[k]),reference:obj(schemas[k])},{profile:demos[k],reference:refs[k]},a=>{
  guard(a.profile);guard(a.reference);
  const x=vector(k,a.profile),ref=vector(k,a.reference);
  return {model:k,...both(v=>labels(k).map((_,i)=>explain(k,v,x,ref,i)))}
 });
}
post('review','Review a loan case','Home Credit source units only. Out-of-range estimates are withheld. No approval or rejection.',core,demos.core,a=>{
 const r=assess(vals(core,a)),names=models.core.fields;
 return {screen:r.state,outside:r.outside.map(i=>names[i]),near_edge:r.edge.map(i=>names[i]),
  ...(r.p?both(v=>outcome('core',v,r.x)):{}),next:r.state==='unsupported'?'Verify source units and reporting periods.':r.state==='split'?'Review the disagreement and verify obligations.':r.state==='both'?'Review the flagged case and check the inputs.':'Check obligations independently. Both models can miss cases.'}
});
const u=num(20.2,49.5,.1);
const scenarios={band,delay:days,prior:days,util:u,past:u,months:num(2,400),...common,goal:u};
post('scenarios','What-if scenarios and checklist','Two observed months plus one hypothetical cycle. The category stays fixed through that cycle. The target must not exceed current utilisation.',scenarios,from(scenarios,[1,3,5,38,36,180,4,8,3,4,12,0,1,32]),a=>{
 if(a.goal>a.util)fail('goal','Target cannot exceed current utilisation');
 const rows=simulate(a),target=a.band===2?1:2;
 return {order:labels('score'),focus:labels('score')[target],scenarios:rows.map(({p,count},i)=>{
  const change=p.map((q,j)=>q[target]-rows[0].p[j][target]);
  return {name:['repeat','on_time','lower_use','combined'][i],original:p[0],candidate:p[1],training_windows:count,sparse:count<30,change,directions_disagree:change[0]*change[1]<0}
 }),checklist:[a.delay>0?'Set a reminder and check the due date.':'Keep monitoring due dates.',a.goal<a.util?'Review spending against your selected utilisation target of '+a.goal+'%.':'Compare the reported balance and limit.'],caution:'Historical associations only. Never intentionally pay late to change an estimate.'}
});
const ru=num(0,1e8),pos=num(1,1e8),house={income:pos,essentials:ru,existing:ru,reserve:ru,drop:num(0,100)};
const cash={income:60000,essentials:24000,existing:8000,reserve:6000,drop:15};
post('budget','Monthly budget','Whole rupees. Compare two quoted monthly instalments, one at a time. Drop is a whole percentage.',{...house,emiA:pos,emiB:pos},{...cash,emiA:11000,emiB:16000},a=>compare([a.income,a.essentials,a.existing,a.reserve,a.emiA,a.emiB,a.drop]));
const term=num(1,360);
post('finance','EMI and prepayment','Principal and budget in rupees. Fixed annual rate in percent. Extra payment follows the specified Plan A instalment. Set schedule to 1 for monthly rows.',{...house,principal:num(10000,5e7),rate:num(0,24,.01),monthsA:term,monthsB:term,after:term,extra:num(0,5e7),schedule:num(0,1)},{...cash,principal:500000,rate:10,monthsA:60,monthsB:84,after:12,extra:50000,schedule:0},a=>{
 if(a.after>a.monthsA)fail('after','Prepayment must fall within Plan A');
 const r=pair(a.principal,a.rate,a.monthsA,a.monthsB,a.after,a.extra,vals(house,a));
 const plan=s=>({emi_rupees:+s.emi.toFixed(2),months:s.months,interest_paise:s.interest,total_paise:s.total,extra_paise:s.used,...(a.schedule?{rows_paise:s.rows}:{})});
 const limits=n=>[r.budget.free,r.budget.free-r.budget.loss].map(x=>limit(x,a.rate,n));
 return {planA:plan(r.a),planB:plan(r.b),prepaidA:plan(r.early),saved_interest_paise:r.a.interest-r.early.interest,saved_months:r.a.months-r.early.months,limits_rupees_now_then_stressed:{A:limits(a.monthsA),B:limits(a.monthsB)},budget_rupees:r.budget,extra_month_remaining_paise:r.budget.free*100-r.early.rows[a.after-1].total}
});
module.exports={routes,validate,vector};
