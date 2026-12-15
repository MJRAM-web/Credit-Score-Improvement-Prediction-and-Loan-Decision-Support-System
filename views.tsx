import React from 'react'
import {createRoot,Root} from 'react-dom/client'
import {flushSync} from 'react-dom'
import parse from 'html-react-parser'
const roots=new WeakMap<Element,Root>()
let sequence=0
function Panel({markup}:{markup:string}){
 return <>{parse(markup,{trim:false})}</>
}
// Existing calculation controllers need mounted fields before attaching listeners.
export function paint(node:Element,markup:string|null){
 let root=roots.get(node)
 if(!root){root=createRoot(node); roots.set(node,root)}
 flushSync(()=>root.render(markup===null?null:<Panel key={++sequence} markup={markup}/>))
}

type Saved={id:string,model:string,summary:string,remove:React.MouseEventHandler<HTMLButtonElement>}
function place(node:Element,children:React.ReactNode){
 let root=roots.get(node)
 if(!root){root=createRoot(node);roots.set(node,root)}
 flushSync(()=>root.render(children))
}
export function historyView(rows:Saved[]|null,message='',retry?:()=>void){
 place(document.getElementById('history')!,rows?.length?rows.map(row=>
 <div key={row.id}><strong>{row.model}</strong><p>{row.summary}</p><button onClick={row.remove}>Delete</button></div>
 ):<>{message}{retry&&<button id="retryHistory" onClick={retry}>Retry</button>}</>)
}
export function navigation(pages:Record<string,string[]>,paths:Record<string,string>,demo:boolean){
 place(document.getElementById('nav')!,Object.keys(pages).map(k=>
  <React.Fragment key={k}>
   {k==='score'&&<small>ANALYSIS</small>}{k==='research'&&<small>WORKSPACE</small>}
   <a href={'#'+k}><svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[k]}/></svg>
    {demo&&k==='account'?'Session saves':pages[k][0]}</a>
  </React.Fragment>))
}
export function failure(node:Element,message:string,callback:()=>void){
 place(node,<div role="alert"><p>{message}</p><button onClick={()=>callback()}>Retry</button></div>)
}
