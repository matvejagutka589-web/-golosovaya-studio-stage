/**
 * Procedural Atmospheric Sky Dome & Horizon Backdrop for Golosovaya 3D Environments.
 * 100% original procedural CanvasTexture sky synthesis (CC0 / MIT — zero external HDRIs/APIs).
 * Renders physically inspired zenith-to-horizon Rayleigh/Mie gradients, layered cumulus clouds,
 * solar glow / evening stars, and seamless horizon fog matching.
 */

import { createSeededRng } from './textures.mjs';

const SKY_PALETTES = {
  clear: {
    zenith: '#2c5d99',
    mid: '#6ba0d4',
    horizon: '#d2e2ee',
    ground: '#7e867c',
    sunColor: 'rgba(255,248,224,0.95)',
    sunHalo: 'rgba(255,232,184,0.34)',
    cloudLight: 'rgba(255,254,250,0.78)',
    cloudShadow: 'rgba(156,178,204,0.42)',
    sunAzimuth: 0.35,
    sunElevation: 0.34,
    stars: false,
  },
  sunset: {
    zenith: '#1e2c4e',
    mid: '#8c5362',
    horizon: '#ee9f68',
    ground: '#4a3830',
    sunColor: 'rgba(255,224,148,0.98)',
    sunHalo: 'rgba(255,134,68,0.52)',
    cloudLight: 'rgba(255,196,136,0.78)',
    cloudShadow: 'rgba(88,56,74,0.52)',
    sunAzimuth: 0.72,
    sunElevation: 0.46,
    stars: false,
  },
  overcast: {
    zenith: '#6c7a88',
    mid: '#909ca8',
    horizon: '#bcc5cc',
    ground: '#626562',
    sunColor: 'rgba(235,240,245,0.42)',
    sunHalo: 'rgba(218,226,232,0.2)',
    cloudLight: 'rgba(218,224,230,0.68)',
    cloudShadow: 'rgba(110,120,130,0.54)',
    sunAzimuth: 0.42,
    sunElevation: 0.28,
    stars: false,
  },
  rain: {
    zenith: '#384552',
    mid: '#52606e',
    horizon: '#788692',
    ground: '#343c44',
    sunColor: 'rgba(190,206,220,0.22)',
    sunHalo: 'rgba(160,178,194,0.14)',
    cloudLight: 'rgba(136,150,164,0.66)',
    cloudShadow: 'rgba(54,64,76,0.72)',
    sunAzimuth: 0.46,
    sunElevation: 0.26,
    stars: false,
  },
  night: {
    zenith: '#050b16',
    mid: '#0e1b30',
    horizon: '#1f304a',
    ground: '#0d121a',
    sunColor: 'rgba(218,234,255,0.92)',
    sunHalo: 'rgba(116,154,212,0.28)',
    cloudLight: 'rgba(46,66,98,0.36)',
    cloudShadow: 'rgba(12,20,36,0.5)',
    sunAzimuth: 0.66,
    sunElevation: 0.28,
    stars: true,
  },
};

function createSkyCanvasTexture(THREE, weatherId = 'clear') {
  const p = SKY_PALETTES[weatherId] || SKY_PALETTES.clear;
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
    const data = new Uint8Array([180, 205, 226, 255, 180, 205, 226, 255, 180, 205, 226, 255, 180, 205, 226, 255]);
    const fallback = new THREE.DataTexture(data, 2, 2);
    fallback.colorSpace = THREE.SRGBColorSpace;
    fallback.needsUpdate = true;
    return fallback;
  }

  const w = 1536;
  const h = 768;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // Vertical sky-to-horizon-to-ground atmospheric gradient
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, p.zenith);
  grad.addColorStop(0.32, p.mid);
  grad.addColorStop(0.5, p.horizon);
  grad.addColorStop(0.56, p.ground);
  grad.addColorStop(1.0, p.ground);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle horizon atmospheric scattering band (warm sodium city glow at night, misty blue-gray in rain)
  const haze = ctx.createLinearGradient(0, h * 0.38, 0, h * 0.56);
  haze.addColorStop(0, 'rgba(255,255,255,0)');
  haze.addColorStop(
    0.55,
    weatherId === 'night'
      ? 'rgba(134,98,68,0.24)'
      : weatherId === 'rain'
        ? 'rgba(130,146,160,0.34)'
        : weatherId === 'sunset'
          ? 'rgba(255,176,112,0.40)'
          : 'rgba(255,244,228,0.26)'
  );
  haze.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = haze;
  ctx.fillRect(0, h * 0.38, w, h * 0.18);

  const rng = createSeededRng(weatherId.length * 917 + 41);

  // Crisp pinpoint night starfield in upper hemisphere
  if (p.stars) {
    for (let i = 0; i < 620; i++) {
      const sx = rng() * w;
      const sy = h * (0.03 + rng() * 0.38);
      const r = 0.32 + rng() * 0.55;
      const alpha = 0.22 + rng() * 0.65;
      const warm = rng() > 0.72;
      ctx.fillStyle = warm
        ? `rgba(255,238,214,${alpha.toFixed(2)})`
        : `rgba(218,232,255,${alpha.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Solar / Lunar disc & Mie scattering halo
  const sunX = w * p.sunAzimuth;
  const sunY = h * p.sunElevation;
  const haloR = weatherId === 'sunset' ? 320 : weatherId === 'rain' ? 260 : 220;
  const halo = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, haloR);
  halo.addColorStop(0, p.sunColor);
  halo.addColorStop(0.14, p.sunHalo);
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(sunX - haloR, sunY - haloR, haloR * 2, haloR * 2);

  // Soft, smoothly feathered cloud layers (ZERO hard-edged ellipses!)
  function drawSoftCloudPuff(cx, cy, rx, ry, colorCore, colorZero) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / Math.max(1, rx));
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    g.addColorStop(0.0, colorCore);
    g.addColorStop(1.0, colorZero);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const shadowZero = weatherId === 'night' ? 'rgba(12,20,36,0)' : weatherId === 'rain' ? 'rgba(54,64,76,0)' : 'rgba(120,138,158,0)';
  const lightZero = 'rgba(255,255,255,0)';

  if (weatherId === 'rain') {
    // Broad soft atmospheric storm stratus deck (natural overcast cloud cover)
    for (let i = 0; i < 48; i++) {
      const cx = rng() * w;
      const cy = h * (0.06 + rng() * 0.38);
      const rx = 140 + rng() * 240;
      const ry = 28 + rng() * 54;
      const dark = rng() > 0.45;
      drawSoftCloudPuff(
        cx,
        cy,
        rx,
        ry,
        dark ? 'rgba(58,68,78,0.24)' : 'rgba(146,158,170,0.20)',
        dark ? 'rgba(58,68,78,0)' : 'rgba(146,158,170,0)'
      );
    }
  } else if (weatherId !== 'night') {
    const cloudCount = weatherId === 'overcast' ? 44 : 28;
    for (let i = 0; i < cloudCount; i++) {
      const cx = rng() * w;
      const cy = h * (0.1 + rng() * 0.34);
      const rx = 72 + rng() * 170;
      const ry = 16 + rng() * 34;

      // Soft feathered underside shadow
      drawSoftCloudPuff(
        cx,
        cy + ry * 0.34,
        rx * 0.96,
        ry * 0.78,
        weatherId === 'night' ? 'rgba(16,26,46,0.26)' : p.cloudShadow,
        shadowZero
      );

      // Soft sunlit cumulus puffs
      const puffs = 4 + Math.floor(rng() * 3);
      for (let k = 0; k < puffs; k++) {
        const t = k / Math.max(1, puffs - 1) - 0.5;
        const px = cx + t * rx * 1.1;
        const py = cy - (1 - Math.abs(t) * 2) * ry * 0.52;
        const prx = rx * (0.34 + rng() * 0.24);
        const pry = ry * (0.62 + rng() * 0.4);
        drawSoftCloudPuff(px, py, prx, pry, p.cloudLight, lightZero);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Creates a reusable atmospheric sky dome that updates cleanly on weather changes.
 */
export function createSkyDome(THREE, radius = 165) {
  const geo = new THREE.SphereGeometry(radius, 32, 20);
  const mat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    side: THREE.BackSide,
    fog: false,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'atmospheric-sky-dome';
  mesh.renderOrder = -10;

  const texCache = new Map();

  function setWeather(weatherId, isIndoor = false) {
    mesh.visible = !isIndoor;
    if (isIndoor) return;
    if (!texCache.has(weatherId)) {
      texCache.set(weatherId, createSkyCanvasTexture(THREE, weatherId));
    }
    mat.map = texCache.get(weatherId);
    mat.needsUpdate = true;
  }

  function dispose() {
    for (const tex of texCache.values()) {
      tex.dispose?.();
    }
    texCache.clear();
    geo.dispose();
    mat.dispose();
  }

  return { mesh, setWeather, dispose };
}

function createSoftHaloTexture(THREE) {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
    const d = new Uint8Array([255, 224, 172, 90, 255, 224, 172, 90, 255, 224, 172, 90, 255, 224, 172, 90]);
    const t = new THREE.DataTexture(d, 2, 2);
    t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  }
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d');
  // Soft vertical volumetric beam gradient (feathered top & bottom, smooth horizontal Gaussian falloff)
  const vg = ctx.createLinearGradient(0, 0, 0, s);
  vg.addColorStop(0.0, 'rgba(255, 236, 198, 0.0)');
  vg.addColorStop(0.14, 'rgba(255, 232, 188, 0.72)');
  vg.addColorStop(0.45, 'rgba(255, 218, 162, 0.34)');
  vg.addColorStop(0.82, 'rgba(255, 208, 146, 0.08)');
  vg.addColorStop(1.0, 'rgba(255, 204, 138, 0.0)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, s, s);

  ctx.globalCompositeOperation = 'destination-in';
  const hg = ctx.createLinearGradient(0, 0, s, 0);
  hg.addColorStop(0.0, 'rgba(0,0,0,0)');
  hg.addColorStop(0.28, 'rgba(0,0,0,0.65)');
  hg.addColorStop(0.5, 'rgba(0,0,0,1)');
  hg.addColorStop(0.72, 'rgba(0,0,0,0.65)');
  hg.addColorStop(1.0, 'rgba(0,0,0,0)');
  ctx.fillStyle = hg;
  ctx.fillRect(0, 0, s, s);
  ctx.globalCompositeOperation = 'source-over';

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createRadialGlowTexture(THREE) {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
    const d = new Uint8Array([255, 218, 152, 90, 255, 218, 152, 90, 255, 218, 152, 90, 255, 218, 152, 90]);
    const t = new THREE.DataTexture(d, 2, 2);
    t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  }
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d');
  const rg = ctx.createRadialGradient(s * 0.5, s * 0.42, 4, s * 0.5, s * 0.5, s * 0.48);
  rg.addColorStop(0.0, 'rgba(255, 240, 206, 0.95)');
  rg.addColorStop(0.22, 'rgba(255, 214, 148, 0.48)');
  rg.addColorStop(0.58, 'rgba(255, 194, 118, 0.14)');
  rg.addColorStop(1.0, 'rgba(255, 180, 100, 0.0)');
  ctx.fillStyle = rg;
  ctx.fillRect(0, 0, s, s);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Lightweight, mobile-friendly Weather & Volumetric Atmosphere Rig:
 *  - Falling rain streaks (LineSegments, active only in 'rain' outdoor mode)
 *  - Golden-hour / daylight diagonal atmospheric sun shafts (subtle additive planes)
 *  - Soft billboarded night / rain streetlamp atmospheric light halos (zero hard triangle edges!)
 */
export function createWeatherEffects(THREE, { mobileQuality = false } = {}) {
  const group = new THREE.Group();
  group.name = 'weather-volumetric-effects';

  const rng = createSeededRng(8842);
  const rainCount = mobileQuality ? 520 : 1120;
  const rainPositions = new Float32Array(rainCount * 6);
  const rainSeeds = new Float32Array(rainCount * 4); // x, y0, z, speed

  for (let i = 0; i < rainCount; i++) {
    const x = (rng() - 0.5) * 34;
    const y0 = rng() * 18;
    const z = -26 + rng() * 44;
    const speed = 14.5 + rng() * 5.5;
    rainSeeds[i * 4] = x;
    rainSeeds[i * 4 + 1] = y0;
    rainSeeds[i * 4 + 2] = z;
    rainSeeds[i * 4 + 3] = speed;

    const len = 0.56 + (speed - 14.5) * 0.05;
    rainPositions[i * 6] = x;
    rainPositions[i * 6 + 1] = y0;
    rainPositions[i * 6 + 2] = z;
    rainPositions[i * 6 + 3] = x - 0.12;
    rainPositions[i * 6 + 4] = y0 - len;
    rainPositions[i * 6 + 5] = z + 0.05;
  }

  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
  const rainMat = new THREE.LineBasicMaterial({
    color: 0xd0e0ee,
    transparent: true,
    opacity: 0.44,
    depthWrite: false,
  });
  const rainLines = new THREE.LineSegments(rainGeo, rainMat);
  rainLines.frustumCulled = false;
  rainLines.visible = false;
  group.add(rainLines);

  // Volumetric Sunlight Shafts (visible in sunset & crisp clear daylight outdoors)
  const haloTex = createSoftHaloTexture(THREE);
  const radialTex = createRadialGlowTexture(THREE);
  const sunShafts = new THREE.Group();
  sunShafts.name = 'volumetric-sun-shafts';
  const shaftMat = new THREE.MeshBasicMaterial({
    color: 0xffd290,
    map: haloTex,
    transparent: true,
    opacity: 0.1,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const shaftGeo = new THREE.PlaneGeometry(5.6, 22);
  const shaftSpecs = [
    [-7.5, 9.5, -14, 0.38, 0.22],
    [1.8, 10.2, -22, 0.42, -0.18],
    [8.2, 9.2, -8, 0.36, -0.28],
    [-4.2, 9.8, -28, 0.4, 0.14],
  ];
  for (const [sx, sy, sz, rz, ry] of shaftSpecs) {
    const m = new THREE.Mesh(shaftGeo, shaftMat);
    m.position.set(sx, sy, sz);
    m.rotation.set(0.08, ry, rz);
    m.renderOrder = 3;
    sunShafts.add(m);
  }
  sunShafts.visible = false;
  group.add(sunShafts);

  // Night / Rain Soft Billboarded Streetlamp Volumetric Halos (100% smooth radial falloff, zero geometry seams)
  const lampCones = new THREE.Group();
  lampCones.name = 'volumetric-lamp-cones';
  const haloSpriteMat = new THREE.SpriteMaterial({
    color: 0xffcb7a,
    map: radialTex,
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const mistSpriteMat = new THREE.SpriteMaterial({
    color: 0xffc672,
    map: haloTex,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const conePositions = [
    [-5.2, 5.15, 4.0],
    [5.2, 5.15, -4.0],
    [-5.2, 5.15, -12.0],
    [5.2, 5.15, -20.0],
  ];
  for (const [cx, cy, cz] of conePositions) {
    const glow = new THREE.Sprite(haloSpriteMat);
    glow.position.set(cx, cy, cz);
    glow.scale.set(2.4, 2.4, 1);
    glow.renderOrder = 3;
    lampCones.add(glow);

    const mist = new THREE.Sprite(mistSpriteMat);
    mist.position.set(cx, cy - 2.1, cz);
    mist.scale.set(4.6, 4.8, 1);
    mist.renderOrder = 2;
    lampCones.add(mist);
  }
  lampCones.visible = false;
  group.add(lampCones);

  let activeWeather = 'clear';
  let indoor = false;

  function setWeather(weatherId, isIndoor = false, envId = '') {
    activeWeather = weatherId;
    indoor = Boolean(isIndoor);
    const isNatureOnly = envId === 'pine-forest' || envId === 'mountain-lake' || envId === 'winter-taiga';
    rainLines.visible = !indoor && weatherId === 'rain';

    if (indoor) {
      sunShafts.visible = false;
      lampCones.visible = false;
      return;
    }

    if (weatherId === 'sunset') {
      sunShafts.visible = true;
      shaftMat.color.setHex(0xffbe72);
      shaftMat.opacity = 0.11;
      lampCones.visible = false;
    } else if (weatherId === 'clear') {
      sunShafts.visible = true;
      shaftMat.color.setHex(0xfff1d2);
      shaftMat.opacity = 0.055;
      lampCones.visible = false;
    } else if (weatherId === 'night') {
      sunShafts.visible = false;
      lampCones.visible = !isNatureOnly;
      haloSpriteMat.color.setHex(0xffca7a);
      haloSpriteMat.opacity = 0.34;
      mistSpriteMat.color.setHex(0xffbe68);
      mistSpriteMat.opacity = 0.13;
    } else if (weatherId === 'rain') {
      sunShafts.visible = false;
      lampCones.visible = !isNatureOnly;
      haloSpriteMat.color.setHex(0xffe0a8);
      haloSpriteMat.opacity = 0.24;
      mistSpriteMat.color.setHex(0xd8e2ee);
      mistSpriteMat.opacity = 0.09;
    } else {
      sunShafts.visible = false;
      lampCones.visible = false;
    }
  }

  function update(timeSec = 0) {
    if (!rainLines.visible || indoor || activeWeather !== 'rain') return;
    const pos = rainGeo.attributes.position.array;
    const t = Number(timeSec) || 0;
    for (let i = 0; i < rainCount; i++) {
      const x = rainSeeds[i * 4];
      const y0 = rainSeeds[i * 4 + 1];
      const z = rainSeeds[i * 4 + 2];
      const speed = rainSeeds[i * 4 + 3];
      const y = ((y0 - t * speed) % 18 + 18) % 18;
      const len = 0.58 + (speed - 14.5) * 0.05;
      pos[i * 6] = x;
      pos[i * 6 + 1] = y;
      pos[i * 6 + 2] = z;
      pos[i * 6 + 3] = x - 0.12;
      pos[i * 6 + 4] = y - len;
      pos[i * 6 + 5] = z + 0.05;
    }
    rainGeo.attributes.position.needsUpdate = true;
  }

  function dispose() {
    rainGeo.dispose();
    rainMat.dispose();
    shaftGeo.dispose();
    shaftMat.dispose();
    haloSpriteMat.dispose();
    mistSpriteMat.dispose();
    haloTex.dispose?.();
    radialTex.dispose?.();
  }

  return { group, setWeather, update, dispose };
}

