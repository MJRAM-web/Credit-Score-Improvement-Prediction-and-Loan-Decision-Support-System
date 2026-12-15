import './shell';
const {routes,validate}=require('./lib/routes'),{start}=require('./app');
const papers=[require('./reports/1.html'),require('./reports/2.html'),require('./reports/3.html'),require('./reports/4.html'),require('./reports/5.html'),require('./reports/6.html'),require('./reports/7.html'),require('./reports/8.html')];
start({demo:true,badge:'Offline demo',report:(frame,id)=>frame.srcdoc=papers[id-1],call:async(k,x)=>{const r=routes['/v1/'+k];validate(r.schema,x);return r.run(x)}})
