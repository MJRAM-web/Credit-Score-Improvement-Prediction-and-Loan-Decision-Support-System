'use strict';
const models=require('../models/models.json');
const variants=['original','candidate'];
const aliases={credit_annuity:'annuity_income',delay_change:'util_change',band_change:'util_change',delay_sd:'util_change'};
for(const spec of Object.values(models)){
 spec.flags=spec.fields.map(f=>spec.fields.indexOf((aliases[f]||f)+'_na'));
 spec.groupIndex=spec.fields.map(f=>Object.values(spec.groups).findIndex(cols=>cols.includes(f)));
 if(spec.groupIndex.includes(-1))throw Error('Invalid group mapping');
}
function predict(key,v,features){
 const spec=models[key],m=spec[v],raw=m.bias.slice();
 const x=v==='original'?features:features.map((val,i)=>features[spec.flags[i]]===1?NaN:val);
 for(const level of m.trees){
  for(let j=0;j<level.length;j++){
   const tree=level[j];let n=tree[0];
   while(Array.isArray(n)){
    const input=x[n[0]];
    n=tree[(Number.isNaN(input)?n[4]:input<=n[1])?n[2]:n[3]];
   }
   raw[j]+=n;
  }
 }
 if(raw.length===1){
  const p=1/(1+Math.exp(-raw[0]/m.T));return [1-p,p]
 }
 const exp=raw.map(Math.exp),sum=exp.reduce((a,b)=>a+b,0);
 const p=exp.map(z=>Math.max(1e-10,z/sum)**(1/m.T));
 if(x[0]===0)p[0]=0;
 if(x[0]===2)p[2]=0;
 return p.map(val=>val/(p[0]+p[1]+p[2]))
}
function labels(k){
 return k==='score'?['decline','stable','improve']:k.startsWith('card')?['no_default','default']:['no_difficulty','difficulty']
}
function outcome(k,v,x,p=predict(k,v,x)){
 const cut=models[k][v].cut,names=labels(k);
 const probability=Object.fromEntries(names.map((n,i)=>[n,p[i]]));
 if(k!=='score')return {probability,study_cutoff:cut,flag:p[1]>=cut};
 const top=a=>names[a.indexOf(Math.max(...a))];
 return {probability,most_likely:top(p),change_weight:cut,weighted_alert:top([p[0]*cut,p[1],p[2]*cut])}
}
function explain(k,v,x,ref,target){
 const spec=models[k],names=Object.keys(spec.groups),g=names.length;
 const f=[1,1,2,6,24,120,720];
 const p=Array.from({length:2**g},(_,mask)=>predict(k,v,x.map((a,j)=>mask&(1<<spec.groupIndex[j])?a:ref[j]))[target]);
 const parts={};
 names.forEach((n,i)=>{
  let total=0;
  for(let s=0;s<p.length;s++)if(!(s&(1<<i))){
   const b=s.toString(2).split('1').length-1;
   total+=(p[s|(1<<i)]-p[s])*f[b]*f[g-b-1]/f[g]
  }
  parts[n]=total;
 });
 return {target:labels(k)[target],reference:p[0],contributions:parts,estimate:p.at(-1),residual:p.at(-1)-p[0]-Object.values(parts).reduce((a,b)=>a+b,0)}
}
module.exports={models,variants,predict,outcome,explain,labels};
