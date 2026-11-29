const url=new URL(location.href);
let referrerTikTok=false;try{const hostname=new URL(document.referrer).hostname;referrerTikTok=hostname==='tiktok.com'||hostname.endsWith('.tiktok.com');}catch{}
export const campaignEntry=url.pathname==='/tiktok'||url.searchParams.get('utm_source')?.toLowerCase()==='tiktok';
const campaign=(url.searchParams.get('utm_campaign')||url.searchParams.get('utm_source')||(campaignEntry||referrerTikTok?'tiktok':'direct')).replace(/[^a-zA-Z0-9_-]/g,'').slice(0,80);
try{sessionStorage.setItem('golos-campaign',campaign);}catch{}
export function countEvent(event){const id=crypto.randomUUID();if(event==='visit'){try{const key='golosovaya-visit:'+campaign;if(sessionStorage.getItem(key))return;sessionStorage.setItem(key,'1');}catch{}}let visitor='';try{visitor=sessionStorage.getItem('golos-visitor')||crypto.randomUUID();sessionStorage.setItem('golos-visitor',visitor);}catch{}const body=JSON.stringify({id,event,campaign,visitor});if(navigator.sendBeacon?.('/api/events',new Blob([body],{type:'application/json'})))return;fetch('/api/events',{method:'POST',headers:{'Content-Type':'application/json'},body,keepalive:true}).catch(()=>{});}
