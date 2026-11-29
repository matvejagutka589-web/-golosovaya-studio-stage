/**
 * Golosovaya Realistic 3D Environments Library — Scene Builders & Catalog.
 *
 * 7 production-ready metric 3D environments (1 unit = 1 meter, ground y = 0):
 *  1. soviet-street    — Советский проспект (1970–1980-е)
 *  2. historic-city    — Исторический центр города
 *  3. modern-city      — Современный деловой квартал
 *  4. executive-study  — Детализированный кабинет и библиотека
 *  5. russian-village  — Русская деревня и загородная территория
 *  6. pine-forest      — Хвойно-берёзовый лес и природный ландшафт
 *  7. urban-plaza      — Городская площадь (здания, дороги и пропсы)
 *
 * Actor Performance Corridor Contract (for Codex human models):
 *   x ∈ [-1.6, 1.6], z ∈ [-2.5, 2.5], y = 0 is ALWAYS flat and unobstructed.
 */

import { createSeededRng } from './textures.mjs';
import {
  createStreetLamp,
  createParkBench,
  createSovietPhoneBooth,
  createBusShelter,
  createWoodenWell,
  createCarSilhouette,
  createStudyDesk,
  createBookshelf,
  createArmchair,
  createChandelier,
  createBollard,
  createTrashBin,
  createPicketFenceSegment,
  createTree,
  createInstancedForestGrove,
  createInstancedUnderstory,
  createMossyRockCluster,
  createFallenLog,
  createWoodenFootbridge,
  createFireplaceMantel,
  createDeskGlobe,
  createWallSconce,
  createTrafficLight,
  createFirewoodStack,
  createManholeCover,
  createSculptedDrapery,
  createSunbeamShaft,
  createStoneFountain,
  createStoneUrnPlanter,
  createCafeTableSet,
  createSovietNoticeBoard,
  createFloorLamp,
  createWoodenCartwheel,
  createSoyuzpechatKiosk,
  createWildflowerPatch,
  createWoodlandMushrooms,
  createSovietBus,
  createCourtyardLowFence,
  createVillageGateAndCart,
  createBikeRack,
} from './props.mjs';
import {
  createSovietBuilding,
  createHistoricBuilding,
  createModernTower,
  createVillageIzba,
  createRoadSection,
} from './buildings.mjs';
import {
  createExtraEnvironmentCatalog,
  mountainLakeHeightAt,
  winterTaigaHeightAt,
} from './environments-extra.mjs';

export const ACTOR_CORRIDOR = Object.freeze({
  xMin: -1.6,
  xMax: 1.6,
  zMin: -2.5,
  zMax: 2.5,
  y: 0,
});

export const LIGHTING_PRESETS = Object.freeze({
  clear: {
    id: 'clear',
    label: 'День',
    sky: 0xb9d1e4,
    fog: 0xc2d5e3,
    fogDensity: 0.0105,
    sunColor: 0xfff1d6,
    sunIntensity: 2.85,
    sunPos: [30, 22, 18],
    hemiSky: 0xc2dcf4,
    hemiGround: 0x6b6356,
    hemiIntensity: 0.78,
    fillColor: 0xaac4e2,
    fillIntensity: 0.52,
    emissiveScale: 0.35,
    exposure: 1.04,
  },
  sunset: {
    id: 'sunset',
    label: 'Вечер',
    sky: 0xd49672,
    fog: 0xcf9a7c,
    fogDensity: 0.0135,
    sunColor: 0xffa45e,
    sunIntensity: 3.15,
    sunPos: [-36, 11.5, 16],
    hemiSky: 0xe6ac88,
    hemiGround: 0x453932,
    hemiIntensity: 0.64,
    fillColor: 0x7b98be,
    fillIntensity: 0.5,
    emissiveScale: 1.05,
    exposure: 1.01,
  },
  night: {
    id: 'night',
    label: 'Ночь',
    sky: 0x101a2a,
    fog: 0x162234,
    fogDensity: 0.0145,
    sunColor: 0x8cb0e0,
    sunIntensity: 0.68,
    sunPos: [-20, 26, 18],
    hemiSky: 0x304566,
    hemiGround: 0x1b1919,
    hemiIntensity: 0.44,
    fillColor: 0x3e567c,
    fillIntensity: 0.34,
    emissiveScale: 2.15,
    exposure: 1.08,
  },
  rain: {
    id: 'rain',
    label: 'Дождь',
    sky: 0x667482,
    fog: 0x707e8c,
    fogDensity: 0.0175,
    sunColor: 0xcad8e6,
    sunIntensity: 1.28,
    sunPos: [14, 34, 16],
    hemiSky: 0x8ea0b2,
    hemiGround: 0x3b4248,
    hemiIntensity: 0.88,
    fillColor: 0x889cb0,
    fillIntensity: 0.48,
    emissiveScale: 1.35,
    exposure: 0.98,
  },
  overcast: {
    id: 'overcast',
    label: 'Пасмурно',
    sky: 0xaab4bd,
    fog: 0xb0b9c0,
    fogDensity: 0.0145,
    sunColor: 0xe6edf4,
    sunIntensity: 1.55,
    sunPos: [16, 40, 14],
    hemiSky: 0xc2ccd6,
    hemiGround: 0x5c5b58,
    hemiIntensity: 0.98,
    fillColor: 0xb4c0cb,
    fillIntensity: 0.52,
    emissiveScale: 0.65,
    exposure: 1.0,
  },
});

function addContinuousHorizonGround(THREE, group, mat, y = -0.02, size = 240) {
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
  ground.rotation.x = -Math.PI * 0.5;
  ground.position.y = y;
  ground.receiveShadow = true;
  group.add(ground);
  return ground;
}

function addOverheadCable(THREE, group, p1, p2, sag, mat) {
  const pts = [];
  const steps = 10;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = p1[0] + (p2[0] - p1[0]) * t;
    const y = p1[1] + (p2[1] - p1[1]) * t - Math.sin(t * Math.PI) * sag;
    const z = p1[2] + (p2[2] - p1[2]) * t;
    pts.push(new THREE.Vector3(x, y, z));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.0085, 4, false), mat);
  group.add(tube);
  return tube;
}

function createSculptedTerrain(THREE, mat, width, depth, segX, segZ, heightFn) {
  const geo = new THREE.PlaneGeometry(width, depth, segX, segZ);
  geo.rotateX(-Math.PI * 0.5);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    pos.setY(i, heightFn(x, z));
  }
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Pure deterministic terrain height functions (safe for actor corridor y = 0).
 */
export function forestHeightAt(x, z) {
  // Keep central trail along x ≈ sin(z*0.09)*0.8 flat (y = 0) within corridor
  const trailCenter = Math.abs(z) < 4.5 ? 0 : Math.sin(z * 0.08) * 1.4;
  const distFromTrail = Math.abs(x - trailCenter);
  const corridorBlend = Math.min(1, Math.max(0, (distFromTrail - 2.1) / 4.5));
  const hills =
    Math.sin(x * 0.085 + 0.6) * Math.cos(z * 0.075) * 1.15 +
    Math.sin(x * 0.19 - z * 0.14) * 0.36 +
    Math.max(0, (Math.hypot(x, z) - 36) * 0.028);
  // Shallow creek depression around z = -10.5
  const creekDist = Math.abs(z + 10.5 - Math.sin(x * 0.14) * 1.1);
  const creekCut = creekDist < 2.2 ? -0.42 * Math.cos((creekDist / 2.2) * Math.PI * 0.5) : 0;
  // Keep actor corridor strictly at y = 0
  if (Math.abs(x) <= 2.0 && Math.abs(z) <= 3.0) return 0;
  return corridorBlend * Math.max(0, hills) + creekCut * Math.min(1, Math.max(0, (Math.abs(z) - 4.5) / 2.5));
}

export function villageHeightAt(x, z) {
  // Flat rural road corridor along |x| <= 5.5 and inside actor zone
  const roadBlend = Math.min(1, Math.max(0, (Math.abs(x) - 6.2) / 9.0));
  if (Math.abs(x) <= 6.2) return 0;
  const rolling =
    Math.sin(x * 0.055) * Math.cos(z * 0.05 + 0.4) * 1.6 +
    Math.max(0, (Math.abs(x) - 18) * 0.075);
  return roadBlend * Math.max(0, rolling);
}

/**
 * Helper: wraps a real Poly Haven CC0 GLB (LOD0) with a lean procedural mid-tier (LOD1)
 * and mobile distance-cull proxy (LOD2) via `assets.createMobileLodGlb`.
 */
function mountGlbOrFallback(THREE, assets, modelId, glbOpts, fallbackFactory, lodDist = 30, cullDist = 68) {
  if (assets?.createMobileLodGlb) {
    return assets.createMobileLodGlb(modelId, glbOpts, {
      midFactory: fallbackFactory,
      midDistance: lodDist,
      cullDistance: cullDist,
    });
  }
  if (assets?.hasGlb?.(modelId)) {
    const hi = assets.instantiateGlb(modelId, glbOpts);
    if (hi) return hi;
  }
  return fallbackFactory ? fallbackFactory() : new THREE.Group();
}

/**
 * 1. Soviet Street (Советский проспект 1970–1980-х)
 */
function buildSovietStreet(THREE, mats, options = {}) {
  const assets = options?.assets || null;
  const g = new THREE.Group();
  g.name = 'env-soviet-street';

  addContinuousHorizonGround(THREE, g, mats.get('meadowGrass'), -0.04, 240);

  // Main weathered asphalt boulevard + granite curbs + sidewalks
  const road = createRoadSection(THREE, mats, 'asphalt', {
    length: 112,
    roadWidth: 8.6,
    sidewalkWidth: 4.6,
    crosswalkZ: -8.5,
  });
  g.add(road);

  const swY = 0.14;

  // Asymmetric left & right architectural blocks (varied heights, setbacks, weathered plaster/brick/panel & diverse shop signs)
  const leftSpecs = [
    { x: -14.4, z: -34.5, variant: 'stalinka', floors: 6, bays: 5, mat: mats.get('stuccoOchre'), seed: 1, shopSign: 'sovietSignPharmacy' },
    { x: -14.9, z: -16.2, variant: 'khrushchyovka', floors: 5, bays: 5, mat: mats.get('sovietPanel'), seed: 2 },
    { x: -14.0, z: 2.8, variant: 'stalinka', floors: 5, bays: 5, mat: mats.get('stuccoTerracotta'), seed: 3, shopSign: 'sovietSignProducts' },
    { x: -14.7, z: 22.4, variant: 'khrushchyovka', floors: 4, bays: 4, mat: mats.get('brick'), seed: 4 },
  ];
  for (const s of leftSpecs) {
    const b = createSovietBuilding(THREE, mats, s.variant, {
      floors: s.floors,
      bays: s.bays,
      depth: 10.5,
      facadeMat: s.mat,
      seed: s.seed,
      shopSign: s.shopSign,
      assets,
    });
    b.rotation.y = Math.PI * 0.5;
    b.position.set(s.x, swY, s.z);
    g.add(b);
  }

  const rightSpecs = [
    { x: 14.6, z: -31.8, variant: 'khrushchyovka', floors: 5, bays: 5, mat: mats.get('sovietPanel'), seed: 5 },
    { x: 13.9, z: -12.6, variant: 'stalinka', floors: 6, bays: 5, mat: mats.get('stuccoCream'), seed: 6, shopSign: 'sovietSignBooks' },
    { x: 14.8, z: 6.4, variant: 'khrushchyovka', floors: 5, bays: 5, mat: mats.get('brick'), seed: 7, shopSign: 'sovietSignBakery' },
    { x: 14.2, z: 24.5, variant: 'stalinka', floors: 4, bays: 4, mat: mats.get('stuccoOchre'), seed: 8 },
  ];
  for (const s of rightSpecs) {
    const b = createSovietBuilding(THREE, mats, s.variant, {
      floors: s.floors,
      bays: s.bays,
      depth: 10.5,
      facadeMat: s.mat,
      seed: s.seed,
      shopSign: s.shopSign,
      assets,
    });
    b.rotation.y = -Math.PI * 0.5;
    b.position.set(s.x, swY, s.z);
    g.add(b);
  }

  // Distant monumental landmark Stalinka closing the horizon perspective
  const horizonBlock = createSovietBuilding(THREE, mats, 'stalinka', {
    floors: 7,
    bays: 7,
    depth: 11,
    facadeMat: mats.get('stuccoOchre'),
    seed: 12,
  });
  horizonBlock.position.set(-1.2, 0, -56);
  g.add(horizonBlock);

  // Authentic 1970s Soviet fluted boulevard goose-neck streetlamps + overhead trolley/power cables
  const cableMat = mats.get('castIron');
  for (const z of [-26, -12, 2, 16]) {
    const lampL = createStreetLamp(THREE, mats, 'soviet');
    lampL.position.set(-4.85, swY, z);
    lampL.rotation.y = Math.PI * 0.5;
    g.add(lampL);

    const lampR = createStreetLamp(THREE, mats, 'soviet');
    lampR.position.set(4.85, swY, z + 1.4); // subtle asymmetry along opposite curb
    lampR.rotation.y = -Math.PI * 0.5;
    g.add(lampR);

    addOverheadCable(THREE, g, [-4.85, 5.2, z], [4.85, 5.2, z + 1.4], 0.48, cableMat);
  }
  addOverheadCable(THREE, g, [-1.4, 5.0, -34], [-1.4, 5.0, 22], 0.25, cableMat);
  addOverheadCable(THREE, g, [1.4, 5.0, -34], [1.4, 5.0, 22], 0.25, cableMat);

  // Signature Soviet street props: Taksofon booth, CC0 painted wooden benches, CC0 metal trash cans, utility box
  const phoneBooth = createSovietPhoneBooth(THREE, mats);
  phoneBooth.position.set(-6.95, swY, -4.6);
  phoneBooth.rotation.y = Math.PI * 0.5 - 0.04;
  g.add(phoneBooth);

  for (const [bx, bz, rot] of [
    [-6.9, 1.4, Math.PI * 0.5 + 0.04],
    [6.85, -5.9, -Math.PI * 0.5 - 0.03],
    [6.95, 4.9, -Math.PI * 0.5 + 0.05],
  ]) {
    const bench = mountGlbOrFallback(
      THREE,
      assets,
      'painted_wooden_bench',
      { targetHeight: 0.86, anchor: 'bottom' },
      () => createParkBench(THREE, mats, 'soviet'),
      34
    );
    bench.position.set(bx, swY, bz);
    bench.rotation.y = rot;
    g.add(bench);
    const bin = createTrashBin(THREE, mats);
    bin.position.set(bx, swY, bz + 1.42);
    bin.rotation.y = rot + 0.25;
    g.add(bin);
  }

  // Real CC0 electrical utility cabinet & gritty metal trash cans tucked naturally in shop service corner
  if (assets?.hasGlb?.('utility_box_01')) {
    const utilBox = mountGlbOrFallback(THREE, assets, 'utility_box_01', { targetHeight: 1.38, anchor: 'bottom' }, null, 28, 58);
    utilBox.position.set(-8.1, swY, -9.2);
    utilBox.rotation.y = Math.PI * 0.5;
    g.add(utilBox);
  }
  const alleyBin = mountGlbOrFallback(THREE, assets, 'metal_trash_can', { targetHeight: 0.74, anchor: 'bottom' }, null, 24, 52);
  if (alleyBin && alleyBin.children.length > 0) {
    alleyBin.position.set(-8.15, swY, 6.85);
    alleyBin.rotation.y = Math.PI * 0.48;
    g.add(alleyBin);
  }

  // Delivery storytelling cluster outside the left "ПРОДУКТЫ" shop (CC0 wooden crates + steel hand truck)
  for (const [cx, cz, sc, rot] of [
    [-8.15, 5.2, 0.58, 0.14],
    [-8.1, 5.95, 0.52, -0.22],
    [-8.12, 5.55, 0.48, 0.42],
  ]) {
    const crate = mountGlbOrFallback(THREE, assets, 'wooden_crate_01', { targetHeight: sc, anchor: 'bottom' }, null, 22, 48);
    if (crate && crate.children.length > 0) {
      crate.position.set(cx, swY + (cz === 5.55 ? 0.52 : 0), cz);
      crate.rotation.y = rot;
      g.add(crate);
    }
  }
  const truck = mountGlbOrFallback(THREE, assets, 'hand_truck', { targetHeight: 1.18, anchor: 'bottom' }, null, 24, 52);
  if (truck && truck.children.length > 0) {
    truck.position.set(-7.65, swY, 4.65);
    truck.rotation.y = Math.PI * 0.36;
    g.add(truck);
  }

  // Authentic 1970s Soviet "СОЮЗПЕЧАТЬ" sidewalk newsstand kiosk & roofed community notice board
  const kiosk = createSoyuzpechatKiosk(THREE, mats);
  kiosk.position.set(6.95, swY, -10.8);
  kiosk.rotation.y = -Math.PI * 0.5 + 0.03;
  g.add(kiosk);

  const noticeBoard = createSovietNoticeBoard(THREE, mats);
  noticeBoard.position.set(-7.55, swY, -11.5);
  noticeBoard.rotation.y = Math.PI * 0.5;
  g.add(noticeBoard);

  // Classic low green-and-yellow Soviet sidewalk lawn railings bordering boulevard strips
  for (const [fx, fz, len] of [
    [-5.05, -21.5, 4.8],
    [-5.05, 7.2, 4.6],
    [5.05, -16.5, 4.8],
    [5.05, 9.2, 4.4],
  ]) {
    const fence = createCourtyardLowFence(THREE, mats, len);
    fence.rotation.y = Math.PI * 0.5;
    fence.position.set(fx, swY, fz);
    g.add(fence);
  }

  // Carved stone urn planters with blossoms & greenery
  for (const [px, pz, rot] of [
    [-7.15, -7.8, 0.4],
    [7.15, -1.2, 1.8],
    [7.25, -15.4, 2.5],
  ]) {
    const urn = createStoneUrnPlanter(THREE, mats);
    urn.position.set(px, swY, pz);
    urn.rotation.y = rot;
    g.add(urn);
  }

  // Realistic forked curved-canopy linden boulevard trees with cast-iron square sidewalk tree grates
  const grateMat = mats.get('castIron');
  for (const [tx, tz, sc, seed] of [
    [-6.55, -17.2, 1.12, 101],
    [-6.75, -0.6, 0.94, 102],
    [-6.5, 10.9, 1.16, 103],
    [6.6, -20.4, 1.08, 104],
    [6.85, -1.9, 0.98, 105],
    [6.55, 12.6, 1.06, 106],
  ]) {
    const tree = createTree(THREE, mats, 'linden', sc, { seed });
    tree.position.set(tx, swY, tz);
    tree.rotation.y = seed * 1.13;
    g.add(tree);

    const grateSoil = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.02, 1.42), mats.get('darkBark'));
    grateSoil.position.set(tx, swY + 0.01, tz);
    grateSoil.receiveShadow = true;
    g.add(grateSoil);
    for (const edge of [-0.71, 0.71]) {
      const barX = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.032, 0.08), grateMat);
      barX.position.set(tx, swY + 0.018, tz + edge);
      g.add(barX);
      const barZ = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.032, 1.5), grateMat);
      barZ.position.set(tx + edge, swY + 0.018, tz);
      g.add(barZ);
    }
  }

  // Iconic Soviet urban traffic: ochre LiAZ-677 city bus + Zhiguli sedans + UAZ delivery van + CC0 covered car
  const sovietBus = createSovietBus(THREE, mats);
  sovietBus.position.set(-2.55, 0, -25.8);
  sovietBus.rotation.y = 0.018;
  g.add(sovietBus);

  const car1 = createCarSilhouette(THREE, mats, 'soviet', 'carEnamelCream');
  car1.position.set(3.05, 0, -13.2);
  car1.rotation.y = -0.025;
  g.add(car1);

  const carBurgundy = createCarSilhouette(THREE, mats, 'soviet', 'carEnamelBurgundy');
  carBurgundy.position.set(-3.05, 0, -11.4);
  carBurgundy.rotation.y = Math.PI + 0.03;
  g.add(carBurgundy);

  const uazVan = createCarSilhouette(THREE, mats, 'van', 'carEnamelForest');
  uazVan.position.set(3.05, 0, -18.8);
  uazVan.rotation.y = 0.025;
  g.add(uazVan);

  const car2 = mountGlbOrFallback(
    THREE,
    assets,
    'covered_car',
    { targetWidth: 2.08, anchor: 'bottom' },
    () => createCarSilhouette(THREE, mats, 'soviet', 'carEnamelNavy'),
    44
  );
  car2.position.set(3.0, 0, -24.5);
  car2.rotation.y = -0.04;
  g.add(car2);

  // Crosswalk traffic light & real CC0 cast-iron street manhole covers
  const tl = createTrafficLight(THREE, mats);
  tl.position.set(4.85, swY, -6.5);
  g.add(tl);

  for (const [mx, mz] of [[2.05, -3.4], [-2.15, -14.6], [1.65, -24.0]]) {
    const mh = mountGlbOrFallback(
      THREE,
      assets,
      'water_manhole_cover',
      { targetWidth: 0.92, anchor: 'bottom', yOffset: 0.008 },
      () => createManholeCover(THREE, mats),
      28
    );
    mh.position.set(mx, 0, mz);
    g.add(mh);
  }

  // Realistic weathered asphalt repair patches & branching tar-sealed cracks breaking CG road uniformity
  const patchMat = mats.get('asphaltPatch');
  const crackMat = mats.get('asphaltCrack');
  for (const [ax, az, aw, ad, rot, mat] of [
    [-1.4, -5.6, 2.3, 1.6, 0.08, patchMat],
    [1.8, -16.8, 2.7, 1.9, -0.14, patchMat],
    [-0.9, 4.2, 2.1, 1.5, 0.22, patchMat],
    [0.5, -10.8, 2.4, 2.6, 0.35, crackMat],
    [-2.2, -18.5, 2.1, 2.4, -0.4, crackMat],
    [1.2, 1.4, 1.9, 2.2, 0.72, crackMat],
  ]) {
    const dec = new THREE.Mesh(new THREE.PlaneGeometry(aw, ad), mat);
    dec.rotation.x = -Math.PI * 0.5;
    dec.rotation.z = rot;
    dec.position.set(ax, 0.008, az);
    dec.renderOrder = 1;
    g.add(dec);
  }

  // Organic feathered after-rain asphalt wet-sheen puddles catching golden sunset HDRI reflections!
  const puddleMat = mats.get('wetPuddle');
  for (const [px, pz, rx, rz, rot] of [
    [-2.45, -2.1, 2.4, 3.8, 0.14],
    [2.3, -7.4, 2.0, 3.2, -0.22],
    [-1.9, -13.2, 2.6, 4.1, 0.08],
    [2.55, 2.4, 1.9, 2.9, 0.3],
    [-2.8, -19.2, 2.2, 3.5, -0.1],
  ]) {
    const puddle = new THREE.Mesh(new THREE.PlaneGeometry(rx, rz), puddleMat);
    puddle.rotation.x = -Math.PI * 0.5;
    puddle.rotation.z = rot;
    puddle.position.set(px, 0.012, pz);
    puddle.renderOrder = 2;
    g.add(puddle);
  }

  // Scattered autumn fallen leaves clustered along granite curbs & beneath boulevard lindens
  const leafMat = mats.get('fallenLeaves');
  for (const [lx, ly, lz, sc, rot] of [
    [-3.95, 0.014, -1.1, 1.55, 0.3],
    [-3.85, 0.014, -16.8, 1.75, 1.2],
    [3.92, 0.014, -2.3, 1.65, 2.1],
    [3.9, 0.014, -19.6, 1.8, 0.8],
    [-5.8, swY + 0.012, -0.9, 1.85, 1.9],
    [5.9, swY + 0.012, -2.4, 1.7, 2.8],
    [-6.1, swY + 0.012, 9.8, 1.9, 0.5],
    [6.1, swY + 0.012, 11.4, 1.65, 1.4],
  ]) {
    const patch = new THREE.Mesh(new THREE.PlaneGeometry(sc, sc), leafMat);
    patch.rotation.x = -Math.PI * 0.5;
    patch.rotation.z = rot;
    patch.position.set(lx, ly, lz);
    patch.renderOrder = 2;
    g.add(patch);
  }

  return { group: g, update: null };
}

/**
 * 2. Historic City Center (Исторический центр города — upgraded 8/10 with CC0 GLBs, photo-PBR & puddles)
 */
function buildHistoricCity(THREE, mats, options = {}) {
  const assets = options?.assets || null;
  const g = new THREE.Group();
  g.name = 'env-historic-city';

  addContinuousHorizonGround(THREE, g, mats.get('cobblestone'), -0.03, 240);

  const road = createRoadSection(THREE, mats, 'cobblestone', {
    length: 108,
    roadWidth: 7.8,
    sidewalkWidth: 4.5,
    markings: false,
  });
  g.add(road);

  const swY = 0.14;
  const palettes = [
    mats.get('stuccoSage'),
    mats.get('stuccoOchre'),
    mats.get('stuccoTerracotta'),
    mats.get('stuccoCream'),
  ];

  // Asymmetric left & right 19th-century classical buildings with deep reveals, awnings, projecting signs & CC0 lanterns
  const leftBlocks = [
    { z: -31.0, floors: 4, bays: 5, x: -13.1, mat: palettes[0], seed: 10, awning: false, hangingSign: true },
    { z: -14.2, floors: 3, bays: 5, x: -13.4, mat: palettes[1], seed: 11, awning: true, hangingSign: false },
    { z: 2.8, floors: 4, bays: 5, x: -13.0, mat: palettes[2], seed: 12, awning: false, hangingSign: true },
    { z: 19.6, floors: 3, bays: 4, x: -13.3, mat: palettes[3], seed: 13, awning: true, hangingSign: false },
  ];
  for (const s of leftBlocks) {
    const bL = createHistoricBuilding(THREE, mats, {
      floors: s.floors,
      bays: s.bays,
      facadeMat: s.mat,
      seed: s.seed,
      hasAwning: s.awning,
      hangingSign: s.hangingSign,
      assets,
    });
    bL.rotation.y = Math.PI * 0.5;
    bL.position.set(s.x, swY, s.z);
    g.add(bL);
  }

  const rightBlocks = [
    { z: -28.8, floors: 3, bays: 5, x: 13.3, mat: palettes[2], seed: 20, awning: true, hangingSign: false },
    { z: -11.8, floors: 4, bays: 5, x: 13.0, mat: palettes[3], seed: 21, awning: false, hangingSign: true },
    { z: 5.2, floors: 4, bays: 5, x: 13.4, mat: palettes[0], seed: 22, awning: true, hangingSign: false },
    { z: 21.8, floors: 3, bays: 4, x: 13.1, mat: palettes[1], seed: 23, awning: false, hangingSign: true },
  ];
  for (const s of rightBlocks) {
    const bR = createHistoricBuilding(THREE, mats, {
      floors: s.floors,
      bays: s.bays,
      facadeMat: s.mat,
      seed: s.seed,
      hasAwning: s.awning,
      hangingSign: s.hangingSign,
      assets,
    });
    bR.rotation.y = -Math.PI * 0.5;
    bR.position.set(s.x, swY, s.z);
    g.add(bR);
  }

  // Monumental Classical Triumphal Arch closing the historic cobblestone vista
  const arch = new THREE.Group();
  const cream = mats.get('stuccoCream');
  const ochre = mats.get('stuccoOchre');
  const trimStone = mats.get('limestoneTrim');
  const baseStone = mats.get('stonePlinth');
  const brass = mats.get('brass');
  const addArchBox = (w, h, d, m, x, y, z) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    arch.add(mesh);
  };
  addArchBox(3.8, 1.8, 3.8, baseStone, -4.4, 0.9, 0);
  addArchBox(3.8, 1.8, 3.8, baseStone, 4.4, 0.9, 0);
  addArchBox(3.4, 6.8, 3.2, cream, -4.4, 5.2, 0);
  addArchBox(3.4, 6.8, 3.2, cream, 4.4, 5.2, 0);
  addArchBox(1.2, 3.4, 0.25, ochre, -4.4, 5.1, 1.56);
  addArchBox(1.2, 3.4, 0.25, ochre, 4.4, 5.1, 1.56);
  for (const cx of [-5.7, -3.1, 3.1, 5.7]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.33, 6.3, 12), trimStone);
    col.position.set(cx, 4.95, 1.65);
    col.castShadow = true;
    col.receiveShadow = true;
    arch.add(col);
    addArchBox(0.86, 0.34, 0.86, trimStone, cx, 8.2, 1.65);
    addArchBox(0.88, 0.36, 0.88, baseStone, cx, 1.9, 1.65);
  }
  const vaultRing = new THREE.Mesh(new THREE.TorusGeometry(2.72, 0.32, 10, 20, Math.PI), trimStone);
  vaultRing.position.set(0, 6.0, 1.56);
  arch.add(vaultRing);
  addArchBox(13.2, 2.35, 3.5, cream, 0, 9.6, 0);
  addArchBox(13.6, 0.45, 3.85, ochre, 0, 8.55, 0);
  addArchBox(14.2, 0.55, 4.15, trimStone, 0, 10.95, 0);
  addArchBox(7.8, 1.85, 3.0, cream, 0, 12.1, 0);
  addArchBox(8.3, 0.38, 3.35, baseStone, 0, 13.15, 0);
  const crest = new THREE.Mesh(new THREE.SphereGeometry(0.65, 12, 10), brass);
  crest.scale.set(1.6, 0.9, 0.8);
  crest.position.set(0, 13.85, 0);
  arch.add(crest);
  arch.position.set(0, 0, -46);
  g.add(arch);

  // Distant classical boulevard facade seen through the triumphal archway (closes horizon cleanly)
  const vistaBuilding = createHistoricBuilding(THREE, mats, {
    floors: 4,
    bays: 7,
    depth: 9,
    facadeMat: mats.get('stuccoOchre'),
    seed: 29,
  });
  vistaBuilding.position.set(0, 0, -68);
  g.add(vistaBuilding);

  // Ornate historic double-lantern streetlamps, bollards, overhead festoon cable, CC0 benches & planters
  const cableMat = mats.get('castIron');
  for (const z of [-24, -12, 0, 12]) {
    for (const dir of [-1, 1]) {
      const lamp = createStreetLamp(THREE, mats, 'historic');
      lamp.position.set(dir * 4.55, swY, z + (dir > 0 ? 1.1 : 0));
      g.add(lamp);

      const bol = createBollard(THREE, mats);
      bol.position.set(dir * 4.25, swY, z + 3.2);
      g.add(bol);
    }
    addOverheadCable(THREE, g, [-4.55, 4.4, z], [4.55, 4.4, z + 1.1], 0.42, cableMat);
  }

  for (const [bx, bz, rot] of [
    [-6.45, -6.2, Math.PI * 0.5 + 0.04],
    [6.4, -5.5, -Math.PI * 0.5 - 0.03],
    [-6.4, 6.4, Math.PI * 0.5 - 0.04],
    [6.45, 5.8, -Math.PI * 0.5 + 0.03],
  ]) {
    const bench = mountGlbOrFallback(
      THREE,
      assets,
      'painted_wooden_bench',
      { targetHeight: 0.86, anchor: 'bottom' },
      () => createParkBench(THREE, mats, 'historic'),
      26,
      58
    );
    bench.position.set(bx, swY, bz);
    bench.rotation.y = rot;
    g.add(bench);
    const bin = createTrashBin(THREE, mats);
    bin.position.set(bx, swY, bz + 1.45);
    bin.rotation.y = rot;
    g.add(bin);
  }

  // Carved stone classical pedestal urn planters & European sidewalk bistro café terrace (real CC0 outdoor table set + umbrellas!)
  for (const [px, pz, rot] of [[-7.0, -11.4, 0.3], [6.9, -0.8, 1.7], [7.0, -14.6, 2.6], [-6.95, 2.4, 1.1]]) {
    const urn = createStoneUrnPlanter(THREE, mats);
    urn.position.set(px, swY, pz);
    urn.rotation.y = rot;
    g.add(urn);
  }
  const cafeL = createCafeTableSet(THREE, mats, { umbrella: true, cream: false });
  cafeL.position.set(-6.35, swY, -1.8);
  cafeL.rotation.y = Math.PI * 0.5 + 0.08;
  g.add(cafeL);
  const cafeR = createCafeTableSet(THREE, mats, { umbrella: true, cream: true });
  cafeR.position.set(6.35, swY, -10.8);
  cafeR.rotation.y = -Math.PI * 0.5 - 0.1;
  g.add(cafeR);
  // Real CC0 Poly Haven slatted terrace table & chairs flanking the sunlit cafés
  for (const [tx, tz, rot] of [[-6.5, -9.2, Math.PI * 0.45], [6.5, -2.9, -Math.PI * 0.52]]) {
    const terrace = mountGlbOrFallback(
      THREE,
      assets,
      'outdoor_table_chair_set_01',
      { targetHeight: 0.92, anchor: 'bottom' },
      () => createCafeTableSet(THREE, mats, { umbrella: false, cream: true }),
      28,
      60
    );
    terrace.position.set(tx, swY, tz);
    terrace.rotation.y = rot;
    g.add(terrace);
  }

  // Vintage parked cars tucked cleanly along far cobblestone curb (zero obstruction of actor corridor!)
  const hCar1 = createCarSilhouette(THREE, mats, 'soviet', 'carEnamelNavy');
  hCar1.position.set(-2.6, 0, -16.5);
  hCar1.rotation.y = Math.PI + 0.03;
  g.add(hCar1);

  const hCar2 = createCarSilhouette(THREE, mats, 'soviet', 'carEnamelBurgundy');
  hCar2.position.set(2.65, 0, -25.4);
  hCar2.rotation.y = -0.025;
  g.add(hCar2);

  // European city bike rack near historic bookstore facade
  const histBike = createBikeRack(THREE, mats);
  histBike.position.set(6.8, swY, 2.2);
  histBike.rotation.y = -Math.PI * 0.5;
  g.add(histBike);

  if (assets?.hasGlb?.('utility_box_01')) {
    const ub = mountGlbOrFallback(THREE, assets, 'utility_box_01', { targetHeight: 1.32, anchor: 'bottom' }, null, 24, 52);
    ub.position.set(-7.8, swY, -16.8);
    ub.rotation.y = Math.PI * 0.5;
    g.add(ub);
  }

  // Realistic forked linden trees with organic seed/scale variation & cast-iron tree guards
  for (const [tx, tz, sc, seed] of [
    [-6.35, -18.4, 1.05, 201],
    [6.45, -17.2, 0.94, 202],
    [-6.25, 13.8, 1.08, 203],
    [6.35, 14.6, 0.98, 204],
  ]) {
    const t = createTree(THREE, mats, 'linden', sc, { seed });
    t.position.set(tx, swY, tz);
    t.rotation.y = seed * 0.87;
    g.add(t);
  }

  // Cast-iron manhole covers, cobblestone damp patches, reflective rain puddles & curb autumn leaves
  for (const [mx, mz] of [[1.95, -4.4], [-2.1, -15.2]]) {
    const mh = mountGlbOrFallback(
      THREE,
      assets,
      'water_manhole_cover',
      { targetWidth: 0.9, anchor: 'bottom', yOffset: 0.008 },
      () => createManholeCover(THREE, mats),
      22,
      46
    );
    mh.position.set(mx, 0, mz);
    g.add(mh);
  }

  const puddleMat = mats.get('wetPuddle');
  for (const [px, pz, rx, rz, rot] of [
    [-2.2, -3.2, 2.2, 3.6, 0.16],
    [2.1, -9.8, 2.0, 3.1, -0.2],
    [-1.8, -19.5, 2.4, 3.8, 0.08],
    [1.7, 2.8, 1.9, 2.7, -0.15],
  ]) {
    const puddle = new THREE.Mesh(new THREE.PlaneGeometry(rx, rz), puddleMat);
    puddle.rotation.x = -Math.PI * 0.5;
    puddle.rotation.z = rot;
    puddle.position.set(px, 0.012, pz);
    puddle.renderOrder = 2;
    g.add(puddle);
  }

  const leafMat = mats.get('fallenLeaves');
  for (const [lx, ly, lz, sc, rot] of [
    [-3.5, 0.014, -1.8, 1.5, 0.4],
    [3.6, 0.014, -7.2, 1.65, 1.7],
    [-5.6, swY + 0.012, -16.8, 1.8, 2.3],
    [5.7, swY + 0.012, 13.2, 1.7, 0.9],
    [-3.4, 0.014, -12.6, 1.55, 1.1],
  ]) {
    const patch = new THREE.Mesh(new THREE.PlaneGeometry(sc, sc), leafMat);
    patch.rotation.x = -Math.PI * 0.5;
    patch.rotation.z = rot;
    patch.position.set(lx, ly, lz);
    patch.renderOrder = 2;
    g.add(patch);
  }

  return { group: g, update: null };
}

/**
 * 3. Modern Business City District (Современный деловой квартал — upgraded 8/10)
 */
function buildModernCity(THREE, mats, options = {}) {
  const assets = options?.assets || null;
  const g = new THREE.Group();
  g.name = 'env-modern-city';

  addContinuousHorizonGround(THREE, g, mats.get('sidewalk'), -0.04, 260);

  const road = createRoadSection(THREE, mats, 'asphalt', {
    length: 120,
    roadWidth: 9.2,
    sidewalkWidth: 5.0,
    crosswalkZ: -7.0,
  });
  g.add(road);

  const swY = 0.14;

  // High-rise glass & steel towers with 4 distinct architectural silhouettes (stepped, diagrid, cantilever, chamfered)
  const bronzeGlass = mats.get('curtainGlassBronze');
  const towers = [
    { x: -16.8, z: -30.5, w: 14, d: 13, h: 34, rot: Math.PI * 0.5, bronze: false, style: 'diagrid' },
    { x: -16.4, z: -11.2, w: 14, d: 12, h: 24, rot: Math.PI * 0.5, bronze: true, style: 'cantilever' },
    { x: -16.9, z: 9.2, w: 15, d: 12, h: 29, rot: Math.PI * 0.5, bronze: false, style: 'stepped' },
    { x: 16.9, z: -28.4, w: 14, d: 12, h: 38, rot: -Math.PI * 0.5, bronze: true, style: 'chamfered' },
    { x: 16.5, z: -9.0, w: 14, d: 12, h: 23, rot: -Math.PI * 0.5, bronze: false, style: 'diagrid' },
    { x: 16.8, z: 11.4, w: 15, d: 12, h: 31, rot: -Math.PI * 0.5, bronze: true, style: 'cantilever' },
    { x: -12.5, z: -58, w: 16, d: 14, h: 46, rot: 0, bronze: true, style: 'stepped' },
    { x: 11.5, z: -64, w: 18, d: 14, h: 54, rot: 0, bronze: false, style: 'diagrid' },
    { x: -0.5, z: -76, w: 16, d: 14, h: 64, rot: 0, bronze: true, style: 'chamfered' },
  ];
  for (const t of towers) {
    const m = createModernTower(THREE, mats, {
      width: t.w,
      depth: t.d,
      height: t.h,
      style: t.style,
      glassMat: t.bronze ? bronzeGlass : undefined,
    });
    m.position.set(t.x, swY, t.z);
    m.rotation.y = t.rot;
    g.add(m);
  }

  // Modern glass bus shelter + bike rack + sleek contemporary lobby terrace tables (including real CC0 seating!)
  const shelter = createBusShelter(THREE, mats);
  shelter.position.set(7.6, swY, -3.2);
  shelter.rotation.y = -Math.PI * 0.5;
  g.add(shelter);

  const bikeRack = createBikeRack(THREE, mats);
  bikeRack.position.set(7.4, swY, 1.6);
  bikeRack.rotation.y = -Math.PI * 0.5;
  g.add(bikeRack);

  const modCafeL = createCafeTableSet(THREE, mats, { umbrella: true, cream: true });
  modCafeL.position.set(-7.6, swY, -9.2);
  modCafeL.rotation.y = Math.PI * 0.5;
  g.add(modCafeL);
  const modCafeR = createCafeTableSet(THREE, mats, { umbrella: true, cream: true });
  modCafeR.position.set(7.6, swY, -12.2);
  modCafeR.rotation.y = -Math.PI * 0.5;
  g.add(modCafeR);

  const modTerrace = mountGlbOrFallback(
    THREE,
    assets,
    'outdoor_table_chair_set_01',
    { targetHeight: 0.92, anchor: 'bottom' },
    () => createCafeTableSet(THREE, mats, { umbrella: false, cream: true }),
    26,
    58
  );
  modTerrace.position.set(-7.8, swY, 1.9);
  modTerrace.rotation.y = Math.PI * 0.48;
  g.add(modTerrace);

  // LED streetlamps, granite-coped architectural planters with birches & CC0 shrubs, benches & steel bollards
  for (const z of [-24, -10, 4, 18]) {
    const lL = createStreetLamp(THREE, mats, 'modern');
    lL.position.set(-5.2, swY, z);
    g.add(lL);

    const lR = createStreetLamp(THREE, mats, 'modern');
    lR.rotation.y = Math.PI;
    lR.position.set(5.2, swY, z + 1.2);
    g.add(lR);
  }

  for (const [px, pz, seed, shId] of [
    [-7.2, -14.2, 301, 'shrub_02'],
    [-7.3, -1.2, 302, 'shrub_03'],
    [-7.1, 12.2, 303, 'shrub_02'],
    [7.2, -16.4, 304, 'shrub_03'],
    [7.3, 8.2, 305, 'shrub_02'],
  ]) {
    const planter = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.55, 2.0), mats.get('graniteParapet'));
    planter.position.set(px, swY + 0.275, pz);
    planter.castShadow = true;
    planter.receiveShadow = true;
    g.add(planter);
    const coping = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.08, 2.14), mats.get('limestoneTrim'));
    coping.position.set(px, swY + 0.57, pz);
    coping.castShadow = true;
    coping.receiveShadow = true;
    g.add(coping);
    const tree = createTree(THREE, mats, 'birch', 0.92, { seed });
    tree.position.set(px, swY + 0.48, pz);
    g.add(tree);
    if (assets?.hasGlb?.(shId)) {
      const sh = mountGlbOrFallback(THREE, assets, shId, { targetHeight: 0.65, anchor: 'bottom' }, null, 24, 56);
      sh.position.set(px + 0.42, swY + 0.52, pz + 0.36);
      g.add(sh);
    }
  }

  for (const [bx, bz, rot] of [[-7.6, -5.2, Math.PI * 0.5], [-7.6, 5.2, Math.PI * 0.5], [7.5, 4.8, -Math.PI * 0.5]]) {
    const bench = mountGlbOrFallback(
      THREE,
      assets,
      'painted_wooden_bench',
      { targetHeight: 0.86, anchor: 'bottom' },
      () => createParkBench(THREE, mats, 'modern'),
      26,
      58
    );
    bench.position.set(bx, swY, bz);
    bench.rotation.y = rot;
    g.add(bench);
    const bin = createTrashBin(THREE, mats);
    bin.position.set(bx, swY, bz + 1.45);
    g.add(bin);
  }

  if (assets?.hasGlb?.('utility_box_01')) {
    const ub = mountGlbOrFallback(THREE, assets, 'utility_box_01', { targetHeight: 1.38, anchor: 'bottom' }, null, 24, 54);
    ub.position.set(8.6, swY, -10.8);
    ub.rotation.y = -Math.PI * 0.5;
    g.add(ub);
  }

  for (let i = 0; i < 4; i++) {
    const b1 = createBollard(THREE, mats);
    b1.position.set(-5.1, swY, -8.8 + i * 1.2);
    g.add(b1);
    const b2 = createBollard(THREE, mats);
    b2.position.set(5.1, swY, -8.8 + i * 1.2);
    g.add(b2);
  }

  // Diverse contemporary street traffic: silver executive sedan, navy urban SUV, burgundy fastback
  const c1 = createCarSilhouette(THREE, mats, 'modern', 'carEnamelSilver');
  c1.position.set(-3.1, 0, -16.5);
  c1.rotation.y = Math.PI + 0.02;
  g.add(c1);
  const c2 = createCarSilhouette(THREE, mats, 'suv', 'carEnamelNavy');
  c2.position.set(3.15, 0, -11.4);
  c2.rotation.y = -0.02;
  g.add(c2);
  const c3 = createCarSilhouette(THREE, mats, 'modern', 'carEnamelBurgundy');
  c3.position.set(3.1, 0, 5.5);
  c3.rotation.y = -0.015;
  g.add(c3);

  const tlL = createTrafficLight(THREE, mats);
  tlL.position.set(-5.15, swY, -5.2);
  g.add(tlL);
  const tlR = createTrafficLight(THREE, mats);
  tlR.position.set(5.15, swY, -9.2);
  tlR.rotation.y = Math.PI;
  g.add(tlR);

  for (const [mx, mz] of [[-2.3, -3.0], [2.4, -13.5]]) {
    const mh = mountGlbOrFallback(
      THREE,
      assets,
      'water_manhole_cover',
      { targetWidth: 0.92, anchor: 'bottom', yOffset: 0.008 },
      () => createManholeCover(THREE, mats),
      22,
      46
    );
    mh.position.set(mx, 0, mz);
    g.add(mh);
  }

  // Subtle asphalt wear patches & cracks along busy metropolitan lanes
  for (const [ax, az, aw, ad, rot, mName] of [
    [-1.6, -12.2, 2.2, 1.5, 0.1, 'asphaltPatch'],
    [1.4, -22.5, 2.6, 1.8, -0.18, 'asphaltPatch'],
    [0.8, -4.5, 2.0, 2.2, 0.42, 'asphaltCrack'],
  ]) {
    const dec = new THREE.Mesh(new THREE.PlaneGeometry(aw, ad), mats.get(mName));
    dec.rotation.x = -Math.PI * 0.5;
    dec.rotation.z = rot;
    dec.position.set(ax, 0.008, az);
    dec.renderOrder = 1;
    g.add(dec);
  }

  const puddleMat = mats.get('wetPuddle');
  for (const [px, pz, rx, rz, rot] of [
    [-2.6, -1.8, 2.3, 3.8, 0.12],
    [2.5, -10.8, 2.2, 3.5, -0.18],
    [-2.2, -21.2, 2.4, 3.6, 0.05],
  ]) {
    const puddle = new THREE.Mesh(new THREE.PlaneGeometry(rx, rz), puddleMat);
    puddle.rotation.x = -Math.PI * 0.5;
    puddle.rotation.z = rot;
    puddle.position.set(px, 0.012, pz);
    puddle.renderOrder = 2;
    g.add(puddle);
  }

  return { group: g, update: null };
}

/**
 * 4. Detailed Executive Study & Library Interior (Детализированный кабинет и библиотека)
 */
function buildExecutiveStudy(THREE, mats, options = {}) {
  const assets = options?.assets || null;
  const g = new THREE.Group();
  g.name = 'env-executive-study';

  const roomW = 9.4;
  const roomD = 10.6;
  const roomH = 4.25;
  const halfW = roomW * 0.5;
  const halfD = roomD * 0.5;

  const walnut = mats.get('woodWalnut');
  const plaster = mats.get('interiorPlaster');
  const ceilingMat = mats.get('ceilingPlaster');
  const trim = mats.get('limestoneTrim');
  const brass = mats.get('brass');

  const addM = (w, h, d, m, x, y, z, shadow = true) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    mesh.position.set(x, y, z);
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    g.add(mesh);
    return mesh;
  };

  // Photo-scanned Herringbone Oak Parquet floor at y = 0 + woven Persian rug (+0.022m offset)
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(roomW, roomD), mats.get('parquet'));
  floor.rotation.x = -Math.PI * 0.5;
  floor.position.y = 0;
  floor.receiveShadow = true;
  g.add(floor);

  addM(4.1, 0.024, 5.1, mats.get('studyRug'), -0.1, 0.012, -0.35, false);

  // Coffered walnut ceiling beams & recessed plaster ceiling
  addM(roomW, 0.16, roomD, ceilingMat, 0, roomH + 0.08, 0, false);
  for (const bz of [-3.3, 0, 3.3]) {
    addM(roomW - 0.18, 0.24, 0.26, walnut, 0, roomH - 0.12, bz, false);
  }
  for (const bx of [-2.45, 2.45]) {
    addM(0.24, 0.24, roomD - 0.18, walnut, bx, roomH - 0.12, 0, false);
  }

  // Architectural wall builder with 3D recessed walnut boiserie stiles, crown molding,
  // deep window reveals, sculpted 3D pleated velvet drapes, and golden diagonal sunbeams
  const buildWall = (w, x, z, rotY, hasWindows = false) => {
    const wg = new THREE.Group();
    wg.position.set(x, 0, z);
    wg.rotation.y = rotY;
    const wb = (bw, bh, bd, m, bx, by, bz, sh = true) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), m);
      mesh.position.set(bx, by, bz);
      mesh.castShadow = sh;
      mesh.receiveShadow = true;
      wg.add(mesh);
    };
    wb(w, roomH, 0.24, plaster, 0, roomH * 0.5, -0.12, false);
    // Lower walnut boiserie wainscoting + 3D raised panel vertical stiles
    wb(w, 1.32, 0.06, mats.get('boiserie'), 0, 0.66, 0.03, false);
    const panelStep = 1.48;
    for (let px = -w * 0.45; px <= w * 0.46; px += panelStep) {
      wb(0.08, 1.14, 0.08, walnut, px, 0.68, 0.045, false);
    }
    wb(w, 0.18, 0.11, walnut, 0, 0.09, 0.055, false);
    wb(w, 0.095, 0.12, walnut, 0, 1.34, 0.06, false);
    wb(w, 0.16, 0.16, trim, 0, roomH - 0.08, 0.08, false);

    if (hasWindows) {
      for (const wx of [-2.95, 2.95]) {
        // Deep 0.22m architectural window recess + glowing golden-hour daylight glass + crisp walnut mullions
        wb(2.08, 2.5, 0.18, walnut, wx, 2.54, 0.05, false);
        wb(1.72, 2.22, 0.05, mats.get('studyWindowDaylight'), wx, 2.54, 0.11, false);
        wb(0.065, 2.22, 0.11, walnut, wx, 2.54, 0.13, false);
        wb(1.72, 0.065, 0.11, walnut, wx, 2.74, 0.13, false);
        wb(1.72, 0.055, 0.11, walnut, wx, 2.12, 0.13, false);
        wb(2.26, 0.1, 0.26, walnut, wx, 1.35, 0.12, false);

        // Brass rod + finials + wide lush sculpted burgundy velvet drapes (ZERO box curtains!)
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 2.96, 10), brass);
        rod.rotation.z = Math.PI * 0.5;
        rod.position.set(wx, 3.92, 0.22);
        wg.add(rod);
        for (const side of [-1, 1]) {
          const finial = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), brass);
          finial.position.set(wx + side * 1.5, 3.92, 0.22);
          wg.add(finial);
          const drape = createSculptedDrapery(THREE, mats, 0.78, 2.96, 6, side);
          drape.position.set(wx + side * 1.06, 2.44, 0.19);
          wg.add(drape);
        }
      }
    }
    g.add(wg);
  };

  buildWall(roomW, 0, -halfD, 0, false);
  buildWall(roomD, -halfW, 0, Math.PI * 0.5, true);
  buildWall(roomD, halfW, 0, -Math.PI * 0.5, false);
  buildWall(roomW, 0, halfD, Math.PI, false);

  // Golden afternoon volumetric sunbeams slanting in from the left tall windows across the parquet!
  for (const wz of [-2.85, 2.85]) {
    const beam = createSunbeamShaft(THREE, mats, 1.75, 5.2, 'sunbeamWarm');
    beam.position.set(-halfW + 2.25, 1.85, wz + 0.15);
    beam.rotation.z = 0.72;
    beam.rotation.y = 0.14;
    g.add(beam);
  }

  // Carved veined marble & walnut fireplace centered on left wall + warm flickering hearth PointLight
  // Omit procedural clock when CC0 mantel_clock_01 is loaded so zero double-clock Z-fighting occurs!
  const fireplace = createFireplaceMantel(THREE, mats, {
    includeClock: !assets?.hasGlb?.('mantel_clock_01'),
  });
  fireplace.rotation.y = Math.PI * 0.5;
  fireplace.position.set(-halfW + 0.18, 0, 0);
  g.add(fireplace);

  const hearthLight = new THREE.PointLight(0xff8936, 3.4, 7.5, 1.6);
  hearthLight.position.set(-halfW + 0.85, 0.65, 0);
  g.add(hearthLight);

  // Warm turned-wood & brass standing floor lamp beside fireside reading armchair
  const studyFloorLamp = createFloorLamp(THREE, mats, { withLight: true });
  studyFloorLamp.position.set(-3.45, 0, -2.05);
  g.add(studyFloorLamp);

  // Real CC0 mantel_clock_01 perched cleanly on the fireplace mantel shelf + ornate_mirror_01 above it!
  if (assets?.hasGlb?.('mantel_clock_01')) {
    const clock = assets.instantiateGlb('mantel_clock_01', { targetHeight: 0.34, anchor: 'bottom' });
    if (clock) {
      clock.position.set(-halfW + 0.3, 1.57, 0);
      clock.rotation.y = Math.PI * 0.5;
      g.add(clock);
    }
  }
  if (assets?.hasGlb?.('ornate_mirror_01')) {
    const mirror = assets.instantiateGlb('ornate_mirror_01', { targetHeight: 1.32, anchor: 'center' });
    if (mirror) {
      mirror.position.set(-halfW + 0.13, 2.66, 0);
      mirror.rotation.y = Math.PI * 0.5;
      g.add(mirror);
    }
  } else {
    addM(0.08, 1.05, 1.48, brass, -halfW + 0.08, 2.48, 0, false);
    addM(0.05, 0.88, 1.3, mats.get('oilPainting'), -halfW + 0.11, 2.48, 0, false);
  }

  // Brass wall sconces flanking the fireplace
  for (const sz of [-1.32, 1.32]) {
    const sc = createWallSconce(THREE, mats);
    sc.rotation.y = Math.PI * 0.5;
    sc.position.set(-halfW + 0.05, 2.28, sz);
    g.add(sc);
  }

  // Real CC0 wooden_bookshelf_worn bookcases flush against back & right walls, asymmetrically stocked!
  const bookAccentMats = [
    mats.get('sovietRed'),
    mats.get('leatherGreen'),
    mats.get('leatherBrown'),
    mats.get('sovietBlueTrim'),
    mats.get('stuccoOchre'),
  ];
  const mountBookshelf = (x, z, rotY, seed) => {
    const shelf = mountGlbOrFallback(
      THREE,
      assets,
      'wooden_bookshelf_worn',
      { targetHeight: 2.38, anchor: 'bottom' },
      () => createBookshelf(THREE, mats, seed),
      20
    );
    shelf.position.set(x, 0, z);
    shelf.rotation.y = rotY;
    g.add(shelf);

    // Asymmetrically stock shelves with real CC0 encyclopedia sets + varied leather folio stacks & brass bookends
    if (assets?.hasGlb?.('wooden_bookshelf_worn') && assets?.hasGlb?.('book_encyclopedia_set_01')) {
      const srng = createSeededRng(seed * 73);
      for (const sy of [0.16, 0.61, 1.06, 1.51, 1.94]) {
        // Place 1–2 offset CC0 encyclopedia sets across the shelf width (breaks identical center symmetry!)
        const primaryX = (srng() - 0.5) * 0.52;
        const hScale = 0.24 + srng() * 0.06;
        const books = assets.instantiateGlb('book_encyclopedia_set_01', { targetHeight: hScale, anchor: 'bottom' });
        if (books) {
          books.position.set(primaryX, sy, 0.03);
          books.rotation.y = (srng() - 0.5) * 0.12;
          shelf.add(books);
        }
        // Fill remaining space on the opposite side with varied vintage leather volumes & decorative brass accents
        const fillSide = primaryX >= 0 ? -1 : 1;
        let cursor = fillSide * 0.56;
        for (let k = 0; k < 5; k++) {
          const bw = 0.032 + srng() * 0.025;
          const bh = 0.2 + srng() * 0.1;
          const bd = 0.17 + srng() * 0.05;
          const bm = bookAccentMats[Math.floor(srng() * bookAccentMats.length)];
          const vol = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), bm);
          vol.position.set(cursor, sy + bh * 0.5, 0.02);
          vol.rotation.z = k === 4 ? -fillSide * 0.18 : (srng() - 0.5) * 0.04;
          vol.castShadow = true;
          shelf.add(vol);
          cursor -= fillSide * (bw + 0.012);
        }
      }
    }
  };

  for (const [bx, seed] of [[-2.95, 101], [0, 102], [2.95, 103]]) {
    mountBookshelf(bx, -halfD + 0.34, 0, seed);
  }
  for (const [bz, seed] of [[-2.75, 201], [2.85, 202]]) {
    mountBookshelf(halfW - 0.34, bz, -Math.PI * 0.5, seed);
  }

  // Framed classical Russian landscape oil painting on back wall (uses real CC0 fancy_picture_frame_01!)
  if (assets?.hasGlb?.('fancy_picture_frame_01')) {
    const frame = assets.instantiateGlb('fancy_picture_frame_01', { targetHeight: 1.24, anchor: 'center' });
    if (frame) {
      frame.position.set(0, 3.24, -halfD + 0.1);
      g.add(frame);
    }
    addM(1.24, 0.88, 0.03, mats.get('oilPainting'), 0, 3.24, -halfD + 0.085, false);
  } else {
    addM(1.62, 1.12, 0.08, brass, 0, 3.28, -halfD + 0.07, false);
    addM(1.42, 0.92, 0.05, mats.get('oilPainting'), 0, 3.28, -halfD + 0.095, false);
  }

  // Executive Study Desk cleanly BEHIND actor corridor (z = -3.4), enhanced with CC0 books & marble bust!
  const desk = createStudyDesk(THREE, mats);
  desk.position.set(0, 0, -3.4);
  g.add(desk);

  if (assets?.hasGlb?.('book_encyclopedia_set_01')) {
    const deskBooks = assets.instantiateGlb('book_encyclopedia_set_01', { targetHeight: 0.25, anchor: 'bottom' });
    if (deskBooks) {
      deskBooks.position.set(0.58, 0.81, -3.55);
      deskBooks.rotation.y = -0.35;
      g.add(deskBooks);
    }
  }

  // Real CC0 ArmChair_01 behind desk + asymmetrically angled fireside armchairs (ACTOR_CORRIDOR x ∈ [-1.6, 1.6] 100% open!)
  const execChair = mountGlbOrFallback(
    THREE,
    assets,
    'ArmChair_01',
    { targetHeight: 0.98, anchor: 'bottom' },
    () => createArmchair(THREE, mats),
    20
  );
  execChair.position.set(0.06, 0, -4.18);
  g.add(execChair);

  const chairL = mountGlbOrFallback(
    THREE,
    assets,
    'ArmChair_01',
    { targetHeight: 0.96, anchor: 'bottom' },
    () => createArmchair(THREE, mats),
    20
  );
  chairL.position.set(-2.78, 0, -1.18);
  chairL.rotation.y = Math.PI * 0.36;
  g.add(chairL);

  const chairR = mountGlbOrFallback(
    THREE,
    assets,
    'ArmChair_01',
    { targetHeight: 0.96, anchor: 'bottom' },
    () => createArmchair(THREE, mats),
    20
  );
  chairR.position.set(2.55, 0, -2.05);
  chairR.rotation.y = -Math.PI * 0.56;
  g.add(chairR);

  // Real CC0 Sofa_01 against right library wall facing the marble fireplace!
  if (assets?.hasGlb?.('Sofa_01')) {
    const sofa = assets.instantiateGlb('Sofa_01', { targetHeight: 0.94, anchor: 'bottom' });
    if (sofa) {
      sofa.position.set(3.38, 0, 0.22);
      sofa.rotation.y = -Math.PI * 0.5;
      g.add(sofa);
    }
  }

  // Real CC0 CoffeeTable_01 by the fireplace + encyclopedia stack on top!
  const coffeeTable = mountGlbOrFallback(
    THREE,
    assets,
    'CoffeeTable_01',
    { targetHeight: 0.48, anchor: 'bottom' },
    () => {
      const st = new THREE.Group();
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.04, 14), walnut);
      top.position.y = 0.54;
      top.castShadow = true;
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.14, 0.52, 10), walnut);
      leg.position.y = 0.26;
      st.add(top, leg);
      return st;
    },
    20
  );
  coffeeTable.position.set(-2.62, 0, 0.45);
  coffeeTable.rotation.y = Math.PI * 0.5 + 0.12;
  g.add(coffeeTable);

  if (assets?.hasGlb?.('book_encyclopedia_set_01')) {
    const tblBooks = assets.instantiateGlb('book_encyclopedia_set_01', { targetHeight: 0.24, anchor: 'bottom' });
    if (tblBooks) {
      tblBooks.position.set(-2.62, 0.48, 0.42);
      tblBooks.rotation.y = 0.65;
      g.add(tblBooks);
    }
  }

  // Real CC0 WoodenTable_02 side pedestal + marble_bust_01 sculpture + antique brass floor globe
  if (assets?.hasGlb?.('WoodenTable_02')) {
    const sideTbl = assets.instantiateGlb('WoodenTable_02', { targetHeight: 0.78, anchor: 'bottom' });
    if (sideTbl) {
      sideTbl.position.set(-2.95, 0, -3.55);
      sideTbl.rotation.y = 0.25;
      g.add(sideTbl);
    }
  }
  if (assets?.hasGlb?.('marble_bust_01')) {
    const bust = assets.instantiateGlb('marble_bust_01', { targetHeight: 0.54, anchor: 'bottom' });
    if (bust) {
      bust.position.set(-2.95, 0.78, -3.55);
      bust.rotation.y = Math.PI * 0.24;
      g.add(bust);
    }
  }

  const globe = createDeskGlobe(THREE, mats);
  globe.position.set(2.48, 0, -3.55);
  g.add(globe);

  // Real CC0 Chandelier_01 suspended cleanly from coffered ceiling (anchored at top, high above actor head!)
  const chand = mountGlbOrFallback(
    THREE,
    assets,
    'Chandelier_01',
    { targetHeight: 1.02, anchor: 'top' },
    () => createChandelier(THREE, mats),
    24
  );
  chand.position.set(0, roomH, -0.65);
  g.add(chand);

  const chandGlow = new THREE.PointLight(0xffdfb0, 2.2, 11.5, 1.4);
  chandGlow.position.set(0, roomH - 1.15, -0.65);
  g.add(chandGlow);

  return { group: g, update: null };
}

/**
 * 5. Russian Village & Countryside (Русская деревня — upgraded 8/10 with sunken dirt road, CC0 flora & rocks)
 */
function buildRussianVillage(THREE, mats, options = {}) {
  const assets = options?.assets || null;
  const g = new THREE.Group();
  g.name = 'env-russian-village';

  // Rolling photo-PBR forest/meadow countryside extending continuously into horizon fog
  const terrain = createSculptedTerrain(THREE, mats.get('forestFloor'), 220, 220, 64, 64, villageHeightAt);
  g.add(terrain);

  // Organic packed-earth country lane whose irregular shoulders sink smoothly beneath terrain (flat y = 0 in corridor!)
  const roadW = 5.4;
  const laneGeo = new THREE.PlaneGeometry(roadW, 114, 12, 60);
  laneGeo.rotateX(-Math.PI * 0.5);
  const lPos = laneGeo.attributes.position;
  for (let i = 0; i < lPos.count; i++) {
    const lx = lPos.getX(i);
    const lz = lPos.getZ(i);
    const edgeRatio = Math.min(1, Math.abs(lx) / (roadW * 0.5));
    const widthNoise = 0.88 + Math.sin(lz * 0.34 + 0.5) * 0.12 + Math.cos(lz * 0.9) * 0.06;
    const wx = lx * widthNoise;
    const dip = edgeRatio < 0.58 ? 0.02 : 0.02 - Math.pow((edgeRatio - 0.58) / 0.42, 1.6) * 0.095;
    lPos.setX(i, wx);
    lPos.setY(i, villageHeightAt(wx, lz) + dip);
  }
  laneGeo.computeVertexNormals();
  const laneMesh = new THREE.Mesh(laneGeo, mats.get('dirtTrack'));
  laneMesh.receiveShadow = true;
  g.add(laneMesh);

  // Traditional log izba cottages lining both sides with aged desaturated heritage shutters & varied roofs
  const izbas = [
    { x: -10.5, z: -18.2, rot: Math.PI * 0.48, w: 6.8, d: 7.8, trim: 'agedShutterBlue', roof: 'roofSlate' },
    { x: -11.2, z: -2.4, rot: Math.PI * 0.52, w: 6.4, d: 7.4, trim: 'agedShutterOchre', roof: 'roofGreenMetal' },
    { x: -10.8, z: 14.5, rot: Math.PI * 0.46, w: 7.0, d: 7.6, trim: 'agedShutterGreen', roof: 'roofSlate' },
    { x: 10.6, z: -22.4, rot: -Math.PI * 0.52, w: 6.8, d: 7.6, trim: 'agedShutterGreen', roof: 'roofGreenMetal' },
    { x: 11.0, z: -5.5, rot: -Math.PI * 0.48, w: 6.6, d: 7.8, trim: 'agedShutterBlue', roof: 'roofSlate' },
    { x: 10.8, z: 11.5, rot: -Math.PI * 0.5, w: 6.5, d: 7.2, trim: 'agedShutterOchre', roof: 'roofSlate' },
  ];
  for (const iz of izbas) {
    const house = createVillageIzba(THREE, mats, {
      width: iz.w,
      depth: iz.d,
      trimMat: mats.get(iz.trim),
      roofMat: mats.get(iz.roof),
      assets,
    });
    house.position.set(iz.x, villageHeightAt(iz.x, iz.z), iz.z);
    house.rotation.y = iz.rot;
    g.add(house);
  }

  // Weathered wooden picket fences with natural hand-built sag/yaw variation & yard gate openings
  const fenceRng = createSeededRng(5091);
  for (let z = -28; z <= 18; z += 3.3) {
    // Leave yard opening on left for wooden gate + cart around z = -10.5, and on right for well around z = -5.5
    if (Math.abs(z + 10.5) > 2.0) {
      const fL = createPicketFenceSegment(THREE, mats, 3.25, 1.06 + (fenceRng() - 0.5) * 0.1);
      fL.rotation.y = Math.PI * 0.5 + (fenceRng() - 0.5) * 0.04;
      fL.rotation.z = (fenceRng() - 0.5) * 0.035;
      fL.position.set(-4.65 + (fenceRng() - 0.5) * 0.14, 0, z);
      g.add(fL);
    }

    if (Math.abs(z + 5.5) > 2.2) {
      const fR = createPicketFenceSegment(THREE, mats, 3.25, 1.08 + (fenceRng() - 0.5) * 0.1);
      fR.rotation.y = Math.PI * 0.5 + (fenceRng() - 0.5) * 0.04;
      fR.rotation.z = (fenceRng() - 0.5) * 0.035;
      fR.position.set(4.65 + (fenceRng() - 0.5) * 0.14, 0, z);
      g.add(fR);
    }
  }

  // Traditional Russian timber double yard gate (ворота) + loaded horse-drawn farm cart (телега)
  const gateCart = createVillageGateAndCart(THREE, mats);
  gateCart.position.set(-4.85, 0, -10.5);
  gateCart.rotation.y = Math.PI * 0.5;
  g.add(gateCart);

  // Signature wooden water well + real CC0 wooden bucket + CC0 painted wooden bench + harvest crates + firewood stacks
  const well = createWoodenWell(THREE, mats);
  well.position.set(6.2, 0, -5.6);
  well.rotation.y = -0.35;
  g.add(well);

  const wellBucket = mountGlbOrFallback(THREE, assets, 'wooden_bucket_01', { targetHeight: 0.36, anchor: 'bottom' }, null, 20, 44);
  if (wellBucket && wellBucket.children.length > 0) {
    wellBucket.position.set(5.35, 0, -4.95);
    wellBucket.rotation.y = 0.65;
    g.add(wellBucket);
  }
  const porchBucket = mountGlbOrFallback(THREE, assets, 'wooden_bucket_01', { targetHeight: 0.34, anchor: 'bottom' }, null, 20, 44);
  if (porchBucket && porchBucket.children.length > 0) {
    porchBucket.position.set(-5.85, 0, -2.9);
    g.add(porchBucket);
  }

  for (const [cx, cz, sc, rot] of [
    [-5.95, -1.4, 0.54, 0.25],
    [5.85, -9.4, 0.52, -0.35],
    [6.35, -9.1, 0.46, 0.18],
  ]) {
    const cr = mountGlbOrFallback(THREE, assets, 'wooden_crate_01', { targetHeight: sc, anchor: 'bottom' }, null, 22, 48);
    if (cr && cr.children.length > 0) {
      cr.position.set(cx, villageHeightAt(cx, cz), cz);
      cr.rotation.y = rot;
      g.add(cr);
    }
  }

  // Rural weathered olive UAZ "Bukhanka" van parked beside right izba gate (adds unmistakable rural scale & life!)
  const villageVan = createCarSilhouette(THREE, mats, 'van', 'carEnamelForest');
  villageVan.position.set(6.6, villageHeightAt(6.6, -15.2), -15.2);
  villageVan.rotation.y = -0.22;
  g.add(villageVan);

  const bench = mountGlbOrFallback(
    THREE,
    assets,
    'painted_wooden_bench',
    { targetHeight: 0.86, anchor: 'bottom' },
    () => createParkBench(THREE, mats, 'soviet'),
    26,
    58
  );
  bench.position.set(-3.95, 0, -4.4);
  bench.rotation.y = Math.PI * 0.5 + 0.04;
  g.add(bench);

  const woodpileL = createFirewoodStack(THREE, mats);
  woodpileL.position.set(-6.4, 0, -0.5);
  woodpileL.rotation.y = Math.PI * 0.5;
  g.add(woodpileL);

  const woodpileR = createFirewoodStack(THREE, mats);
  woodpileR.position.set(6.5, 0, -10.8);
  woodpileR.rotation.y = -Math.PI * 0.5;
  g.add(woodpileR);

  // Real CC0 boulders, stumps, deadwood log, 3D ferns & wild shrubs with 3-tier mobile LOD
  for (const [rx, rz, h, rot, seed] of [
    [-5.6, -13.5, 0.95, 0.5, 51],
    [5.8, -1.8, 0.88, 2.2, 52],
  ]) {
    const r = mountGlbOrFallback(
      THREE,
      assets,
      'rock_moss_set_01',
      { targetHeight: h, anchor: 'bottom', yOffset: -0.08 },
      () => createMossyRockCluster(THREE, mats, seed),
      26,
      58
    );
    r.position.set(rx, villageHeightAt(rx, rz), rz);
    r.rotation.y = rot;
    g.add(r);
  }
  if (assets?.hasGlb?.('tree_stump_01')) {
    const st = mountGlbOrFallback(THREE, assets, 'tree_stump_01', { targetHeight: 0.65, anchor: 'bottom', yOffset: -0.05 }, null, 24, 54);
    st.position.set(5.4, 0, -3.4);
    g.add(st);
  }
  const vLog = mountGlbOrFallback(
    THREE,
    assets,
    'dead_tree_trunk',
    { targetWidth: 2.9, anchor: 'bottom', yOffset: -0.06 },
    () => createFallenLog(THREE, mats, 2.9),
    28,
    58
  );
  vLog.position.set(-6.2, 0, -14.8);
  vLog.rotation.y = 0.35;
  g.add(vLog);

  // Rustic 10-spoke wooden wagon wheel leaning naturally against left picket fence
  const cartwheel = createWoodenCartwheel(THREE, mats, 0.58);
  cartwheel.position.set(-4.35, 0.56, -1.8);
  cartwheel.rotation.set(0, Math.PI * 0.5, -0.18);
  g.add(cartwheel);

  // Wooden utility poles with white porcelain insulators + sagging wires along the village lane
  const wireMat = mats.get('castIron');
  const insulatorMat = mats.get('paperCream');
  const poleZs = [-26, -10, 6, 22];
  for (let i = 0; i < poleZs.length; i++) {
    const pz = poleZs[i];
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.14, 6.2, 8), mats.get('woodWeathered'));
    pole.position.set(-4.2, 3.1, pz);
    pole.castShadow = true;
    g.add(pole);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.08, 0.08), mats.get('woodWeathered'));
    bar.position.set(-4.2, 5.8, pz);
    g.add(bar);
    for (const ix of [-4.55, -3.85]) {
      const ins = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.045, 0.11, 8), insulatorMat);
      ins.position.set(ix, 5.88, pz);
      g.add(ins);
    }
    if (i > 0) {
      addOverheadCable(THREE, g, [-4.55, 5.88, poleZs[i - 1]], [-4.55, 5.88, pz], 0.42, wireMat);
      addOverheadCable(THREE, g, [-3.85, 5.88, poleZs[i - 1]], [-3.85, 5.88, pz], 0.42, wireMat);
    }
  }

  // Instanced curved-bough birch & spruce tree grove closing the rolling countryside horizon
  const rng = createSeededRng(5051);
  const treePlacements = [];
  for (let i = 0; i < 86; i++) {
    const side = rng() > 0.5 ? 1 : -1;
    const x = side * (14.5 + rng() * 44);
    const z = -54 + rng() * 88;
    const isHorizon = i >= 60;
    const tx = isHorizon ? (rng() - 0.5) * 64 : x;
    const tz = isHorizon ? -40 - rng() * 28 : z;
    treePlacements.push({
      species: rng() > 0.42 ? 'birch' : 'spruce',
      x: tx,
      y: villageHeightAt(tx, tz) - 0.08,
      z: tz,
      scale: 0.88 + rng() * 0.48,
      rot: rng() * Math.PI * 2,
      tint: (rng() - 0.5) * 1.4,
    });
  }
  // Dense birch & spruce treeline directly across the far road bend so the lane winds seamlessly into forest (ZERO horizon gap!)
  for (let i = 0; i < 42; i++) {
    const tx = (rng() - 0.5) * 38;
    const tz = -31 - rng() * 26;
    treePlacements.push({
      species: rng() > 0.35 ? 'spruce' : 'birch',
      x: tx,
      y: villageHeightAt(tx, tz) - 0.08,
      z: tz,
      scale: 1.12 + rng() * 0.62,
      rot: rng() * Math.PI * 2,
      tint: (rng() - 0.5) * 1.4,
    });
  }
  for (const [hx, hz, sp, sc, seed] of [
    [-6.4, -9.8, 'birch', 1.12, 501],
    [6.6, -15.2, 'birch', 1.04, 502],
    [-6.8, 6.4, 'spruce', 1.14, 503],
  ]) {
    const ht = createTree(THREE, mats, sp, sc, { seed });
    ht.position.set(hx, villageHeightAt(hx, hz), hz);
    g.add(ht);
  }
  g.add(createInstancedForestGrove(THREE, mats, treePlacements));

  // Real CC0 shrubs & ferns along picket fences + instanced understory meadow greenery
  for (let i = 0; i < 14; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const sx = side * (4.9 + rng() * 3.2);
    const sz = -22 + i * 2.6;
    if (Math.abs(sx - 6.2) < 2.0 && Math.abs(sz + 5.6) < 2.0) continue;
    const sid = i % 3 === 0 ? 'fern_02' : i % 2 === 0 ? 'shrub_02' : 'shrub_03';
    if (assets?.hasGlb?.(sid)) {
      const fl = mountGlbOrFallback(THREE, assets, sid, { targetHeight: 0.72 + rng() * 0.45, anchor: 'bottom', yOffset: -0.04 }, null, 22, 50);
      fl.position.set(sx, villageHeightAt(sx, sz), sz);
      fl.rotation.y = rng() * Math.PI * 2;
      g.add(fl);
    }
  }

  const villageShrubs = [];
  for (let i = 0; i < 64; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const x = side * (4.35 + rng() * 5.2);
    const z = -28 + rng() * 44;
    if (Math.abs(x - 6.2) < 1.8 && Math.abs(z + 5.6) < 1.8) continue;
    villageShrubs.push({
      x,
      y: villageHeightAt(x, z) - 0.04,
      z,
      scale: 0.55 + rng() * 0.65,
      rot: rng() * Math.PI * 2,
      tint: (rng() - 0.5) * 1.4,
    });
  }
  g.add(createInstancedUnderstory(THREE, mats, villageShrubs));

  // Natural meadow wildflower patches softening picket fence lines & water well yard
  for (const [fx, fz, seed] of [
    [-4.3, -15.5, 511],
    [-4.2, -9.2, 512],
    [-4.1, -2.8, 513],
    [-4.3, 3.6, 514],
    [4.2, -14.0, 515],
    [4.3, -8.2, 516],
    [5.1, -4.4, 517],
    [4.2, -0.8, 518],
    [4.3, 4.5, 519],
    [-5.2, -6.4, 520],
  ]) {
    const wf = createWildflowerPatch(THREE, mats, seed);
    wf.position.set(fx, villageHeightAt(fx, fz), fz);
    g.add(wf);
  }

  // Rain puddle & fallen autumn leaves softening the village lane
  const puddle = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 3.2), mats.get('wetPuddle'));
  puddle.rotation.x = -Math.PI * 0.5;
  puddle.position.set(-1.3, 0.025, -8.5);
  puddle.renderOrder = 2;
  g.add(puddle);

  return { group: g, update: null };
}

/**
 * 6. Pine & Birch Forest with Trail & Footbridge (Хвойно-берёзовый лес и тропа)
 */
function buildPineForest(THREE, mats, options = {}) {
  const assets = options?.assets || null;
  const g = new THREE.Group();
  g.name = 'env-pine-forest';

  // Sculpted continuous woodland terrain (photo-scanned forest_floor PBR)
  const terrain = createSculptedTerrain(THREE, mats.get('forestFloor'), 220, 220, 72, 72, forestHeightAt);
  g.add(terrain);

  // Organic winding packed-earth trail whose irregular margins sink smoothly under forestFloor (ZERO straight edges!)
  const trailWidth = 3.5;
  const trailGeo = new THREE.PlaneGeometry(trailWidth, 74, 12, 60);
  trailGeo.rotateX(-Math.PI * 0.5);
  const tPos = trailGeo.attributes.position;
  for (let i = 0; i < tPos.count; i++) {
    const lx = tPos.getX(i);
    const lz = tPos.getZ(i);
    const edgeRatio = Math.min(1, Math.abs(lx) / (trailWidth * 0.5)); // 0 at center -> 1 at outer border
    const widthNoise = 0.84 + Math.sin(lz * 0.42 + 0.7) * 0.16 + Math.cos(lz * 1.15) * 0.1;
    const curveShift = Math.abs(lz) < 4.5 ? 0 : Math.sin(lz * 0.08) * 1.4;
    const wx = lx * widthNoise + curveShift;
    // Center crown sits +0.024m above terrain, outer 38% smoothly dips -0.075m UNDER forestFloor for organic feathered boundary!
    const dip = edgeRatio < 0.52 ? 0.024 : 0.024 - Math.pow((edgeRatio - 0.52) / 0.48, 1.7) * 0.1;
    tPos.setX(i, wx);
    tPos.setY(i, forestHeightAt(wx, lz) + dip);
  }
  trailGeo.computeVertexNormals();
  const trailMesh = new THREE.Mesh(trailGeo, mats.get('dirtTrack'));
  trailMesh.receiveShadow = true;
  g.add(trailMesh);

  // Shallow woodland creek crossing at z ≈ -10.5 catching HDRI sky reflection + rustic footbridge
  const creek = new THREE.Mesh(new THREE.PlaneGeometry(76, 3.8), mats.get('creekWater'));
  creek.rotation.x = -Math.PI * 0.5;
  creek.position.set(0, -0.18, -10.5);
  g.add(creek);

  const bridge = createWoodenFootbridge(THREE, mats, 4.4, 2.7);
  bridge.position.set(-1.05, 0.02, -10.5);
  g.add(bridge);

  // Real Poly Haven CC0 mossy boulder outcrops framing trail turns & creek banks (with LOD fallback)
  const rockSpecs = [
    [-3.6, -3.5, 'rock_moss_set_01', 1.15, 0.4, 11],
    [3.55, -5.6, 'rock_moss_set_02', 1.28, 1.9, 22],
    [-4.35, -14.2, 'rock_moss_set_01', 1.38, 2.7, 33],
    [4.1, 2.6, 'rock_moss_set_02', 1.12, 0.9, 44],
    [2.95, -11.4, 'rock_moss_set_01', 1.24, 3.6, 55],
    [-3.2, -9.2, 'rock_moss_set_02', 1.05, 4.4, 66],
    [3.65, -14.6, 'rock_moss_set_01', 1.32, 1.2, 77],
  ];
  for (const [rx, rz, modelId, h, rot, seed] of rockSpecs) {
    const r = mountGlbOrFallback(
      THREE,
      assets,
      modelId,
      { targetHeight: h, anchor: 'bottom', yOffset: -0.09 },
      () => createMossyRockCluster(THREE, mats, seed),
      32
    );
    r.position.set(rx, forestHeightAt(rx, rz), rz);
    r.rotation.y = rot;
    g.add(r);
  }

  // Real Poly Haven CC0 weathered dead_tree_trunk & tree_stump_01 beside the woodland trail
  const log1 = mountGlbOrFallback(
    THREE,
    assets,
    'dead_tree_trunk',
    { targetWidth: 3.6, anchor: 'bottom', yOffset: -0.08 },
    () => createFallenLog(THREE, mats, 3.8),
    36
  );
  log1.position.set(4.55, forestHeightAt(4.55, -2.5), -2.5);
  log1.rotation.y = 0.56;
  g.add(log1);

  const log2 = mountGlbOrFallback(
    THREE,
    assets,
    'dead_tree_trunk',
    { targetWidth: 3.1, anchor: 'bottom', yOffset: -0.08 },
    () => createFallenLog(THREE, mats, 3.2),
    36
  );
  log2.position.set(-4.85, forestHeightAt(-4.85, 1.5), 1.5);
  log2.rotation.y = -0.44;
  g.add(log2);

  for (const [sx, sz, h, rot] of [
    [-2.95, -1.6, 0.68, 0.4],
    [3.15, -8.3, 0.74, 2.2],
    [-3.45, -12.8, 0.82, 3.7],
    [3.85, 0.4, 0.65, 1.3],
  ]) {
    if (assets?.hasGlb?.('tree_stump_01')) {
      const stump = assets.instantiateGlb('tree_stump_01', { targetHeight: h, anchor: 'bottom', yOffset: -0.06 });
      if (stump) {
        stump.position.set(sx, forestHeightAt(sx, sz), sz);
        stump.rotation.y = rot;
        g.add(stump);
      }
    }
  }

  // 6 Hero Foreground Multi-Whorl 3D Curved-Bough Spruces & Silver Birches framing the trail!
  for (const [hx, hz, species, sc, seed] of [
    [-4.25, 3.2, 'birch', 1.18, 901],
    [5.15, 1.2, 'spruce', 1.22, 902],
    [-4.35, -6.2, 'spruce', 1.32, 903],
    [4.2, -7.8, 'birch', 1.15, 904],
    [-3.75, -15.6, 'spruce', 1.32, 905],
    [3.45, -16.8, 'spruce', 1.26, 906],
  ]) {
    const heroTree = createTree(THREE, mats, species, sc, { seed });
    heroTree.position.set(hx, forestHeightAt(hx, hz) - 0.08, hz);
    heroTree.rotation.y = seed * 0.91;
    g.add(heroTree);
  }

  // Dense multi-species instanced curved-bough spruce & birch forest (ZERO cones!)
  const rng = createSeededRng(6061);
  const placements = [];
  for (let i = 0; i < 165; i++) {
    const angle = rng() * Math.PI * 2;
    const radius = 5.4 + rng() * 52;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius - 8;
    const trailCenter = Math.abs(z) < 4.5 ? 0 : Math.sin(z * 0.08) * 1.4;
    if (Math.abs(x - trailCenter) < 3.6) continue;
    if (Math.abs(z + 10.5) < 2.3) continue;
    placements.push({
      species: rng() > 0.35 ? 'spruce' : 'birch',
      x,
      y: forestHeightAt(x, z) - 0.14,
      z,
      scale: 0.85 + rng() * 0.65,
      rot: rng() * Math.PI * 2,
      tint: (rng() - 0.5) * 1.5,
    });
  }
  // Dedicated deep background conifer/birch backdrop closing the vista behind the wooden bridge (ZERO pale horizon gap!)
  for (let i = 0; i < 48; i++) {
    const z = -18 - rng() * 34;
    const x = (rng() - 0.5) * 44;
    // Keep only the immediate exit beyond the bridge (-18..-26) softly open, then close densely into deep forest!
    if (z > -25 && Math.abs(x + 1.1) < 2.4) continue;
    placements.push({
      species: rng() > 0.25 ? 'spruce' : 'birch',
      x,
      y: forestHeightAt(x, z) - 0.15,
      z,
      scale: 1.05 + rng() * 0.72,
      rot: rng() * Math.PI * 2,
      tint: (rng() - 0.5) * 1.4,
    });
  }

  const grove = createInstancedForestGrove(THREE, mats, placements);
  g.add(grove);

  // Real Poly Haven CC0 3D ferns (fern_02) & woodland shrubs (shrub_02, shrub_03) framing the trail & creek!
  if (assets?.hasGlb?.('fern_02')) {
    for (let i = 0; i < 24; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const z = -19 + i * 1.08 + (rng() - 0.5) * 0.9;
      const trailCenter = Math.abs(z) < 4.5 ? 0 : Math.sin(z * 0.08) * 1.4;
      const x = trailCenter + side * (2.05 + rng() * 2.8);
      if (Math.abs(z + 10.5) < 1.3) continue;
      const fern = assets.instantiateGlb('fern_02', {
        targetHeight: 0.52 + rng() * 0.36,
        anchor: 'bottom',
        yOffset: -0.04,
      });
      if (fern) {
        fern.position.set(x, forestHeightAt(x, z), z);
        fern.rotation.y = rng() * Math.PI * 2;
        g.add(fern);
      }
    }
  }

  if (assets?.hasGlb?.('shrub_02') || assets?.hasGlb?.('shrub_03')) {
    for (let i = 0; i < 16; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const z = -22 + i * 1.75 + (rng() - 0.5) * 1.2;
      const trailCenter = Math.abs(z) < 4.5 ? 0 : Math.sin(z * 0.08) * 1.4;
      const x = trailCenter + side * (2.65 + rng() * 3.8);
      if (Math.abs(z + 10.5) < 1.8) continue;
      const sid = i % 2 === 0 ? 'shrub_02' : 'shrub_03';
      if (!assets.hasGlb(sid)) continue;
      const shrub = assets.instantiateGlb(sid, {
        targetHeight: 0.85 + rng() * 0.65,
        anchor: 'bottom',
        yOffset: -0.05,
      });
      if (shrub) {
        shrub.position.set(x, forestHeightAt(x, z), z);
        shrub.rotation.y = rng() * Math.PI * 2;
        g.add(shrub);
      }
    }
  }

  // Lush instanced woodland understory filling deeper forest floor beyond foreground 3D ferns
  const shrubPlacements = [];
  for (let i = 0; i < 110; i++) {
    const angle = rng() * Math.PI * 2;
    const radius = 3.8 + rng() * 34;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius - 6;
    const trailCenter = Math.abs(z) < 4.5 ? 0 : Math.sin(z * 0.08) * 1.4;
    if (Math.abs(x - trailCenter) < 2.6) continue;
    if (Math.abs(z + 10.5) < 1.8) continue;
    shrubPlacements.push({
      x,
      y: forestHeightAt(x, z) - 0.04,
      z,
      scale: 0.65 + rng() * 0.9,
      rot: rng() * Math.PI * 2,
      tint: (rng() - 0.5) * 1.6,
    });
  }
  g.add(createInstancedUnderstory(THREE, mats, shrubPlacements));

  // Scattered fallen leaves along trail margins
  const leafMat = mats.get('fallenLeaves');
  for (let i = 0; i < 12; i++) {
    const z = -17 + i * 2.1;
    const side = i % 2 === 0 ? -1 : 1;
    const tc = Math.abs(z) < 4.5 ? 0 : Math.sin(z * 0.08) * 1.4;
    const lx = tc + side * (1.35 + (i % 3) * 0.32);
    if (Math.abs(z + 10.5) < 1.9) continue;
    const patch = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.6), leafMat);
    patch.rotation.x = -Math.PI * 0.5;
    patch.rotation.z = i * 1.1;
    patch.position.set(lx, forestHeightAt(lx, z) + 0.025, z);
    patch.renderOrder = 2;
    g.add(patch);
  }

  // Woodland mushroom clusters near mossy stumps/logs + wildflowers & stepping stones along creek banks
  for (const [mx, mz, seed] of [
    [-2.7, -1.9, 611],
    [3.35, -8.1, 612],
    [3.95, -2.3, 613],
    [-4.2, 1.3, 614],
    [-3.15, -12.5, 615],
    [3.55, 0.6, 616],
  ]) {
    const shrooms = createWoodlandMushrooms(THREE, mats, seed);
    shrooms.position.set(mx, forestHeightAt(mx, mz), mz);
    g.add(shrooms);
  }
  for (const [fx, fz, seed] of [
    [-2.35, -4.4, 621],
    [2.45, -3.1, 622],
    [-2.6, -7.8, 623],
    [2.35, -7.2, 624],
    [-2.5, -13.2, 625],
    [2.4, -13.6, 626],
    [-2.4, 1.9, 627],
    [2.5, 2.2, 628],
  ]) {
    const wf = createWildflowerPatch(THREE, mats, seed);
    wf.position.set(fx, forestHeightAt(fx, fz), fz);
    g.add(wf);
  }
  const stoneMat = mats.get('graniteParapet');
  for (const [sx, sz, rx, rz] of [
    [-2.65, -9.8, 0.34, 0.26],
    [-3.1, -10.5, 0.28, 0.32],
    [1.85, -9.9, 0.32, 0.24],
    [2.4, -10.8, 0.36, 0.28],
  ]) {
    const st = new THREE.Mesh(new THREE.CylinderGeometry(rx, rx * 1.12, 0.16, 8), stoneMat);
    st.scale.set(1, 1, rz / rx);
    st.position.set(sx, -0.17, sz);
    st.receiveShadow = true;
    g.add(st);
  }

  // Diagonal golden forest sunbeam shafts filtering through spruce canopy!
  for (const [bx, by, bz, w, h] of [
    [-1.4, 4.4, -4.5, 2.2, 9.5],
    [1.8, 4.8, -12.5, 2.6, 10.2],
    [-2.4, 5.0, -18.5, 2.8, 10.8],
    [2.1, 4.2, 0.8, 1.9, 8.6],
  ]) {
    const shaft = createSunbeamShaft(THREE, mats, w, h, 'sunbeamForest');
    shaft.position.set(bx, by, bz);
    shaft.rotation.z = -0.34;
    shaft.rotation.x = 0.14;
    g.add(shaft);
  }

  const update = (elapsed) => {
    creek.position.y = -0.18 + Math.sin(elapsed * 1.8) * 0.012;
  };

  return { group: g, update };
}

/**
 * 7. Urban Architectural Plaza & Props Showcase (Городская площадь — upgraded 8/10 with marble fountain & CC0 GLBs)
 */
function buildUrbanPlaza(THREE, mats, options = {}) {
  const assets = options?.assets || null;
  const g = new THREE.Group();
  g.name = 'env-urban-plaza';

  addContinuousHorizonGround(THREE, g, mats.get('sidewalk'), -0.04, 240);

  // Central paved cobblestone plaza + intersecting asphalt avenue behind
  const plaza = new THREE.Mesh(new THREE.PlaneGeometry(25, 25), mats.get('cobblestone'));
  plaza.rotation.x = -Math.PI * 0.5;
  plaza.position.set(0, 0, -2);
  plaza.receiveShadow = true;
  g.add(plaza);

  const crossRoad = createRoadSection(THREE, mats, 'asphalt', {
    length: 100,
    roadWidth: 8.2,
    sidewalkWidth: 3.4,
    crosswalkZ: 0,
  });
  crossRoad.rotation.y = Math.PI * 0.5;
  crossRoad.position.set(0, -0.005, -16.5);
  g.add(crossRoad);

  // Architectural ensemble combining Historic Classical, Soviet Stalinka, and Modern Glass Towers
  const historic = createHistoricBuilding(THREE, mats, {
    floors: 4,
    bays: 5,
    facadeMat: mats.get('stuccoSage'),
    seed: 71,
    hasAwning: true,
    assets,
  });
  historic.rotation.y = Math.PI * 0.5;
  historic.position.set(-16.2, 0.04, -3.5);
  g.add(historic);

  const stalinka = createSovietBuilding(THREE, mats, 'stalinka', {
    floors: 5,
    bays: 5,
    facadeMat: mats.get('stuccoOchre'),
    seed: 72,
    shopSign: 'sovietSignBooks',
    assets,
  });
  stalinka.position.set(-10.5, 0.14, -29.5);
  g.add(stalinka);

  const modern = createModernTower(THREE, mats, { width: 15, depth: 12, height: 32, style: 'stepped' });
  modern.position.set(11.5, 0.14, -30.5);
  g.add(modern);

  const modernRight = createModernTower(THREE, mats, {
    width: 14,
    depth: 11,
    height: 23,
    style: 'chamfered',
    glassMat: mats.get('curtainGlassBronze'),
  });
  modernRight.rotation.y = -Math.PI * 0.5;
  modernRight.position.set(16.8, 0.04, -2.0);
  g.add(modernRight);

  // Upgraded tiered marble classical fountain (set back at z = -7.8 so ACTOR_CORRIDOR stays 100% open!)
  const { group: fountain, water } = createStoneFountain(THREE, mats);
  fountain.position.set(0, 0, -7.8);
  g.add(fountain);

  // Rich collection of urban props & CC0 GLBs with 3-tier mobile LOD around the perimeter
  const phone = createSovietPhoneBooth(THREE, mats);
  phone.position.set(-8.6, 0, -8.5);
  phone.rotation.y = Math.PI * 0.35;
  g.add(phone);

  const shelter = createBusShelter(THREE, mats);
  shelter.position.set(7.5, 0.14, -10.5);
  g.add(shelter);

  const plazaBike = createBikeRack(THREE, mats);
  plazaBike.position.set(8.6, 0, -5.2);
  plazaBike.rotation.y = -Math.PI * 0.5;
  g.add(plazaBike);

  const plazaKiosk = createSoyuzpechatKiosk(THREE, mats);
  plazaKiosk.position.set(-9.6, 0, -11.2);
  plazaKiosk.rotation.y = Math.PI * 0.25;
  g.add(plazaKiosk);

  // Sidewalk café terrace sets along the left historic plaza promenade (umbrellas + real CC0 outdoor table set!)
  for (const [cx, cz, cream] of [[-8.4, -4.6, false], [-8.4, -1.4, true]]) {
    const cafe = createCafeTableSet(THREE, mats, { umbrella: true, cream });
    cafe.position.set(cx, 0, cz);
    cafe.rotation.y = Math.PI * 0.5;
    g.add(cafe);
  }
  const plazaTerrace = mountGlbOrFallback(
    THREE,
    assets,
    'outdoor_table_chair_set_01',
    { targetHeight: 0.92, anchor: 'bottom' },
    () => createCafeTableSet(THREE, mats, { umbrella: false, cream: true }),
    26,
    58
  );
  plazaTerrace.position.set(8.2, 0, -1.2);
  plazaTerrace.rotation.y = -Math.PI * 0.42;
  g.add(plazaTerrace);

  for (const [bx, bz, rot] of [
    [-5.8, -4.5, Math.PI * 0.4],
    [5.8, -4.5, -Math.PI * 0.4],
    [-5.8, 2.2, Math.PI * 0.5],
    [5.8, 2.2, -Math.PI * 0.5],
  ]) {
    const bench = mountGlbOrFallback(
      THREE,
      assets,
      'painted_wooden_bench',
      { targetHeight: 0.86, anchor: 'bottom' },
      () => createParkBench(THREE, mats, 'historic'),
      26,
      58
    );
    bench.position.set(bx, 0, bz);
    bench.rotation.y = rot;
    g.add(bench);
    const bin = createTrashBin(THREE, mats);
    bin.position.set(bx, 0, bz + 1.4);
    g.add(bin);
  }

  for (const [px, pz, rot] of [[-4.8, -9.8, 0.2], [4.8, -9.8, 1.8], [-7.8, 4.2, 0.9], [7.6, 4.5, 2.3]]) {
    const urn = createStoneUrnPlanter(THREE, mats);
    urn.position.set(px, 0, pz);
    urn.rotation.y = rot;
    g.add(urn);
  }

  for (const [lx, lz, style] of [
    [-7.5, -1.5, 'historic'],
    [7.5, -1.5, 'historic'],
    [-7.5, -11.2, 'soviet'],
    [7.5, -11.2, 'modern'],
  ]) {
    const l = createStreetLamp(THREE, mats, style);
    l.position.set(lx, 0, lz);
    g.add(l);
  }

  for (const [tx, tz, seed] of [
    [-9.5, 1.5, 701],
    [9.5, 1.5, 702],
    [-9.5, -11.2, 703],
    [10.2, -7.2, 704],
  ]) {
    const t = createTree(THREE, mats, 'linden', 1.0, { seed });
    t.position.set(tx, 0, tz);
    g.add(t);
  }

  // Cross-avenue traffic: classic city bus approaching stop + modern silver sedan + SUV
  const plazaBus = createSovietBus(THREE, mats);
  plazaBus.rotation.y = Math.PI * 0.5;
  plazaBus.position.set(3.2, 0, -14.8);
  g.add(plazaBus);

  const car = createCarSilhouette(THREE, mats, 'modern', 'carEnamelSilver');
  car.rotation.y = Math.PI * 0.5;
  car.position.set(-9.5, 0, -14.8);
  g.add(car);

  const car2 = createCarSilhouette(THREE, mats, 'suv', 'carEnamelNavy');
  car2.rotation.y = -Math.PI * 0.5;
  car2.position.set(8.2, 0, -18.2);
  g.add(car2);

  const mh = mountGlbOrFallback(
    THREE,
    assets,
    'water_manhole_cover',
    { targetWidth: 0.9, anchor: 'bottom', yOffset: 0.008 },
    () => createManholeCover(THREE, mats),
    22,
    46
  );
  mh.position.set(2.4, 0, -3.2);
  g.add(mh);

  for (const [px, pz, rx, rz] of [[-2.6, -2.2, 2.2, 3.0], [3.2, -6.2, 2.0, 2.8], [0.2, -4.6, 2.4, 2.2]]) {
    const puddle = new THREE.Mesh(new THREE.PlaneGeometry(rx, rz), mats.get('wetPuddle'));
    puddle.rotation.x = -Math.PI * 0.5;
    puddle.position.set(px, 0.012, pz);
    puddle.renderOrder = 2;
    g.add(puddle);
  }

  // Scattered autumn leaf clusters around plaza corners & granite fountain steps
  const leafMat = mats.get('fallenLeaves');
  for (const [lx, lz, sc, rot] of [
    [-6.6, 0.8, 1.7, 0.4],
    [6.4, 1.2, 1.6, 1.9],
    [-4.2, -9.2, 1.5, 2.7],
    [4.4, -9.4, 1.6, 0.8],
  ]) {
    const lf = new THREE.Mesh(new THREE.PlaneGeometry(sc, sc), leafMat);
    lf.rotation.x = -Math.PI * 0.5;
    lf.rotation.z = rot;
    lf.position.set(lx, 0.014, lz);
    lf.renderOrder = 2;
    g.add(lf);
  }

  // Distant civic avenue skyline block closing the far intersection vista
  const farCivic = createHistoricBuilding(THREE, mats, {
    floors: 4,
    bays: 7,
    depth: 9,
    facadeMat: mats.get('stuccoCream'),
    seed: 709,
  });
  farCivic.position.set(1.5, 0, -44);
  g.add(farCivic);

  const update = (elapsed) => {
    water.position.y = 0.82 + Math.sin(elapsed * 2.2) * 0.014;
  };

  return { group: g, update };
}

/**
 * Environment Catalog — Single source of truth for both the showcase & Codex integration.
 */
export const ENVIRONMENT_CATALOG = [
  {
    id: 'soviet-street',
    title: 'Советский проспект',
    subtitle: 'Сталинки, хрущёвки, таксофон и фонари 1970–1980-х',
    category: 'soviet-street',
    categoryLabel: 'Советские улицы',
    era: '1970–1985',
    isIndoor: false,
    defaultWeather: 'sunset',
    actorCorridor: ACTOR_CORRIDOR,
    groundHeightAt: () => 0,
    cameraPresets: {
      establishing: { label: 'Общий план', pos: [0.6, 3.2, 11.2], target: [0, 2.6, -12] },
      actor: { label: 'Коридор актёра', pos: [1.4, 1.65, 4.8], target: [0, 1.35, -3.0] },
      detail: { label: 'Таксофон и фасад', pos: [-2.2, 1.85, 0.8], target: [-7.2, 1.5, -4.8] },
      aerial: { label: 'Сверху', pos: [14, 18, 22], target: [0, 1.5, -10] },
    },
    builder: buildSovietStreet,
  },
  {
    id: 'historic-city',
    title: 'Исторический центр',
    subtitle: 'Брусчатка, классические фасады, арка и кованые фонари',
    category: 'historic-city',
    categoryLabel: 'Исторические города',
    era: 'XIX век',
    isIndoor: false,
    defaultWeather: 'clear',
    actorCorridor: ACTOR_CORRIDOR,
    groundHeightAt: () => 0,
    cameraPresets: {
      establishing: { label: 'Общий план', pos: [-0.8, 3.1, 10.8], target: [0, 2.8, -14] },
      actor: { label: 'Коридор актёра', pos: [1.1, 1.65, 4.6], target: [0, 1.4, -4.0] },
      detail: { label: 'Фонари и фасад', pos: [2.4, 2.2, 1.5], target: [-9.0, 3.0, -7.0] },
      aerial: { label: 'Сверху', pos: [-13, 17, 20], target: [0, 2.0, -12] },
    },
    builder: buildHistoricCity,
  },
  {
    id: 'modern-city',
    title: 'Современный квартал',
    subtitle: 'Стеклянные башни, переход, остановка и LED-освещение',
    category: 'modern-city',
    categoryLabel: 'Современные города',
    era: 'XXI век',
    isIndoor: false,
    defaultWeather: 'clear',
    actorCorridor: ACTOR_CORRIDOR,
    groundHeightAt: () => 0,
    cameraPresets: {
      establishing: { label: 'Общий план', pos: [-1.2, 3.4, 12.2], target: [0.5, 4.5, -16] },
      actor: { label: 'Коридор актёра', pos: [1.5, 1.65, 4.8], target: [0, 1.5, -4.5] },
      detail: { label: 'Остановка и переход', pos: [0.5, 2.0, 2.8], target: [7.6, 1.5, -3.5] },
      aerial: { label: 'Сверху', pos: [16, 22, 24], target: [0, 6.0, -14] },
    },
    builder: buildModernCity,
  },
  {
    id: 'executive-study',
    title: 'Классический кабинет',
    subtitle: 'Дубовый паркет, стеллажи, письменный стол и зелёная лампа',
    category: 'interior',
    categoryLabel: 'Кабинеты и интерьеры',
    era: 'Классика / XX век',
    isIndoor: true,
    defaultWeather: 'sunset',
    actorCorridor: ACTOR_CORRIDOR,
    groundHeightAt: () => 0,
    cameraPresets: {
      establishing: { label: 'Общий план', pos: [1.85, 1.85, 3.85], target: [-0.95, 1.42, -2.05] },
      actor: { label: 'Коридор актёра', pos: [-1.1, 1.62, 3.2], target: [0.1, 1.25, -2.5] },
      detail: { label: 'Камин и стол', pos: [1.55, 1.6, 1.25], target: [-2.4, 1.25, -1.4] },
      aerial: { label: 'Широкий угол', pos: [3.2, 3.05, 3.8], target: [-1.2, 1.2, -1.8] },
    },
    builder: buildExecutiveStudy,
  },
  {
    id: 'russian-village',
    title: 'Русская деревня',
    subtitle: 'Бревенчатые избы с наличниками, колодец, палисад и берёзы',
    category: 'village',
    categoryLabel: 'Деревни и загород',
    era: 'Вне времени',
    isIndoor: false,
    defaultWeather: 'clear',
    actorCorridor: ACTOR_CORRIDOR,
    groundHeightAt: villageHeightAt,
    cameraPresets: {
      establishing: { label: 'Общий план', pos: [0.4, 2.9, 10.6], target: [0, 2.0, -10] },
      actor: { label: 'Коридор актёра', pos: [1.2, 1.65, 4.8], target: [0, 1.35, -3.5] },
      detail: { label: 'Колодец и изба', pos: [0.2, 2.1, 0.8], target: [7.8, 1.8, -5.6] },
      aerial: { label: 'Сверху', pos: [16, 16, 20], target: [0, 1.2, -8] },
    },
    builder: buildRussianVillage,
  },
  {
    id: 'pine-forest',
    title: 'Хвойно-берёзовый лес',
    subtitle: 'Рельефная тропа, инстансированный лес, ручей и деревянный мост',
    category: 'forest',
    categoryLabel: 'Леса и природа',
    era: 'Природа',
    isIndoor: false,
    defaultWeather: 'clear',
    actorCorridor: ACTOR_CORRIDOR,
    groundHeightAt: forestHeightAt,
    cameraPresets: {
      establishing: { label: 'Лесная тропа', pos: [0.4, 2.5, 9.6], target: [-0.5, 1.7, -10.5] },
      actor: { label: 'Коридор актёра', pos: [1.1, 1.65, 4.6], target: [0, 1.35, -4.0] },
      detail: { label: 'Мост через ручей', pos: [2.8, 1.95, -5.0], target: [-1.1, 0.8, -10.5] },
      aerial: { label: 'Над кронами', pos: [15, 17, 16], target: [0, 1.5, -8] },
    },
    builder: buildPineForest,
  },
  {
    id: 'urban-plaza',
    title: 'Городская площадь',
    subtitle: 'Ансамбль зданий, перекрёсток, фонтан и библиотека пропсов',
    category: 'buildings-props',
    categoryLabel: 'Здания, дороги и пропсы',
    era: 'Смешанная',
    isIndoor: false,
    defaultWeather: 'clear',
    actorCorridor: ACTOR_CORRIDOR,
    groundHeightAt: () => 0,
    cameraPresets: {
      establishing: { label: 'Общий план', pos: [0.8, 3.6, 12.2], target: [0, 2.6, -12] },
      actor: { label: 'Коридор актёра', pos: [1.3, 1.65, 4.8], target: [0, 1.4, -5.0] },
      detail: { label: 'Фонтан и пропсы', pos: [-4.2, 2.1, -1.8], target: [1.5, 1.4, -8.8] },
      aerial: { label: 'Сверху', pos: [18, 19, 20], target: [0, 2.0, -10] },
    },
    builder: buildUrbanPlaza,
  },
  ...createExtraEnvironmentCatalog(ACTOR_CORRIDOR),
];

export { mountainLakeHeightAt, winterTaigaHeightAt };

export function getEnvironmentMeta(id) {
  return ENVIRONMENT_CATALOG.find((e) => e.id === id) || ENVIRONMENT_CATALOG[0];
}

/**
 * Safely disposes every scene-local geometry & cloned scene-local material while
 * preserving shared GLB template resources (which are managed & evicted by assets.mjs).
 */
export function disposeObjectTree(root, { keepMaterials = true } = {}) {
  if (!root) return { geometries: 0, materials: 0 };
  const disposedGeos = new Set();
  const disposedMats = new Set();
  root.traverse((obj) => {
    if (obj.geometry && !disposedGeos.has(obj.geometry)) {
      if (!obj.geometry.userData?.__sharedGlbTemplate) {
        obj.geometry.dispose?.();
        disposedGeos.add(obj.geometry);
      }
    }
    if (obj.material) {
      const arr = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of arr) {
        if (!m || disposedMats.has(m)) continue;
        if (m.userData?.__sharedGlbTemplate) continue;
        if (!keepMaterials || m.userData?.__sceneLocalMaterial) {
          m.dispose?.();
          disposedMats.add(m);
        }
      }
    }
  });
  return { geometries: disposedGeos.size, materials: disposedMats.size };
}

export function computeSceneStats(group) {
  let meshes = 0;
  let instancedMeshes = 0;
  let instances = 0;
  let triangles = 0;
  group.traverse((obj) => {
    if (obj.isInstancedMesh) {
      instancedMeshes += 1;
      instances += obj.count;
      const g = obj.geometry;
      const tri = g?.index ? g.index.count / 3 : (g?.attributes?.position?.count || 0) / 3;
      triangles += Math.round(tri * obj.count);
    } else if (obj.isMesh) {
      meshes += 1;
      const g = obj.geometry;
      const tri = g?.index ? g.index.count / 3 : (g?.attributes?.position?.count || 0) / 3;
      triangles += Math.round(tri);
    }
  });
  return { meshes, instancedMeshes, instances, triangles };
}

/**
 * Primary entry point: builds an environment into a THREE.Group using the provided MaterialLibrary.
 */
export function buildEnvironment(THREE, mats, id, options = {}) {
  const meta = getEnvironmentMeta(id);
  const built = meta.builder(THREE, mats, options);
  const stats = computeSceneStats(built.group);
  return {
    id: meta.id,
    meta,
    group: built.group,
    stats,
    groundHeightAt: meta.groundHeightAt,
    update: built.update || (() => {}),
    dispose: () => disposeObjectTree(built.group, { keepMaterials: true }),
  };
}
