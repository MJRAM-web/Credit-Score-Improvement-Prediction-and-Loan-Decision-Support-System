import './shell';
import {bindStudio} from './studioPanel';
import {initializeApp} from 'firebase/app';
import {initializeAuth,browserSessionPersistence,connectAuthEmulator,createUserWithEmailAndPassword,signInWithEmailAndPassword,sendEmailVerification,sendPasswordResetEmail,onAuthStateChanged,signOut,reload} from 'firebase/auth';
import {getFirestore,connectFirestoreEmulator,collection,doc,getDoc,setDoc,runTransaction,deleteDoc,getDocs,orderBy,query,limit,serverTimestamp} from 'firebase/firestore/lite';
const $=id=>document.getElementById(id);
const {start,stop,tell}=require('./app');
const feedback=document.createElement('p');
feedback.setAttribute('role','status');
feedback.style.cssText='overflow-wrap:anywhere;font-weight:600';
$('signin').querySelector('.login').append(feedback);
function explain(code){
 const reason=code.slice(5);
 if(['invalid-credential','invalid-login-credentials','wrong-password','user-not-found'].includes(reason))return 'Email or password did not match. First visit? Choose Create account. Otherwise try Reset password.';
 return ({
 'email-already-in-use':'Try Sign in with your existing password or choose Reset password.',
 'too-many-requests':'Firebase temporarily limited requests. Wait before trying again.',
 'network-request-failed':'Cannot reach Firebase. Check your connection and browser filters, then retry.',
 'invalid-email':'Enter a valid email address.',
 'weak-password':'Choose a stronger password with at least eight characters.',
 'user-disabled':'This account is disabled. Contact the project administrator.',
 'expired-action-code':'This link expired. Request another email.',
 'quota-exceeded':'The email quota has been reached. Try again later.'
 })[reason]||'Firebase could not complete this request ('+code+'). Share this code with the project administrator.';
}
let busy=false;
const action=fn=>async e=>{
 e?.preventDefault();const button=e?.currentTarget;
 const loginFlow=button&&$('signin').contains(button);
 if(button?.disabled||loginFlow&&busy)return;
 if(loginFlow){busy=true;feedback.textContent='Please wait…';}
 if(button)button.disabled=true;
 try{tell('');await fn();if(loginFlow)feedback.textContent=$('message').hidden?'':$('message').textContent}catch(err){
 const code=err.code||'';
 const msg=code.startsWith('auth/')?explain(code):code?'Database unavailable or access denied. Verify the rules and connection.':err.message;
 if(loginFlow)feedback.textContent=msg;
 tell(msg,true)
 }finally{if(loginFlow)busy=false;if(button)button.disabled=false}
};
async function main(){
 const {local,config,examples,integrated}=await (await fetch('/config')).json();
 const app=initializeApp(config),auth=initializeAuth(app,{persistence:browserSessionPersistence}),db=getFirestore(app);
 if(local){
  connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});
  connectFirestoreEmulator(db,'127.0.0.1',8080);
 }
 $('mode').textContent=local?'Local emulators':'Firebase cloud';
 $('help').textContent=local?'Use a fictional address and a unique test password of at least eight characters. The emulator terminal displays verification and recovery links.':'First visit? Enter your email and a new password of at least eight characters, then select Create account. Returning users can sign in or reset their password.';
 $('instructions').textContent=local?'Open the verification link printed in the emulator terminal, then return here.':'Check your inbox and spam folder for the verification link. Open it, then return here. If needed, select Resend link.';
 const email=()=>$('email').value.trim(),pwd=()=>$('password').value;
 const ensure=()=>{if(!$('email').reportValidity())throw Error('Enter an email address.')};
 $('credentials').onsubmit=action(async()=>{await signInWithEmailAndPassword(auth,email(),pwd())});
 $('register').onclick=action(async()=>{
  ensure();if(pwd().length<8)throw Error('Use at least eight characters.');
  const {user}=await createUserWithEmailAndPassword(auth,email(),pwd());
  await sendEmailVerification(user);tell('Verification link requested.')
 });
 $('reset').onclick=action(async()=>{
  ensure();try{await sendPasswordResetEmail(auth,email())}catch(e){if(e.code!=='auth/user-not-found')throw e}
  tell(local?'Check the emulator terminal for the reset link.':'If an account exists, check its email for a reset link.')
 });
 $('logout').onclick=action(()=>signOut(auth));
 $('resend').onclick=action(async()=>{await sendEmailVerification(auth.currentUser);tell('Verification link requested.')});
 async function verify(){
  const u=auth.currentUser;
  if(!u)return;
  await reload(u);
  if(auth.currentUser!==u)return;
  if(!u.emailVerified){tell('Verification is still pending. Check spam or select Resend link.');return}
  await u.getIdToken(true);
  if(auth.currentUser===u)await display(u);
 }
 $('refresh').onclick=action(verify);
 window.addEventListener('focus',()=>{
  if(!busy&&!$('pending').hidden&&!$('signin').hidden&&auth.currentUser&&!auth.currentUser.emailVerified)$('refresh').click();
 });
 let requestID=0;
 const guard=u=>{if(auth.currentUser!==u||!u.emailVerified)throw Error('Session changed')};
 function changeMonth(u,month,previous,values){
  const ref=doc(profile(u),'months',month);
  return runTransaction(db,async tx=>{
   guard(u);
   const current=(await tx.get(ref)).data();
   guard(u);
   if(previous?!current?.updated?.isEqual(previous.updated):!!current)
    throw Object.assign(Error('Record changed'),{conflict:true});
   if(values)tx.set(ref,{month,...values,updated:serverTimestamp()});
   else tx.delete(ref)
  })
 }
 const profile=u=>doc(db,'creditProfiles',u.uid);
 const results=u=>collection(profile(u),'results');
 const pct=p=>(p*100).toFixed(2)+'%';
 async function history(u){
  const ticket=++requestID;
  $('history').textContent='Loading saved predictions…';
  let snapshot;
  try{snapshot=await getDocs(query(results(u),orderBy('created','desc'),limit(50)))}
  catch{
   if(ticket!==requestID||auth.currentUser!==u)return;
   $('history').textContent='Could not load predictions. ';
   const retry=document.createElement('button');retry.textContent='Retry';retry.id='retryHistory';
   retry.onclick=()=>history(u);$('history').append(retry);return
  }
  if(ticket!==requestID||auth.currentUser!==u)return;
  $('history').replaceChildren();
  if(snapshot.empty)$('history').textContent='No saved predictions yet.';
  snapshot.forEach(record=>{
   const r=record.data(),box=document.createElement('div'),headline=document.createElement('strong'),summary=document.createElement('p'),del=document.createElement('button');
   const target=r.model==='score'?'Improvement':r.model.startsWith('card')?'Default':'Difficulty';
   headline.textContent=target+' · '+r.model;
   summary.textContent=pct(r.original)+' / '+pct(r.candidate)+' · '+r.created.toDate().toLocaleString();
   del.textContent='Delete';
   del.onclick=action(async()=>{if(confirm('Delete this saved summary?')){await deleteDoc(record.ref);await history(u)}});
   box.append(headline,summary,del);$('history').append(box)
  })
 }

 $('back').onclick=action(()=>signOut(auth));
 async function display(u){
  requestID++;feedback.textContent='';stop();tell('');if(!u)$('email').value='';$('password').value='';$('name').value='';$('hello').textContent='My account';$('history').replaceChildren();
  $('account').textContent=u?.email||'';$('logout').hidden=!u;$('guest').hidden=!!u;$('pending').hidden=!u||u.emailVerified;
  bindStudio(integrated&&u?.emailVerified?async()=>{guard(u);return u.getIdToken()}:null)
  $('sync').textContent='';
  if(!u?.emailVerified)return;
  const pending=new WeakMap();
  start({badge:$('mode').textContent,report:(frame,id)=>frame.src='/reports/'+id,history:()=>history(u),
   async predictions(){
    const snapshot=await getDocs(query(results(u),orderBy('created','desc'),limit(50)));
    if(auth.currentUser!==u)throw Error('Session changed');
    return snapshot.docs.map(d=>{const r=d.data();return {id:d.id,model:r.model,original:r.original,candidate:r.candidate,at:r.created.toMillis()}})
   },
   async observations(){
    const snapshot=await getDocs(query(collection(profile(u),'months'),orderBy('month','desc'),limit(36)));
    if(auth.currentUser!==u)throw Error('Session changed');
    return snapshot.docs.map(d=>({month:d.id,...d.data()}))
   },
   async record({month,band,delay,useTenths},previous){
    if(auth.currentUser!==u)throw Error('Session changed');
    await changeMonth(u,month,previous,{band,delay,useTenths})
   },
   async remove(kind,id,previous){
    if(kind==='months')return changeMonth(u,id,previous,null);
    if(auth.currentUser!==u)throw Error('Session changed');
    await deleteDoc(doc(profile(u),kind,id))
   },
   async call(path,body){
    const token=await u.getIdToken();
    const response=await fetch('/v1/'+path,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body)});
    const data=await response.json();if(!response.ok)throw Error(data.error);return data
   },
   async save(item){
    if(auth.currentUser!==u)throw Error('Signed out');
    // A retry after a lost acknowledgement must refer to the same saved item.
    if(!pending.has(item))pending.set(item,doc(results(u)));
    const ref=pending.get(item);
    await runTransaction(db,async tx=>{
     guard(u);
     const snapshot=await tx.get(ref);
     guard(u);
     if(!snapshot.exists())tx.set(ref,{...item,created:serverTimestamp()});
     else if(!Object.keys(item).every(k=>snapshot.data()[k]===item[k]))throw Error('Summary mismatch')
    });
    guard(u);
    const persisted=await getDoc(ref);
    guard(u);
    if(!persisted.exists()||!Object.keys(item).every(k=>persisted.data()[k]===item[k]))throw Error('Cloud confirmation unavailable.');
    sessionStorage.setItem('credit:last:'+u.uid,ref.id);
    $('sync').textContent='Saved prediction confirmed by Firestore.';
   }
  });
  const last=sessionStorage.getItem('credit:last:'+u.uid);
  if(last&&/^[A-Za-z0-9]{20}$/.test(last)){
   const saved=await getDoc(doc(results(u),last));
   if(auth.currentUser!==u)return;
   if(saved.exists())$('sync').textContent='Last prediction retrieved from Firestore after sign-in.';
   else sessionStorage.removeItem('credit:last:'+u.uid)
  }
  const p=await getDoc(profile(u));if(auth.currentUser!==u)return;
  if(p.exists()){$('name').value=p.data().name;$('hello').textContent='Welcome, '+p.data().name}
 }
 $('update').onclick=action(async()=>{
  const u=auth.currentUser,name=$('name').value.trim();if(!name||name.length>60)throw Error('Use a name between 1 and 60 characters.');
  await setDoc(profile(u),{name,updated:serverTimestamp()});
  if(auth.currentUser===u){$('hello').textContent='Welcome, '+name;tell('Profile saved.')}
 });
 onAuthStateChanged(auth,u=>display(u).catch(()=>tell('Unable to read private records. Check Firestore access.',true)))
}
main().catch(()=>{feedback.textContent='Firebase could not start. Reload this page and check your connection.'});
