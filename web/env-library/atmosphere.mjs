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
    zenith: '#2b3d63',
    mid: '#94626c',
    horizon: '#e8a87c',
    ground: '#5d4a3f',
    sunColor: 'rgba(255,222,158,0.96)',
    sunHalo: 'rgba(255,146,84,0.44)',
    cloudLight: 'rgba(255,204,152,0.72)',
    cloudShadow: 'rgba(112,72,78,0.46)',
    sunAzimuth: 0.72,
    sunElevation: 0.44,
    stars: false,
  },
  overcast: {
    zenith: '#788694',
    mid: '#99a5b0',
    horizon: '#bfc7ce',
    ground: '#6a6c68',
    sunColor: 'rgba(235,240,245,0.45)',
    sunHalo: 'rgba(218,226,232,0.22)',
    cloudLight: 'rgba(222,228,234,0.68)',
    cloudShadow: 'rgba(118,128,138,0.52)',
    sunAzimuth: 0.42,
    sunElevation: 0.28,
    stars: false,
  },
  night: {
    zenith: '#08101e',
    mid: '#122038',
    horizon: '#20314b',
    ground: '#121720',
    sunColor: 'rgba(216,232,255,0.88)',
    sunHalo: 'rgba(128,162,214,0.25)',
    cloudLight: 'rgba(56,76,108,0.38)',
    cloudShadow: 'rgba(18,28,46,0.42)',
    sunAzimuth: 0.65,
    sunElevation: 0.3,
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

  const w = 1024;
  const h = 512;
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

  // Subtle horizon atmospheric scattering band
  const haze = ctx.createLinearGradient(0, h * 0.42, 0, h * 0.56);
  haze.addColorStop(0, 'rgba(255,255,255,0)');
  haze.addColorStop(0.55, weatherId === 'night' ? 'rgba(62,92,138,0.22)' : 'rgba(255,244,228,0.26)');
  haze.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = haze;
  ctx.fillRect(0, h * 0.42, w, h * 0.14);

  const rng = createSeededRng(weatherId.length * 917 + 41);

  // Night starfield in upper hemisphere
  if (p.stars) {
    for (let i = 0; i < 420; i++) {
      const sx = rng() * w;
      const sy = rng() * h * 0.44;
      const r = 0.4 + rng() * 1.3;
      const alpha = 0.25 + rng() * 0.7;
      ctx.fillStyle = `rgba(232,240,255,${alpha.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Solar / Lunar disc & Mie scattering halo
  const sunX = w * p.sunAzimuth;
  const sunY = h * p.sunElevation;
  const halo = ctx.createRadialGradient(sunX, sunY, 6, sunX, sunY, 175);
  halo.addColorStop(0, p.sunColor);
  halo.addColorStop(0.14, p.sunHalo);
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(sunX - 180, sunY - 180, 360, 360);

  // Layered realistic clouds across upper dome
  const cloudCount = weatherId === 'overcast' ? 46 : weatherId === 'night' ? 18 : 28;
  for (let i = 0; i < cloudCount; i++) {
    const cx = rng() * w;
    const cy = h * (0.14 + rng() * 0.31);
    const rx = 42 + rng() * 98;
    const ry = 10 + rng() * 20;

    // Cloud underside shadow
    ctx.fillStyle = p.cloudShadow;
    ctx.beginPath();
    ctx.ellipse(cx, cy + ry * 0.35, rx * 0.92, ry * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();

    // Cloud sunlit puffs
    const puffs = 4 + Math.floor(rng() * 4);
    for (let k = 0; k < puffs; k++) {
      const px = cx + (k / (puffs - 1) - 0.5) * rx * 1.15;
      const py = cy - (1 - Math.abs(k / (puffs - 1) - 0.5) * 2) * ry * 0.65;
      const prx = rx * (0.28 + rng() * 0.24);
      const pry = ry * (0.55 + rng() * 0.45);
      const cg = ctx.createRadialGradient(px, py - pry * 0.2, 2, px, py, prx);
      cg.addColorStop(0, p.cloudLight);
      cg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.ellipse(px, py, prx, pry, 0, 0, Math.PI * 2);
      ctx.fill();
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
