/* Голосовая Studio: receive audio using Android's "Share" menu.
 * No audio is sent to a network endpoint by this worker. It is stored locally
 * until the signed-in Studio page uploads it to the protected Railway API.
 */
const VOICE_DB = 'golosovaya-studio-voice-inbox-v1';
const VOICE_STORE = 'audio';
const AUDIO_LIMIT = 40 * 1024 * 1024;
const AUDIO_EXT = /\.(?:mp3|wav|m4a|aac|flac|ogg|opus|webm|amr|3gp|mp4)$/i;
function openVoiceDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(VOICE_DB, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(VOICE_STORE)) {
        request.result.createObjectStore(VOICE_STORE);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(Error('Local audio storage unavailable'));
    request.onblocked = () => reject(Error('Audio storage is busy'));
  });
}
async function saveIncomingAudio(file) {
  if (!file || typeof file.size !== 'number' || file.size < 80 || file.size > AUDIO_LIMIT) {
    throw Error('Invalid or oversized audio file');
  }
  const name = String(file.name || 'golosovaya-voice.wav').slice(0, 140);
  const type = String(file.type || '').toLowerCase().split(';')[0];
  if (!(type.startsWith('audio/') || type === 'video/mp4' || type === 'video/webm' || AUDIO_EXT.test(name))) {
    throw Error('Only audio files are accepted');
  }
  const db = await openVoiceDb();
  try {
    await new Promise((resolve, reject) => {
      const tx = db.transaction(VOICE_STORE, 'readwrite');
      tx.objectStore(VOICE_STORE).put({
        blob: file, filename: name, type, size: file.size,
        createdAt: Date.now(), source: 'android-share'
      }, 'pending');
      tx.oncomplete = resolve;
      tx.onerror = () => reject(Error('Could not store shared audio'));
      tx.onabort = () => reject(Error('Audio storage was cancelled'));
    });
  } finally { db.close(); }
}
async function receiveShare(request) {
  let status = 'received';
  try {
    const form = await request.formData();
    const file = form.get('audio');
    await saveIncomingAudio(file);
  } catch (error) {
    status = error.message === 'Invalid or oversized audio file' ? 'invalid' : 'unsupported';
  }
  // Redirect only to this app. No external URL or query from shared text is trusted.
  const target = new URL('/video.html', self.registration.scope);
  target.searchParams.set('voiceShare', status);
  return Response.redirect(target.href, 303);
}
self.addEventListener('install', (event) => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  if (event.request.method === 'POST' && url.pathname === '/share-voice') {
    event.respondWith(receiveShare(event.request));
  }
});
