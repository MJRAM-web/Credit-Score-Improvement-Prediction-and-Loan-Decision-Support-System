const bundle=require('./assets/bundle.json');
function predict(x,m){
 const logits=m.base.slice();
 for(const level of m.trees)level.forEach((tree,c)=>{
   let node=tree[0];
   while(Array.isArray(node))node=tree[x[node[0]]<=node[1]?node[2]:node[3]];
   logits[c]+=node;
 });
 const exp=logits.map(Math.exp),sum=exp.reduce((a,b)=>a+b,0);
 const p=exp.map(a=>Math.max(1e-10,a/sum)**(1/m.T));
 if(x[0]===0)p[0]=0;
 if(x[0]===2)p[2]=0;
 const den=p[0]+p[1]+p[2];
 return p.map(v=>v/den)
}
const bounds={band:[0,2],delay:[-5,67],prior:[-5,67],util:[20.2,49.5,10],past:[20.2,49.5,10],months:[2,400],debt:[0,100,10],emi:[0,100,10],loans:[0,20],queries:[0,30],late:[0,40],minimum:[0,2],mix:[0,3],goal:[20.2,49.5,10]};
function simulate(a){
 for(const [k,[lo,hi,s=1]] of Object.entries(bounds)){
   if(!Number.isFinite(a[k])||a[k]<lo||a[k]>hi||Math.abs(a[k]*s-Math.round(a[k]*s))>1e-8)throw Error(k)
 }
 if(a.goal>a.util)throw Error('goal');
 const {band,delay,prior,util,past,months,debt,emi,loans,queries,late,minimum,mix,goal}=a;
 function run(d,u){
  const ds=[d,delay,prior],avg=(d+delay+prior)/3;
  const r={band,delay:d,util_pct:u,history_months:months+1,debt_income:debt/100,emi_salary:emi/100,loans,enquiries:queries,late_count:late,
    min_yes:+(minimum===1),min_other:+(minimum===2),mix_bad:+(mix===0),mix_good:+(mix===2),mix_unknown:+(mix===3),util_change:u-util,delay_change:d-delay,band_change:0,observed_periods:3,ontime_share:ds.filter(v=>v<=0).length/3,delay_sd:Math.sqrt(ds.reduce((s,v)=>s+(v-avg)**2,0)/3),util_2m_pp:u-past};
  const x=bundle.fields.map(k=>k.endsWith('_na')?0:r[k]);
  if(!x.every(Number.isFinite))throw Error('schema');
  const key=[band,...[d,u,d-delay].map((v,i)=>bundle.bins[i].filter(t=>v>t).length)].join(',');
  return {x,p:bundle.models.map(m=>predict(x,m)),count:bundle.counts[key]||0}
 }
 return [run(delay,util),run(Math.min(delay,0),util),run(delay,goal),run(Math.min(delay,0),goal)]
}
if(typeof module!=='undefined')module.exports={simulate,bundle};
