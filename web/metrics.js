const url = new URL(location.href);
const referredByTikTok = (() => {
  try {
    const host = new URL(document.referrer).hostname;
    return host === 'tiktok.com' || host.endsWith('.tiktok.com');
  } catch { return false; }
})();
export const campaignEntry = url.pathname === '/tiktok' || url.searchParams.get('utm_source')?.toLowerCase() === 'tiktok';
const source = campaignEntry || referredByTikTok ? 'tiktok' : 'direct';
const observed = new Set();

export function countEvent(event) {
  if (observed.has(event)) return;
  const key = 'golosovaya-metric:' + source + ':' + event;
  try {
    if (sessionStorage.getItem(key)) return;
  } catch { /* Private browser modes can disable storage. */ }
  observed.add(event);
  const data = JSON.stringify({source,event});
  const submitted = navigator.sendBeacon?.('/api/metric',new Blob([data],{type:'application/json'}));
  if (submitted) {
    try { sessionStorage.setItem(key,'1'); } catch { /* Optional storage. */ }
    return;
  }
  fetch('/api/metric',{method:'POST',headers:{'Content-Type':'application/json'},body:data,keepalive:true})
    .then(response => {
      if (!response.ok) throw new Error('Metric could not be counted.');
      try { sessionStorage.setItem(key,'1'); } catch { /* Optional storage. */ }
    })
    .catch(() => observed.delete(event));
}
