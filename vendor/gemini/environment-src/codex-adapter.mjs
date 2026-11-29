/**
 * Codex Integration Adapter for Golosovaya Studio (`unified-cloudflare` branch).
 *
 * Allows the primary developer (Codex) to drop any realistic 3D environment from
 * `/env-library/` straight into `motion-assets-entry.js` (`World.staticSet`) without
 * modifying human character rigs (`studio-realistic-cast.mjs`, `studio-face.mjs`,
 * `studio-gait.mjs`), voice, authentication, or payment modules.
 */

import { createMaterialLibrary } from './materials.mjs';
import { createAssetLibrary, DEFAULT_ASSET_BASE_URL, ENV_ASSET_MANIFEST } from './assets.mjs';
import {
  ENVIRONMENT_CATALOG,
  LIGHTING_PRESETS,
  ACTOR_CORRIDOR,
  buildEnvironment,
  getEnvironmentMeta,
} from './environments.mjs';

/**
 * Mapping between legacy Golosovaya studio set IDs (in `studio-architecture.mjs` /
 * `studio-outdoor.mjs`) and the new realistic PBR environment library IDs.
 */
export const STUDIO_SET_ALIASES = Object.freeze({
  'soviet-street': 'soviet-street',
  'ussr-street': 'soviet-street',
  'street-soviet': 'soviet-street',
  'historic-city': 'historic-city',
  'old-city': 'historic-city',
  'city-street': 'historic-city',
  'modern-city': 'modern-city',
  'downtown': 'modern-city',
  'executive-study': 'executive-study',
  'office': 'executive-study',
  'cabinet': 'executive-study',
  'study': 'executive-study',
  'russian-village': 'russian-village',
  'village': 'russian-village',
  'countryside': 'russian-village',
  'pine-forest': 'pine-forest',
  'forest': 'pine-forest',
  'woods': 'pine-forest',
  'urban-plaza': 'urban-plaza',
  'plaza': 'urban-plaza',
  'square': 'urban-plaza',
  'soviet-courtyard': 'soviet-courtyard',
  'courtyard': 'soviet-courtyard',
  'dvor': 'soviet-courtyard',
  'cozy-apartment': 'cozy-apartment',
  'apartment': 'cozy-apartment',
  'flat': 'cozy-apartment',
  'news-studio': 'news-studio',
  'studio': 'news-studio',
  'podcast': 'news-studio',
  'tv-studio': 'news-studio',
  'grand-library': 'grand-library',
  'library': 'grand-library',
  'reading-hall': 'grand-library',
  'train-station': 'train-station',
  'station': 'train-station',
  'platform': 'train-station',
  'railway': 'train-station',
  'vokzal': 'train-station',
  'river-embankment': 'river-embankment',
  'embankment': 'river-embankment',
  'riverfront': 'river-embankment',
  'naberezhnaya': 'river-embankment',
  'mountain-lake': 'mountain-lake',
  'lake': 'mountain-lake',
  'pier': 'mountain-lake',
  'winter-taiga': 'winter-taiga',
  'winter': 'winter-taiga',
  'taiga': 'winter-taiga',
  'snow-forest': 'winter-taiga',
});

export const STUDIO_ENV_CATALOG = ENVIRONMENT_CATALOG.map((env) => ({
  id: env.id,
  title: env.title,
  subtitle: env.subtitle,
  category: env.category,
  categoryLabel: env.categoryLabel,
  era: env.era,
  isIndoor: env.isIndoor,
  defaultWeather: env.defaultWeather,
  actorCorridor: env.actorCorridor,
}));

export function resolveEnvironmentId(idOrAlias) {
  if (!idOrAlias) return 'soviet-street';
  const key = String(idOrAlias).trim().toLowerCase();
  return STUDIO_SET_ALIASES[key] || (ENVIRONMENT_CATALOG.some((e) => e.id === key) ? key : null);
}

export function supportsStudioEnvironment(idOrAlias) {
  return resolveEnvironmentId(idOrAlias) !== null;
}

/**
 * Applies atmospheric sky, fog, sun, hemisphere, and fill lighting to any Three.js scene
 * and rig (matching `motion-assets-entry.js` light hierarchy).
 */
export function applyStudioLighting(THREE, scene, lights, mats, weatherId = 'clear', { isIndoor = false } = {}) {
  const preset = LIGHTING_PRESETS[weatherId] || LIGHTING_PRESETS.clear;
  scene.background = new THREE.Color(isIndoor ? 0x1b1916 : preset.sky);
  scene.fog = isIndoor
    ? new THREE.FogExp2(0x26211c, 0.012)
    : new THREE.FogExp2(preset.fog, preset.fogDensity);

  if (lights?.sun) {
    lights.sun.color.setHex(isIndoor ? 0xffe4be : preset.sunColor);
    lights.sun.intensity = isIndoor ? 1.85 : preset.sunIntensity;
    lights.sun.position.set(...(isIndoor ? [-6, 4.2, 2] : preset.sunPos));
  }
  if (lights?.hemi) {
    lights.hemi.color.setHex(isIndoor ? 0xfff0d4 : preset.hemiSky);
    lights.hemi.groundColor.setHex(isIndoor ? 0x4c3726 : preset.hemiGround);
    lights.hemi.intensity = isIndoor ? 0.92 : preset.hemiIntensity;
  }
  if (lights?.fill) {
    lights.fill.color.setHex(isIndoor ? 0xffcb8c : preset.fillColor);
    lights.fill.intensity = isIndoor ? 0.78 : preset.fillIntensity;
  }
  if (lights?.interiorLamp) {
    lights.interiorLamp.intensity = isIndoor ? (weatherId === 'night' ? 3.2 : 1.8) : 0;
  }
  if (lights?.streetWarmA) {
    lights.streetWarmA.intensity = !isIndoor && (weatherId === 'night' || weatherId === 'rain')
      ? (weatherId === 'night' ? 5.2 : 6.8)
      : 0;
  }
  if (lights?.streetWarmB) {
    lights.streetWarmB.intensity = !isIndoor && (weatherId === 'night' || weatherId === 'rain')
      ? (weatherId === 'night' ? 4.8 : 6.2)
      : 0;
  }
  if ('environmentIntensity' in scene) {
    scene.environmentIntensity = isIndoor
      ? 0.52
      : weatherId === 'night'
        ? 0.28
        : weatherId === 'rain'
          ? 0.38
          : weatherId === 'sunset'
            ? 0.78
            : 0.86;
  }

  mats?.setEmissiveScale?.(isIndoor ? Math.max(1.1, preset.emissiveScale) : preset.emissiveScale);
  mats?.applyWeatherSurfaceState?.(isIndoor ? 'clear' : weatherId);
  return preset;
}

/**
 * Mounts a realistic environment directly into any Three.js `scene`.
 * Returns `{ id, meta, group, stats, actorCorridor, groundHeightAt, update, dispose }`.
 */
export function mountStudioEnvironment(scene, THREE, idOrAlias, options = {}) {
  const resolvedId = resolveEnvironmentId(idOrAlias) || 'soviet-street';
  const ownMats = !options.materials;
  const mats =
    options.materials ||
    createMaterialLibrary(THREE, {
      isSoftwareGl: Boolean(options.isSoftwareGl),
      maxAnisotropy: options.maxAnisotropy ?? 4,
    });

  const env = buildEnvironment(THREE, mats, resolvedId, options);
  scene.add(env.group);

  return {
    ...env,
    actorCorridor: ACTOR_CORRIDOR,
    materials: mats,
    dispose() {
      scene.remove(env.group);
      env.dispose();
      if (ownMats) mats.dispose();
    },
  };
}

/**
 * Async Codex Integration Entry Point with selective CC0 GLB, Photo-PBR & HDRI loading,
 * bounded resource load timeouts, 3-tier mobile LOD, and automatic GPU cache eviction.
 */
export async function mountStudioEnvironmentAsync(scene, THREE, idOrAlias, options = {}) {
  const resolvedId = resolveEnvironmentId(idOrAlias) || 'soviet-street';
  const ownMats = !options.materials;
  const mats =
    options.materials ||
    createMaterialLibrary(THREE, {
      isSoftwareGl: Boolean(options.isSoftwareGl),
      maxAnisotropy: options.maxAnisotropy ?? 4,
    });

  const ownAssets = !options.assets;
  const assets =
    options.assets ||
    createAssetLibrary(THREE, {
      baseUrl: options.assetBaseUrl || DEFAULT_ASSET_BASE_URL,
      GLTFLoader: options.GLTFLoader || null,
      RGBELoader: options.RGBELoader || null,
      maxAnisotropy: options.maxAnisotropy ?? 4,
      mobileQuality: Boolean(options.mobileQuality),
      timeoutMs: options.timeoutMs ?? 8000,
    });

  const preload = await assets.preloadForEnvironment(resolvedId, options.renderer || null, {
    timeoutMs: options.timeoutMs,
    signal: options.signal || null,
  });
  if (options.signal?.aborted) {
    if (ownMats) mats.dispose();
    if (ownAssets) assets.dispose(mats);
    const err = new Error(`Environment mount aborted: ${resolvedId}`);
    err.code = 'EABORTED';
    err.name = 'AbortError';
    throw err;
  }
  assets.applyPhotoPbrToMaterials(mats);

  if (options.evictUnusedAssets !== false) {
    assets.releaseUnusedForEnvironment(resolvedId, {
      maxCachedEnvs: options.maxCachedEnvs ?? (options.mobileQuality ? 1 : 2),
      matLib: mats,
    });
  }

  if (preload.hdri?.envMap && scene) {
    scene.environment = preload.hdri.envMap;
  }

  const env = buildEnvironment(THREE, mats, resolvedId, { ...options, assets });
  scene.add(env.group);

  return {
    ...env,
    actorCorridor: ACTOR_CORRIDOR,
    materials: mats,
    assets,
    hdri: preload.hdri || null,
    preload,
    dispose() {
      scene.remove(env.group);
      env.dispose();
      if (ownMats) mats.dispose();
      if (ownAssets) assets.dispose(mats);
    },
  };
}

/**
 * Commercial-use license & zero-paid-API attribution manifest.
 * Covers all locally bundled Poly Haven CC0 1.0 assets + original procedural code.
 */
export function listFreeResourcesAttribution() {
  return [
    {
      name: 'Poly Haven CC0 3D Models, Photo-Scanned PBR Textures & 1K HDRIs (31 optimized GLBs, 18 PBR sets, 3 HDRIs)',
      license: 'CC0 1.0 Universal (Public Domain Dedication — unrestricted commercial use)',
      source: 'https://polyhaven.com/ (manifest in env-library/assets/ATTRIBUTION.json)',
      commercialUse: true,
      externalNetworkRequests: false,
      paidApis: false,
    },
    {
      name: 'Golosovaya Architectural Meshes, Botanical Curved-Bough Foliage & Procedural Weathering (15 Environments)',
      license: 'MIT / CC0-1.0 (100% original procedural synthesis)',
      commercialUse: true,
      externalNetworkRequests: false,
      paidApis: false,
    },
    {
      name: 'Three.js (WebGL 3D Engine)',
      license: 'MIT License',
      commercialUse: true,
      externalNetworkRequests: false,
      paidApis: false,
    },
  ];
}

export { getEnvironmentMeta, ACTOR_CORRIDOR, LIGHTING_PRESETS, ENV_ASSET_MANIFEST };
