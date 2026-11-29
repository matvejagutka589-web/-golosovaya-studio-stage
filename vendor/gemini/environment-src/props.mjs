/**
 * Modular Composite 3D Environmental Props for Golosovaya Environments Library.
 * Every prop is a multi-part THREE.Group (4–15 sub-components) grounded cleanly at y = 0,
 * built in natural metric scale (1 unit = 1 meter).
 */

import { createSeededRng } from './textures.mjs';

function addBox(THREE, group, w, h, d, mat, x, y, z, shadow = true) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = shadow;
  mesh.receiveShadow = shadow;
  group.add(mesh);
  return mesh;
}

function addCyl(THREE, group, rt, rb, h, seg, mat, x, y, z, shadow = true) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = shadow;
  mesh.receiveShadow = shadow;
  group.add(mesh);
  return mesh;
}

function addContactShadow(THREE, group, mats, sx, sz, y = 0.015) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(sx, sz), mats.get('contactShadow'));
  mesh.rotation.x = -Math.PI * 0.5;
  mesh.position.y = y;
  mesh.renderOrder = 1;
  group.add(mesh);
  return mesh;
}

/**
 * Streetlamp with fluted base, tapered pole, arm bracket, hood, and emissive diffuser.
 * Styles: 'soviet' | 'historic' | 'modern'
 */
export function createStreetLamp(THREE, mats, style = 'soviet') {
  const g = new THREE.Group();
  g.name = `streetlamp-${style}`;
  const iron = mats.get('castIron');
  const steel = mats.get('brushedSteel');
  const bulb = style === 'modern' ? mats.get('lampBulbCool') : mats.get('lampBulbWarm');

  if (style === 'historic') {
    addCyl(THREE, g, 0.24, 0.3, 0.35, 10, iron, 0, 0.175, 0);
    addCyl(THREE, g, 0.15, 0.22, 0.85, 10, iron, 0, 0.77, 0);
    addCyl(THREE, g, 0.065, 0.1, 3.2, 10, iron, 0, 2.75, 0);
    // Decorative collar rings
    addCyl(THREE, g, 0.13, 0.13, 0.09, 10, mats.get('brass'), 0, 1.22, 0);
    addCyl(THREE, g, 0.11, 0.09, 0.12, 10, iron, 0, 4.35, 0);
    // Double Victorian lantern arms
    for (const dir of [-1, 1]) {
      const arm = addBox(THREE, g, 0.72, 0.055, 0.055, iron, dir * 0.36, 4.46, 0);
      arm.rotation.z = dir * 0.12;
      const lanternX = dir * 0.68;
      addCyl(THREE, g, 0.19, 0.12, 0.36, 6, bulb, lanternX, 4.7, 0, false);
      addCyl(THREE, g, 0.04, 0.26, 0.2, 6, iron, lanternX, 4.96, 0);
      addCyl(THREE, g, 0.13, 0.09, 0.08, 6, iron, lanternX, 4.5, 0);
    }
    addContactShadow(THREE, g, mats, 0.92, 0.92);
    return g;
  }

  if (style === 'modern') {
    addCyl(THREE, g, 0.14, 0.18, 0.45, 12, iron, 0, 0.225, 0);
    addCyl(THREE, g, 0.065, 0.095, 5.1, 12, steel, 0, 2.95, 0);
    addBox(THREE, g, 1.25, 0.07, 0.09, iron, 0.56, 5.45, 0);
    addBox(THREE, g, 0.68, 0.08, 0.26, iron, 1.12, 5.44, 0);
    addBox(THREE, g, 0.56, 0.035, 0.19, bulb, 1.12, 5.39, 0, false);
    addContactShadow(THREE, g, mats, 0.8, 0.8);
    return g;
  }

  // Default: 'soviet' (classic arched gooseneck streetlamp)
  addCyl(THREE, g, 0.19, 0.24, 0.55, 10, iron, 0, 0.275, 0);
  addCyl(THREE, g, 0.11, 0.15, 1.0, 10, iron, 0, 1.02, 0);
  addCyl(THREE, g, 0.065, 0.095, 4.1, 10, mats.get('sovietBlueTrim'), 0, 3.5, 0);
  // Gooseneck curved bracket (3 angled segments)
  const seg1 = addBox(THREE, g, 0.65, 0.06, 0.06, iron, 0.28, 5.62, 0);
  seg1.rotation.z = 0.42;
  const seg2 = addBox(THREE, g, 0.78, 0.055, 0.055, iron, 0.88, 5.76, 0);
  seg2.rotation.z = -0.08;
  // Classic cobra-head aluminum luminaire
  addBox(THREE, g, 0.58, 0.13, 0.26, steel, 1.32, 5.74, 0);
  addCyl(THREE, g, 0.18, 0.14, 0.1, 10, bulb, 1.34, 5.65, 0, false);
  addContactShadow(THREE, g, mats, 0.88, 0.88);
  return g;
}

/**
 * Multi-part Park/Street Bench grounded at y = 0.
 */
export function createParkBench(THREE, mats, style = 'soviet') {
  const g = new THREE.Group();
  g.name = `bench-${style}`;
  const frameMat = style === 'modern' ? mats.get('brushedSteel') : mats.get('castIron');
  const slatMat = style === 'modern' ? mats.get('woodPlank') : mats.get('benchWood');

  for (const sx of [-0.76, 0.76]) {
    addBox(THREE, g, 0.07, 0.44, 0.52, frameMat, sx, 0.22, 0);
    addBox(THREE, g, 0.06, 0.46, 0.06, frameMat, sx, 0.64, -0.22);
    // Armrests
    addBox(THREE, g, 0.07, 0.04, 0.46, frameMat, sx, 0.64, 0.02);
    addBox(THREE, g, 0.05, 0.22, 0.05, frameMat, sx, 0.53, 0.22);
  }
  // Seat slats
  for (let i = 0; i < 4; i++) {
    addBox(THREE, g, 1.82, 0.04, 0.1, slatMat, 0, 0.45, -0.16 + i * 0.115);
  }
  // Backrest slats
  for (let i = 0; i < 3; i++) {
    const slat = addBox(THREE, g, 1.82, 0.095, 0.035, slatMat, 0, 0.58 + i * 0.125, -0.21 - i * 0.015);
    slat.rotation.x = -0.12;
  }
  addContactShadow(THREE, g, mats, 2.25, 0.95);
  return g;
}

/**
 * Authentic Soviet red-and-cream Taksofon telephone booth (1970s–1980s).
 */
export function createSovietPhoneBooth(THREE, mats) {
  const g = new THREE.Group();
  g.name = 'soviet-phone-booth';
  const red = mats.get('sovietRed');
  const cream = mats.get('stuccoCream');
  const glass = mats.get('clearGlass');
  const iron = mats.get('castIron');

  // Plinth base
  addBox(THREE, g, 1.06, 0.1, 1.06, iron, 0, 0.05, 0);
  // Lower red kick panels (3 sides + narrow front frame)
  addBox(THREE, g, 0.96, 0.72, 0.05, red, 0, 0.46, -0.47);
  addBox(THREE, g, 0.05, 0.72, 0.96, red, -0.47, 0.46, 0);
  addBox(THREE, g, 0.05, 0.72, 0.96, red, 0.47, 0.46, 0);
  // 4 corner structural posts
  for (const sx of [-0.47, 0.47]) {
    for (const sz of [-0.47, 0.47]) {
      addBox(THREE, g, 0.07, 2.2, 0.07, red, sx, 1.18, sz);
    }
  }
  // Upper glazed panels
  addBox(THREE, g, 0.86, 1.24, 0.025, glass, 0, 1.46, -0.47, false);
  addBox(THREE, g, 0.025, 1.24, 0.86, glass, -0.47, 1.46, 0, false);
  addBox(THREE, g, 0.025, 1.24, 0.86, glass, 0.47, 1.46, 0, false);
  // Mid-height window mullions
  addBox(THREE, g, 0.96, 0.045, 0.06, cream, 0, 1.46, -0.47);
  addBox(THREE, g, 0.06, 0.045, 0.96, cream, -0.47, 1.46, 0);
  addBox(THREE, g, 0.06, 0.045, 0.96, cream, 0.47, 1.46, 0);
  // Cream crown fascia + red roof cap
  addBox(THREE, g, 1.04, 0.24, 1.04, cream, 0, 2.22, 0);
  addBox(THREE, g, 1.12, 0.1, 1.12, red, 0, 2.38, 0);
  // Interior payphone unit & warm ceiling light
  addBox(THREE, g, 0.28, 0.36, 0.16, iron, 0, 1.38, -0.36);
  addBox(THREE, g, 0.12, 0.08, 0.12, mats.get('brushedSteel'), 0, 1.22, -0.35);
  addBox(THREE, g, 0.26, 0.04, 0.26, mats.get('lampBulbWarm'), 0, 2.1, 0, false);
  addContactShadow(THREE, g, mats, 1.65, 1.65);
  return g;
}

/**
 * Modern glass-and-steel public transit bus shelter.
 */
export function createBusShelter(THREE, mats) {
  const g = new THREE.Group();
  g.name = 'modern-bus-shelter';
  const frame = mats.get('windowFrameDark');
  const steel = mats.get('brushedSteel');
  const glass = mats.get('clearGlass');

  // Vertical posts
  for (const sx of [-1.85, 0, 1.85]) {
    addBox(THREE, g, 0.09, 2.55, 0.09, frame, sx, 1.275, -0.65);
  }
  addBox(THREE, g, 0.09, 2.55, 0.09, frame, 1.85, 1.275, 0.6);
  // Cantilevered canopy roof
  addBox(THREE, g, 4.2, 0.12, 1.75, frame, 0, 2.6, 0.02);
  addBox(THREE, g, 4.0, 0.04, 1.5, glass, 0, 2.68, 0.02, false);
  // Back glass panels
  addBox(THREE, g, 1.76, 2.1, 0.03, glass, -0.92, 1.32, -0.65, false);
  addBox(THREE, g, 1.76, 2.1, 0.03, glass, 0.92, 1.32, -0.65, false);
  // Illuminated city transit schedule/map lightbox on right side
  addBox(THREE, g, 0.14, 1.95, 1.15, frame, 1.85, 1.32, -0.02);
  addBox(THREE, g, 0.16, 1.66, 0.96, mats.get('stationTimetable'), 1.85, 1.32, -0.02, false);
  // Integrated steel bench
  addBox(THREE, g, 2.4, 0.06, 0.4, mats.get('woodPlank'), -0.45, 0.48, -0.32);
  for (const bx of [-1.35, 0.45]) {
    addBox(THREE, g, 0.06, 0.46, 0.34, steel, bx, 0.23, -0.32);
  }
  addContactShadow(THREE, g, mats, 4.4, 2.0);
  return g;
}

/**
 * Traditional Russian village timber water well (Колодец с журавлём/воротом).
 */
export function createWoodenWell(THREE, mats) {
  const g = new THREE.Group();
  g.name = 'village-wooden-well';
  const log = mats.get('timberLogs');
  const plank = mats.get('woodWeathered');
  const roof = mats.get('roofSlate');
  const iron = mats.get('castIron');

  // Stone pad & log crib
  addBox(THREE, g, 1.55, 0.12, 1.55, mats.get('stonePlinth'), 0, 0.06, 0);
  addBox(THREE, g, 1.22, 0.86, 1.22, log, 0, 0.55, 0);
  // Dark water interior cap
  addBox(THREE, g, 0.92, 0.06, 0.92, mats.get('creekWater'), 0, 0.96, 0, false);
  // Upright roof posts
  for (const sx of [-0.58, 0.58]) {
    addBox(THREE, g, 0.11, 1.5, 0.11, plank, sx, 1.62, 0);
  }
  // Windlass roller + crank handle
  const drum = addCyl(THREE, g, 0.09, 0.09, 1.12, 10, plank, 0, 1.52, 0);
  drum.rotation.z = Math.PI * 0.5;
  addBox(THREE, g, 0.04, 0.3, 0.04, iron, 0.72, 1.65, 0);
  addBox(THREE, g, 0.22, 0.04, 0.04, iron, 0.82, 1.78, 0);
  // Pitched shingled gable roof
  for (const dir of [-1, 1]) {
    const slope = addBox(THREE, g, 1.65, 0.08, 1.05, roof, 0, 2.48, dir * 0.36);
    slope.rotation.x = dir * 0.58;
  }
  addBox(THREE, g, 1.68, 0.1, 0.1, plank, 0, 2.74, 0);
  addContactShadow(THREE, g, mats, 2.3, 2.3);
  return g;
}

/**
 * Composite beveled sedan vehicle parked along urban curbs (grounded wheels at y = 0).
 * Uses beveled ExtrudeGeometry side-profile (sloped hood, raked windshield, curved roofline)
 * Sculpted vehicle builder with distinct lower chassis & narrower tapered upper greenhouse
 * (realistic automotive tumblehome instead of flat-sided slab!).
 * Styles: 'soviet' (1970s Zhiguli/Volga) | 'modern' (fastback sedan) | 'suv' (modern crossover) | 'van' (Soviet UAZ/RAF minibus)
 */
export function createCarSilhouette(THREE, mats, style = 'soviet', bodyMatName = null) {
  const g = new THREE.Group();
  g.name = `car-${style}`;
  const defaultMat =
    style === 'soviet'
      ? 'carEnamelCream'
      : style === 'van'
        ? 'carEnamelForest'
        : style === 'suv'
          ? 'carEnamelSilver'
          : 'carEnamelNavy';
  const body = mats.get(bodyMatName || defaultMat);
  const glass = mats.get('windowGlassDark');
  const tire = mats.get('tireRubber');
  const chrome = mats.get('brushedSteel');
  const iron = mats.get('castIron');

  const isSoviet = style === 'soviet';
  const isSuv = style === 'suv';
  const isVan = style === 'van';

  // 1) Lower sculpted beltline hull (wider body stance)
  const lowerProfile = new THREE.Shape();
  if (isVan) {
    lowerProfile.moveTo(-2.22, 0.36);
    lowerProfile.lineTo(-2.24, 1.08);
    lowerProfile.lineTo(2.14, 1.08);
    lowerProfile.lineTo(2.22, 0.72);
    lowerProfile.lineTo(2.16, 0.36);
    lowerProfile.closePath();
  } else if (isSuv) {
    lowerProfile.moveTo(-2.26, 0.38);
    lowerProfile.lineTo(-2.28, 1.02);
    lowerProfile.lineTo(1.25, 1.04);
    lowerProfile.lineTo(2.24, 0.92);
    lowerProfile.lineTo(2.3, 0.64);
    lowerProfile.lineTo(2.2, 0.38);
    lowerProfile.closePath();
  } else if (isSoviet) {
    lowerProfile.moveTo(-2.14, 0.34);
    lowerProfile.lineTo(-2.16, 0.84);
    lowerProfile.lineTo(-1.32, 0.89);
    lowerProfile.lineTo(1.06, 0.9);
    lowerProfile.lineTo(2.12, 0.82);
    lowerProfile.lineTo(2.16, 0.58);
    lowerProfile.lineTo(2.08, 0.34);
    lowerProfile.closePath();
  } else {
    lowerProfile.moveTo(-2.22, 0.32);
    lowerProfile.lineTo(-2.24, 0.88);
    lowerProfile.lineTo(-1.42, 0.94);
    lowerProfile.lineTo(1.16, 0.92);
    lowerProfile.lineTo(2.18, 0.76);
    lowerProfile.lineTo(2.24, 0.52);
    lowerProfile.lineTo(2.14, 0.32);
    lowerProfile.closePath();
  }

  const lowerW = isVan ? 1.82 : isSuv ? 1.8 : 1.66;
  const lowerGeo = new THREE.ExtrudeGeometry(lowerProfile, {
    depth: lowerW,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.055,
    bevelSegments: 2,
  });
  lowerGeo.translate(0, 0, -lowerW * 0.5);
  lowerGeo.rotateY(-Math.PI * 0.5);
  const lowerHull = new THREE.Mesh(lowerGeo, body);
  lowerHull.castShadow = true;
  lowerHull.receiveShadow = true;
  g.add(lowerHull);

  // 2) Narrower tapered upper greenhouse cabin (authentic automotive tumblehome!)
  const cabinProfile = new THREE.Shape();
  if (isVan) {
    cabinProfile.moveTo(-2.16, 1.04);
    cabinProfile.lineTo(-2.06, 1.86);
    cabinProfile.lineTo(1.74, 1.86);
    cabinProfile.lineTo(2.1, 1.04);
    cabinProfile.closePath();
  } else if (isSuv) {
    cabinProfile.moveTo(-2.06, 0.98);
    cabinProfile.lineTo(-1.68, 1.62);
    cabinProfile.lineTo(0.46, 1.64);
    cabinProfile.lineTo(1.18, 0.98);
    cabinProfile.closePath();
  } else if (isSoviet) {
    cabinProfile.moveTo(-1.38, 0.85);
    cabinProfile.lineTo(-0.96, 1.4);
    cabinProfile.lineTo(0.48, 1.42);
    cabinProfile.lineTo(0.98, 0.88);
    cabinProfile.closePath();
  } else {
    cabinProfile.moveTo(-1.52, 0.88);
    cabinProfile.lineTo(-0.82, 1.39);
    cabinProfile.lineTo(0.42, 1.41);
    cabinProfile.lineTo(1.14, 0.88);
    cabinProfile.closePath();
  }

  const cabinW = lowerW - (isVan ? 0.16 : 0.3);
  const cabinGeo = new THREE.ExtrudeGeometry(cabinProfile, {
    depth: cabinW,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.04,
    bevelSegments: 2,
  });
  cabinGeo.translate(0, 0, -cabinW * 0.5);
  cabinGeo.rotateY(-Math.PI * 0.5);
  const cabinHull = new THREE.Mesh(cabinGeo, body);
  cabinHull.castShadow = true;
  cabinHull.receiveShadow = true;
  g.add(cabinHull);

  // Side window glazing + A/B/C pillars + wipers
  const winY = isVan ? 1.44 : isSuv ? 1.3 : 1.15;
  const winH = isVan ? 0.58 : isSuv ? 0.44 : 0.38;
  const winL = isVan ? 3.52 : isSuv ? 2.52 : isSoviet ? 1.6 : 1.72;
  const winZ = isVan ? -0.14 : isSuv ? -0.46 : isSoviet ? -0.18 : -0.1;
  addBox(THREE, g, cabinW + 0.13, winH, winL, glass, 0, winY, winZ, false);
  // Roof pillars breaking up side glass ribbon
  addBox(THREE, g, cabinW + 0.15, winH + 0.02, 0.09, body, 0, winY, winZ + 0.05, false);
  if (isVan || isSuv) {
    addBox(THREE, g, cabinW + 0.15, winH + 0.02, 0.1, body, 0, winY, winZ - 0.82, false);
  }

  // Raked front windshield & rear glass + black windshield wiper blades
  const wsZ = isVan ? 1.93 : isSuv ? 0.82 : isSoviet ? 0.74 : 0.79;
  const wsRot = isVan ? -0.34 : isSuv ? -0.78 : isSoviet ? -0.74 : -0.88;
  const ws = addBox(THREE, g, cabinW - 0.04, isVan ? 0.68 : 0.52, 0.05, glass, 0, winY, wsZ, false);
  ws.rotation.x = wsRot;
  for (const wx of [-0.28, 0.22]) {
    const wiper = addBox(THREE, g, 0.36, 0.022, 0.022, iron, wx, winY - 0.16, wsZ + 0.18, false);
    wiper.rotation.z = 0.14;
  }
  const rwZ = isVan ? -2.14 : isSuv ? -1.88 : isSoviet ? -1.16 : -1.16;
  const rw = addBox(THREE, g, cabinW - 0.06, isVan ? 0.58 : 0.48, 0.05, glass, 0, winY, rwZ, false);
  rw.rotation.x = isVan ? 0.12 : isSuv ? 0.52 : isSoviet ? 0.68 : 0.78;

  // Classic Soviet tubular steel roof luggage rack on vintage Zhiguli/Volga sedans
  if (isSoviet && bodyMatName === 'carEnamelCream') {
    for (const rx of [-0.52, 0.52]) {
      addBox(THREE, g, 0.03, 0.03, 1.15, chrome, rx, 1.54, -0.22, false);
      addBox(THREE, g, 0.03, 0.12, 0.03, iron, rx, 1.48, 0.25, false);
      addBox(THREE, g, 0.03, 0.12, 0.03, iron, rx, 1.48, -0.68, false);
    }
    for (let rz = -0.72; rz <= 0.3; rz += 0.34) {
      addBox(THREE, g, 1.06, 0.025, 0.025, chrome, 0, 1.54, rz, false);
    }
  }

  // Side mirrors, chrome beltline trim, door handles & exhaust pipe
  const sideX = lowerW * 0.5 + 0.09;
  for (const dir of [-1, 1]) {
    addBox(THREE, g, 0.15, 0.1, 0.11, isSoviet ? chrome : body, dir * (sideX + 0.04), isVan ? 1.18 : 1.02, isVan ? 1.58 : 0.6, false);
    addBox(THREE, g, 0.03, 0.035, 3.85, isSoviet ? chrome : iron, dir * (sideX - 0.01), isSuv ? 0.72 : 0.65, 0, false);
    addBox(THREE, g, 0.04, 0.035, 0.14, chrome, dir * sideX, isVan ? 0.96 : 0.84, 0.06, false);
    if (!isVan) addBox(THREE, g, 0.04, 0.035, 0.14, chrome, dir * sideX, 0.84, -0.68, false);
  }
  const exhaust = addCyl(THREE, g, 0.032, 0.032, 0.28, 8, iron, -0.52, 0.26, -2.28, false);
  exhaust.rotation.x = Math.PI * 0.5;

  // Front & rear bumpers, recessed grille slats, license plates, headlights & taillights
  const frontZ = isSuv ? 2.3 : 2.22;
  const rearZ = isSuv ? -2.28 : -2.24;
  addBox(THREE, g, lowerW + 0.2, 0.13, 0.18, isSoviet || isVan ? chrome : iron, 0, 0.4, frontZ);
  addBox(THREE, g, lowerW + 0.2, 0.13, 0.18, isSoviet || isVan ? chrome : iron, 0, 0.4, rearZ);
  addBox(THREE, g, 1.2, 0.26, 0.06, iron, 0, isVan ? 0.74 : 0.65, frontZ - 0.03);
  for (const gy of [-0.07, 0, 0.07]) {
    addBox(THREE, g, 1.14, 0.024, 0.075, chrome, 0, (isVan ? 0.74 : 0.65) + gy, frontZ - 0.02, false);
  }
  // Lower dark road-grime rocker skirt moldings along both flanks
  for (const dir of [-1, 1]) {
    addBox(THREE, g, 0.05, 0.11, 2.35, iron, dir * (lowerW * 0.5 + 0.03), 0.36, 0.02, false);
  }
  addBox(THREE, g, 0.5, 0.13, 0.035, mats.get('licensePlate'), 0, 0.48, frontZ + 0.04, false);
  addBox(THREE, g, 0.5, 0.13, 0.035, mats.get('licensePlate'), 0, 0.5, rearZ - 0.04, false);

  for (const sx of [-0.66, 0.66]) {
    const hlY = isVan ? 0.76 : isSuv ? 0.72 : 0.64;
    const bezel = addCyl(THREE, g, 0.118, 0.118, 0.055, 14, chrome, sx, hlY, frontZ - 0.04, false);
    bezel.rotation.x = Math.PI * 0.5;
    const hl = addCyl(THREE, g, 0.098, 0.098, 0.07, 14, mats.get('headlightGlass'), sx, hlY, frontZ - 0.022, false);
    hl.rotation.x = Math.PI * 0.5;
    addBox(THREE, g, 0.32, 0.14, 0.055, mats.get('taillightRed'), sx, hlY + 0.04, rearZ + 0.03, false);
  }

  // 4 grounded wheels with flared dark wheel-arch moldings, alloy rims & center caps
  const wheelR = isSuv || isVan ? 0.38 : 0.33;
  const wheelX = lowerW * 0.5 + 0.01;
  for (const sx of [-wheelX, wheelX]) {
    for (const sz of [-1.34, 1.36]) {
      const arch = addCyl(THREE, g, wheelR + 0.05, wheelR + 0.05, 0.25, 14, iron, sx * 0.94, wheelR + 0.03, sz, false);
      arch.rotation.z = Math.PI * 0.5;
      const w = addCyl(THREE, g, wheelR, wheelR, 0.24, 18, tire, sx, wheelR, sz);
      w.rotation.z = Math.PI * 0.5;
      const dish = addCyl(THREE, g, wheelR * 0.62, wheelR * 0.62, 0.25, 14, iron, sx, wheelR, sz, false);
      dish.rotation.z = Math.PI * 0.5;
      const rim = addCyl(THREE, g, wheelR * 0.52, wheelR * 0.52, 0.262, 12, chrome, sx, wheelR, sz, false);
      rim.rotation.z = Math.PI * 0.5;
      const lug = addCyl(THREE, g, 0.055, 0.055, 0.274, 10, iron, sx, wheelR, sz, false);
      lug.rotation.z = Math.PI * 0.5;
    }
  }
  addContactShadow(THREE, g, mats, lowerW + 1.0, 5.4, 0.016);
  return g;
}

/**
 * Executive Study Desk with leather blotter, brass banker's lamp, and stacked books.
 */
export function createStudyDesk(THREE, mats) {
  const g = new THREE.Group();
  g.name = 'executive-study-desk';
  const walnut = mats.get('woodWalnut');
  const boiserie = mats.get('boiserie');
  const brass = mats.get('brass');

  // Left & right carved walnut pedestals with plinth baseboards & recessed drawer moldings
  for (const sx of [-0.68, 0.68]) {
    addBox(THREE, g, 0.54, 0.07, 0.88, boiserie, sx, 0.035, 0);
    addBox(THREE, g, 0.5, 0.67, 0.82, walnut, sx, 0.405, 0);
    // Corner fluted pilasters
    for (const cx of [-0.24, 0.24]) {
      addBox(THREE, g, 0.055, 0.68, 0.055, boiserie, sx + cx, 0.4, 0.41);
    }
    // 3 raised-panel drawer fronts + antique brass bail handles
    for (let d = 0; d < 3; d++) {
      const dy = 0.18 + d * 0.21;
      addBox(THREE, g, 0.4, 0.16, 0.025, boiserie, sx, dy, 0.415);
      addBox(THREE, g, 0.34, 0.11, 0.02, walnut, sx, dy, 0.43);
      addBox(THREE, g, 0.11, 0.022, 0.035, brass, sx, dy, 0.448, false);
    }
  }
  // Center knee-hole modesty panel + frieze drawer
  addBox(THREE, g, 0.86, 0.58, 0.05, boiserie, 0, 0.38, -0.35);
  addBox(THREE, g, 0.84, 0.11, 0.78, walnut, 0, 0.685, 0);
  addBox(THREE, g, 0.12, 0.022, 0.035, brass, 0, 0.685, 0.41, false);

  // Stepped carved cornice desktop slab (lower lip + beveled main slab + inlaid leather top)
  addBox(THREE, g, 1.9, 0.035, 0.92, boiserie, 0, 0.752, 0);
  addBox(THREE, g, 1.98, 0.055, 0.98, walnut, 0, 0.79, 0);
  // Dark emerald gold-tooled leather writing inlay + blotter
  addBox(THREE, g, 1.38, 0.014, 0.62, mats.get('leatherGreen'), 0, 0.822, 0.02);
  // Paper sheets + antique brass inkwell
  const p1 = addBox(THREE, g, 0.24, 0.008, 0.32, mats.get('paperCream'), -0.06, 0.834, 0.06, false);
  p1.rotation.y = 0.08;
  const p2 = addBox(THREE, g, 0.22, 0.008, 0.28, mats.get('paperCream'), -0.02, 0.838, 0.04, false);
  p2.rotation.y = -0.05;
  addBox(THREE, g, 0.16, 0.025, 0.11, walnut, 0.28, 0.838, -0.18, false);
  addCyl(THREE, g, 0.026, 0.032, 0.055, 10, brass, 0.28, 0.87, -0.18, false);

  // Brass Banker's Lamp with glowing emerald glass shade + warm desk pool light
  const lx = -0.64;
  const lz = -0.22;
  addCyl(THREE, g, 0.085, 0.105, 0.04, 14, brass, lx, 0.835, lz);
  addCyl(THREE, g, 0.018, 0.024, 0.36, 10, brass, lx, 1.02, lz);
  const shade = addCyl(THREE, g, 0.075, 0.075, 0.26, 12, mats.get('bankerShade'), lx + 0.02, 1.22, lz + 0.04, false);
  shade.rotation.z = Math.PI * 0.5;
  const deskLampLight = new THREE.PointLight(0xffd280, 1.45, 3.6, 1.8);
  deskLampLight.position.set(lx + 0.06, 1.12, lz + 0.08);
  g.add(deskLampLight);

  addContactShadow(THREE, g, mats, 2.55, 1.5, 0.025);
  return g;
}

/**
 * Floor-to-ceiling Classic Bookshelf with cornice and multi-colored book rows.
 */
export function createBookshelf(THREE, mats, seed = 42) {
  const g = new THREE.Group();
  g.name = 'classic-bookshelf';
  const walnut = mats.get('woodWalnut');
  const rng = createSeededRng(seed);
  const bookMats = [
    mats.get('sovietRed'),
    mats.get('leatherGreen'),
    mats.get('sovietBlueTrim'),
    mats.get('leatherBrown'),
    mats.get('stuccoOchre'),
    mats.get('castIron'),
  ];

  // Carcass: back, sides, plinth, top cornice
  addBox(THREE, g, 1.64, 2.55, 0.05, walnut, 0, 1.275, -0.19);
  addBox(THREE, g, 0.06, 2.55, 0.42, walnut, -0.79, 1.275, 0);
  addBox(THREE, g, 0.06, 2.55, 0.42, walnut, 0.79, 1.275, 0);
  addBox(THREE, g, 1.66, 0.14, 0.44, walnut, 0, 0.07, 0);
  addBox(THREE, g, 1.76, 0.12, 0.5, walnut, 0, 2.58, 0.03);

  const shelfYs = [0.46, 0.88, 1.3, 1.72, 2.14];
  for (const sy of shelfYs) {
    addBox(THREE, g, 1.54, 0.04, 0.38, walnut, 0, sy, -0.01);
    // Populate deterministic book clusters
    let cx = -0.68;
    while (cx < 0.64) {
      const bw = 0.045 + rng() * 0.045;
      const bh = 0.24 + rng() * 0.11;
      const bd = 0.22 + rng() * 0.05;
      const bm = bookMats[Math.floor(rng() * bookMats.length)];
      addBox(THREE, g, bw, bh, bd, bm, cx + bw * 0.5, sy + 0.02 + bh * 0.5, -0.02, false);
      cx += bw + 0.008 + (rng() > 0.85 ? 0.08 : 0);
    }
  }
  return g;
}

/**
 * Leather Club Armchair grounded at y = 0.
 */
export function createArmchair(THREE, mats) {
  const g = new THREE.Group();
  g.name = 'leather-armchair';
  const leather = mats.get('leatherBrown');
  const wood = mats.get('woodWalnut');

  for (const sx of [-0.34, 0.34]) {
    for (const sz of [-0.32, 0.32]) {
      addCyl(THREE, g, 0.032, 0.022, 0.18, 8, wood, sx, 0.09, sz);
    }
  }
  addBox(THREE, g, 0.82, 0.24, 0.78, leather, 0, 0.3, 0);
  addBox(THREE, g, 0.64, 0.12, 0.64, leather, 0, 0.48, 0.04);
  addBox(THREE, g, 0.82, 0.62, 0.18, leather, 0, 0.72, -0.32);
  for (const sx of [-0.36, 0.36]) {
    addBox(THREE, g, 0.15, 0.34, 0.76, leather, sx, 0.56, 0.02);
  }
  addContactShadow(THREE, g, mats, 1.2, 1.15, 0.025);
  return g;
}

/**
 * Brass 6-arm Interior Chandelier suspended from ceiling (anchor at y = 0, hangs downwards).
 */
export function createChandelier(THREE, mats) {
  const g = new THREE.Group();
  g.name = 'brass-chandelier';
  const brass = mats.get('brass');
  const bulb = mats.get('lampBulbWarm');

  addCyl(THREE, g, 0.12, 0.06, 0.08, 12, brass, 0, -0.04, 0, false);
  addCyl(THREE, g, 0.025, 0.025, 0.7, 8, brass, 0, -0.4, 0, false);
  addCyl(THREE, g, 0.09, 0.05, 0.18, 12, brass, 0, -0.78, 0, false);

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const arm = addBox(THREE, g, 0.44, 0.025, 0.025, brass, Math.cos(a) * 0.24, -0.76, Math.sin(a) * 0.24, false);
    arm.rotation.y = -a;
    addCyl(THREE, g, 0.085, 0.055, 0.14, 10, bulb, Math.cos(a) * 0.44, -0.66, Math.sin(a) * 0.44, false);
  }
  return g;
}

/**
 * Traffic bollard, street trash bin, and wooden picket fence segment.
 */
export function createBollard(THREE, mats) {
  const g = new THREE.Group();
  addCyl(THREE, g, 0.065, 0.085, 0.82, 10, mats.get('castIron'), 0, 0.41, 0);
  addCyl(THREE, g, 0.072, 0.072, 0.08, 10, mats.get('brushedSteel'), 0, 0.72, 0, false);
  addContactShadow(THREE, g, mats, 0.42, 0.42);
  return g;
}

export function createTrashBin(THREE, mats) {
  const g = new THREE.Group();
  const iron = mats.get('castIron');
  const steel = mats.get('brushedSteel');
  const brass = mats.get('brass');
  // Molded cast-iron plinth & tapered fluted sidewalk urn body
  addCyl(THREE, g, 0.22, 0.26, 0.1, 12, iron, 0, 0.05, 0);
  addCyl(THREE, g, 0.23, 0.18, 0.62, 12, iron, 0, 0.41, 0);
  addCyl(THREE, g, 0.25, 0.24, 0.05, 12, brass, 0, 0.72, 0, false);
  // Twin side hood struts + domed rain cap with open disposal throat
  for (const sx of [-0.2, 0.2]) {
    addBox(THREE, g, 0.03, 0.2, 0.04, iron, sx, 0.81, 0, false);
  }
  addCyl(THREE, g, 0.2, 0.26, 0.09, 12, steel, 0, 0.92, 0);
  addContactShadow(THREE, g, mats, 0.66, 0.66);
  return g;
}

export function createPicketFenceSegment(THREE, mats, length = 3.2, height = 1.15) {
  const g = new THREE.Group();
  g.name = 'picket-fence';
  const wood = mats.get('woodWeathered');
  addBox(THREE, g, 0.1, height + 0.12, 0.1, wood, -length * 0.5, (height + 0.12) * 0.5, 0);
  addBox(THREE, g, 0.1, height + 0.12, 0.1, wood, length * 0.5, (height + 0.12) * 0.5, 0);
  addBox(THREE, g, length, 0.06, 0.04, wood, 0, height * 0.28, 0.02);
  addBox(THREE, g, length, 0.06, 0.04, wood, 0, height * 0.76, 0.02);
  const count = Math.max(6, Math.floor(length / 0.19));
  for (let i = 0; i < count; i++) {
    const px = -length * 0.5 + 0.12 + (i / (count - 1)) * (length - 0.24);
    addBox(THREE, g, 0.09, height, 0.025, wood, px, height * 0.5, 0.045);
  }
  return g;
}

/**
 * Dependency-free BufferGeometry merger supporting position, normal, uv, color, and index.
 * Used to combine curved botanical boughs into single low-draw-call InstancedMesh templates.
 */
function mergeSimpleGeometries(THREE, geometries) {
  let totalVerts = 0;
  let totalIdx = 0;
  let hasColor = true;
  for (const g of geometries) {
    totalVerts += g.attributes.position.count;
    totalIdx += g.index ? g.index.count : g.attributes.position.count;
    if (!g.attributes.color) hasColor = false;
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const colors = hasColor ? new Float32Array(totalVerts * 3) : null;
  const indices = new Uint32Array(totalIdx);

  let vOffset = 0;
  let iOffset = 0;
  for (const g of geometries) {
    const pos = g.attributes.position;
    const norm = g.attributes.normal;
    const uv = g.attributes.uv;
    const col = g.attributes.color;
    const count = pos.count;

    positions.set(pos.array, vOffset * 3);
    if (norm) normals.set(norm.array, vOffset * 3);
    if (uv) uvs.set(uv.array, vOffset * 2);
    if (colors && col) colors.set(col.array, vOffset * 3);

    if (g.index) {
      const idx = g.index.array;
      for (let k = 0; k < idx.length; k++) {
        indices[iOffset + k] = idx[k] + vOffset;
      }
      iOffset += idx.length;
    } else {
      for (let k = 0; k < count; k++) {
        indices[iOffset + k] = vOffset + k;
      }
      iOffset += count;
    }
    vOffset += count;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  if (colors) merged.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  merged.setIndex(new THREE.BufferAttribute(indices, 1));
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Creates a single 3D arched & cupped drooping conifer bough extending along +Z from (0,0,0),
 * with baked inner-to-tip vertex-color ambient occlusion (dark core near trunk -> sunlit tips).
 */
function createCurvedBoughGeometry(THREE, length = 1.65, width = 1.05, arch = 0.24, cup = 0.16, aoFloor = 0.38) {
  const geo = new THREE.PlaneGeometry(width, length, 2, 4);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const colors = new Float32Array(pos.count * 3);

  for (let i = 0; i < pos.count; i++) {
    const u = uv.getX(i); // 0..1 across width
    const v = uv.getY(i); // 0 = base (trunk), 1 = outer tip
    const x = (u - 0.5) * width;
    const z = v * length;
    // Natural conifer limb curve: arches gently out then droops smoothly at tip
    const y = Math.sin(v * Math.PI) * arch - v * v * (arch * 1.65) - Math.abs(u - 0.5) * cup;
    pos.setXYZ(i, x, y, z);

    // Baked inner-crown AO: dark sheltered inner needles -> bright sunlit outer fringe
    const ao = aoFloor + (1 - aoFloor) * Math.pow(v, 0.72) * (0.85 + Math.abs(u - 0.5) * 0.3);
    colors[i * 3] = Math.min(1, ao * 0.96);
    colors[i * 3 + 1] = Math.min(1, ao * 1.02);
    colors[i * 3 + 2] = Math.min(1, ao * 0.92);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a gently domed/cupped deciduous foliage cluster card with radial vertex-color AO.
 */
function createCurvedLeafCardGeometry(THREE, size = 1.0, dome = 0.18, aoCenter = 0.55) {
  const geo = new THREE.PlaneGeometry(size, size, 2, 2);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const colors = new Float32Array(pos.count * 3);

  for (let i = 0; i < pos.count; i++) {
    const u = uv.getX(i) - 0.5;
    const v = uv.getY(i) - 0.5;
    const r2 = Math.min(1, (u * u + v * v) * 4);
    pos.setZ(i, (1 - r2) * dome);

    // Subtle sunlit top bias + radial edge lift
    const ao = Math.min(1, aoCenter + (1 - aoCenter) * Math.sqrt(r2) * 0.85 + (v + 0.5) * 0.22);
    colors[i * 3] = ao * 0.98;
    colors[i * 3 + 1] = Math.min(1, ao * 1.02);
    colors[i * 3 + 2] = ao * 0.94;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a single merged multi-whorl 3D curved-bough spruce crown geometry (ZERO cones!).
 */
function buildMergedSpruceCrownGeometry(THREE, { whorls = 6, boughsPerWhorl = 5, seed = 310 } = {}) {
  const rng = createSeededRng(seed);
  const parts = [];
  const mat4 = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const posVec = new THREE.Vector3();
  const scaleVec = new THREE.Vector3(1, 1, 1);

  for (let w = 0; w < whorls; w++) {
    const t = w / Math.max(1, whorls - 1); // 0 = bottom wide whorl, 1 = top spire whorl
    const wy = 1.65 + t * 4.55;
    const count = Math.max(3, Math.round(boughsPerWhorl - t * 1.6));
    const baseLen = (2.15 * (1 - t * 0.72) + 0.35);
    const baseWid = (1.32 * (1 - t * 0.62) + 0.34);
    const angleOffset = w * 0.88 + rng() * 0.35;

    for (let b = 0; b < count; b++) {
      const yaw = angleOffset + (b / count) * Math.PI * 2 + (rng() - 0.5) * 0.32;
      const len = baseLen * (0.86 + rng() * 0.28);
      const wid = baseWid * (0.88 + rng() * 0.24);
      const pitch = 0.24 - t * 0.42 + (rng() - 0.5) * 0.14; // Lower boughs droop, upper boughs lift
      const roll = (rng() - 0.5) * 0.36;
      const bough = createCurvedBoughGeometry(THREE, len, wid, 0.22 * (1 - t * 0.4), 0.18, 0.34 + t * 0.2);

      euler.set(pitch, yaw, roll, 'YXZ');
      quat.setFromEuler(euler);
      posVec.set(Math.sin(yaw) * 0.08, wy + (rng() - 0.5) * 0.24, Math.cos(yaw) * 0.08);
      mat4.compose(posVec, quat, scaleVec);
      bough.applyMatrix4(mat4);
      parts.push(bough);
    }
  }

  // Feathery apical spire leader tufts at crown tip
  for (let k = 0; k < 3; k++) {
    const leader = createCurvedBoughGeometry(THREE, 1.05, 0.58, 0.08, 0.08, 0.58);
    euler.set(-1.18, k * ((Math.PI * 2) / 3), 0, 'YXZ');
    quat.setFromEuler(euler);
    posVec.set(0, 6.05, 0);
    mat4.compose(posVec, quat, scaleVec);
    leader.applyMatrix4(mat4);
    parts.push(leader);
  }

  return mergeSimpleGeometries(THREE, parts);
}

/**
 * Builds a single merged airy 3D curved-leaf-cluster birch crown geometry with baked inner-crown AO.
 */
function buildMergedBirchCrownGeometry(THREE, { clusters = 14, seed = 410 } = {}) {
  const rng = createSeededRng(seed);
  const parts = [];
  const mat4 = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const posVec = new THREE.Vector3();
  const scaleVec = new THREE.Vector3(1, 1, 1);

  for (let i = 0; i < clusters; i++) {
    const t = i / Math.max(1, clusters - 1);
    const angle = i * 2.39996 + rng() * 0.35; // golden angle phyllotaxis
    const rad = Math.sin(t * Math.PI * 0.85) * 1.18 * (0.72 + rng() * 0.45);
    const cy = 3.55 + t * 2.65 + (rng() - 0.5) * 0.35;
    const sz = (1.95 - t * 0.55) * (0.86 + rng() * 0.28);

    const card = createCurvedLeafCardGeometry(THREE, sz, 0.22, 0.46 + t * 0.24);
    euler.set((rng() - 0.5) * 0.85, angle, (rng() - 0.5) * 0.72);
    quat.setFromEuler(euler);
    posVec.set(Math.cos(angle) * rad, cy, Math.sin(angle) * rad);
    mat4.compose(posVec, quat, scaleVec);
    card.applyMatrix4(mat4);
    parts.push(card);
  }
  return mergeSimpleGeometries(THREE, parts);
}

/**
 * Realistic Botanical 3D Tree (spruce | birch | linden) grounded at y = 0, wrapped in THREE.LOD.
 * ZERO CONES — uses 3D arched drooping conifer boughs and curved domed deciduous foliage clusters
 * with baked inner-crown vertex-color AO and natural trunk taper/forking.
 */
export function createTree(THREE, mats, species = 'linden', scale = 1.0, opts = {}) {
  const seed = opts.seed ?? (species === 'spruce' ? 701 : species === 'birch' ? 702 : 703);
  const rng = createSeededRng(seed);
  const g = new THREE.Group();
  g.name = `tree-${species}`;

  if (species === 'spruce' || species === 'snow-spruce') {
    const bark = mats.get('darkBark');
    const fol = species === 'snow-spruce' ? mats.get('snowSpruceFoliage') : mats.get('spruceFoliage');

    // Tapered organic trunk with subtle lean + flared root buttresses
    const trunk = addCyl(THREE, g, 0.045, 0.23, 6.2, 9, bark, 0, 3.1, 0);
    trunk.rotation.set((rng() - 0.5) * 0.04, 0, (rng() - 0.5) * 0.04);
    for (let r = 0; r < 5; r++) {
      const a = (r / 5) * Math.PI * 2 + rng() * 0.4;
      const root = addCyl(THREE, g, 0.035, 0.11, 0.72, 6, bark, Math.cos(a) * 0.22, 0.16, Math.sin(a) * 0.22);
      root.rotation.set(Math.sin(a) * 0.72, 0, -Math.cos(a) * 0.72);
    }

    // THREE.LOD: high-detail 38-bough crown near camera -> lean 16-bough crown at distance
    const lod = new THREE.LOD();
    const crownHi = new THREE.Mesh(
      buildMergedSpruceCrownGeometry(THREE, { whorls: 7, boughsPerWhorl: 6, seed }),
      fol
    );
    crownHi.castShadow = true;
    crownHi.receiveShadow = true;
    lod.addLevel(crownHi, 0);

    const crownLo = new THREE.Mesh(
      buildMergedSpruceCrownGeometry(THREE, { whorls: 4, boughsPerWhorl: 4, seed: seed + 17 }),
      fol
    );
    crownLo.castShadow = true;
    crownLo.receiveShadow = true;
    lod.addLevel(crownLo, 26);

    g.add(lod);
    addContactShadow(THREE, g, mats, 3.6, 3.6);
  } else if (species === 'birch') {
    const bark = mats.get('birchBark');
    const fol = mats.get('birchFoliage');
    const folLight = mats.get('birchLeafLight');

    // Gently curved 2-segment silver birch trunk + forked primary & secondary limbs
    const leanX = (rng() - 0.5) * 0.08;
    const leanZ = (rng() - 0.5) * 0.08;
    const lower = addCyl(THREE, g, 0.11, 0.17, 2.6, 9, bark, 0, 1.3, 0);
    lower.rotation.set(leanZ, 0, leanX);
    const upper = addCyl(THREE, g, 0.055, 0.11, 2.6, 8, bark, -leanX * 2.4, 3.7, leanZ * 2.4);
    upper.rotation.set(-leanZ * 0.6, 0, -leanX * 0.6);

    const limbs = [
      [0.42, 3.55, 0.18, 1.9, 0.055, 0.025, 0.12, -0.52],
      [-0.4, 3.8, -0.22, 1.85, 0.05, 0.022, -0.15, 0.48],
      [0.14, 4.35, -0.38, 1.55, 0.042, 0.018, -0.46, -0.12],
      [-0.14, 4.25, 0.4, 1.5, 0.04, 0.018, 0.46, 0.16],
    ];
    for (const [bx, by, bz, bh, rb, rt, rx, rz] of limbs) {
      const m = addCyl(THREE, g, rt, rb, bh, 6, bark, bx, by, bz);
      m.rotation.set(rx, 0, rz);
    }

    const lod = new THREE.LOD();
    const hiGroup = new THREE.Group();
    const mainHi = new THREE.Mesh(buildMergedBirchCrownGeometry(THREE, { clusters: 18, seed }), fol);
    const topHi = new THREE.Mesh(buildMergedBirchCrownGeometry(THREE, { clusters: 8, seed: seed + 33 }), folLight);
    topHi.position.set(0.12, 0.55, -0.08);
    topHi.scale.set(0.84, 0.88, 0.84);
    mainHi.castShadow = topHi.castShadow = true;
    mainHi.receiveShadow = topHi.receiveShadow = true;
    hiGroup.add(mainHi, topHi);
    lod.addLevel(hiGroup, 0);

    const loMesh = new THREE.Mesh(buildMergedBirchCrownGeometry(THREE, { clusters: 9, seed: seed + 51 }), fol);
    loMesh.castShadow = true;
    loMesh.receiveShadow = true;
    lod.addLevel(loMesh, 26);

    g.add(lod);
    addContactShadow(THREE, g, mats, 3.1, 3.1);
  } else {
    // Mature Urban Linden / Boulevard Tree with forked dark bark limbs + full cupped 3D canopy (LOD)
    const bark = mats.get('darkBark');
    const fol = mats.get('lindenFoliage');
    const folLight = mats.get('birchLeafLight');

    const leanX = (rng() - 0.5) * 0.06;
    const leanZ = (rng() - 0.5) * 0.06;
    const trunk = addCyl(THREE, g, 0.15, 0.27, 3.3, 10, bark, 0, 1.65, 0);
    trunk.rotation.set(leanZ, 0, leanX);

    const limbs = [
      [0.58, 3.25, 0.18, 1.9, 0.11, 0.05, 0.14, -0.58],
      [-0.54, 3.32, -0.24, 1.8, 0.1, 0.048, -0.18, 0.54],
      [0.08, 3.4, 0.54, 1.7, 0.09, 0.042, 0.52, -0.08],
      [-0.1, 3.42, -0.52, 1.65, 0.085, 0.04, -0.5, 0.1],
      [0.36, 4.1, -0.32, 1.35, 0.06, 0.028, -0.35, -0.38],
    ];
    for (const [bx, by, bz, bh, rb, rt, rx, rz] of limbs) {
      const m = addCyl(THREE, g, rt, rb, bh, 7, bark, bx, by, bz);
      m.rotation.set(rx, 0, rz);
    }

    const lod = new THREE.LOD();
    const hiGroup = new THREE.Group();
    const crownBase = new THREE.Mesh(
      buildMergedBirchCrownGeometry(THREE, { clusters: 22, seed }),
      fol
    );
    crownBase.scale.set(1.32, 0.96, 1.32);
    crownBase.position.y = -0.22;
    const crownSun = new THREE.Mesh(
      buildMergedBirchCrownGeometry(THREE, { clusters: 10, seed: seed + 19 }),
      folLight
    );
    crownSun.scale.set(1.08, 0.85, 1.08);
    crownSun.position.set(0.18, 0.42, -0.12);
    crownBase.castShadow = crownSun.castShadow = true;
    crownBase.receiveShadow = crownSun.receiveShadow = true;
    hiGroup.add(crownBase, crownSun);
    lod.addLevel(hiGroup, 0);

    const loMesh = new THREE.Mesh(
      buildMergedBirchCrownGeometry(THREE, { clusters: 10, seed: seed + 41 }),
      fol
    );
    loMesh.scale.set(1.28, 0.94, 1.28);
    loMesh.position.y = -0.2;
    loMesh.castShadow = true;
    loMesh.receiveShadow = true;
    lod.addLevel(loMesh, 28);

    g.add(lod);
    addContactShadow(THREE, g, mats, 4.0, 4.0);
  }

  g.scale.setScalar(scale);
  return g;
}

/**
 * Instanced Forest Grove Builder: renders 120+ realistic multi-whorl curved-bough spruces
 * and curved-canopy birches in JUST 4 draw calls total (ZERO cones!), with organic trunk lean,
 * asymmetric scale, baked vertex-color inner AO, and calibrated sRGB per-instance tinting.
 */
export function createInstancedForestGrove(THREE, mats, placements, { snowy = false } = {}) {
  const g = new THREE.Group();
  g.name = 'instanced-forest-grove';

  const spruces = placements.filter((p) => p.species === 'spruce' || p.species === 'snow-spruce');
  const birches = placements.filter((p) => p.species === 'birch');
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  if (spruces.length > 0) {
    const trunkGeo = new THREE.CylinderGeometry(0.05, 0.22, 5.8, 7);
    trunkGeo.translate(0, 2.9, 0);
    const crownGeo = buildMergedSpruceCrownGeometry(THREE, { whorls: 6, boughsPerWhorl: 5, seed: 8801 });

    const trunks = new THREE.InstancedMesh(trunkGeo, mats.get('darkBark'), spruces.length);
    const folMat = mats.get(snowy ? 'snowSpruceFoliage' : 'spruceFoliage').clone();
    folMat.color.setHex(0xffffff);
    folMat.userData = { ...folMat.userData, __sceneLocalMaterial: true };
    const crowns = new THREE.InstancedMesh(crownGeo, folMat, spruces.length);

    spruces.forEach((p, i) => {
      const s = p.scale || 1;
      const sx = s * (0.9 + ((i * 37) % 21) * 0.01);
      const sy = s * (0.94 + ((i * 53) % 19) * 0.01);
      const leanX = (((i * 19) % 11) - 5) * 0.009;
      const leanZ = (((i * 29) % 11) - 5) * 0.009;

      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(leanX, p.rot || 0, leanZ);
      dummy.scale.set(sx, sy, sx);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);
      crowns.setMatrixAt(i, dummy.matrix);

      const tint = p.tint ?? 0;
      if (snowy || p.species === 'snow-spruce') {
        color.setHSL(0.54 + tint * 0.02, 0.1, 0.88 + tint * 0.06, THREE.SRGBColorSpace);
      } else {
        color.setHSL(0.32 + tint * 0.03, 0.14, 0.86 + tint * 0.08, THREE.SRGBColorSpace);
      }
      crowns.setColorAt(i, color);
    });

    for (const im of [trunks, crowns]) {
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.computeBoundingSphere();
      im.castShadow = true;
      im.receiveShadow = true;
      g.add(im);
    }
  }

  if (birches.length > 0) {
    const trunkGeo = new THREE.CylinderGeometry(0.065, 0.16, 4.9, 7);
    trunkGeo.translate(0, 2.45, 0);
    const crownGeo = buildMergedBirchCrownGeometry(THREE, { clusters: 14, seed: 9901 });

    const trunks = new THREE.InstancedMesh(trunkGeo, mats.get('birchBark'), birches.length);
    const crownMat = mats.get('birchFoliage').clone();
    crownMat.color.setHex(0xffffff);
    crownMat.userData = { ...crownMat.userData, __sceneLocalMaterial: true };
    const crowns = new THREE.InstancedMesh(crownGeo, crownMat, birches.length);

    birches.forEach((p, i) => {
      const s = p.scale || 1;
      const sx = s * (0.9 + ((i * 41) % 21) * 0.01);
      const sy = s * (0.95 + ((i * 61) % 17) * 0.01);
      const leanX = (((i * 23) % 11) - 5) * 0.012;
      const leanZ = (((i * 31) % 11) - 5) * 0.012;

      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(leanX, p.rot || 0, leanZ);
      dummy.scale.set(sx, sy, sx);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);
      crowns.setMatrixAt(i, dummy.matrix);

      const tint = p.tint ?? 0;
      color.setHSL(0.24 + tint * 0.04, 0.16, 0.88 + tint * 0.08, THREE.SRGBColorSpace);
      crowns.setColorAt(i, color);
    });

    for (const im of [trunks, crowns]) {
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.computeBoundingSphere();
      im.castShadow = true;
      im.receiveShadow = true;
      g.add(im);
    }
  }

  return g;
}

/**
 * Instanced Woodland Understory (crossed alpha-tested fern fronds & wild shrubs) in 2 draw calls.
 */
export function createInstancedUnderstory(THREE, mats, placements) {
  const g = new THREE.Group();
  g.name = 'instanced-understory';
  if (!placements.length) return g;

  const cardGeo = new THREE.PlaneGeometry(1.22, 0.84);
  const mat = mats.get('forestFern').clone();
  mat.color.setHex(0xffffff);
  mat.userData = { ...mat.userData, __sceneLocalMaterial: true };
  const imA = new THREE.InstancedMesh(cardGeo, mat, placements.length);
  const imB = new THREE.InstancedMesh(cardGeo, mat, placements.length);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  placements.forEach((p, i) => {
    const s = p.scale || 1;
    const rot = p.rot || 0;
    const cy = p.y + 0.36 * s;

    dummy.position.set(p.x, cy, p.z);
    dummy.rotation.set(0.08, rot, 0);
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    imA.setMatrixAt(i, dummy.matrix);

    dummy.position.set(p.x, cy, p.z);
    dummy.rotation.set(-0.08, rot + Math.PI * 0.52, 0);
    dummy.scale.set(s * 0.96, s * 0.98, s);
    dummy.updateMatrix();
    imB.setMatrixAt(i, dummy.matrix);

    const t = p.tint ?? 0;
    color.setHSL(0.28 + t * 0.04, 0.16, 0.88 + t * 0.08, THREE.SRGBColorSpace);
    imA.setColorAt(i, color);
    imB.setColorAt(i, color);
  });

  for (const im of [imA, imB]) {
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.receiveShadow = true;
    im.castShadow = true;
    g.add(im);
  }
  return g;
}

/**
 * Craggy vertex-displaced mossy granite rock cluster & fallen timber log.
 */
export function createMossyRockCluster(THREE, mats, seed = 7) {
  const g = new THREE.Group();
  const rng = createSeededRng(seed);
  const rock = mats.get('mossyRock');
  for (let i = 0; i < 4; i++) {
    const rad = 0.36 + rng() * 0.56;
    const geo = new THREE.DodecahedronGeometry(rad, 2);
    const pos = geo.attributes.position;
    const pSeed = seed * 13.7 + i * 5.3;
    for (let v = 0; v < pos.count; v++) {
      const vx = pos.getX(v);
      const vy = pos.getY(v);
      const vz = pos.getZ(v);
      const disp =
        1 +
        0.16 * Math.sin(vx * 5.1 + pSeed) * Math.cos(vz * 4.7 - pSeed * 0.5) +
        0.1 * Math.cos(vy * 6.3 + vx * 3.9 + pSeed);
      pos.setXYZ(v, vx * disp, vy * disp, vz * disp);
    }
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, rock);
    m.scale.set(1.22, 0.62 + rng() * 0.25, 0.94 + rng() * 0.3);
    m.position.set((rng() - 0.5) * 1.15, rad * 0.34, (rng() - 0.5) * 0.95);
    m.rotation.set(rng() * 0.4, rng() * Math.PI, rng() * 0.4);
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
  }
  return g;
}

export function createFallenLog(THREE, mats, length = 3.4) {
  const g = new THREE.Group();
  const log = addCyl(THREE, g, 0.16, 0.22, length, 9, mats.get('darkBark'), 0, 0.18, 0);
  log.rotation.z = Math.PI * 0.5;
  const stub = addCyl(THREE, g, 0.04, 0.08, 0.75, 6, mats.get('darkBark'), 0.6, 0.34, 0.18);
  stub.rotation.set(0.5, 0.2, -0.7);
  return g;
}

/**
 * Wooden plank footbridge with timber posts and side railings (spanning a shallow creek).
 */
export function createWoodenFootbridge(THREE, mats, length = 4.4, width = 2.6) {
  const g = new THREE.Group();
  g.name = 'wooden-footbridge';
  const plank = mats.get('woodWeathered');
  const beam = mats.get('darkBark');

  // Support stringers
  for (const sx of [-width * 0.4, 0, width * 0.4]) {
    addBox(THREE, g, 0.16, 0.18, length, beam, sx, 0.04, 0);
  }
  // Deck planks
  const count = 16;
  for (let i = 0; i < count; i++) {
    const pz = -length * 0.46 + (i / (count - 1)) * (length * 0.92);
    addBox(THREE, g, width, 0.06, 0.22, plank, 0, 0.15, pz);
  }
  // Side railing posts & top rail
  for (const sx of [-width * 0.48, width * 0.48]) {
    for (const pz of [-length * 0.45, 0, length * 0.45]) {
      addBox(THREE, g, 0.11, 1.05, 0.11, beam, sx, 0.62, pz);
    }
    addBox(THREE, g, 0.09, 0.07, length * 0.95, plank, sx, 1.1, 0);
    addBox(THREE, g, 0.07, 0.05, length * 0.95, plank, sx, 0.68, 0);
  }
  return g;
}

/**
 * Carved Marble & Walnut Fireplace Mantel with glowing hearth logs, sculpted flame tongues,
 * brass tool stand, and optional procedural mantel clock (set includeClock: false when mounting CC0 clock).
 */
export function createFireplaceMantel(THREE, mats, opts = {}) {
  const g = new THREE.Group();
  g.name = 'study-fireplace';
  const marble = mats.get('marbleMantel');
  const walnut = mats.get('woodWalnut');
  const iron = mats.get('castIron');
  const brass = mats.get('brass');
  const ember = mats.get('hearthEmber');

  // Stepped hearth base slab
  addBox(THREE, g, 2.34, 0.1, 0.72, marble, 0, 0.05, 0.18);
  // Left & right carved marble pilasters with capitals
  for (const px of [-0.78, 0.78]) {
    addBox(THREE, g, 0.34, 1.32, 0.42, marble, px, 0.72, 0.04);
    addBox(THREE, g, 0.4, 0.1, 0.48, marble, px, 1.36, 0.05);
    addBox(THREE, g, 0.4, 0.1, 0.48, marble, px, 0.14, 0.05);
  }
  // Upper lintel frieze with carved keystone & walnut mantel shelf
  addBox(THREE, g, 1.98, 0.32, 0.44, marble, 0, 1.32, 0.04);
  addBox(THREE, g, 0.28, 0.38, 0.48, marble, 0, 1.32, 0.06, false);
  addBox(THREE, g, 2.28, 0.1, 0.56, walnut, 0, 1.52, 0.08);

  // Recessed dark firebox + cast-iron grate bars + glowing ember bed + logs + flame tongues
  addBox(THREE, g, 1.24, 1.08, 0.28, iron, 0, 0.64, -0.06, false);
  addBox(THREE, g, 0.88, 0.16, 0.24, ember, 0, 0.22, 0.04, false);
  const logA = addCyl(THREE, g, 0.065, 0.07, 0.68, 8, mats.get('darkBark'), 0, 0.32, 0.04, false);
  logA.rotation.z = Math.PI * 0.5 + 0.12;
  const logB = addCyl(THREE, g, 0.06, 0.065, 0.62, 8, mats.get('darkBark'), 0.04, 0.35, 0.08, false);
  logB.rotation.set(0.2, 0.3, Math.PI * 0.5 - 0.14);
  for (const [fx, fy, fh, r] of [[-0.18, 0.48, 0.26, 0.065], [0.02, 0.54, 0.34, 0.08], [0.2, 0.46, 0.22, 0.055]]) {
    const flame = new THREE.Mesh(new THREE.ConeGeometry(r, fh, 7), ember);
    flame.position.set(fx, fy, 0.05);
    g.add(flame);
  }

  // Brass fender rail & finials
  addBox(THREE, g, 1.54, 0.06, 0.04, brass, 0, 0.24, 0.4, false);
  for (const bx of [-0.74, 0.74]) {
    addCyl(THREE, g, 0.035, 0.045, 0.26, 8, brass, bx, 0.18, 0.4, false);
  }
  // Ornate brass fireplace tool stand (poker, tongs, shovel) on right hearth edge
  addCyl(THREE, g, 0.11, 0.13, 0.035, 12, brass, 0.96, 0.115, 0.34);
  addCyl(THREE, g, 0.014, 0.016, 0.66, 8, brass, 0.96, 0.45, 0.34);
  addCyl(THREE, g, 0.045, 0.045, 0.02, 10, brass, 0.96, 0.76, 0.34, false);
  for (const [tx, tz] of [[-0.035, 0.02], [0.035, 0.02], [0, -0.035]]) {
    addCyl(THREE, g, 0.008, 0.008, 0.58, 6, iron, 0.96 + tx, 0.44, 0.34 + tz, false);
    addCyl(THREE, g, 0.014, 0.012, 0.08, 6, brass, 0.96 + tx, 0.72, 0.34 + tz, false);
  }

  if (opts.includeClock !== false) {
    addBox(THREE, g, 0.38, 0.28, 0.14, walnut, 0, 1.71, 0.08);
    const dial = addCyl(THREE, g, 0.085, 0.085, 0.03, 12, mats.get('paperCream'), 0, 1.72, 0.155, false);
    dial.rotation.x = Math.PI * 0.5;
  }
  addContactShadow(THREE, g, mats, 2.65, 1.15, 0.02);
  return g;
}

/**
 * Vintage Brass & Wood Desk/Floor Globe.
 */
export function createDeskGlobe(THREE, mats) {
  const g = new THREE.Group();
  g.name = 'antique-globe';
  const brass = mats.get('brass');
  const walnut = mats.get('woodWalnut');

  addCyl(THREE, g, 0.18, 0.24, 0.06, 12, walnut, 0, 0.03, 0);
  addCyl(THREE, g, 0.045, 0.065, 0.62, 10, walnut, 0, 0.36, 0);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.018, 8, 24), brass);
  ring.position.y = 0.94;
  ring.rotation.z = 0.32;
  g.add(ring);
  const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.24, 18, 14), mats.get('stuccoOchre'));
  sphere.position.y = 0.94;
  sphere.castShadow = true;
  g.add(sphere);
  addContactShadow(THREE, g, mats, 0.72, 0.72, 0.025);
  return g;
}

/**
 * Brass Double Wall Sconce for interior walls.
 */
export function createWallSconce(THREE, mats) {
  const g = new THREE.Group();
  const brass = mats.get('brass');
  addBox(THREE, g, 0.12, 0.26, 0.04, brass, 0, 0, 0.02, false);
  for (const sx of [-0.11, 0.11]) {
    addBox(THREE, g, 0.1, 0.02, 0.12, brass, sx, -0.02, 0.08, false);
    addCyl(THREE, g, 0.055, 0.038, 0.12, 8, mats.get('lampBulbWarm'), sx, 0.06, 0.13, false);
  }
  return g;
}

/**
 * Urban Traffic Light Signal Pole (grounded at y = 0).
 */
export function createTrafficLight(THREE, mats) {
  const g = new THREE.Group();
  g.name = 'traffic-light';
  const iron = mats.get('castIron');
  const steel = mats.get('brushedSteel');

  addCyl(THREE, g, 0.1, 0.14, 0.35, 10, iron, 0, 0.175, 0);
  addCyl(THREE, g, 0.06, 0.075, 3.65, 10, steel, 0, 2.15, 0);
  addBox(THREE, g, 0.34, 0.98, 0.28, iron, 0, 3.45, 0.14);
  // Red / Amber / Green signal lenses
  const red = addCyl(THREE, g, 0.095, 0.095, 0.04, 12, mats.get('taillightRed'), 0, 3.74, 0.29, false);
  red.rotation.x = Math.PI * 0.5;
  const amber = addCyl(THREE, g, 0.095, 0.095, 0.04, 12, mats.get('lampBulbWarm'), 0, 3.45, 0.29, false);
  amber.rotation.x = Math.PI * 0.5;
  const green = addCyl(THREE, g, 0.095, 0.095, 0.04, 12, mats.get('trafficGreen'), 0, 3.16, 0.29, false);
  green.rotation.x = Math.PI * 0.5;
  addContactShadow(THREE, g, mats, 0.65, 0.65);
  return g;
}

/**
 * Traditional Russian Village Stacked Firewood Pile (Поленница).
 */
export function createFirewoodStack(THREE, mats) {
  const g = new THREE.Group();
  g.name = 'firewood-stack';
  const bark = mats.get('darkBark');
  const cut = mats.get('woodPlank');
  // Side support posts & small protective roof board
  for (const sx of [-0.95, 0.95]) {
    addBox(THREE, g, 0.08, 1.05, 0.42, bark, sx, 0.525, 0);
  }
  const lid = addBox(THREE, g, 2.12, 0.06, 0.62, mats.get('woodWeathered'), 0, 1.08, 0.04);
  lid.rotation.x = 0.14;
  // Stacked split logs
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 8; col++) {
      const lx = -0.8 + col * 0.228 + (row % 2) * 0.06;
      const ly = 0.1 + row * 0.185;
      const log = addCyl(THREE, g, 0.085, 0.088, 0.48, 7, col % 3 === 0 ? cut : bark, lx, ly, 0);
      log.rotation.x = Math.PI * 0.5;
    }
  }
  addContactShadow(THREE, g, mats, 2.4, 0.95);
  return g;
}

/**
 * Cast-iron Street Manhole Cover (offset cleanly on road surface with polygonOffset-like height).
 */
export function createManholeCover(THREE, mats) {
  const g = new THREE.Group();
  addCyl(THREE, g, 0.42, 0.44, 0.025, 16, mats.get('castIron'), 0, 0.013, 0, false);
  addCyl(THREE, g, 0.34, 0.34, 0.03, 16, mats.get('stonePlinth'), 0, 0.015, 0, false);
  return g;
}

/**
 * Sculpted 3D Pleated Velvet Drapery (wavy sinusoidal vertical folds + gentle drape waist).
 * Replaces flat box curtains with authentic hanging textile geometry.
 */
export function createSculptedDrapery(THREE, mats, width = 0.58, height = 2.85, folds = 5, tieSide = 1) {
  const segX = folds * 6;
  const segY = 14;
  const geo = new THREE.PlaneGeometry(width, height, segX, segY);
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const u = (x / width) + 0.5; // 0..1 across curtain width
    const v = (y / height) + 0.5; // 0 = bottom hem, 1 = top rod

    // Natural sinusoidal vertical pleats deepening toward bottom hem
    const pleatDepth = (0.06 + (1 - v) * 0.038) * (0.75 + 0.25 * Math.sin(u * Math.PI));
    const wave = Math.sin(u * folds * Math.PI * 2) * pleatDepth;
    // Subtle waist cinch near v = 0.38 toward outer wall side
    const waist = Math.exp(-Math.pow((v - 0.38) / 0.18, 2));
    const pullX = tieSide * waist * width * 0.18 * (1 - u * tieSide * 0.4);
    const flareBottom = (1 - v) * (u - 0.5) * 0.08;

    pos.setXYZ(i, x + pullX + flareBottom, y, wave + 0.07);
  }
  geo.computeVertexNormals();
  const mat = mats.get('velvetDrape');
  mat.side = THREE.DoubleSide;
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Diagonal Volumetric Sunbeam Light Shaft (soft feathered additive cross-planes).
 */
export function createSunbeamShaft(THREE, mats, width = 1.6, height = 5.4, matName = 'sunbeamWarm') {
  const g = new THREE.Group();
  g.name = 'volumetric-sunbeam';
  const mat = mats.get(matName);
  const geo = new THREE.PlaneGeometry(width, height);
  const p1 = new THREE.Mesh(geo, mat);
  p1.renderOrder = 3;
  const p2 = new THREE.Mesh(geo, mat);
  p2.rotation.y = Math.PI * 0.42;
  p2.renderOrder = 3;
  g.add(p1, p2);
  return g;
}

/**
 * Classic Soviet Courtyard Domino Gazebo (Беседка во дворе) with table, benches & corrugated roof.
 */
export function createCourtyardGazebo(THREE, mats) {
  const g = new THREE.Group();
  g.name = 'soviet-courtyard-gazebo';
  const wood = mats.get('woodWeathered');
  const blue = mats.get('sovietBlueTrim');
  const iron = mats.get('castIron');
  const roof = mats.get('roofGreenMetal');

  // Concrete pad
  addBox(THREE, g, 3.6, 0.1, 3.2, mats.get('stonePlinth'), 0, 0.05, 0);
  // 4 steel corner posts + side wooden railing
  for (const sx of [-1.55, 1.55]) {
    for (const sz of [-1.35, 1.35]) {
      addCyl(THREE, g, 0.045, 0.045, 2.5, 8, iron, sx, 1.3, sz);
    }
    addBox(THREE, g, 0.06, 0.65, 2.7, blue, sx, 0.65, 0);
  }
  addBox(THREE, g, 3.1, 0.65, 0.06, blue, 0, 0.65, -1.35);
  // Pitched corrugated steel roof
  for (const dir of [-1, 1]) {
    const sl = addBox(THREE, g, 3.9, 0.08, 1.85, roof, 0, 2.66, dir * 0.82);
    sl.rotation.x = dir * 0.24;
  }
  // Center domino table & two side benches
  addBox(THREE, g, 1.65, 0.07, 0.88, wood, 0, 0.78, 0);
  addBox(THREE, g, 0.1, 0.72, 0.68, iron, -0.58, 0.4, 0);
  addBox(THREE, g, 0.1, 0.72, 0.68, iron, 0.58, 0.4, 0);
  for (const bz of [-0.88, 0.88]) {
    addBox(THREE, g, 1.65, 0.05, 0.34, mats.get('benchWood'), 0, 0.48, bz);
    addBox(THREE, g, 0.08, 0.44, 0.26, iron, -0.62, 0.24, bz);
    addBox(THREE, g, 0.08, 0.44, 0.26, iron, 0.62, 0.24, bz);
  }
  addContactShadow(THREE, g, mats, 4.2, 3.8);
  return g;
}

/**
 * Broadcast News & Podcast Anchor Desk with curved walnut fascia, glass top,
 * boom microphones, studio monitors & soft LED accent bar.
 */
export function createBroadcastDesk(THREE, mats) {
  const g = new THREE.Group();
  g.name = 'broadcast-anchor-desk';
  const walnut = mats.get('woodWalnut');
  const darkMetal = mats.get('windowFrameDark');
  const steel = mats.get('brushedSteel');
  const glass = mats.get('clearGlass');
  const ledCyan = mats.get('studioLedCyan');

  // Curved stepped broadcast riser + central desk body
  addBox(THREE, g, 4.2, 0.14, 2.3, mats.get('studioDarkFloor'), 0, 0.07, 0);
  addBox(THREE, g, 4.24, 0.035, 2.34, ledCyan, 0, 0.025, 0, false);

  // Main angled 3-segment desk shell
  addBox(THREE, g, 2.0, 0.82, 0.86, darkMetal, 0, 0.55, 0);
  addBox(THREE, g, 1.88, 0.68, 0.06, walnut, 0, 0.54, 0.45);
  addBox(THREE, g, 1.94, 0.045, 0.05, ledCyan, 0, 0.9, 0.46, false);
  for (const dir of [-1, 1]) {
    const wing = new THREE.Group();
    wing.position.set(dir * 1.38, 0, -0.18);
    wing.rotation.y = -dir * 0.36;
    addBox(THREE, wing, 1.05, 0.82, 0.82, darkMetal, 0, 0.55, 0);
    addBox(THREE, wing, 0.96, 0.68, 0.06, walnut, 0, 0.54, 0.43);
    addBox(THREE, wing, 1.02, 0.045, 0.05, ledCyan, 0, 0.9, 0.44, false);
    addBox(THREE, wing, 1.12, 0.04, 0.92, glass, 0, 0.98, 0.02, false);
    g.add(wing);
  }
  addBox(THREE, g, 2.1, 0.045, 0.96, glass, 0, 0.98, 0.02, false);

  // Dual broadcast condenser microphones on articulated boom arms + shock mounts + pop filters + script tablet
  for (const mx of [-0.52, 0.52]) {
    addCyl(THREE, g, 0.045, 0.055, 0.04, 10, steel, mx, 1.02, -0.22, false);
    const arm1 = addCyl(THREE, g, 0.012, 0.012, 0.42, 6, darkMetal, mx, 1.2, -0.16, false);
    arm1.rotation.x = 0.25;
    const shock = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.008, 6, 14), steel);
    shock.position.set(mx, 1.37, -0.03);
    g.add(shock);
    const mic = addCyl(THREE, g, 0.03, 0.026, 0.14, 10, mats.get('castIron'), mx, 1.38, -0.02, false);
    mic.rotation.x = 0.85;
    // Circular studio mesh pop filter in front of condenser capsule
    const pop = addCyl(THREE, g, 0.065, 0.065, 0.01, 14, darkMetal, mx, 1.36, -0.11, false);
    pop.rotation.x = Math.PI * 0.5;
  }
  addBox(THREE, g, 0.34, 0.02, 0.24, mats.get('paperCream'), 0, 1.01, 0.08, false);
  // Subtle red ON-AIR tally bar embedded in front desk lip
  addBox(THREE, g, 0.44, 0.032, 0.04, mats.get('taillightRed'), 0, 0.9, 0.47, false);

  // Two ergonomic dark-leather swivel broadcast anchor chairs behind desk
  const chairMat = mats.get('castIron');
  for (const cx of [-0.72, 0.72]) {
    const ch = new THREE.Group();
    ch.position.set(cx, 0.14, -0.78);
    ch.rotation.y = cx < 0 ? 0.16 : -0.16;
    // 5-star steel caster base + pneumatic gas cylinder
    for (let s = 0; s < 5; s++) {
      const a = (s / 5) * Math.PI * 2;
      const leg = addBox(THREE, ch, 0.035, 0.035, 0.32, steel, Math.sin(a) * 0.16, 0.05, Math.cos(a) * 0.16, false);
      leg.rotation.y = a;
    }
    addCyl(THREE, ch, 0.028, 0.034, 0.4, 8, steel, 0, 0.25, 0);
    // Cushioned contoured seat, backrest & armrests
    addBox(THREE, ch, 0.52, 0.08, 0.5, chairMat, 0, 0.48, 0);
    const back = addBox(THREE, ch, 0.48, 0.62, 0.08, chairMat, 0, 0.82, -0.22);
    back.rotation.x = -0.12;
    addBox(THREE, ch, 0.3, 0.14, 0.07, chairMat, 0, 1.18, -0.26, false);
    for (const ax of [-0.26, 0.26]) {
      addBox(THREE, ch, 0.045, 0.2, 0.045, steel, ax, 0.58, 0.02, false);
      addBox(THREE, ch, 0.06, 0.035, 0.32, chairMat, ax, 0.68, 0.04, false);
    }
    g.add(ch);
  }

  // Angled studio confidence floor monitor wedge in front of anchor riser
  const monWedge = addBox(THREE, g, 0.82, 0.12, 0.46, darkMetal, 0, 0.12, 1.48);
  monWedge.rotation.x = -0.45;
  const monGlow = addBox(THREE, g, 0.72, 0.02, 0.38, mats.get('studioBackdropScreen'), 0, 0.175, 1.45, false);
  monGlow.rotation.x = -0.45;

  addContactShadow(THREE, g, mats, 4.7, 2.9, 0.015);
  return g;
}

/**
 * Overhead Aluminum Broadcast Lighting Truss with Studio Fresnel Lights & Softboxes.
 */
export function createStudioLightTruss(THREE, mats, width = 8.4) {
  const g = new THREE.Group();
  g.name = 'studio-light-truss';
  const steel = mats.get('brushedSteel');
  const dark = mats.get('windowFrameDark');
  const bulb = mats.get('lampBulbCool');

  for (const dy of [-0.14, 0.14]) {
    for (const dz of [-0.14, 0.14]) {
      addBox(THREE, g, width, 0.035, 0.035, steel, 0, dy, dz, false);
    }
  }
  for (let x = -width * 0.48; x <= width * 0.48; x += 0.65) {
    addBox(THREE, g, 0.025, 0.28, 0.025, steel, x, 0, 0.14, false);
    addBox(THREE, g, 0.025, 0.28, 0.025, steel, x, 0, -0.14, false);
  }
  for (const lx of [-width * 0.34, 0, width * 0.34]) {
    addBox(THREE, g, 0.54, 0.36, 0.26, dark, lx, -0.36, 0.08, false);
    addBox(THREE, g, 0.46, 0.28, 0.04, bulb, lx, -0.36, 0.22, false);
  }
  return g;
}

/**
 * Historic Railway Station Platform Canopy (Навес вокзального перрона) with riveted iron columns,
 * open steel roof trusses, longitudinal purlins, rainwater downspouts, suspended industrial lamps,
 * Roman-numeral clock & enamel platform sign.
 */
export function createTrainCanopy(THREE, mats, length = 36) {
  const g = new THREE.Group();
  g.name = 'train-station-canopy';
  const iron = mats.get('castIron');
  const rust = mats.get('rustMetal');
  const roof = mats.get('roofSlate');
  const bulb = mats.get('lampBulbWarm');
  const steel = mats.get('brushedSteel');

  const cols = Math.max(5, Math.round(length / 6.8));
  for (let i = 0; i < cols; i++) {
    const cz = -length * 0.45 + (i / (cols - 1)) * (length * 0.9);
    // Cast-iron fluted platform pillar with octagonal plinth, collar rings & rainwater drainpipe
    addCyl(THREE, g, 0.24, 0.3, 0.58, 8, iron, 0, 0.29, cz);
    addCyl(THREE, g, 0.115, 0.145, 4.12, 10, iron, 0, 2.56, cz);
    addCyl(THREE, g, 0.19, 0.19, 0.14, 10, rust, 0, 3.85, cz, false);
    addCyl(THREE, g, 0.045, 0.045, 4.2, 6, steel, 0.16, 2.2, cz, false);
    const colShadow = addContactShadow(THREE, g, mats, 1.15, 1.15, 0.015);
    colShadow.position.z = cz;

    // Riveted steel lattice cross-truss ribs supporting both gullwing roof overhangs (eliminates flat box underside!)
    for (const side of [-1, 1]) {
      const lowerChord = addBox(THREE, g, 2.65, 0.09, 0.09, iron, side * 1.28, 4.35, cz);
      lowerChord.rotation.z = -side * 0.04;
      const diag = addBox(THREE, g, 1.95, 0.085, 0.085, iron, side * 0.88, 4.02, cz);
      diag.rotation.z = side * 0.46;
      const webStrut = addBox(THREE, g, 0.06, 0.54, 0.06, iron, side * 1.65, 4.46, cz, false);
      webStrut.rotation.z = -side * 0.38;
      // Decorative cast-iron spandrel ring inside truss triangle
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.022, 6, 12), iron);
      ring.position.set(side * 0.68, 4.18, cz);
      g.add(ring);
    }

    // Suspended vintage enameled industrial pendant luminaire between pillars
    if (i < cols - 1) {
      const lz = cz + (length * 0.9) / (cols - 1) * 0.5;
      addCyl(THREE, g, 0.018, 0.018, 0.52, 6, iron, 0, 4.22, lz, false);
      addCyl(THREE, g, 0.12, 0.32, 0.14, 12, iron, 0, 3.98, lz, false);
      addCyl(THREE, g, 0.18, 0.14, 0.14, 10, bulb, 0, 3.88, lz, false);
    }
  }

  // Longitudinal steel purlins + central drainage trough + riveted fascia valence
  for (const px of [-2.35, -1.35, 1.35, 2.35]) {
    addBox(THREE, g, 0.08, 0.12, length, iron, px, 4.48 + Math.abs(px) * 0.09, 0, false);
  }
  for (const dir of [-1, 1]) {
    const wing = addBox(THREE, g, 2.95, 0.11, length, roof, dir * 1.42, 4.68, 0);
    wing.rotation.z = -dir * 0.13;
    // Serrated decorative eaves fascia valence & gutter channel
    addBox(THREE, g, 0.08, 0.24, length, rust, dir * 2.86, 4.84, 0, false);
  }
  addBox(THREE, g, 0.42, 0.28, length, iron, 0, 4.44, 0);

  // Double-sided hanging station clock with authentic upright Roman-numeral dial faces
  addCyl(THREE, g, 0.022, 0.022, 0.56, 6, iron, 0, 4.16, -2.5, false);
  const clockFrame = addCyl(THREE, g, 0.48, 0.48, 0.18, 20, iron, 0, 3.62, -2.5, false);
  clockFrame.rotation.x = Math.PI * 0.5;
  const dialMat = mats.get('stationClockDial');
  const dialGeo = new THREE.CircleGeometry(0.42, 24);
  const frontDial = new THREE.Mesh(dialGeo, dialMat);
  frontDial.position.set(0, 3.62, -2.405);
  g.add(frontDial);
  const backDial = new THREE.Mesh(dialGeo, dialMat);
  backDial.position.set(0, 3.62, -2.595);
  backDial.rotation.y = Math.PI;
  g.add(backDial);

  // Hanging blue-and-white enamel platform signboard ("ПУТЬ 1 · ПЕРРОН")
  for (const rx of [-0.74, 0.74]) {
    addCyl(THREE, g, 0.016, 0.016, 0.68, 6, iron, rx, 4.06, -7.8, false);
  }
  addBox(THREE, g, 1.96, 0.5, 0.06, iron, 0, 3.6, -7.8, false);
  addBox(THREE, g, 1.88, 0.44, 0.075, mats.get('enamelPlatformSign'), 0, 3.6, -7.8, false);
  return g;
}

/**
 * Classic Long-Distance Russian/Soviet Passenger Railcar (Пассажирский вагон) grounded on rails,
 * with detailed bogies & coil suspension springs, weathered rust/grime skirt streaks,
 * recessed curtained compartment windows, boarding doors & grab-rails, roof HVAC/vent cowls,
 * end rubber gangway bellows & Moscow-Leningrad route plaque.
 */
export function createPassengerRailcar(THREE, mats, length = 22.5) {
  const g = new THREE.Group();
  g.name = 'passenger-railcar';
  const body = mats.get('trainCarGreen');
  const roof = mats.get('roofSlate');
  const iron = mats.get('castIron');
  const rust = mats.get('rustMetal');
  const steel = mats.get('brushedSteel');
  const cream = mats.get('limestoneTrim');
  const winWarm = mats.get('windowGlassWarm');
  const winDark = mats.get('windowGlassDark');
  const darkInt = mats.get('darkInterior');
  const curtain = mats.get('interiorCurtain');
  const rustStreak = mats.get('rustStreak');
  const grimeMat = mats.get('wallGrime');

  // Weathered underframe, air-brake reservoirs, battery crates & detailed coil-spring bogies
  addBox(THREE, g, 2.75, 0.38, length - 0.8, iron, 0, 1.02, 0);
  addBox(THREE, g, 2.25, 0.44, 4.8, rust, 0, 0.74, 0);
  const airTank = addCyl(THREE, g, 0.22, 0.22, 2.4, 10, iron, -0.85, 0.72, 3.6, false);
  airTank.rotation.x = Math.PI * 0.5;
  for (const bz of [-length * 0.34, length * 0.34]) {
    addBox(THREE, g, 2.2, 0.42, 3.3, iron, 0, 0.72, bz);
    for (const side of [-1, 1]) {
      // Bogie side frames & helical spring housings
      addBox(THREE, g, 0.14, 0.34, 3.1, rust, side * 1.08, 0.68, bz, false);
      addCyl(THREE, g, 0.11, 0.11, 0.38, 8, iron, side * 1.08, 0.68, bz, false);
    }
    for (const wz of [-1.06, 1.06]) {
      for (const wx of [-0.78, 0.78]) {
        const wheel = addCyl(THREE, g, 0.44, 0.44, 0.14, 16, steel, wx, 0.62, bz + wz);
        wheel.rotation.z = Math.PI * 0.5;
        // Axle bearing journal box
        addBox(THREE, g, 0.22, 0.22, 0.24, rust, Math.sign(wx) * 1.04, 0.62, bz + wz, false);
      }
    }
  }

  // Main passenger carriage hull + yellow/cream waist stripe + corrugated lower steel flutes
  addBox(THREE, g, 3.04, 2.48, length, body, 0, 2.45, 0);
  addBox(THREE, g, 3.09, 0.14, length + 0.04, cream, 0, 1.98, 0, false);
  addBox(THREE, g, 3.09, 0.06, length + 0.04, mats.get('sovietRed'), 0, 1.88, 0, false);
  for (const ry of [1.34, 1.5, 1.66]) {
    addBox(THREE, g, 3.08, 0.032, length - 0.2, iron, 0, ry, 0, false);
  }
  // Brake-dust lower grime & roof-drip rust streaks on both carriage flanks (kills sterile toy plastic look!)
  for (const side of [-1, 1]) {
    const skirtGrime = new THREE.Mesh(new THREE.PlaneGeometry(length - 0.6, 0.85), grimeMat);
    skirtGrime.rotation.y = side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
    skirtGrime.position.set(side * 1.545, 1.62, 0);
    skirtGrime.renderOrder = 2;
    g.add(skirtGrime);
    for (const rz of [-length * 0.3, 0, length * 0.3]) {
      const rs = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.25), rustStreak);
      rs.rotation.y = side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
      rs.position.set(side * 1.546, 3.08, rz);
      rs.renderOrder = 2;
      g.add(rs);
    }
  }

  // Arched steel roof + rain drip rails + row of 7 ventilation cowls + end AC shroud
  const roofCyl = addCyl(THREE, g, 1.54, 1.54, length, 16, roof, 0, 3.68, 0);
  roofCyl.scale.set(1.0, 1.0, 0.34);
  roofCyl.rotation.x = Math.PI * 0.5;
  for (const side of [-1, 1]) {
    addBox(THREE, g, 0.07, 0.07, length, rust, side * 1.53, 3.68, 0, false);
  }
  addBox(THREE, g, 1.72, 0.28, 2.2, rust, 0, 4.18, -length * 0.35, false);
  for (let v = 0; v < 7; v++) {
    const vz = -length * 0.34 + (v / 6) * (length * 0.72);
    addCyl(THREE, g, 0.24, 0.18, 0.18, 10, iron, 0, 4.24, vz, false);
  }

  // Recessed compartment windows with dark depth pocket, folded curtains & aluminum transom bar
  const winCount = 9;
  for (let i = 0; i < winCount; i++) {
    const wz = -length * 0.36 + (i / (winCount - 1)) * (length * 0.72);
    const isLit = i === 2 || i === 6;
    for (const side of [-1, 1]) {
      addBox(THREE, g, 0.055, 0.98, 1.26, steel, side * 1.525, 2.66, wz, false);
      addBox(THREE, g, 0.04, 0.86, 1.14, darkInt, side * 1.535, 2.66, wz, false);
      if (i % 2 === 0) {
        addBox(THREE, g, 0.035, 0.82, 0.24, curtain, side * 1.542, 2.66, wz - 0.42, false);
        addBox(THREE, g, 0.035, 0.82, 0.24, curtain, side * 1.542, 2.66, wz + 0.42, false);
      }
      addBox(THREE, g, 0.03, 0.84, 1.12, isLit ? winWarm : winDark, side * 1.552, 2.66, wz, false);
      addBox(THREE, g, 0.05, 0.048, 1.18, steel, side * 1.566, 2.88, wz, false);
    }
  }

  // Boarding vestibule doors + stainless grab-rails + stepped boarding treads at both ends
  for (const ez of [-length * 0.455, length * 0.455]) {
    for (const side of [-1, 1]) {
      addBox(THREE, g, 0.05, 2.02, 0.82, iron, side * 1.53, 2.26, ez, false);
      addBox(THREE, g, 0.04, 0.64, 0.44, winDark, side * 1.545, 2.68, ez, false);
      addCyl(THREE, g, 0.018, 0.018, 1.25, 6, steel, side * 1.59, 2.1, ez - 0.48, false);
      addCyl(THREE, g, 0.018, 0.018, 1.25, 6, steel, side * 1.59, 2.1, ez + 0.48, false);
      addBox(THREE, g, 0.24, 0.05, 0.86, iron, side * 1.48, 0.94, ez, false);
      addBox(THREE, g, 0.22, 0.045, 0.84, rust, side * 1.54, 0.66, ez, false);
    }
  }

  for (const side of [-1, 1]) {
    addBox(THREE, g, 0.04, 0.34, 1.46, mats.get('trainRouteBoard'), side * 1.55, 1.84, 0, false);
  }

  // End accordion rubber gangway bellows + twin steel buffers & coupler
  for (const endDir of [-1, 1]) {
    const ez = endDir * (length * 0.5 + 0.26);
    addBox(THREE, g, 1.32, 2.18, 0.52, iron, 0, 2.38, ez);
    for (const bx of [-0.88, 0.88]) {
      const buf = addCyl(THREE, g, 0.16, 0.12, 0.44, 10, iron, bx, 1.04, ez + endDir * 0.1, false);
      buf.rotation.x = Math.PI * 0.5;
    }
  }
  return g;
}

/**
 * Granite River Embankment Balustrade & Parapet Wall (Гранитная набережная в стиле Петербурга/Москвы)
 * with pink-grey granite piers, sculpted ball finials, wrought-iron spear pickets & scrollwork.
 */
export function createEmbankmentBalustrade(THREE, mats, length = 8.0) {
  const g = new THREE.Group();
  g.name = 'embankment-balustrade';
  const granite = mats.get('granitePink');
  const coping = mats.get('graniteParapet');
  const iron = mats.get('castIron');
  const brass = mats.get('brass');

  // Heavy lower pink granite curb + bevelled stone plinth + end pedestals with ball finials
  addBox(THREE, g, 0.62, 0.28, length, granite, 0, 0.14, 0);
  addBox(THREE, g, 0.56, 0.14, length, coping, 0, 1.04, 0);
  for (const ez of [-length * 0.5, length * 0.5]) {
    addBox(THREE, g, 0.82, 1.28, 0.82, granite, 0, 0.64, ez);
    addBox(THREE, g, 0.92, 0.14, 0.92, coping, 0, 1.32, ez, false);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), granite);
    orb.position.set(0, 1.54, ez);
    orb.castShadow = true;
    g.add(orb);
  }
  // Ornate wrought-iron fence balusters with spear tips, decorative cross-rings & central bronze wreath
  const posts = Math.max(10, Math.floor(length / 0.28));
  for (let i = 1; i < posts; i++) {
    const pz = -length * 0.5 + (i / posts) * length;
    addBox(THREE, g, 0.036, 0.72, 0.036, iron, 0, 0.62, pz, false);
    if (i % 3 === 0) {
      const r = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.015, 6, 10), iron);
      r.rotation.y = Math.PI * 0.5;
      r.position.set(0, 0.88, pz);
      g.add(r);
    }
  }
  addBox(THREE, g, 0.065, 0.045, length - 0.8, iron, 0, 0.86, 0, false);
  addBox(THREE, g, 0.065, 0.045, length - 0.8, iron, 0, 0.34, 0, false);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.024, 8, 18), brass);
  ring.rotation.y = Math.PI * 0.5;
  ring.position.set(0, 0.6, 0);
  g.add(ring);
  return g;
}

/**
 * Weathered Lakeside Wooden Pier (Деревянный пирс) on driven timber pilings with mooring bollards.
 */
export function createWoodenPier(THREE, mats, length = 12.0, width = 3.2) {
  const g = new THREE.Group();
  g.name = 'lakeside-wooden-pier';
  const plank = mats.get('woodWeathered');
  const bark = mats.get('darkBark');
  const iron = mats.get('castIron');

  // Driven timber pilings descending below lake surface
  const rows = Math.max(4, Math.round(length / 2.6));
  for (let r = 0; r < rows; r++) {
    const pz = -length * 0.45 + (r / (rows - 1)) * (length * 0.9);
    for (const px of [-width * 0.44, width * 0.44]) {
      addCyl(THREE, g, 0.13, 0.15, 2.8, 8, bark, px, -0.55, pz);
    }
    addBox(THREE, g, width + 0.1, 0.16, 0.18, bark, 0, -0.1, pz);
  }
  // Longitudinal deck stringers + weathered cross planks
  for (const sx of [-width * 0.38, 0, width * 0.38]) {
    addBox(THREE, g, 0.14, 0.16, length, bark, sx, -0.02, 0);
  }
  const plankCount = Math.round(length / 0.26);
  for (let i = 0; i < plankCount; i++) {
    const pz = -length * 0.49 + (i / (plankCount - 1)) * (length * 0.98);
    addBox(THREE, g, width, 0.06, 0.22, plank, 0, 0.08, pz);
  }
  // End mooring bollards
  for (const px of [-width * 0.4, width * 0.4]) {
    addCyl(THREE, g, 0.1, 0.12, 0.42, 10, iron, px, 0.3, -length * 0.45);
  }
  return g;
}

/**
 * Tiered Classical Limestone & Marble Plaza Fountain (Классический городской фонтан).
 */
export function createStoneFountain(THREE, mats) {
  const g = new THREE.Group();
  g.name = 'classical-stone-fountain';
  const granite = mats.get('graniteParapet');
  const stone = mats.get('stonePlinth');
  const trim = mats.get('limestoneTrim');
  const waterMat = mats.get('lakeWater');
  const brass = mats.get('brass');

  // Stepped circular granite plinth + carved hollow outer basin wall (ring torus rim so water shows clearly!)
  addCyl(THREE, g, 3.18, 3.38, 0.22, 24, granite, 0, 0.11, 0);
  addCyl(THREE, g, 2.82, 2.94, 0.56, 24, stone, 0, 0.48, 0);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(2.74, 0.16, 10, 28), trim);
  rim.rotation.x = Math.PI * 0.5;
  rim.position.y = 0.84;
  rim.castShadow = true;
  rim.receiveShadow = true;
  g.add(rim);

  // Shimmering deep blue-teal water surface sitting visibly inside the carved basin rim
  const water = addCyl(THREE, g, 2.58, 2.58, 0.06, 24, waterMat, 0, 0.82, 0, false);
  water.name = 'fountain-water';

  // Sculpted central pedestal + 2 stepped bowls with water pools + bronze finial
  addCyl(THREE, g, 0.42, 0.68, 1.58, 16, granite, 0, 1.32, 0);
  addCyl(THREE, g, 1.42, 0.56, 0.28, 20, stone, 0, 2.08, 0);
  addCyl(THREE, g, 1.24, 1.24, 0.04, 18, waterMat, 0, 2.22, 0, false);
  addCyl(THREE, g, 0.24, 0.34, 0.84, 14, granite, 0, 2.6, 0);
  addCyl(THREE, g, 0.72, 0.3, 0.2, 16, stone, 0, 3.06, 0);
  addCyl(THREE, g, 0.58, 0.58, 0.04, 14, waterMat, 0, 3.16, 0, false);
  addCyl(THREE, g, 0.08, 0.12, 0.36, 10, brass, 0, 3.34, 0, false);

  // Subtle translucent water-jet arcs spilling from top nozzle & upper bowl
  const jetMat = new THREE.MeshStandardMaterial({
    color: 0xdaf0ff,
    roughness: 0.12,
    metalness: 0.1,
    transparent: true,
    opacity: 0.52,
  });
  jetMat.userData.__sceneLocalMaterial = true;
  const jet = addCyl(THREE, g, 0.045, 0.09, 0.62, 8, jetMat, 0, 3.78, 0, false);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const arc = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.022, 6, 12, Math.PI * 0.72), jetMat);
    arc.position.set(Math.cos(a) * 0.45, 3.45, Math.sin(a) * 0.45);
    arc.rotation.y = -a;
    arc.rotation.z = 0.2;
    g.add(arc);
  }
  void jet;

  addContactShadow(THREE, g, mats, 7.2, 7.2, 0.014);
  return { group: g, water };
}

/**
 * Grand Library Oak Reading Table with brass green-glass reading lamps & open folios.
 */
export function createReadingTable(THREE, mats) {
  const g = new THREE.Group();
  g.name = 'library-reading-table';
  const walnut = mats.get('woodWalnut');
  const brass = mats.get('brass');
  const shade = mats.get('bankerShade');
  const paper = mats.get('paperCream');

  // Heavy oak tabletop & carved trestle legs
  addBox(THREE, g, 3.2, 0.07, 1.25, walnut, 0, 0.78, 0);
  addBox(THREE, g, 2.9, 0.09, 0.96, mats.get('boiserie'), 0, 0.71, 0);
  for (const sx of [-1.22, 1.22]) {
    addBox(THREE, g, 0.16, 0.72, 0.92, walnut, sx, 0.36, 0);
    addBox(THREE, g, 0.22, 0.08, 1.06, walnut, sx, 0.04, 0);
  }
  addBox(THREE, g, 2.4, 0.09, 0.12, walnut, 0, 0.24, 0);

  // Twin green-glass banker reading lamps + open cream folios
  for (const lx of [-0.72, 0.72]) {
    addCyl(THREE, g, 0.08, 0.095, 0.035, 12, brass, lx, 0.835, 0);
    addCyl(THREE, g, 0.016, 0.02, 0.34, 8, brass, lx, 1.02, 0);
    const sh = addCyl(THREE, g, 0.072, 0.072, 0.26, 12, shade, lx, 1.21, 0, false);
    sh.rotation.z = Math.PI * 0.5;
    addBox(THREE, g, 0.36, 0.02, 0.26, paper, lx, 0.825, 0.34, false);
  }
  addContactShadow(THREE, g, mats, 3.6, 1.65, 0.02);
  return g;
}

/**
 * Carved Classical Stone Pedestal Urn Planter (replaces boxy concrete planters on historic streets & plazas).
 */
export function createStoneUrnPlanter(THREE, mats) {
  const g = new THREE.Group();
  g.name = 'stone-urn-planter';
  const granite = mats.get('graniteParapet');
  const trim = mats.get('limestoneTrim');
  const soil = mats.get('darkBark');

  // Square plinth + fluted stone pedestal + sculpted chalice urn bowl
  addBox(THREE, g, 0.86, 0.16, 0.86, granite, 0, 0.08, 0);
  addBox(THREE, g, 0.68, 0.42, 0.68, trim, 0, 0.37, 0);
  addCyl(THREE, g, 0.24, 0.32, 0.16, 14, granite, 0, 0.64, 0);
  addCyl(THREE, g, 0.52, 0.24, 0.38, 16, trim, 0, 0.9, 0);
  const lip = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.065, 8, 18), granite);
  lip.rotation.x = Math.PI * 0.5;
  lip.position.y = 1.1;
  g.add(lip);
  addCyl(THREE, g, 0.44, 0.44, 0.06, 14, soil, 0, 1.07, 0, false);

  // Ornamental greenery & subtle blossoms rising from urn
  const shrub = new THREE.Mesh(new THREE.DodecahedronGeometry(0.36, 1), mats.get('leatherGreen'));
  shrub.scale.set(1.15, 0.82, 1.15);
  shrub.position.y = 1.24;
  shrub.castShadow = true;
  g.add(shrub);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const fl = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 6), i % 2 ? mats.get('flowerYellow') : mats.get('sovietRed'));
    fl.position.set(Math.cos(a) * 0.28, 1.26 + (i % 2) * 0.08, Math.sin(a) * 0.28);
    g.add(fl);
  }
  addContactShadow(THREE, g, mats, 1.35, 1.35);
  return g;
}

/**
 * European Wrought-Iron Sidewalk Bistro Café Table Set (table + 2 chairs + optional canvas umbrella).
 */
export function createCafeTableSet(THREE, mats, { umbrella = true, cream = false } = {}) {
  const g = new THREE.Group();
  g.name = 'cafe-table-set';
  const iron = mats.get('castIron');
  const marble = mats.get('marbleMantel');
  const wood = mats.get('benchWood');

  // Pedestal bistro table with marble top & coffee cups
  addCyl(THREE, g, 0.26, 0.3, 0.05, 12, iron, 0, 0.025, 0);
  addCyl(THREE, g, 0.035, 0.045, 0.72, 10, iron, 0, 0.38, 0);
  addCyl(THREE, g, 0.46, 0.46, 0.04, 16, marble, 0, 0.75, 0);
  addCyl(THREE, g, 0.042, 0.034, 0.07, 8, mats.get('paperCream'), -0.15, 0.805, 0.1, false);
  addCyl(THREE, g, 0.042, 0.034, 0.07, 8, mats.get('paperCream'), 0.16, 0.805, -0.08, false);

  // Two wrought-iron bistro chairs facing the table
  for (const side of [-1, 1]) {
    const ch = new THREE.Group();
    ch.position.set(side * 0.76, 0, 0);
    ch.rotation.y = side > 0 ? -Math.PI * 0.5 + 0.15 : Math.PI * 0.5 - 0.12;
    for (const lx of [-0.18, 0.18]) {
      for (const lz of [-0.18, 0.18]) {
        addCyl(THREE, ch, 0.015, 0.015, 0.45, 6, iron, lx, 0.225, lz, false);
      }
    }
    addCyl(THREE, ch, 0.22, 0.22, 0.035, 12, wood, 0, 0.46, 0);
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.016, 6, 14, Math.PI), iron);
    hoop.position.set(0, 0.68, -0.19);
    ch.add(hoop);
    addBox(THREE, ch, 0.36, 0.04, 0.025, iron, 0, 0.68, -0.19, false);
    g.add(ch);
  }

  // Optional classic octagonal café canvas umbrella
  if (umbrella) {
    addCyl(THREE, g, 0.024, 0.028, 2.38, 8, wood, 0, 1.2, 0);
    const canopy = new THREE.Mesh(
      new THREE.ConeGeometry(1.38, 0.44, 8, 1, true),
      mats.get(cream ? 'cafeUmbrellaCream' : 'cafeUmbrella')
    );
    canopy.position.y = 2.24;
    canopy.castShadow = true;
    canopy.receiveShadow = true;
    g.add(canopy);
    addCyl(THREE, g, 0.02, 0.05, 0.12, 8, mats.get('brass'), 0, 2.5, 0, false);
  }
  addContactShadow(THREE, g, mats, 2.2, 1.5);
  return g;
}

/**
 * Vintage Soviet Wooden Roofed Notice Board (Доска объявлений) with pinned paper flyers.
 */
export function createSovietNoticeBoard(THREE, mats) {
  const g = new THREE.Group();
  g.name = 'soviet-notice-board';
  const wood = mats.get('woodWalnut');
  const iron = mats.get('castIron');

  for (const sx of [-0.88, 0.88]) {
    addBox(THREE, g, 0.1, 2.28, 0.1, iron, sx, 1.14, 0);
  }
  addBox(THREE, g, 1.88, 1.18, 0.09, wood, 0, 1.52, 0);
  addBox(THREE, g, 1.72, 1.04, 0.03, mats.get('sovietNoticeBoard'), 0, 1.52, 0.055, false);
  const roof = addBox(THREE, g, 2.08, 0.07, 0.58, mats.get('roofGreenMetal'), 0, 2.24, 0.06);
  roof.rotation.x = 0.22;
  addContactShadow(THREE, g, mats, 2.2, 0.85);
  return g;
}

/**
 * 1970s Turned-Wood & Brass Standing Floor Lamp (Торшер) with warm glowing fabric shade.
 */
export function createFloorLamp(THREE, mats, { withLight = true } = {}) {
  const g = new THREE.Group();
  g.name = 'standing-floor-lamp';
  const wood = mats.get('woodWalnut');
  const brass = mats.get('brass');
  const shadeMat = mats.get('lampBulbWarm');

  addCyl(THREE, g, 0.16, 0.21, 0.045, 16, wood, 0, 0.022, 0);
  addCyl(THREE, g, 0.028, 0.036, 1.38, 10, wood, 0, 0.72, 0);
  addCyl(THREE, g, 0.036, 0.036, 0.06, 10, brass, 0, 1.4, 0, false);
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.27, 0.36, 18, 1, true), shadeMat);
  shade.position.y = 1.56;
  shade.castShadow = true;
  g.add(shade);
  const rimTop = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.012, 6, 18), brass);
  rimTop.rotation.x = Math.PI * 0.5;
  rimTop.position.y = 1.74;
  g.add(rimTop);
  const rimBot = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.012, 6, 18), brass);
  rimBot.rotation.x = Math.PI * 0.5;
  rimBot.position.y = 1.38;
  g.add(rimBot);

  if (withLight) {
    const pt = new THREE.PointLight(0xffcf88, 1.65, 6.2, 1.7);
    pt.position.set(0, 1.54, 0);
    g.add(pt);
  }
  addContactShadow(THREE, g, mats, 0.72, 0.72, 0.02);
  return g;
}

/**
 * Oak & Brass Rolling Mezzanine Library Ladder (leaning at natural climbing rake).
 */
export function createLibraryLadder(THREE, mats, height = 4.2) {
  const g = new THREE.Group();
  g.name = 'library-rolling-ladder';
  const oak = mats.get('woodWalnut');
  const brass = mats.get('brass');

  const railGroup = new THREE.Group();
  railGroup.rotation.x = -0.18;
  for (const sx of [-0.22, 0.22]) {
    addBox(THREE, railGroup, 0.045, height, 0.07, oak, sx, height * 0.5, 0);
    // Top brass rolling hooks
    const hook = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.014, 6, 12, Math.PI * 1.25), brass);
    hook.rotation.y = Math.PI * 0.5;
    hook.position.set(sx, height + 0.04, -0.04);
    railGroup.add(hook);
  }
  const rungs = Math.max(8, Math.floor(height / 0.34));
  for (let i = 1; i < rungs; i++) {
    const ry = (i / rungs) * (height - 0.2);
    addBox(THREE, railGroup, 0.44, 0.032, 0.085, oak, 0, ry, 0, false);
  }
  g.add(railGroup);
  return g;
}

/**
 * Handcrafted Weathered Wooden Rowboat (Деревянная лодка) with thwarts, oars & mooring rope.
 */
export function createWoodenRowboat(THREE, mats) {
  const g = new THREE.Group();
  g.name = 'wooden-rowboat';
  const hullMat = mats.get('woodWeathered');
  const trimMat = mats.get('woodPlank');
  const iron = mats.get('castIron');

  // Sculpted pointed boat plan-profile extruded vertically as hull shell
  const hullShape = new THREE.Shape();
  hullShape.moveTo(0, 1.85);
  hullShape.quadraticCurveTo(0.76, 0.9, 0.72, -0.4);
  hullShape.quadraticCurveTo(0.64, -1.45, 0.42, -1.78);
  hullShape.lineTo(-0.42, -1.78);
  hullShape.quadraticCurveTo(-0.64, -1.45, -0.72, -0.4);
  hullShape.quadraticCurveTo(-0.76, 0.9, 0, 1.85);

  const outerGeo = new THREE.ExtrudeGeometry(hullShape, {
    depth: 0.46,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.05,
    bevelSegments: 2,
  });
  outerGeo.rotateX(Math.PI * 0.5);
  const hull = new THREE.Mesh(outerGeo, hullMat);
  hull.position.y = 0.24;
  hull.castShadow = true;
  hull.receiveShadow = true;
  g.add(hull);

  // Dark inner floor bilge + 3 wooden cross-thwart benches
  addBox(THREE, g, 0.92, 0.06, 2.35, mats.get('darkBark'), 0, 0.04, -0.15, false);
  for (const bz of [-1.25, -0.15, 0.85]) {
    const bw = bz > 0.5 ? 0.94 : bz < -1 ? 0.98 : 1.32;
    addBox(THREE, g, bw, 0.045, 0.28, trimMat, 0, 0.26, bz);
  }
  // Wooden oars resting diagonally across thwarts
  for (const [ox, rot] of [[-0.22, 0.08], [0.18, -0.09]]) {
    const shaft = addCyl(THREE, g, 0.02, 0.022, 2.35, 8, trimMat, ox, 0.31, -0.1);
    shaft.rotation.set(Math.PI * 0.5, 0, rot);
    const blade = addBox(THREE, g, 0.14, 0.022, 0.58, trimMat, ox + rot * 1.1, 0.31, -1.12);
    blade.rotation.y = rot;
  }
  // Bow iron mooring ring
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.012, 6, 12), iron);
  ring.position.set(0, 0.28, 1.9);
  g.add(ring);
  return g;
}

/**
 * Rustic 10-Spoke Wooden Wagon Cartwheel with iron rim & hub (for village fences/barns).
 */
export function createWoodenCartwheel(THREE, mats, radius = 0.58) {
  const g = new THREE.Group();
  g.name = 'wooden-cartwheel';
  const wood = mats.get('woodWeathered');
  const iron = mats.get('castIron');

  const felloe = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.045, 8, 22), wood);
  felloe.castShadow = true;
  g.add(felloe);
  const tireRim = new THREE.Mesh(new THREE.TorusGeometry(radius + 0.036, 0.016, 6, 22), iron);
  g.add(tireRim);
  const hub = addCyl(THREE, g, 0.1, 0.1, 0.18, 12, wood, 0, 0, 0);
  hub.rotation.x = Math.PI * 0.5;
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const sp = addCyl(THREE, g, 0.018, 0.024, radius * 1.85, 6, wood, 0, 0, 0);
    sp.rotation.z = a;
  }
  return g;
}

/**
 * Stacked Vintage 1960s Leather Travel Suitcases with brass corner clasps (for railway platform).
 */
export function createVintageSuitcases(THREE, mats) {
  const g = new THREE.Group();
  g.name = 'vintage-suitcases';
  const leatherA = mats.get('leatherBrown');
  const leatherB = mats.get('leatherGreen');
  const brass = mats.get('brass');

  // Lower larger brown suitcase
  addBox(THREE, g, 0.72, 0.24, 0.48, leatherA, 0, 0.12, 0);
  for (const sx of [-0.22, 0.22]) {
    addBox(THREE, g, 0.045, 0.25, 0.5, mats.get('woodWalnut'), sx, 0.12, 0, false);
    addBox(THREE, g, 0.055, 0.05, 0.05, brass, sx, 0.14, 0.25, false);
  }
  addBox(THREE, g, 0.18, 0.035, 0.06, leatherA, 0, 0.14, 0.27, false);

  // Upper slightly rotated olive suitcase
  const top = new THREE.Group();
  top.position.set(0.04, 0.34, -0.02);
  top.rotation.y = 0.24;
  addBox(THREE, top, 0.56, 0.2, 0.38, leatherB, 0, 0, 0);
  for (const sx of [-0.16, 0.16]) {
    addBox(THREE, top, 0.04, 0.21, 0.4, brass, sx, 0, 0, false);
  }
  addBox(THREE, top, 0.14, 0.03, 0.05, leatherB, 0, 0.01, 0.22, false);
  g.add(top);

  addContactShadow(THREE, g, mats, 1.1, 0.85, 0.015);
  return g;
}

/**
 * Authentic 1970s Soviet "СОЮЗПЕЧАТЬ" (Soyuzpechat) Sidewalk Newsstand Kiosk.
 */
export function createSoyuzpechatKiosk(THREE, mats) {
  const g = new THREE.Group();
  g.name = 'soyuzpechat-kiosk';
  const teal = mats.get('sovietBlueTrim');
  const cream = mats.get('stuccoCream');
  const iron = mats.get('castIron');
  const glass = mats.get('clearGlass');
  const paper = mats.get('paperCream');

  // Plinth & lower sheet-metal skirt
  addBox(THREE, g, 2.65, 0.14, 2.05, iron, 0, 0.07, 0);
  addBox(THREE, g, 2.52, 0.95, 1.92, teal, 0, 0.61, 0);
  // Corner posts & upper glass display cabin
  for (const sx of [-1.22, 1.22]) {
    for (const sz of [-0.92, 0.92]) {
      addBox(THREE, g, 0.09, 1.42, 0.09, cream, sx, 1.78, sz);
    }
  }
  addBox(THREE, g, 2.38, 1.28, 1.78, mats.get('darkInterior'), 0, 1.74, -0.02, false);
  addBox(THREE, g, 2.42, 1.26, 0.04, glass, 0, 1.74, 0.92, false);
  addBox(THREE, g, 0.04, 1.26, 1.78, glass, -1.22, 1.74, 0, false);
  addBox(THREE, g, 0.04, 1.26, 1.78, glass, 1.22, 1.74, 0, false);
  // Display newspapers & magazines behind front glass + counter ledge + warm interior bulb
  for (let row = 0; row < 2; row++) {
    for (let col = -3; col <= 3; col++) {
      addBox(THREE, g, 0.24, 0.3, 0.03, col % 2 === 0 ? paper : mats.get('sovietRed'), col * 0.31, 1.48 + row * 0.42, 0.84, false);
    }
  }
  addBox(THREE, g, 1.15, 0.05, 0.34, cream, 0, 1.1, 1.06);
  addBox(THREE, g, 0.48, 0.05, 0.28, mats.get('lampBulbWarm'), 0, 2.32, 0.15, false);

  // Overhanging roof fascia + authentic "СОЮЗПЕЧАТЬ" signboard
  addBox(THREE, g, 2.92, 0.38, 2.42, cream, 0, 2.66, 0.08);
  addBox(THREE, g, 3.04, 0.09, 2.54, iron, 0, 2.88, 0.08);
  addBox(THREE, g, 2.46, 0.34, 0.06, mats.get('soyuzpechatSign'), 0, 2.66, 1.31, false);
  addContactShadow(THREE, g, mats, 3.4, 2.8);
  return g;
}

/**
 * Low-poly Natural Wildflower & Meadow Tuft Cluster (breaks up straight fence & path borders).
 */
export function createWildflowerPatch(THREE, mats, seed = 91) {
  const g = new THREE.Group();
  g.name = 'wildflower-patch';
  const rng = createSeededRng(seed);
  const stemMat = mats.get('leatherGreen');
  const petals = [mats.get('flowerYellow'), mats.get('flowerBlue'), mats.get('paperCream')];

  for (let i = 0; i < 9; i++) {
    const a = rng() * Math.PI * 2;
    const d = rng() * 0.48;
    const h = 0.24 + rng() * 0.26;
    const x = Math.cos(a) * d;
    const z = Math.sin(a) * d;
    const stem = addCyl(THREE, g, 0.008, 0.014, h, 5, stemMat, x, h * 0.5, z, false);
    stem.rotation.set((rng() - 0.5) * 0.28, 0, (rng() - 0.5) * 0.28);
    const bloom = new THREE.Mesh(new THREE.SphereGeometry(0.036 + rng() * 0.02, 6, 5), petals[i % petals.length]);
    bloom.scale.set(1.2, 0.65, 1.2);
    bloom.position.set(x, h + 0.02, z);
    g.add(bloom);
  }
  return g;
}

/**
 * Woodland Mushroom Cluster (for mossy stumps & pine forest floor accents).
 */
export function createWoodlandMushrooms(THREE, mats, seed = 73) {
  const g = new THREE.Group();
  g.name = 'woodland-mushrooms';
  const rng = createSeededRng(seed);
  const capMat = mats.get('mushroomCapRed');
  const stemMat = mats.get('mushroomStem');

  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + rng() * 0.5;
    const dist = i === 0 ? 0 : 0.08 + rng() * 0.14;
    const h = 0.08 + rng() * 0.09;
    const r = 0.045 + rng() * 0.04;
    const x = Math.cos(a) * dist;
    const z = Math.sin(a) * dist;
    addCyl(THREE, g, r * 0.22, r * 0.3, h, 7, stemMat, x, h * 0.5, z, false);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(r, 9, 6, 0, Math.PI * 2, 0, Math.PI * 0.58), capMat);
    cap.position.set(x, h * 0.92, z);
    g.add(cap);
  }
  return g;
}

/**
 * Classic Soviet City Bus (ЛиАЗ-677 / Икарус-260) in authentic ochre-yellow & cream livery
 * with panoramic split windshield, illuminated route number box, twin folding doors & roof hatches.
 */
export function createSovietBus(THREE, mats) {
  const g = new THREE.Group();
  g.name = 'soviet-city-bus';
  const yellow = mats.get('busYellow');
  const cream = mats.get('busCream');
  const glass = mats.get('windowGlassDark');
  const warm = mats.get('windowGlassWarm');
  const iron = mats.get('castIron');
  const chrome = mats.get('brushedSteel');
  const tire = mats.get('tireRubber');

  // Lower yellow chassis skirt + cream window band + arched roof cap
  addBox(THREE, g, 2.46, 1.08, 9.6, yellow, 0, 1.02, 0);
  addBox(THREE, g, 2.42, 1.04, 9.48, cream, 0, 2.08, 0);
  addBox(THREE, g, 2.34, 0.26, 9.3, yellow, 0, 2.72, 0);
  // Decorative red waist stripe + chrome bumpers
  addBox(THREE, g, 2.49, 0.09, 9.64, mats.get('sovietRed'), 0, 1.52, 0, false);
  addBox(THREE, g, 2.54, 0.16, 0.22, iron, 0, 0.54, 4.86);
  addBox(THREE, g, 2.54, 0.16, 0.22, iron, 0, 0.54, -4.86);
  // Panoramic front windshield, wipers, side mirrors, license plates, headlights & radiator grille
  addBox(THREE, g, 2.18, 0.86, 0.06, glass, 0, 2.08, 4.74, false);
  addBox(THREE, g, 0.06, 0.88, 0.08, iron, 0, 2.08, 4.75, false);
  addBox(THREE, g, 0.84, 0.24, 0.08, warm, 0, 2.68, 4.72, false);
  addBox(THREE, g, 1.56, 0.36, 0.06, iron, 0, 0.92, 4.81, false);
  addBox(THREE, g, 0.56, 0.14, 0.04, mats.get('licensePlate'), 0, 0.54, 4.98, false);
  addBox(THREE, g, 0.56, 0.14, 0.04, mats.get('licensePlate'), 0, 0.54, -4.98, false);
  for (const sx of [-0.92, 0.92]) {
    const hl = addCyl(THREE, g, 0.125, 0.125, 0.065, 12, mats.get('headlightGlass'), sx, 0.94, 4.81, false);
    hl.rotation.x = Math.PI * 0.5;
    addBox(THREE, g, 0.28, 0.15, 0.055, mats.get('taillightRed'), sx, 0.98, -4.82, false);
    // Bus windshield wipers & outstretched bus driver mirrors
    const wip = addBox(THREE, g, 0.52, 0.025, 0.025, iron, sx * 0.52, 1.72, 4.78, false);
    wip.rotation.z = 0.22;
    addBox(THREE, g, 0.24, 0.03, 0.28, iron, Math.sign(sx) * 1.32, 2.18, 4.72, false);
    addBox(THREE, g, 0.08, 0.32, 0.12, iron, Math.sign(sx) * 1.44, 2.04, 4.82, false);
  }
  // Side passenger windows + warm interior cabin glow hint
  for (let i = 0; i < 6; i++) {
    const wz = -3.7 + i * 1.48;
    for (const side of [-1, 1]) {
      addBox(THREE, g, 0.05, 0.86, 1.28, i === 2 || i === 4 ? warm : glass, side * 1.22, 2.08, wz, false);
      addBox(THREE, g, 0.07, 0.04, 1.28, chrome, side * 1.23, 2.34, wz, false);
    }
  }
  // Roof ventilation hatches
  for (const hz of [-2.4, 0.2, 2.8]) {
    addBox(THREE, g, 0.86, 0.1, 0.72, cream, 0, 2.9, hz, false);
  }
  // 4 heavy bus wheels (radius 0.5m)
  for (const sx of [-1.22, 1.22]) {
    for (const sz of [-2.85, 2.75]) {
      const w = addCyl(THREE, g, 0.5, 0.5, 0.28, 16, tire, sx, 0.5, sz);
      w.rotation.z = Math.PI * 0.5;
      const rim = addCyl(THREE, g, 0.28, 0.28, 0.3, 12, chrome, sx, 0.5, sz, false);
      rim.rotation.z = Math.PI * 0.5;
    }
  }
  addContactShadow(THREE, g, mats, 3.4, 10.6, 0.018);
  return g;
}

/**
 * Iconic Soviet Courtyard Playground Set (Качели и деревянная песочница)
 * with weathered green/yellow A-frame steel swing posts, hanging chains, wooden seats & sandbox.
 */
export function createSovietPlaygroundSet(THREE, mats) {
  const g = new THREE.Group();
  g.name = 'soviet-playground-set';
  const green = mats.get('courtyardFenceGreen');
  const yellow = mats.get('courtyardFenceYellow');
  const red = mats.get('sovietRed');
  const plank = mats.get('woodPlank');
  const iron = mats.get('castIron');
  const rust = mats.get('rustMetal');

  // Double A-frame tubular steel swing frame
  for (const sx of [-1.45, 1.45]) {
    const legF = addCyl(THREE, g, 0.042, 0.048, 2.72, 8, green, sx, 1.28, 0.45);
    legF.rotation.x = -0.34;
    const legB = addCyl(THREE, g, 0.042, 0.048, 2.72, 8, green, sx, 1.28, -0.45);
    legB.rotation.x = 0.34;
    addBox(THREE, g, 0.06, 0.06, 1.32, yellow, sx, 0.92, 0, false);
  }
  const topBar = addCyl(THREE, g, 0.048, 0.048, 3.25, 10, yellow, 0, 2.54, 0);
  topBar.rotation.z = Math.PI * 0.5;
  // Two rigid steel rod Soviet swings (slight natural sway asymmetry!)
  for (const [cx, tilt] of [[-0.62, 0.06], [0.62, -0.09]]) {
    const sw = new THREE.Group();
    sw.position.set(cx, 2.54, 0);
    sw.rotation.x = tilt;
    for (const rx of [-0.24, 0.24]) {
      addCyl(THREE, sw, 0.012, 0.012, 1.92, 6, rust, rx, -0.96, 0, false);
    }
    addBox(THREE, sw, 0.54, 0.045, 0.36, red, 0, -1.94, 0);
    addBox(THREE, sw, 0.54, 0.14, 0.04, red, 0, -1.8, -0.17, false);
    g.add(sw);
  }
  addContactShadow(THREE, g, mats, 3.8, 2.4, 0.014);

  // Adjacent painted wooden Soviet sandbox (песочница) filled with warm sand
  const sb = new THREE.Group();
  sb.position.set(3.2, 0, 0.4);
  addBox(THREE, sb, 2.6, 0.28, 0.14, yellow, 0, 0.14, 1.25);
  addBox(THREE, sb, 2.6, 0.28, 0.14, green, 0, 0.14, -1.25);
  addBox(THREE, sb, 0.14, 0.28, 2.4, green, -1.25, 0.14, 0);
  addBox(THREE, sb, 0.14, 0.28, 2.4, yellow, 1.25, 0.14, 0);
  // Corner wooden seating boards & sand fill
  for (const [bx, bz] of [[-1.08, 1.08], [1.08, 1.08], [-1.08, -1.08], [1.08, -1.08]]) {
    addBox(THREE, sb, 0.46, 0.04, 0.46, plank, bx, 0.3, bz, false);
  }
  addBox(THREE, sb, 2.38, 0.16, 2.38, mats.get('dirtTrack'), 0, 0.08, 0, false);
  // Tiny forgotten red toy bucket in the sand
  addCyl(THREE, sb, 0.11, 0.085, 0.18, 10, red, 0.35, 0.24, -0.22, false);
  g.add(sb);
  void iron;
  return g;
}

/**
 * Iconic Soviet Low Welded-Steel Courtyard Lawn Fence (Палисадник) in muted green & yellow.
 */
export function createCourtyardLowFence(THREE, mats, length = 6.0) {
  const g = new THREE.Group();
  g.name = 'courtyard-low-fence';
  const green = mats.get('courtyardFenceGreen');
  const yellow = mats.get('courtyardFenceYellow');
  const sections = Math.max(2, Math.round(length / 2.0));
  const segLen = length / sections;
  for (let i = 0; i < sections; i++) {
    const cx = -length * 0.5 + (i + 0.5) * segLen;
    const mat = i % 2 === 0 ? green : yellow;
    addBox(THREE, g, segLen - 0.06, 0.04, 0.04, mat, cx, 0.54, 0, false);
    addBox(THREE, g, segLen - 0.06, 0.035, 0.035, mat, cx, 0.14, 0, false);
    for (let px = -segLen * 0.42; px <= segLen * 0.43; px += 0.28) {
      addBox(THREE, g, 0.024, 0.42, 0.024, mat, cx + px, 0.34, 0, false);
    }
  }
  for (let p = 0; p <= sections; p++) {
    const px = -length * 0.5 + p * segLen;
    addBox(THREE, g, 0.055, 0.62, 0.055, green, px, 0.31, 0);
  }
  return g;
}

/**
 * True Sculpted Multi-Arch Granite River Bridge (Арочный гранитный мост)
 * Built with beveled ExtrudeGeometry spandrel walls & curved elliptical arch cutouts,
 * granite cutwater piers with waterline moss, ornate iron railings & double-globe bridge lamps.
 */
export function createGraniteArchBridge(THREE, mats) {
  const g = new THREE.Group();
  g.name = 'granite-arch-bridge';
  const granite = mats.get('granitePink');
  const coping = mats.get('graniteParapet');
  const stone = mats.get('stonePlinth');
  const iron = mats.get('castIron');
  const bulb = mats.get('lampBulbWarm');
  const moss = mats.get('mossWaterline');

  const span = 56;
  const deckY = 4.6;
  const deckW = 8.4;

  // Sculpted 3-arch granite spandrel wall profile (TRUE smooth curved arches, ZERO toy blocks!)
  const wallShape = new THREE.Shape();
  wallShape.moveTo(-span * 0.5, -2.2);
  wallShape.lineTo(-span * 0.5, deckY);
  wallShape.lineTo(span * 0.5, deckY);
  wallShape.lineTo(span * 0.5, -2.2);
  // Carve 3 wide elliptical river arches from right to left along bottom edge
  const arches = [16.5, 0, -16.5];
  const archHalfW = 6.2;
  const archSpringY = 0.2;
  const archCrownY = 3.55;
  for (const acx of arches) {
    wallShape.lineTo(acx + archHalfW, -2.2);
    wallShape.lineTo(acx + archHalfW, archSpringY);
    wallShape.absellipse(acx, archSpringY, archHalfW, archCrownY - archSpringY, 0, Math.PI, false, 0);
    wallShape.lineTo(acx - archHalfW, -2.2);
  }
  wallShape.closePath();

  const wallGeo = new THREE.ExtrudeGeometry(wallShape, {
    depth: deckW,
    bevelEnabled: true,
    bevelThickness: 0.1,
    bevelSize: 0.08,
    bevelSegments: 2,
    curveSegments: 20,
  });
  wallGeo.translate(0, 0, -deckW * 0.5);
  const bridgeBody = new THREE.Mesh(wallGeo, granite);
  bridgeBody.castShadow = true;
  bridgeBody.receiveShadow = true;
  g.add(bridgeBody);

  // Projecting granite road deck cornice + asphalt carriageway + side footpaths
  addBox(THREE, g, span + 0.8, 0.36, deckW + 0.9, coping, 0, deckY + 0.14, 0);
  addBox(THREE, g, span + 0.6, 0.08, deckW - 1.4, mats.get('asphalt'), 0, deckY + 0.36, 0, false);

  // Cutwater stone piers between arches + waterline moss stain bands
  for (const px of [-8.25, 8.25, -24.8, 24.8]) {
    addBox(THREE, g, 2.75, 6.9, deckW + 1.4, stone, px, 1.3, 0);
    // Pointed triangular icebreaker cutwater noses
    for (const side of [-1, 1]) {
      const nose = addCyl(THREE, g, 1.25, 1.45, 3.8, 4, granite, px, -0.25, side * (deckW * 0.5 + 0.72));
      nose.rotation.y = Math.PI * 0.25;
      // Waterline algae/moss staining right above river level (y = -1.65)
      const ms = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.35), moss);
      ms.position.set(px, -0.95, side * (deckW * 0.5 + 1.55));
      if (side < 0) ms.rotation.y = Math.PI;
      ms.renderOrder = 2;
      g.add(ms);
    }
    // Ornate double-globe cast-iron bridge lamp standards rising from pier pedestals
    for (const side of [-1, 1]) {
      const lz = side * (deckW * 0.5 + 0.24);
      addBox(THREE, g, 0.96, 1.25, 0.78, coping, px, deckY + 0.92, lz);
      addCyl(THREE, g, 0.075, 0.11, 2.85, 8, iron, px, deckY + 2.8, lz);
      addBox(THREE, g, 1.15, 0.06, 0.06, iron, px, deckY + 4.15, lz, false);
      for (const lx of [-0.52, 0.52]) {
        const globe = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), bulb);
        globe.position.set(px + lx, deckY + 4.34, lz);
        g.add(globe);
      }
    }
  }

  // Wrought-iron bridge parapet railings along both sides of bridge deck
  for (const side of [-1, 1]) {
    const rz = side * (deckW * 0.5 + 0.22);
    addBox(THREE, g, span, 0.08, 0.08, iron, 0, deckY + 1.38, rz, false);
    addBox(THREE, g, span, 0.06, 0.06, iron, 0, deckY + 0.55, rz, false);
    for (let rx = -span * 0.48; rx <= span * 0.48; rx += 0.65) {
      addBox(THREE, g, 0.035, 0.84, 0.035, iron, rx, deckY + 0.96, rz, false);
    }
  }
  return g;
}

/**
 * Classic Russian River Pleasure Launch / River Tram (Речной трамвайчик / прогулочный катер)
 * with curved white-and-navy hull, panoramic salon cabin, wooden foredeck, railings & lifebuoy.
 */
export function createRiverPleasureBoat(THREE, mats) {
  const g = new THREE.Group();
  g.name = 'river-pleasure-boat';
  const hullWhite = mats.get('boatHullWhite');
  const hullNavy = mats.get('boatHullNavy');
  const deckWood = mats.get('woodPlank');
  const glass = mats.get('windowGlassDark');
  const warm = mats.get('windowGlassWarm');
  const chrome = mats.get('brushedSteel');
  const red = mats.get('sovietRed');

  // Tapered boat hull plan extruded vertically
  const hullShape = new THREE.Shape();
  hullShape.moveTo(-6.2, -1.55);
  hullShape.lineTo(3.2, -1.65);
  hullShape.quadraticCurveTo(5.8, -1.3, 7.2, 0);
  hullShape.quadraticCurveTo(5.8, 1.3, 3.2, 1.65);
  hullShape.lineTo(-6.2, 1.55);
  hullShape.closePath();

  const lowerGeo = new THREE.ExtrudeGeometry(hullShape, { depth: 0.72, bevelEnabled: false });
  lowerGeo.rotateX(Math.PI * 0.5);
  const lower = new THREE.Mesh(lowerGeo, hullNavy);
  lower.position.y = 0.58;
  lower.castShadow = true;
  g.add(lower);

  const upperGeo = new THREE.ExtrudeGeometry(hullShape, { depth: 0.46, bevelEnabled: false });
  upperGeo.rotateX(Math.PI * 0.5);
  const upper = new THREE.Mesh(upperGeo, hullWhite);
  upper.position.y = 1.04;
  upper.castShadow = true;
  g.add(upper);

  // Teak-planked deck + enclosed passenger salon cabin + forward wheelhouse
  addBox(THREE, g, 11.4, 0.08, 2.85, deckWood, -0.4, 1.06, 0, false);
  addBox(THREE, g, 7.6, 1.48, 2.52, hullWhite, -0.8, 1.82, 0);
  addBox(THREE, g, 8.2, 0.14, 2.74, hullWhite, -0.6, 2.6, 0);
  // Elevated forward pilot wheelhouse
  addBox(THREE, g, 2.1, 1.78, 2.1, hullWhite, 2.6, 2.04, 0);
  addBox(THREE, g, 1.88, 0.65, 2.16, glass, 2.72, 2.38, 0, false);
  // Panoramic salon windows along both boat sides
  for (let i = 0; i < 5; i++) {
    const wx = -3.8 + i * 1.45;
    for (const side of [-1, 1]) {
      addBox(THREE, g, 1.18, 0.78, 0.06, i % 2 === 0 ? warm : glass, wx, 1.92, side * 1.27, false);
    }
  }
  // Upper sundeck railings, mast & red lifebuoy
  for (const side of [-1, 1]) {
    addBox(THREE, g, 7.6, 0.04, 0.04, chrome, -0.8, 3.24, side * 1.24, false);
    for (let px = -4.2; px <= 2.8; px += 1.4) {
      addCyl(THREE, g, 0.018, 0.018, 0.65, 6, chrome, px, 2.92, side * 1.24, false);
    }
    const buoy = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.065, 8, 14), red);
    buoy.position.set(-4.2, 1.56, side * 1.32);
    g.add(buoy);
  }
  addCyl(THREE, g, 0.03, 0.045, 2.2, 8, chrome, 2.3, 3.9, 0, false);
  return g;
}

/**
 * Traditional Russian Village Timber Gate (Деревянные ворота) & Rustic Farm Cart (Телега).
 */
export function createVillageGateAndCart(THREE, mats) {
  const g = new THREE.Group();
  g.name = 'village-gate-and-cart';
  const wood = mats.get('woodWeathered');
  const plank = mats.get('woodPlank');
  const roof = mats.get('roofSlate');
  const iron = mats.get('castIron');
  const trim = mats.get('agedShutterBlue');

  // Heavy hewn gateposts + double plank gate leaves + traditional pitched gate canopy
  for (const sx of [-1.55, 1.55]) {
    addBox(THREE, g, 0.24, 2.55, 0.24, wood, sx, 1.275, 0);
  }
  addBox(THREE, g, 3.45, 0.2, 0.28, wood, 0, 2.52, 0);
  for (const side of [-1, 1]) {
    const leaf = new THREE.Group();
    leaf.position.set(side * 1.42, 0, 0);
    leaf.rotation.y = side === -1 ? 0.32 : -0.18; // slightly ajar for lived-in authenticity!
    addBox(THREE, leaf, 1.32, 1.72, 0.09, plank, -side * 0.68, 0.94, 0);
    addBox(THREE, leaf, 1.24, 0.14, 0.12, trim, -side * 0.68, 1.48, 0, false);
    addBox(THREE, leaf, 1.24, 0.14, 0.12, trim, -side * 0.68, 0.42, 0, false);
    addBox(THREE, leaf, 0.48, 0.06, 0.13, iron, -side * 0.24, 1.48, 0, false);
    addBox(THREE, leaf, 0.48, 0.06, 0.13, iron, -side * 0.24, 0.42, 0, false);
    g.add(leaf);
  }
  for (const dir of [-1, 1]) {
    const sl = addBox(THREE, g, 3.85, 0.09, 0.82, roof, 0, 2.86, dir * 0.34);
    sl.rotation.x = dir * 0.45;
  }

  // Rustic wooden horse-drawn farm cart (телега) parked beside the gate
  const cart = new THREE.Group();
  cart.position.set(3.2, 0, 1.15);
  cart.rotation.y = -0.42;
  addBox(THREE, cart, 1.35, 0.1, 2.35, wood, 0, 0.72, 0);
  for (const sx of [-0.66, 0.66]) {
    const sideBoard = addBox(THREE, cart, 0.08, 0.56, 2.32, plank, sx, 1.02, 0);
    sideBoard.rotation.z = sx > 0 ? -0.16 : 0.16;
  }
  addBox(THREE, cart, 1.32, 0.52, 0.08, plank, 0, 1.0, -1.14);
  // Shafts resting gently toward ground
  for (const sx of [-0.46, 0.46]) {
    const shaft = addCyl(THREE, cart, 0.036, 0.042, 2.15, 7, wood, sx, 0.48, 2.05);
    shaft.rotation.x = 1.24;
  }
  // 4 spoked wooden wheels
  for (const sx of [-0.82, 0.82]) {
    for (const sz of [-0.78, 0.78]) {
      const wheel = createWoodenCartwheel(THREE, mats, sz > 0 ? 0.46 : 0.54);
      wheel.rotation.y = Math.PI * 0.5;
      wheel.position.set(sx, sz > 0 ? 0.46 : 0.54, sz);
      cart.add(wheel);
    }
  }
  // Stacked birch firewood logs inside cart bed
  for (let i = 0; i < 6; i++) {
    const lg = addCyl(THREE, cart, 0.09, 0.1, 1.1, 7, mats.get('birchBark'), (i % 3 - 1) * 0.28, 0.88 + Math.floor(i / 3) * 0.17, -0.25, false);
    lg.rotation.x = Math.PI * 0.5;
  }
  addContactShadow(THREE, cart, mats, 2.2, 3.2, 0.015);
  g.add(cart);
  return g;
}

/**
 * Freestanding Cast-Iron Railway Station Departure Timetable Kiosk (Расписание поездов).
 */
export function createStationTimetableBoard(THREE, mats) {
  const g = new THREE.Group();
  g.name = 'station-timetable-board';
  const iron = mats.get('castIron');
  const roof = mats.get('roofSlate');
  const bulb = mats.get('lampBulbWarm');

  for (const sx of [-1.08, 1.08]) {
    addCyl(THREE, g, 0.06, 0.08, 2.55, 8, iron, sx, 1.275, 0);
    addCyl(THREE, g, 0.14, 0.18, 0.28, 8, iron, sx, 0.14, 0, false);
  }
  addBox(THREE, g, 2.12, 1.38, 0.14, iron, 0, 1.64, 0);
  addBox(THREE, g, 1.96, 1.24, 0.16, mats.get('stationTimetable'), 0, 1.64, 0, false);
  // Sloped rain hood + warm downward strip light
  const hood = addBox(THREE, g, 2.48, 0.1, 0.72, roof, 0, 2.56, 0.06);
  hood.rotation.x = 0.16;
  addBox(THREE, g, 1.45, 0.05, 0.12, bulb, 0, 2.42, 0.2, false);
  addContactShadow(THREE, g, mats, 2.6, 0.9, 0.014);
  return g;
}

/**
 * Urban Steel Bicycle Rack with 2 parked city bicycles (for modern-city, urban-plaza, river-embankment).
 */
export function createBikeRack(THREE, mats) {
  const g = new THREE.Group();
  g.name = 'urban-bike-rack';
  const steel = mats.get('brushedSteel');
  const iron = mats.get('castIron');
  const tire = mats.get('tireRubber');

  addBox(THREE, g, 2.4, 0.05, 0.56, iron, 0, 0.025, 0);
  for (let i = -1; i <= 1; i++) {
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.024, 8, 14, Math.PI), steel);
    hoop.position.set(i * 0.75, 0.05, 0);
    g.add(hoop);
  }
  // 2 realistic parked city bicycle silhouettes leaning into rack hoops
  for (const [bx, col] of [[-0.75, 'sovietRed'], [0.75, 'sovietBlueTrim']]) {
    const bike = new THREE.Group();
    bike.position.set(bx + 0.14, 0, 0.16);
    bike.rotation.y = 0.12;
    bike.rotation.z = -0.08;
    const frameMat = mats.get(col);
    for (const wz of [-0.52, 0.52]) {
      const wh = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.032, 8, 18), tire);
      wh.rotation.y = Math.PI * 0.5;
      wh.position.set(0, 0.34, wz);
      wh.castShadow = true;
      bike.add(wh);
    }
    addBox(THREE, bike, 0.035, 0.035, 0.78, frameMat, 0, 0.68, 0.02, false);
    const downTube = addBox(THREE, bike, 0.035, 0.035, 0.64, frameMat, 0, 0.54, 0.24, false);
    downTube.rotation.x = 0.62;
    addCyl(THREE, bike, 0.018, 0.018, 0.62, 6, frameMat, 0, 0.62, -0.18, false);
    addBox(THREE, bike, 0.12, 0.05, 0.22, iron, 0, 0.94, -0.2, false); // saddle
    addCyl(THREE, bike, 0.016, 0.016, 0.52, 6, steel, 0, 0.92, 0.42, false).rotation.z = Math.PI * 0.5; // handlebars
    g.add(bike);
  }
  addContactShadow(THREE, g, mats, 2.7, 1.5, 0.014);
  return g;
}





