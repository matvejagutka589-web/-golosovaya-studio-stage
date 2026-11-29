/**
 * CatalogRegistry — validates and merges built-in and external JSON resource manifests.
 * Enforces technical standard: schemaVersion, id, tags, capabilities, assets,
 * Three.js 0.180.0 / glTF 2.0, meters, Y-up, seconds, commercial-use-allowed license.
 */

export const SUPPORTED_MANIFEST_KINDS = Object.freeze([
  'environments',
  'humans-v2',
  'motions',
  'emotions',
  'props',
  'interactions',
]);

export function validateManifest(manifest) {
  const errors = [];
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
    return { valid: false, errors: ['Manifest must be a JSON object'] };
  }
  if (typeof manifest.schemaVersion !== 'string' || !/^1\.\d+\.\d+$/.test(manifest.schemaVersion)) {
    errors.push('schemaVersion must follow 1.x.y semver format');
  }
  if (typeof manifest.id !== 'string' || !/^[a-z0-9._-]{3,}$/.test(manifest.id)) {
    errors.push('id must be a lowercase identifier (>= 3 chars)');
  }
  if (!SUPPORTED_MANIFEST_KINDS.includes(manifest.kind)) {
    errors.push(`kind must be one of: ${SUPPORTED_MANIFEST_KINDS.join(', ')}`);
  }
  if (!Array.isArray(manifest.tags) || manifest.tags.length === 0) {
    errors.push('tags must be a non-empty array of strings');
  }
  if (!Array.isArray(manifest.capabilities) || manifest.capabilities.length === 0) {
    errors.push('capabilities must be a non-empty array of strings');
  }
  const cs = manifest.coordinateSystem;
  if (!cs || cs.units !== 'meters' || cs.upAxis !== 'Y' || cs.timeUnit !== 'seconds' || cs.format !== 'gltf-2.0') {
    errors.push('coordinateSystem must declare units="meters", upAxis="Y", timeUnit="seconds", format="gltf-2.0"');
  }
  if (!manifest.license || manifest.license.commercialUseAllowed !== true) {
    errors.push('license.commercialUseAllowed must be strictly true');
  }
  if (!Array.isArray(manifest.assets) || manifest.assets.length === 0) {
    errors.push('assets must be a non-empty array');
  } else {
    for (const [idx, asset] of manifest.assets.entries()) {
      if (!asset || typeof asset.id !== 'string' || asset.id.length < 2) {
        errors.push(`assets[${idx}].id is required`);
      }
      if (!asset || typeof asset.label !== 'string') {
        errors.push(`assets[${idx}].label is required`);
      }
      if (!asset || !Array.isArray(asset.tags)) {
        errors.push(`assets[${idx}].tags must be an array`);
      }
      if (!asset || !Array.isArray(asset.capabilities)) {
        errors.push(`assets[${idx}].capabilities must be an array`);
      }
    }
  }
  return { valid: errors.length === 0, errors };
}

export class CatalogRegistry {
  constructor() {
    this.manifests = new Map();
    this.byKind = Object.fromEntries(SUPPORTED_MANIFEST_KINDS.map((k) => [k, new Map()]));
  }

  /**
   * Register a built-in or external manifest. External manifests with the same asset id
   * override/extend existing entries while preserving schema guarantees.
   */
  registerManifest(manifest, { source = 'inline' } = {}) {
    const check = validateManifest(manifest);
    if (!check.valid) {
      throw new Error(`Invalid manifest "${manifest?.id || 'unknown'}": ${check.errors.join('; ')}`);
    }
    this.manifests.set(manifest.id, {
      id: manifest.id,
      kind: manifest.kind,
      schemaVersion: manifest.schemaVersion,
      title: manifest.title || manifest.id,
      tags: [...manifest.tags],
      capabilities: [...manifest.capabilities],
      license: { ...manifest.license },
      source,
      assetCount: manifest.assets.length,
    });
    const bucket = this.byKind[manifest.kind];
    for (const asset of manifest.assets) {
      bucket.set(asset.id, {
        ...asset,
        manifestId: manifest.id,
        manifestLicense: manifest.license.spdx,
        kind: manifest.kind,
      });
    }
    return this;
  }

  /**
   * Load an external JSON manifest from a URL (browser or Node 22 fetch).
   */
  async loadExternalManifest(url, fetcher = globalThis.fetch) {
    if (typeof fetcher !== 'function') {
      throw new Error('Fetch implementation is required to load external manifest');
    }
    const resp = await fetcher(url);
    if (!resp.ok) {
      throw new Error(`Failed to fetch manifest ${url}: HTTP ${resp.status}`);
    }
    const data = await resp.json();
    return this.registerManifest(data, { source: url });
  }

  getAll(kind) {
    const bucket = this.byKind[kind];
    return bucket ? Array.from(bucket.values()) : [];
  }

  getById(kind, id) {
    return this.byKind[kind]?.get(id) || null;
  }

  hasCapability(kind, capability) {
    return this.getAll(kind).some((a) => a.capabilities.includes(capability));
  }

  summary() {
    return {
      manifestCount: this.manifests.size,
      manifests: Array.from(this.manifests.values()),
      counts: Object.fromEntries(
        SUPPORTED_MANIFEST_KINDS.map((k) => [k, this.byKind[k].size])
      ),
    };
  }
}

const DEFAULT_MANIFEST_FILES = [
  'environments.manifest.json',
  'humans-v2.manifest.json',
  'motions.manifest.json',
  'emotions.manifest.json',
  'props.manifest.json',
  'interactions.manifest.json',
];

/**
 * Loads all default manifests cleanly in both Node.js and browser ESM environments.
 */
export async function createDefaultRegistry({
  baseUrl = null,
  externalManifests = [],
  fetcher = globalThis.fetch,
} = {}) {
  const registry = new CatalogRegistry();
  const isNode = typeof process !== 'undefined' && Boolean(process.versions?.node);

  if (baseUrl) {
    const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
    for (const file of DEFAULT_MANIFEST_FILES) {
      await registry.loadExternalManifest(`${normalizedBase}${file}`, fetcher);
    }
  } else if (isNode) {
    const { readFile } = await import('node:fs/promises');
    for (const file of DEFAULT_MANIFEST_FILES) {
      const url = new URL(`../manifests/${file}`, import.meta.url);
      const raw = await readFile(url, 'utf8');
      registry.registerManifest(JSON.parse(raw), { source: `builtin:${file}` });
    }
  } else {
    for (const file of DEFAULT_MANIFEST_FILES) {
      const url = new URL(`../manifests/${file}`, import.meta.url).href;
      await registry.loadExternalManifest(url, fetcher);
    }
  }

  for (const ext of externalManifests) {
    if (typeof ext === 'string') {
      await registry.loadExternalManifest(ext, fetcher);
    } else if (ext && typeof ext === 'object') {
      registry.registerManifest(ext, { source: 'external-object' });
    }
  }
  return registry;
}
