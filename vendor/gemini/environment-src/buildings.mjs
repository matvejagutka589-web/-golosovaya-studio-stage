/**
 * Modular Architectural Buildings & Road Builders for Golosovaya 3D Environments.
 * Covers Soviet Stalinka & Khrushchyovka blocks, Historic Classical facades,
 * Modern Glass-Steel Towers (4 distinct architectural massing styles),
 * Authentic Russian Village Log Izbas (with cylindrical notched log corners),
 * and Weathered Urban/Rural Roads with storm drains, asphalt patches & tar cracks.
 * All structures use metric scale (1 unit = 1m) and ground cleanly at y = 0.
 */

function box(THREE, g, w, h, d, mat, x, y, z, shadow = true) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  m.receiveShadow = shadow;
  g.add(m);
  return m;
}

function createPedimentMesh(THREE, width, height, depth, mat, arched = false) {
  const shape = new THREE.Shape();
  if (arched) {
    shape.moveTo(-width * 0.5, 0);
    shape.absarc(0, -height * 0.15, width * 0.52, Math.PI * 0.15, Math.PI * 0.85, false);
    shape.lineTo(-width * 0.5, 0);
  } else {
    shape.moveTo(-width * 0.5, 0);
    shape.lineTo(width * 0.5, 0);
    shape.lineTo(0, height);
    shape.closePath();
  }
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.025,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -depth * 0.5);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function addDecalPlane(THREE, g, w, h, mat, x, y, z, rotX = 0, rotY = 0, rotZ = 0) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.position.set(x, y, z);
  m.rotation.set(rotX, rotY, rotZ);
  m.renderOrder = 2;
  g.add(m);
  return m;
}

/**
 * Soviet Residential Building:
 * - 'stalinka': ochre/terracotta plaster, rusticated granite plinth, projecting central risalit,
 *   cornice dentils, pitched hip roof with dormers & chimneys, wrought-iron balconies,
 *   enamel Cyrillic shopfront signs, weathering decals & gas pipes.
 * - 'khrushchyovka': precast concrete panel grid, vertical recessed glass-block stairwell,
 *   mixed open/wood-glazed/sheeted balconies with varied lived-in clutter & laundry,
 *   weathered AC units (CC0 GLB), roof ventilation shafts & TV aerials.
 */
export function createSovietBuilding(THREE, mats, variant = 'stalinka', opts = {}) {
  const g = new THREE.Group();
  g.name = `building-soviet-${variant}`;

  const floors = opts.floors ?? 5;
  const bays = opts.bays ?? 5;
  const bayW = variant === 'stalinka' ? 3.2 : 2.9;
  const floorH = variant === 'stalinka' ? 3.35 : 2.85;
  const width = bays * bayW;
  const depth = opts.depth ?? 10.5;
  const plinthH = variant === 'stalinka' ? 3.8 : 0.72;
  const totalH = plinthH + (variant === 'stalinka' ? floors - 1 : floors) * floorH;
  const frontZ = depth * 0.5;
  const seed = opts.seed || 3;

  const facadeMat =
    opts.facadeMat ||
    (variant === 'stalinka' ? mats.get('stuccoOchre') : mats.get('sovietPanel'));
  const plinthMat = mats.get('stonePlinth');
  const trimMat = mats.get('limestoneTrim');
  const frameMat = mats.get('windowFrameWhite');
  const glassDark = mats.get('windowGlassDark');
  const glassWarm = mats.get('windowGlassWarm');
  const iron = mats.get('castIron');
  const rustMat = mats.get('rustMetal');
  const grimeMat = mats.get('wallGrime');
  const rustStreakMat = mats.get('rustStreak');
  const damageMat = mats.get('plasterDamage');
  const assets = opts.assets || null;
  const centerBay = Math.floor(bays / 2);

  // Main structural volume
  if (variant === 'stalinka') {
    box(THREE, g, width + 0.18, plinthH, depth + 0.18, plinthMat, 0, plinthH * 0.5, 0);
    // Rusticated horizontal plinth channels
    for (let ry = 0.85; ry < plinthH - 0.35; ry += 0.72) {
      box(THREE, g, width + 0.24, 0.05, 0.08, trimMat, 0, ry, frontZ + 0.09, false);
    }
    box(THREE, g, width, totalH - plinthH, depth, facadeMat, 0, plinthH + (totalH - plinthH) * 0.5, 0);

    // Subtle projecting central risalit bay for architectural depth (breaks flat shoebox facade)
    const risW = bayW * 1.18;
    box(THREE, g, risW, totalH - plinthH, 0.36, facadeMat, 0, plinthH + (totalH - plinthH) * 0.5, frontZ + 0.12);
    // Classical central gable attic above risalit
    const atticPed = createPedimentMesh(THREE, risW + 0.45, 1.35, 0.46, trimMat, false);
    atticPed.position.set(0, totalH + 0.72, frontZ + 0.18);
    g.add(atticPed);

    // Belt course, cornice dentil blocks & projecting crown cornice
    box(THREE, g, width + 0.42, 0.28, depth + 0.42, trimMat, 0, plinthH + 0.08, 0);
    box(THREE, g, width + 0.68, 0.36, depth + 0.68, trimMat, 0, totalH + 0.16, 0);
    for (let dx = -width * 0.48; dx <= width * 0.48; dx += 0.68) {
      box(THREE, g, 0.16, 0.18, 0.24, trimMat, dx, totalH - 0.06, frontZ + 0.2, false);
    }
    box(THREE, g, width + 0.32, 0.62, depth + 0.32, facadeMat, 0, totalH + 0.56, 0);

    // True pitched hipped standing-seam roof + parapet balustrade piers + brick chimneys
    const roofMat = seed % 2 === 0 ? mats.get('roofGreenMetal') : mats.get('roofSlate');
    const roofH = 2.05;
    const roofInset = 1.65;
    box(THREE, g, width - roofInset * 2, roofH * 0.58, depth - roofInset * 2, roofMat, 0, totalH + 0.85 + roofH * 0.29, 0);
    const rSlopeLen = Math.hypot(roofInset, roofH * 0.72);
    const rSlopeAng = Math.atan2(roofInset, roofH * 0.72);
    for (const dir of [-1, 1]) {
      const sFB = box(THREE, g, width + 0.1, rSlopeLen, 0.14, roofMat, 0, totalH + 0.85 + roofH * 0.36, dir * (depth * 0.5 - roofInset * 0.5));
      sFB.rotation.x = -dir * rSlopeAng;
      const sLR = box(THREE, g, 0.14, rSlopeLen, depth + 0.1, roofMat, dir * (width * 0.5 - roofInset * 0.5), totalH + 0.85 + roofH * 0.36, 0);
      sLR.rotation.z = dir * rSlopeAng;
    }
    // Roof snow-guard railing along front eaves
    box(THREE, g, width - 0.8, 0.04, 0.04, iron, 0, totalH + 1.08, frontZ - 0.15, false);
    // Rooftop parapet stone piers + wrought-iron rooftop railing segments
    for (let px = -width * 0.48; px <= width * 0.49; px += bayW) {
      box(THREE, g, 0.44, 0.98, 0.44, trimMat, px, totalH + 0.86, frontZ + 0.08, false);
      box(THREE, g, 0.54, 0.1, 0.54, trimMat, px, totalH + 1.38, frontZ + 0.08, false);
    }
    // Brick chimneys with galvanized rain caps
    for (const cx of [-width * 0.3, width * 0.26]) {
      box(THREE, g, 0.92, 1.55, 0.76, mats.get('brick'), cx, totalH + 1.85, -0.9);
      box(THREE, g, 1.06, 0.12, 0.9, trimMat, cx, totalH + 2.66, -0.9, false);
    }

    // Authentic Soviet shopfront enamel signboard + framed awning with support brackets
    if (opts.shopSign) {
      const signMat = mats.get(opts.shopSign);
      const sx = opts.shopSignX ?? -bayW * 0.95;
      box(THREE, g, 4.55, 0.86, 0.1, iron, sx, plinthH - 0.5, frontZ + 0.14, false);
      box(THREE, g, 4.4, 0.76, 0.14, signMat, sx, plinthH - 0.5, frontZ + 0.18, false);
      const awning = box(THREE, g, 4.65, 0.08, 1.18, mats.get('awningFabric'), sx, plinthH - 1.08, frontZ + 0.58);
      awning.rotation.x = 0.28;
      // Front valance lip & diagonal iron strut arms
      box(THREE, g, 4.65, 0.18, 0.05, mats.get('awningFabric'), sx, plinthH - 1.32, frontZ + 1.14, false);
      for (const armX of [-2.15, 2.15]) {
        const strut = box(THREE, g, 0.05, 0.05, 1.05, iron, sx + armX, plinthH - 1.38, frontZ + 0.52, false);
        strut.rotation.x = -0.36;
      }
    }
  } else {
    box(THREE, g, width + 0.12, plinthH, depth + 0.12, plinthMat, 0, plinthH * 0.5, 0);
    box(THREE, g, width, totalH - plinthH, depth, facadeMat, 0, plinthH + (totalH - plinthH) * 0.5, 0);
    // Horizontal panel joint drip ledge & roof parapet
    box(THREE, g, width + 0.28, 0.48, depth + 0.28, trimMat, 0, totalH + 0.24, 0);
    box(THREE, g, width + 0.34, 0.08, depth + 0.34, rustMat, 0, totalH + 0.5, 0, false);
    // Concrete roof elevator/ventilation machine house + twin brick vent shafts + 1970s rooftop TV aerials
    box(THREE, g, 3.1, 1.55, 2.6, plinthMat, -width * 0.2, totalH + 0.98, -1.1);
    box(THREE, g, 3.3, 0.14, 2.8, rustMat, -width * 0.2, totalH + 1.8, -1.1, false);
    box(THREE, g, 1.15, 1.1, 0.9, mats.get('brick'), width * 0.16, totalH + 0.78, -0.6);
    for (const ax of [width * 0.24, -width * 0.32]) {
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.048, 3.4, 6), iron);
      mast.position.set(ax, totalH + 1.95, 0.35);
      g.add(mast);
      box(THREE, g, 1.55, 0.04, 0.04, iron, ax, totalH + 3.2, 0.35, false);
      box(THREE, g, 1.12, 0.04, 0.04, iron, ax, totalH + 2.72, 0.35, false);
      box(THREE, g, 0.76, 0.035, 0.035, iron, ax, totalH + 2.32, 0.35, false);
    }
  }

  // Authentic exterior yellow-painted Soviet facade gas pipe running horizontally above plinth!
  const gasPipeY = variant === 'stalinka' ? 0.52 : 0.92;
  const gasPipe = new THREE.Mesh(
    new THREE.CylinderGeometry(0.042, 0.042, width * 0.88, 8),
    mats.get('courtyardFenceYellow')
  );
  gasPipe.rotation.z = Math.PI * 0.5;
  gasPipe.position.set(0, gasPipeY, frontZ + 0.15);
  g.add(gasPipe);
  for (let gx = -width * 0.4; gx <= width * 0.41; gx += 2.6) {
    box(THREE, g, 0.06, 0.08, 0.16, iron, gx, gasPipeY, frontZ + 0.09, false);
  }

  // Damp plinth splashband grime + localized plaster damage & rust runoff streaks (kills CG sterility!)
  addDecalPlane(THREE, g, width + 0.16, 1.45, grimeMat, 0, 0.72, frontZ + 0.105);
  if (opts.weathered !== false) {
    const dmgX = ((seed % 3) - 1) * (width * 0.28);
    const dmgY = variant === 'stalinka' ? plinthH + 1.4 : 2.15;
    addDecalPlane(THREE, g, 1.55, 1.15, damageMat, dmgX, dmgY, frontZ + 0.025);
    if (seed % 2 === 1) {
      addDecalPlane(THREE, g, 1.25, 0.95, damageMat, -dmgX * 0.85, totalH - 1.9, frontZ + 0.025);
    }
    // Rust & rain streaks dripping beneath cornice corners
    for (const rx of [-width * 0.44, width * 0.44]) {
      addDecalPlane(THREE, g, 0.95, 2.2, rustStreakMat, rx, totalH - 1.15, frontZ + 0.022);
    }
  }

  // Classic Soviet blue-and-white enamel street/house number plaque near corner
  if (opts.housePlaque !== false) {
    box(THREE, g, 0.74, 0.35, 0.04, mats.get('houseNumberPlaque'), width * 0.41, 2.75, frontZ + 0.12, false);
  }

  // Roof eaves gutter + vertical galvanized steel drainpipes with collector hoppers, wall straps & curved splash elbows
  const pipeMat = mats.get('brushedSteel');
  box(THREE, g, width + 0.16, 0.14, 0.16, pipeMat, 0, totalH - 0.14, frontZ + 0.17, false);
  for (const dx of [-width * 0.485, width * 0.485]) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, totalH - 0.48, 10), pipeMat);
    pipe.position.set(dx, totalH * 0.5 + 0.08, frontZ + 0.14);
    pipe.castShadow = true;
    g.add(pipe);
    const hopper = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.075, 0.28, 8), pipeMat);
    hopper.position.set(dx, totalH - 0.34, frontZ + 0.15);
    g.add(hopper);
    for (let cy = 1.6; cy < totalH - 0.8; cy += 2.2) {
      box(THREE, g, 0.18, 0.045, 0.16, iron, dx, cy, frontZ + 0.09, false);
    }
    const elbow = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.082, 0.38, 10), pipeMat);
    elbow.position.set(dx, 0.24, frontZ + 0.22);
    elbow.rotation.x = 0.58;
    g.add(elbow);
  }

  // Front facade architectural bays
  const startFloor = variant === 'stalinka' ? 1 : 0;
  const darkInt = mats.get('darkInterior');
  const curtainMat = mats.get('interiorCurtain');

  for (let b = 0; b < bays; b++) {
    const bx = -width * 0.5 + (b + 0.5) * bayW;
    const isCenter = b === centerBay;
    const zBump = variant === 'stalinka' && isCenter ? 0.26 : 0;
    const fz = frontZ + zBump;

    // Ground floor: center bay recessed entrance portal ("ПОДЪЕЗД 2") with steps, iron handrails & visor
    if (isCenter) {
      box(THREE, g, 2.52, 2.82, 0.3, trimMat, bx, 1.41, fz + 0.08);
      box(THREE, g, 1.82, 2.4, 0.14, darkInt, bx, 1.22, fz + 0.16, false);
      // Heavy steel/wood Soviet apartment entrance door with intercom keypad & viewing glass
      box(THREE, g, 1.68, 2.32, 0.1, variant === 'stalinka' ? mats.get('woodWalnut') : rustMat, bx, 1.18, fz + 0.19);
      box(THREE, g, 0.04, 2.28, 0.12, iron, bx, 1.18, fz + 0.21, false);
      box(THREE, g, 0.05, 0.24, 0.06, mats.get('brass'), bx - 0.14, 1.12, fz + 0.26, false);
      box(THREE, g, 0.05, 0.24, 0.06, mats.get('brass'), bx + 0.14, 1.12, fz + 0.26, false);
      // Entrance number plaque ("ПОДЪЕЗД 2")
      box(THREE, g, 0.62, 0.26, 0.04, mats.get('entranceNumber'), bx, 2.54, fz + 0.24, false);
      // Concrete visor canopy with steel support struts, rust drip edge & warm caged porch bulb
      box(THREE, g, 3.05, 0.18, 1.52, plinthMat, bx, 2.86, fz + 0.72);
      box(THREE, g, 3.08, 0.06, 0.06, rustMat, bx, 2.94, fz + 1.48, false);
      box(THREE, g, 0.28, 0.07, 0.28, mats.get('lampBulbWarm'), bx, 2.74, fz + 0.76, false);
      for (const side of [-1, 1]) {
        const tie = box(THREE, g, 0.05, 0.05, 1.45, iron, bx + side * 1.38, 3.24, fz + 0.68, false);
        tie.rotation.x = 0.52;
        // Concrete entry steps & bent tubular iron handrails
        box(THREE, g, 0.045, 0.85, 0.045, iron, bx + side * 1.24, 0.56, fz + 1.18, false);
        const rail = box(THREE, g, 0.045, 0.045, 1.18, iron, bx + side * 1.24, 0.96, fz + 0.64, false);
        rail.rotation.x = 0.2;
      }
      box(THREE, g, 2.68, 0.24, 0.82, plinthMat, bx, 0.12, fz + 0.42);
      box(THREE, g, 2.68, 0.12, 0.46, plinthMat, bx, 0.06, fz + 1.06);

      if (assets?.hasGlb?.('street_lamp_02')) {
        const lantern = assets.instantiateGlb('street_lamp_02', { targetHeight: 0.68, anchor: 'bottom' });
        if (lantern) {
          lantern.position.set(bx + 1.52, 2.3, fz + 0.28);
          g.add(lantern);
        }
      }
    } else if (variant === 'stalinka') {
      // Recessed tall ground-floor showcase vitrine with cleanly staggered Z layers (zero z-fighting)
      box(THREE, g, 2.02, 2.52, 0.2, trimMat, bx, 1.9, frontZ + 0.04);
      box(THREE, g, 1.72, 2.22, 0.08, darkInt, bx, 1.9, frontZ + 0.13, false);
      box(THREE, g, 1.62, 2.12, 0.04, (b + seed) % 3 === 0 ? glassDark : glassWarm, bx, 1.9, frontZ + 0.175, false);
      box(THREE, g, 0.06, 2.12, 0.07, frameMat, bx, 1.9, frontZ + 0.195, false);
      box(THREE, g, 1.64, 0.06, 0.07, frameMat, bx, 2.38, frontZ + 0.195, false);
      box(THREE, g, 1.96, 0.12, 0.28, plinthMat, bx, 0.62, frontZ + 0.14, false);
    }

    // Vertical classical pilasters with capitals on Stalinka
    if (variant === 'stalinka' && b < bays - 1) {
      const px = -width * 0.5 + (b + 1) * bayW;
      box(THREE, g, 0.38, totalH - plinthH - 0.3, 0.26, trimMat, px, plinthH + (totalH - plinthH) * 0.5, frontZ + 0.1);
      box(THREE, g, 0.5, 0.22, 0.32, trimMat, px, totalH - 0.18, frontZ + 0.12, false);
    }

    // Upper floor deeply recessed windows + weather streaks + AC units + asymmetric balconies
    for (let f = startFloor; f < floors; f++) {
      // Khrushchyovka stairwell vertical glass-block bay above center entrance!
      if (variant !== 'stalinka' && isCenter && f >= 1) {
        const sty = plinthH + f * floorH + floorH * 0.32;
        box(THREE, g, 1.48, floorH * 0.78, 0.2, trimMat, bx, sty, frontZ + 0.06);
        box(THREE, g, 1.24, floorH * 0.7, 0.06, f % 2 === 0 ? glassWarm : glassDark, bx, sty, frontZ + 0.11, false);
        for (let gy = -0.7; gy <= 0.72; gy += 0.46) {
          box(THREE, g, 1.26, 0.05, 0.08, frameMat, bx, sty + gy, frontZ + 0.13, false);
        }
        box(THREE, g, 0.05, floorH * 0.7, 0.08, frameMat, bx, sty, frontZ + 0.13, false);
        continue;
      }

      const fy = (variant === 'stalinka' ? plinthH + (f - 1) * floorH : plinthH + f * floorH) + floorH * 0.52;
      const winW = variant === 'stalinka' ? 1.54 : 1.5;
      const winH = variant === 'stalinka' ? 1.94 : 1.58;
      const hash = (b * 11 + f * 17 + seed * 7) % 13;
      const isWarm = hash === 0 || hash === 5;
      const hasCurtain = hash % 3 !== 0;

      // Deep 0.24m architectural window reveal surround
      const revDepth = 0.24;
      box(THREE, g, winW + 0.24, 0.12, revDepth, trimMat, bx, fy + winH * 0.5 + 0.05, fz + revDepth * 0.4, true);
      box(THREE, g, 0.12, winH + 0.1, revDepth, trimMat, bx - winW * 0.5 - 0.05, fy, fz + revDepth * 0.4, false);
      box(THREE, g, 0.12, winH + 0.1, revDepth, trimMat, bx + winW * 0.5 + 0.05, fy, fz + revDepth * 0.4, false);

      // Dark room pocket + varied curtains/blinds behind reflective glazing
      box(THREE, g, winW - 0.08, winH - 0.08, 0.04, darkInt, bx, fy, fz + 0.025, false);
      if (hasCurtain && !isWarm) {
        const cSide = hash % 2 === 0 ? -1 : 1;
        box(THREE, g, winW * 0.3, winH - 0.16, 0.03, curtainMat, bx + cSide * (winW * 0.27), fy, fz + 0.045, false);
      }

      box(THREE, g, winW - 0.12, winH - 0.12, 0.03, isWarm ? glassWarm : glassDark, bx, fy, fz + 0.075, false);
      box(THREE, g, 0.065, winH - 0.08, 0.085, frameMat, bx, fy, fz + 0.095, false);
      box(THREE, g, winW - 0.08, 0.055, 0.085, frameMat, bx, fy + winH * 0.2, fz + 0.095, false);
      // Small Soviet ventilation casement (форточка) in upper-right pane
      box(THREE, g, 0.04, winH * 0.3, 0.085, frameMat, bx + winW * 0.22, fy + winH * 0.35, fz + 0.095, false);

      // Projecting sill + rain grime / rust streak
      box(THREE, g, winW + 0.3, 0.1, 0.28, trimMat, bx, fy - winH * 0.5 - 0.04, fz + 0.12, true);
      if (hash % 2 === 0) {
        addDecalPlane(THREE, g, winW + 0.12, 0.58, hash % 4 === 0 ? rustStreakMat : grimeMat, bx, fy - winH * 0.5 - 0.35, fz + 0.02, 0, 0, hash % 4 === 0 ? 0 : Math.PI);
      }
      if (variant === 'stalinka') {
        box(THREE, g, winW + 0.36, 0.16, 0.28, trimMat, bx, fy + winH * 0.5 + 0.14, fz + 0.13, true);
        if (f === 1 && isCenter) {
          const wPed = createPedimentMesh(THREE, winW + 0.42, 0.42, 0.26, trimMat, false);
          wPed.position.set(bx, fy + winH * 0.5 + 0.22, fz + 0.14);
          g.add(wPed);
        }
      }

      // Authentic weathered exterior AC condenser unit (CC0 GLB!) mounted asymmetrically on select upper bays
      if (f === 2 && ((b === 0 && seed % 2 === 0) || (b === bays - 1 && seed % 2 === 1))) {
        if (assets?.hasGlb?.('exterior_aircon_unit')) {
          const ac = assets.createMobileLodGlb(
            'exterior_aircon_unit',
            { targetWidth: 0.82, anchor: 'bottom' },
            { midDistance: 24, cullDistance: 58 }
          );
          if (ac) {
            ac.position.set(bx + (b === 0 ? 1.12 : -1.12), fy - winH * 0.5 - 0.52, fz + 0.22);
            g.add(ac);
          }
        } else {
          box(THREE, g, 0.76, 0.52, 0.32, trimMat, bx + (b === 0 ? 1.05 : -1.05), fy - 0.9, fz + 0.18, true);
        }
      }

      // Balconies with lived-in variation (NEVER uniform identical balconies!)
      const hasBalcony = f >= 1 && (b === 1 || b === bays - 2 || (variant === 'stalinka' && isCenter && f === 2));
      if (hasBalcony) {
        const balY = fy - winH * 0.5 - 0.28;
        const balW = winW + 0.78;
        box(THREE, g, balW, 0.16, 1.12, trimMat, bx, balY, fz + 0.56);
        box(THREE, g, 0.14, 0.28, 0.76, trimMat, bx - winW * 0.45, balY - 0.18, fz + 0.38, false);
        box(THREE, g, 0.14, 0.28, 0.76, trimMat, bx + winW * 0.45, balY - 0.18, fz + 0.38, false);
        // Rust runoff beneath balcony slab
        addDecalPlane(THREE, g, balW * 0.85, 0.72, rustStreakMat, bx, balY - 0.44, fz + 0.02);

        if (variant === 'stalinka') {
          box(THREE, g, balW - 0.06, 0.055, 0.065, iron, bx, balY + 0.98, fz + 1.04);
          box(THREE, g, balW - 0.06, 0.04, 0.05, iron, bx, balY + 0.16, fz + 1.04, false);
          for (let r = -3; r <= 3; r++) {
            box(THREE, g, 0.036, 0.92, 0.036, iron, bx + r * 0.31, balY + 0.5, fz + 1.04, false);
          }
          box(THREE, g, 0.05, 0.92, 1.02, iron, bx - (balW - 0.1) * 0.5, balY + 0.5, fz + 0.56, false);
          box(THREE, g, 0.05, 0.92, 1.02, iron, bx + (balW - 0.1) * 0.5, balY + 0.5, fz + 0.56, false);
          if (hash % 3 === 1) {
            box(THREE, g, 0.94, 0.2, 0.24, mats.get('stuccoTerracotta'), bx + 0.15, balY + 0.98, fz + 1.08, false);
            box(THREE, g, 0.88, 0.2, 0.22, mats.get('leatherGreen'), bx + 0.15, balY + 1.15, fz + 1.08, false);
          }
        } else {
          // Khrushchyovka varied balconies: 1) weathered blue/slate panel, 2) wood-glazed loggia, 3) open iron with laundry/crates
          const bMode = hash % 3;
          const panelMat = bMode === 0 ? mats.get('sovietBlueTrim') : bMode === 1 ? mats.get('woodWeathered') : mats.get('roofSlate');
          if (bMode === 2) {
            // Open iron railing with visible wooden crate & drying towel
            box(THREE, g, balW - 0.08, 0.05, 0.05, rustMat, bx, balY + 0.95, fz + 1.02);
            for (let r = -3; r <= 3; r++) {
              box(THREE, g, 0.03, 0.88, 0.03, rustMat, bx + r * 0.31, balY + 0.5, fz + 1.02, false);
            }
            box(THREE, g, 0.55, 0.48, 0.45, mats.get('woodPlank'), bx - 0.48, balY + 0.32, fz + 0.58, false);
            box(THREE, g, 0.64, 0.58, 0.03, mats.get('laundryFabricB'), bx + 0.35, balY + 0.68, fz + 1.06, false);
          } else {
            box(THREE, g, balW - 0.1, 0.94, 0.09, panelMat, bx, balY + 0.52, fz + 1.02);
            box(THREE, g, 0.08, 0.94, 1.02, panelMat, bx - (balW - 0.12) * 0.5, balY + 0.52, fz + 0.56);
            box(THREE, g, 0.08, 0.94, 1.02, panelMat, bx + (balW - 0.12) * 0.5, balY + 0.52, fz + 0.56);
            if (bMode === 1) {
              // Vintage wooden glazed loggia enclosure
              box(THREE, g, balW - 0.14, 1.38, 0.06, glassDark, bx, balY + 1.64, fz + 1.0, false);
              for (const mx of [-0.66, 0, 0.66]) {
                box(THREE, g, 0.055, 1.4, 0.085, frameMat, bx + mx, balY + 1.64, fz + 1.02, false);
              }
              box(THREE, g, balW - 0.1, 0.07, 0.1, frameMat, bx, balY + 2.34, fz + 1.02, false);
            }
          }
        }
      }
    }
  }

  return g;
}

/**
 * Historic 19th-Century Classical European/Russian Facade Building
 * with stone corner quoins, true beveled triangular/arched pediments, deep arched ground arcade,
 * carved fanlights, wrought-iron Juliette balconies, mansard slate roof with arched dormers,
 * cornice dentils, and localized plaster weathering.
 */
export function createHistoricBuilding(THREE, mats, opts = {}) {
  const g = new THREE.Group();
  g.name = 'building-historic-classical';

  const floors = opts.floors ?? 4;
  const bays = opts.bays ?? 5;
  const bayW = 3.0;
  const floorH = 3.4;
  const width = bays * bayW;
  const depth = opts.depth ?? 9.5;
  const groundH = 4.15;
  const bodyH = groundH + (floors - 1) * floorH;
  const frontZ = depth * 0.5;

  const facadeMat = opts.facadeMat || mats.get('stuccoSage');
  const trim = mats.get('limestoneTrim');
  const stone = mats.get('stonePlinth');
  const roof = opts.roofMat || mats.get('roofSlate');
  const iron = mats.get('castIron');
  const frame = mats.get('windowFrameWhite');
  const glassDark = mats.get('windowGlassDark');
  const glassWarm = mats.get('windowGlassWarm');
  const darkInt = mats.get('darkInterior');
  const curtainMat = mats.get('interiorCurtain');
  const grimeMat = mats.get('wallGrime');
  const rustStreakMat = mats.get('rustStreak');
  const damageMat = mats.get('plasterDamage');
  const assets = opts.assets || null;
  const seed = opts.seed || 2;

  // Rusticated ground stone base + main classical facade
  box(THREE, g, width + 0.22, groundH, depth + 0.22, stone, 0, groundH * 0.5, 0);
  // Horizontal stone rustication channels across ground floor
  for (let ry = 0.7; ry < groundH - 0.4; ry += 0.68) {
    box(THREE, g, width + 0.28, 0.045, 0.08, trim, 0, ry, frontZ + 0.11, false);
  }
  box(THREE, g, width, bodyH - groundH, depth, facadeMat, 0, groundH + (bodyH - groundH) * 0.5, 0);

  // Corner rustication quoins (руст) breaking up plain box corners!
  for (let qy = groundH + 0.35; qy < bodyH - 0.35; qy += 0.62) {
    const isLong = Math.round(qy * 10) % 2 === 0;
    const qw = isLong ? 0.54 : 0.34;
    for (const side of [-1, 1]) {
      box(THREE, g, qw, 0.44, 0.16, trim, side * (width * 0.5 - qw * 0.5 + 0.05), qy, frontZ + 0.06, false);
    }
  }

  // Moulded belt courses, projecting crown cornice + rhythmic classical dentil brackets
  box(THREE, g, width + 0.48, 0.3, depth + 0.48, trim, 0, groundH, 0);
  box(THREE, g, width + 0.76, 0.42, depth + 0.76, trim, 0, bodyH + 0.18, 0);
  box(THREE, g, width + 0.48, 0.18, depth + 0.48, trim, 0, bodyH - 0.12, 0, false);
  for (let dx = -width * 0.48; dx <= width * 0.48; dx += 0.62) {
    box(THREE, g, 0.14, 0.18, 0.24, trim, dx, bodyH - 0.22, frontZ + 0.2, false);
  }

  // Plinth damp grime + subtle aged plaster wear & rainwater corner streaks
  addDecalPlane(THREE, g, width + 0.2, 1.32, grimeMat, 0, 0.66, frontZ + 0.125);
  if (opts.weathered !== false) {
    const dx = ((seed % 2 === 0) ? -1 : 1) * (width * 0.31);
    addDecalPlane(THREE, g, 1.45, 1.05, damageMat, dx, groundH + 1.2, frontZ + 0.025);
    addDecalPlane(THREE, g, 0.9, 2.0, rustStreakMat, -width * 0.45, bodyH - 1.1, frontZ + 0.022);
    addDecalPlane(THREE, g, 0.9, 2.0, rustStreakMat, width * 0.45, bodyH - 1.1, frontZ + 0.022);
  }

  // Optional wrought-iron hanging signboard projecting over sidewalk
  if (opts.hangingSign) {
    const sx = opts.hangingSignX ?? -width * 0.28;
    box(THREE, g, 0.06, 0.06, 1.14, iron, sx, 3.64, frontZ + 0.64, false);
    const scroll = box(THREE, g, 0.04, 0.56, 0.04, iron, sx, 3.38, frontZ + 0.36, false);
    scroll.rotation.x = 0.62;
    box(THREE, g, 0.07, 0.54, 0.82, mats.get(opts.hangingSign === true ? 'sovietSignBooks' : opts.hangingSign), sx, 3.24, frontZ + 0.74);
    box(THREE, g, 0.09, 0.58, 0.04, mats.get('brass'), sx, 3.24, frontZ + 0.32, false);
    box(THREE, g, 0.09, 0.58, 0.04, mats.get('brass'), sx, 3.24, frontZ + 1.16, false);
  }

  // Standing-seam mansard roof with central decorative attic pediment & ornate chimneys
  const mH = 2.55;
  const inset = 0.98;
  box(THREE, g, width - inset * 2, mH, depth - inset * 2, roof, 0, bodyH + 0.38 + mH * 0.5, 0);
  box(THREE, g, width - inset * 1.7, 0.22, depth - inset * 1.7, trim, 0, bodyH + 0.38 + mH + 0.08, 0, false);
  const slopeLen = Math.hypot(inset, mH);
  const slopeAngle = Math.atan2(inset, mH);
  for (const dir of [-1, 1]) {
    const skirtFB = box(THREE, g, width + 0.18, slopeLen, 0.16, roof, 0, bodyH + 0.38 + mH * 0.5, dir * (depth * 0.5 - inset * 0.5));
    skirtFB.rotation.x = -dir * slopeAngle;
    const skirtLR = box(THREE, g, 0.16, slopeLen, depth + 0.18, roof, dir * (width * 0.5 - inset * 0.5), bodyH + 0.38 + mH * 0.5, 0);
    skirtLR.rotation.z = dir * slopeAngle;
  }
  // Ornate wrought-iron cresting along mansard crown
  box(THREE, g, width - inset * 1.8, 0.04, 0.04, iron, 0, bodyH + 0.38 + mH + 0.55, frontZ - inset * 0.85, false);
  for (let cx = -(width * 0.5 - inset); cx <= width * 0.5 - inset + 0.01; cx += 0.55) {
    box(THREE, g, 0.03, 0.42, 0.03, iron, cx, bodyH + 0.38 + mH + 0.35, frontZ - inset * 0.85, false);
  }
  // Brick rooftop chimney stacks with clay flues
  for (const cx of [-width * 0.28, width * 0.28]) {
    box(THREE, g, 0.88, 1.5, 0.74, mats.get('brick'), cx, bodyH + mH + 0.95, -0.8);
    box(THREE, g, 1.02, 0.14, 0.88, trim, cx, bodyH + mH + 1.74, -0.8, false);
    for (const fx of [-0.22, 0.22]) {
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.34, 8), mats.get('terracottaTile'));
      pot.position.set(cx + fx, bodyH + mH + 1.96, -0.8);
      g.add(pot);
    }
  }

  // Cast-iron eaves gutter + vertical rainwater drainpipes
  const pipeMat = mats.get('castIron');
  box(THREE, g, width + 0.2, 0.14, 0.16, pipeMat, 0, bodyH - 0.06, frontZ + 0.17, false);
  for (const dx of [-width * 0.49, width * 0.49]) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, bodyH - 0.42, 8), pipeMat);
    pipe.position.set(dx, bodyH * 0.5 + 0.08, frontZ + 0.14);
    pipe.castShadow = true;
    g.add(pipe);
    const hopper = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.072, 0.28, 8), pipeMat);
    hopper.position.set(dx, bodyH - 0.28, frontZ + 0.15);
    g.add(hopper);
    for (let cy = 1.6; cy < bodyH - 0.8; cy += 2.3) {
      box(THREE, g, 0.18, 0.045, 0.15, iron, dx, cy, frontZ + 0.09, false);
    }
    const elbow = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.078, 0.36, 8), pipeMat);
    elbow.position.set(dx, 0.22, frontZ + 0.21);
    elbow.rotation.x = 0.58;
    g.add(elbow);
  }

  for (let b = 0; b < bays; b++) {
    const bx = -width * 0.5 + (b + 0.5) * bayW;
    const isPortal = b === Math.floor(bays / 2);

    // Ground floor arched showcase/portal with sculpted semicircular fanlight, keystone & steps
    box(THREE, g, 2.06, 2.94, 0.18, trim, bx, 1.63, frontZ + 0.09);
    box(THREE, g, 1.74, 2.62, 0.06, darkInt, bx, 1.56, frontZ + 0.16, false);
    if (isPortal) {
      box(THREE, g, 1.64, 2.54, 0.09, mats.get('woodWalnut'), bx, 1.51, frontZ + 0.21);
      // Recessed door panel mouldings & brass kickplate
      for (const side of [-0.38, 0.38]) {
        box(THREE, g, 0.52, 0.92, 0.04, mats.get('boiserie'), bx + side, 1.88, frontZ + 0.26, false);
        box(THREE, g, 0.52, 0.72, 0.04, mats.get('boiserie'), bx + side, 0.88, frontZ + 0.26, false);
      }
      box(THREE, g, 1.6, 0.18, 0.04, mats.get('brass'), bx, 0.34, frontZ + 0.26, false);
      box(THREE, g, 0.04, 2.5, 0.1, iron, bx, 1.51, frontZ + 0.22, false);
      box(THREE, g, 0.05, 0.24, 0.06, mats.get('brass'), bx - 0.14, 1.24, frontZ + 0.28, false);
      box(THREE, g, 0.05, 0.24, 0.06, mats.get('brass'), bx + 0.14, 1.24, frontZ + 0.28, false);
      // Double stone steps & iron entry handrails
      box(THREE, g, 2.55, 0.2, 0.72, stone, bx, 0.1, frontZ + 0.38);
      box(THREE, g, 2.75, 0.1, 0.42, stone, bx, 0.05, frontZ + 0.92);
      for (const side of [-1, 1]) {
        box(THREE, g, 0.04, 0.9, 0.04, iron, bx + side * 1.22, 0.54, frontZ + 0.96, false);
        const hr = box(THREE, g, 0.04, 0.04, 0.85, iron, bx + side * 1.22, 0.98, frontZ + 0.56, false);
        hr.rotation.x = 0.22;
      }
      if (assets?.hasGlb?.('street_lamp_02')) {
        const lantern = assets.instantiateGlb('street_lamp_02', { targetHeight: 0.68, anchor: 'bottom' });
        if (lantern) {
          lantern.position.set(bx + 1.34, 2.44, frontZ + 0.26);
          g.add(lantern);
        }
      }
    } else {
      const groundGlass = (b + seed) % 2 === 0 ? glassWarm : glassDark;
      box(THREE, g, 1.62, 2.52, 0.04, groundGlass, bx, 1.56, frontZ + 0.21, false);
      box(THREE, g, 0.06, 2.52, 0.05, frame, bx, 1.56, frontZ + 0.24, false);
      box(THREE, g, 1.64, 0.06, 0.05, frame, bx, 2.16, frontZ + 0.24, false);
      if (opts.hasAwning && (b === 0 || b === bays - 1)) {
        const aw = box(THREE, g, 2.2, 0.07, 1.18, mats.get('awningFabric'), bx, 2.88, frontZ + 0.58);
        aw.rotation.x = 0.3;
        box(THREE, g, 2.2, 0.16, 0.04, mats.get('awningFabric'), bx, 2.66, frontZ + 1.15, false);
      }
    }
    const archCap = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.19, 16, 1, false, 0, Math.PI), trim);
    archCap.rotation.z = Math.PI * 0.5;
    archCap.rotation.y = Math.PI * 0.5;
    archCap.position.set(bx, 2.98, frontZ + 0.12);
    g.add(archCap);
    // Semicircular dark glass fanlight transom + keystone
    const fanGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.76, 0.06, 14, 1, false, 0, Math.PI), glassDark);
    fanGlass.rotation.z = Math.PI * 0.5;
    fanGlass.rotation.y = Math.PI * 0.5;
    fanGlass.position.set(bx, 2.98, frontZ + 0.21);
    g.add(fanGlass);
    box(THREE, g, 0.26, 0.38, 0.28, trim, bx, 3.74, frontZ + 0.16, false);

    // Classical engaged pilasters between bays with moulded base & capital
    if (b < bays - 1) {
      const px = -width * 0.5 + (b + 1) * bayW;
      box(THREE, g, 0.38, bodyH - groundH - 0.2, 0.26, trim, px, groundH + (bodyH - groundH) * 0.5, frontZ + 0.09);
      box(THREE, g, 0.52, 0.24, 0.32, trim, px, bodyH - 0.14, frontZ + 0.11, false);
      box(THREE, g, 0.48, 0.24, 0.3, trim, px, groundH + 0.22, frontZ + 0.11, false);
    }

    // Upper tall French windows with deep 0.24m reveals, beveled pediments (ZERO cones!) & Juliette railings
    for (let f = 1; f < floors; f++) {
      const fy = groundH + (f - 1) * floorH + floorH * 0.52;
      const hash = (b * 7 + f * 13 + seed * 5) % 11;
      const isWarm = hash === 0 || hash === 4;
      const winW = 1.44;
      const winH = 2.04;

      box(THREE, g, winW + 0.26, 0.13, 0.24, trim, bx, fy + winH * 0.5 + 0.05, frontZ + 0.09, true);
      box(THREE, g, 0.13, winH + 0.12, 0.24, trim, bx - winW * 0.5 - 0.06, fy, frontZ + 0.09, false);
      box(THREE, g, 0.13, winH + 0.12, 0.24, trim, bx + winW * 0.5 + 0.06, fy, frontZ + 0.09, false);

      box(THREE, g, winW - 0.06, winH - 0.06, 0.04, darkInt, bx, fy, frontZ + 0.025, false);
      if (!isWarm && hash % 3 !== 0) {
        const cSide = hash % 2 === 0 ? -1 : 1;
        box(THREE, g, winW * 0.28, winH - 0.16, 0.03, curtainMat, bx + cSide * (winW * 0.27), fy, frontZ + 0.045, false);
      }
      box(THREE, g, winW - 0.12, winH - 0.12, 0.03, isWarm ? glassWarm : glassDark, bx, fy, frontZ + 0.075, false);
      box(THREE, g, 0.055, winH - 0.08, 0.085, frame, bx, fy, frontZ + 0.095, false);
      box(THREE, g, winW - 0.08, 0.05, 0.085, frame, bx, fy + 0.28, frontZ + 0.095, false);

      // Corbelled stone sill + classical lintel cornice + under-sill streaks
      box(THREE, g, 1.74, 0.12, 0.28, trim, bx, fy - 1.06, frontZ + 0.12, true);
      for (const cx of [-0.66, 0.66]) {
        box(THREE, g, 0.14, 0.22, 0.22, trim, bx + cx, fy - 1.2, frontZ + 0.1, false);
      }
      box(THREE, g, 1.84, 0.16, 0.3, trim, bx, fy + 1.12, frontZ + 0.13, true);
      if (hash % 2 === 0) {
        addDecalPlane(THREE, g, 1.5, 0.56, hash % 4 === 0 ? rustStreakMat : grimeMat, bx, fy - 1.4, frontZ + 0.02, 0, 0, hash % 4 === 0 ? 0 : Math.PI);
      }

      // Piano nobile true beveled pediment (alternating triangular & segmental arch) + iron Juliette balcony
      if (f === 1) {
        const ped = createPedimentMesh(THREE, 1.86, 0.44, 0.26, trim, b % 2 === 1);
        ped.position.set(bx, fy + 1.2, frontZ + 0.13);
        g.add(ped);
        // Projecting wrought-iron Juliette balcony cage with decorative center medallion
        box(THREE, g, 1.7, 0.055, 0.06, iron, bx, fy - 0.32, frontZ + 0.34, false);
        box(THREE, g, 1.7, 0.05, 0.06, iron, bx, fy - 0.96, frontZ + 0.34, false);
        for (const side of [-1, 1]) {
          box(THREE, g, 0.04, 0.66, 0.32, iron, bx + side * 0.84, fy - 0.64, frontZ + 0.18, false);
        }
        for (let r = -3; r <= 3; r++) {
          box(THREE, g, 0.032, 0.64, 0.032, iron, bx + r * 0.24, fy - 0.64, frontZ + 0.34, false);
        }
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.018, 6, 14), iron);
        ring.position.set(bx, fy - 0.64, frontZ + 0.35);
        g.add(ring);
      }
    }

    // Ornate mansard dormer windows with curved pediment hood
    if (b % 2 === 0) {
      box(THREE, g, 1.2, 1.4, 0.96, trim, bx, bodyH + 1.15, frontZ - 0.22);
      const dormPed = createPedimentMesh(THREE, 1.38, 0.38, 1.08, roof, true);
      dormPed.position.set(bx, bodyH + 1.84, frontZ - 0.22);
      g.add(dormPed);
      box(THREE, g, 0.86, 0.98, 0.08, glassDark, bx, bodyH + 1.15, frontZ + 0.27, false);
      box(THREE, g, 0.045, 0.98, 0.1, frame, bx, bodyH + 1.15, frontZ + 0.29, false);
      box(THREE, g, 0.88, 0.045, 0.1, frame, bx, bodyH + 1.28, frontZ + 0.29, false);
    }
  }

  return g;
}

/**
 * Modern Business District Glass-and-Steel Tower with architectural silhouette variety:
 * - 'stepped': asymmetric sky-terrace setback with rooftop greenery & recessed glass crown
 * - 'diagrid': structural steel diagonal exoskeleton bracing across reflective curtain wall
 * - 'cantilever': projecting upper corporate sky-volume & vertical metallic sun-louvers
 * - 'chamfered': twin illuminated crown blades & deep structural corner fins
 * Includes realistic double-height lobby with visible interior desk, wood feature wall & revolving door.
 */
export function createModernTower(THREE, mats, opts = {}) {
  const g = new THREE.Group();
  g.name = 'building-modern-tower';

  const width = opts.width ?? 14;
  const depth = opts.depth ?? 12;
  const height = opts.height ?? 26;
  const lobbyH = 5.0;
  const styles = ['stepped', 'diagrid', 'cantilever', 'chamfered'];
  const style = opts.style || styles[(opts.seed ?? Math.round(height)) % styles.length];

  const glassCurtain = opts.glassMat || mats.get('curtainGlass');
  const concrete = mats.get('modernConcrete');
  const darkMetal = mats.get('windowFrameDark');
  const warmLobby = mats.get('windowGlassWarm');
  const steel = mats.get('brushedSteel');
  const granite = mats.get('graniteParapet');
  const clearGlass = mats.get('clearGlass');

  // Ground granite plinth & deep glazed lobby with visible interior architectural volume
  box(THREE, g, width + 0.36, 0.48, depth + 0.36, granite, 0, 0.24, 0);
  // Dark interior room recess + warm walnut reception feature wall + glowing reception desk visible through glass!
  box(THREE, g, width - 0.8, lobbyH, depth - 0.8, mats.get('darkInterior'), 0, lobbyH * 0.5, 0, false);
  box(THREE, g, width * 0.68, lobbyH * 0.78, 0.28, mats.get('woodWalnut'), 0, lobbyH * 0.45, depth * 0.5 - 2.4, false);
  box(THREE, g, width * 0.42, 1.05, 0.75, mats.get('marbleMantel'), 0, 0.76, depth * 0.5 - 1.25, false);
  // Warm ceiling soffit glow strips inside lobby
  box(THREE, g, width * 0.82, 0.14, 0.45, warmLobby, 0, lobbyH - 0.22, depth * 0.5 - 0.9, false);
  // Front transparent lobby glass plane
  box(THREE, g, width - 0.32, lobbyH - 0.3, 0.08, clearGlass, 0, lobbyH * 0.5, depth * 0.5 - 0.08, false);
  box(THREE, g, width + 0.48, 0.56, depth + 0.48, concrete, 0, lobbyH + 0.18, 0);

  // Lobby structural columns & fine vertical glass mullions
  const colCount = 5;
  for (let i = 0; i < colCount; i++) {
    const cx = -width * 0.46 + (i / (colCount - 1)) * (width * 0.92);
    box(THREE, g, 0.52, lobbyH, 0.6, granite, cx, lobbyH * 0.5, depth * 0.49);
    if (i < colCount - 1) {
      const mx = cx + ((width * 0.92) / (colCount - 1)) * 0.5;
      box(THREE, g, 0.08, lobbyH, 0.14, darkMetal, mx, lobbyH * 0.5, depth * 0.48, false);
    }
  }

  // Sculpted glass revolving lobby door drum centered under cantilevered canopy
  const drumRing = new THREE.Mesh(new THREE.CylinderGeometry(1.22, 1.22, 2.8, 16, 1, true), clearGlass);
  drumRing.position.set(0, 1.44, depth * 0.5 + 0.18);
  g.add(drumRing);
  const drumCap = new THREE.Mesh(new THREE.CylinderGeometry(1.28, 1.28, 0.18, 16), steel);
  drumCap.position.set(0, 2.9, depth * 0.5 + 0.18);
  g.add(drumCap);
  box(THREE, g, 2.34, 2.7, 0.05, steel, 0, 1.42, depth * 0.5 + 0.18, false);
  box(THREE, g, 0.05, 2.7, 2.34, steel, 0, 1.42, depth * 0.5 + 0.18, false);

  // Main tower shaft (broken into distinct massing based on style)
  const shaftH = height - lobbyH;
  if (style === 'stepped') {
    const lowerH = shaftH * 0.64;
    const upperH = shaftH * 0.36;
    box(THREE, g, width, lowerH, depth, glassCurtain, 0, lobbyH + lowerH * 0.5, 0);
    // Asymmetric stepped sky-terrace setback with glass parapet & green planter hedge
    const upperW = width * 0.72;
    const shiftX = -width * 0.12;
    box(THREE, g, upperW, upperH, depth * 0.84, glassCurtain, shiftX, lobbyH + lowerH + upperH * 0.5, -0.4);
    box(THREE, g, width + 0.36, 0.42, depth + 0.36, concrete, 0, lobbyH + lowerH, 0);
    // Sky terrace glass safety balustrade & green planter box on right setback ledge
    box(THREE, g, width * 0.28, 1.05, 0.08, clearGlass, width * 0.34, lobbyH + lowerH + 0.65, depth * 0.48, false);
    box(THREE, g, width * 0.24, 0.52, 0.85, mats.get('leatherGreen'), width * 0.34, lobbyH + lowerH + 0.48, depth * 0.32, false);
    // Crown fin frame
    box(THREE, g, upperW + 0.38, 0.72, depth * 0.84 + 0.38, darkMetal, shiftX, height + 0.36, -0.4);
    box(THREE, g, upperW + 0.42, 0.1, depth * 0.84 + 0.42, mats.get('lampBulbCool'), shiftX, height + 0.74, -0.4, false);
  } else if (style === 'cantilever') {
    const lowerH = shaftH * 0.48;
    const upperH = shaftH * 0.52;
    box(THREE, g, width * 0.88, lowerH, depth * 0.9, glassCurtain, 0, lobbyH + lowerH * 0.5, -0.3);
    // Projecting upper corporate volume with dark steel structural frame & vertical bronze louvers
    box(THREE, g, width + 0.6, upperH, depth + 0.5, glassCurtain, 0, lobbyH + lowerH + upperH * 0.5, 0.22);
    box(THREE, g, width + 0.9, 0.52, depth + 0.8, darkMetal, 0, lobbyH + lowerH, 0.22);
    for (let lx = -width * 0.48; lx <= width * 0.48; lx += 1.45) {
      box(THREE, g, 0.1, upperH - 0.4, 0.42, steel, lx, lobbyH + lowerH + upperH * 0.5, depth * 0.5 + 0.56, false);
    }
    box(THREE, g, width + 0.85, 0.78, depth + 0.75, darkMetal, 0, height + 0.38, 0.22);
  } else {
    box(THREE, g, width, shaftH, depth, glassCurtain, 0, lobbyH + shaftH * 0.5, 0);
    if (style === 'diagrid') {
      // External diagonal structural steel bracing trusses across front facade
      const levels = Math.max(3, Math.floor(shaftH / 5.2));
      const lvH = shaftH / levels;
      const diagLen = Math.hypot(width * 0.5, lvH);
      const diagAng = Math.atan2(width * 0.5, lvH);
      for (let l = 0; l < levels; l++) {
        const cy = lobbyH + (l + 0.5) * lvH;
        for (const side of [-1, 1]) {
          const b1 = box(THREE, g, 0.24, diagLen, 0.36, darkMetal, side * width * 0.25, cy, depth * 0.5 + 0.14, false);
          b1.rotation.z = side * diagAng;
          const b2 = box(THREE, g, 0.24, diagLen, 0.36, darkMetal, side * width * 0.25, cy, depth * 0.5 + 0.14, false);
          b2.rotation.z = -side * diagAng;
        }
      }
    } else {
      // Chamfered architectural corner steel fins & twin crown blades
      for (const side of [-1, 1]) {
        box(THREE, g, 0.55, shaftH + 3.2, 0.65, steel, side * (width * 0.5 + 0.08), lobbyH + (shaftH + 3.2) * 0.5, depth * 0.5 + 0.12);
      }
    }
    box(THREE, g, width + 0.38, 0.74, depth + 0.38, darkMetal, 0, height + 0.37, 0);
    box(THREE, g, width + 0.42, 0.1, depth + 0.42, mats.get('lampBulbCool'), 0, height + 0.76, 0, false);
    box(THREE, g, width * 0.7, 3.2, depth * 0.7, glassCurtain, 0, height + 2.0, -0.4);
    box(THREE, g, width * 0.74, 0.44, depth * 0.74, darkMetal, 0, height + 3.7, -0.4);
  }

  // Crisp architectural vertical aluminum fins & floor spandrel bands (base shaft)
  const finCount = Math.max(5, Math.round(width / 2.6));
  const finH = style === 'stepped' ? shaftH * 0.64 : style === 'cantilever' ? shaftH * 0.48 : shaftH;
  for (let i = 0; i <= finCount; i++) {
    const x = -width * 0.5 + (i / finCount) * width;
    box(THREE, g, 0.18, finH, 0.32, darkMetal, x, lobbyH + finH * 0.5, depth * 0.5 + 0.08, false);
  }
  for (let y = lobbyH + 3.6; y < lobbyH + finH; y += 3.6) {
    box(THREE, g, width + 0.28, 0.32, depth + 0.28, concrete, 0, y, 0, false);
    box(THREE, g, width + 0.34, 0.09, depth + 0.34, steel, 0, y + 0.16, 0, false);
  }

  // Rooftop HVAC chillers & communication mast
  const roofTopY = style === 'stepped' || style === 'cantilever' ? height + 0.85 : height + 4.0;
  box(THREE, g, 2.2, 1.3, 1.6, steel, -width * 0.18, roofTopY + 0.65, -0.6, false);
  box(THREE, g, 1.8, 1.1, 1.5, darkMetal, width * 0.16, roofTopY + 0.55, -0.6, false);
  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.14, 5.2, 8), steel);
  spire.position.set(0, roofTopY + 2.6, -0.5);
  g.add(spire);

  // Cantilevered steel-and-glass entrance canopy with recessed cool downlights
  box(THREE, g, width * 0.56, 0.16, 2.35, darkMetal, 0, 3.76, depth * 0.5 + 1.08);
  box(THREE, g, width * 0.52, 0.06, 2.0, clearGlass, 0, 3.86, depth * 0.5 + 1.08, false);
  for (const lx of [-width * 0.18, 0, width * 0.18]) {
    box(THREE, g, 0.38, 0.04, 0.24, mats.get('lampBulbCool'), lx, 3.66, depth * 0.5 + 1.08, false);
  }

  return g;
}

/**
 * Traditional Russian Village Log Izba (Деревянная изба с бревенчатым срубом «в обло»,
 * резными наличниками, сенями, крыльцом и печной трубой).
 * Replaces flat corner boxes & cone crests with stacked cylindrical notched logs and beveled carvings.
 */
export function createVillageIzba(THREE, mats, opts = {}) {
  const g = new THREE.Group();
  g.name = 'building-village-izba';

  const w = opts.width ?? 6.8;
  const d = opts.depth ?? 7.8;
  const wallH = 3.1;
  const snowRoof = Boolean(opts.snowRoof);
  const log = mats.get('timberLogs');
  const trim = mats.get('windowFrameWhite');
  const accentTrim = opts.trimMat || mats.get('agedShutterBlue');
  const roof = snowRoof ? mats.get('snowGround') : (opts.roofMat || mats.get('roofSlate'));
  const brick = mats.get('brick');
  const plank = mats.get('woodPlank');
  const weatheredWood = mats.get('woodWeathered');
  const darkInt = mats.get('darkInterior');
  const grimeMat = mats.get('wallGrime');
  const assets = opts.assets || null;

  // Stone foundation with cellar ventilation grates + stacked log cabin core
  box(THREE, g, w + 0.3, 0.58, d + 0.3, mats.get('stonePlinth'), 0, 0.29, 0);
  // Cellar air vents on front stone plinth
  for (const vx of [-w * 0.28, w * 0.28]) {
    box(THREE, g, 0.42, 0.24, 0.08, darkInt, vx, 0.3, d * 0.5 + 0.14, false);
    box(THREE, g, 0.44, 0.04, 0.1, mats.get('castIron'), vx, 0.3, d * 0.5 + 0.16, false);
  }
  box(THREE, g, w, wallH, d, log, 0, 0.58 + wallH * 0.5, 0);

  if (!snowRoof) {
    addDecalPlane(THREE, g, w + 0.26, 0.78, grimeMat, 0, 0.4, d * 0.5 + 0.165);
  }

  // Authentic protruding cylindrical notched horizontal corner log ends (сруб «в обло») — ZERO blocky corner pillars!
  const logCourses = 10;
  const courseStep = wallH / logCourses;
  const logRadius = courseStep * 0.52;
  const logEndGeo = new THREE.CylinderGeometry(logRadius, logRadius, 0.54, 10);
  for (let i = 0; i < logCourses; i++) {
    const ly = 0.58 + (i + 0.5) * courseStep;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        // Log protruding along X (front/back walls)
        const lx = new THREE.Mesh(logEndGeo, weatheredWood);
        lx.rotation.z = Math.PI * 0.5;
        lx.position.set(sx * (w * 0.5 + 0.14), ly, sz * (d * 0.5 - 0.12));
        lx.castShadow = true;
        g.add(lx);
        // Alternating offset log protruding along Z (side walls)
        const lz = new THREE.Mesh(logEndGeo, weatheredWood);
        lz.rotation.x = Math.PI * 0.5;
        lz.position.set(sx * (w * 0.5 - 0.12), Math.min(0.58 + wallH - logRadius, ly + courseStep * 0.42), sz * (d * 0.5 + 0.14));
        lz.castShadow = true;
        g.add(lz);
      }
    }
  }

  // Steep pitched gable attic + plank siding
  const roofH = 2.55;
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-w * 0.54, 0);
  gableShape.lineTo(w * 0.54, 0);
  gableShape.lineTo(0, roofH);
  gableShape.closePath();
  const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: d, bevelEnabled: false });
  const gable = new THREE.Mesh(gableGeo, plank);
  gable.position.set(0, 0.58 + wallH, -d * 0.5);
  gable.castShadow = true;
  gable.receiveShadow = true;
  g.add(gable);

  // Wide overhanging pitched roof slopes + exposed eaves rafter tails + galvanized ridge cap
  const slopeLen = Math.hypot(w * 0.61, roofH + 0.24);
  const slopeAngle = Math.atan2(roofH, w * 0.54);
  for (const dir of [-1, 1]) {
    const slope = box(THREE, g, slopeLen, snowRoof ? 0.28 : 0.15, d + 1.32, roof, dir * (w * 0.3), 0.58 + wallH + roofH * 0.48, 0);
    slope.rotation.z = -dir * slopeAngle;
  }
  box(THREE, g, 0.28, 0.24, d + 1.38, snowRoof ? mats.get('snowGround') : mats.get('rustMetal'), 0, 0.58 + wallH + roofH + 0.12, 0);

  // Brick stove chimney with iron spark-arrestor hood (дымник)
  const chimX = w * 0.18;
  const chimBaseY = 0.58 + wallH + roofH * 0.72;
  box(THREE, g, 0.78, 1.95, 0.78, brick, chimX, chimBaseY, -0.8);
  box(THREE, g, 0.94, 0.14, 0.94, snowRoof ? mats.get('snowGround') : trim, chimX, chimBaseY + 0.98, -0.8);
  if (!snowRoof) {
    for (const sx of [-0.34, 0.34]) {
      for (const sz of [-0.34, 0.34]) {
        box(THREE, g, 0.03, 0.36, 0.03, mats.get('castIron'), chimX + sx, chimBaseY + 1.22, -0.8 + sz, false);
      }
    }
    const hood = createPedimentMesh(THREE, 0.96, 0.34, 0.96, mats.get('rustMetal'), false);
    hood.position.set(chimX, chimBaseY + 1.38, -0.8);
    g.add(hood);
  }

  // Front facade carved window frames (наличники) with subtle beveled kokoshnik crest & weathered painted shutters
  const frontZ = d * 0.5;
  for (const wx of [-w * 0.25, w * 0.25]) {
    const wy = 2.12;
    box(THREE, g, 1.38, 1.56, 0.14, trim, wx, wy, frontZ + 0.06);
    box(THREE, g, 1.66, 0.18, 0.2, accentTrim, wx, wy + 0.84, frontZ + 0.09);
    // Subtle carved Russian beveled kokoshnik pediment crest in desaturated heritage wood paint
    const crest = createPedimentMesh(THREE, 1.44, 0.3, 0.12, accentTrim, true);
    crest.position.set(wx, wy + 0.92, frontZ + 0.11);
    g.add(crest);
    for (const fx of [-0.7, 0, 0.7]) {
      box(THREE, g, 0.075, 0.18, 0.075, trim, wx + fx, wy + 1.0, frontZ + 0.13, false);
    }
    // Carved sill & serrated wooden lace apron
    box(THREE, g, 1.52, 0.14, 0.22, accentTrim, wx, wy - 0.81, frontZ + 0.09);
    for (let dx = -0.48; dx <= 0.49; dx += 0.24) {
      box(THREE, g, 0.09, 0.14, 0.07, trim, wx + dx, wy - 0.94, frontZ + 0.11, false);
    }
    box(THREE, g, 1.04, 1.24, 0.08, darkInt, wx, wy, frontZ + 0.08, false);
    // Deep reflective glazing with subtle warm interior glow & delicate wooden cross-mullions
    box(THREE, g, 1.0, 1.2, 0.05, wx < 0 ? mats.get('windowGlassWarm') : mats.get('windowGlassDark'), wx, wy, frontZ + 0.11, false);
    box(THREE, g, 0.055, 1.2, 0.09, trim, wx, wy, frontZ + 0.135, false);
    box(THREE, g, 1.0, 0.055, 0.09, trim, wx, wy + 0.18, frontZ + 0.135, false);

    // Panelled weathered open shutters with iron strap hinges & asymmetric ajar angles
    for (const side of [-1, 1]) {
      const sh = new THREE.Group();
      sh.position.set(wx + side * 0.7, wy, frontZ + 0.11);
      sh.rotation.y = side === -1 ? 0.22 : -0.15;
      box(THREE, sh, 0.42, 1.3, 0.055, accentTrim, side * 0.21, 0, 0);
      box(THREE, sh, 0.28, 0.46, 0.072, weatheredWood, side * 0.21, 0.28, 0, false);
      box(THREE, sh, 0.28, 0.46, 0.072, weatheredWood, side * 0.21, -0.28, 0, false);
      box(THREE, sh, 0.24, 0.038, 0.08, mats.get('castIron'), side * 0.14, 0.44, 0, false);
      box(THREE, sh, 0.24, 0.038, 0.08, mats.get('castIron'), side * 0.14, -0.44, 0, false);
      g.add(sh);
    }
  }

  // Attic gable window, carved bargeboards (причелины) & traditional horse-head ridge finial (коньёк)
  box(THREE, g, 0.96, 0.98, 0.14, trim, 0, 0.58 + wallH + 1.08, frontZ + 0.04);
  box(THREE, g, 0.68, 0.7, 0.08, mats.get('windowGlassDark'), 0, 0.58 + wallH + 1.08, frontZ + 0.09, false);
  box(THREE, g, 0.05, 0.7, 0.1, trim, 0, 0.58 + wallH + 1.08, frontZ + 0.11, false);
  box(THREE, g, 0.68, 0.05, 0.1, trim, 0, 0.58 + wallH + 1.08, frontZ + 0.11, false);
  for (const dir of [-1, 1]) {
    const barge = box(THREE, g, slopeLen + 0.14, 0.24, 0.1, trim, dir * (w * 0.29), 0.58 + wallH + roofH * 0.47, frontZ + 0.6, false);
    barge.rotation.z = -dir * slopeAngle;
  }
  box(THREE, g, 0.24, 0.78, 0.1, trim, 0, 0.58 + wallH + roofH - 0.16, frontZ + 0.62, false);
  for (let rz = -d * 0.46; rz <= d * 0.46; rz += 1.15) {
    for (const dir of [-1, 1]) {
      box(THREE, g, 0.54, 0.09, 0.09, plank, dir * (w * 0.5 + 0.2), 0.58 + wallH - 0.04, rz, false);
    }
  }

  // Side wooden covered porch (крыльцо) on +X side with turned balusters, steps, lantern & optional rain barrel/bucket
  const porchX = w * 0.5 + 1.0;
  box(THREE, g, 2.02, 0.48, 2.35, plank, porchX, 0.24, 0.4);
  box(THREE, g, 0.94, 0.24, 1.5, plank, porchX + 1.16, 0.12, 0.4);
  box(THREE, g, 1.16, 0.09, 1.72, mats.get('stonePlinth'), porchX + 1.72, 0.045, 0.4, false);
  // Porch timber doorway
  box(THREE, g, 0.14, 2.1, 1.08, weatheredWood, w * 0.5 + 0.06, 1.52, 0.4);
  for (const sz of [-0.66, 1.46]) {
    box(THREE, g, 0.14, 2.32, 0.14, trim, porchX + 0.86, 1.6, sz);
  }
  box(THREE, g, 1.82, 0.08, 0.08, trim, porchX, 1.2, 1.46, false);
  for (let bx = porchX - 0.72; bx <= porchX + 0.72; bx += 0.28) {
    box(THREE, g, 0.05, 0.68, 0.05, trim, bx, 0.84, 1.46, false);
  }
  box(THREE, g, 0.18, 0.24, 0.18, mats.get('lampBulbWarm'), w * 0.5 + 0.2, 2.42, 0.4, false);
  const porchRoof = box(THREE, g, 2.38, snowRoof ? 0.24 : 0.13, 2.68, roof, porchX, 2.82, 0.4);
  porchRoof.rotation.z = -0.26;

  // Rainwater collection barrel / CC0 wooden bucket tucked beside front-right eaves!
  if (!snowRoof) {
    if (assets?.hasGlb?.('wooden_bucket_01')) {
      const bucket = assets.createMobileLodGlb('wooden_bucket_01', { targetHeight: 0.46, anchor: 'bottom' }, { midDistance: 18, cullDistance: 46 });
      if (bucket) {
        bucket.position.set(w * 0.5 + 0.48, 0, frontZ - 0.45);
        g.add(bucket);
      }
    } else {
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.3, 0.78, 12), weatheredWood);
      barrel.position.set(w * 0.5 + 0.48, 0.39, frontZ - 0.45);
      barrel.castShadow = true;
      g.add(barrel);
    }
  }

  return g;
}

/**
 * Modular Urban/Rural Road Section with raised granite curbs, storm-drain grates,
 * weathered asphalt repair patches, tar-sealed cracks, worn lane markings & sidewalks.
 * Central road surface stays strictly flat at y = 0 for safe actor contact shadows!
 */
export function createRoadSection(THREE, mats, style = 'asphalt', opts = {}) {
  const g = new THREE.Group();
  g.name = `road-${style}`;

  const length = opts.length ?? 90;
  const roadW = opts.roadWidth ?? 8.4;
  const sidewalkW = opts.sidewalkWidth ?? 4.2;
  const curbH = style === 'dirt' ? 0 : 0.14;

  const surfaceMat =
    style === 'cobblestone'
      ? mats.get('cobblestone')
      : style === 'dirt'
        ? mats.get('dirtTrack')
        : mats.get('asphalt');

  // Main carriageway centered at y = 0
  const road = new THREE.Mesh(new THREE.PlaneGeometry(roadW, length), surfaceMat);
  road.rotation.x = -Math.PI * 0.5;
  road.position.y = 0;
  road.receiveShadow = true;
  g.add(road);

  if (style !== 'dirt') {
    const curbMat = mats.get('graniteCurb');
    const walkMat = style === 'cobblestone' ? mats.get('cobblestone') : mats.get('sidewalk');
    const curbW = 0.28;
    const iron = mats.get('castIron');
    const grimeMat = mats.get('wallGrime');

    for (const dir of [-1, 1]) {
      const curbX = dir * (roadW * 0.5 + curbW * 0.5);
      // Raised granite curb stone + segmented stone block joint grooves
      box(THREE, g, curbW, curbH, length, curbMat, curbX, curbH * 0.5, 0, true);
      for (let jz = -length * 0.46; jz <= length * 0.46; jz += 1.6) {
        box(THREE, g, curbW + 0.015, curbH + 0.008, 0.025, mats.get('darkInterior'), curbX, curbH * 0.5, jz, false);
      }

      // Elevated sidewalk slab
      box(
        THREE,
        g,
        sidewalkW,
        curbH,
        length,
        walkMat,
        dir * (roadW * 0.5 + curbW + sidewalkW * 0.5),
        curbH * 0.5,
        0,
        true
      );

      // Gutter damp grime strip right along road-to-curb seam + recessed cast-iron storm-drain grates
      const gutterStrip = new THREE.Mesh(new THREE.PlaneGeometry(0.68, length * 0.96), grimeMat);
      gutterStrip.rotation.x = -Math.PI * 0.5;
      gutterStrip.rotation.z = dir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
      gutterStrip.position.set(dir * (roadW * 0.5 - 0.34), 0.008, 0);
      gutterStrip.renderOrder = 1;
      g.add(gutterStrip);

      for (let dz = -length * 0.36; dz <= length * 0.36; dz += 18) {
        const drainX = dir * (roadW * 0.5 - 0.32);
        box(THREE, g, 0.46, 0.018, 0.72, iron, drainX, 0.008, dz + (dir > 0 ? 4 : -3), false);
        for (let sl = -0.24; sl <= 0.25; sl += 0.12) {
          box(THREE, g, 0.36, 0.022, 0.035, mats.get('darkInterior'), drainX, 0.01, dz + (dir > 0 ? 4 : -3) + sl, false);
        }
      }
    }

    // Localized weathered asphalt repair patches & branching tar-sealed cracks (kills uniform CG road!)
    if (style === 'asphalt' && opts.weathered !== false) {
      const patchMat = mats.get('asphaltPatch');
      const crackMat = mats.get('asphaltCrack');
      const patches = [
        [-2.1, -6.5, 2.3, 1.7, 0.14],
        [1.9, -15.2, 2.8, 1.9, -0.22],
        [-2.5, -24.8, 2.1, 2.4, 0.08],
        [2.3, 3.8, 1.9, 1.4, 0.3],
        [-1.8, -32.4, 3.0, 2.1, -0.1],
      ];
      for (const [px, pz, pw, ph, rot] of patches) {
        if (Math.abs(pz) > length * 0.45) continue;
        const p = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), patchMat);
        p.rotation.x = -Math.PI * 0.5;
        p.rotation.z = rot;
        p.position.set(px, 0.009, pz);
        p.renderOrder = 2;
        g.add(p);
      }
      const cracks = [
        [2.2, -4.4, 2.6, 2.8, 0.25],
        [-2.4, -11.5, 2.4, 3.1, -0.4],
        [1.4, -19.8, 2.9, 2.6, 0.6],
        [-2.2, 1.2, 2.2, 2.4, -0.2],
        [0.4, -27.5, 3.2, 2.8, 0.15],
      ];
      for (const [cx, cz, cw, ch, rot] of cracks) {
        if (Math.abs(cz) > length * 0.45) continue;
        const cr = new THREE.Mesh(new THREE.PlaneGeometry(cw, ch), crackMat);
        cr.rotation.x = -Math.PI * 0.5;
        cr.rotation.z = rot;
        cr.position.set(cx, 0.011, cz);
        cr.renderOrder = 2;
        g.add(cr);
      }
    }

    // Subtle longitudinal tire-wear polish tracks along driving lanes (glints subtly in rain!)
    if (opts.weathered !== false) {
      const trackMat = mats.get('tireWearTrack');
      const laneOffset = roadW * 0.23;
      for (const tx of [-laneOffset - 0.65, -laneOffset + 0.65, laneOffset - 0.65, laneOffset + 0.65]) {
        const track = new THREE.Mesh(new THREE.PlaneGeometry(0.58, length * 0.94), trackMat);
        track.rotation.x = -Math.PI * 0.5;
        track.position.set(tx, 0.006, 0);
        track.renderOrder = 1;
        g.add(track);
      }
    }
  }

  // Worn/scuffed lane markings & zebra crosswalk for asphalt roads
  if (style === 'asphalt' && opts.markings !== false) {
    const markMat = mats.get('roadMarking');
    for (let z = -length * 0.45; z <= length * 0.45; z += 5.5) {
      if (opts.crosswalkZ !== undefined && Math.abs(z - opts.crosswalkZ) < 3.5) continue;
      const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 2.8), markMat);
      dash.rotation.x = -Math.PI * 0.5;
      dash.position.set(0, 0.015, z);
      dash.receiveShadow = true;
      g.add(dash);
    }
    if (opts.crosswalkZ !== undefined) {
      for (let sx = -roadW * 0.4; sx <= roadW * 0.4; sx += 0.9) {
        const stripe = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 3.2), markMat);
        stripe.rotation.x = -Math.PI * 0.5;
        stripe.position.set(sx, 0.016, opts.crosswalkZ);
        stripe.receiveShadow = true;
        g.add(stripe);
      }
    }
  }

  return g;
}
