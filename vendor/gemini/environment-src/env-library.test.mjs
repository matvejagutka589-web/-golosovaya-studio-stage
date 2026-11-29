import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  ACTOR_CORRIDOR,
  DEFAULT_LOAD_TIMEOUT_MS,
  ENVIRONMENT_CATALOG,
  ENV_ASSET_MANIFEST,
  LIGHTING_PRESETS,
  STUDIO_ENV_CATALOG,
  createAssetLibrary,
  createMaterialLibrary,
  createSkyDome,
  createWeatherEffects,
  createTree,
  buildEnvironment,
  resolveEnvironmentId,
  supportsStudioEnvironment,
  mountStudioEnvironment,
  mountStudioEnvironmentAsync,
  applyStudioLighting,
  listFreeResourcesAttribution,
  fetchArrayBufferWithTimeout,
} from './index.mjs';
import {
  DEFAULT_ZIP_FILENAME,
  DEFAULT_CHUNK_BYTES,
  validateZipPayload,
  validateZipResponseHeaders,
  validateMp4Payload,
  validateMp4ResponseHeaders,
  computeSha256Hex,
  sha256PureJsHex,
  downloadZipInChunks,
  downloadVerifiedZip,
  downloadVerifiedMp4,
} from './zip-download.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ASSETS_DIR = path.join(HERE, 'assets');

const ALL_15_ENV_IDS = [
  'soviet-street',
  'historic-city',
  'modern-city',
  'executive-study',
  'russian-village',
  'pine-forest',
  'urban-plaza',
  'soviet-courtyard',
  'cozy-apartment',
  'news-studio',
  'grand-library',
  'train-station',
  'river-embankment',
  'mountain-lake',
  'winter-taiga',
];

test('compatible with Three.js 0.180.0', () => {
  assert.equal(String(THREE.REVISION), '180');
});

test('catalog includes all 15 realistic environment categories', () => {
  const ids = ENVIRONMENT_CATALOG.map((e) => e.id);
  for (const expected of ALL_15_ENV_IDS) {
    assert.ok(ids.includes(expected), `Missing environment: ${expected}`);
  }
  assert.equal(ENVIRONMENT_CATALOG.length, 15);
  assert.equal(STUDIO_ENV_CATALOG.length, 15);
});

test('every environment keeps central actor performance corridor strictly flat at y = 0', () => {
  for (const env of ENVIRONMENT_CATALOG) {
    for (let x = ACTOR_CORRIDOR.xMin; x <= ACTOR_CORRIDOR.xMax + 0.001; x += 0.4) {
      for (let z = ACTOR_CORRIDOR.zMin; z <= ACTOR_CORRIDOR.zMax + 0.001; z += 0.5) {
        const y = env.groundHeightAt(x, z);
        assert.ok(
          Math.abs(y) <= 0.001,
          `${env.id} groundHeightAt(${x.toFixed(2)}, ${z.toFixed(2)}) = ${y}, expected 0`
        );
      }
    }
  }
});

test('botanical trees (including winter snow-spruce) use THREE.LOD and zero ConeGeometry primitives', () => {
  const mats = createMaterialLibrary(THREE, { isSoftwareGl: true, maxAnisotropy: 4 });
  for (const kind of ['spruce', 'snow-spruce', 'birch', 'linden']) {
    const tree = createTree(THREE, mats, kind, 1.0, 123);
    let lodCount = 0;
    let coneCount = 0;
    tree.traverse((obj) => {
      if (obj.isLOD && obj.levels.length >= 2) {
        lodCount += 1;
      }
      if (obj.isMesh && obj.geometry && obj.geometry.type === 'ConeGeometry') {
        coneCount += 1;
      }
    });
    assert.ok(lodCount >= 1, `${kind} tree should contain a multi-level THREE.LOD node`);
    assert.equal(coneCount, 0, `${kind} tree must not use primitive ConeGeometry`);
  }
  mats.dispose();
});

test('CC0 asset manifest and ATTRIBUTION.json reference verified optimized local assets on disk', () => {
  const attrPath = path.join(ASSETS_DIR, 'ATTRIBUTION.json');
  assert.ok(fs.existsSync(attrPath), 'ATTRIBUTION.json must exist');
  const attr = JSON.parse(fs.readFileSync(attrPath, 'utf8'));
  assert.equal(attr.license, 'CC0-1.0');
  assert.ok(attr.models.length >= 24, 'Expected at least 24 CC0 GLB models');
  assert.ok(attr.textures.length >= 18, 'Expected at least 18 CC0 PBR texture sets');
  assert.ok(attr.hdris.length >= 3, 'Expected at least 3 CC0 HDRI maps');

  // Verify heavy GLB optimization budget (every GLB strictly under 950 KB)
  for (const m of attr.models) {
    const p = path.join(ASSETS_DIR, m.file);
    assert.ok(fs.existsSync(p), `Missing attributed GLB: ${p}`);
    const sz = fs.statSync(p).size;
    assert.ok(sz < 950 * 1024, `GLB ${m.id} exceeds 950 KB mobile budget: ${(sz / 1024).toFixed(1)} KB`);
  }

  for (const spec of ENVIRONMENT_CATALOG) {
    const manifest = ENV_ASSET_MANIFEST[spec.id];
    assert.ok(manifest, `ENV_ASSET_MANIFEST missing entry for ${spec.id}`);
    for (const modelKey of manifest.models || []) {
      const p = path.join(ASSETS_DIR, 'models', `${modelKey}.glb`);
      assert.ok(fs.existsSync(p), `Missing GLB model file: ${p}`);
    }
    for (const texKey of manifest.textures || []) {
      for (const mapName of ['diff.jpg', 'nor.jpg', 'arm.jpg']) {
        const p = path.join(ASSETS_DIR, 'textures', texKey, mapName);
        assert.ok(fs.existsSync(p), `Missing PBR texture map: ${p}`);
      }
    }
    if (manifest.hdri) {
      const p = path.join(ASSETS_DIR, 'hdri', `${manifest.hdri}.hdr`);
      assert.ok(fs.existsSync(p), `Missing HDRI file: ${p}`);
    }
  }
});

test('all 15 environments build cleanly with valid geometry, zero NaN transforms, and clean disposal', () => {
  const mats = createMaterialLibrary(THREE, { isSoftwareGl: true, maxAnisotropy: 4 });
  assert.ok(mats.all.size >= 55, 'Material library should contain rich PBR materials for all 15 scenes');

  for (const spec of ENVIRONMENT_CATALOG) {
    const built = buildEnvironment(THREE, mats, spec.id);
    assert.equal(built.id, spec.id);
    assert.ok(built.group.isGroup, `${spec.id} root should be a THREE.Group`);
    assert.ok(built.stats.meshes + built.stats.instancedMeshes >= 10, `${spec.id} should have rich composite detail`);
    assert.ok(built.stats.triangles >= 500, `${spec.id} should have detailed geometry`);

    // Verify finite transforms across the entire scene graph
    built.group.traverse((obj) => {
      for (const v of [
        obj.position.x,
        obj.position.y,
        obj.position.z,
        obj.scale.x,
        obj.scale.y,
        obj.scale.z,
        obj.rotation.x,
        obj.rotation.y,
        obj.rotation.z,
      ]) {
        assert.ok(Number.isFinite(v), `${spec.id} contains non-finite transform on ${obj.name || obj.type}`);
      }
    });

    if (spec.id === 'pine-forest' || spec.id === 'russian-village' || spec.id === 'winter-taiga' || spec.id === 'mountain-lake') {
      assert.ok(built.stats.instancedMeshes >= 2, `${spec.id} should optimize foliage via InstancedMesh`);
      assert.ok(built.stats.instances >= 40, `${spec.id} should populate dense instanced trees`);
    }

    built.update(1.5);
    const freed = built.dispose();
    assert.ok(freed.geometries > 0, `${spec.id} dispose() must free scene-local geometries`);
  }

  mats.dispose();
});

test('bounded load timeout aborts hanging fetches cleanly and preload falls back without hanging', async () => {
  assert.ok(DEFAULT_LOAD_TIMEOUT_MS >= 3000 && DEFAULT_LOAD_TIMEOUT_MS <= 15000);

  // Mock fetch that never resolves unless aborted
  const hangingFetch = (_url, opts) =>
    new Promise((_resolve, reject) => {
      opts?.signal?.addEventListener('abort', () => {
        const err = new Error('Aborted');
        err.name = 'AbortError';
        reject(err);
      });
    });

  await assert.rejects(
    () => fetchArrayBufferWithTimeout('/env-library/assets/models/street_lamp_02.glb', 80, hangingFetch),
    (err) => err && err.code === 'ETIMEDOUT'
  );

  // Mock GLTFLoader paired with hanging fetchImpl to verify preloadForEnvironment settles promptly
  class StubGltfLoader {
    parse(_buf, _path, onLoad) {
      onLoad({ scene: new THREE.Group() });
    }
  }
  const assets = createAssetLibrary(THREE, {
    GLTFLoader: StubGltfLoader,
    timeoutMs: 90,
    fetchImpl: hangingFetch,
  });

  const t0 = Date.now();
  const res = await assets.preloadForEnvironment('news-studio', null, { timeoutMs: 90 });
  const elapsed = Date.now() - t0;
  assert.ok(elapsed < 1200, `preloadForEnvironment should settle quickly on timeout, took ${elapsed}ms`);
  assert.equal(res.loadedModels, 0);
  assert.ok(res.timedOut.length >= 1, 'Expected timed-out models to be reported');
  assets.dispose();
});

test('3-tier mobile THREE.LOD and deterministic GPU cache eviction work cleanly', async () => {
  let disposedGeos = 0;
  let disposedMats = 0;

  class MockGltfLoader {
    parse(_buf, _path, onLoad) {
      const g = new THREE.Group();
      const geo = new THREE.BoxGeometry(1, 2, 1);
      const origGeoDispose = geo.dispose.bind(geo);
      geo.dispose = () => {
        disposedGeos += 1;
        origGeoDispose();
      };
      const mat = new THREE.MeshStandardMaterial({ color: 0x888888 });
      const origMatDispose = mat.dispose.bind(mat);
      mat.dispose = () => {
        disposedMats += 1;
        origMatDispose();
      };
      g.add(new THREE.Mesh(geo, mat));
      onLoad({ scene: g });
    }
  }

  const instantFetch = async () => new Response(new ArrayBuffer(16), { status: 200 });

  const mobileAssets = createAssetLibrary(THREE, {
    GLTFLoader: MockGltfLoader,
    mobileQuality: true,
    timeoutMs: 1000,
    fetchImpl: instantFetch,
  });

  await mobileAssets.preloadForEnvironment('soviet-street');
  assert.ok(mobileAssets.hasGlb('street_lamp_02'));

  // 3-tier mobile LOD: LOD0 (GLB), LOD1 (procedural mid), LOD2 (empty cull proxy) with 0.58x distances
  const lod = mobileAssets.createMobileLodGlb(
    'street_lamp_02',
    { targetHeight: 4.5 },
    {
      midFactory: () => new THREE.Mesh(new THREE.BoxGeometry(0.4, 4.5, 0.4), new THREE.MeshBasicMaterial()),
      midDistance: 30,
      cullDistance: 60,
    }
  );
  assert.equal(lod.isLOD, true, 'Mobile LOD wrapper must return THREE.LOD');
  assert.equal(lod.levels.length, 3, 'Mobile LOD must include 3 tiers (GLB, mid silhouette, distance cull)');
  assert.ok(Math.abs(lod.levels[1].distance - 30 * 0.58) < 0.01, 'Mobile LOD1 distance must scale by 0.58x');
  assert.ok(Math.abs(lod.levels[2].distance - 60 * 0.58) < 0.01, 'Mobile LOD2 cull distance must scale by 0.58x');

  // Switch to another environment and evict unused GLB templates
  await mobileAssets.preloadForEnvironment('executive-study');
  const evicted = mobileAssets.releaseUnusedForEnvironment('executive-study', { maxCachedEnvs: 1 });
  assert.ok(evicted.evictedModels >= 4, `Expected unused soviet-street GLBs evicted, got ${evicted.evictedModels}`);
  assert.equal(mobileAssets.hasGlb('covered_car'), false, 'Evicted soviet-street GLB must be removed from cache');
  assert.ok(disposedGeos >= 4, 'Eviction must call geometry.dispose() on evicted GLB templates');
  assert.ok(disposedMats >= 4, 'Eviction must call material.dispose() on evicted GLB templates');

  const summary = mobileAssets.getLoadedSummary();
  assert.ok(summary.disposedTotals.geometries >= 4);
  mobileAssets.dispose();
});

test('concurrent rapid environment switching aborts superseded loads and disposes late-arriving GPU resources', async () => {
  let disposedGeos = 0;
  let disposedMats = 0;
  const pendingResolvers = [];

  class DeferredMockGltfLoader {
    parse(_buf, _path, onLoad) {
      pendingResolvers.push(() => {
        const g = new THREE.Group();
        const geo = new THREE.BoxGeometry(1, 1, 1);
        const origG = geo.dispose.bind(geo);
        geo.dispose = () => {
          disposedGeos += 1;
          origG();
        };
        const mat = new THREE.MeshStandardMaterial({ color: 0x777777 });
        const origM = mat.dispose.bind(mat);
        mat.dispose = () => {
          disposedMats += 1;
          origM();
        };
        g.add(new THREE.Mesh(geo, mat));
        onLoad({ scene: g });
      });
    }
  }

  // Fast fetch so every GLB enters the deferred parse stage where aborts happen mid-flight
  const fastFetch = async () => new Response(new ArrayBuffer(16), { status: 200 });

  const assets = createAssetLibrary(THREE, {
    GLTFLoader: DeferredMockGltfLoader,
    timeoutMs: 2500,
    fetchImpl: fastFetch,
  });

  // Simulate 5 rapid overlapping environment switches where the first 4 are superseded
  const envs = ['soviet-street', 'executive-study', 'pine-forest', 'train-station', 'news-studio'];
  const controllers = envs.map(() => new AbortController());
  const promises = envs.map((envId, idx) =>
    assets.preloadForEnvironment(envId, null, { signal: controllers[idx].signal, timeoutMs: 2500 })
  );

  // Let fetches enter parse queue, then abort the first 4 switches while leaving 'news-studio' active
  await new Promise((r) => setTimeout(r, 25));
  for (let i = 0; i < 4; i++) {
    controllers[i].abort();
  }

  // Flush all deferred GLB parses (both superseded and active)
  await new Promise((r) => setTimeout(r, 15));
  while (pendingResolvers.length > 0) {
    const fn = pendingResolvers.shift();
    fn();
  }

  const results = await Promise.all(promises);
  for (let i = 0; i < 4; i++) {
    assert.equal(results[i].aborted, true, `Superseded load ${envs[i]} should report aborted: true`);
  }
  assert.equal(results[4].aborted, false, 'Winning news-studio preload must complete cleanly');
  assert.equal(assets.hasGlb('ArmChair_01'), true, 'Shared/active news-studio GLB must stay cached');
  assert.equal(assets.hasGlb('covered_car'), false, 'Superseded soviet-street-only GLB must NOT leak into cache');
  assert.equal(assets.hasGlb('fern_02'), false, 'Superseded pine-forest-only GLB must NOT leak into cache');
  assert.ok(disposedGeos >= 4, `Expected superseded late GLB geometries disposed, got ${disposedGeos}`);
  assert.ok(disposedMats >= 4, `Expected superseded late GLB materials disposed, got ${disposedMats}`);
  assert.ok(
    assets.getLoadedSummary().disposedTotals.abortedOrTimedOut >= 4,
    'disposedTotals.abortedOrTimedOut must account for disposed late-arriving resources'
  );

  assets.dispose();
});

test('late-resolving GLB parse after timeout disposes GPU resources deterministically', async () => {
  let lateGeoDisposed = 0;
  let lateMatDisposed = 0;
  let triggerLateParse = null;

  class SlowParseGltfLoader {
    parse(_buf, _path, onLoad) {
      triggerLateParse = () => {
        const g = new THREE.Group();
        const geo = new THREE.BoxGeometry(0.5, 0.5, 0.5);
        const og = geo.dispose.bind(geo);
        geo.dispose = () => {
          lateGeoDisposed += 1;
          og();
        };
        const mat = new THREE.MeshStandardMaterial({ color: 0x333333 });
        const om = mat.dispose.bind(mat);
        mat.dispose = () => {
          lateMatDisposed += 1;
          om();
        };
        g.add(new THREE.Mesh(geo, mat));
        onLoad({ scene: g });
      };
    }
  }

  const assets = createAssetLibrary(THREE, {
    GLTFLoader: SlowParseGltfLoader,
    timeoutMs: 60,
    fetchImpl: async () => new Response(new ArrayBuffer(16), { status: 200 }),
  });

  const res = await assets.preloadForEnvironment('news-studio', null, { timeoutMs: 60 });
  assert.ok(res.timedOut.length >= 1, 'Expected slow GLB parse to time out cleanly');
  assert.equal(assets.hasGlb('ArmChair_01'), false);

  // Now simulate the slow GLTFLoader.parse callback firing AFTER timeout
  assert.equal(typeof triggerLateParse, 'function');
  triggerLateParse();
  await new Promise((r) => setTimeout(r, 10));

  assert.ok(lateGeoDisposed >= 1, 'Late post-timeout GLB geometry must be immediately disposed');
  assert.ok(lateMatDisposed >= 1, 'Late post-timeout GLB material must be immediately disposed');
  assert.ok(assets.getLoadedSummary().disposedTotals.abortedOrTimedOut >= 1);
  assert.equal(assets.hasGlb('ArmChair_01'), false, 'Late post-timeout GLB must never enter cache');

  assets.dispose();
});

test('mountStudioEnvironmentAsync aborts cleanly without mutating scene when signal is already aborted', async () => {
  const scene = new THREE.Scene();
  const ac = new AbortController();
  ac.abort();

  await assert.rejects(
    () =>
      mountStudioEnvironmentAsync(scene, THREE, 'soviet-street', {
        isSoftwareGl: true,
        preloadAssets: false,
        signal: ac.signal,
      }),
    (err) => err && err.code === 'EABORTED'
  );
  assert.equal(scene.children.length, 0, 'Aborted mount must not leave stale groups in THREE.Scene');
});

test('Codex integration adapter mounts environments (sync + async), resolves all 15 aliases, and applies lighting + sky dome', async () => {
  assert.equal(resolveEnvironmentId('office'), 'executive-study');
  assert.equal(resolveEnvironmentId('forest'), 'pine-forest');
  assert.equal(resolveEnvironmentId('village'), 'russian-village');
  assert.equal(resolveEnvironmentId('ussr-street'), 'soviet-street');
  assert.equal(resolveEnvironmentId('dvor'), 'soviet-courtyard');
  assert.equal(resolveEnvironmentId('flat'), 'cozy-apartment');
  assert.equal(resolveEnvironmentId('tv-studio'), 'news-studio');
  assert.equal(resolveEnvironmentId('library'), 'grand-library');
  assert.equal(resolveEnvironmentId('vokzal'), 'train-station');
  assert.equal(resolveEnvironmentId('naberezhnaya'), 'river-embankment');
  assert.equal(resolveEnvironmentId('lake'), 'mountain-lake');
  assert.equal(resolveEnvironmentId('taiga'), 'winter-taiga');
  assert.equal(supportsStudioEnvironment('cabinet'), true);
  assert.equal(supportsStudioEnvironment('podcast'), true);
  assert.equal(supportsStudioEnvironment('non-existent-set-xyz'), false);

  const scene = new THREE.Scene();
  const lights = {
    sun: new THREE.DirectionalLight(0xffffff, 1),
    hemi: new THREE.HemisphereLight(0xffffff, 0x444444, 1),
    fill: new THREE.DirectionalLight(0xffffff, 0.5),
    interiorLamp: new THREE.PointLight(0xffcc88, 0),
  };

  const mounted = mountStudioEnvironment(scene, THREE, 'cabinet', { isSoftwareGl: true });
  assert.equal(mounted.id, 'executive-study');
  assert.equal(scene.children.includes(mounted.group), true);

  const sky = createSkyDome(THREE, 175);
  scene.add(sky.mesh);
  for (const weatherId of Object.keys(LIGHTING_PRESETS)) {
    applyStudioLighting(THREE, scene, lights, mounted.materials, weatherId, { isIndoor: false });
    sky.setWeather(weatherId, false);
    assert.equal(sky.mesh.visible, true);
  }
  applyStudioLighting(THREE, scene, lights, mounted.materials, 'sunset', { isIndoor: true });
  sky.setWeather('sunset', true);
  assert.equal(sky.mesh.visible, false);
  assert.ok(lights.interiorLamp.intensity > 0);

  sky.dispose();
  mounted.dispose();
  assert.equal(scene.children.includes(mounted.group), false);

  // Verify async selective mounting API in headless mode
  const asyncMounted = await mountStudioEnvironmentAsync(scene, THREE, 'winter-taiga', {
    isSoftwareGl: true,
    preloadAssets: false,
    timeoutMs: 4000,
  });
  assert.equal(asyncMounted.id, 'winter-taiga');
  assert.equal(scene.children.includes(asyncMounted.group), true);
  asyncMounted.dispose();
  assert.equal(scene.children.includes(asyncMounted.group), false);
});

test('all library resources are 100% free, commercially usable, and zero paid APIs', () => {
  const list = listFreeResourcesAttribution();
  assert.ok(list.length >= 3);
  for (const item of list) {
    assert.equal(item.commercialUse, true);
    assert.equal(item.paidApis, false);
    assert.equal(item.externalNetworkRequests, false);
  }
});

test('ZIP & MP4 downloaders reject HTML Cookie check, reject outdated v6.4 archive, and validate final-v8 signature + SHA-256', async () => {
  // 1. Rejects HTML Cookie check response by Content-Type
  const htmlHeadersRes = new Response('<!doctype html><html><title>Cookie check</title></html>', {
    status: 200,
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  });
  assert.equal(validateZipResponseHeaders(htmlHeadersRes).ok, false);
  assert.equal(validateMp4ResponseHeaders(htmlHeadersRes).ok, false);

  // 2. Rejects HTML Cookie check bytes even if Content-Type was spoofed
  const htmlBytes = new TextEncoder().encode('<!doctype html><html><body>Cookie check</body></html>');
  assert.equal(validateZipPayload(htmlBytes, { minBytes: 10 }).ok, false);
  assert.equal(validateMp4Payload(htmlBytes, { minBytes: 10 }).ok, false);

  // 3. Rejects arbitrary non-ZIP / non-MP4 binary payload
  assert.equal(validateZipPayload(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a]), { minBytes: 4 }).ok, false);
  assert.equal(validateMp4Payload(new Uint8Array(24), { minBytes: 12 }).ok, false);

  // 4. Explicitly rejects the old 26.8 MB v6.4 checkpoint archive as outdated
  const oldZipPath = path.join(HERE, '..', 'checkpoints', 'golosovaya-env-library-checkpoint-v6.4.zip');
  if (fs.existsSync(oldZipPath)) {
    const oldBuf = fs.readFileSync(oldZipPath);
    const oldCheck = validateZipPayload(new Uint8Array(oldBuf));
    assert.equal(oldCheck.ok, false, 'Old 26.8 MB v6.4 archive must be rejected by default v8 size floor');
  }

  // 5. Accepts the real public/golosovaya-env-library-final-v8.zip with exact SHA-256 + no-store + credentials
  const zipPath = path.join(HERE, '..', 'public', DEFAULT_ZIP_FILENAME);
  assert.ok(fs.existsSync(zipPath), `public/${DEFAULT_ZIP_FILENAME} must exist`);
  const zipBuf = fs.readFileSync(zipPath);
  assert.ok(zipBuf.byteLength > 35 * 1024 * 1024, `Expected >35 MB final-v8 ZIP, got ${zipBuf.byteLength}`);
  const expectedSha = crypto.createHash('sha256').update(zipBuf).digest('hex');

  const releaseMetaPath = path.join(HERE, 'release-v8.json');
  assert.ok(fs.existsSync(releaseMetaPath), 'env-library/release-v8.json must exist');
  const releaseMeta = JSON.parse(fs.readFileSync(releaseMetaPath, 'utf8'));
  assert.equal(releaseMeta.archive.filename, DEFAULT_ZIP_FILENAME);
  assert.equal(releaseMeta.archive.bytes, zipBuf.byteLength);
  assert.equal(releaseMeta.archive.entries, 150);
  assert.equal(releaseMeta.archive.sha256, expectedSha);

  let capturedOpts = null;
  const mockZipFetch = async (_url, opts) => {
    capturedOpts = opts;
    return new Response(zipBuf, {
      status: 200,
      headers: {
        'Content-Type': 'application/zip',
        'Content-Length': String(zipBuf.byteLength),
      },
    });
  };

  // Rejects SHA-256 mismatch even for a valid ZIP
  await assert.rejects(
    () =>
      downloadVerifiedZip({
        fetchImpl: mockZipFetch,
        expectedSha256: '0'.repeat(64),
        triggerSave: false,
      }),
    /SHA-256/
  );

  const result = await downloadVerifiedZip({
    fetchImpl: mockZipFetch,
    expectedBytes: zipBuf.byteLength,
    expectedSha256: expectedSha,
    triggerSave: false,
  });
  assert.equal(capturedOpts.credentials, 'include');
  assert.equal(capturedOpts.cache, 'no-store');
  assert.equal(result.ok, true);
  assert.equal(result.filename, DEFAULT_ZIP_FILENAME);
  assert.equal(result.signatureHex, '504b0304');
  assert.equal(result.sha256, expectedSha);
  assert.equal(result.bytes, zipBuf.byteLength);
  assert.equal(result.blobSize, zipBuf.byteLength);
  assert.equal(result.blobType, 'application/zip');

  // 6. Verifies all 3 MP4 demos through downloadVerifiedMp4
  assert.equal(releaseMeta.demos.length, 3);
  for (const demo of releaseMeta.demos) {
    const mp4Path = path.join(HERE, 'demos', demo.filename);
    const mp4Buf = fs.readFileSync(mp4Path);
    const mp4Sha = await computeSha256Hex(new Uint8Array(mp4Buf));
    assert.equal(mp4Sha, demo.sha256);
    const mp4Res = await downloadVerifiedMp4({
      url: `/env-library/demos/${demo.filename}`,
      filename: demo.filename,
      expectedBytes: mp4Buf.byteLength,
      expectedSha256: demo.sha256,
      fetchImpl: async () =>
        new Response(mp4Buf, {
          status: 200,
          headers: { 'Content-Type': 'video/mp4', 'Content-Length': String(mp4Buf.byteLength) },
        }),
      triggerSave: false,
    });
    assert.equal(mp4Res.ok, true);
    assert.equal(mp4Res.signatureAscii, 'ftyp');
    assert.equal(mp4Res.sha256, demo.sha256);
  }
});

test('day, evening, night, rain, and overcast lighting presets drive wet PBR clearcoat darkening and volumetric weather effects', () => {
  for (const id of ['clear', 'sunset', 'night', 'rain', 'overcast']) {
    assert.ok(LIGHTING_PRESETS[id], `Missing lighting preset: ${id}`);
  }

  const mats = createMaterialLibrary(THREE, { isSoftwareGl: true });
  const asphalt = mats.get('asphalt');
  const cobble = mats.get('cobblestone');
  assert.equal(asphalt.clearcoat, 0);
  assert.equal(asphalt.color.getHex(), 0xffffff);

  // Rain darkens porous road albedo and activates wet specular clearcoat
  mats.applyWeatherSurfaceState('rain');
  assert.ok(asphalt.clearcoat >= 0.45, 'Wet asphalt must enable clearcoat');
  assert.ok(asphalt.roughness <= 0.35, 'Wet asphalt roughness must drop');
  assert.ok(asphalt.color.getHex() !== 0xffffff, 'Wet asphalt diffuse albedo must physically darken');
  assert.ok(cobble.clearcoat >= 0.45, 'Wet cobblestone must enable clearcoat');

  // Restores dry matte state cleanly when switching back to clear
  mats.applyWeatherSurfaceState('clear');
  assert.equal(asphalt.clearcoat, 0);
  assert.equal(asphalt.color.getHex(), 0xffffff);
  assert.ok(asphalt.roughness >= 0.85);

  // Weather & volumetric effects lifecycle
  const fx = createWeatherEffects(THREE, { mobileQuality: false });
  fx.setWeather('rain', false, 'historic-city');
  const rainLines = fx.group.children.find((c) => c.isLineSegments);
  assert.ok(rainLines && rainLines.visible, 'Rain streaks must be visible outdoors in rain mode');
  const yBefore = rainLines.geometry.attributes.position.array[1];
  fx.update(0.25);
  const yAfter = rainLines.geometry.attributes.position.array[1];
  assert.notEqual(yBefore, yAfter, 'Rain streaks must animate smoothly on update(t)');

  fx.setWeather('rain', true, 'executive-study');
  assert.equal(rainLines.visible, false, 'Rain must never render indoors');

  fx.dispose();
  mats.dispose();
});

test('100% of binary resources in env-library match SHA-256 digests, byte sizes, and valid headers in MANIFEST.sha256.json and ATTRIBUTION.json', () => {
  const manifestPath = path.join(HERE, 'MANIFEST.sha256.json');
  assert.ok(fs.existsSync(manifestPath), 'env-library/MANIFEST.sha256.json must exist');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  assert.equal(manifest.algorithm, 'sha256');
  assert.ok(Array.isArray(manifest.files) && manifest.files.length >= 120);

  const BIN_EXTS = new Set(['.glb', '.jpg', '.jpeg', '.png', '.hdr', '.mp4', '.bin', '.ktx2']);
  const actualRelPaths = [];
  function walk(dir) {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) walk(full);
      else if (BIN_EXTS.has(path.extname(ent.name).toLowerCase())) {
        actualRelPaths.push(path.relative(HERE, full).replace(/\\/g, '/'));
      }
    }
  }
  walk(HERE);
  actualRelPaths.sort();

  const manifestMap = new Map(manifest.files.map((e) => [e.path, e]));
  assert.equal(
    manifestMap.size,
    actualRelPaths.length,
    `Manifest file count (${manifestMap.size}) must match actual binary files (${actualRelPaths.length})`
  );

  for (const rel of actualRelPaths) {
    const entry = manifestMap.get(rel);
    assert.ok(entry, `Missing SHA-256 manifest entry for ${rel}`);
    const full = path.join(HERE, rel);
    const buf = fs.readFileSync(full);
    assert.equal(buf.byteLength, entry.bytes, `Byte size mismatch for ${rel}`);
    const digest = crypto.createHash('sha256').update(buf).digest('hex');
    assert.equal(digest, entry.sha256, `SHA-256 mismatch for ${rel}`);

    const ext = path.extname(rel).toLowerCase();
    if (ext === '.glb') {
      assert.equal(buf.subarray(0, 4).toString('ascii'), 'glTF', `Invalid GLB magic in ${rel}`);
    } else if (ext === '.jpg' || ext === '.jpeg') {
      assert.equal(buf[0], 0xff);
      assert.equal(buf[1], 0xd8);
      assert.equal(buf[2], 0xff);
    } else if (ext === '.hdr') {
      assert.ok(buf.subarray(0, 10).toString('ascii').startsWith('#?RADIANCE'), `Invalid HDR magic in ${rel}`);
    } else if (ext === '.mp4') {
      assert.equal(buf.subarray(4, 8).toString('ascii'), 'ftyp', `Invalid MP4 ftyp header in ${rel}`);
    }
  }

  // Also verify ATTRIBUTION.json has matching SHA-256 on every CC0 model, HDRI, and PBR texture file
  const attr = JSON.parse(fs.readFileSync(path.join(ASSETS_DIR, 'ATTRIBUTION.json'), 'utf8'));
  for (const m of attr.models) {
    assert.match(m.sha256 || '', /^[0-9a-f]{64}$/, `Model ${m.id} missing sha256 in ATTRIBUTION.json`);
    const entry = manifestMap.get(`assets/${m.file}`);
    assert.equal(m.sha256, entry.sha256, `Model ${m.id} sha256 mismatch vs MANIFEST.sha256.json`);
  }
  for (const h of attr.hdris) {
    assert.match(h.sha256 || '', /^[0-9a-f]{64}$/, `HDRI ${h.id} missing sha256 in ATTRIBUTION.json`);
    const entry = manifestMap.get(`assets/${h.file}`);
    assert.equal(h.sha256, entry.sha256, `HDRI ${h.id} sha256 mismatch vs MANIFEST.sha256.json`);
  }
  for (const t of attr.textures) {
    assert.ok(t.files && t.files.diff && t.files.nor && t.files.arm, `Texture ${t.id} missing files sha256 map`);
    for (const kind of ['diff', 'nor', 'arm']) {
      const f = t.files[kind];
      assert.match(f.sha256 || '', /^[0-9a-f]{64}$/);
      const entry = manifestMap.get(`assets/${f.file}`);
      assert.equal(f.sha256, entry.sha256, `Texture ${t.id}/${kind} sha256 mismatch vs MANIFEST.sha256.json`);
    }
  }
});

test('three real 6-second H.264 MP4 camera motion demos exist in env-library/demos with valid MP4 structure', () => {
  const expectedDemos = [
    'soviet-street-evening-6s.mp4',
    'historic-city-rain-6s.mp4',
    'river-embankment-night-6s.mp4',
  ];
  for (const fname of expectedDemos) {
    const p = path.join(HERE, 'demos', fname);
    assert.ok(fs.existsSync(p), `Missing 6-second demo video: ${fname}`);
    const buf = fs.readFileSync(p);
    assert.ok(buf.byteLength > 1024 * 1024, `Demo video ${fname} unexpectedly small: ${buf.byteLength} bytes`);
    assert.equal(buf.subarray(4, 8).toString('ascii'), 'ftyp', `${fname} missing ISO BMFF ftyp box`);
    assert.ok(buf.includes(Buffer.from('moov')), `${fname} missing MP4 moov atom`);
  }
});

test('sha256PureJsHex matches node:crypto SHA-256 across empty, short, and multi-block payloads', () => {
  const samples = [
    Buffer.alloc(0),
    Buffer.from('abc', 'utf8'),
    Buffer.from('golosovaya-env-library-final-v8.zip'.repeat(17), 'utf8'),
    crypto.randomBytes(8192 + 57),
  ];
  for (const buf of samples) {
    const expected = crypto.createHash('sha256').update(buf).digest('hex');
    const actual = sha256PureJsHex(new Uint8Array(buf));
    assert.equal(actual, expected);
  }
});

test('chunked ZIP downloader transfers <= 6 MiB slices under Cloud Run 32 MiB cap, verifies SHA-256, and rejects mid-chunk Cookie check HTML', async () => {
  const zipPath = path.join(HERE, '..', 'public', DEFAULT_ZIP_FILENAME);
  const releaseMeta = JSON.parse(fs.readFileSync(path.join(HERE, 'release-v8.json'), 'utf8'));
  const zipBuf = fs.readFileSync(zipPath);
  const requests = [];

  const chunkedFetch = async (urlStr, opts) => {
    const parsed = new URL(urlStr, 'http://localhost:3000');
    const offset = Number.parseInt(parsed.searchParams.get('offset') || '0', 10);
    const length = Number.parseInt(parsed.searchParams.get('length') || String(zipBuf.byteLength), 10);
    const slice = zipBuf.subarray(offset, offset + length);
    requests.push({ offset, length: slice.byteLength, credentials: opts?.credentials, cache: opts?.cache });
    return new Response(slice, {
      status: 200,
      headers: {
        'Content-Type': 'application/zip',
        'Content-Length': String(slice.byteLength),
        'X-Total-Bytes': String(zipBuf.byteLength),
        'X-Chunk-Offset': String(offset),
        'X-Chunk-Length': String(slice.byteLength),
      },
    });
  };

  const result = await downloadVerifiedZip({
    fetchImpl: chunkedFetch,
    expectedBytes: zipBuf.byteLength,
    expectedSha256: releaseMeta.archive.sha256,
    chunkBytes: DEFAULT_CHUNK_BYTES,
    triggerSave: false,
  });

  assert.equal(result.ok, true);
  assert.equal(result.bytes, zipBuf.byteLength);
  assert.equal(result.sha256, releaseMeta.archive.sha256);
  assert.ok(result.chunksDownloaded >= 7, `Expected >= 7 chunks of 6 MiB, got ${result.chunksDownloaded}`);
  assert.equal(requests.length, result.chunksDownloaded);
  for (const r of requests) {
    assert.ok(r.length <= DEFAULT_CHUNK_BYTES, `Chunk exceeded 6 MiB: ${r.length}`);
    assert.equal(r.credentials, 'include');
    assert.equal(r.cache, 'no-store');
  }

  // Simulate HTML Cookie-check returned on chunk #2
  let callNum = 0;
  const htmlOnSecondChunk = async (urlStr) => {
    callNum += 1;
    if (callNum === 2) {
      return new Response('<!doctype html><html><title>Cookie check</title></html>', {
        status: 200,
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
      });
    }
    const parsed = new URL(urlStr, 'http://localhost:3000');
    const offset = Number.parseInt(parsed.searchParams.get('offset') || '0', 10);
    const length = Number.parseInt(parsed.searchParams.get('length') || String(1024), 10);
    return new Response(zipBuf.subarray(offset, offset + length), {
      status: 200,
      headers: { 'Content-Type': 'application/zip', 'Content-Length': String(length) },
    });
  };

  await assert.rejects(
    () =>
      downloadZipInChunks({
        totalBytes: 12 * 1024 * 1024,
        chunkBytes: DEFAULT_CHUNK_BYTES,
        fetchImpl: htmlOnSecondChunk,
      }),
    /HTML|Cookie/i
  );
});


