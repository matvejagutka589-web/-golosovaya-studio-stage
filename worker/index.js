const isolatedAssets = {
  '/': ['/studio-shell.asset','text/html; charset=utf-8'],
  '/index.html': ['/studio-shell.asset','text/html; charset=utf-8'],
  '/expressive-worker.js': ['/expressive-thread.asset','text/javascript; charset=utf-8'],
  '/synth.js': ['/fast-thread.asset','text/javascript; charset=utf-8'],
  '/export-mp3.js': ['/encoder-thread.asset','text/javascript; charset=utf-8']
};

export default {
  async fetch(request,env) {
    if (!env.ASSETS) return new Response('Assets unavailable',{status:503});
    const url = new URL(request.url);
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
