export default {
  async fetch(request,env) {
    if (!env.ASSETS) return new Response('Assets unavailable',{status:503});
    const asset = await env.ASSETS.fetch(request);
    const headers = new Headers(asset.headers);
    headers.set('Cross-Origin-Opener-Policy','same-origin');
    headers.set('Cross-Origin-Embedder-Policy','credentialless');
    return new Response(asset.body,{status:asset.status,statusText:asset.statusText,headers});
  }
};
