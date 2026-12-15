const assert=require('node:assert/strict'),crypto=require('node:crypto');
const auth='http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:';
const db='http://127.0.0.1:8080/v1/projects/demo-credit-lab/databases/(default)/documents/creditProfiles/';
async function call(url,body,token,method='POST'){
 const r=await fetch(url,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:body?JSON.stringify(body):undefined});
 return {code:r.status,d:await r.json()}
}
async function user(){
 const email=crypto.randomUUID()+'@example.test',password=crypto.randomUUID();
 const sign={email,password,returnSecureToken:true};
 const r=await call(auth+'signUp?key=demo',sign);
 assert.equal(r.code,200);
 return {email,sign,token:r.d.idToken,uid:r.d.localId}
}
async function verify(u){
 await call(auth+'sendOobCode?key=demo',{requestType:'VERIFY_EMAIL',idToken:u.token});
 const codes=await (await fetch('http://127.0.0.1:9099/emulator/v1/projects/demo-credit-lab/oobCodes')).json();
 const code=codes.oobCodes.find(c=>c.email===u.email&&c.requestType==='VERIFY_EMAIL');
 assert.equal((await call(auth+'update?key=demo',{oobCode:code.oobCode})).code,200);
 u.token=(await call(auth+'signInWithPassword?key=demo',u.sign)).d.idToken
}
const root='http://127.0.0.1:3018',spec=require('../openapi.json'),report={};
async function expect(name,req,status){
 const r=await req;assert.equal(r.code,status,name+' got '+r.code);report[name]=r.code
}
(async()=>{
 const a=await user(),b=await user();
 const get=(path,token)=>call(db+path,null,token,'GET');
 const k='/v1/predict/core',body=spec.paths[k].post.requestBody.content['application/json'].example;
 await expect('unsigned API',call(root+k,body),401);
 await expect('unverified API',call(root+k,body,a.token),403);
 await expect('unverified profile',get(a.uid,a.token),403);
 const unverified=a.token;await verify(a);await verify(b);
 const contracts={};
 for(const [key,op] of Object.entries(spec.paths)){
  if(!op.post)continue;
  const input=op.post.requestBody.content['application/json'];
  const result=await call(root+key,input.example,a.token);
  await expect(key,Promise.resolve(result),200);
  const expected=op.post.responses['200'].content['application/json'].example;
  if(process.env.CREDIT_PYTHON==='1'&&key.startsWith('/v1/predict/')){
   for(const v of ['original','candidate']){
    for(const [name,value] of Object.entries(expected[v].probability)){
     assert.ok(Math.abs(result.d[v].probability[name]-value)<1e-12,key);
     result.d[v].probability[name]=value;
    }
   }
  }
  assert.deepEqual(result.d,expected,key);
  assert.deepEqual(require('../lib/routes').routes[key].schema,input.schema,key);
  const missing={...input.example};delete missing[input.schema.required[0]];
  assert.equal((await call(root+key,missing,a.token)).code,422,key);
  assert.equal((await call(root+key,input.example)).code,401,key);
  assert.equal((await call(root+key,input.example,unverified)).code,403,key);
  contracts[key]={schema:true,example:true,incomplete:422,anonymous:401,unverified:403}
 }
 assert.equal(Object.keys(contracts).length,16);
 require('fs').writeFileSync('tests/contracts.json',JSON.stringify(contracts,null,2));
 await expect('anonymous read',get(a.uid),403);
 await expect('cross-user profile',get(a.uid,b.token),403);
 await expect('malformed profile',call(db+a.uid,{fields:{role:{stringValue:'admin'}}},a.token,'PATCH'),403);
 await expect('cross-user profile write',call(db+a.uid,{fields:{name:{stringValue:'Other'}}},b.token,'PATCH'),403);
 await expect('cross-user history',get(a.uid+'/results?pageSize=10',b.token),403);
 await expect('cross-user result delete',call(db+a.uid+'/results/ABCDEFGHIJKLMNOPQRST',null,b.token,'DELETE'),403);
 await expect('missing timestamp',call(db+a.uid+'/results/ABCDEFGHIJKLMNOPQRST',{fields:{candidate:{doubleValue:0.5}}},a.token,'PATCH'),403);
 const store='http://127.0.0.1:8080/v1/projects/demo-credit-lab/databases/(default)/documents:commit';
 const path=a.uid+'/results/ABCDEFGHIJKLMNOPQRST';
 const write=(uidPath,token,fields,stamp)=>call(store,{writes:[{update:{name:'projects/demo-credit-lab/databases/(default)/documents/creditProfiles/'+uidPath,fields},updateTransforms:[{fieldPath:stamp,setToServerValue:'REQUEST_TIME'}]}]},token);
 const good={model:{stringValue:'core'},original:{doubleValue:0.09},candidate:{doubleValue:0.08}};
 await expect('owner creates profile',write(a.uid,a.token,{name:{stringValue:'Demo'}},'updated'),200);
 await expect('foreign valid name blocked',write(a.uid,b.token,{name:{stringValue:'Demo B'}},'updated'),403);
 await expect('foreign valid summary blocked',write(path,b.token,good,'created'),403);
 await expect('extra raw data blocked',write(path,a.token,{...good,income:{integerValue:42}},'created'),403);
 await expect('out-of-bounds blocked',write(path,a.token,{...good,original:{doubleValue:1.1}},'created'),403);
 await expect('owner saves summary',write(path,a.token,good,'created'),200);
 await expect('owner reads existing record',get(path,a.token),200);
 await expect('foreign read of existing record',get(path,b.token),403);
 await expect('foreign delete of existing record',call(db+path,null,b.token,'DELETE'),403);
 await expect('overwriting summary blocked',write(path,a.token,good,'created'),403);
 await expect('owner deletes summary',call(db+path,null,a.token,'DELETE'),200);
 const mp=a.uid+'/months/2026-01';
 const obs={month:{stringValue:'2026-01'},band:{integerValue:1},delay:{integerValue:3},useTenths:{integerValue:351}};
 const put=(data,who=a,id=mp)=>write(id,who.token,data,'updated');
 await expect('create check-in',put(obs),200);
 await expect('read own check-in',get(mp,a.token),200);
 await expect('update check-in',put({...obs,band:{integerValue:2}}),200);
 await expect('anonymous month read denied',get(mp),403);
 await expect('cross account month read',get(mp,b.token),403);
 await expect('cross account month update',put(obs,b),403);
 await expect('cross account month delete',call(db+mp,null,b.token,'DELETE'),403);
 await expect('month extra data rejected',put({...obs,income:{integerValue:4}}),403);
 await expect('month category invalid',put({...obs,band:{integerValue:3}}),403);
 await expect('month utilisation invalid',put({...obs,useTenths:{integerValue:1001}}),403);
 await expect('month delay invalid',put({...obs,delay:{integerValue:-32}}),403);
 await expect('month key mismatch',put({...obs,month:{stringValue:'2026-02'}}),403);
 await expect('month key invalid',put({...obs,month:{stringValue:'2026-13'}},a,a.uid+'/months/2026-13'),403);
 await expect('owner deletes month',call(db+mp,null,a.token,'DELETE'),200);
 const v=await user();
 await expect('unverified owner cannot read monthly history',get(v.uid+'/months/2026-01',v.token),403);
 await expect('unverified owner cannot add a month',put(obs,v,v.uid+'/months/2026-01'),403);
 for(const [group,max] of [['months',36],['results',50]]){
   const list=(limit,user=a)=>get(a.uid+'/'+group+'?pageSize='+limit,user.token);
   await expect(group+' at limit',list(max),200);
   await expect(group+' limit exceeded',list(max+1),403);
   await expect(group+' other account list',list(5,b),403)
 }
 await expect('noninteger delay rejected',put({...obs,delay:{doubleValue:0.5}}),403);
 await expect('missing category rejected',put({month:obs.month,delay:obs.delay,useTenths:obs.useTenths}),403);
 await expect('unknown model rejected',write(path,a.token,{...good,model:{stringValue:'unknown'}},'created'),403);
 await expect('missing prediction rejected',write(path,a.token,{model:good.model,original:good.original},'created'),403);
 await expect('blank profile rejected',write(a.uid,a.token,{name:{stringValue:'   '}},'updated'),403);
 await expect('name length enforced',write(a.uid,a.token,{name:{stringValue:'a'.repeat(61)}},'updated'),403);
 const request=async(value,options={})=>{
  const res=await fetch(root+k,{method:'POST',headers:{Authorization:'Bearer '+a.token,'Content-Type':'application/json',...options},body:value});
  return {code:res.status,d:await res.json()}
 };
 await expect('media type rejected',request('{}',{'Content-Type':'text/plain'}),415);
 await expect('invalid JSON rejected',request('{'),400);
 await expect('oversized request rejected',request(JSON.stringify({note:'a'.repeat(17000)})),413);
 await expect('incomplete application rejected',request('{}'),422);
 await expect('unexpected fields rejected',request(JSON.stringify({...body,extra:1})),422);
 await expect('missing numeric value rejected',request(JSON.stringify({...body,years:null})),422);
 await expect('cross-origin request denied',request(JSON.stringify(body),{Origin:'https://example.invalid'}),403);
 await expect('request after errors succeeds',request(JSON.stringify(body)),200);
 const page=await fetch(root+'/');
 for(const [header,value] of [['cache-control','no-store'],['referrer-policy','no-referrer'],['x-content-type-options','nosniff'],['content-security-policy',"frame-ancestors 'none'"]]){
   assert(page.headers.get(header)?.includes(value));report[header]=true;
 }
 const paper=await fetch(root+'/reports/1');
 assert(paper.headers.get('content-security-policy')?.includes('sandbox allow-scripts'));report['research report sandbox']=true;
 require('fs').writeFileSync('tests/access.json',JSON.stringify(report,null,2));console.log('Passed',Object.keys(report).length,'access/API checks')
})().catch(e=>{console.error(e.message);process.exitCode=1});
