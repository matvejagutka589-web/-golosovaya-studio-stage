import assert from 'node:assert/strict';
import {bindObjectStorage} from '../worker/object-storage.js';

const values = new Map();
const metadata = new Map();
const FILES_KV = {
  async getWithMetadata(key) {
    return {value: values.get(key) ?? null, metadata: metadata.get(key) ?? null};
  },
  async put(key, value, options) {
    const bytes = typeof value === 'string' ? new TextEncoder().encode(value) : new Uint8Array(value);
    values.set(key, bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
    metadata.set(key, options?.metadata ?? null);
  },
  async delete(key) {
    values.delete(key);
    metadata.delete(key);
  }
};

const originalBucket = {get() { return 'original'; }};
assert.equal(bindObjectStorage({BUCKET: originalBucket}).BUCKET, originalBucket);

const env = bindObjectStorage({FILES_KV});
await env.BUCKET.put('audio/example', new Uint8Array([1, 2, 3]), {httpMetadata: {contentType: 'audio/wav'}});
const stored = await env.BUCKET.get('audio/example');
assert.deepEqual([...new Uint8Array(await new Response(stored.body).arrayBuffer())], [1, 2, 3]);
assert.equal(stored.httpMetadata.contentType, 'audio/wav');
assert.equal(await env.BUCKET.get('missing'), null);
await env.BUCKET.put('one', '1');
await env.BUCKET.put('two', '2');
await env.BUCKET.delete(['one', 'two']);
assert.equal(await env.BUCKET.get('one'), null);
assert.equal(await env.BUCKET.get('two'), null);

console.log('KV object-storage adapter tests passed.');
