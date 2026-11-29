/**
 * Procedural PBR texture synthesis for Golosovaya 3D Environments Library.
 * 100% original procedural CanvasTexture generation (CC0 / MIT — free for commercial use).
 * Produces paired Albedo (SRGBColorSpace), Bump (Linear), and Roughness (Linear) maps
 * with tileable patterns, anisotropy, and headless Node.js safety for unit tests.
 */

export function createSeededRng(seed = 1337) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(width, height) {
  if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (ctx) return { canvas, ctx };
  }
  return null;
}

function finalizeTexture(THREE, canvas, { isColor = false, repeatX = 1, repeatY = 1, anisotropy = 4 } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.max(1, anisotropy);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createFallbackDataTexture(THREE, r, g, b, isColor = false) {
  const data = new Uint8Array([r, g, b, 255, r, g, b, 255, r, g, b, 255, r, g, b, 255]);
  const tex = new THREE.DataTexture(data, 2, 2);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function paintNoiseGrain(ctx, w, h, rng, count, minAlpha, maxAlpha, dark = true) {
  for (let i = 0; i < count; i++) {
    const x = rng() * w;
    const y = rng() * h;
    const sz = 1 + rng() * 3.5;
    const a = minAlpha + rng() * (maxAlpha - minAlpha);
    ctx.fillStyle = dark ? `rgba(18,20,24,${a.toFixed(3)})` : `rgba(245,244,238,${a.toFixed(3)})`;
    ctx.fillRect(x, y, sz, sz);
  }
}

function generateTextureSet(THREE, size, painter, opts = {}) {
  const albedoSurface = makeCanvas(size, size);
  const bumpSurface = makeCanvas(size, size);
  const roughSurface = makeCanvas(size, size);
  if (!albedoSurface || !bumpSurface || !roughSurface) {
    const [r, g, b] = opts.fallbackRgb || [140, 140, 140];
    return {
      map: createFallbackDataTexture(THREE, r, g, b, true),
      bumpMap: createFallbackDataTexture(THREE, 128, 128, 128, false),
      roughnessMap: createFallbackDataTexture(THREE, 196, 196, 196, false),
    };
  }
  painter(albedoSurface.ctx, bumpSurface.ctx, roughSurface.ctx, size);
  return {
    map: finalizeTexture(THREE, albedoSurface.canvas, { ...opts, isColor: true }),
    bumpMap: finalizeTexture(THREE, bumpSurface.canvas, { ...opts, isColor: false }),
    roughnessMap: finalizeTexture(THREE, roughSurface.canvas, { ...opts, isColor: false }),
  };
}

/**
 * Creates a full library of tileable procedural PBR texture sets.
 * Every set returns { map, bumpMap, roughnessMap }.
 */
export function createPbrTextures(THREE, maxAnisotropy = 4) {
  const aniso = Math.min(8, Math.max(1, maxAnisotropy));
  const sets = {};

  // 1. Weathered urban asphalt with aggregate & hairline cracks
  sets.asphalt = generateTextureSet(THREE, 512, (albedo, bump, rough, s) => {
    const rng = createSeededRng(101);
    albedo.fillStyle = '#383b40';
    albedo.fillRect(0, 0, s, s);
    bump.fillStyle = '#808080';
    bump.fillRect(0, 0, s, s);
    rough.fillStyle = '#d4d4d4';
    rough.fillRect(0, 0, s, s);

    // Subtle tire wear bands
    const grad = albedo.createLinearGradient(0, 0, s, 0);
    grad.addColorStop(0, 'rgba(20,22,26,0.12)');
    grad.addColorStop(0.25, 'rgba(72,76,82,0.14)');
    grad.addColorStop(0.5, 'rgba(20,22,26,0.08)');
    grad.addColorStop(0.75, 'rgba(72,76,82,0.14)');
    grad.addColorStop(1, 'rgba(20,22,26,0.12)');
    albedo.fillStyle = grad;
    albedo.fillRect(0, 0, s, s);

    // Stone aggregate speckles
    for (let i = 0; i < 6500; i++) {
      const x = rng() * s;
      const y = rng() * s;
      const sz = 1 + rng() * 2.2;
      const v = 38 + Math.floor(rng() * 58);
      albedo.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
      albedo.fillRect(x, y, sz, sz);
      const bv = 90 + Math.floor(rng() * 80);
      bump.fillStyle = `rgb(${bv},${bv},${bv})`;
      bump.fillRect(x, y, sz, sz);
    }

    // Fine tar-sealed cracks
    albedo.strokeStyle = 'rgba(20,22,26,0.45)';
    bump.strokeStyle = 'rgb(36,36,36)';
    rough.strokeStyle = 'rgb(110,110,110)';
    for (let c = 0; c < 4; c++) {
      let cx = rng() * s;
      let cy = rng() * s;
      albedo.lineWidth = 1.2;
      bump.lineWidth = 2.0;
      rough.lineWidth = 2.5;
      albedo.beginPath();
      bump.beginPath();
      rough.beginPath();
      albedo.moveTo(cx, cy);
      bump.moveTo(cx, cy);
      rough.moveTo(cx, cy);
      for (let step = 0; step < 12; step++) {
        cx += (rng() - 0.5) * 34;
        cy += 10 + rng() * 26;
        albedo.lineTo(cx, cy);
        bump.lineTo(cx, cy);
        rough.lineTo(cx, cy);
      }
      albedo.stroke();
      bump.stroke();
      rough.stroke();
    }
  }, { repeatX: 2, repeatY: 8, anisotropy: aniso, fallbackRgb: [58, 61, 66] });

  // 2. Historic granite cobblestone paving
  sets.cobblestone = generateTextureSet(THREE, 512, (albedo, bump, rough, s) => {
    const rng = createSeededRng(202);
    albedo.fillStyle = '#484540';
    albedo.fillRect(0, 0, s, s);
    bump.fillStyle = '#242424';
    bump.fillRect(0, 0, s, s);
    rough.fillStyle = '#e6e6e6';
    rough.fillRect(0, 0, s, s);

    const rows = 12;
    const cols = 8;
    const rh = s / rows;
    const cw = s / cols;

    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * (cw * 0.5);
      for (let c = -1; c <= cols; c++) {
        const x = c * cw + offset + 2.5;
        const y = r * rh + 2.5;
        const w = cw - 5;
        const h = rh - 5;
        const tone = 92 + Math.floor(rng() * 46);
        const warm = Math.floor((rng() - 0.4) * 18);
        albedo.fillStyle = `rgb(${tone + warm},${tone + Math.floor(warm * 0.6)},${tone - Math.floor(warm * 0.3)})`;
        albedo.beginPath();
        albedo.roundRect(x, y, w, h, 6);
        albedo.fill();

        const bTone = 175 + Math.floor(rng() * 55);
        bump.fillStyle = `rgb(${bTone},${bTone},${bTone})`;
        bump.beginPath();
        bump.roundRect(x + 1, y + 1, w - 2, h - 2, 5);
        bump.fill();

        const rTone = 128 + Math.floor(rng() * 55);
        rough.fillStyle = `rgb(${rTone},${rTone},${rTone})`;
        rough.beginPath();
        rough.roundRect(x, y, w, h, 5);
        rough.fill();
      }
    }
    paintNoiseGrain(albedo, s, s, rng, 1800, 0.04, 0.14, true);
  }, { repeatX: 3, repeatY: 10, anisotropy: aniso, fallbackRgb: [112, 108, 102] });

  // 3. Soviet precast concrete panel (Khrushchyovka / Brezhnevka)
  sets.sovietPanel = generateTextureSet(THREE, 512, (albedo, bump, rough, s) => {
    const rng = createSeededRng(303);
    albedo.fillStyle = '#c8c3b8';
    albedo.fillRect(0, 0, s, s);
    bump.fillStyle = '#b4b4b4';
    bump.fillRect(0, 0, s, s);
    rough.fillStyle = '#d8d8d8';
    rough.fillRect(0, 0, s, s);

    // Subtle tile grit texture (characteristic 1970s Soviet panel surface)
    for (let y = 0; y < s; y += 16) {
      for (let x = 0; x < s; x += 16) {
        const delta = Math.floor((rng() - 0.5) * 14);
        albedo.fillStyle = `rgb(${198 + delta},${193 + delta},${182 + delta})`;
        albedo.fillRect(x + 1, y + 1, 14, 14);
      }
    }

    // Weathering streaks below panel seams
    const seamY = [0, s * 0.5];
    const seamX = [0, s * 0.5];
    for (const sy of seamY) {
      const wg = albedo.createLinearGradient(0, sy, 0, sy + 42);
      wg.addColorStop(0, 'rgba(72,68,62,0.28)');
      wg.addColorStop(1, 'rgba(72,68,62,0)');
      albedo.fillStyle = wg;
      albedo.fillRect(0, sy, s, 42);

      albedo.fillStyle = '#6f6c66';
      albedo.fillRect(0, sy, s, 5);
      bump.fillStyle = '#303030';
      bump.fillRect(0, sy, s, 6);
      rough.fillStyle = '#efefef';
      rough.fillRect(0, sy, s, 6);
    }
    for (const sx of seamX) {
      albedo.fillStyle = '#6f6c66';
      albedo.fillRect(sx, 0, 5, s);
      bump.fillStyle = '#303030';
      bump.fillRect(sx, 0, 6, s);
    }
    paintNoiseGrain(albedo, s, s, rng, 2000, 0.03, 0.1, true);
  }, { repeatX: 3, repeatY: 2, anisotropy: aniso, fallbackRgb: [198, 193, 182] });

  // 4. Warm architectural ochre / terracotta stucco plaster (Stalinka & historic facades)
  sets.stuccoWarm = generateTextureSet(THREE, 512, (albedo, bump, rough, s) => {
    const rng = createSeededRng(404);
    albedo.fillStyle = '#d7be95';
    albedo.fillRect(0, 0, s, s);
    bump.fillStyle = '#909090';
    bump.fillRect(0, 0, s, s);
    rough.fillStyle = '#d4d4d4';
    rough.fillRect(0, 0, s, s);

    // Soft plaster clouding
    for (let i = 0; i < 65; i++) {
      const x = rng() * s;
      const y = rng() * s;
      const rad = 28 + rng() * 85;
      const g = albedo.createRadialGradient(x, y, 4, x, y, rad);
      const bright = rng() > 0.5;
      g.addColorStop(0, bright ? 'rgba(242,226,196,0.14)' : 'rgba(150,122,86,0.14)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      albedo.fillStyle = g;
      albedo.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    paintNoiseGrain(albedo, s, s, rng, 3500, 0.02, 0.08, true);
    paintNoiseGrain(bump, s, s, rng, 3500, 0.06, 0.16, true);
    paintNoiseGrain(bump, s, s, rng, 2500, 0.05, 0.12, false);
  }, { repeatX: 2, repeatY: 2, anisotropy: aniso, fallbackRgb: [215, 190, 149] });

  // 5. Historic red-terracotta brick courses
  sets.brick = generateTextureSet(THREE, 512, (albedo, bump, rough, s) => {
    const rng = createSeededRng(505);
    albedo.fillStyle = '#b9b2a4';
    albedo.fillRect(0, 0, s, s);
    bump.fillStyle = '#383838';
    bump.fillRect(0, 0, s, s);
    rough.fillStyle = '#eaeaea';
    rough.fillRect(0, 0, s, s);

    const rows = 16;
    const cols = 8;
    const rh = s / rows;
    const cw = s / cols;

    for (let r = 0; r < rows; r++) {
      const shift = (r % 2) * (cw * 0.5);
      for (let c = -1; c <= cols; c++) {
        const x = c * cw + shift + 2;
        const y = r * rh + 2;
        const w = cw - 4;
        const h = rh - 4;
        const red = 138 + Math.floor(rng() * 44);
        const grn = 64 + Math.floor(rng() * 26);
        const blu = 46 + Math.floor(rng() * 20);
        albedo.fillStyle = `rgb(${red},${grn},${blu})`;
        albedo.fillRect(x, y, w, h);

        const b = 175 + Math.floor(rng() * 48);
        bump.fillStyle = `rgb(${b},${b},${b})`;
        bump.fillRect(x, y, w, h);

        const ro = 178 + Math.floor(rng() * 42);
        rough.fillStyle = `rgb(${ro},${ro},${ro})`;
        rough.fillRect(x, y, w, h);
      }
    }
    paintNoiseGrain(albedo, s, s, rng, 2200, 0.03, 0.12, true);
  }, { repeatX: 3, repeatY: 2, anisotropy: aniso, fallbackRgb: [158, 76, 54] });

  // 6. Herringbone oak parquet flooring (detailed interiors)
  sets.parquet = generateTextureSet(THREE, 512, (albedo, bump, rough, s) => {
    const rng = createSeededRng(606);
    albedo.fillStyle = '#5a3d24';
    albedo.fillRect(0, 0, s, s);
    bump.fillStyle = '#404040';
    bump.fillRect(0, 0, s, s);
    rough.fillStyle = '#7c7c7c';
    rough.fillRect(0, 0, s, s);

    const pw = 64;
    const ph = 16;
    for (let y = 0; y < s; y += ph) {
      const rowIdx = Math.floor(y / ph);
      const offset = (rowIdx % 4) * 16;
      for (let x = -pw; x < s + pw; x += pw) {
        const px = x + offset;
        const r = 128 + Math.floor(rng() * 34);
        const g = 86 + Math.floor(rng() * 24);
        const b = 46 + Math.floor(rng() * 16);
        albedo.fillStyle = `rgb(${r},${g},${b})`;
        albedo.fillRect(px + 1, y + 1, pw - 2, ph - 2);

        // Fine wood grain lines
        albedo.strokeStyle = 'rgba(58,34,16,0.22)';
        albedo.lineWidth = 1;
        for (let k = 0; k < 3; k++) {
          const gy = y + 3 + k * 4;
          albedo.beginPath();
          albedo.moveTo(px + 2, gy);
          albedo.lineTo(px + pw - 2, gy + (rng() - 0.5) * 1.5);
          albedo.stroke();
        }

        const bv = 175 + Math.floor(rng() * 30);
        bump.fillStyle = `rgb(${bv},${bv},${bv})`;
        bump.fillRect(px + 1, y + 1, pw - 2, ph - 2);

        const rv = 84 + Math.floor(rng() * 32);
        rough.fillStyle = `rgb(${rv},${rv},${rv})`;
        rough.fillRect(px + 1, y + 1, pw - 2, ph - 2);
      }
    }
  }, { repeatX: 4, repeatY: 4, anisotropy: aniso, fallbackRgb: [142, 96, 54] });

  // 7. Stacked horizontal weathered timber logs with moss chinking & wood checks (village izba walls)
  sets.timberLogs = generateTextureSet(THREE, 512, (albedo, bump, rough, s) => {
    const rng = createSeededRng(707);
    const logs = 8;
    const lh = s / logs;
    for (let i = 0; i < logs; i++) {
      const y = i * lh;
      const toneShift = Math.floor((rng() - 0.5) * 26);
      const silvering = i < 2 ? 12 : Math.floor(rng() * 14); // sun-bleached silver-brown patina
      const g = albedo.createLinearGradient(0, y, 0, y + lh);
      g.addColorStop(0, `rgb(${68 + toneShift},${48 + toneShift},${32 + toneShift})`);
      g.addColorStop(0.24, `rgb(${144 + toneShift + silvering},${108 + toneShift + silvering},${74 + toneShift + Math.floor(silvering * 0.8)})`);
      g.addColorStop(0.62, `rgb(${124 + toneShift + Math.floor(silvering * 0.5)},${89 + toneShift},${58 + toneShift})`);
      g.addColorStop(0.88, `rgb(${62 + toneShift},${43 + toneShift},${27 + toneShift})`);
      g.addColorStop(0.95, '#3b3324'); // tow/moss chinking seam (конопатка)
      g.addColorStop(1, '#261b11');
      albedo.fillStyle = g;
      albedo.fillRect(0, y, s, lh);

      const bg = bump.createLinearGradient(0, y, 0, y + lh);
      bg.addColorStop(0, '#1e1e1e');
      bg.addColorStop(0.45, '#ececec');
      bg.addColorStop(0.9, '#242424');
      bg.addColorStop(1, '#141414');
      bump.fillStyle = bg;
      bump.fillRect(0, y, s, lh);

      rough.fillStyle = '#cfcfcf';
      rough.fillRect(0, y, s, lh);

      // Horizontal wood grain streaks & shrinkage check cracks
      for (let k = 0; k < 14; k++) {
        const sy = y + 5 + rng() * (lh - 10);
        const isCrack = k < 2;
        albedo.strokeStyle = isCrack ? 'rgba(28,17,9,0.68)' : 'rgba(54,34,18,0.26)';
        albedo.lineWidth = isCrack ? 1.8 : 1 + rng() * 1.2;
        albedo.beginPath();
        const x0 = isCrack ? rng() * s * 0.4 : 0;
        const x1 = isCrack ? x0 + 60 + rng() * 180 : s;
        albedo.moveTo(x0, sy);
        albedo.lineTo(x1, sy + (rng() - 0.5) * 2.5);
        albedo.stroke();
        if (isCrack) {
          bump.strokeStyle = '#181818';
          bump.lineWidth = 2;
          bump.beginPath();
          bump.moveTo(x0, sy);
          bump.lineTo(x1, sy);
          bump.stroke();
        }
      }
      // Subtle wood knots
      if (rng() > 0.45) {
        const kx = 40 + rng() * (s - 80);
        const ky = y + lh * (0.3 + rng() * 0.4);
        albedo.fillStyle = 'rgba(42,24,12,0.62)';
        albedo.beginPath();
        albedo.ellipse(kx, ky, 9 + rng() * 8, 4 + rng() * 3, (rng() - 0.5) * 0.2, 0, Math.PI * 2);
        albedo.fill();
      }
      // Hints of mossy/flax chinking fibers along bottom groove
      albedo.fillStyle = 'rgba(138,124,84,0.34)';
      for (let cx = 0; cx < s; cx += 18) {
        if (rng() > 0.4) albedo.fillRect(cx, y + lh - 4, 8 + rng() * 8, 2.5);
      }
    }
    paintNoiseGrain(albedo, s, s, rng, 1800, 0.03, 0.1, true);
  }, { repeatX: 2, repeatY: 2, anisotropy: aniso, fallbackRgb: [134, 96, 60] });

  // 8. Dark walnut wood paneling (study wainscoting & furniture)
  sets.woodWalnut = generateTextureSet(THREE, 512, (albedo, bump, rough, s) => {
    const rng = createSeededRng(808);
    albedo.fillStyle = '#5c3921';
    albedo.fillRect(0, 0, s, s);
    bump.fillStyle = '#9e9e9e';
    bump.fillRect(0, 0, s, s);
    rough.fillStyle = '#787878';
    rough.fillRect(0, 0, s, s);

    for (let x = 0; x < s; x += 4) {
      const wave = Math.sin(x * 0.06) * 8 + (rng() - 0.5) * 14;
      const r = Math.max(48, Math.min(126, 92 + Math.floor(wave)));
      const g = Math.max(28, Math.min(82, 56 + Math.floor(wave * 0.6)));
      const b = Math.max(16, Math.min(48, 32 + Math.floor(wave * 0.35)));
      albedo.fillStyle = `rgb(${r},${g},${b})`;
      albedo.fillRect(x, 0, 4, s);
    }
    paintNoiseGrain(albedo, s, s, rng, 1500, 0.03, 0.08, true);
  }, { repeatX: 2, repeatY: 2, anisotropy: aniso, fallbackRgb: [92, 57, 33] });

  // 9. Forest floor (moss, pine needles, humus earth)
  sets.forestFloor = generateTextureSet(THREE, 512, (albedo, bump, rough, s) => {
    const rng = createSeededRng(909);
    albedo.fillStyle = '#4c5935';
    albedo.fillRect(0, 0, s, s);
    bump.fillStyle = '#808080';
    bump.fillRect(0, 0, s, s);
    rough.fillStyle = '#e0e0e0';
    rough.fillRect(0, 0, s, s);

    // Moss & leaf litter patches
    for (let i = 0; i < 140; i++) {
      const x = rng() * s;
      const y = rng() * s;
      const rad = 14 + rng() * 44;
      const isMoss = rng() > 0.42;
      const g = albedo.createRadialGradient(x, y, 2, x, y, rad);
      g.addColorStop(0, isMoss ? 'rgba(72,102,44,0.42)' : 'rgba(92,70,44,0.42)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      albedo.fillStyle = g;
      albedo.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    // Pine needles & twigs
    for (let i = 0; i < 2400; i++) {
      const x = rng() * s;
      const y = rng() * s;
      const ang = rng() * Math.PI * 2;
      const len = 4 + rng() * 9;
      albedo.strokeStyle = rng() > 0.4 ? 'rgba(116,88,52,0.5)' : 'rgba(66,94,40,0.45)';
      albedo.lineWidth = 1.2;
      albedo.beginPath();
      albedo.moveTo(x, y);
      albedo.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
      albedo.stroke();

      const b = 120 + Math.floor(rng() * 100);
      bump.fillStyle = `rgb(${b},${b},${b})`;
      bump.fillRect(x, y, 2.5, 2.5);
    }
  }, { repeatX: 12, repeatY: 12, anisotropy: aniso, fallbackRgb: [76, 89, 53] });

  // 10. Packed rural dirt track with dusty ochre gravel, wheel ruts & central grassy ridge (колея)
  sets.dirtTrack = generateTextureSet(THREE, 512, (albedo, bump, rough, s) => {
    const rng = createSeededRng(1010);
    albedo.fillStyle = '#9c8666';
    albedo.fillRect(0, 0, s, s);
    bump.fillStyle = '#808080';
    bump.fillRect(0, 0, s, s);
    rough.fillStyle = '#e6e6e6';
    rough.fillRect(0, 0, s, s);

    // Sun-baked wheel ruts with natural grassy verge & central grass tuft strip
    const rg = albedo.createLinearGradient(0, 0, s, 0);
    rg.addColorStop(0, 'rgba(84,100,52,0.72)');
    rg.addColorStop(0.14, 'rgba(154,132,98,0.25)');
    rg.addColorStop(0.28, 'rgba(116,92,66,0.42)');
    rg.addColorStop(0.44, 'rgba(102,114,62,0.52)');
    rg.addColorStop(0.56, 'rgba(102,114,62,0.52)');
    rg.addColorStop(0.72, 'rgba(116,92,66,0.42)');
    rg.addColorStop(0.86, 'rgba(154,132,98,0.25)');
    rg.addColorStop(1, 'rgba(84,100,52,0.72)');
    albedo.fillStyle = rg;
    albedo.fillRect(0, 0, s, s);

    // Depressed wheel ruts in bump map
    const bg = bump.createLinearGradient(0, 0, s, 0);
    bg.addColorStop(0, '#9e9e9e');
    bg.addColorStop(0.28, '#4a4a4a');
    bg.addColorStop(0.5, '#b8b8b8');
    bg.addColorStop(0.72, '#4a4a4a');
    bg.addColorStop(1, '#9e9e9e');
    bump.fillStyle = bg;
    bump.fillRect(0, 0, s, s);

    // Sandy gravel pebbles & central grass blades
    for (let i = 0; i < 4800; i++) {
      const x = rng() * s;
      const y = rng() * s;
      const sz = 1 + rng() * 3.2;
      const inCenter = Math.abs(x - s * 0.5) < s * 0.09;
      if (inCenter && rng() > 0.52) {
        albedo.fillStyle = `rgba(${78 + Math.floor(rng() * 34)},${98 + Math.floor(rng() * 36)},${44 + Math.floor(rng() * 20)},0.65)`;
        albedo.fillRect(x, y, sz * 0.8, sz * 2.2);
      } else {
        const shade = 114 + Math.floor(rng() * 68);
        albedo.fillStyle = `rgb(${shade},${Math.floor(shade * 0.86)},${Math.floor(shade * 0.68)})`;
        albedo.fillRect(x, y, sz, sz);
      }
      const bv = 86 + Math.floor(rng() * 116);
      bump.fillStyle = `rgb(${bv},${bv},${bv})`;
      bump.fillRect(x, y, sz, sz);
    }
  }, { repeatX: 1, repeatY: 10, anisotropy: aniso, fallbackRgb: [156, 134, 102] });

  // 11. Standing-seam metal / slate roof with weathered rust & rainwater patina
  sets.roofSeam = generateTextureSet(THREE, 512, (albedo, bump, rough, s) => {
    const rng = createSeededRng(1111);
    albedo.fillStyle = '#4e585f';
    albedo.fillRect(0, 0, s, s);
    bump.fillStyle = '#828282';
    bump.fillRect(0, 0, s, s);
    rough.fillStyle = '#9a9a9a';
    rough.fillRect(0, 0, s, s);

    // Slight tonal variation per sheet panel + oxidized rust patches near valleys
    for (let x = 0; x < s; x += 32) {
      const delta = Math.floor((rng() - 0.5) * 14);
      albedo.fillStyle = `rgb(${76 + delta},${86 + delta},${93 + delta})`;
      albedo.fillRect(x + 6, 0, 26, s);

      if (rng() > 0.55) {
        const ry = rng() * s * 0.7;
        const rh = 45 + rng() * 140;
        const rg = albedo.createLinearGradient(0, ry, 0, ry + rh);
        rg.addColorStop(0, 'rgba(116,66,38,0)');
        rg.addColorStop(0.5, 'rgba(116,66,38,0.28)');
        rg.addColorStop(1, 'rgba(98,54,32,0)');
        albedo.fillStyle = rg;
        albedo.fillRect(x + 4, ry, 28, rh);
        rough.fillStyle = 'rgba(225,225,225,0.45)';
        rough.fillRect(x + 4, ry, 28, rh);
      }

      albedo.fillStyle = '#333b42';
      albedo.fillRect(x, 0, 4, s);
      albedo.fillStyle = '#6b7780';
      albedo.fillRect(x + 4, 0, 2, s);
      bump.fillStyle = '#f2f2f2';
      bump.fillRect(x, 0, 5, s);
    }
    paintNoiseGrain(albedo, s, s, rng, 1800, 0.03, 0.1, true);
  }, { repeatX: 4, repeatY: 3, anisotropy: aniso, fallbackRgb: [78, 88, 95] });

  // 12. Modern architectural curtain-wall glass facade
  sets.curtainGlass = generateTextureSet(THREE, 512, (albedo, bump, rough, s) => {
    const rng = createSeededRng(1212);
    albedo.fillStyle = '#5c7c92';
    albedo.fillRect(0, 0, s, s);
    bump.fillStyle = '#a0a0a0';
    bump.fillRect(0, 0, s, s);
    rough.fillStyle = '#282828';
    rough.fillRect(0, 0, s, s);

    const cols = 4;
    const rows = 4;
    const cw = s / cols;
    const rh = s / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = c * cw;
        const y = r * rh;
        // Glass reflection gradient per pane
        const g = albedo.createLinearGradient(x, y, x, y + rh);
        const lit = rng() > 0.72;
        g.addColorStop(0, lit ? '#b7c8d1' : '#7ea2ba');
        g.addColorStop(0.55, lit ? '#8aa2b2' : '#4a6b82');
        g.addColorStop(1, '#31495b');
        albedo.fillStyle = g;
        albedo.fillRect(x + 5, y + 6, cw - 10, rh - 20);

        // Dark spandrel floor slab band
        albedo.fillStyle = '#2c353d';
        albedo.fillRect(x, y + rh - 14, cw, 14);
        rough.fillStyle = '#909090';
        rough.fillRect(x, y + rh - 14, cw, 14);

        // Aluminum mullions
        albedo.fillStyle = '#434c54';
        albedo.fillRect(x, y, 5, rh);
        albedo.fillRect(x + cw - 5, y, 5, rh);
        albedo.fillRect(x, y, cw, 6);

        bump.fillStyle = '#f0f0f0';
        bump.fillRect(x, y, 5, rh);
        bump.fillRect(x, y, cw, 6);
        rough.fillStyle = '#888888';
        rough.fillRect(x, y, 5, rh);
        rough.fillRect(x, y, cw, 6);
      }
    }
  }, { repeatX: 2, repeatY: 3, anisotropy: aniso, fallbackRgb: [92, 124, 146] });

  // 13. Sidewalk concrete slabs
  sets.sidewalk = generateTextureSet(THREE, 512, (albedo, bump, rough, s) => {
    const rng = createSeededRng(1313);
    albedo.fillStyle = '#a4a29c';
    albedo.fillRect(0, 0, s, s);
    bump.fillStyle = '#a4a4a4';
    bump.fillRect(0, 0, s, s);
    rough.fillStyle = '#dcdcdc';
    rough.fillRect(0, 0, s, s);

    const step = 128;
    for (let y = 0; y < s; y += step) {
      for (let x = 0; x < s; x += step) {
        const v = 156 + Math.floor((rng() - 0.5) * 18);
        albedo.fillStyle = `rgb(${v},${v - 2},${v - 6})`;
        albedo.fillRect(x + 2, y + 2, step - 4, step - 4);
      }
    }
    albedo.strokeStyle = '#6c6a64';
    albedo.lineWidth = 3;
    bump.strokeStyle = '#2d2d2d';
    bump.lineWidth = 4;
    for (let i = 0; i <= s; i += step) {
      albedo.beginPath();
      albedo.moveTo(i, 0);
      albedo.lineTo(i, s);
      albedo.stroke();
      albedo.beginPath();
      albedo.moveTo(0, i);
      albedo.lineTo(s, i);
      albedo.stroke();

      bump.beginPath();
      bump.moveTo(i, 0);
      bump.lineTo(i, s);
      bump.stroke();
      bump.beginPath();
      bump.moveTo(0, i);
      bump.lineTo(s, i);
      bump.stroke();
    }
    paintNoiseGrain(albedo, s, s, rng, 2000, 0.03, 0.1, true);
  }, { repeatX: 2, repeatY: 12, anisotropy: aniso, fallbackRgb: [164, 162, 156] });

  // 14. Birch tree bark (horizontal dark lenticels on creamy white bark)
  sets.birchBark = generateTextureSet(THREE, 256, (albedo, bump, rough, s) => {
    const rng = createSeededRng(1414);
    albedo.fillStyle = '#e8e4da';
    albedo.fillRect(0, 0, s, s);
    bump.fillStyle = '#b4b4b4';
    bump.fillRect(0, 0, s, s);
    rough.fillStyle = '#cecece';
    rough.fillRect(0, 0, s, s);

    for (let i = 0; i < 120; i++) {
      const x = rng() * s;
      const y = rng() * s;
      const w = 12 + rng() * 44;
      const h = 1.5 + rng() * 3.5;
      albedo.fillStyle = rng() > 0.25 ? '#35312c' : '#7b6f60';
      albedo.fillRect(x, y, w, h);
      bump.fillStyle = '#383838';
      bump.fillRect(x, y, w, h);
    }
  }, { repeatX: 1, repeatY: 3, anisotropy: aniso, fallbackRgb: [232, 228, 218] });

  // 15. Conifer / rough oak bark
  sets.darkBark = generateTextureSet(THREE, 256, (albedo, bump, rough, s) => {
    const rng = createSeededRng(1515);
    albedo.fillStyle = '#4c3a2b';
    albedo.fillRect(0, 0, s, s);
    bump.fillStyle = '#707070';
    bump.fillRect(0, 0, s, s);
    rough.fillStyle = '#e8e8e8';
    rough.fillRect(0, 0, s, s);

    for (let i = 0; i < 180; i++) {
      const x = rng() * s;
      const y = rng() * s;
      const w = 3 + rng() * 8;
      const h = 24 + rng() * 64;
      const v = 52 + Math.floor(rng() * 40);
      albedo.fillStyle = `rgb(${v + 18},${v + 6},${v - 4})`;
      albedo.fillRect(x, y, w, h);
      const b = 45 + Math.floor(rng() * 140);
      bump.fillStyle = `rgb(${b},${b},${b})`;
      bump.fillRect(x, y, w, h);
    }
  }, { repeatX: 1, repeatY: 3, anisotropy: aniso, fallbackRgb: [76, 58, 43] });

  // 16. Woven Persian-style study rug (intricate crimson/navy/gold medallion & floral borders)
  sets.studyRug = generateTextureSet(THREE, 512, (albedo, bump, rough, s) => {
    const rng = createSeededRng(1616);
    albedo.fillStyle = '#6f221e';
    albedo.fillRect(0, 0, s, s);
    bump.fillStyle = '#909090';
    bump.fillRect(0, 0, s, s);
    rough.fillStyle = '#ececec';
    rough.fillRect(0, 0, s, s);

    // Subtle woven fringe bands on top & bottom edges
    for (let x = 0; x < s; x += 4) {
      albedo.fillStyle = x % 8 === 0 ? '#dcd2bc' : '#b8aa90';
      albedo.fillRect(x, 0, 2, 12);
      albedo.fillRect(x, s - 12, 2, 12);
    }

    // Layered ornate geometric & floral border frames
    albedo.strokeStyle = '#c8a15e';
    albedo.lineWidth = 18;
    albedo.strokeRect(24, 24, s - 48, s - 48);
    albedo.strokeStyle = '#1f3242';
    albedo.lineWidth = 22;
    albedo.strokeRect(48, 48, s - 96, s - 96);
    albedo.strokeStyle = '#d4b374';
    albedo.lineWidth = 4;
    albedo.strokeRect(66, 66, s - 132, s - 132);
    albedo.strokeStyle = '#9e382e';
    albedo.lineWidth = 6;
    albedo.strokeRect(76, 76, s - 152, s - 152);

    // Repeating diamond rosettes along navy border
    albedo.fillStyle = '#d8b674';
    for (let p = 52; p <= s - 52; p += 26) {
      for (const [bx, by] of [[p, 48], [p, s - 48], [48, p], [s - 48, p]]) {
        albedo.beginPath();
        albedo.moveTo(bx, by - 5);
        albedo.lineTo(bx + 5, by);
        albedo.lineTo(bx, by + 5);
        albedo.lineTo(bx - 5, by);
        albedo.closePath();
        albedo.fill();
      }
    }

    // Corner spandrels
    albedo.fillStyle = '#243848';
    for (const [cx, cy] of [[82, 82], [s - 82, 82], [82, s - 82], [s - 82, s - 82]]) {
      albedo.beginPath();
      albedo.arc(cx, cy, 28, 0, Math.PI * 2);
      albedo.fill();
      albedo.strokeStyle = '#d4b170';
      albedo.lineWidth = 3;
      albedo.stroke();
    }

    // Multi-layered central Persian medallion
    const drawDiamond = (rx, ry, fill, stroke, lw) => {
      albedo.fillStyle = fill;
      albedo.beginPath();
      albedo.moveTo(s * 0.5, s * 0.5 - ry);
      albedo.lineTo(s * 0.5 + rx, s * 0.5);
      albedo.lineTo(s * 0.5, s * 0.5 + ry);
      albedo.lineTo(s * 0.5 - rx, s * 0.5);
      albedo.closePath();
      albedo.fill();
      if (stroke) {
        albedo.strokeStyle = stroke;
        albedo.lineWidth = lw;
        albedo.stroke();
      }
    };
    drawDiamond(112, 134, '#1f3344', '#d8b674', 6);
    drawDiamond(74, 92, '#8b2c24', '#e0c082', 4);
    drawDiamond(36, 46, '#d4b06a', '#243848', 3);

    // Fine woven thread lines for realistic wool pile
    albedo.fillStyle = 'rgba(20,14,10,0.08)';
    for (let y = 0; y < s; y += 3) albedo.fillRect(0, y, s, 1);
    paintNoiseGrain(albedo, s, s, rng, 4200, 0.04, 0.13, true);
    paintNoiseGrain(bump, s, s, rng, 3600, 0.08, 0.22, true);
  }, { repeatX: 1, repeatY: 1, anisotropy: aniso, fallbackRgb: [111, 34, 30] });

  // 17. Authentic Soviet shopfront enamel signboards (ПРОДУКТЫ / КНИГИ)
  const makeShopSign = (bg, border, text, seed) =>
    generateTextureSet(THREE, 512, (albedo, bump, rough, s) => {
      const rng = createSeededRng(seed);
      albedo.fillStyle = bg;
      albedo.fillRect(0, 0, s, s);
      bump.fillStyle = '#888888';
      bump.fillRect(0, 0, s, s);
      rough.fillStyle = '#6e6e6e';
      rough.fillRect(0, 0, s, s);

      albedo.strokeStyle = border;
      albedo.lineWidth = 14;
      albedo.strokeRect(20, 44, s - 40, s - 88);
      albedo.lineWidth = 4;
      albedo.strokeRect(36, 60, s - 72, s - 120);

      albedo.fillStyle = '#f3ebd8';
      albedo.font = '700 84px Georgia, serif';
      albedo.textAlign = 'center';
      albedo.textBaseline = 'middle';
      albedo.fillText(text, s * 0.5, s * 0.52);

      bump.fillStyle = '#dcdcdc';
      bump.font = '700 84px Georgia, serif';
      bump.textAlign = 'center';
      bump.textBaseline = 'middle';
      bump.fillText(text, s * 0.5, s * 0.52);

      paintNoiseGrain(albedo, s, s, rng, 1200, 0.03, 0.09, true);
    }, { repeatX: 1, repeatY: 1, anisotropy: aniso, fallbackRgb: [128, 38, 34] });

  sets.sovietSignProducts = makeShopSign('#7c2420', '#d8b46e', 'ПРОДУКТЫ', 1717);
  sets.sovietSignBooks = makeShopSign('#224361', '#d8c59b', 'КНИГИ', 1718);

  // 18. Classical Russian oil landscape painting (rich painterly golden dusk landscape)
  sets.oilPainting = generateTextureSet(THREE, 512, (albedo, bump, rough, s) => {
    const rng = createSeededRng(1818);
    // Atmospheric golden-hour sky with layered painterly clouds
    const sky = albedo.createLinearGradient(0, 0, 0, s * 0.56);
    sky.addColorStop(0, '#364d66');
    sky.addColorStop(0.45, '#7e8e94');
    sky.addColorStop(0.82, '#cfa676');
    sky.addColorStop(1, '#e8c48d');
    albedo.fillStyle = sky;
    albedo.fillRect(0, 0, s, s * 0.56);

    for (let c = 0; c < 18; c++) {
      const cx = rng() * s;
      const cy = s * (0.1 + rng() * 0.34);
      const rx = 35 + rng() * 85;
      const ry = 8 + rng() * 18;
      albedo.fillStyle = c % 2 ? 'rgba(242,212,164,0.34)' : 'rgba(92,84,96,0.28)';
      albedo.beginPath();
      albedo.ellipse(cx, cy, rx, ry, (rng() - 0.5) * 0.2, 0, Math.PI * 2);
      albedo.fill();
    }

    // Distant blue-violet misty forest ridge
    albedo.fillStyle = '#38464b';
    albedo.beginPath();
    albedo.moveTo(0, s * 0.56);
    for (let x = 0; x <= s; x += 12) {
      albedo.lineTo(x, s * 0.5 - Math.sin(x * 0.018) * 20 - Math.sin(x * 0.07) * 8 - rng() * 6);
    }
    albedo.lineTo(s, s * 0.62);
    albedo.lineTo(0, s * 0.62);
    albedo.closePath();
    albedo.fill();

    // Midground dark pine treeline
    albedo.fillStyle = '#253328';
    albedo.beginPath();
    albedo.moveTo(0, s * 0.6);
    for (let x = 0; x <= s; x += 8) {
      albedo.lineTo(x, s * 0.55 - (x < s * 0.35 || x > s * 0.68 ? 22 + rng() * 18 : rng() * 6));
    }
    albedo.lineTo(s, s * 0.66);
    albedo.lineTo(0, s * 0.66);
    albedo.closePath();
    albedo.fill();

    // Foreground meadow & golden sunlit lake reflection
    const meadow = albedo.createLinearGradient(0, s * 0.58, 0, s);
    meadow.addColorStop(0, '#495232');
    meadow.addColorStop(0.5, '#343b24');
    meadow.addColorStop(1, '#1f2416');
    albedo.fillStyle = meadow;
    albedo.fillRect(0, s * 0.58, s, s * 0.42);

    const water = albedo.createLinearGradient(0, s * 0.6, 0, s);
    water.addColorStop(0, '#d8b47f');
    water.addColorStop(0.45, '#7e8f94');
    water.addColorStop(1, '#3b4a52');
    albedo.fillStyle = water;
    albedo.beginPath();
    albedo.moveTo(s * 0.42, s * 0.59);
    albedo.quadraticCurveTo(s * 0.62, s * 0.72, s * 0.36, s);
    albedo.lineTo(s * 0.74, s);
    albedo.quadraticCurveTo(s * 0.78, s * 0.72, s * 0.56, s * 0.59);
    albedo.closePath();
    albedo.fill();

    // Painterly impasto brushstrokes across canvas
    for (let i = 0; i < 420; i++) {
      const x = rng() * s;
      const y = s * 0.58 + rng() * (s * 0.42);
      albedo.fillStyle = rng() > 0.5 ? 'rgba(134,116,64,0.22)' : 'rgba(26,34,20,0.28)';
      albedo.fillRect(x, y, 8 + rng() * 18, 2 + rng() * 4);
    }

    bump.fillStyle = '#808080';
    bump.fillRect(0, 0, s, s);
    rough.fillStyle = '#8e8e8e';
    rough.fillRect(0, 0, s, s);
    paintNoiseGrain(bump, s, s, rng, 4200, 0.08, 0.2, true);
    paintNoiseGrain(albedo, s, s, rng, 1800, 0.03, 0.08, true);
  }, { repeatX: 1, repeatY: 1, anisotropy: aniso, fallbackRgb: [110, 120, 96] });

  // 19. Pleated heavy velvet curtain folds (realistic fabric drapery)
  sets.velvetDrape = generateTextureSet(THREE, 256, (albedo, bump, rough, s) => {
    const rng = createSeededRng(1919);
    for (let x = 0; x < s; x++) {
      const fold = 0.5 + 0.5 * Math.sin((x / s) * Math.PI * 10);
      const r = Math.floor(20 + fold * 28);
      const g = Math.floor(54 + fold * 48);
      const b = Math.floor(38 + fold * 32);
      albedo.fillStyle = `rgb(${r},${g},${b})`;
      albedo.fillRect(x, 0, 1, s);

      const bv = Math.floor(60 + fold * 160);
      bump.fillStyle = `rgb(${bv},${bv},${bv})`;
      bump.fillRect(x, 0, 1, s);

      const rv = Math.floor(175 + (1 - fold) * 65);
      rough.fillStyle = `rgb(${rv},${rv},${rv})`;
      rough.fillRect(x, 0, 1, s);
    }
    paintNoiseGrain(albedo, s, s, rng, 1200, 0.03, 0.07, true);
  }, { repeatX: 1, repeatY: 1, anisotropy: aniso, fallbackRgb: [36, 78, 54] });

  // 20. Carved Walnut Boiserie Wainscoting Panels (for Study Walls)
  sets.boiserie = generateTextureSet(THREE, 512, (albedo, bump, rough, s) => {
    const rng = createSeededRng(2020);
    albedo.fillStyle = '#56361f';
    albedo.fillRect(0, 0, s, s);
    bump.fillStyle = '#909090';
    bump.fillRect(0, 0, s, s);
    rough.fillStyle = '#767676';
    rough.fillRect(0, 0, s, s);

    for (let x = 0; x < s; x += 4) {
      const d = Math.floor((rng() - 0.5) * 14);
      albedo.fillStyle = `rgb(${86 + d},${54 + Math.floor(d * 0.6)},${31 + Math.floor(d * 0.3)})`;
      albedo.fillRect(x, 0, 4, s);
    }

    for (const px of [36, 276]) {
      albedo.strokeStyle = '#331d0e';
      albedo.lineWidth = 10;
      albedo.strokeRect(px, 46, 200, s - 92);
      albedo.strokeStyle = '#7e5232';
      albedo.lineWidth = 5;
      albedo.strokeRect(px + 12, 58, 176, s - 116);

      bump.strokeStyle = '#303030';
      bump.lineWidth = 12;
      bump.strokeRect(px, 46, 200, s - 92);
      bump.strokeStyle = '#e0e0e0';
      bump.lineWidth = 6;
      bump.strokeRect(px + 12, 58, 176, s - 116);
    }
  }, { repeatX: 4, repeatY: 1, anisotropy: aniso, fallbackRgb: [86, 54, 31] });

  // 21. Textured Russian Countryside Meadow Grass (replaces flat uniform green)
  sets.meadowGrass = generateTextureSet(THREE, 512, (albedo, bump, rough, s) => {
    const rng = createSeededRng(2121);
    albedo.fillStyle = '#4e6334';
    albedo.fillRect(0, 0, s, s);
    bump.fillStyle = '#808080';
    bump.fillRect(0, 0, s, s);
    rough.fillStyle = '#e4e4e4';
    rough.fillRect(0, 0, s, s);

    for (let i = 0; i < 120; i++) {
      const x = rng() * s;
      const y = rng() * s;
      const rad = 18 + rng() * 54;
      const g = albedo.createRadialGradient(x, y, 2, x, y, rad);
      const tone = rng();
      g.addColorStop(0, tone < 0.35 ? 'rgba(66,86,38,0.45)' : tone < 0.72 ? 'rgba(96,108,52,0.36)' : 'rgba(84,74,48,0.34)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      albedo.fillStyle = g;
      albedo.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    for (let i = 0; i < 5500; i++) {
      const x = rng() * s;
      const y = rng() * s;
      const len = 4 + rng() * 10;
      const a = -Math.PI * 0.5 + (rng() - 0.5) * 0.9;
      const r = 64 + Math.floor(rng() * 52);
      const gr = 86 + Math.floor(rng() * 56);
      const b = 36 + Math.floor(rng() * 28);
      albedo.strokeStyle = `rgba(${r},${gr},${b},0.65)`;
      albedo.lineWidth = 1.2;
      albedo.beginPath();
      albedo.moveTo(x, y);
      albedo.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
      albedo.stroke();

      const bv = 110 + Math.floor(rng() * 110);
      bump.fillStyle = `rgb(${bv},${bv},${bv})`;
      bump.fillRect(x, y, 2, 3);
    }
  }, { repeatX: 26, repeatY: 26, anisotropy: aniso, fallbackRgb: [78, 99, 52] });

  // 22. Lichen & Moss Granite Rock Texture (craggy realistic boulders)
  sets.graniteRock = generateTextureSet(THREE, 512, (albedo, bump, rough, s) => {
    const rng = createSeededRng(2222);
    albedo.fillStyle = '#62635d';
    albedo.fillRect(0, 0, s, s);
    bump.fillStyle = '#808080';
    bump.fillRect(0, 0, s, s);
    rough.fillStyle = '#dcdcdc';
    rough.fillRect(0, 0, s, s);

    // Fractured rock facets & dark crevices
    for (let i = 0; i < 95; i++) {
      const x = rng() * s;
      const y = rng() * s;
      const rad = 16 + rng() * 56;
      const dark = rng() > 0.45;
      const g = albedo.createRadialGradient(x, y, 2, x, y, rad);
      g.addColorStop(0, dark ? 'rgba(54,56,52,0.42)' : 'rgba(136,134,126,0.34)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      albedo.fillStyle = g;
      albedo.fillRect(x - rad, y - rad, rad * 2, rad * 2);

      const bg = bump.createRadialGradient(x, y, 2, x, y, rad);
      bg.addColorStop(0, dark ? 'rgba(40,40,40,0.65)' : 'rgba(225,225,225,0.55)');
      bg.addColorStop(1, 'rgba(128,128,128,0)');
      bump.fillStyle = bg;
      bump.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    // Olive-green moss patches
    for (let i = 0; i < 36; i++) {
      const x = rng() * s;
      const y = rng() * s;
      const rad = 12 + rng() * 34;
      const mg = albedo.createRadialGradient(x, y, 2, x, y, rad);
      mg.addColorStop(0, 'rgba(72,96,46,0.58)');
      mg.addColorStop(1, 'rgba(72,96,46,0)');
      albedo.fillStyle = mg;
      albedo.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    paintNoiseGrain(albedo, s, s, rng, 4200, 0.05, 0.16, true);
    paintNoiseGrain(bump, s, s, rng, 4200, 0.08, 0.22, true);
  }, { repeatX: 2, repeatY: 2, anisotropy: aniso, fallbackRgb: [98, 99, 93] });

  // 23. Alpha-Tested Botanical Foliage Cards (eliminates plastic smooth tree spheres!)
  function makeFoliageAlphaTexture(size, drawFn, fallbackRgb) {
    const surf = makeCanvas(size, size);
    if (!surf) return createFallbackDataTexture(THREE, fallbackRgb[0], fallbackRgb[1], fallbackRgb[2], true);
    surf.ctx.clearRect(0, 0, size, size);
    drawFn(surf.ctx, size);
    const tex = new THREE.CanvasTexture(surf.canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = aniso;
    tex.needsUpdate = true;
    return tex;
  }

  // Broadleaf deciduous branch cluster (Linden / Birch) with hundreds of individual leaves
  const leafClusterTex = makeFoliageAlphaTexture(512, (ctx, s) => {
    const rng = createSeededRng(2323);
    // Woody inner twigs
    ctx.strokeStyle = '#4a3a28';
    ctx.lineCap = 'round';
    for (let b = 0; b < 7; b++) {
      const a = (b / 7) * Math.PI * 2 + rng() * 0.4;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(s * 0.5, s * 0.52);
      ctx.lineTo(s * 0.5 + Math.cos(a) * s * 0.32, s * 0.5 + Math.sin(a) * s * 0.32);
      ctx.stroke();
    }
    // Layered organic leaves (dark deep core -> medium foliage -> sunlit outer leaf tips)
    for (let i = 0; i < 290; i++) {
      const ang = rng() * Math.PI * 2;
      const dist = Math.sqrt(rng()) * (s * 0.41);
      const lx = s * 0.5 + Math.cos(ang) * dist;
      const ly = s * 0.5 + Math.sin(ang) * dist;
      const lw = 11 + rng() * 14;
      const lh = 17 + rng() * 18;
      const rot = rng() * Math.PI * 2;

      const outer = dist / (s * 0.41);
      const shade = 0.65 + outer * 0.42 + (rng() - 0.5) * 0.22;
      const r = Math.min(240, Math.floor(72 * shade));
      const g = Math.min(245, Math.floor(118 * shade));
      const b = Math.min(210, Math.floor(48 * shade));

      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(rot);
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.beginPath();
      ctx.ellipse(0, 0, lw * 0.5, lh * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
      // Subtle leaf midrib vein
      ctx.strokeStyle = `rgba(${Math.floor(r * 0.7)},${Math.floor(g * 0.75)},${Math.floor(b * 0.65)},0.5)`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, -lh * 0.42);
      ctx.lineTo(0, lh * 0.42);
      ctx.stroke();
      ctx.restore();
    }
  }, [68, 108, 46]);

  // Conifer spruce bough & ragged pine-needle skirt texture (maps around spruce cones!)
  const pineBoughTex = makeFoliageAlphaTexture(512, (ctx, s) => {
    const rng = createSeededRng(2424);
    // Dense dark needle core at top fading into ragged drooping bough fringe at bottom
    const baseG = ctx.createLinearGradient(0, 0, 0, s);
    baseG.addColorStop(0, '#1c3320');
    baseG.addColorStop(0.65, '#27452a');
    baseG.addColorStop(0.84, 'rgba(39,69,42,0.95)');
    baseG.addColorStop(1, 'rgba(39,69,42,0)');
    ctx.fillStyle = baseG;
    ctx.fillRect(0, 0, s, s * 0.88);

    // Hundreds of downward-swept spruce needle sprays creating natural jagged bottom edge
    for (let i = 0; i < 650; i++) {
      const x = rng() * s;
      const y = rng() * s * 0.86;
      const len = 18 + rng() * 44;
      const spread = (rng() - 0.5) * 26;
      const shade = 0.7 + rng() * 0.55;
      const r = Math.floor(32 * shade);
      const g = Math.floor(68 * shade);
      const b = Math.floor(38 * shade);
      ctx.strokeStyle = `rgb(${r},${g},${b})`;
      ctx.lineWidth = 2.4 + rng() * 2.5;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + spread, y + len);
      ctx.stroke();
    }
  }, [36, 66, 40]);

  // Woodland Fern & Wild Grass Frond Card (for forest understory)
  const fernFrondTex = makeFoliageAlphaTexture(256, (ctx, s) => {
    const rng = createSeededRng(2525);
    for (let f = 0; f < 9; f++) {
      const baseAngle = -Math.PI * 0.5 + (f / 8 - 0.5) * 1.45;
      const len = s * (0.58 + rng() * 0.34);
      const ex = s * 0.5 + Math.cos(baseAngle) * len;
      const ey = s * 0.96 + Math.sin(baseAngle) * len;
      ctx.strokeStyle = '#2d4c24';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(s * 0.5, s * 0.98);
      ctx.quadraticCurveTo(s * 0.5 + Math.cos(baseAngle) * len * 0.5, s * 0.96 + Math.sin(baseAngle) * len * 0.68, ex, ey);
      ctx.stroke();

      // Leaflets along each fern frond
      for (let t = 0.18; t < 0.96; t += 0.08) {
        const px = s * 0.5 + Math.cos(baseAngle) * len * t;
        const py = s * 0.96 + Math.sin(baseAngle) * len * t;
        const leafLen = (1 - t * 0.72) * 28;
        const shade = 0.75 + t * 0.45 + (rng() - 0.5) * 0.15;
        ctx.fillStyle = `rgb(${Math.floor(56 * shade)},${Math.floor(98 * shade)},${Math.floor(40 * shade)})`;
        for (const side of [-1, 1]) {
          ctx.save();
          ctx.translate(px, py);
          ctx.rotate(baseAngle + side * 1.05);
          ctx.beginPath();
          ctx.ellipse(leafLen * 0.45, 0, leafLen * 0.5, 4.2, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
    }
  }, [54, 92, 38]);

  // 24. Soft Radial Contact Shadow / Ambient Occlusion Decal (grounds objects cleanly on all GPUs)
  const contactShadowTex = makeFoliageAlphaTexture(128, (ctx, s) => {
    const g = ctx.createRadialGradient(s * 0.5, s * 0.5, s * 0.08, s * 0.5, s * 0.5, s * 0.48);
    g.addColorStop(0, 'rgba(10,12,16,0.58)');
    g.addColorStop(0.55, 'rgba(10,12,16,0.26)');
    g.addColorStop(1, 'rgba(10,12,16,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
  }, [16, 18, 22]);

  // 25. Realistic Branching Spruce Bough Spray (for 3D curved multi-whorl conifer branches — ZERO cones!)
  const pineBranchSprayTex = makeFoliageAlphaTexture(512, (ctx, s) => {
    const rng = createSeededRng(2626);
    // Tapered woody central branch stem running from base (bottom center) to tip (top center)
    ctx.strokeStyle = '#3b2b1e';
    ctx.lineCap = 'round';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(s * 0.5, s * 0.98);
    ctx.quadraticCurveTo(s * 0.49, s * 0.52, s * 0.5, s * 0.08);
    ctx.stroke();

    // Draw lateral sub-twigs branching outward symmetrically-asymmetrically from base to tip
    const twigPairs = 11;
    for (let i = 0; i < twigPairs; i++) {
      const t = i / (twigPairs - 1); // 0 = base, 1 = tip
      const sy = s * (0.93 - t * 0.82);
      const envelope = Math.sin(Math.pow(1 - t, 0.72) * Math.PI * 0.78) * 0.88 + 0.14;
      const baseLen = s * 0.43 * envelope;

      for (const side of [-1, 1]) {
        const len = baseLen * (0.82 + rng() * 0.34);
        const angle = -Math.PI * 0.5 + side * (0.62 + (1 - t) * 0.36 + (rng() - 0.5) * 0.14);
        const ex = s * 0.5 + Math.cos(angle) * len;
        const ey = sy + Math.sin(angle) * len;

        // Woody sub-twig
        ctx.strokeStyle = '#382a1d';
        ctx.lineWidth = Math.max(1.8, (1 - t) * 4.5);
        ctx.beginPath();
        ctx.moveTo(s * 0.5, sy);
        ctx.lineTo(ex, ey);
        ctx.stroke();

        // Dense overlapping feathery spruce needle clusters along each sub-twig
        const needleSteps = Math.max(7, Math.floor(len / 9));
        for (let n = 0; n < needleSteps; n++) {
          const nt = n / Math.max(1, needleSteps - 1);
          const nx = s * 0.5 + (ex - s * 0.5) * nt;
          const ny = sy + (ey - sy) * nt;
          for (let k = 0; k < 4; k++) {
            const nSide = k % 2 === 0 ? -1 : 1;
            const nAng = angle + nSide * (0.45 + rng() * 0.52);
            const nLen = (15 + rng() * 19) * (0.65 + (1 - t * 0.45) * 0.5);
            const tipBoost = nt * 0.28 + t * 0.18;
            const shade = 0.62 + tipBoost + (rng() - 0.5) * 0.24;
            const r = Math.min(220, Math.floor(38 * shade));
            const g = Math.min(235, Math.floor(78 * shade));
            const b = Math.min(200, Math.floor(42 * shade));
            ctx.strokeStyle = `rgb(${r},${g},${b})`;
            ctx.lineWidth = 2.6 + rng() * 2.2;
            ctx.beginPath();
            ctx.moveTo(nx, ny);
            ctx.lineTo(nx + Math.cos(nAng) * nLen, ny + Math.sin(nAng) * nLen);
            ctx.stroke();
          }
        }
      }
    }

    // Leader tip needles & central core fullness
    for (let i = 0; i < 120; i++) {
      const t = rng();
      const y = s * (0.94 - t * 0.88);
      const spread = (1 - t * 0.72) * s * 0.14;
      const x = s * 0.5 + (rng() - 0.5) * spread;
      const ang = -Math.PI * 0.5 + (rng() - 0.5) * 1.15;
      const len = 14 + rng() * 22;
      const shade = 0.72 + t * 0.35 + (rng() - 0.5) * 0.2;
      ctx.strokeStyle = `rgb(${Math.floor(42 * shade)},${Math.floor(86 * shade)},${Math.floor(46 * shade)})`;
      ctx.lineWidth = 2.4 + rng() * 2.0;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
      ctx.stroke();
    }
  }, [38, 72, 40]);

  // 26. Soft Feathered Volumetric Sunbeam Shaft Texture
  const sunbeamTex = makeFoliageAlphaTexture(256, (ctx, s) => {
    const g = ctx.createLinearGradient(0, 0, 0, s);
    g.addColorStop(0.0, 'rgba(255,255,255,0)');
    g.addColorStop(0.14, 'rgba(255,255,255,0.62)');
    g.addColorStop(0.52, 'rgba(255,255,255,0.28)');
    g.addColorStop(0.88, 'rgba(255,255,255,0.06)');
    g.addColorStop(1.0, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
    // Soft horizontal bell-curve fade so shaft edges never look sharp
    ctx.globalCompositeOperation = 'destination-in';
    const hg = ctx.createLinearGradient(0, 0, s, 0);
    hg.addColorStop(0.0, 'rgba(0,0,0,0)');
    hg.addColorStop(0.24, 'rgba(0,0,0,0.65)');
    hg.addColorStop(0.5, 'rgba(0,0,0,1)');
    hg.addColorStop(0.76, 'rgba(0,0,0,0.65)');
    hg.addColorStop(1.0, 'rgba(0,0,0,0)');
    ctx.fillStyle = hg;
    ctx.fillRect(0, 0, s, s);
    ctx.globalCompositeOperation = 'source-over';
  }, [255, 245, 220]);

  // 27. Damp Plinth Splashband & Under-Sill Weathering Grime Overlay
  const wallGrimeTex = makeFoliageAlphaTexture(256, (ctx, s) => {
    const rng = createSeededRng(2727);
    const base = ctx.createLinearGradient(0, s, 0, 0);
    base.addColorStop(0, 'rgba(28,26,23,0.72)');
    base.addColorStop(0.32, 'rgba(38,35,31,0.34)');
    base.addColorStop(0.72, 'rgba(46,42,36,0.08)');
    base.addColorStop(1, 'rgba(46,42,36,0)');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, s, s);
    // Vertical rain streaks & damp mottling
    for (let i = 0; i < 110; i++) {
      const x = rng() * s;
      const w = 2 + rng() * 10;
      const h = s * (0.25 + rng() * 0.72);
      const a = 0.06 + rng() * 0.16;
      ctx.fillStyle = `rgba(24,22,19,${a.toFixed(3)})`;
      ctx.fillRect(x, s - h, w, h);
    }
  }, [32, 30, 26]);

  // 28. Scattered Autumn Fallen Leaves Decal (for curbs, sidewalks & woodland trail edges)
  const fallenLeavesTex = makeFoliageAlphaTexture(256, (ctx, s) => {
    const rng = createSeededRng(2828);
    const palette = [
      [156, 98, 42],
      [132, 72, 34],
      [176, 126, 48],
      [108, 64, 34],
      [142, 108, 46],
    ];
    for (let i = 0; i < 165; i++) {
      const ang = rng() * Math.PI * 2;
      const dist = Math.pow(rng(), 0.72) * s * 0.45;
      const x = s * 0.5 + Math.cos(ang) * dist;
      const y = s * 0.5 + Math.sin(ang) * dist;
      const col = palette[Math.floor(rng() * palette.length)];
      const shade = 0.75 + rng() * 0.42;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rng() * Math.PI * 2);
      ctx.fillStyle = `rgba(${Math.floor(col[0] * shade)},${Math.floor(col[1] * shade)},${Math.floor(col[2] * shade)},0.92)`;
      ctx.beginPath();
      ctx.ellipse(0, 0, 4 + rng() * 5, 2.5 + rng() * 3.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }, [145, 95, 42]);

  // 29. Organic Feathered Edge Alpha Map for Woodland Dirt Trails (eliminates sharp ribbon seam!)
  const trailAlphaTex = (() => {
    const bundle = makeCanvas(256, 256);
    if (!bundle) {
      return createFallbackDataTexture(THREE, 255, 255, 255, false);
    }
    const { canvas: c, ctx } = bundle;
    const rng = createSeededRng(2929);
    const g = ctx.createLinearGradient(0, 0, 256, 0);
    g.addColorStop(0.0, '#000000');
    g.addColorStop(0.18, '#666666');
    g.addColorStop(0.32, '#ffffff');
    g.addColorStop(0.68, '#ffffff');
    g.addColorStop(0.82, '#666666');
    g.addColorStop(1.0, '#000000');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    // Organic dirt/leaf edge mottling along both trail margins
    for (let i = 0; i < 220; i++) {
      const isLeft = i % 2 === 0;
      const x = isLeft ? 28 + rng() * 48 : 256 - 28 - rng() * 48;
      const y = rng() * 256;
      const rad = 5 + rng() * 16;
      const dark = rng() > 0.45;
      ctx.fillStyle = dark ? 'rgba(0,0,0,0.42)' : 'rgba(255,255,255,0.34)';
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, Math.PI * 2);
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, 12);
    tex.colorSpace = THREE.NoColorSpace;
    tex.needsUpdate = true;
    return tex;
  })();

  // 30. Organic Feathered Radial Puddle Alpha (natural wet asphalt sheen, ZERO flat oval stickers)
  const puddleAlphaTex = (() => {
    const bundle = makeCanvas(256, 256);
    if (!bundle) {
      return createFallbackDataTexture(THREE, 255, 255, 255, false);
    }
    const { canvas: c, ctx } = bundle;
    const rng = createSeededRng(3030);
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, 256, 256);
    // Layered overlapping soft radial blobs for organic irregular puddle shoreline
    const blobs = [
      [128, 128, 92, 0.78],
      [96, 114, 62, 0.65],
      [162, 138, 66, 0.68],
      [124, 162, 54, 0.58],
      [142, 96, 52, 0.56],
    ];
    for (const [bx, by, br, peak] of blobs) {
      const g = ctx.createRadialGradient(bx, by, br * 0.12, bx, by, br);
      g.addColorStop(0, `rgba(255,255,255,${peak})`);
      g.addColorStop(0.55, `rgba(210,210,210,${(peak * 0.55).toFixed(2)})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();
    }
    // Fine damp edge breakup speckles
    for (let i = 0; i < 65; i++) {
      const ang = rng() * Math.PI * 2;
      const dist = 48 + rng() * 58;
      const x = 128 + Math.cos(ang) * dist;
      const y = 128 + Math.sin(ang) * dist;
      const r = 4 + rng() * 14;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(0,0,0,0.45)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.colorSpace = THREE.NoColorSpace;
    tex.needsUpdate = true;
    return tex;
  })();

  // 31. 1970s Soviet Retro Vertical-Stripe Damask Wallpaper (for cozy-apartment)
  sets.wallpaperRetro = generateTextureSet(THREE, 512, (albedo, bump, rough, s) => {
    const rng = createSeededRng(3131);
    albedo.fillStyle = '#d9ccb2';
    albedo.fillRect(0, 0, s, s);
    bump.fillStyle = '#868686';
    bump.fillRect(0, 0, s, s);
    rough.fillStyle = '#dedede';
    rough.fillRect(0, 0, s, s);

    // Soft alternating warm cream & ochre-beige stripes
    const stripeW = 32;
    for (let x = 0; x < s; x += stripeW) {
      const idx = Math.floor(x / stripeW);
      albedo.fillStyle = idx % 2 === 0 ? 'rgba(188,164,126,0.28)' : 'rgba(244,236,218,0.22)';
      albedo.fillRect(x, 0, stripeW, s);
      albedo.fillStyle = 'rgba(154,132,96,0.24)';
      albedo.fillRect(x, 0, 2, s);
      bump.fillStyle = idx % 2 === 0 ? '#989898' : '#7e7e7e';
      bump.fillRect(x, 0, stripeW, s);
    }

    // Subtle vintage floral damask medallions printed along stripes
    for (let y = 32; y < s; y += 64) {
      for (let x = 16; x < s; x += 64) {
        const ox = x + ((Math.floor(y / 64) % 2) * 32);
        albedo.fillStyle = 'rgba(154,116,74,0.26)';
        albedo.beginPath();
        albedo.ellipse(ox % s, y, 7, 13, 0, 0, Math.PI * 2);
        albedo.fill();
        albedo.beginPath();
        albedo.ellipse((ox - 7 + s) % s, y - 3, 4.5, 8, -0.5, 0, Math.PI * 2);
        albedo.ellipse((ox + 7) % s, y - 3, 4.5, 8, 0.5, 0, Math.PI * 2);
        albedo.fill();
        albedo.fillStyle = 'rgba(116,132,94,0.22)';
        albedo.fillRect((ox - 1 + s) % s, y + 10, 2, 16);
      }
    }
    paintNoiseGrain(albedo, s, s, rng, 2800, 0.02, 0.07, true);
    paintNoiseGrain(bump, s, s, rng, 2200, 0.04, 0.1, true);
  }, { repeatX: 4, repeatY: 2, anisotropy: aniso, fallbackRgb: [217, 204, 178] });

  // 32. Authentic Soviet Ornate Wall Carpet (Ковёр на стене)
  sets.wallCarpet = generateTextureSet(THREE, 512, (albedo, bump, rough, s) => {
    const rng = createSeededRng(3232);
    albedo.fillStyle = '#6c1f1c';
    albedo.fillRect(0, 0, s, s);
    bump.fillStyle = '#888888';
    bump.fillRect(0, 0, s, s);
    rough.fillStyle = '#f0f0f0';
    rough.fillRect(0, 0, s, s);

    // Outer cream/ochre guard borders & navy botanical frame
    albedo.strokeStyle = '#d7b470';
    albedo.lineWidth = 14;
    albedo.strokeRect(18, 18, s - 36, s - 36);
    albedo.strokeStyle = '#1b2c3d';
    albedo.lineWidth = 28;
    albedo.strokeRect(42, 42, s - 84, s - 84);
    albedo.strokeStyle = '#c99c54';
    albedo.lineWidth = 5;
    albedo.strokeRect(62, 62, s - 124, s - 124);

    // Repeating warm ochre rosettes inside the dark navy border
    for (let p = 44; p <= s - 44; p += 24) {
      for (const [bx, by] of [[p, 42], [p, s - 42], [42, p], [s - 42, p]]) {
        albedo.fillStyle = '#d49a52';
        albedo.fillRect(bx - 5, by - 5, 10, 10);
        albedo.fillStyle = '#8a2a24';
        albedo.fillRect(bx - 2, by - 2, 4, 4);
      }
    }

    // Intricate stepped central triple-medallion motif
    const cx = s * 0.5;
    const cy = s * 0.5;
    const drawOct = (rx, ry, fill, stroke) => {
      albedo.fillStyle = fill;
      albedo.beginPath();
      albedo.moveTo(cx - rx * 0.5, cy - ry);
      albedo.lineTo(cx + rx * 0.5, cy - ry);
      albedo.lineTo(cx + rx, cy - ry * 0.45);
      albedo.lineTo(cx + rx, cy + ry * 0.45);
      albedo.lineTo(cx + rx * 0.5, cy + ry);
      albedo.lineTo(cx - rx * 0.5, cy + ry);
      albedo.lineTo(cx - rx, cy + ry * 0.45);
      albedo.lineTo(cx - rx, cy - ry * 0.45);
      albedo.closePath();
      albedo.fill();
      albedo.strokeStyle = stroke;
      albedo.lineWidth = 4;
      albedo.stroke();
    };
    drawOct(136, 104, '#213548', '#d8b46e');
    drawOct(94, 70, '#852822', '#e2c484');
    drawOct(48, 36, '#d9b56e', '#213548');

    // Woven wool horizontal ridges
    albedo.fillStyle = 'rgba(24,14,10,0.12)';
    for (let y = 0; y < s; y += 3) albedo.fillRect(0, y, s, 1);
    paintNoiseGrain(albedo, s, s, rng, 4000, 0.04, 0.14, true);
    paintNoiseGrain(bump, s, s, rng, 3500, 0.08, 0.22, true);
  }, { repeatX: 1, repeatY: 1, anisotropy: aniso, fallbackRgb: [108, 31, 28] });

  // 33. Vintage Russian Railway Station Clock Dial (Roman numerals, minute track, hands at 17:20)
  sets.stationClockDial = generateTextureSet(THREE, 512, (albedo, bump, rough, s) => {
    const cx = s * 0.5;
    const cy = s * 0.5;
    const r = s * 0.47;
    albedo.fillStyle = '#25282b';
    albedo.fillRect(0, 0, s, s);
    bump.fillStyle = '#808080';
    bump.fillRect(0, 0, s, s);
    rough.fillStyle = '#565656';
    rough.fillRect(0, 0, s, s);

    // Aged warm-ivory enamel dial face with subtle vignette
    const dialGrad = albedo.createRadialGradient(cx, cy, r * 0.1, cx, cy, r);
    dialGrad.addColorStop(0, '#f7f1e1');
    dialGrad.addColorStop(0.84, '#ece2c9');
    dialGrad.addColorStop(1, '#cfc2a5');
    albedo.fillStyle = dialGrad;
    albedo.beginPath();
    albedo.arc(cx, cy, r, 0, Math.PI * 2);
    albedo.fill();

    // Concentric railway minute rings
    albedo.strokeStyle = '#1b1d20';
    albedo.lineWidth = 6;
    albedo.beginPath();
    albedo.arc(cx, cy, r * 0.94, 0, Math.PI * 2);
    albedo.stroke();
    albedo.lineWidth = 2.5;
    albedo.beginPath();
    albedo.arc(cx, cy, r * 0.85, 0, Math.PI * 2);
    albedo.stroke();

    // 60 minute ticks + 12 bold hour ticks
    for (let i = 0; i < 60; i++) {
      const ang = (i / 60) * Math.PI * 2 - Math.PI * 0.5;
      const isHour = i % 5 === 0;
      const r0 = r * (isHour ? 0.84 : 0.88);
      const r1 = r * 0.94;
      albedo.strokeStyle = '#1b1d20';
      albedo.lineWidth = isHour ? 5 : 2;
      albedo.beginPath();
      albedo.moveTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0);
      albedo.lineTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1);
      albedo.stroke();
    }

    // Roman numerals I..XII
    const numerals = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
    albedo.fillStyle = '#16181b';
    albedo.font = '700 34px Georgia, serif';
    albedo.textAlign = 'center';
    albedo.textBaseline = 'middle';
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2 - Math.PI * 0.5;
      albedo.fillText(numerals[i], cx + Math.cos(ang) * r * 0.71, cy + Math.sin(ang) * r * 0.71);
    }

    // Ornate black steel clock hands set to 17:20
    const drawHand = (angleRad, length, width) => {
      albedo.save();
      albedo.translate(cx, cy);
      albedo.rotate(angleRad);
      albedo.fillStyle = '#15171a';
      albedo.beginPath();
      albedo.moveTo(-width * 0.5, 24);
      albedo.lineTo(width * 0.5, 24);
      albedo.lineTo(width * 0.25, -length);
      albedo.lineTo(0, -length - 12);
      albedo.lineTo(-width * 0.25, -length);
      albedo.closePath();
      albedo.fill();
      albedo.restore();
    };
    drawHand((5.33 / 12) * Math.PI * 2, r * 0.5, 14); // hour hand
    drawHand((20 / 60) * Math.PI * 2, r * 0.76, 10); // minute hand
    albedo.fillStyle = '#b48a3e';
    albedo.beginPath();
    albedo.arc(cx, cy, 12, 0, Math.PI * 2);
    albedo.fill();
  }, { repeatX: 1, repeatY: 1, anisotropy: aniso, fallbackRgb: [238, 228, 204] });

  // 34. Railway Platform Enamel Sign ("ПУТЬ 1 · ПЕРРОН") & Train Route Plaque ("МОСКВА — ЛЕНИНГРАД")
  const makeEnamelPlaque = (bg, border, text, fontSize, seed) =>
    generateTextureSet(THREE, 512, (albedo, bump, rough, s) => {
      const rng = createSeededRng(seed);
      albedo.fillStyle = bg;
      albedo.fillRect(0, 0, s, s);
      bump.fillStyle = '#888888';
      bump.fillRect(0, 0, s, s);
      rough.fillStyle = '#5c5c5c';
      rough.fillRect(0, 0, s, s);

      albedo.strokeStyle = border;
      albedo.lineWidth = 12;
      albedo.strokeRect(18, 96, s - 36, s - 192);
      albedo.fillStyle = '#f5f1e6';
      albedo.font = `700 ${fontSize}px Georgia, serif`;
      albedo.textAlign = 'center';
      albedo.textBaseline = 'middle';
      albedo.fillText(text, s * 0.5, s * 0.51);
      paintNoiseGrain(albedo, s, s, rng, 900, 0.02, 0.07, true);
    }, { repeatX: 1, repeatY: 1, anisotropy: aniso, fallbackRgb: [30, 62, 98] });

  sets.enamelPlatformSign = makeEnamelPlaque('#1d3e62', '#ede6d5', 'ПУТЬ 1 · ПЕРРОН', 44, 3434);
  sets.trainRouteBoard = makeEnamelPlaque('#1e4232', '#e4c982', 'МОСКВА — ЛЕНИНГРАД', 34, 3435);
  sets.houseNumberPlaque = makeEnamelPlaque('#1c4678', '#f2efe6', 'ПР. МИРА · 14', 48, 3436);
  sets.soyuzpechatSign = makeEnamelPlaque('#205b62', '#f0dc9c', 'СОЮЗПЕЧАТЬ', 56, 3437);

  // 35. Soviet Courtyard & Street Notice Board (Доска объявлений)
  sets.sovietNoticeBoard = generateTextureSet(THREE, 512, (albedo, bump, rough, s) => {
    const rng = createSeededRng(3535);
    albedo.fillStyle = '#8b6844';
    albedo.fillRect(0, 0, s, s);
    bump.fillStyle = '#808080';
    bump.fillRect(0, 0, s, s);
    rough.fillStyle = '#d4d4d4';
    rough.fillRect(0, 0, s, s);

    // Red Soviet header strip "ОБЪЯВЛЕНИЯ"
    albedo.fillStyle = '#8e241e';
    albedo.fillRect(16, 18, s - 32, 68);
    albedo.fillStyle = '#f2e8cf';
    albedo.font = '700 40px Georgia, serif';
    albedo.textAlign = 'center';
    albedo.textBaseline = 'middle';
    albedo.fillText('ОБЪЯВЛЕНИЯ', s * 0.5, 53);

    // Pinned paper flyers, announcements & newspaper clippings
    const flyers = [
      [32, 112, 126, 158, '#ede6d4', -0.04],
      [182, 108, 142, 174, '#f4efe2', 0.03],
      [348, 116, 128, 146, '#e5d9bc', -0.02],
      [42, 294, 150, 176, '#f2ead8', 0.02],
      [216, 304, 122, 152, '#dfe6dc', -0.05],
      [362, 286, 118, 172, '#f0e6cc', 0.04],
    ];
    for (const [fx, fy, fw, fh, col, rot] of flyers) {
      albedo.save();
      albedo.translate(fx + fw * 0.5, fy + fh * 0.5);
      albedo.rotate(rot);
      albedo.fillStyle = 'rgba(20,16,12,0.22)';
      albedo.fillRect(-fw * 0.5 + 4, -fh * 0.5 + 4, fw, fh);
      albedo.fillStyle = col;
      albedo.fillRect(-fw * 0.5, -fh * 0.5, fw, fh);
      // Simulated printed text lines
      albedo.fillStyle = '#4c463e';
      albedo.fillRect(-fw * 0.38, -fh * 0.36, fw * 0.76, 6);
      albedo.fillStyle = '#6e665c';
      for (let ly = -fh * 0.2; ly < fh * 0.36; ly += 14) {
        albedo.fillRect(-fw * 0.38, ly, fw * (0.45 + rng() * 0.32), 3);
      }
      // Red pushpin
      albedo.fillStyle = '#a82c24';
      albedo.beginPath();
      albedo.arc(0, -fh * 0.43, 5, 0, Math.PI * 2);
      albedo.fill();
      albedo.restore();
    }
    paintNoiseGrain(albedo, s, s, rng, 1800, 0.02, 0.08, true);
  }, { repeatX: 1, repeatY: 1, anisotropy: aniso, fallbackRgb: [140, 104, 68] });

  // 36. Smoked Bronze-Gold Modern Curtain-Wall Glass (skyline material diversity)
  sets.curtainGlassBronze = generateTextureSet(THREE, 512, (albedo, bump, rough, s) => {
    const rng = createSeededRng(3636);
    albedo.fillStyle = '#5c5244';
    albedo.fillRect(0, 0, s, s);
    bump.fillStyle = '#a0a0a0';
    bump.fillRect(0, 0, s, s);
    rough.fillStyle = '#262626';
    rough.fillRect(0, 0, s, s);

    const cols = 4;
    const rows = 4;
    const cw = s / cols;
    const rh = s / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = c * cw;
        const y = r * rh;
        const lit = rng() > 0.65;
        const g = albedo.createLinearGradient(x, y, x, y + rh);
        g.addColorStop(0, lit ? '#d5be98' : '#857866');
        g.addColorStop(0.55, lit ? '#a89270' : '#52493e');
        g.addColorStop(1, '#322d27');
        albedo.fillStyle = g;
        albedo.fillRect(x + 5, y + 6, cw - 10, rh - 20);

        albedo.fillStyle = '#2b2824';
        albedo.fillRect(x, y + rh - 14, cw, 14);
        rough.fillStyle = '#929292';
        rough.fillRect(x, y + rh - 14, cw, 14);

        albedo.fillStyle = '#3f3b35';
        albedo.fillRect(x, y, 5, rh);
        albedo.fillRect(x + cw - 5, y, 5, rh);
        albedo.fillRect(x, y, cw, 6);
        bump.fillStyle = '#f0f0f0';
        bump.fillRect(x, y, 5, rh);
        bump.fillRect(x, y, cw, 6);
      }
    }
  }, { repeatX: 2, repeatY: 3, anisotropy: aniso, fallbackRgb: [96, 84, 70] });

  // 37. Seamless Fine Isotropic Capillary Water Ripple Normal Map (realistic subtle river/lake reflections)
  const waterRippleNormalTex = (() => {
    const size = 256;
    const bundle = makeCanvas(size, size);
    if (!bundle) return createFallbackDataTexture(THREE, 128, 128, 255, false);
    const { canvas: c, ctx } = bundle;
    const img = ctx.createImageData(size, size);
    const heights = new Float32Array(size * size);
    const tau = Math.PI * 2;
    const waves = [
      [3, 5, 0.22, 0.4],
      [-5, 3, 0.2, 1.3],
      [7, -6, 0.18, 2.2],
      [-8, -7, 0.16, 0.9],
      [11, 9, 0.13, 3.1],
      [-13, 10, 0.11, 4.7],
      [17, -14, 0.09, 1.8],
      [-19, -16, 0.07, 5.2],
      [23, 19, 0.05, 0.6],
    ];
    for (let y = 0; y < size; y++) {
      const v = y / size;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        let h = 0;
        for (const [fx, fy, amp, ph] of waves) {
          h += Math.sin(tau * (fx * u + fy * v) + ph) * amp;
        }
        heights[y * size + x] = h;
      }
    }
    const strength = 0.88;
    for (let y = 0; y < size; y++) {
      const ym = (y - 1 + size) % size;
      const yp = (y + 1) % size;
      for (let x = 0; x < size; x++) {
        const xm = (x - 1 + size) % size;
        const xp = (x + 1) % size;
        const dx = (heights[y * size + xp] - heights[y * size + xm]) * strength;
        const dy = (heights[yp * size + x] - heights[ym * size + x]) * strength;
        const inv = 1 / Math.hypot(-dx, -dy, 1);
        const idx = (y * size + x) * 4;
        img.data[idx] = Math.round(((-dx * inv) * 0.5 + 0.5) * 255);
        img.data[idx + 1] = Math.round(((-dy * inv) * 0.5 + 0.5) * 255);
        img.data[idx + 2] = Math.round(((1 * inv) * 0.5 + 0.5) * 255);
        img.data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return finalizeTexture(THREE, c, { isColor: false, repeatX: 22, repeatY: 30, anisotropy: aniso });
  })();

  // 38. Weathering & Damage Decals (repaired asphalt patches, tar cracks, chipped plaster, rust streaks, moss)
  const asphaltPatchTex = makeFoliageAlphaTexture(256, (ctx, s) => {
    const rng = createSeededRng(3838);
    // Irregular patched dark bitumen repair slab with glossy tar-sealed perimeter
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(s * 0.14, s * 0.24);
    ctx.lineTo(s * 0.48, s * 0.14);
    ctx.lineTo(s * 0.86, s * 0.22);
    ctx.lineTo(s * 0.9, s * 0.74);
    ctx.lineTo(s * 0.58, s * 0.88);
    ctx.lineTo(s * 0.18, s * 0.82);
    ctx.closePath();
    ctx.fillStyle = 'rgba(28,30,34,0.88)';
    ctx.fill();
    ctx.lineWidth = 7;
    ctx.strokeStyle = 'rgba(14,15,18,0.95)';
    ctx.stroke();
    ctx.clip();
    for (let i = 0; i < 1600; i++) {
      const v = 22 + Math.floor(rng() * 44);
      ctx.fillStyle = `rgba(${v},${v + 1},${v + 3},0.65)`;
      ctx.fillRect(rng() * s, rng() * s, 1.5 + rng() * 2.5, 1.5 + rng() * 2.5);
    }
    ctx.restore();
  }, [30, 32, 36]);

  const asphaltCrackTex = makeFoliageAlphaTexture(256, (ctx, s) => {
    const rng = createSeededRng(3939);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let b = 0; b < 5; b++) {
      let cx = s * (0.15 + rng() * 0.7);
      let cy = s * (0.1 + rng() * 0.2);
      ctx.strokeStyle = 'rgba(16,17,20,0.85)';
      ctx.lineWidth = 2.4 + rng() * 2.4;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      for (let st = 0; st < 11; st++) {
        cx += (rng() - 0.5) * 34;
        cy += 14 + rng() * 22;
        ctx.lineTo(cx, cy);
      }
      ctx.stroke();
      // Subtle weathered grey chipped lip beside tar seal
      ctx.strokeStyle = 'rgba(116,118,122,0.28)';
      ctx.lineWidth = 5;
      ctx.stroke();
    }
  }, [22, 24, 28]);

  const plasterDamageTex = makeFoliageAlphaTexture(256, (ctx, s) => {
    const rng = createSeededRng(4040);
    // Soft damp halo around chipped plaster edge
    const g = ctx.createRadialGradient(s * 0.5, s * 0.5, s * 0.16, s * 0.5, s * 0.5, s * 0.48);
    g.addColorStop(0, 'rgba(42,36,30,0.68)');
    g.addColorStop(0.7, 'rgba(66,58,48,0.34)');
    g.addColorStop(1, 'rgba(66,58,48,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);

    // Jagged exposed brick cavity
    ctx.save();
    ctx.beginPath();
    const pts = 14;
    for (let i = 0; i < pts; i++) {
      const a = (i / pts) * Math.PI * 2;
      const rad = s * (0.24 + rng() * 0.14);
      const px = s * 0.5 + Math.cos(a) * rad;
      const py = s * 0.5 + Math.sin(a) * rad * 0.85;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = '#92887b';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(34,28,22,0.72)';
    ctx.stroke();
    ctx.clip();

    // Aged red bricks inside cavity
    const bh = 20;
    const bw = 42;
    for (let y = 0; y < s; y += bh) {
      const off = ((y / bh) % 2) * (bw * 0.5);
      for (let x = -bw; x < s + bw; x += bw) {
        const r = 128 + Math.floor(rng() * 38);
        const gr = 58 + Math.floor(rng() * 22);
        const bl = 42 + Math.floor(rng() * 18);
        ctx.fillStyle = `rgb(${r},${gr},${bl})`;
        ctx.fillRect(x + off + 2, y + 2, bw - 4, bh - 4);
      }
    }
    paintNoiseGrain(ctx, s, s, rng, 900, 0.05, 0.16, true);
    ctx.restore();
  }, [132, 68, 52]);

  const rustStreakTex = makeFoliageAlphaTexture(256, (ctx, s) => {
    const rng = createSeededRng(4141);
    for (let i = 0; i < 28; i++) {
      const x = s * (0.08 + rng() * 0.84);
      const w = 3 + rng() * 13;
      const h = s * (0.3 + rng() * 0.68);
      const g = ctx.createLinearGradient(0, 0, 0, h);
      const isRust = rng() > 0.35;
      g.addColorStop(0, isRust ? 'rgba(112,56,28,0.68)' : 'rgba(36,34,30,0.58)');
      g.addColorStop(0.45, isRust ? 'rgba(128,68,34,0.34)' : 'rgba(46,43,38,0.28)');
      g.addColorStop(1, 'rgba(90,50,28,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x, 0, w, h);
    }
  }, [112, 58, 30]);

  const mossWaterlineTex = makeFoliageAlphaTexture(256, (ctx, s) => {
    const rng = createSeededRng(4242);
    const g = ctx.createLinearGradient(0, s, 0, 0);
    g.addColorStop(0, 'rgba(28,42,24,0.86)');
    g.addColorStop(0.35, 'rgba(46,62,34,0.62)');
    g.addColorStop(0.7, 'rgba(56,64,42,0.22)');
    g.addColorStop(1, 'rgba(56,64,42,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 120; i++) {
      const x = rng() * s;
      const y = s * (0.32 + rng() * 0.68);
      const r = 4 + rng() * 16;
      ctx.fillStyle = rng() > 0.45 ? 'rgba(44,68,28,0.34)' : 'rgba(22,26,20,0.32)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }, [44, 62, 32]);

  const wornRoadPaintTex = makeFoliageAlphaTexture(256, (ctx, s) => {
    const rng = createSeededRng(4343);
    ctx.fillStyle = 'rgba(228,224,212,0.82)';
    ctx.fillRect(0, 0, s, s);
    // Scuffed tire-wear abrasion & chipped paint gaps
    ctx.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 240; i++) {
      ctx.fillStyle = `rgba(0,0,0,${(0.14 + rng() * 0.48).toFixed(2)})`;
      ctx.fillRect(rng() * s, rng() * s, 3 + rng() * 18, 2 + rng() * 9);
    }
    ctx.globalCompositeOperation = 'source-over';
  }, [224, 220, 208]);

  // 39. Additional Authentic Russian Urban / Station Signage & Timetable
  sets.sovietSignPharmacy = makeShopSign('#1d563c', '#e6dfc8', 'АПТЕКА', 4401);
  sets.sovietSignBakery = makeShopSign('#6b4222', '#e8ca86', 'БУЛОЧНАЯ', 4402);
  sets.entranceNumber = makeEnamelPlaque('#1d4b82', '#f2efe6', 'ПОДЪЕЗД 2', 58, 4403);
  sets.stationTimetable = generateTextureSet(THREE, 512, (albedo, bump, rough, s) => {
    albedo.fillStyle = '#1d2730';
    albedo.fillRect(0, 0, s, s);
    bump.fillStyle = '#808080';
    bump.fillRect(0, 0, s, s);
    rough.fillStyle = '#5a5a5a';
    rough.fillRect(0, 0, s, s);

    albedo.fillStyle = '#8e2a22';
    albedo.fillRect(16, 16, s - 32, 66);
    albedo.fillStyle = '#f4ebd4';
    albedo.font = '700 34px Georgia, serif';
    albedo.textAlign = 'center';
    albedo.textBaseline = 'middle';
    albedo.fillText('РАСПИСАНИЕ ПОЕЗДОВ', s * 0.5, 49);

    const rows = [
      ['002А', 'ЛЕНИНГРАД', '17:35', 'ПУТЬ 1'],
      ['018Г', 'ЯРОСЛАВЛЬ', '18:05', 'ПУТЬ 2'],
      ['024М', 'КАЗАНЬ', '18:40', 'ПУТЬ 3'],
      ['046В', 'ВОРОНЕЖ', '19:15', 'ПУТЬ 1'],
      ['062С', 'СОЧИ', '19:50', 'ПУТЬ 4'],
      ['104Ч', 'Н. НОВГОРОД', '20:20', 'ПУТЬ 2'],
    ];
    albedo.textAlign = 'left';
    albedo.font = '600 24px monospace';
    rows.forEach((row, idx) => {
      const y = 114 + idx * 62;
      albedo.fillStyle = idx % 2 === 0 ? '#26333e' : '#1f2b35';
      albedo.fillRect(18, y - 22, s - 36, 52);
      albedo.fillStyle = '#f0cf7c';
      albedo.fillText(row[0], 30, y + 4);
      albedo.fillStyle = '#eef1f3';
      albedo.fillText(row[1], 116, y + 4);
      albedo.fillStyle = '#a8e0a4';
      albedo.fillText(row[2], 314, y + 4);
      albedo.fillStyle = '#d4d8dc';
      albedo.fillText(row[3], 402, y + 4);
    });
  }, { repeatX: 1, repeatY: 1, anisotropy: aniso, fallbackRgb: [30, 40, 50] });

  // 40. Photorealistic Window Interior Warm Glow & Exterior Reflective Dark Glass (eliminates flat CGI rectangles!)
  sets.windowInteriorWarm = generateTextureSet(THREE, 512, (albedo, bump, rough, s) => {
    const rng = createSeededRng(4501);
    // Deep warm interior room depth gradient (darker near ceiling & corners, warm lamp glow in center-upper room)
    const bg = albedo.createLinearGradient(0, 0, 0, s);
    bg.addColorStop(0.0, '#1e1610');
    bg.addColorStop(0.22, '#5a3a1e');
    bg.addColorStop(0.58, '#8d5b2c');
    bg.addColorStop(0.86, '#482e18');
    bg.addColorStop(1.0, '#221810');
    albedo.fillStyle = bg;
    albedo.fillRect(0, 0, s, s);

    // Warm incandescent ceiling/table lamp pool inside room
    const lamp = albedo.createRadialGradient(s * 0.52, s * 0.34, s * 0.04, s * 0.52, s * 0.42, s * 0.48);
    lamp.addColorStop(0.0, 'rgba(255, 224, 158, 0.92)');
    lamp.addColorStop(0.32, 'rgba(232, 166, 86, 0.58)');
    lamp.addColorStop(0.7, 'rgba(140, 82, 34, 0.22)');
    lamp.addColorStop(1.0, 'rgba(24, 16, 10, 0)');
    albedo.fillStyle = lamp;
    albedo.fillRect(0, 0, s, s);

    // Subtle interior furniture & bookshelf / chandelier silhouettes
    albedo.fillStyle = 'rgba(28, 18, 12, 0.42)';
    albedo.fillRect(s * 0.08, s * 0.62, s * 0.26, s * 0.38);
    albedo.fillRect(s * 0.68, s * 0.56, s * 0.22, s * 0.44);
    // Framed picture / wall cornice band inside room
    albedo.fillStyle = 'rgba(34, 22, 14, 0.36)';
    albedo.fillRect(0, 0, s, s * 0.11);
    albedo.fillStyle = 'rgba(255, 214, 142, 0.16)';
    albedo.fillRect(s * 0.38, s * 0.24, s * 0.24, s * 0.26);

    // Draped sheer curtain folds along left & right interior edges
    for (const side of [0, 1]) {
      const gx0 = side === 0 ? 0 : s * 0.72;
      const gx1 = side === 0 ? s * 0.28 : s;
      const cg = albedo.createLinearGradient(gx0, 0, gx1, 0);
      cg.addColorStop(side === 0 ? 0 : 1, 'rgba(22, 16, 12, 0.68)');
      cg.addColorStop(0.55, 'rgba(84, 58, 34, 0.34)');
      cg.addColorStop(side === 0 ? 1 : 0, 'rgba(84, 58, 34, 0)');
      albedo.fillStyle = cg;
      albedo.fillRect(gx0, 0, s * 0.28, s);
    }

    // Subtle diagonal glass exterior sky reflection streak
    const streak = albedo.createLinearGradient(0, 0, s, s * 0.75);
    streak.addColorStop(0.0, 'rgba(195, 218, 240, 0.0)');
    streak.addColorStop(0.42, 'rgba(195, 218, 240, 0.11)');
    streak.addColorStop(0.5, 'rgba(218, 232, 248, 0.18)');
    streak.addColorStop(0.62, 'rgba(195, 218, 240, 0.0)');
    albedo.fillStyle = streak;
    albedo.fillRect(0, 0, s, s);

    // Frame edge ambient occlusion / corner dust vignette
    const vig = albedo.createRadialGradient(s * 0.5, s * 0.5, s * 0.26, s * 0.5, s * 0.5, s * 0.68);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(12, 10, 8, 0.52)');
    albedo.fillStyle = vig;
    albedo.fillRect(0, 0, s, s);

    // Subtle antique glass waviness bump + corner dust roughness variation
    bump.fillStyle = '#808080';
    bump.fillRect(0, 0, s, s);
    for (let i = 0; i < 18; i++) {
      const y = (i / 18) * s;
      bump.fillStyle = i % 2 === 0 ? 'rgba(138,138,138,0.22)' : 'rgba(118,118,118,0.22)';
      bump.fillRect(0, y, s, s / 16);
    }
    rough.fillStyle = '#181818';
    rough.fillRect(0, 0, s, s);
    const rv = rough.createRadialGradient(s * 0.5, s * 0.5, s * 0.24, s * 0.5, s * 0.5, s * 0.66);
    rv.addColorStop(0, 'rgba(24,24,24,0)');
    rv.addColorStop(1, 'rgba(128,128,128,0.58)');
    rough.fillStyle = rv;
    rough.fillRect(0, 0, s, s);
    paintNoiseGrain(rough, s, s, rng, 1200, 0.03, 0.12, true);
  }, { repeatX: 1, repeatY: 1, anisotropy: aniso, fallbackRgb: [130, 88, 44] });

  sets.windowReflectiveDark = generateTextureSet(THREE, 512, (albedo, bump, rough, s) => {
    const rng = createSeededRng(4502);
    // Natural sky-to-street reflection gradient over dark unlit room interior
    const bg = albedo.createLinearGradient(0, 0, 0, s);
    bg.addColorStop(0.0, '#2a3f54');
    bg.addColorStop(0.32, '#1f3040');
    bg.addColorStop(0.55, '#141e28');
    bg.addColorStop(1.0, '#0d141c');
    albedo.fillStyle = bg;
    albedo.fillRect(0, 0, s, s);

    // Subtle reflected opposing building cornice & cloud wisps on upper pane
    albedo.fillStyle = 'rgba(162, 188, 212, 0.14)';
    albedo.beginPath();
    albedo.ellipse(s * 0.34, s * 0.22, s * 0.32, s * 0.11, -0.18, 0, Math.PI * 2);
    albedo.fill();
    albedo.fillStyle = 'rgba(196, 212, 228, 0.11)';
    albedo.beginPath();
    albedo.ellipse(s * 0.68, s * 0.34, s * 0.24, s * 0.08, -0.12, 0, Math.PI * 2);
    albedo.fill();

    // Subtle interior curtain/blinds silhouette behind glass
    albedo.fillStyle = 'rgba(190, 182, 168, 0.09)';
    albedo.fillRect(0, 0, s * 0.22, s);
    albedo.fillRect(s * 0.8, 0, s * 0.2, s);
    // Subtle diagonal glass specular reflection band
    const refl = albedo.createLinearGradient(0, s * 0.1, s, s * 0.85);
    refl.addColorStop(0.0, 'rgba(205, 224, 242, 0)');
    refl.addColorStop(0.45, 'rgba(205, 224, 242, 0.15)');
    refl.addColorStop(0.52, 'rgba(225, 238, 250, 0.22)');
    refl.addColorStop(0.62, 'rgba(205, 224, 242, 0)');
    albedo.fillStyle = refl;
    albedo.fillRect(0, 0, s, s);

    // Subtle corner grime / frame shadow
    const vig = albedo.createRadialGradient(s * 0.5, s * 0.5, s * 0.28, s * 0.5, s * 0.5, s * 0.68);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(6, 9, 13, 0.55)');
    albedo.fillStyle = vig;
    albedo.fillRect(0, 0, s, s);

    bump.fillStyle = '#808080';
    bump.fillRect(0, 0, s, s);
    for (let i = 0; i < 16; i++) {
      bump.fillStyle = i % 2 === 0 ? 'rgba(136,136,136,0.18)' : 'rgba(120,120,120,0.18)';
      bump.fillRect(0, (i / 16) * s, s, s / 14);
    }
    rough.fillStyle = '#141414';
    rough.fillRect(0, 0, s, s);
    const rv = rough.createRadialGradient(s * 0.5, s * 0.5, s * 0.26, s * 0.5, s * 0.5, s * 0.68);
    rv.addColorStop(0, 'rgba(16,16,16,0)');
    rv.addColorStop(1, 'rgba(116,116,116,0.52)');
    rough.fillStyle = rv;
    rough.fillRect(0, 0, s, s);
    paintNoiseGrain(rough, s, s, rng, 1100, 0.03, 0.11, true);
  }, { repeatX: 1, repeatY: 1, anisotropy: aniso, fallbackRgb: [28, 44, 58] });

  // 41. Multi-Scale Organic Surface Micro-Wear & Roughness Modulation (eliminates uniform plastic specular!)
  sets.surfaceMicroWear = generateTextureSet(THREE, 512, (albedo, bump, rough, s) => {
    const rng = createSeededRng(4601);
    albedo.fillStyle = '#e8e8e6';
    albedo.fillRect(0, 0, s, s);
    bump.fillStyle = '#808080';
    bump.fillRect(0, 0, s, s);
    rough.fillStyle = '#b4b4b4';
    rough.fillRect(0, 0, s, s);

    // Broad organic weathering blotches (chalked paint, water marks, subtle mineral variation)
    for (let i = 0; i < 90; i++) {
      const x = rng() * s;
      const y = rng() * s;
      const r = 18 + rng() * 72;
      const bright = rng() > 0.48;
      const rg = rough.createRadialGradient(x, y, 2, x, y, r);
      rg.addColorStop(0, bright ? 'rgba(235,235,235,0.38)' : 'rgba(92,92,92,0.34)');
      rg.addColorStop(1, 'rgba(180,180,180,0)');
      rough.fillStyle = rg;
      rough.fillRect(x - r, y - r, r * 2, r * 2);

      const ag = albedo.createRadialGradient(x, y, 2, x, y, r);
      ag.addColorStop(0, bright ? 'rgba(255,253,248,0.14)' : 'rgba(168,162,152,0.16)');
      ag.addColorStop(1, 'rgba(232,232,230,0)');
      albedo.fillStyle = ag;
      albedo.fillRect(x - r, y - r, r * 2, r * 2);

      const bg = bump.createRadialGradient(x, y, 2, x, y, r * 0.75);
      bg.addColorStop(0, bright ? 'rgba(154,154,154,0.28)' : 'rgba(104,104,104,0.28)');
      bg.addColorStop(1, 'rgba(128,128,128,0)');
      bump.fillStyle = bg;
      bump.fillRect(x - r, y - r, r * 2, r * 2);
    }
    // Fine vertical rainwater micro-streaks & grit
    for (let i = 0; i < 55; i++) {
      const x = rng() * s;
      const y = rng() * s * 0.7;
      const len = 28 + rng() * 110;
      rough.fillStyle = 'rgba(218,218,218,0.18)';
      rough.fillRect(x, y, 1.5 + rng() * 3, len);
      albedo.fillStyle = 'rgba(170,164,156,0.09)';
      albedo.fillRect(x, y, 1.5 + rng() * 2.5, len);
    }
    paintNoiseGrain(bump, s, s, rng, 3400, 0.04, 0.14, true);
    paintNoiseGrain(rough, s, s, rng, 3600, 0.05, 0.18, true);
  }, { repeatX: 2, repeatY: 2, anisotropy: aniso, fallbackRgb: [228, 228, 224] });

  // 42. Authentic Soviet / Russian Vehicle License Plate
  sets.licensePlateSoviet = generateTextureSet(THREE, 256, (albedo, bump, rough, s) => {
    albedo.fillStyle = '#14171a';
    albedo.fillRect(0, 0, s, s);
    bump.fillStyle = '#808080';
    bump.fillRect(0, 0, s, s);
    rough.fillStyle = '#606060';
    rough.fillRect(0, 0, s, s);

    albedo.strokeStyle = '#d8d4c8';
    albedo.lineWidth = 8;
    albedo.strokeRect(10, 48, s - 20, s - 96);
    albedo.fillStyle = '#e8e4d8';
    albedo.font = '700 52px monospace';
    albedo.textAlign = 'center';
    albedo.textBaseline = 'middle';
    albedo.fillText('48-27 МОТ', s * 0.5, s * 0.52);
  }, { repeatX: 1, repeatY: 1, anisotropy: aniso, fallbackRgb: [24, 26, 30] });

  // 43. Subtle Road Tire-Wear Polish & Oil Track Decal
  const tireWearTrackTex = makeFoliageAlphaTexture(256, (ctx, s) => {
    const rng = createSeededRng(4701);
    const g = ctx.createLinearGradient(0, 0, s, 0);
    g.addColorStop(0.0, 'rgba(18,20,24,0)');
    g.addColorStop(0.28, 'rgba(18,20,24,0.34)');
    g.addColorStop(0.5, 'rgba(14,16,20,0.44)');
    g.addColorStop(0.72, 'rgba(18,20,24,0.34)');
    g.addColorStop(1.0, 'rgba(18,20,24,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 60; i++) {
      ctx.fillStyle = 'rgba(12,14,18,0.16)';
      ctx.fillRect(s * (0.2 + rng() * 0.6), rng() * s, 2 + rng() * 8, 12 + rng() * 44);
    }
  }, [22, 24, 28]);

  sets.leafCluster = { map: leafClusterTex };
  sets.pineBough = { map: pineBoughTex };
  sets.pineBranchSpray = { map: pineBranchSprayTex };
  sets.fernFrond = { map: fernFrondTex };
  sets.contactShadow = { map: contactShadowTex };
  sets.sunbeam = { map: sunbeamTex };
  sets.wallGrime = { map: wallGrimeTex };
  sets.fallenLeaves = { map: fallenLeavesTex };
  sets.trailAlpha = { map: trailAlphaTex };
  sets.puddleAlpha = { map: puddleAlphaTex };
  sets.waterRipple = { normalMap: waterRippleNormalTex };
  sets.asphaltPatch = { map: asphaltPatchTex };
  sets.asphaltCrack = { map: asphaltCrackTex };
  sets.plasterDamage = { map: plasterDamageTex };
  sets.rustStreak = { map: rustStreakTex };
  sets.mossWaterline = { map: mossWaterlineTex };
  sets.wornRoadPaint = { map: wornRoadPaintTex };
  sets.tireWearTrack = { map: tireWearTrackTex };

  function dispose() {
    for (const set of Object.values(sets)) {
      set.map?.dispose?.();
      set.bumpMap?.dispose?.();
      set.normalMap?.dispose?.();
      set.roughnessMap?.dispose?.();
    }
  }

  return { sets, dispose };
}
