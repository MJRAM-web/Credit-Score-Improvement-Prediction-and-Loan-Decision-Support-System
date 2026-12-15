import React from 'react'
import {createRoot} from 'react-dom/client'
import {App} from './studio/web/main'
import styles from './studio/web/style.css'
const dialog=document.createElement('dialog')
dialog.style.cssText='width:min(1080px,96vw);max-height:94vh;padding:0;border:0;border-radius:16px;background:#eff4f3'
document.body.append(dialog)
const host=document.createElement('div')
dialog.append(host)
const root=createRoot(host.attachShadow({mode:'open'}))
dialog.onclose=()=>root.render(null)
export function bindStudio(token:(()=>Promise<string>)|null){
 dialog.close()
 root.render(null)
 const button=document.getElementById('studioLink') as HTMLButtonElement
 button.hidden=!token
 button.onclick=token?()=>{
  root.render(<><style>{styles.replace('body{',':host{display:block;')}</style><button style={{margin:'1em 1em 0 auto'}} onClick={()=>dialog.close()}>Close studio</button><App token={token}/></>)
  dialog.showModal()
 }:null
}
