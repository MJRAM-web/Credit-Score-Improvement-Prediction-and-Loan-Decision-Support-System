'use strict';
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {initializeApp}=require('firebase-admin/app'),{getAuth}=require('firebase-admin/auth');
const {routes,validate,vector}=require('./lib/routes');
const local=process.env.FIREBASE_MODE!=='cloud';
if(local)process.env.FIREBASE_AUTH_EMULATOR_HOST='127.0.0.1:9099';
else if(process.env.FIREBASE_AUTH_EMULATOR_HOST||process.env.FIRESTORE_EMULATOR_HOST)throw Error('Cloud mode cannot use emulator settings');
const hosted=process.env.CREDIT_HOSTED==='1';
const domain=process.env.RENDER_EXTERNAL_HOSTNAME;
if(hosted&&(local||!/^[-a-z0-9]+[.]onrender[.]com$/.test(domain)||!process.env.FIREBASE_WEB_CONFIG))throw Error('Invalid hosted settings');
const config=local?{projectId:'demo-credit-lab',apiKey:'demo-no-key',appId:'demo-credit-web',authDomain:'localhost'}:hosted?JSON.parse(process.env.FIREBASE_WEB_CONFIG):require('./web-config.json');
if(hosted){
 if(config.projectId!=='credit-score-decision-support'||Object.keys(config).length!==4||!['projectId','authDomain','apiKey','appId'].every(k=>typeof config[k]==='string'&&config[k]))throw Error('Invalid public Firebase settings');
}
const auth=getAuth(initializeApp({projectId:config.projectId}));
const file=f=>fs.readFileSync(path.join(__dirname,f));
const assets={'/':['text/html',file('index.html')],'/client.js':['text/javascript',file('client.js')],'/config':['application/json',JSON.stringify({config,local,integrated:process.env.CREDIT_PYTHON==='1',examples:Object.fromEntries(Object.entries(routes).map(([k,v])=>[k,{title:v.title,note:v.note,input:v.example}]))})]};
for(let n=1;n<=8;n++)assets['/reports/'+n]=['text/html',file('reports/'+n+'.html')];
const integrated=process.env.CREDIT_PYTHON==='1';
async function python(path,body){
 const resp=await fetch('http://127.0.0.1:8000'+path,{signal:AbortSignal.timeout(8000),...(body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})});
 if(!resp.ok)throw Object.assign(Error('Inference unavailable'),{status:resp.status});
 return resp.json()
}
const server=http.createServer({requestTimeout:10000},async(req,res)=>{
 const send=(n,v,m='application/json')=>{
  res.writeHead(n,{'Content-Type':m+'; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':url.startsWith('/reports/')?"default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; frame-ancestors 'self'; sandbox allow-scripts":"default-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self' "+(local?'http://127.0.0.1:9099 http://127.0.0.1:8080':'https://*.googleapis.com')+"; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"});
  res.end(typeof v==='string'||Buffer.isBuffer(v)?v:JSON.stringify(v));
 };
 const url=req.url,port=req.socket.localPort,host=req.headers.host;
 if(hosted){
  if(url==='/healthz'&&req.method==='GET'){
   if(integrated)try{return send(200,{ok:true,model:(await python('/api/metrics')).version})}catch{return send(503,{ok:false})}
   return send(200,{ok:true})
  }
  if(host!==domain||req.headers.origin&&req.headers.origin!=='https://'+domain)return send(403,{error:'Invalid origin'});
 }else if(!['localhost:'+port,'127.0.0.1:'+port].includes(host)||req.headers.origin&&req.headers.origin!=='http://'+host)return send(403,{error:'Local requests only'});
 if(req.method==='GET'&&Object.hasOwn(assets,url)){const [mime,data]=assets[url];return send(200,data,mime)}
 const studio=integrated&&/^\/api\/(models|comparison|metrics|predict\/(score|core|expanded|external|card|card_ratio))$/.test(url);
 if(!studio&&!Object.hasOwn(routes,url))return send(404,{error:'Unknown endpoint'});
 const read=studio&&!url.includes('/predict/');
 if(req.method!==(read?'GET':'POST'))return send(405,{error:'Use POST'});
 const token=req.headers.authorization?.match(/^Bearer (\S+)$/)?.[1];
 if(!token)return send(401,{error:'Sign in first.'});
 let claims;
 try{claims=await auth.verifyIdToken(token)}catch{return send(401,{error:'Sign in again.'})}
 if(!claims.email_verified)return send(403,{error:'Verify your email first.'});
 if(read)try{return send(200,await python(url))}catch{return send(503,{error:'Studio unavailable'})}
 if(req.headers['content-type']?.split(';')[0]!=='application/json')return send(415,{error:'JSON required'});
 try{
  let len=0,chunks=[];
  for await(const b of req){len+=b.length;if(len>16384)return send(413,{error:'Request too large'});chunks.push(b)}
  const obj=JSON.parse(Buffer.concat(chunks).toString());
  if(studio)return send(200,await python(url,obj));
  const r=routes[url];validate(r.schema,obj);
  if(integrated&&url.startsWith('/v1/predict/')){
   const key=url.split('/').pop();
   const probs=await python('/internal/inference/'+key,vector(key,obj));
   res.setHeader('X-Inference-Engine','FastAPI');
   return send(200,r.run(obj,probs))
  }
  send(200,r.run(obj));
 }catch(e){if(!res.headersSent)send(e.status===422?422:e instanceof SyntaxError?400:500,{error:e.status===422?e.field?e.field+' · '+e.message:'Invalid features':'Unable to process request.'})}
});
if(hosted)server.listen(Number(process.env.PORT||10000),'0.0.0.0');
else server.listen(3018,'127.0.0.1',()=>console.log('http://127.0.0.1:3018/ '+(local?'Emulator mode':'Firebase cloud mode')));
