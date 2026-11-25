const railway = 'https://studio-ffmpeg-production.up.railway.app';
const convert = '/api/video/motion-lab/convert';
const asset = /^\/studio-assets\/(?:[a-z0-9_-]+\/){0,2}[a-z0-9_.-]+\.(?:glb|json|jpg|jpeg|png|webp|avif|txt)$/i;

export async function videoStudio(request, url) {
  const converting = url.pathname === convert;
  if (!converting && !asset.test(url.pathname)) return null;
  if (request.method !== (converting ? 'POST' : 'GET')) {
    return new Response(null, {status: 405});
  }
  if (converting && request.headers.get('origin') !== url.origin) {
    return Response.json({error: 'Открой экспорт в редакторе Голосовой.'}, {status: 403});
  }

  const headers = new Headers();
  const pass = converting
    ? ['content-type', 'x-video-access', 'x-studio-video-bytes', 'x-studio-native-frames']
    : ['range', 'if-none-match', 'if-modified-since'];
  for (const name of pass) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  let upstream;
  try {
    upstream = await fetch(railway + url.pathname, {
      method: request.method,
      headers,
      body: converting ? request.body : undefined,
      redirect: 'manual',
      ...(converting ? {duplex: 'half'} : {})
    });
  } catch (error) {
    console.warn('Studio Railway fetch:', String(error?.message || error).slice(0, 220));
    return Response.json({error: 'Сервер видео временно недоступен. Повтори экспорт из сохранённого результата.'}, {status: 502});
  }
  if ([301, 302, 303, 307, 308].includes(upstream.status)) return new Response(null, {status: 502});
  const output = new Headers({'cache-control': converting ? 'no-store' : 'public, max-age=3600'});
  for (const [name, value] of upstream.headers) {
    if (name.startsWith('x-studio-') || ['content-type','content-range','accept-ranges','etag','last-modified'].includes(name)) {
      output.set(name, value);
    }
  }
  return new Response(upstream.body, {status: upstream.status, headers: output});
}
