/**
 * Interactive 3D Showcase Entry for Golosovaya Realistic 3D Environments Library.
 * Bundled via esbuild with Three.js 0.180.0 (zero external CDN requests, zero paid APIs).
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import {
  ENVIRONMENT_CATALOG,
  LIGHTING_PRESETS,
  ACTOR_CORRIDOR,
  ENV_ASSET_MANIFEST,
  DEFAULT_LOAD_TIMEOUT_MS,
  createAssetLibrary,
  createMaterialLibrary,
  createSkyDome,
  buildEnvironment,
  applyStudioLighting,
  resolveEnvironmentId,
} from './index.mjs';

function detectSoftwareWebGL(gl) {
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (!ext) return false;
    const rendererStr = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '');
    return /SwiftShader|llvmpipe|Software|Mesa OffScreen/i.test(rendererStr);
  } catch {
    return false;
  }
}

function createActorCorridorGuide() {
  const g = new THREE.Group();
  g.name = 'actor-corridor-guide';
  const w = ACTOR_CORRIDOR.xMax - ACTOR_CORRIDOR.xMin;
  const d = ACTOR_CORRIDOR.zMax - ACTOR_CORRIDOR.zMin;

  const pts = [
    new THREE.Vector3(-w / 2, 0.03, -d / 2),
    new THREE.Vector3(w / 2, 0.03, -d / 2),
    new THREE.Vector3(w / 2, 0.03, d / 2),
    new THREE.Vector3(-w / 2, 0.03, d / 2),
    new THREE.Vector3(-w / 2, 0.03, -d / 2),
  ];
  const borderGeo = new THREE.BufferGeometry().setFromPoints(pts);
  const borderMat = new THREE.LineBasicMaterial({ color: 0x38d996 });
  g.add(new THREE.Line(borderGeo, borderMat));

  const matMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(w, d),
    new THREE.MeshBasicMaterial({
      color: 0x38d996,
      transparent: true,
      opacity: 0.12,
      depthWrite: false,
    })
  );
  matMesh.rotation.x = -Math.PI * 0.5;
  matMesh.position.y = 0.024;
  g.add(matMesh);

  const scalePts = [
    new THREE.Vector3(0, 0.03, 0),
    new THREE.Vector3(0, 1.75, 0),
    new THREE.Vector3(-0.24, 1.45, 0),
    new THREE.Vector3(0.24, 1.45, 0),
  ];
  const scaleGeo = new THREE.BufferGeometry().setFromPoints(scalePts);
  g.add(new THREE.LineSegments(scaleGeo, new THREE.LineBasicMaterial({ color: 0xf4c554 })));

  g.visible = false;
  return g;
}

export function initEnvironmentShowcase() {
  const canvas = document.getElementById('env-canvas');
  if (!canvas) return;

  const probeCanvas = document.createElement('canvas');
  const probeGl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
  const isSoftwareGl = probeGl ? detectSoftwareWebGL(probeGl) : false;
  const isMobile = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent || '') || window.innerWidth < 768;

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: !isSoftwareGl,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  // Real cast shadows enabled on ALL devices (on software WebGL, cached on scene/weather change!)
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  if (isSoftwareGl) {
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
  }

  const scene = new THREE.Scene();

  // Fallback studio IBL via RoomEnvironment + PMREMGenerator (upgraded per scene with real CC0 .hdr!)
  const pmrem = new THREE.PMREMGenerator(renderer);
  const fallbackEnvRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = fallbackEnvRT.texture;
  scene.environmentIntensity = 0.72;
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.15, 320);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = !isSoftwareGl;
  controls.dampingFactor = 0.07;
  controls.maxPolarAngle = Math.PI * 0.495;
  controls.minDistance = 1.6;
  controls.maxDistance = 68;

  // Coherent studio lighting rig with tight high-contrast shadow frustum
  const sun = new THREE.DirectionalLight(0xfff3de, 2.75);
  sun.position.set(28, 38, 24);
  sun.castShadow = true;
  const shadowSize = isSoftwareGl || isMobile ? 1024 : 2048;
  sun.shadow.mapSize.set(shadowSize, shadowSize);
  sun.shadow.camera.near = 1.5;
  sun.shadow.camera.far = 110;
  sun.shadow.camera.left = -34;
  sun.shadow.camera.right = 34;
  sun.shadow.camera.top = 34;
  sun.shadow.camera.bottom = -34;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.032;
  scene.add(sun);

  const hemi = new THREE.HemisphereLight(0xc8dff4, 0x6f685c, 0.72);
  scene.add(hemi);

  const fill = new THREE.DirectionalLight(0xb4cbe3, 0.48);
  fill.position.set(-22, 16, -18);
  scene.add(fill);

  // Warm interior accent point light (active in executive-study only)
  const interiorLamp = new THREE.PointLight(0xffcf88, 0, 14, 1.4);
  interiorLamp.position.set(0, 3.3, -1.2);
  scene.add(interiorLamp);

  const lights = { sun, hemi, fill, interiorLamp };

  // Procedural Atmospheric Sky Dome (fallback & overcast/night backdrop)
  const skyDome = createSkyDome(THREE, 175);
  scene.add(skyDome.mesh);

  // Shared PBR Material Library + Selective CC0 Asset Library
  const maxAniso = renderer.capabilities.getMaxAnisotropy?.() || 4;
  const mats = createMaterialLibrary(THREE, { isSoftwareGl, maxAnisotropy: maxAniso });
  const assets = createAssetLibrary(THREE, {
    GLTFLoader,
    RGBELoader: HDRLoader,
    maxAnisotropy: maxAniso,
    mobileQuality: isMobile,
    timeoutMs: DEFAULT_LOAD_TIMEOUT_MS,
  });

  const corridorGuide = createActorCorridorGuide();
  scene.add(corridorGuide);

  const state = {
    envId: 'soviet-street',
    weatherId: 'sunset',
    camPreset: 'establishing',
    showCorridor: false,
    dockCollapsed: false,
    loading: false,
    loadedAssets: { models: 0, textures: 0, hdri: null },
  };

  let activeEnv = null;
  let activeHdri = null;
  let camAnim = null;
  let loadSeq = 0;
  let activeLoadController = null;
  let readyPromise = Promise.resolve();

  const gl = renderer.getContext();
  let renderPending = false;

  function afterDraw(cb) {
    if (isSoftwareGl && typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (!sync) return cb();
        const status = gl.clientWaitSync(sync, 0, 0);
        if (status === gl.WAIT_FAILED || status === gl.ALREADY_SIGNALED || status === gl.CONDITION_SATISFIED) {
          gl.deleteSync(sync);
          cb();
        } else {
          setTimeout(poll, 16);
        }
      };
      setTimeout(poll, 16);
    } else {
      requestAnimationFrame(cb);
    }
  }

  function renderFrame() {
    renderPending = false;
    if (camAnim) {
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.008, (now - camAnim.last) / 1000));
      camAnim.last = now;
      if (isSoftwareGl) {
        camera.position.copy(camAnim.pos);
        controls.target.copy(camAnim.target);
        camAnim = null;
      } else {
        camera.position.x = THREE.MathUtils.damp(camera.position.x, camAnim.pos.x, 7, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, camAnim.pos.y, 7, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, camAnim.pos.z, 7, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, camAnim.target.x, 7, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, camAnim.target.y, 7, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, camAnim.target.z, 7, dt);
        if (
          camera.position.distanceTo(camAnim.pos) < 0.03 &&
          controls.target.distanceTo(camAnim.target) < 0.03
        ) {
          camera.position.copy(camAnim.pos);
          controls.target.copy(camAnim.target);
          camAnim = null;
        }
      }
    }

    controls.update();
    scene.traverse((obj) => {
      if (obj.isLOD) obj.update(camera);
    });
    renderer.render(scene, camera);

    if (camAnim) {
      requestRender();
    }
  }

  function requestRender() {
    if (renderPending) return;
    renderPending = true;
    afterDraw(renderFrame);
  }

  controls.addEventListener('start', () => {
    camAnim = null;
  });
  controls.addEventListener('change', requestRender);

  // UI elements
  const titleEl = document.getElementById('hud-title');
  const subtitleEl = document.getElementById('hud-subtitle');
  const statsEl = document.getElementById('hud-stats');
  const envTabsEl = document.getElementById('env-tabs');
  const camRowEl = document.getElementById('cam-presets');
  const weatherRowEl = document.getElementById('weather-presets');
  const corridorBtn = document.getElementById('btn-corridor');
  const dockEl = document.getElementById('bottom-dock');
  const toggleDockBtn = document.getElementById('btn-toggle-dock');

  function updateHud() {
    if (!activeEnv) return;
    const m = activeEnv.meta;
    if (titleEl) titleEl.textContent = m.title;
    if (subtitleEl) subtitleEl.textContent = `${m.categoryLabel} · ${m.era} · ${m.subtitle}`;
    if (statsEl) {
      const s = activeEnv.stats;
      const instTxt = s.instances > 0 ? ` · ${s.instances} инстансов` : '';
      const assetSummary = state.loading
        ? ' · загрузка CC0 PBR/GLB...'
        : state.loadedAssets.models > 0 || state.loadedAssets.textures > 0
          ? ` · CC0: ${state.loadedAssets.models} GLB, ${state.loadedAssets.textures} PBR, HDRI`
          : '';
      const lodLabel = isMobile ? ' · Mobile LOD' : '';
      statsEl.textContent = `Three.js r${THREE.REVISION} · ${(s.triangles / 1000).toFixed(1)}k трис${instTxt}${assetSummary}${lodLabel}`;
    }

    envTabsEl?.querySelectorAll('button[data-env]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.env === state.envId);
    });
    weatherRowEl?.querySelectorAll('button[data-weather]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.weather === state.weatherId);
    });
    if (corridorBtn) {
      corridorBtn.classList.toggle('active', state.showCorridor);
    }

    if (camRowEl) {
      camRowEl.innerHTML = '';
      for (const [key, preset] of Object.entries(m.cameraPresets)) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'dock-btn' + (state.camPreset === key ? ' active' : '');
        b.dataset.cam = key;
        b.textContent = preset.label;
        b.addEventListener('click', () => setCameraPreset(key, false));
        camRowEl.appendChild(b);
      }
    }
  }

  function setCameraPreset(presetKey, instant = false) {
    if (!activeEnv) return;
    const presets = activeEnv.meta.cameraPresets;
    const chosen = presets[presetKey] || presets.establishing;
    state.camPreset = presets[presetKey] ? presetKey : 'establishing';

    const nextPos = new THREE.Vector3(...chosen.pos);
    const nextTarget = new THREE.Vector3(...chosen.target);
    if (instant || isSoftwareGl) {
      camAnim = null;
      camera.position.copy(nextPos);
      controls.target.copy(nextTarget);
      controls.update();
      scene.traverse((obj) => {
        if (obj.isLOD) obj.update(camera);
      });
      updateHud();
      renderer.render(scene, camera);
      return;
    } else {
      camAnim = { pos: nextPos, target: nextTarget, last: performance.now() };
    }
    updateHud();
    requestRender();
  }

  function applyShadowFrustum(isIndoor) {
    const d = isIndoor ? 8.5 : 34;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.camera.near = isIndoor ? 0.5 : 2;
    sun.shadow.camera.far = isIndoor ? 26 : 110;
    sun.shadow.camera.updateProjectionMatrix();
    renderer.shadowMap.needsUpdate = true;
  }

  function setWeather(weatherId) {
    if (!LIGHTING_PRESETS[weatherId]) return;
    state.weatherId = weatherId;
    const isIndoor = Boolean(activeEnv?.meta?.isIndoor);
    const preset = applyStudioLighting(THREE, scene, lights, mats, weatherId, { isIndoor });

    // Apply real CC0 HDRI IBL + photorealistic sky background when available
    const envId = state.envId;
    const isForest = envId === 'pine-forest';
    const isWinter = envId === 'winter-taiga';
    const isAlpine = envId === 'mountain-lake';
    const isNewsStudio = envId === 'news-studio';
    const isLibrary = envId === 'grand-library';
    const isApartment = envId === 'cozy-apartment';
    const isEmbankment = envId === 'river-embankment';

    if (activeHdri?.envMap) {
      scene.environment = activeHdri.envMap;
      if (!isIndoor && activeHdri.background && (weatherId === 'clear' || weatherId === 'sunset')) {
        scene.background = activeHdri.background;
        scene.backgroundBlurriness = isForest || isWinter ? 0.06 : 0.02;
        scene.backgroundIntensity = isForest ? 0.72 : isWinter ? 0.92 : weatherId === 'sunset' ? 0.88 : 1.02;
        skyDome.mesh.visible = false;
      } else {
        skyDome.setWeather(weatherId, isIndoor);
      }
    } else {
      scene.environment = fallbackEnvRT.texture;
      skyDome.setWeather(weatherId, isIndoor);
    }

    // Calibrated cinematic lighting contrast & natural atmospheric perspective per environment
    if (isNewsStudio) {
      scene.environment = fallbackEnvRT.texture;
      scene.background = new THREE.Color(0x0c1320);
      scene.fog = new THREE.FogExp2(0x0c1320, 0.008);
      scene.environmentIntensity = 0.42;
      sun.color.setHex(0xedf4ff);
      sun.position.set(4.8, 6.4, 5.2);
      sun.intensity = 1.65;
      hemi.color.setHex(0xc2dcf8);
      hemi.groundColor.setHex(0x1f2838);
      hemi.intensity = 0.58;
      fill.color.setHex(0x8ec8ff);
      fill.intensity = 0.52;
      interiorLamp.color.setHex(0xd6eeff);
      interiorLamp.intensity = 0.65;
      renderer.toneMappingExposure = 1.04;
    } else if (isLibrary) {
      scene.environmentIntensity = 0.54;
      sun.color.setHex(0xffe1b0);
      sun.intensity = 1.85;
      hemi.intensity = 0.56;
      interiorLamp.color.setHex(0xffd28c);
      interiorLamp.intensity = 1.45;
      renderer.toneMappingExposure = 1.05;
    } else if (isApartment) {
      scene.environmentIntensity = 0.5;
      sun.color.setHex(0xffddb0);
      sun.intensity = 1.62;
      hemi.intensity = 0.55;
      interiorLamp.color.setHex(0xffcb80);
      interiorLamp.intensity = 1.48;
      renderer.toneMappingExposure = 1.03;
    } else if (isIndoor) {
      scene.environmentIntensity = 0.5;
      sun.color.setHex(0xffe0b2);
      sun.intensity = 1.62;
      hemi.intensity = 0.52;
      renderer.toneMappingExposure = 1.02;
    } else if (isWinter) {
      scene.environmentIntensity = weatherId === 'night' ? 0.24 : 0.68;
      sun.color.setHex(weatherId === 'sunset' ? 0xffbf82 : 0xffeed6);
      sun.position.set(24, 21, 18);
      sun.intensity = weatherId === 'night' ? 0.55 : weatherId === 'overcast' ? 1.55 : 2.65;
      hemi.color.setHex(weatherId === 'night' ? 0x3b4d68 : 0xc4ddf6);
      hemi.groundColor.setHex(weatherId === 'night' ? 0x24303e : 0x8ea4bc);
      hemi.intensity = weatherId === 'night' ? 0.28 : 0.68;
      scene.fog = new THREE.FogExp2(
        weatherId === 'night' ? 0x16202c : weatherId === 'sunset' ? 0xbeaab8 : 0xc5d8ea,
        0.011
      );
      renderer.toneMappingExposure = weatherId === 'night' ? 1.04 : 0.94;
    } else if (isAlpine) {
      scene.environmentIntensity = weatherId === 'night' ? 0.25 : 0.78;
      sun.color.setHex(weatherId === 'sunset' ? 0xffbb7c : 0xfff2dc);
      sun.position.set(26, 28, 22);
      sun.intensity = weatherId === 'night' ? 0.5 : weatherId === 'overcast' ? 1.65 : 2.95;
      hemi.color.setHex(weatherId === 'night' ? 0x394b66 : 0xbdd8f2);
      hemi.groundColor.setHex(weatherId === 'night' ? 0x202830 : 0x5f6b64);
      hemi.intensity = weatherId === 'night' ? 0.26 : 0.66;
      scene.fog = new THREE.FogExp2(
        weatherId === 'night' ? 0x121b26 : weatherId === 'sunset' ? 0xc29880 : 0xa9c5dc,
        0.0068
      );
      renderer.toneMappingExposure = weatherId === 'night' ? 1.05 : 0.99;
    } else if (isForest && weatherId === 'clear') {
      scene.environmentIntensity = 0.68;
      sun.color.setHex(0xffe7b8);
      sun.position.set(22, 24, 16);
      sun.intensity = 3.15;
      hemi.intensity = 0.52;
      scene.fog = new THREE.FogExp2(0x6b8272, 0.014);
      renderer.toneMappingExposure = 0.99;
    } else if (weatherId === 'night') {
      scene.environmentIntensity = 0.24;
      renderer.toneMappingExposure = 1.06;
    } else if (weatherId === 'sunset') {
      scene.environmentIntensity = 0.8;
      sun.intensity = 3.1;
      hemi.intensity = 0.56;
      if (isEmbankment) scene.fog = new THREE.FogExp2(0xc99c7c, 0.0082);
      renderer.toneMappingExposure = 0.99;
    } else {
      scene.environmentIntensity = 0.84;
      sun.intensity = 2.85;
      hemi.intensity = 0.64;
      if (isEmbankment) scene.fog = new THREE.FogExp2(0xb8cad8, 0.008);
      renderer.toneMappingExposure = preset.exposure;
    }

    applyShadowFrustum(isIndoor);
    updateHud();
    requestRender();
  }

  async function selectEnvAsync(idOrAlias, { weather = null, cam = 'establishing', instantCam = true } = {}) {
    const seq = ++loadSeq;
    // Immediately cancel any superseded in-flight async environment preload
    if (activeLoadController) {
      activeLoadController.abort();
      activeLoadController = null;
    }
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    activeLoadController = controller;

    const resolved = resolveEnvironmentId(idOrAlias) || 'soviet-street';
    state.envId = resolved;
    state.loading = true;
    updateHud();

    // Selectively preload ONLY the CC0 GLBs, photo PBR textures, and HDRI for this environment (bounded timeout + AbortSignal)
    const preload = await assets.preloadForEnvironment(resolved, renderer, {
      timeoutMs: DEFAULT_LOAD_TIMEOUT_MS,
      signal: controller?.signal || null,
    });
    if (seq !== loadSeq || controller?.signal?.aborted || preload.aborted) {
      return; // superseded by newer selection; late resources disposed inside assets.mjs
    }
    if (activeLoadController === controller) {
      activeLoadController = null;
    }

    if (activeEnv) {
      scene.remove(activeEnv.group);
      activeEnv.dispose();
      activeEnv = null;
    }

    // Evict stale GLB templates, PBR texture sets, cloned maps, and HDRIs to keep GPU memory bounded
    scene.environment = fallbackEnvRT.texture;
    assets.releaseUnusedForEnvironment(resolved, {
      maxCachedEnvs: isMobile ? 1 : 2,
      matLib: mats,
    });

    assets.applyPhotoPbrToMaterials(mats);
    const manifest = ENV_ASSET_MANIFEST[resolved];
    activeHdri = preload.hdri || (manifest?.hdri ? assets.getHdri(manifest.hdri) : null);

    activeEnv = buildEnvironment(THREE, mats, resolved, { assets });
    scene.add(activeEnv.group);
    state.envId = activeEnv.id;
    state.loading = false;
    state.loadedAssets = {
      models: preload.loadedModels,
      textures: preload.loadedTextures,
      hdri: activeHdri?.id || null,
    };

    const spaciousIndoor = resolved === 'grand-library' || resolved === 'news-studio';
    controls.maxDistance = activeEnv.meta.isIndoor ? (spaciousIndoor ? 10.5 : 7.5) : 68;

    const chosenWeather = weather && LIGHTING_PRESETS[weather] ? weather : activeEnv.meta.defaultWeather;
    setWeather(chosenWeather);
    setCameraPreset(cam, instantCam);

    // Guarantee synchronous shadow + frame flush before whenReady() resolves
    scene.traverse((obj) => {
      if (obj.isLOD) obj.update(camera);
    });
    renderer.shadowMap.needsUpdate = true;
    controls.update();
    renderer.render(scene, camera);
  }

  function selectEnv(idOrAlias, opts = {}) {
    readyPromise = selectEnvAsync(idOrAlias, opts);
    return readyPromise;
  }

  // Populate Environment Tabs
  if (envTabsEl) {
    envTabsEl.innerHTML = '';
    for (const env of ENVIRONMENT_CATALOG) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'env-tab';
      btn.dataset.env = env.id;
      btn.textContent = env.title;
      btn.addEventListener('click', () => selectEnv(env.id, { instantCam: false }));
      envTabsEl.appendChild(btn);
    }
  }

  // Populate Weather Presets
  if (weatherRowEl) {
    weatherRowEl.innerHTML = '';
    for (const w of Object.values(LIGHTING_PRESETS)) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'dock-btn';
      btn.dataset.weather = w.id;
      btn.textContent = w.label;
      btn.addEventListener('click', () => setWeather(w.id));
      weatherRowEl.appendChild(btn);
    }
  }

  function setCorridorVisible(visible) {
    state.showCorridor = Boolean(visible);
    corridorGuide.visible = state.showCorridor;
    updateHud();
    requestRender();
  }

  corridorBtn?.addEventListener('click', () => setCorridorVisible(!state.showCorridor));

  function toggleDock() {
    state.dockCollapsed = !state.dockCollapsed;
    dockEl?.classList.toggle('collapsed', state.dockCollapsed);
    if (toggleDockBtn) {
      toggleDockBtn.textContent = state.dockCollapsed ? 'Панель (H)' : 'Скрыть (H)';
    }
  }
  toggleDockBtn?.addEventListener('click', toggleDock);

  window.addEventListener('keydown', (e) => {
    if (e.target && ['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;
    if (e.key === 'h' || e.key === 'H' || e.key === 'р' || e.key === 'Р') {
      toggleDock();
    } else if (e.key >= '1' && e.key <= '9') {
      const idx = Number(e.key) - 1;
      if (ENVIRONMENT_CATALOG[idx]) selectEnv(ENVIRONMENT_CATALOG[idx].id, { instantCam: false });
    } else if (e.key === '[' || e.key === ']') {
      const cur = ENVIRONMENT_CATALOG.findIndex((c) => c.id === state.envId);
      const step = e.key === ']' ? 1 : -1;
      const next = (cur + step + ENVIRONMENT_CATALOG.length) % ENVIRONMENT_CATALOG.length;
      selectEnv(ENVIRONMENT_CATALOG[next].id, { instantCam: false });
    }
  });

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderFrame();
  });

  const topBarEl = document.querySelector('.top-bar');
  function setHudVisible(visible) {
    const show = Boolean(visible);
    if (topBarEl) topBarEl.style.display = show ? '' : 'none';
    if (dockEl) dockEl.style.display = show ? '' : 'none';
  }

  const params = new URLSearchParams(window.location.search);
  const initEnv = params.get('env') || 'soviet-street';
  const initWeather = params.get('weather') || null;
  const initCam = params.get('cam') || 'establishing';
  if (params.get('corridor') === '1') {
    state.showCorridor = true;
    corridorGuide.visible = true;
  }
  if (params.get('hud') === '0') {
    setHudVisible(false);
  }

  selectEnv(initEnv, { weather: initWeather, cam: initCam, instantCam: true });

  window.__ENV_SHOWCASE__ = {
    threeRevision: THREE.REVISION,
    isSoftwareGl,
    isMobile,
    catalog: ENVIRONMENT_CATALOG.map((e) => e.id),
    selectEnv,
    setWeather,
    setCameraPreset,
    setCorridorVisible,
    setHudVisible,
    whenReady: () => readyPromise,
    evictCache: (maxEnvs = 1) =>
      assets.releaseUnusedForEnvironment(state.envId, { maxCachedEnvs: maxEnvs, matLib: mats }),
    getGpuMemory: () => ({
      renderer: {
        geometries: renderer.info.memory.geometries,
        textures: renderer.info.memory.textures,
        programs: renderer.info.programs?.length || 0,
      },
      assets: assets.getLoadedSummary(),
    }),
    getState: () => ({
      ...state,
      stats: activeEnv?.stats || null,
      assetCache: assets.getLoadedSummary(),
      gpuMemory: { ...renderer.info.memory },
      cameraPos: camera.position.toArray(),
      target: controls.target.toArray(),
    }),
  };
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initEnvironmentShowcase);
  } else {
    initEnvironmentShowcase();
  }
}
