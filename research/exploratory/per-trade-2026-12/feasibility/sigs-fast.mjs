// List a coin's signatures in signal-2min..signal+24h, starting from a transaction at the window end (any tx in a
// block at that time) instead of from today. Writes sigs-<mint8>.json in the format feas2.mts reads.
import { readFileSync, writeFileSync } from 'node:fs';
const RPC='https://api.mainnet-beta.solana.com';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let req=0;
async function rpc(method,params){for(let i=0;i<20;i++){req++;let r;try{r=await fetch(RPC,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params}),signal:AbortSignal.timeout(60000)});}catch(e){await sleep(3000);continue;}const j=await r.json().catch(()=>null);if(r.status===429||/many|rate/i.test(j?.error?.message??'')){await sleep(2000+1000*i);continue;}if(j?.error)throw new Error(method+': '+j.error.message);return j?.result;}}
const S=[...JSON.parse(readFileSync('sig14.json','utf8')).signals,...JSON.parse(readFileSync('sig58.json','utf8')).signals].filter(s=>s.tier===95);
// reference point: a known slot/time
const REF={slot:485382073,t:1798111794};
for(const mint of process.argv.slice(2)){
  const s=S.find(x=>x.mint===mint); const sig0=Math.floor(s.t/1000); const from=sig0-120, to=sig0+86400+60;
  const t0=Date.now(); req=0;
  // find a block at ~ window end
  let slot=REF.slot-Math.round((REF.t-to)*2.5), anchor=null, bt=null;
  for(let k=0;k<40&&!anchor;k++){
    const b=await rpc('getBlock',[slot,{transactionDetails:'signatures',rewards:false,maxSupportedTransactionVersion:1}]).catch(e=>null);
    if(b&&b.signatures?.length){bt=b.blockTime; if(bt<to-600){slot+=Math.round((to-bt)*2.4);continue;} if(bt>to+3600){slot-=Math.round((bt-to)*2.6);continue;} anchor=b.signatures[0];} else slot+=1;
    await sleep(300);
  }
  console.log(mint.slice(0,8),'anchor found, blockTime',bt,'window end',to,((Date.now()-t0)/1000).toFixed(0)+'s');
  let before=anchor, list=[], pages=0;
  for(;;){const page=await rpc('getSignaturesForAddress',[mint,{limit:1000,before}]);pages++; if(!page?.length)break;
    for(const p of page) if(p.blockTime>=from&&p.blockTime<=to) list.push([p.signature,p.slot,p.transactionIndex??0,p.blockTime,p.err?1:0]);
    before=page[page.length-1].signature; if(pages%20===0)console.log(mint.slice(0,8),'page',pages,'inWindow',list.length,'at',new Date(page[page.length-1].blockTime*1000).toISOString(),((Date.now()-t0)/1000).toFixed(0)+'s'); if(page[page.length-1].blockTime<from)break; await sleep(150);}
  list.sort((a,b)=>a[1]-b[1]||a[2]-b[2]);
  writeFileSync(`sigs-${mint.slice(0,8)}.json`,JSON.stringify(list));
  console.log(mint.slice(0,8),'anchor blockTime',bt,'(window end',to+')','pages',pages,'inWindow',list.length,'ok',list.filter(x=>!x[4]).length,'requests',req,'secs',((Date.now()-t0)/1000).toFixed(0));
}
