const RPC='https://api.mainnet-beta.solana.com';
const post=async(method,params)=>{const r=await fetch(RPC,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})});return {status:r.status,j:await r.json().catch(()=>null)};};
const mint=process.argv[2], sig=Number(process.argv[3]); const from=sig-120, to=sig+86400+60;
let before, pages=0, inWin=0, failed=0, okSigs=[]; const t0=Date.now(); const perMin=new Map();
for(;;){
  const {status,j}=await post('getSignaturesForAddress',[mint,{limit:1000,...(before?{before}:{})}]);
  if(!j?.result){console.log('err',status,JSON.stringify(j?.error).slice(0,120));await new Promise(r=>setTimeout(r,3000));continue;}
  const p=j.result; pages++; if(!p.length)break;
  for(const x of p){ if(x.blockTime>=from&&x.blockTime<=to){inWin++; if(x.err)failed++; else okSigs.push(x.signature); const m=Math.floor((x.blockTime-sig)/60); perMin.set(m,(perMin.get(m)||0)+1);} }
  before=p[p.length-1].signature; if(p[p.length-1].blockTime<from)break;
  if(pages%50==0)console.log('pages',pages,'inWin',inWin,((Date.now()-t0)/1000).toFixed(0)+'s', new Date(p[p.length-1].blockTime*1000).toISOString());
}
console.log('SIGS pages',pages,'inWindow',inWin,'failed',failed,'ok',okSigs.length,'secs',((Date.now()-t0)/1000).toFixed(0));
const mins=[...perMin.entries()].sort((a,b)=>a[0]-b[0]);
const bucket=(a,b)=>mins.filter(([m])=>m>=a&&m<b).reduce((s,[,n])=>s+n,0);
console.log('by time: <0',bucket(-5,0),'0-5m',bucket(0,5),'5-60m',bucket(5,60),'1-6h',bucket(60,360),'6-24h',bucket(360,1500));
// getTransaction throughput: 60 requests, concurrency 4
let ok=0, rl=0, other=0; const t1=Date.now(); const sample=okSigs.filter((_,i)=>i%Math.max(1,Math.floor(okSigs.length/60))==0).slice(0,60);
for(let i=0;i<sample.length;i+=4){ const rs=await Promise.all(sample.slice(i,i+4).map(s=>post('getTransaction',[s,{encoding:'json',maxSupportedTransactionVersion:0}]))); for(const r of rs){ if(r.j?.result)ok++; else if(r.status===429||/rate|many/i.test(JSON.stringify(r.j?.error??'')))rl++; else {other++; if(other<3)console.log('other',r.status,JSON.stringify(r.j?.error??r.j).slice(0,160));} } }
console.log('TX ok',ok,'rateLimited',rl,'other',other,'secs',((Date.now()-t1)/1000).toFixed(1));
