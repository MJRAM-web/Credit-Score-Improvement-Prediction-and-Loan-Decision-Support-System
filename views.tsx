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
