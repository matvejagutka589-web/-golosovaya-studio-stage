// Read-only public release gate. Never creates accounts, generates audio, or performs payments.
export function evaluatePublicRelease(probes){
 const results=[];
 const pass=(id,condition,detail)=>results.push({id,status:condition?'PASS':'FAIL',detail});
 const inspect=(id,fn)=>{const x=probes[id];if(!x||x.error){results.push({id,status:'BLOCKED',detail:x?.error||'response unavailable'});return;}try{fn(x)}catch(e){results.push({id,status:'FAIL',detail:String(e.message||e)});}};
 const expected=['tts','mail','billing','seller','protection','admin','backup','deviceQA','paymentQA','voiceQA','legalQA','alerts'];
 for(const [id,marker] of [['home','id="video-workspace"'],['tiktok','id="video-workspace"'],['video','id="stage"'],['privacy',null],['terms',null]]){
  inspect(id,x=>pass(id,x.status===200&&x.type?.includes('text/html')&&typeof x.text==='string'&&x.text.length>200&&(!marker||x.text.includes(marker)),'HTTP '+x.status));
 }
 inspect('health',x=>{
  const h=x.json,ids=h?.checks?.map(c=>c.id)||[];
  pass('health',x.status===200&&Array.isArray(h?.checks)&&ids.length===expected.length&&expected.every(id=>ids.includes(id))&&h.checks.every(c=>typeof c.ready==='boolean'),'HTTP '+x.status+'; '+(h?.checks?.filter(c=>c.ready).length??0)+'/12 ready');
 });
 inspect('account',x=>{
  const a=x.json;pass('anonymous-account',x.status===200&&a?.user===null&&a?.googleReady===true,'Google configured: '+String(a?.googleReady));
  pass('plans',x.status===200&&a?.plans?.free?.tokens===5000&&a?.plans?.creator?.tokens===30000&&a?.plans?.pro?.tokens===120000,'expected published plan allowances');
  const sales=a?.billingReady===true||a?.bepaidReady===true||a?.cryptoReady===true;
  const h=probes.health?.json;
  const all=Array.isArray(h?.checks)&&h.checks.length===12&&expected.every(id=>h.checks.some(c=>c.id===id&&c.ready===true));
  pass('sales-safety',x.status===200&&['billingReady','bepaidReady','cryptoReady'].every(k=>typeof a?.[k]==='boolean')&&(!sales||all),sales?'sales enabled; all 12 checks required':'sales disabled');
 });
 for(const id of ['admin','waitlist','files'])inspect(id,x=>pass(id,[401,403].includes(x.status),'anonymous request HTTP '+x.status));
 const status=results.some(x=>x.status==='FAIL')?'FAIL':results.some(x=>x.status==='BLOCKED')?'BLOCKED':'PASS';
 return {status,scope:'read-only public HTTP smoke; not authentication, TTS, payments, privacy audit, or launch approval',results};
}
export function fixtures(){
 const ids=['tts','mail','billing','seller','protection','admin','backup','deviceQA','paymentQA','voiceQA','legalQA','alerts'];
 const html=(marker='')=>({status:200,type:'text/html',text:'<html>'+marker+' '.repeat(300)+'</html>'});
 const good={home:html('id="video-workspace"'),tiktok:html('id="video-workspace"'),video:html('id="stage"'),privacy:html(),terms:html(),health:{status:200,json:{checks:ids.map(id=>({id,ready:false}))}},account:{status:200,json:{user:null,googleReady:true,billingReady:false,bepaidReady:false,cryptoReady:false,plans:{free:{tokens:5000},creator:{tokens:30000},pro:{tokens:120000}}}},admin:{status:403},waitlist:{status:401},files:{status:401}};
 let n=0;const assert=(c,msg)=>{if(!c)throw Error(msg);n++;};
 assert(evaluatePublicRelease(good).status==='PASS','beta gate');
 for(const change of [p=>p.health.json.checks.pop(),p=>p.account.json.billingReady=true,p=>p.account.json.googleReady=false,p=>p.admin.status=200,p=>p.files.status=200,p=>p.video.text='not editor',p=>p.account.json.plans.free.tokens=0]){
 const p=JSON.parse(JSON.stringify(good));change(p);assert(evaluatePublicRelease(p).status==='FAIL','reject bad probe');
 }
 const blocked={...good,health:{error:'DNS failed'}};assert(evaluatePublicRelease(blocked).status==='BLOCKED','blocked not pass');
 return n;
}
const paths={home:'/',tiktok:'/tiktok',video:'/video-editor/',privacy:'/privacy.html',terms:'/terms.html',health:'/api/health',account:'/api/account/me',admin:'/api/admin/release',waitlist:'/api/admin/waitlist',files:'/api/files'};
async function probe(base,id,path){
 try{
  const response=await fetch(new URL(path,base),{method:'GET',redirect:'error',signal:AbortSignal.timeout(15000),headers:{accept:id==='health'||id==='account'?'application/json':'*/*'}});
  if(['admin','waitlist','files'].includes(id)){await response.body?.cancel();return {status:response.status};}
  const type=response.headers.get('content-type')||'',reader=response.body?.getReader(),chunks=[];let bytes=0;
  if(reader){try{for(;;){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>1000000){await reader.cancel();throw Error('response too large');}chunks.push(value);}}finally{reader.releaseLock();}}
  const text=new TextDecoder().decode(Buffer.concat(chunks)),out={status:response.status,type,text};
  if(id==='health'||id==='account')out.json=JSON.parse(text);
  return out;
 }catch(e){return {error:String(e.cause?.code||e.message||e)};}
}
if(process.argv.includes('--self-test'))console.log('PASS '+fixtures()+' public gate assertions');
else{
 const base=new URL(process.env.BASE_URL||'https://golosovaya.matvejagutka589.workers.dev/');
 if(base.protocol!=='https:'||base.username||base.password)throw Error('Use an HTTPS public site without credentials');
 const entries=await Promise.all(Object.entries(paths).map(async([id,path])=>[id,await probe(base,id,path)]));
 const result=evaluatePublicRelease(Object.fromEntries(entries));
 console.log(JSON.stringify(result,null,2));if(result.status!=='PASS')process.exitCode=1;
}
