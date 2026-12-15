import React,{useState,useEffect} from 'react'
import {createRoot} from 'react-dom/client'
type Numbers=Record<string,number>
type Catalog=Record<string,{title:string,target:string,features:Numbers,reference:Numbers}>
type Row={task:string,model:string,features:string,f1:number,auc:number,loss:number}
type Result={estimate:number,reference:number,contributions:Numbers,ms:number,residual:number}
type Metrics={version:string,series:Record<string,Numbers>}
type Token=()=>Promise<string>
async function call<T>(token:Token|undefined,path:string,body?:unknown):Promise<T>{
 const headers=new Headers()
 if(token)headers.set('Authorization','Bearer '+await token())
 if(body)headers.set('Content-Type','application/json')
 const r=await fetch('/api/'+path,{headers,...(body?{method:'POST',body:JSON.stringify(body)}:{})})
 if(!r.ok)throw Error('Check the feature values and connection, then retry.')
 return r.json()
}
const pct=(v:number)=>(100*v).toFixed(2)+'%'
export function App({token}:{token?:Token}){
 function request<T>(path:string,body?:unknown){return call<T>(token,path,body)}
 const [models,M]=useState<Catalog>({}),[rows,R]=useState<Row[]>([]),[metrics,T]=useState<Metrics>()
 const [key,K]=useState('core'),[variant,V]=useState('candidate'),[x,X]=useState<Numbers>({})
 const [result,S]=useState<Result>(),[error,E]=useState(''),[busy,B]=useState(false)
 useEffect(()=>{Promise.all([request<Catalog>('models'),request<Row[]>('comparison'),request<Metrics>('metrics')])
 .then(([m,r,t])=>{M(m);R(r);T(t);X(m.core.features)}).catch(e=>E(e.message))},[])
 const model=models[key]
 if(!model)return <main>{error||'Loading models…'}</main>
 const table=rows.filter(d=>d.task===key).sort((a,b)=>b.f1-a.f1)
 const series=metrics?.series[key+'/'+variant]
 async function run(){
 B(true);E('');S(undefined)
 try{S(await request<Result>('predict/'+key,{features:x,variant}));T(await request<Metrics>('metrics'))}
 catch(e){E(String(e))}finally{B(false)}
 }
 return <main>
 <header><strong>◈　Credit Lab</strong><span>RESEARCH　/　{metrics?.version}</span></header>
 <h1>Model studio</h1><p>Explore engineered features on fictional profiles. Estimates are for classroom analysis only.</p>
 <form onSubmit={e=>{e.preventDefault();run()}}><fieldset disabled={busy}>
 <div className="bar"><label>Model<select value={key} onChange={e=>{K(e.target.value);X(models[e.target.value].features);S(undefined);E('')}}>{Object.entries(models).map(([k,m])=><option key={k} value={k}>{m.title}</option>)}</select></label>
 <label>Version<select value={variant} onChange={e=>{V(e.target.value);S(undefined)}}><option value="original">Original</option><option value="candidate">Candidate</option></select></label>
 <button>{busy?'Calculating…':'Run prediction →'}</button></div>
 <details><summary>Edit example features</summary><p>Use model-scale values. The reference stays fixed. Edited inputs may fall outside the training distribution.</p>
 <div className="inputs">{Object.entries(x).map(([k,v])=><label key={key+k}>{k}<input required type="number" step="any" defaultValue={v} onChange={e=>{X({...x,[k]:e.target.valueAsNumber});S(undefined)}}/></label>)}</div></details></fieldset></form>
 {error&&<p role="alert">{error}</p>}
 <section><article><small>ESTIMATED PROBABILITY</small><h2>{model.target.replaceAll('_',' ')}</h2>
 <b>{result?pct(result.estimate):'—'}</b><p>{result?'Fixed reference '+pct(result.reference):'Run the example to compare probabilities.'}</p>
 <details><summary>Reference features</summary>{Object.entries(model.reference).map(([k,v])=><p key={k}>{k}　{Number(v.toPrecision(5))}</p>)}</details></article>
 <article><h2>Grouped SHAP</h2><p>Contribution relative to the reference in percentage points. These differences do not establish causality.</p>
 {result&&Object.entries(result.contributions).sort((a,b)=>Math.abs(b[1])-Math.abs(a[1])).map(([name,v])=><div className="factor" key={name}><span>{name}</span><strong>{v>0?'+':''}{(100*v).toFixed(2)} pp</strong><i style={{width:pct(Math.abs(v)),background:v<0?'#007769':'#b94e28'}}/></div>)}</article></section>
 <article><h2>Validation results</h2><p>{key==='score'?'Macro F1 across three classes.':'F1 for the positive class.'} Historical model selection results, sorted by F1. These are separate from the final holdout evaluation.</p>
 <div className="scroll"><table><thead><tr>{['Algorithm','Inputs','F1','ROC AUC','Log loss'].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{table.map((r,i)=><tr key={i}><td>{r.model}</td><td>{r.features}</td>{[r.f1,r.auc,r.loss].map((v,j)=><td key={j}>{v.toFixed(4)}</td>)}</tr>)}</tbody></table></div></article>
 <article><h2>Service monitor</h2><p>Current process · selected model and version · updated after each run</p>
 {series?<div className="bar"><strong>{series.count} runs</strong><span>{series.mean_ms.toFixed(1)} ms average</span><span>{pct(series.mean_probability)} mean estimate</span><span>{series.max_residual.toExponential(1)} max SHAP residual</span></div>:'No runs yet'}</article>
 </main>
}
const standalone=document.getElementById('root');if(standalone)createRoot(standalone).render(<App/>)
