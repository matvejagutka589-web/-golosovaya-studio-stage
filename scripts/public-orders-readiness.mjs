// Verify public Pages API availability without credentials or customer data.
// This performs GET only; no fake customer orders are created.
const url='https://golosovaya-studio-stage.pages.dev/api/orders';
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
let outcome='not checked';
for(let attempt=1;attempt<=12;attempt++){
 try{
  const response=await fetch(url,{
   method:'GET',headers:{Accept:'application/json','Cache-Control':'no-cache'},
   redirect:'error',signal:AbortSignal.timeout(12000)
  });
  const type=response.headers.get('content-type')||'';
  const body=type.includes('application/json')?await response.json():null;
  const enabled=response.ok&&body?.enabled===true;
  outcome='HTTP '+response.status+', JSON='+Boolean(body)+', enabled='+String(body?.enabled);
  console.log('Cloudflare Pages order inbox '+attempt+'/12: '+outcome);
  if(enabled){
   console.log('SUCCESS: production Cloudflare Pages KV binding and administrator secret both detected. No orders submitted.');
   process.exit(0);
  }
  if(response.ok&&body?.enabled===false){
   console.log('Binding or admin secret still not active in this deployment.');
  }
 }catch(error){
  outcome=String(error?.name||'network error')+': '+String(error?.message||'').slice(0,140);
  console.log('Cloudflare Pages order inbox '+attempt+'/12: '+outcome);
 }
 if(attempt<12)await delay(8000);
}
console.error('NOT ACTIVE: production order intake not confirmed. Last result: '+outcome);
console.error('Check Pages Production bindings STUDIO_ORDERS (KV) and STUDIO_ADMIN_TOKEN (encrypted secret), then redeploy.');
process.exitCode=1;
