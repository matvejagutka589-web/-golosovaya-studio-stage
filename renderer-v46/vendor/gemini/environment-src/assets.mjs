/**
 * Selective CC0 Asset Manager, GLB Normalizer, Photo-PBR Material Upgrader,
 * Bounded-Timeout Loader, Multi-Tier Mobile THREE.LOD Helper & GPU Memory Manager
 * for Golosovaya 3D Environments Library (15 Environments).
 *
 * All assets are verified CC0 1.0 Public Domain (Poly Haven) stored locally
 * under `env-library/assets/` with zero paid APIs and zero external runtime CDN calls.
 */

export const DEFAULT_ASSET_BASE_URL = '/env-library/assets';
export const DEFAULT_LOAD_TIMEOUT_MS = 8000;

/**
 * Per-environment selective asset manifest for all 15 realistic environments.
 * Only downloads/parses the models, PBR texture sets, and HDRI needed by the active scene.
 */
export const ENV_ASSET_MANIFEST = Object.freeze({
  'soviet-street': {
    hdri: 'evening_road_01_puresky',
    textures: [
      'asphalt_03',
      'precast_concrete_wall',
      'yellow_plaster',
      'worn_cracked_plaster',
      'rectangular_paving',
      'brick_4',
      'corrugated_iron',
      'bark_brown_01',
    ],
    models: [
      'street_lamp_02',
      'painted_wooden_bench',
      'utility_box_01',
      'water_manhole_cover',
      'covered_car',
      'metal_trash_can',
      'exterior_aircon_unit',
      'shrub_02',
    ],
  },
  'historic-city': {
    hdri: 'evening_road_01_puresky',
    textures: [
      'cobblestone_floor_08',
      'yellow_plaster',
      'worn_cracked_plaster',
      'rectangular_paving',
      'corrugated_iron',
      'bark_brown_01',
    ],
    models: [
      'street_lamp_02',
      'painted_wooden_bench',
      'water_manhole_cover',
      'utility_box_01',
      'metal_trash_can',
      'outdoor_table_chair_set_01',
      'shrub_02',
    ],
  },
  'modern-city': {
    hdri: 'evening_road_01_puresky',
    textures: [
      'asphalt_03',
      'rectangular_paving',
      'precast_concrete_wall',
      'gravel_embedded_concrete',
    ],
    models: [
      'painted_wooden_bench',
      'water_manhole_cover',
      'utility_box_01',
      'metal_trash_can',
      'outdoor_table_chair_set_01',
      'shrub_02',
      'shrub_03',
    ],
  },
  'executive-study': {
    hdri: 'fireplace',
    textures: [
      'herringbone_parquet',
      'american_walnut_veneer',
      'yellow_plaster',
      'marble_01',
      'velour_velvet',
    ],
    models: [
      'ArmChair_01',
      'Sofa_01',
      'Chandelier_01',
      'wooden_bookshelf_worn',
      'CoffeeTable_01',
      'WoodenTable_02',
      'book_encyclopedia_set_01',
      'mantel_clock_01',
      'marble_bust_01',
      'fancy_picture_frame_01',
      'ornate_mirror_01',
    ],
  },
  'russian-village': {
    hdri: 'evening_road_01_puresky',
    textures: [
      'stony_dirt_path',
      'forest_floor',
      'wood_planks_dirt',
      'brick_4',
      'corrugated_iron',
      'bark_brown_01',
    ],
    models: [
      'painted_wooden_bench',
      'wooden_bucket_01',
      'wooden_crate_01',
      'shrub_02',
      'shrub_03',
      'fern_02',
      'rock_moss_set_01',
      'tree_stump_01',
      'dead_tree_trunk',
    ],
  },
  'pine-forest': {
    hdri: 'forest_slope',
    textures: [
      'forest_floor',
      'stony_dirt_path',
      'wood_planks_dirt',
      'bark_brown_01',
    ],
    models: [
      'rock_moss_set_01',
      'rock_moss_set_02',
      'fern_02',
      'shrub_02',
      'shrub_03',
      'tree_stump_01',
      'dead_tree_trunk',
    ],
  },
  'urban-plaza': {
    hdri: 'evening_road_01_puresky',
    textures: [
      'cobblestone_floor_08',
      'asphalt_03',
      'rectangular_paving',
      'yellow_plaster',
      'worn_cracked_plaster',
      'precast_concrete_wall',
      'marble_01',
    ],
    models: [
      'street_lamp_02',
      'painted_wooden_bench',
      'water_manhole_cover',
      'utility_box_01',
      'covered_car',
      'metal_trash_can',
      'outdoor_table_chair_set_01',
      'shrub_02',
      'shrub_03',
    ],
  },
  'soviet-courtyard': {
    hdri: 'evening_road_01_puresky',
    textures: [
      'asphalt_03',
      'precast_concrete_wall',
      'brick_4',
      'worn_cracked_plaster',
      'rectangular_paving',
      'forest_floor',
      'bark_brown_01',
    ],
    models: [
      'street_lamp_02',
      'painted_wooden_bench',
      'utility_box_01',
      'water_manhole_cover',
      'covered_car',
      'metal_trash_can',
      'exterior_aircon_unit',
      'wooden_crate_01',
      'shrub_02',
      'shrub_03',
    ],
  },
  'cozy-apartment': {
    hdri: 'fireplace',
    textures: [
      'herringbone_parquet',
      'american_walnut_veneer',
      'yellow_plaster',
      'velour_velvet',
    ],
    models: [
      'Sofa_01',
      'ArmChair_01',
      'CoffeeTable_01',
      'WoodenTable_02',
      'wooden_bookshelf_worn',
      'book_encyclopedia_set_01',
      'mantel_clock_01',
      'fancy_picture_frame_01',
      'Chandelier_01',
    ],
  },
  'news-studio': {
    hdri: null,
    textures: [
      'precast_concrete_wall',
      'american_walnut_veneer',
      'marble_01',
      'herringbone_parquet',
    ],
    models: [
      'ArmChair_01',
      'CoffeeTable_01',
      'shrub_02',
    ],
  },
  'grand-library': {
    hdri: 'fireplace',
    textures: [
      'herringbone_parquet',
      'marble_01',
      'american_walnut_veneer',
      'yellow_plaster',
      'velour_velvet',
    ],
    models: [
      'wooden_bookshelf_worn',
      'book_encyclopedia_set_01',
      'ArmChair_01',
      'Chandelier_01',
      'marble_bust_01',
      'ornate_mirror_01',
      'mantel_clock_01',
      'fancy_picture_frame_01',
    ],
  },
  'train-station': {
    hdri: 'evening_road_01_puresky',
    textures: [
      'gravel_embedded_concrete',
      'rectangular_paving',
      'precast_concrete_wall',
      'brick_4',
      'corrugated_iron',
      'yellow_plaster',
    ],
    models: [
      'painted_wooden_bench',
      'utility_box_01',
      'street_lamp_02',
      'water_manhole_cover',
      'metal_trash_can',
      'vintage_suitcase',
      'hand_truck',
      'wooden_crate_01',
      'shrub_02',
    ],
  },
  'river-embankment': {
    hdri: 'evening_road_01_puresky',
    textures: [
      'cobblestone_floor_08',
      'rectangular_paving',
      'precast_concrete_wall',
      'yellow_plaster',
      'worn_cracked_plaster',
      'bark_brown_01',
    ],
    models: [
      'painted_wooden_bench',
      'street_lamp_02',
      'water_manhole_cover',
      'metal_trash_can',
      'outdoor_table_chair_set_01',
      'shrub_02',
      'shrub_03',
    ],
  },
  'mountain-lake': {
    hdri: 'evening_road_01_puresky',
    textures: [
      'forest_floor',
      'stony_dirt_path',
      'wood_planks_dirt',
      'bark_brown_01',
    ],
    models: [
      'rock_moss_set_01',
      'rock_moss_set_02',
      'fern_02',
      'shrub_02',
      'shrub_03',
      'tree_stump_01',
      'dead_tree_trunk',
    ],
  },
  'winter-taiga': {
    hdri: 'evening_road_01_puresky',
    textures: [
      'snow_02',
      'wood_planks_dirt',
      'bark_brown_01',
      'brick_4',
      'corrugated_iron',
    ],
    models: [
      'rock_moss_set_01',
      'rock_moss_set_02',
      'tree_stump_01',
      'dead_tree_trunk',
      'painted_wooden_bench',
    ],
  },
});

/**
 * Mapping from semantic material names in materials.mjs to Poly Haven CC0 photo PBR sets.
 */
const PHOTO_PBR_BINDINGS = [
  { mat: 'asphalt', tex: 'asphalt_03', repeat: [3.5, 24], color: 0xd0d3d8, normalScale: 1.25, roughness: 0.88, metalness: 0.05, envIntensity: 0.9 },
  { mat: 'sidewalk', tex: 'rectangular_paving', repeat: [2, 26], color: 0xe2dfd8, normalScale: 1.05, roughness: 0.9, metalness: 0.02, envIntensity: 0.65 },
  { mat: 'cobblestone', tex: 'cobblestone_floor_08', repeat: [5, 32], color: 0xd8d4cc, normalScale: 1.45, roughness: 0.82, metalness: 0.06, envIntensity: 0.85 },
  { mat: 'sovietPanel', tex: 'precast_concrete_wall', repeat: [3.2, 2.6], color: 0xd6d2c9, normalScale: 1.28, roughness: 0.92, metalness: 0.02, envIntensity: 0.58 },
  { mat: 'stuccoOchre', tex: 'yellow_plaster', repeat: [2.8, 2.2], color: 0xe2d0ae, normalScale: 1.12, roughness: 0.9, metalness: 0.02, envIntensity: 0.58 },
  { mat: 'stuccoTerracotta', tex: 'worn_cracked_plaster', repeat: [2.5, 2.2], color: 0xc2866b, normalScale: 1.32, roughness: 0.92, metalness: 0.02, envIntensity: 0.55 },
  { mat: 'stuccoCream', tex: 'worn_cracked_plaster', repeat: [2.6, 2.2], color: 0xe2d8c4, normalScale: 1.08, roughness: 0.88, metalness: 0.02, envIntensity: 0.58 },
  { mat: 'stuccoSage', tex: 'worn_cracked_plaster', repeat: [2.5, 2.2], color: 0xaabca6, normalScale: 1.12, roughness: 0.9, metalness: 0.02, envIntensity: 0.58 },
  { mat: 'brick', tex: 'brick_4', repeat: [3, 2.5], color: 0xd8cec5, normalScale: 1.35, roughness: 0.92, metalness: 0.02, envIntensity: 0.55 },
  { mat: 'stonePlinth', tex: 'precast_concrete_wall', repeat: [3.5, 1.2], color: 0x89857d, normalScale: 1.2, roughness: 0.9, metalness: 0.03, envIntensity: 0.55 },
  { mat: 'graniteParapet', tex: 'precast_concrete_wall', repeat: [4, 1.4], color: 0x998d83, normalScale: 1.18, roughness: 0.74, metalness: 0.06, envIntensity: 0.78 },
  { mat: 'roofSlate', tex: 'corrugated_iron', repeat: [4, 3], color: 0x596067, normalScale: 1.15, roughness: 0.56, metalness: 0.44, envIntensity: 0.92 },
  { mat: 'roofGreenMetal', tex: 'corrugated_iron', repeat: [4, 3], color: 0x415f51, normalScale: 1.1, roughness: 0.52, metalness: 0.42, envIntensity: 0.92 },
  { mat: 'parquet', tex: 'herringbone_parquet', repeat: [4.2, 4.8], color: 0xd8c3a6, normalScale: 0.75, roughness: 0.72, metalness: 0.0, envIntensity: 0.42 },
  { mat: 'woodWalnut', tex: 'american_walnut_veneer', repeat: [2, 2], color: 0xc29e7d, normalScale: 0.78, roughness: 0.52, metalness: 0.02, envIntensity: 0.65 },
  { mat: 'boiserie', tex: 'american_walnut_veneer', repeat: [4, 1.5], color: 0xb48c6a, normalScale: 0.85, roughness: 0.56, metalness: 0.02, envIntensity: 0.55 },
  { mat: 'interiorPlaster', tex: 'yellow_plaster', repeat: [2.8, 1.5], color: 0xc9c6b4, normalScale: 0.28, roughness: 0.92, metalness: 0.0, envIntensity: 0.42 },
  { mat: 'marbleMantel', tex: 'marble_01', repeat: [1.5, 1.5], color: 0xf4f0e8, normalScale: 0.42, roughness: 0.34, metalness: 0.02, envIntensity: 0.85 },
  { mat: 'velvetDrape', tex: 'velour_velvet', repeat: [2.4, 4.2], color: 0xdec8c0, normalScale: 0.88, roughness: 0.9, metalness: 0.0, envIntensity: 0.42 },
  { mat: 'forestFloor', tex: 'forest_floor', repeat: [26, 26], color: 0xc0bcab, normalScale: 1.35, roughness: 0.96, metalness: 0.0, envIntensity: 0.46 },
  { mat: 'dirtTrack', tex: 'stony_dirt_path', repeat: [1.8, 22], color: 0xd9ccb6, normalScale: 1.15, roughness: 0.95, metalness: 0.0, envIntensity: 0.44 },
  { mat: 'woodWeathered', tex: 'wood_planks_dirt', repeat: [2, 2], color: 0xc9bfb0, normalScale: 1.15, roughness: 0.9, metalness: 0.0, envIntensity: 0.55 },
  { mat: 'darkBark', tex: 'bark_brown_01', repeat: [2, 5], color: 0xc8beb4, normalScale: 1.4, roughness: 0.94, metalness: 0.0, envIntensity: 0.42 },
  { mat: 'snowGround', tex: 'snow_02', repeat: [22, 22], color: 0xf2f6fa, normalScale: 0.85, roughness: 0.82, metalness: 0.02, envIntensity: 0.72 },
  { mat: 'railwayBallast', tex: 'gravel_embedded_concrete', repeat: [4, 34], color: 0xc8c2b8, normalScale: 1.35, roughness: 0.94, metalness: 0.02, envIntensity: 0.5 },
];

const MATERIAL_MAP_SLOTS = [
  'map',
  'normalMap',
  'roughnessMap',
  'metalnessMap',
  'aoMap',
  'emissiveMap',
  'alphaMap',
  'bumpMap',
  'lightMap',
  'specularMap',
];

function disposeGlbTemplateEntry(entry) {
  if (!entry?.scene) return { geometries: 0, materials: 0, textures: 0 };
  const geos = new Set();
  const mats = new Set();
  const texs = new Set();
  entry.scene.traverse((obj) => {
    if (obj.geometry && !geos.has(obj.geometry)) {
      geos.add(obj.geometry);
      obj.geometry.dispose?.();
    }
    if (obj.material) {
      const list = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of list) {
        if (!m || mats.has(m)) continue;
        mats.add(m);
        for (const slot of MATERIAL_MAP_SLOTS) {
          const t = m[slot];
          if (t && !texs.has(t)) {
            texs.add(t);
            t.dispose?.();
          }
        }
        m.dispose?.();
      }
    }
  });
  return { geometries: geos.size, materials: mats.size, textures: texs.size };
}

function disposeMaterialPhotoPbrClones(mat) {
  if (!mat?.userData?.__photoPbrClones) return 0;
  let count = 0;
  for (const t of mat.userData.__photoPbrClones) {
    if (t && typeof t.dispose === 'function') {
      t.dispose();
      count++;
    }
  }
  mat.userData.__photoPbrClones = null;
  mat.userData.__photoPbrKey = null;
  mat.userData.__photoPbrTexId = null;
  return count;
}

/**
 * Fetches an ArrayBuffer with a hard AbortController timeout and optional external AbortSignal
 * so slow/stalled or superseded concurrent responses never hang or leak.
 */
export async function fetchArrayBufferWithTimeout(
  url,
  timeoutMs = DEFAULT_LOAD_TIMEOUT_MS,
  fetchImpl = null,
  externalSignal = null
) {
  const fn = fetchImpl || (typeof fetch === 'function' ? fetch : null);
  if (!fn) throw new Error('Fetch API unavailable');

  if (externalSignal?.aborted) {
    const abortErr = new Error(`Resource load aborted: ${url}`);
    abortErr.code = 'EABORTED';
    abortErr.name = 'AbortError';
    throw abortErr;
  }

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  let timer = null;
  let didTimeout = false;
  let didAbort = false;
  let onExternalAbort = null;

  try {
    const controlPromise = new Promise((_, reject) => {
      timer = setTimeout(() => {
        didTimeout = true;
        controller?.abort?.();
        const err = new Error(`Resource load timeout after ${timeoutMs}ms: ${url}`);
        err.code = 'ETIMEDOUT';
        reject(err);
      }, Math.max(50, timeoutMs));

      if (externalSignal) {
        onExternalAbort = () => {
          didAbort = true;
          controller?.abort?.();
          const err = new Error(`Resource load aborted: ${url}`);
          err.code = 'EABORTED';
          err.name = 'AbortError';
          reject(err);
        };
        externalSignal.addEventListener('abort', onExternalAbort, { once: true });
      }
    });

    const response = await Promise.race([
      fn(url, { signal: controller?.signal, credentials: 'same-origin' }),
      controlPromise,
    ]);

    if (!response || !response.ok) {
      throw new Error(`HTTP ${response?.status || 0} loading ${url}`);
    }
    return await Promise.race([response.arrayBuffer(), controlPromise]);
  } catch (err) {
    if (didTimeout) {
      const timeoutErr = new Error(`Resource load timeout after ${timeoutMs}ms: ${url}`);
      timeoutErr.code = 'ETIMEDOUT';
      throw timeoutErr;
    }
    if (didAbort || externalSignal?.aborted) {
      const abortErr = new Error(`Resource load aborted: ${url}`);
      abortErr.code = 'EABORTED';
      abortErr.name = 'AbortError';
      throw abortErr;
    }
    throw err;
  } finally {
    if (timer) clearTimeout(timer);
    if (externalSignal && onExternalAbort) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

/**
 * Helper to race a shared inflight entry against a caller's AbortSignal while tracking active waiters.
 * Only aborts the underlying load when ZERO active waiters remain.
 */
function awaitSharedInflight(entry, signal, abortedFallbackValue = null) {
  if (signal?.aborted) {
    return Promise.resolve(abortedFallbackValue);
  }
  entry.waiters += 1;
  let released = false;
  const release = () => {
    if (released) return;
    released = true;
    entry.waiters = Math.max(0, entry.waiters - 1);
    if (entry.waiters === 0 && !entry.finished) {
      entry.cancelled = true;
      entry.controller?.abort?.();
    }
  };

  if (!signal) {
    return entry.promise.finally(release);
  }

  return new Promise((resolve, reject) => {
    let settled = false;
    const onAbort = () => {
      if (settled) return;
      settled = true;
      release();
      resolve(abortedFallbackValue);
    };
    signal.addEventListener('abort', onAbort, { once: true });

    entry.promise.then(
      (val) => {
        if (settled) return;
        settled = true;
        signal.removeEventListener('abort', onAbort);
        release();
        resolve(val);
      },
      (err) => {
        if (settled) return;
        settled = true;
        signal.removeEventListener('abort', onAbort);
        release();
        reject(err);
      }
    );
  });
}

/**
 * Creates a selective CC0 asset manager that caches GLB templates, photo PBR sets, and HDRIs,
 * enforces bounded load timeouts, cancels stale concurrent switches, disposes late-arriving
 * timed-out/aborted GPU resources, builds 3-tier mobile LODs, and deterministically frees GPU memory.
 */
export function createAssetLibrary(THREE, {
  baseUrl = DEFAULT_ASSET_BASE_URL,
  GLTFLoader = null,
  RGBELoader = null,
  maxAnisotropy = 4,
  mobileQuality = false,
  timeoutMs = DEFAULT_LOAD_TIMEOUT_MS,
  fetchImpl = null,
} = {}) {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const gltfCache = new Map();
  const gltfInflight = new Map();
  const texCache = new Map();
  const texInflight = new Map();
  const hdriCache = new Map();
  const hdriInflight = new Map();
  const recentEnvOrder = [];
  const disposedTotals = {
    models: 0,
    textures: 0,
    hdris: 0,
    geometries: 0,
    materials: 0,
    clonedTextures: 0,
    abortedOrTimedOut: 0,
  };

  const isBrowser = typeof window !== 'undefined' && typeof document !== 'undefined';
  const textureLoader = isBrowser ? new THREE.TextureLoader() : null;
  const gltfLoader = (isBrowser || fetchImpl) && GLTFLoader ? new GLTFLoader() : null;
  const rgbeLoader = (isBrowser || fetchImpl) && RGBELoader ? new RGBELoader() : null;

  function loadSingleTexture(url, isColor, localTimeoutMs = timeoutMs, signal = null) {
    if (!textureLoader) return Promise.resolve({ tex: null, timedOut: false, aborted: false });
    if (signal?.aborted) return Promise.resolve({ tex: null, timedOut: false, aborted: true });
    return new Promise((resolve) => {
      let settled = false;
      let onAbort = null;
      const cleanup = () => {
        clearTimeout(timer);
        if (signal && onAbort) signal.removeEventListener('abort', onAbort);
      };
      const finish = (tex, timedOut = false, aborted = false) => {
        if (settled) {
          if (tex) {
            tex.dispose?.();
            disposedTotals.textures += 1;
            disposedTotals.abortedOrTimedOut += 1;
          }
          return;
        }
        settled = true;
        cleanup();
        resolve({ tex, timedOut, aborted });
      };
      const timer = setTimeout(() => finish(null, true, false), Math.max(50, localTimeoutMs));
      if (signal) {
        onAbort = () => finish(null, false, true);
        signal.addEventListener('abort', onAbort, { once: true });
      }
      textureLoader.load(
        url,
        (tex) => {
          if (settled || signal?.aborted) {
            tex?.dispose?.();
            disposedTotals.textures += 1;
            disposedTotals.abortedOrTimedOut += 1;
            if (!settled) finish(null, false, true);
            return;
          }
          tex.wrapS = THREE.RepeatWrapping;
          tex.wrapT = THREE.RepeatWrapping;
          tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
          tex.anisotropy = Math.min(maxAnisotropy, mobileQuality ? 2 : 8);
          tex.needsUpdate = true;
          finish(tex, false, false);
        },
        undefined,
        () => finish(null, false, false)
      );
    });
  }

  async function loadPbrTextureSet(texId, opts = {}) {
    if (!isBrowser && !fetchImpl) return null;
    if (opts.signal?.aborted) return null;
    if (texCache.has(texId)) return texCache.get(texId);

    const existing = texInflight.get(texId);
    if (existing && !existing.cancelled) {
      return awaitSharedInflight(existing, opts.signal, null);
    }

    const localTimeout = opts.timeoutMs ?? timeoutMs;
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const entry = { waiters: 0, cancelled: false, finished: false, controller, promise: null };

    entry.promise = (async () => {
      try {
        const prefix = `${cleanBase}/textures/${texId}`;
        const [diffR, norR, armR] = await Promise.all([
          loadSingleTexture(`${prefix}/diff.jpg`, true, localTimeout, controller?.signal),
          loadSingleTexture(`${prefix}/nor.jpg`, false, localTimeout, controller?.signal),
          loadSingleTexture(`${prefix}/arm.jpg`, false, localTimeout, controller?.signal),
        ]);
        const timedOut = diffR.timedOut || norR.timedOut || armR.timedOut;
        const cancelled = entry.cancelled || controller?.signal?.aborted;
        const set =
          !cancelled && diffR.tex
            ? { id: texId, map: diffR.tex, normalMap: norR.tex, armMap: armR.tex, timedOut }
            : null;
        if (set) {
          texCache.set(texId, set);
        } else {
          for (const t of [diffR.tex, norR.tex, armR.tex]) {
            if (t) {
              t.dispose?.();
              disposedTotals.textures += 1;
              if (cancelled || timedOut) disposedTotals.abortedOrTimedOut += 1;
            }
          }
        }
        return set;
      } finally {
        entry.finished = true;
        if (texInflight.get(texId) === entry) texInflight.delete(texId);
      }
    })();

    texInflight.set(texId, entry);
    return awaitSharedInflight(entry, opts.signal, null);
  }

  async function loadGlbTemplate(modelId, opts = {}) {
    if (!gltfLoader) return null;
    if (opts.signal?.aborted) return null;
    if (gltfCache.has(modelId)) return gltfCache.get(modelId);

    const existing = gltfInflight.get(modelId);
    if (existing && !existing.cancelled) {
      const res = await awaitSharedInflight(existing, opts.signal, { __aborted: true });
      return res && !res.__error && !res.__aborted ? res : null;
    }

    const localTimeout = opts.timeoutMs ?? timeoutMs;
    const url = `${cleanBase}/models/${modelId}.glb`;
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const entry = { waiters: 0, cancelled: false, finished: false, controller, promise: null };

    const disposeLateRoot = (parsed) => {
      const lateRoot = parsed?.scene || parsed?.scenes?.[0] || null;
      if (!lateRoot) return;
      const freed = disposeGlbTemplateEntry({ scene: lateRoot });
      disposedTotals.geometries += freed.geometries;
      disposedTotals.materials += freed.materials;
      disposedTotals.textures += freed.textures;
      disposedTotals.models += 1;
      disposedTotals.abortedOrTimedOut += 1;
    };

    entry.promise = (async () => {
      try {
        const buffer = await fetchArrayBufferWithTimeout(url, localTimeout, fetchImpl, controller?.signal);
        if (entry.cancelled || controller?.signal?.aborted) {
          return { __aborted: true };
        }
        const gltf = await new Promise((resolve, reject) => {
          let done = false;
          let onAbort = null;
          const cleanup = () => {
            clearTimeout(parseTimer);
            if (controller?.signal && onAbort) {
              controller.signal.removeEventListener('abort', onAbort);
            }
          };
          const parseTimer = setTimeout(() => {
            if (!done) {
              done = true;
              cleanup();
              const err = new Error(`GLB parse timeout after ${localTimeout}ms: ${modelId}`);
              err.code = 'ETIMEDOUT';
              reject(err);
            }
          }, Math.max(50, localTimeout));

          if (controller?.signal) {
            onAbort = () => {
              if (!done) {
                done = true;
                cleanup();
                const err = new Error(`GLB parse aborted: ${modelId}`);
                err.code = 'EABORTED';
                reject(err);
              }
            };
            controller.signal.addEventListener('abort', onAbort, { once: true });
          }

          gltfLoader.parse(
            buffer,
            `${cleanBase}/models/`,
            (parsed) => {
              if (done || entry.cancelled || controller?.signal?.aborted) {
                // Late-arriving parse after timeout or rapid-switch cancellation -> dispose immediately!
                disposeLateRoot(parsed);
                return;
              }
              done = true;
              cleanup();
              resolve(parsed);
            },
            (err) => {
              if (done) return;
              done = true;
              cleanup();
              reject(err);
            }
          );
        });

        const root = gltf.scene || gltf.scenes?.[0] || null;
        if (!root) return null;
        if (entry.cancelled || controller?.signal?.aborted) {
          disposeLateRoot(gltf);
          return { __aborted: true };
        }

        root.updateMatrixWorld(true);
        const isFoliage = /fern|shrub|plant|tree|leaf/i.test(modelId);
        root.traverse((obj) => {
          if (!obj.isMesh) return;
          obj.castShadow = true;
          obj.receiveShadow = true;
          if (obj.geometry) {
            obj.geometry.userData = obj.geometry.userData || {};
            obj.geometry.userData.__sharedGlbTemplate = true;
            obj.geometry.userData.__glbModelId = modelId;
          }
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of mats) {
            if (!m) continue;
            m.userData = m.userData || {};
            m.userData.__sharedGlbTemplate = true;
            m.userData.__glbModelId = modelId;
            if ('envMapIntensity' in m) {
              m.envMapIntensity = isFoliage ? 0.65 : 1.05;
            }
            if (isFoliage) {
              m.side = THREE.DoubleSide;
              if (m.map && m.transparent) {
                m.alphaTest = 0.38;
                m.transparent = false;
              }
            }
            if (m.map) m.map.anisotropy = Math.min(maxAnisotropy, mobileQuality ? 2 : 8);
          }
        });
        const box = new THREE.Box3().setFromObject(root);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);
        const templateEntry = { id: modelId, scene: root, box, size, center };
        gltfCache.set(modelId, templateEntry);
        return templateEntry;
      } catch (err) {
        return { __error: err, timedOut: err?.code === 'ETIMEDOUT', aborted: err?.code === 'EABORTED' };
      } finally {
        entry.finished = true;
        if (gltfInflight.get(modelId) === entry) gltfInflight.delete(modelId);
      }
    })();

    gltfInflight.set(modelId, entry);
    const res = await awaitSharedInflight(entry, opts.signal, { __aborted: true });
    return res && !res.__error && !res.__aborted ? res : null;
  }

  async function loadHdri(hdriId, renderer, opts = {}) {
    if (!rgbeLoader || !renderer) return null;
    if (opts.signal?.aborted) return null;
    if (hdriCache.has(hdriId)) return hdriCache.get(hdriId);

    const existing = hdriInflight.get(hdriId);
    if (existing && !existing.cancelled) {
      return awaitSharedInflight(existing, opts.signal, null);
    }

    const localTimeout = opts.timeoutMs ?? timeoutMs;
    const url = `${cleanBase}/hdri/${hdriId}.hdr`;
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const entry = { waiters: 0, cancelled: false, finished: false, controller, promise: null };

    entry.promise = (async () => {
      let equirectTex = null;
      let envRT = null;
      try {
        if (typeof rgbeLoader.parse === 'function') {
          const ab = await fetchArrayBufferWithTimeout(url, localTimeout, fetchImpl, controller?.signal);
          if (entry.cancelled || controller?.signal?.aborted) return null;
          const parsed = rgbeLoader.parse(ab);
          if (parsed && parsed.data && parsed.width && parsed.height) {
            equirectTex = new THREE.DataTexture(
              parsed.data,
              parsed.width,
              parsed.height,
              THREE.RGBAFormat,
              parsed.type || THREE.HalfFloatType
            );
            equirectTex.colorSpace = THREE.LinearSRGBColorSpace;
            equirectTex.minFilter = THREE.LinearFilter;
            equirectTex.magFilter = THREE.LinearFilter;
            equirectTex.generateMipmaps = false;
            equirectTex.flipY = true;
            equirectTex.needsUpdate = true;
          }
        }
        if (!equirectTex && !entry.cancelled && !controller?.signal?.aborted) {
          equirectTex = await new Promise((resolve) => {
            let settled = false;
            let onAbort = null;
            const cleanup = () => {
              clearTimeout(timer);
              if (controller?.signal && onAbort) {
                controller.signal.removeEventListener('abort', onAbort);
              }
            };
            const timer = setTimeout(() => {
              if (!settled) {
                settled = true;
                cleanup();
                resolve(null);
              }
            }, Math.max(50, localTimeout));
            if (controller?.signal) {
              onAbort = () => {
                if (!settled) {
                  settled = true;
                  cleanup();
                  resolve(null);
                }
              };
              controller.signal.addEventListener('abort', onAbort, { once: true });
            }
            rgbeLoader.load(
              url,
              (tex) => {
                if (settled || entry.cancelled || controller?.signal?.aborted) {
                  tex?.dispose?.();
                  disposedTotals.textures += 1;
                  disposedTotals.abortedOrTimedOut += 1;
                  return;
                }
                settled = true;
                cleanup();
                resolve(tex);
              },
              undefined,
              () => {
                if (!settled) {
                  settled = true;
                  cleanup();
                  resolve(null);
                }
              }
            );
          });
        }
        if (!equirectTex) return null;
        if (entry.cancelled || controller?.signal?.aborted) {
          equirectTex.dispose?.();
          disposedTotals.textures += 1;
          disposedTotals.abortedOrTimedOut += 1;
          return null;
        }

        equirectTex.mapping = THREE.EquirectangularReflectionMapping;
        const pmrem = new THREE.PMREMGenerator(renderer);
        pmrem.compileEquirectangularShader();
        envRT = pmrem.fromEquirectangular(equirectTex);
        pmrem.dispose();

        if (entry.cancelled || controller?.signal?.aborted) {
          envRT?.dispose?.();
          equirectTex?.dispose?.();
          disposedTotals.hdris += 1;
          disposedTotals.abortedOrTimedOut += 1;
          return null;
        }

        const hdriEntry = {
          id: hdriId,
          envMap: envRT.texture,
          envRT,
          background: equirectTex,
        };
        hdriCache.set(hdriId, hdriEntry);
        return hdriEntry;
      } catch {
        envRT?.dispose?.();
        equirectTex?.dispose?.();
        return null;
      } finally {
        entry.finished = true;
        if (hdriInflight.get(hdriId) === entry) hdriInflight.delete(hdriId);
      }
    })();

    hdriInflight.set(hdriId, entry);
    return awaitSharedInflight(entry, opts.signal, null);
  }

  /**
   * Selectively preloads ONLY the CC0 models, PBR textures, and HDRI needed for one environment,
   * bounded by `timeoutMs` and cancellable via `opts.signal` during rapid environment switching.
   */
  async function preloadForEnvironment(envId, renderer = null, opts = {}) {
    const manifest = ENV_ASSET_MANIFEST[envId];
    const localTimeout = opts.timeoutMs ?? timeoutMs;
    const signal = opts.signal || null;
    if (!manifest || (!isBrowser && !fetchImpl)) {
      return { loadedModels: 0, loadedTextures: 0, hdri: null, timedOut: [], failed: [], aborted: Boolean(signal?.aborted) };
    }
    if (signal?.aborted) {
      return { loadedModels: 0, loadedTextures: 0, hdri: null, timedOut: [], failed: [], aborted: true };
    }

    // Track LRU usage order
    const idx = recentEnvOrder.indexOf(envId);
    if (idx !== -1) recentEnvOrder.splice(idx, 1);
    recentEnvOrder.push(envId);

    const timedOut = [];
    const failed = [];

    const [models, textures, hdri] = await Promise.all([
      Promise.all(
        (manifest.models || []).map(async (id) => {
          const t0 = Date.now();
          const m = await loadGlbTemplate(id, { timeoutMs: localTimeout, signal });
          if (!m && !signal?.aborted) {
            if (Date.now() - t0 >= localTimeout - 40) timedOut.push(`model:${id}`);
            else failed.push(`model:${id}`);
          }
          return m;
        })
      ),
      Promise.all(
        (manifest.textures || []).map(async (id) => {
          const t = await loadPbrTextureSet(id, { timeoutMs: localTimeout, signal });
          if (!signal?.aborted) {
            if (!t) failed.push(`texture:${id}`);
            else if (t.timedOut) timedOut.push(`texture:${id}`);
          }
          return t;
        })
      ),
      manifest.hdri && renderer
        ? loadHdri(manifest.hdri, renderer, { timeoutMs: localTimeout, signal })
        : Promise.resolve(null),
    ]);

    return {
      loadedModels: models.filter(Boolean).length,
      loadedTextures: textures.filter(Boolean).length,
      hdri: signal?.aborted ? null : hdri,
      timedOut,
      failed,
      aborted: Boolean(signal?.aborted),
    };
  }

  /**
   * Upgrades materials from materials.mjs in place with loaded Poly Haven photo-scanned PBR maps.
   * Properly caches keys & disposes superseded cloned textures to prevent GPU texture leaks!
   */
  function applyPhotoPbrToMaterials(matLib) {
    if (!matLib || !matLib.all) return 0;
    let upgraded = 0;

    for (const b of PHOTO_PBR_BINDINGS) {
      const set = texCache.get(b.tex);
      const mat = matLib.all.get(b.mat);
      if (!set || !mat) continue;

      const bindingKey = `${b.tex}:${b.repeat[0]}x${b.repeat[1]}`;
      if (mat.userData.__photoPbrKey === bindingKey) {
        upgraded++;
        continue;
      }

      // Preserve procedural baseline once so we can safely restore if a texture set is evicted
      if (!mat.userData.__basePbrSnapshot) {
        mat.userData.__basePbrSnapshot = {
          map: mat.map || null,
          normalMap: mat.normalMap || null,
          bumpMap: mat.bumpMap || null,
          roughnessMap: mat.roughnessMap || null,
          aoMap: mat.aoMap || null,
          colorHex: mat.color ? mat.color.getHex() : 0xffffff,
          roughness: mat.roughness,
          metalness: mat.metalness,
          envMapIntensity: mat.envMapIntensity,
        };
      }

      // Dispose any previously cloned photo-PBR textures before binding new ones
      disposedTotals.clonedTextures += disposeMaterialPhotoPbrClones(mat);

      const cloneWithRepeat = (srcTex, isColor) => {
        if (!srcTex) return null;
        const t = srcTex.clone();
        t.wrapS = THREE.RepeatWrapping;
        t.wrapT = THREE.RepeatWrapping;
        t.repeat.set(b.repeat[0], b.repeat[1]);
        t.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        t.anisotropy = Math.min(maxAnisotropy, mobileQuality ? 2 : 8);
        t.needsUpdate = true;
        return t;
      };

      const diff = cloneWithRepeat(set.map, true);
      const nor = cloneWithRepeat(set.normalMap, false);
      const arm = cloneWithRepeat(set.armMap, false);
      const clones = [diff, nor, arm].filter(Boolean);

      if (diff) mat.map = diff;
      if (nor) {
        mat.normalMap = nor;
        mat.normalScale = new THREE.Vector2(b.normalScale, b.normalScale);
        mat.bumpMap = null;
      }
      if (arm) {
        mat.roughnessMap = arm;
        mat.aoMap = arm;
        mat.aoMapIntensity = 0.72;
      }
      mat.color.setHex(b.color);
      mat.roughness = b.roughness;
      mat.metalness = b.metalness;
      mat.envMapIntensity = b.envIntensity;
      mat.userData.__photoPbrClones = clones;
      mat.userData.__photoPbrKey = bindingKey;
      mat.userData.__photoPbrTexId = b.tex;
      mat.needsUpdate = true;
      upgraded++;
    }
    return upgraded;
  }

  /**
   * Releases and GPU-disposes cached GLB templates, PBR texture sets, cloned material maps,
   * and HDRI PMREM render targets not needed by the active (and optional LRU-retained) environments.
   */
  function releaseUnusedForEnvironment(keepEnvId, {
    maxCachedEnvs = mobileQuality ? 1 : 2,
    matLib = null,
  } = {}) {
    const keepIds = new Set();
    if (keepEnvId && ENV_ASSET_MANIFEST[keepEnvId]) {
      keepIds.add(keepEnvId);
    }
    for (let i = recentEnvOrder.length - 1; i >= 0 && keepIds.size < Math.max(1, maxCachedEnvs); i--) {
      if (ENV_ASSET_MANIFEST[recentEnvOrder[i]]) keepIds.add(recentEnvOrder[i]);
    }

    const keepModels = new Set();
    const keepTextures = new Set();
    const keepHdris = new Set();
    for (const eid of keepIds) {
      const m = ENV_ASSET_MANIFEST[eid];
      if (!m) continue;
      for (const mid of m.models || []) keepModels.add(mid);
      for (const tid of m.textures || []) keepTextures.add(tid);
      if (m.hdri) keepHdris.add(m.hdri);
    }

    let evictedModels = 0;
    let evictedTextures = 0;
    let evictedHdris = 0;

    for (const [mid, entry] of Array.from(gltfCache.entries())) {
      if (keepModels.has(mid)) continue;
      const freed = disposeGlbTemplateEntry(entry);
      disposedTotals.geometries += freed.geometries;
      disposedTotals.materials += freed.materials;
      disposedTotals.textures += freed.textures;
      disposedTotals.models += 1;
      gltfCache.delete(mid);
      evictedModels++;
    }

    // Restore procedural fallback & dispose cloned textures on matLib if their photo PBR set is evicted
    if (matLib?.all) {
      for (const mat of matLib.all.values()) {
        const boundTexId = mat.userData?.__photoPbrTexId;
        if (boundTexId && !keepTextures.has(boundTexId)) {
          disposedTotals.clonedTextures += disposeMaterialPhotoPbrClones(mat);
          const snap = mat.userData.__basePbrSnapshot;
          if (snap) {
            mat.map = snap.map;
            mat.normalMap = snap.normalMap;
            mat.bumpMap = snap.bumpMap;
            mat.roughnessMap = snap.roughnessMap;
            mat.aoMap = snap.aoMap;
            if (mat.color) mat.color.setHex(snap.colorHex);
            mat.roughness = snap.roughness;
            mat.metalness = snap.metalness;
            mat.envMapIntensity = snap.envMapIntensity;
            mat.needsUpdate = true;
          }
        }
      }
    }

    for (const [tid, set] of Array.from(texCache.entries())) {
      if (keepTextures.has(tid)) continue;
      set.map?.dispose?.();
      set.normalMap?.dispose?.();
      set.armMap?.dispose?.();
      texCache.delete(tid);
      disposedTotals.textures += 3;
      evictedTextures++;
    }

    for (const [hid, h] of Array.from(hdriCache.entries())) {
      if (keepHdris.has(hid)) continue;
      h.envRT?.dispose?.();
      h.background?.dispose?.();
      hdriCache.delete(hid);
      disposedTotals.hdris += 1;
      evictedHdris++;
    }

    return {
      keptEnvs: Array.from(keepIds),
      evictedModels,
      evictedTextures,
      evictedHdris,
    };
  }

  /**
   * Clones a cached GLB model, normalizes its height/scale, and anchors it cleanly
   * (default: bottom-center flush on y = 0). Returns null if the model wasn't loaded.
   */
  function instantiateGlb(modelId, {
    targetHeight = null,
    targetWidth = null,
    scale = 1,
    anchor = 'bottom',
    yOffset = 0,
    castShadow = true,
    receiveShadow = true,
  } = {}) {
    const entry = gltfCache.get(modelId);
    if (!entry) return null;

    const wrapper = new THREE.Group();
    wrapper.name = `glb-${modelId}`;
    const clone = entry.scene.clone(true);

    let s = scale;
    if (targetHeight && entry.size.y > 0.001) {
      s = (targetHeight / entry.size.y) * scale;
    } else if (targetWidth && entry.size.x > 0.001) {
      s = (targetWidth / entry.size.x) * scale;
    }

    clone.scale.setScalar(s);
    const ox = -entry.center.x * s;
    const oz = -entry.center.z * s;
    let oy = -entry.box.min.y * s;
    if (anchor === 'top') oy = -entry.box.max.y * s;
    else if (anchor === 'center') oy = -entry.center.y * s;

    clone.position.set(ox, oy + yOffset, oz);
    clone.traverse((obj) => {
      if (obj.isMesh) {
        obj.castShadow = castShadow;
        obj.receiveShadow = receiveShadow;
      }
    });
    wrapper.add(clone);
    return wrapper;
  }

  /**
   * Wraps multi-tier geometry levels in a standard Three.js LOD node with tighter mobile thresholds.
   */
  function createLodNode(levels) {
    const lod = new THREE.LOD();
    const distScale = mobileQuality ? 0.58 : 1.0;
    for (const lvl of levels) {
      if (lvl && lvl.object) {
        lod.addLevel(lvl.object, (lvl.distance || 0) * distScale);
      }
    }
    return lod;
  }

  /**
   * Full 3-tier Mobile-Friendly THREE.LOD wrapper for CC0 GLB props:
   *  - LOD0 (0m): Full photo-scanned CC0 GLB mesh
   *  - LOD1 (midDistance): Lightweight procedural geometry silhouette
   *  - LOD2 (cullDistance): Empty Object3D distance cull proxy for small/mid props on mobile
   */
  function createMobileLodGlb(modelId, glbOpts, {
    midFactory = null,
    midDistance = 24,
    cullDistance = 64,
    allowCull = true,
  } = {}) {
    const hi = instantiateGlb(modelId, glbOpts);
    const mid = midFactory ? midFactory() : null;
    if (hi) {
      const levels = [{ object: hi, distance: 0 }];
      if (mid) {
        levels.push({ object: mid, distance: midDistance });
      }
      if (allowCull && cullDistance > midDistance) {
        const emptyCull = new THREE.Object3D();
        emptyCull.name = `lod-cull-${modelId}`;
        levels.push({ object: emptyCull, distance: cullDistance });
      }
      return levels.length > 1 ? createLodNode(levels) : hi;
    }
    if (mid && allowCull && mobileQuality && cullDistance > 0) {
      const emptyCull = new THREE.Object3D();
      emptyCull.name = `lod-cull-fallback-${modelId}`;
      return createLodNode([
        { object: mid, distance: 0 },
        { object: emptyCull, distance: cullDistance },
      ]);
    }
    return mid || new THREE.Group();
  }

  function hasGlb(modelId) {
    return gltfCache.has(modelId);
  }

  function getHdri(hdriId) {
    return hdriCache.get(hdriId) || null;
  }

  function getLoadedSummary() {
    return {
      models: gltfCache.size,
      textures: texCache.size,
      hdris: hdriCache.size,
      mobileQuality,
      timeoutMs,
      disposedTotals: { ...disposedTotals },
    };
  }

  function dispose(matLib = null) {
    if (matLib?.all) {
      for (const mat of matLib.all.values()) {
        disposedTotals.clonedTextures += disposeMaterialPhotoPbrClones(mat);
      }
    }
    for (const entry of gltfCache.values()) {
      const freed = disposeGlbTemplateEntry(entry);
      disposedTotals.geometries += freed.geometries;
      disposedTotals.materials += freed.materials;
      disposedTotals.textures += freed.textures;
      disposedTotals.models += 1;
    }
    gltfCache.clear();

    for (const set of texCache.values()) {
      set.map?.dispose?.();
      set.normalMap?.dispose?.();
      set.armMap?.dispose?.();
      disposedTotals.textures += 3;
    }
    texCache.clear();

    for (const h of hdriCache.values()) {
      h.envRT?.dispose?.();
      h.background?.dispose?.();
      disposedTotals.hdris += 1;
    }
    hdriCache.clear();
    recentEnvOrder.length = 0;
  }

  return {
    preloadForEnvironment,
    loadPbrTextureSet,
    loadGlbTemplate,
    loadHdri,
    applyPhotoPbrToMaterials,
    releaseUnusedForEnvironment,
    instantiateGlb,
    createLodNode,
    createMobileLodGlb,
    hasGlb,
    getHdri,
    getLoadedSummary,
    dispose,
  };
}
