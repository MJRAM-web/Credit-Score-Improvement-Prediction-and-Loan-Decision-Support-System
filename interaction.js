const paint=(...args)=>require('./views').paint(...args);
'use strict';
const $=id=>document.getElementById(id);
const mobile=matchMedia('(max-width:880px)');
function drawer(open,restore=true){
 const was=$('side').classList.contains('open');
 open=mobile.matches&&open;
 $('side').classList.toggle('open',open);
 $('work').inert=open;$('skip').inert=open;
 $('shade').hidden=!open;
 document.body.classList.toggle('locked',open);
 $('menu').setAttribute('aria-expanded',String(open));
 if(open)($('nav').querySelector('[aria-current]')||$('closeNav')).focus();
 else if(was&&restore&&mobile.matches)$('menu').focus({preventScroll:true})
}
function wire(){
 $('closeNav').onclick=$('shade').onclick=()=>drawer(false);
 mobile.onchange=()=>drawer(false,false);
 document.onkeydown=e=>{
  if(!$('side').classList.contains('open'))return;
  if(e.key==='Escape')drawer(false);
  if(e.key==='Tab'){
   const last=$('nav').lastElementChild,first=$('closeNav');
   if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}
   else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}
  }
 }
}
function inspect(svg,items,describe,key){
 if(!svg||!items.length)return;
 const points=[...svg.querySelectorAll('circle')],n=items.length;
 let at=n-1;
 const bar=document.createElement('div');
 bar.className='reader';bar.id=key+'Reader';
 paint(bar,'<button type="button" aria-label="Previous '+key+'">‹</button><output aria-live="polite"></output><button type="button" aria-label="Next '+key+'">›</button>');
 svg.after(bar);
 const [prev,next]=bar.querySelectorAll('button');
 function show(i){
  at=Math.max(0,Math.min(n-1,i));
  points.forEach((p,j)=>p.classList.toggle('picked',j%n===at));
  bar.querySelector('output').textContent=describe(items[at],at);
  prev.setAttribute('aria-disabled',String(!at));next.setAttribute('aria-disabled',String(at===n-1))
 }
 prev.onclick=()=>show(at-1);next.onclick=()=>show(at+1);
 bar.onkeydown=e=>{
  if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){
   e.preventDefault();show({ArrowLeft:at-1,ArrowRight:at+1,Home:0,End:n-1}[e.key])
  }
 };
 svg.onclick=e=>{
  const pt=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse());
  const diff=i=>Math.abs(points[i].cx.baseVal.value-pt.x);
  show(items.reduce((best,_,i)=>diff(i)<diff(best)?i:best,0))
 };
 show(at)
}
module.exports={wire,drawer,inspect}
