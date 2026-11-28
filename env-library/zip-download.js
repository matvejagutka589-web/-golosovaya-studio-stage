/**
 * Authenticated Blob-based ZIP Downloader for Golosovaya 3D Environments Library.
 *
 * Uses fetch(..., { credentials: 'include' }) inside the active authorized session,
 * verifies HTTP status, Content-Type (rejecting HTML Cookie-check interstitials),
 * and the binary ZIP magic signature (PK\x03\x04), then creates a Blob and triggers
 * a client-side download via URL.createObjectURL without navigating the page.
 */

export const DEFAULT_ZIP_URL = '/public/golosovaya-env-library.zip';
export const DEFAULT_ZIP_FILENAME = 'golosovaya-env-library.zip';
export const DEFAULT_MIN_ZIP_BYTES = 1024 * 1024; // 1 MB safety floor (real archive is ~21.13 MB)

/**
 * Verifies that a byte buffer begins with the standard ZIP local file header (PK\x03\x04)
 * and is not an HTML interstitial (e.g., Cookie check page).
 *
 * @param {Uint8Array} bytes
 * @param {{ minBytes?: number }} [opts]
 * @returns {{ ok: true, bytes: number } | { ok: false, reason: string }}
 */
export function validateZipPayload(bytes, { minBytes = DEFAULT_MIN_ZIP_BYTES } = {}) {
  if (!(bytes instanceof Uint8Array) || bytes.byteLength < 4) {
    return { ok: false, reason: 'Пустой или повреждённый ответ сервера.' };
  }

  // Detect HTML interstitials (e.g., "Cookie check") even if headers were rewritten
  const headAscii = String.fromCharCode(...bytes.subarray(0, Math.min(64, bytes.byteLength)))
    .trimStart()
    .toLowerCase();
  if (headAscii.startsWith('<!doctype') || headAscii.startsWith('<html') || headAscii.includes('cookie')) {
    return { ok: false, reason: 'Сервер вернул HTML-страницу проверки cookie вместо ZIP-архива.' };
  }

  // Standard ZIP Local File Header signature: 50 4B 03 04 ("PK\x03\x04")
  const hasZipMagic =
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    bytes[2] === 0x03 &&
    bytes[3] === 0x04;
  if (!hasZipMagic) {
    return {
      ok: false,
      reason: `Неверная ZIP-сигнатура (получено 0x${Array.from(bytes.subarray(0, 4))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('')}).`,
    };
  }

  if (bytes.byteLength < minBytes) {
    return {
      ok: false,
      reason: `Файл слишком мал для полного архива (${bytes.byteLength} байт).`,
    };
  }

  return { ok: true, bytes: bytes.byteLength };
}

/**
 * Validates HTTP response headers before reading binary payload.
 *
 * @param {Response} response
 * @returns {{ ok: true, contentType: string, contentLength: number } | { ok: false, reason: string }}
 */
export function validateZipResponseHeaders(response) {
  if (!response || !response.ok) {
    const status = response ? response.status : 'network';
    return { ok: false, reason: `Ошибка HTTP при загрузке архива (${status}).` };
  }
  const contentType = String(response.headers?.get?.('content-type') || '').toLowerCase();
  if (contentType.includes('text/html') || contentType.includes('text/plain')) {
    return {
      ok: false,
      reason: `Получен HTML/текст (${contentType || 'unknown'}) вместо ZIP-архива.`,
    };
  }
  const allowedZipMime =
    contentType.includes('application/zip') ||
    contentType.includes('application/x-zip') ||
    contentType.includes('application/octet-stream');
  if (!allowedZipMime) {
    return {
      ok: false,
      reason: `Неожиданный тип ответа: ${contentType || 'отсутствует'}.`,
    };
  }
  const contentLength = Number(response.headers?.get?.('content-length') || 0) || 0;
  return { ok: true, contentType, contentLength };
}

/**
 * Formats byte count in Russian megabytes (e.g., "21,13 МБ").
 */
export function formatMegabytesRu(byteCount) {
  return `${(byteCount / (1024 * 1024)).toFixed(2).replace('.', ',')} МБ`;
}

/**
 * Fetches the ZIP using the current authorized browser session, validates headers + PK\x03\x04
 * magic bytes, builds a Blob, and triggers a file download via URL.createObjectURL.
 */
export async function downloadVerifiedZip({
  url = DEFAULT_ZIP_URL,
  filename = DEFAULT_ZIP_FILENAME,
  minBytes = DEFAULT_MIN_ZIP_BYTES,
  fetchImpl = globalThis.fetch,
  onProgress = null,
  triggerSave = true,
} = {}) {
  const response = await fetchImpl(url, {
    method: 'GET',
    credentials: 'include',
    cache: 'no-store',
    headers: {
      Accept: 'application/zip, application/octet-stream',
    },
  });

  const headerCheck = validateZipResponseHeaders(response);
  if (!headerCheck.ok) {
    throw new Error(headerCheck.reason);
  }

  let bytes;
  if (response.body && typeof response.body.getReader === 'function') {
    const reader = response.body.getReader();
    const chunks = [];
    let received = 0;
    const total = headerCheck.contentLength;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value && value.byteLength) {
        chunks.push(value);
        received += value.byteLength;
        if (typeof onProgress === 'function') {
          onProgress({ received, total });
        }
      }
    }
    bytes = new Uint8Array(received);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
  } else {
    const buffer = await response.arrayBuffer();
    bytes = new Uint8Array(buffer);
    if (typeof onProgress === 'function') {
      onProgress({ received: bytes.byteLength, total: bytes.byteLength });
    }
  }

  const payloadCheck = validateZipPayload(bytes, { minBytes });
  if (!payloadCheck.ok) {
    throw new Error(payloadCheck.reason);
  }

  const blob = new Blob([bytes], { type: 'application/zip' });
  let objectUrl = null;
  if (triggerSave && typeof document !== 'undefined' && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
    objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = filename;
    link.rel = 'noopener';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    link.remove();
    // Keep object URL alive briefly so the browser finishes streaming the 21 MB blob to disk
    setTimeout(() => URL.revokeObjectURL(objectUrl), 60000);
  }

  return {
    ok: true,
    filename,
    bytes: bytes.byteLength,
    contentType: headerCheck.contentType,
    signatureHex: '504b0304',
    blobType: blob.type,
    blobSize: blob.size,
  };
}

/**
 * Binds all [data-env-zip-download] buttons in the document to the verified Blob downloader.
 */
export function bindEnvZipDownloadButtons(root = typeof document !== 'undefined' ? document : null) {
  if (!root || typeof root.querySelectorAll !== 'function') return 0;
  const buttons = root.querySelectorAll('[data-env-zip-download]');
  let bound = 0;

  for (const btn of buttons) {
    if (btn.dataset.envZipBound === '1') continue;
    btn.dataset.envZipBound = '1';
    bound += 1;

    const defaultLabel = btn.dataset.defaultLabel || btn.textContent.trim();
    btn.dataset.defaultLabel = defaultLabel;

    btn.addEventListener('click', async (event) => {
      event.preventDefault();
      if (btn.disabled) return;

      const url = btn.dataset.zipUrl || DEFAULT_ZIP_URL;
      const filename = btn.dataset.zipFilename || DEFAULT_ZIP_FILENAME;
      btn.disabled = true;
      btn.setAttribute('aria-busy', 'true');
      btn.dataset.downloadState = 'loading';
      btn.textContent = '⏳ Загрузка ZIP…';

      try {
        const result = await downloadVerifiedZip({
          url,
          filename,
          onProgress: ({ received, total }) => {
            if (total > 0) {
              const pct = Math.min(100, Math.round((received / total) * 100));
              btn.textContent = `⏳ Загрузка ZIP… ${pct}%`;
            } else {
              btn.textContent = `⏳ Загрузка ZIP… ${formatMegabytesRu(received)}`;
            }
          },
        });
        btn.dataset.downloadState = 'done';
        btn.dataset.lastDownloadBytes = String(result.bytes);
        btn.textContent = `✓ Скачан ZIP (${formatMegabytesRu(result.bytes)})`;
        if (typeof window !== 'undefined') {
          window.__LAST_ENV_ZIP_DOWNLOAD__ = result;
        }
        setTimeout(() => {
          btn.textContent = defaultLabel;
          btn.dataset.downloadState = 'idle';
        }, 5000);
      } catch (err) {
        const message = err?.message || 'Не удалось скачать архив';
        btn.dataset.downloadState = 'error';
        btn.dataset.lastDownloadError = message;
        btn.title = message;
        btn.textContent = '⚠ Ошибка скачивания ZIP (повторить)';
        if (typeof window !== 'undefined') {
          window.__LAST_ENV_ZIP_DOWNLOAD__ = { ok: false, error: message };
        }
        setTimeout(() => {
          btn.textContent = defaultLabel;
        }, 6000);
      } finally {
        btn.disabled = false;
        btn.removeAttribute('aria-busy');
      }
    });
  }

  return bound;
}

if (typeof document !== 'undefined') {
  const init = () => {
    bindEnvZipDownloadButtons(document);
    if (typeof window !== 'undefined') {
      window.__ENV_ZIP_DOWNLOADER__ = {
        downloadVerifiedZip,
        validateZipPayload,
        validateZipResponseHeaders,
        bindEnvZipDownloadButtons,
      };
    }
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
}
