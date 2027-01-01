import fs from 'node:fs'; import vm from 'node:vm';
const SRC=process.argv[2];
function extract(src,name){const m=src.match(new RegExp('(?:async )?function '+name+'\\('));if(!m)throw new Error('no '+name);
 const mm=src.slice(m.index).match(/\)\s*\{/);let i=m.index+mm.index+mm[0].length-1,d=0,j=i;for(;j<src.length;j++){if(src[j]==='{')d++;else if(src[j]==='}'){d--;if(d===0)break;}}return src.slice(m.index,j+1);}
async function run(){
 const src=fs.readFileSync(SRC,'utf8'); const out={};
 // --- stale-epoch: invalidated response must not reconcile
 { let epoch=1,reconciled=0,cached=0; const inFlight=new Map(); let resolveLoad;
   const ctx={state:{inFlight,activeTarget:null},providerEpoch:()=>epoch,loadDynamicProvider:()=>new Promise(r=>{resolveLoad=r;}),
     sortItemsForTarget:(t,i)=>i,reconcileTransitions:()=>{reconciled++;},cachePut:()=>{cached++;},cloneData:x=>JSON.parse(JSON.stringify(x)),
     requestAnimationFrame:()=>{},positionOverlay:()=>{},renderMenu:()=>{}};
   vm.createContext(ctx); vm.runInContext(extract(src,'refreshProvider'),ctx);
   const p=ctx.refreshProvider('Docker',{}); epoch=2; /* lifecycle action invalidates mid-flight */ resolveLoad([{name:'a'}]); await p;
   out.invalidated={reconciled,cached};
   epoch=2; reconciled=0;cached=0; const p2=ctx.refreshProvider('VMs',{}); resolveLoad([{name:'b'}]); await p2; out.current={reconciled,cached}; }
 // --- focus revalidation
 { const calls={}; const handlers={win:{},doc:{}}; let vis='visible'; let n=0;
   const ctx={window:{addEventListener:(t,f)=>handlers.win[t]=f},document:{get visibilityState(){return vis;},addEventListener:(t,f)=>handlers.doc[t]=f},
     revalidateStaleDynamicProviders:()=>{n++;}};
   vm.createContext(ctx); vm.runInContext(extract(src,'attachBrowserLifecycleRevalidation')+';attachBrowserLifecycleRevalidation();',ctx);
   out.focusHandlerRegistered=!!handlers.win.focus;
   if(handlers.win.focus){handlers.win.focus();out.focusVisibleCalls=n;vis='hidden';handlers.win.focus();out.focusHiddenCalls=n;} }
 // --- TTL gating + inflight dedupe (unchanged function)
 { let hits=0,now=100000; const peek={Docker:{time:now-1000},VMs:{time:now-20000}}; const started=[];
   const ctx={TARGETS:['Docker','VMs'],cachePeek:t=>peek[t],DYNAMIC_CACHE_MS:15000,Date:{now:()=>now},refreshProvider:t=>{started.push(t);return Promise.resolve();},console};
   vm.createContext(ctx); vm.runInContext(extract(src,'revalidateStaleDynamicProviders')+';revalidateStaleDynamicProviders();',ctx); out.ttlRefreshed=started; }
 return out;}
const o=await run(); const bad=[];
if(o.invalidated.reconciled!==0||o.invalidated.cached!==0)bad.push('invalidated response must not reconcile or cache');
if(o.current.reconciled!==1||o.current.cached!==1)bad.push('current response must reconcile and cache');
if(!o.focusHandlerRegistered||o.focusVisibleCalls!==1||o.focusHiddenCalls!==1)bad.push('focus handler must revalidate only when visible');
if(JSON.stringify(o.ttlRefreshed)!=='["VMs"]')bad.push('TTL gating changed');
console.log(bad.length?'JS_FIXTURES=FAIL '+bad.join('; '):'JS_FIXTURES=PASS '+JSON.stringify(o)); process.exit(bad.length?1:0);
