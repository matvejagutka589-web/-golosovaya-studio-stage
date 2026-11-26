// Keep the application storage API compatible with the original Sites/R2
// runtime while allowing the existing Cloudflare KV binding to be used.
function kvBucket(namespace) {
  return {
    async get(key) {
      const result = await namespace.getWithMetadata(key, {type: 'arrayBuffer'});
      if (result.value === null) return null;
      const contentType = result.metadata?.contentType;
      return {
        body: new Response(result.value).body,
        httpMetadata: contentType ? {contentType} : undefined
      };
    },

    async put(key, value, options = {}) {
      const contentType = options.httpMetadata?.contentType;
      const metadata = contentType ? {contentType} : undefined;
      await namespace.put(key, value, metadata ? {metadata} : undefined);
    },

    async delete(keys) {
      const values = Array.isArray(keys) ? keys : [keys];
      for (let offset = 0; offset < values.length; offset += 25) {
        await Promise.all(values.slice(offset, offset + 25).map(key => namespace.delete(key)));
      }
    }
  };
}

export function bindObjectStorage(env) {
  if (env.BUCKET || !env.FILES_KV) return env;
  return {...env, BUCKET: kvBucket(env.FILES_KV)};
}
