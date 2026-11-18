const isolatedAssets = {
  '/': ['/studio-shell.asset','text/html; charset=utf-8'],
  '/tiktok': ['/studio-shell.asset','text/html; charset=utf-8'],
  '/index.html': ['/studio-shell.asset','text/html; charset=utf-8'],
  '/expressive-worker.js': ['/expressive-thread.asset','text/javascript; charset=utf-8'],
  '/synth.js': ['/fast-thread.asset','text/javascript; charset=utf-8'],
  '/export-mp3.js': ['/encoder-thread.asset','text/javascript; charset=utf-8']
};

const sources = new Set(['tiktok','direct']);
const events = new Set(['visit','start','ready','download']);

async function recordMetric(request,env,url) {
  if (request.method !== 'POST') return new Response(null,{status:405,headers:{Allow:'POST'}});
  if (request.headers.get('origin') !== url.origin || !request.headers.get('content-type')?.startsWith('application/json')) {
    return new Response(null,{status:403});
  }
  const reader = request.body?.getReader();
  if (!reader) return new Response(null,{status:400});
  const buffer = new Uint8Array(128);
  let size = 0;
  try {
    while (true) {
      const {value,done} = await reader.read();
      if (done) break;
      if (size + value.length > buffer.length) {
        await reader.cancel();
        return new Response(null,{status:413});
      }
      buffer.set(value,size);
      size += value.length;
    }
    const record = JSON.parse(new TextDecoder().decode(buffer.subarray(0,size)));
    if (!sources.has(record.source) || !events.has(record.event)) return new Response(null,{status:400});
    if (!env.DB) return new Response(null,{status:503});
    const day = new Date().toISOString().slice(0,10);
    await env.DB.prepare(`INSERT INTO studio_metrics (day, source, event, total)
      VALUES (?, ?, ?, 1) ON CONFLICT(day, source, event) DO UPDATE SET total = total + 1`)
      .bind(day,record.source,record.event).run();
    return new Response(null,{status:204});
  } catch (error) {
    if (error instanceof SyntaxError || error instanceof TypeError) return new Response(null,{status:400});
    console.error('Could not record a studio metric.',error);
    return new Response(null,{status:503});
  }
}

export default {
  async fetch(request,env) {
    if (!env.ASSETS) return new Response('Assets unavailable',{status:503});
    const url = new URL(request.url);
    if (url.pathname === '/api/metric') return recordMetric(request,env,url);
    if (url.pathname === '/tiktok/') return Response.redirect(new URL('/tiktok' + url.search,url),308);
    const isolated = isolatedAssets[url.pathname];
    if (!isolated) return env.ASSETS.fetch(request);
    const [assetPath,contentType] = isolated;
    url.pathname = assetPath;
    const asset = await env.ASSETS.fetch(new Request(url,request));
    if (!asset.ok) return asset;
    const headers = new Headers(asset.headers);
    headers.set('Content-Type',contentType);
    headers.set('Cross-Origin-Opener-Policy','same-origin');
    headers.set('Cross-Origin-Embedder-Policy','credentialless');
    return new Response(asset.body,{status:asset.status,statusText:asset.statusText,headers});
  }
};
