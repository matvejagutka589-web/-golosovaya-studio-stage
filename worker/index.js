const provider = 'https://api.fish.audio';
const basePath = '/api/fish/';
const models = new Set(['s2.1-pro-free', 's2.1-pro', 'drama-3']);
const voiceId = /^[a-f0-9]{32}$/i;
const maxUpload = 10 * 1024 * 1024;
const json = (data, status = 200) => Response.json(data, {
  status, headers: { 'Cache-Control': 'no-store' }
});

function safeVoice(voice) {
  return {
    id: voice._id,
    title: voice.title || 'Без названия',
    description: String(voice.description ?? '').slice(0, 180),
    state: voice.state,
    languages: Array.isArray(voice.languages) ? voice.languages : []
  };
}

async function fishFetch(path, { key, method = 'GET', model, body }) {
  const headers = { Authorization: 'Bearer ' + key };
  if (model) {
    headers.model = model;
    headers['Content-Type'] = 'application/json';
    headers.Accept = 'audio/wav';
  }
  const response = await fetch(provider + path, {
    method, headers, body, redirect: 'error', signal: AbortSignal.timeout(90_000)
  });
  return response;
}

function providerError(status) {
  if (status === 401) return json({ error: 'Fish Audio отклонил API-ключ. Проверь его в кабинете.' }, 401);
  if (status === 402) return json({ error: 'Fish Audio отклонил запрос по балансу. Проверь тариф и доступ к модели.' }, 402);
  if (status === 403) return json({ error: 'У ключа Fish Audio нет доступа к этой функции или голосу.' }, 403);
  if (status === 404) return json({ error: 'Голос или модель недоступны в Fish Audio.' }, 404);
  if (status === 413) return json({ error: 'Fish Audio отклонил файл из-за размера.' }, 413);
  if (status === 429) return json({ error: 'Лимит Fish Audio. Подожди немного и повтори запрос.' }, 429);
  if (status === 400 || status === 422) return json({ error: 'Fish Audio отклонил параметры запроса. Проверь текст, голос или файл.' }, 422);
  return json({ error: 'Fish Audio сейчас не вернул результат. Попробуй ещё раз.' }, 502);
}

async function route(request, url, key) {
  const routeName = url.pathname.slice(basePath.length);
  if (routeName === 'voices' && request.method === 'GET') {
    const query = new URLSearchParams({ page_size: '12', sort_by: 'task_count' });
    const search = url.searchParams.get('q')?.trim().slice(0, 80);
    const page = Number.parseInt(url.searchParams.get('page'), 10);
    query.set('page_number', String(Math.min(50, Math.max(1, page || 1))));
    if (search) query.set('title', search);
    if (url.searchParams.get('own') === '1') query.set('self', 'true');
    else {
      query.set('licensed', 'true');
      if (['ru','en','de','es'].includes(url.searchParams.get('lang'))) {
        query.set('language', url.searchParams.get('lang'));
      }
    }
    const response = await fishFetch('/model?' + query, { key });
    if (!response.ok) return providerError(response.status);
    const body = await response.json();
    const voices = (body.items || []).filter(voice => voiceId.test(voice._id) && !voice.dmca_taken_down).map(safeVoice);
    return json({ voices, more: body.has_more ?? (Number(body.total) > Number(query.get('page_number')) * 12) });
  }

  if (routeName === 'speech' && request.method === 'POST') {
    if (Number(request.headers.get('Content-Length')) > 24_000) return json({ error: 'Слишком длинный запрос.' }, 413);
    const raw = await request.text();
    if (raw.length > 24_000) return json({ error: 'Слишком длинный запрос.' }, 413);
    const data = JSON.parse(raw);
    const { text, id, speed, volume, model } = data;
    if (typeof text !== 'string' || !text.trim() || text.length > 6_000 || !voiceId.test(id || '') ||
        !models.has(model) || !Number.isFinite(speed) || speed < .75 || speed > 1.35 ||
        !Number.isFinite(volume) || volume < -12 || volume > 12) {
      return json({ error: 'Проверь текст, голос и параметры озвучки.' }, 422);
    }
    const response = await fishFetch('/v1/tts', {
      key, model, method: 'POST', body: JSON.stringify({
        text: text.trim(),
        reference_id: id,
        format: 'wav',
        sample_rate: 24000,
        prosody: { speed, volume, normalize_loudness: true }
      })
    });
    if (!response.ok) return providerError(response.status);
    return new Response(response.body, {
      headers: { 'Content-Type': 'audio/wav', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }
    });
  }

  if (routeName === 'clone' && request.method === 'POST') {
    if (Number(request.headers.get('Content-Length')) > maxUpload + 64_000) return json({ error: 'Максимальный размер записи — 10 МБ.' }, 413);
    const incoming = await request.formData();
    const title = String(incoming.get('title') ?? '').trim().slice(0, 70);
    const audio = incoming.get('audio');
    if (!title || !(audio instanceof Blob) || !audio.size || audio.size > maxUpload ||
        !/\.(wav|mp3|m4a|flac|ogg|webm)$/i.test(audio.name || '') || incoming.get('consent') !== 'yes') {
      return json({ error: 'Добавь название, аудиозапись до 10 МБ и подтверди согласие владельца голоса.' }, 422);
    }
    const body = new FormData();
    body.set('title', title);
    body.set('type', 'tts');
    body.set('train_mode', 'fast');
    body.set('visibility', 'private');
    body.append('voices', audio, audio.name);
    const response = await fishFetch('/model', { key, method: 'POST', body });
    if (!response.ok) return providerError(response.status);
    const model = await response.json();
    return voiceId.test(model._id) ? json(safeVoice(model), 201) : providerError(502);
  }

  return json({ error: 'Запрос не найден.' }, 404);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) {
      return env.ASSETS ? env.ASSETS.fetch(request) : new Response('Assets unavailable', { status: 503 });
    }
    if (!url.pathname.startsWith(basePath)) return json({ error: 'Запрос не найден.' }, 404);
    const origin = request.headers.get('Origin');
    if (origin && origin !== url.origin) return json({ error: 'Запрос с другого сайта отклонён.' }, 403);
    const key = request.headers.get('X-Fish-Key')?.trim();
    if (!key || !/^[\x21-\x7e]{8,300}$/.test(key)) return json({ error: 'Сначала подключи API-ключ Fish Audio.' }, 401);
    try {
      return await route(request, url, key);
    } catch (error) {
      if (error instanceof SyntaxError || error instanceof TypeError && request.method === 'POST' &&
          !/fetch|network/i.test(error.message)) return json({ error: 'Некорректные данные запроса.' }, 400);
      return providerError(502);
    }
  }
};
