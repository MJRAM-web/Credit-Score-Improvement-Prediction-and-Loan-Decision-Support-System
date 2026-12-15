const {routes}=require('../lib/routes')
const {models,labels,explain}=require('../lib/models')
const {values,loanVector,cardVector}=require('../lib/fields')
const data={}
for(const [key,spec] of Object.entries(models)){
 const {profile,reference}=routes['/v1/explain/'+key].example
 const vector=obj=>{
   const args=Object.values(obj)
   if(key==='score')return values(args)
   const row=(key.startsWith('card')?cardVector:loanVector)(...args)
   return spec.fields.map(f=>row[f])
 }
 const x=vector(profile),r=vector(reference)
 if(!x.concat(r).every(Number.isFinite))throw Error(key)
 data[key]={x,r,target:labels(key).at(-1),title:routes['/v1/predict/'+key].title,
 expected:Object.fromEntries(['original','candidate'].map(v=>[v,explain(key,v,x,r,key==='score'?2:1)]))}
}
console.log(JSON.stringify(data,null,2))
