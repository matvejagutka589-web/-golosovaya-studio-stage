/**
 * 8 Additional Realistic 3D Environments (Environments #8–#15) for Golosovaya 3D Library:
 *   8. soviet-courtyard   — Советский двор-колодец
 *   9. cozy-apartment     — Советская квартира (интерьер)
 *  10. news-studio        — Телестудия и подкаст-зал
 *  11. grand-library      — Читальный зал библиотеки
 *  12. train-station      — Вокзальный перрон
 *  13. river-embankment   — Набережная реки
 *  14. mountain-lake      — Горное озеро и пирс
 *  15. winter-taiga       — Зимний лес и заимка
 *
 * Every scene honors the flat ACTOR_CORRIDOR (x ∈ [-1.6, 1.6], z ∈ [-2.5, 2.5], y = 0),
 * uses 3-tier mobile THREE.LOD on CC0 GLBs, photo-scanned PBR materials, and zero cones on trees.
 */

import { createSeededRng } from './textures.mjs';
import {
  createStreetLamp,
  createParkBench,
  createCarSilhouette,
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
  createWallSconce,
  createFirewoodStack,
  createManholeCover,
  createSculptedDrapery,
  createSunbeamShaft,
  createCourtyardGazebo,
  createBroadcastDesk,
  createStudioLightTruss,
  createTrainCanopy,
  createPassengerRailcar,
  createEmbankmentBalustrade,
  createWoodenPier,
  createReadingTable,
  createStoneUrnPlanter,
  createCafeTableSet,
  createSovietNoticeBoard,
  createFloorLamp,
  createLibraryLadder,
  createWoodenRowboat,
  createVintageSuitcases,
  createWildflowerPatch,
  createSovietPlaygroundSet,
  createCourtyardLowFence,
  createGraniteArchBridge,
  createRiverPleasureBoat,
  createStationTimetableBoard,
  createBikeRack,
} from './props.mjs';
import {
  createSovietBuilding,
  createHistoricBuilding,
  createVillageIzba,
} from './buildings.mjs';

function addBox(THREE, g, w, h, d, mat, x, y, z, shadow = true) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  m.receiveShadow = true;
  g.add(m);
  return m;
}

function addHorizonGround(THREE, g, mat, y = -0.04, size = 240) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
  m.rotation.x = -Math.PI * 0.5;
  m.position.y = y;
  m.receiveShadow = true;
  g.add(m);
  return m;
}

function addCable(THREE, g, p1, p2, sag, mat) {
  const pts = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    pts.push(
      new THREE.Vector3(
        p1[0] + (p2[0] - p1[0]) * t,
        p1[1] + (p2[1] - p1[1]) * t - Math.sin(t * Math.PI) * sag,
        p1[2] + (p2[2] - p1[2]) * t
      )
    );
  }
  const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.008, 4, false), mat);
  g.add(tube);
  return tube;
}

function createTerrain(THREE, mat, w, d, sx, sz, heightFn) {
  const geo = new THREE.PlaneGeometry(w, d, sx, sz);
  geo.rotateX(-Math.PI * 0.5);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    pos.setY(i, heightFn(pos.getX(i), pos.getZ(i)));
  }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, mat);
  m.receiveShadow = true;
  return m;
}

function mountLod(THREE, assets, modelId, glbOpts, fallbackFactory, midDist = 26, cullDist = 66) {
  if (assets?.createMobileLodGlb) {
    return assets.createMobileLodGlb(modelId, glbOpts, {
      midFactory: fallbackFactory,
      midDistance: midDist,
      cullDistance: cullDist,
    });
  }
  return fallbackFactory ? fallbackFactory() : new THREE.Group();
}

export function mountainLakeHeightAt(x, z) {
  // Keep actor corridor and shoreline approach flat at y = 0
  if (Math.abs(x) <= 2.4 && z >= -3.6 && z <= 4.5) return 0;
  // Lake basin drops smoothly for z < -4.2
  if (z < -4.2) {
    const lakeDepth = Math.min(1.6, (-4.2 - z) * 0.22);
    // Low wooded far lakeshore rising gently from water into forested foothills (alpine peaks rise cleanly behind!)
    if (z < -40) {
      const dist = Math.min(28, -40 - z);
      const bank = dist * 0.14 + Math.sin(x * 0.08 + 0.5) * 0.55 + Math.cos(x * 0.16 - 0.8) * 0.35;
      return Math.max(-1.4, Math.min(3.2, bank - 0.9));
    }
    // Rocky shoreline coves wrapping left & right of lake
    const sideWall = Math.max(0, (Math.abs(x) - 18) * 0.34);
    const wave = Math.sin(x * 0.12) * Math.cos(z * 0.1) * 0.45;
    return -lakeDepth + sideWall + wave;
  }
  // Gentle wooded hills behind the camera & flanking the shore
  const blend = Math.min(1, Math.max(0, (Math.hypot(x, z - 0.5) - 3.6) / 6.5));
  const hills =
    Math.sin(x * 0.09 + 0.4) * Math.cos(z * 0.08) * 1.15 +
    Math.max(0, (Math.abs(x) - 10) * 0.14) +
    Math.max(0, (z - 10) * 0.12);
  return blend * Math.max(0, hills);
}

export function winterTaigaHeightAt(x, z) {
  if (Math.abs(x) <= 2.2 && Math.abs(z) <= 3.2) return 0;
  const trailCenter = Math.abs(z) < 4.5 ? 0 : Math.sin(z * 0.075) * 1.5;
  const distTrail = Math.abs(x - trailCenter);
  const blend = Math.min(1, Math.max(0, (distTrail - 2.0) / 4.8));
  // Keep cabin pad around (8.6, -11.5) softly level
  const cabinDist = Math.hypot(x - 8.6, z + 11.5);
  const cabinFlat = Math.min(1, Math.max(0, (cabinDist - 4.8) / 4.0));
  const drifts =
    0.55 +
    Math.sin(x * 0.08 + 0.3) * Math.cos(z * 0.07) * 0.85 +
    Math.sin(x * 0.18 - z * 0.14) * 0.25 +
    Math.max(0, (Math.hypot(x, z) - 34) * 0.04);
  return blend * cabinFlat * Math.max(0, drifts);
}

/**
 * 8. Soviet Courtyard (Советский двор-колодец)
 */
function buildSovietCourtyard(THREE, mats, options = {}) {
  const assets = options?.assets || null;
  const g = new THREE.Group();
  g.name = 'env-soviet-courtyard';

  addHorizonGround(THREE, g, mats.get('forestFloor'), -0.05, 220);

  // Flat weathered courtyard asphalt apron (y = 0 inside actor corridor)
  const apron = new THREE.Mesh(new THREE.PlaneGeometry(28, 36), mats.get('asphalt'));
  apron.rotation.x = -Math.PI * 0.5;
  apron.position.set(0, 0, -4);
  apron.receiveShadow = true;
  g.add(apron);

  // Raised central courtyard green island with granite curb & paved walkway
  addBox(THREE, g, 11.2, 0.16, 13.5, mats.get('graniteCurb'), 0, 0.08, -11.5, true);
  addBox(THREE, g, 10.6, 0.18, 12.9, mats.get('forestFloor'), 0, 0.09, -11.5, true);
  addBox(THREE, g, 2.2, 0.19, 13.2, mats.get('sidewalk'), 0, 0.095, -11.5, false);

  // U-shaped enclosing 5-story brick & concrete Khrushchyovka apartment blocks
  const bLeft = createSovietBuilding(THREE, mats, 'khrushchyovka', {
    floors: 5,
    bays: 6,
    depth: 10,
    facadeMat: mats.get('brick'),
    seed: 81,
    assets,
  });
  bLeft.rotation.y = Math.PI * 0.5;
  bLeft.position.set(-16.5, 0.1, -6);
  g.add(bLeft);

  const bRight = createSovietBuilding(THREE, mats, 'khrushchyovka', {
    floors: 5,
    bays: 6,
    depth: 10,
    facadeMat: mats.get('sovietPanel'),
    seed: 82,
    assets,
  });
  bRight.rotation.y = -Math.PI * 0.5;
  bRight.position.set(16.5, 0.1, -6);
  g.add(bRight);

  const bBack = createSovietBuilding(THREE, mats, 'stalinka', {
    floors: 5,
    bays: 7,
    depth: 10.5,
    facadeMat: mats.get('stuccoOchre'),
    seed: 83,
    assets,
  });
  bBack.position.set(0, 0.1, -26.5);
  g.add(bBack);

  // Corner courtyard wing buildings closing the back-left & back-right courtyard-well corners (zero horizon gap!)
  const bCornerL = createSovietBuilding(THREE, mats, 'khrushchyovka', {
    floors: 5,
    bays: 4,
    depth: 10,
    facadeMat: mats.get('brick'),
    seed: 84,
    housePlaque: false,
    assets,
  });
  bCornerL.position.set(-13.6, 0.1, -25.2);
  g.add(bCornerL);

  const bCornerR = createSovietBuilding(THREE, mats, 'khrushchyovka', {
    floors: 5,
    bays: 4,
    depth: 10,
    facadeMat: mats.get('sovietPanel'),
    seed: 85,
    housePlaque: false,
    assets,
  });
  bCornerR.position.set(13.6, 0.1, -25.2);
  g.add(bCornerR);

  // Sidewalks bordering apartment entrances
  addBox(THREE, g, 2.6, 0.12, 34, mats.get('sidewalk'), -10.2, 0.06, -5);
  addBox(THREE, g, 2.6, 0.12, 34, mats.get('sidewalk'), 10.2, 0.06, -5);

  // Authentic Soviet low green-and-yellow welded lawn railings framing the central courtyard island
  for (const [fx, fz, len, rot] of [
    [-3.45, -4.85, 4.1, 0],
    [3.45, -4.85, 4.1, 0],
    [-5.48, -11.5, 13.0, Math.PI * 0.5],
    [5.48, -11.5, 13.0, Math.PI * 0.5],
  ]) {
    const lf = createCourtyardLowFence(THREE, mats, len);
    lf.position.set(fx, 0.16, fz);
    lf.rotation.y = rot;
    g.add(lf);
  }

  // Soviet courtyard wooden notice board beside left entrance + steel carpet-beater frame (выбивалка)
  const courtNotice = createSovietNoticeBoard(THREE, mats);
  courtNotice.position.set(-9.4, 0.12, -7.8);
  courtNotice.rotation.y = Math.PI * 0.5;
  g.add(courtNotice);

  const beaterIron = mats.get('castIron');
  for (const bx of [3.5, 5.5]) {
    addBox(THREE, g, 0.06, 2.05, 0.06, beaterIron, bx, 1.18, -17.5);
  }
  addBox(THREE, g, 2.06, 0.06, 0.06, beaterIron, 4.5, 2.18, -17.5, false);
  addBox(THREE, g, 2.0, 0.045, 0.045, beaterIron, 4.5, 1.72, -17.5, false);

  // Classic Soviet courtyard wooden domino gazebo + playground set (swings, sandbox, climbing arch!) on central lawn
  const gazebo = createCourtyardGazebo(THREE, mats);
  gazebo.position.set(-2.5, 0.18, -11.2);
  gazebo.rotation.y = 0.18;
  g.add(gazebo);

  const playground = createSovietPlaygroundSet(THREE, mats);
  playground.position.set(2.55, 0.18, -14.2);
  playground.rotation.y = -0.14;
  g.add(playground);

  // Clothesline T-posts, strung laundry lines & fluttering hung linen sheets/garments visibly framed on right lawn
  const iron = mats.get('castIron');
  for (const cz of [-10.4, -6.2]) {
    addBox(THREE, g, 0.08, 2.2, 0.08, iron, 3.15, 1.25, cz);
    addBox(THREE, g, 1.4, 0.06, 0.06, iron, 3.15, 2.28, cz, false);
  }
  for (const ox of [2.6, 3.15, 3.7]) {
    addCable(THREE, g, [ox, 2.26, -10.4], [ox, 2.26, -6.2], 0.16, mats.get('paperCream'));
  }
  const laundryMats = [mats.get('laundryFabricA'), mats.get('laundryFabricB'), mats.get('laundryFabricC')];
  for (const [lx, lz, lw, lh, mi, tilt] of [
    [2.6, -9.4, 1.1, 0.82, 0, 0.08],
    [2.6, -7.4, 0.7, 0.6, 1, -0.06],
    [3.15, -8.5, 1.28, 0.9, 0, 0.05],
    [3.7, -9.5, 0.82, 0.66, 2, -0.09],
    [3.7, -7.2, 1.0, 0.74, 1, 0.07],
  ]) {
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(lw, lh), laundryMats[mi]);
    cloth.rotation.y = Math.PI * 0.5;
    cloth.rotation.z = tilt;
    cloth.position.set(lx, 2.13 - lh * 0.5, lz);
    cloth.castShadow = true;
    g.add(cloth);
  }

  // CC0 benches, CC0 metal trash cans, utility box, parked Soviet cars & streetlamps
  for (const [bx, bz, rot] of [
    [-8.9, -2.5, Math.PI * 0.5],
    [8.9, -2.2, -Math.PI * 0.5],
    [2.8, -5.5, Math.PI],
  ]) {
    const bench = mountLod(
      THREE,
      assets,
      'painted_wooden_bench',
      { targetHeight: 0.86, anchor: 'bottom' },
      () => createParkBench(THREE, mats, 'soviet'),
      26,
      58
    );
    bench.position.set(bx, bz === -5.5 ? 0.18 : 0.12, bz);
    bench.rotation.y = rot;
    g.add(bench);
    const bin = createTrashBin(THREE, mats);
    bin.position.set(bx, bz === -5.5 ? 0.18 : 0.12, bz + 1.35);
    g.add(bin);
  }

  const car1 = mountLod(
    THREE,
    assets,
    'covered_car',
    { targetWidth: 2.04, anchor: 'bottom' },
    () => createCarSilhouette(THREE, mats, 'soviet', 'carEnamelCream'),
    32,
    68
  );
  car1.position.set(-7.1, 0, -11.8);
  car1.rotation.y = 0.05;
  g.add(car1);

  const car2 = createCarSilhouette(THREE, mats, 'soviet', 'carEnamelBurgundy');
  car2.position.set(7.2, 0, -13.5);
  car2.rotation.y = Math.PI - 0.06;
  g.add(car2);

  const car3 = createCarSilhouette(THREE, mats, 'van', 'carEnamelForest');
  car3.position.set(-7.2, 0, 2.8);
  car3.rotation.y = -0.05;
  g.add(car3);

  // Stacked wooden crates near apartment stairwell service entrance
  const cCrate = mountLod(THREE, assets, 'wooden_crate_01', { targetHeight: 0.54, anchor: 'bottom' }, null, 20, 44);
  if (cCrate && cCrate.children.length > 0) {
    cCrate.position.set(9.4, 0.12, -8.5);
    cCrate.rotation.y = 0.28;
    g.add(cCrate);
  }

  if (assets?.hasGlb?.('utility_box_01')) {
    const ub = mountLod(THREE, assets, 'utility_box_01', { targetHeight: 1.34, anchor: 'bottom' }, null, 24, 52);
    ub.position.set(9.8, 0.12, -16.5);
    ub.rotation.y = -Math.PI * 0.5;
    g.add(ub);
  }
  const courtCans = mountLod(THREE, assets, 'metal_trash_can', { targetHeight: 0.74, anchor: 'bottom' }, null, 22, 50);
  if (courtCans && courtCans.children.length > 0) {
    courtCans.position.set(9.2, 0.12, -14.8);
    courtCans.rotation.y = -Math.PI * 0.45;
    g.add(courtCans);
  }

  for (const [lx, lz, rot] of [
    [-8.5, -15, Math.PI * 0.5],
    [8.5, -8, -Math.PI * 0.5],
    [-8.5, 4, Math.PI * 0.5],
  ]) {
    const lamp = createStreetLamp(THREE, mats, 'soviet');
    lamp.position.set(lx, 0.12, lz);
    lamp.rotation.y = rot;
    g.add(lamp);
  }

  // Lush courtyard lindens, birches, CC0 shrubs, weathered tarmac decals, puddles & autumn leaves
  for (const [tx, tz, sp, sc, seed] of [
    [-4.2, -7.2, 'birch', 1.05, 811],
    [4.4, -15.8, 'linden', 1.12, 812],
    [-4.6, -16.5, 'linden', 1.08, 813],
    [7.8, 3.2, 'birch', 0.96, 814],
  ]) {
    const t = createTree(THREE, mats, sp, sc, { seed });
    t.position.set(tx, Math.abs(tx) < 5.2 && tz < -5 ? 0.18 : 0.04, tz);
    g.add(t);
  }

  for (const [sx, sz, id] of [
    [-4.8, -5.6, 'shrub_02'],
    [4.6, -5.8, 'shrub_03'],
    [1.8, -16.8, 'shrub_02'],
    [-8.6, 2.2, 'shrub_03'],
  ]) {
    if (assets?.hasGlb?.(id)) {
      const sh = mountLod(THREE, assets, id, { targetHeight: 0.95, anchor: 'bottom' }, null, 22, 52);
      sh.position.set(sx, Math.abs(sx) < 5.2 && sz < -5 ? 0.18 : 0.12, sz);
      g.add(sh);
    }
  }

  const mh = mountLod(
    THREE,
    assets,
    'water_manhole_cover',
    { targetWidth: 0.9, anchor: 'bottom', yOffset: 0.008 },
    () => createManholeCover(THREE, mats),
    22,
    46
  );
  mh.position.set(2.4, 0, -2.8);
  g.add(mh);

  // Courtyard asphalt patches, tar cracks, damp rain puddles & autumn fallen leaves
  for (const [ax, az, aw, ad, rot, mName] of [
    [-1.8, -3.2, 2.2, 1.5, 0.15, 'asphaltPatch'],
    [5.8, -8.4, 2.0, 1.6, -0.22, 'asphaltPatch'],
    [-5.4, -5.5, 2.1, 2.4, 0.5, 'asphaltCrack'],
    [0.8, 1.8, 1.9, 2.2, -0.35, 'asphaltCrack'],
  ]) {
    const dec = new THREE.Mesh(new THREE.PlaneGeometry(aw, ad), mats.get(mName));
    dec.rotation.x = -Math.PI * 0.5;
    dec.rotation.z = rot;
    dec.position.set(ax, 0.008, az);
    dec.renderOrder = 1;
    g.add(dec);
  }

  const puddleMat = mats.get('wetPuddle');
  for (const [px, pz, rx, rz] of [
    [-3.1, -1.8, 2.3, 3.2],
    [3.4, -3.5, 2.1, 2.9],
    [-6.2, -6.5, 1.8, 2.6],
  ]) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(rx, rz), puddleMat);
    p.rotation.x = -Math.PI * 0.5;
    p.position.set(px, 0.012, pz);
    p.renderOrder = 2;
    g.add(p);
  }

  const leafMat = mats.get('fallenLeaves');
  for (const [lx, ly, lz, sc, rot] of [
    [-5.8, 0.014, -3.6, 1.7, 0.3],
    [6.1, 0.014, -4.8, 1.6, 1.4],
    [-3.6, 0.195, -8.2, 1.8, 2.2],
    [4.0, 0.195, -15.4, 1.85, 0.8],
    [-8.4, 0.132, -0.8, 1.5, 1.9],
  ]) {
    const lf = new THREE.Mesh(new THREE.PlaneGeometry(sc, sc), leafMat);
    lf.rotation.x = -Math.PI * 0.5;
    lf.rotation.z = rot;
    lf.position.set(lx, ly, lz);
    lf.renderOrder = 2;
    g.add(lf);
  }

  return { group: g, update: null };
}

/**
 * 9. Cozy Soviet Apartment Living Room (Советская квартира)
 */
function buildCozyApartment(THREE, mats, options = {}) {
  const assets = options?.assets || null;
  const g = new THREE.Group();
  g.name = 'env-cozy-apartment';

  const w = 7.8;
  const d = 8.8;
  const h = 3.15;
  const hw = w * 0.5;
  const hd = d * 0.5;
  const wallMat = mats.get('wallpaperRetro');
  const walnut = mats.get('woodWalnut');
  const trim = mats.get('windowFrameWhite');

  // Herringbone oak parquet floor + Persian woven living-room carpet
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mats.get('parquet'));
  floor.rotation.x = -Math.PI * 0.5;
  floor.receiveShadow = true;
  g.add(floor);
  addBox(THREE, g, 3.6, 0.022, 4.4, mats.get('studyRug'), -0.15, 0.011, -0.3, false);

  // Ceiling & walls
  addBox(THREE, g, w, 0.14, d, mats.get('ceilingPlaster'), 0, h + 0.07, 0, false);
  addBox(THREE, g, w, h, 0.2, wallMat, 0, h * 0.5, -hd - 0.1, false);
  addBox(THREE, g, w, h, 0.2, wallMat, 0, h * 0.5, hd + 0.1, false);
  addBox(THREE, g, 0.2, h, d, wallMat, -hw - 0.1, h * 0.5, 0, false);
  addBox(THREE, g, 0.2, h, d, wallMat, hw + 0.1, h * 0.5, 0, false);

  // Wooden baseboards & ceiling coving
  for (const [bx, bz, bw, bd] of [
    [0, -hd + 0.03, w, 0.06],
    [0, hd - 0.03, w, 0.06],
    [-hw + 0.03, 0, 0.06, d],
    [hw - 0.03, 0, 0.06, d],
  ]) {
    addBox(THREE, g, bw, 0.13, bd, walnut, bx, 0.065, bz, false);
    addBox(THREE, g, bw, 0.1, bd, trim, bx, h - 0.05, bz, false);
  }

  // Iconic decorative woven wall carpet hanging on the left wall above sofa
  addBox(THREE, g, 0.04, 1.58, 2.55, mats.get('wallCarpet'), -hw + 0.03, 1.88, -0.6, false);

  // Back-left sunlit Soviet apartment window with white mullions, radiator & sculpted velvet drapes
  const winX = -1.6;
  addBox(THREE, g, 2.25, 1.95, 0.16, trim, winX, 1.78, -hd + 0.04, false);
  addBox(THREE, g, 1.98, 1.72, 0.04, mats.get('studyWindowDaylight'), winX, 1.78, -hd + 0.1, false);
  addBox(THREE, g, 0.06, 1.72, 0.08, trim, winX - 0.25, 1.78, -hd + 0.12, false);
  addBox(THREE, g, 0.06, 1.72, 0.08, trim, winX + 0.45, 1.78, -hd + 0.12, false);
  addBox(THREE, g, 2.0, 0.055, 0.08, trim, winX, 2.15, -hd + 0.12, false);
  addBox(THREE, g, 2.42, 0.08, 0.26, trim, winX, 0.82, -hd + 0.12, false);
  // Cast-iron ribbed heating radiator under window
  for (let r = 0; r < 8; r++) {
    addBox(THREE, g, 0.075, 0.56, 0.14, trim, winX - 0.65 + r * 0.18, 0.42, -hd + 0.14);
  }
  // Translucent sheer white lace tulle curtain across sunlit window behind sculpted velvet drapes
  const tulle = new THREE.Mesh(new THREE.PlaneGeometry(2.08, 2.62), mats.get('tulleCurtain'));
  tulle.position.set(winX, 1.54, -hd + 0.16);
  g.add(tulle);
  for (const side of [-1, 1]) {
    const dr = createSculptedDrapery(THREE, mats, 0.72, 2.75, 5, side);
    dr.position.set(winX + side * 1.15, 1.56, -hd + 0.2);
    g.add(dr);
  }
  const sunbeam = createSunbeamShaft(THREE, mats, 1.7, 4.4, 'sunbeamWarm');
  sunbeam.position.set(winX + 0.65, 1.5, -hd + 2.2);
  sunbeam.rotation.x = 0.68;
  sunbeam.rotation.z = -0.22;
  g.add(sunbeam);

  // Classic Soviet walnut living-room wall unit (стенка) against right wall + retro TV console
  for (const [bz, seed] of [[-2.05, 901], [-0.4, 902], [1.25, 903]]) {
    const unit = mountLod(
      THREE,
      assets,
      'wooden_bookshelf_worn',
      { targetHeight: 2.16, anchor: 'bottom' },
      () => createBookshelf(THREE, mats, seed),
      18,
      40
    );
    unit.position.set(hw - 0.34, 0, bz);
    unit.rotation.y = -Math.PI * 0.5;
    g.add(unit);
    if (assets?.hasGlb?.('book_encyclopedia_set_01')) {
      const bks = assets.instantiateGlb('book_encyclopedia_set_01', { targetHeight: 0.25, anchor: 'bottom' });
      if (bks) {
        bks.position.set(hw - 0.34, 1.05, bz + 0.08);
        bks.rotation.y = -Math.PI * 0.5;
        g.add(bks);
      }
    }
  }

  // Detailed retro wooden TV console (splayed tapered legs) + CRT television with speaker slats & V-antenna
  addBox(THREE, g, 1.2, 0.44, 0.56, walnut, 1.95, 0.44, -3.55);
  for (const lx of [-0.48, 0.48]) {
    for (const lz of [-0.2, 0.2]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.016, 0.24, 8), walnut);
      leg.position.set(1.95 + lx, 0.12, -3.55 + lz);
      leg.rotation.z = lx > 0 ? 0.12 : -0.12;
      g.add(leg);
    }
  }
  addBox(THREE, g, 0.78, 0.56, 0.44, walnut, 1.95, 0.94, -3.56);
  addBox(THREE, g, 0.54, 0.42, 0.04, mats.get('windowGlassDark'), 1.85, 0.95, -3.33, false);
  // Speaker grille slats & rotary channel dials
  for (let s = 0; s < 5; s++) {
    addBox(THREE, g, 0.12, 0.016, 0.04, mats.get('brass'), 2.23, 0.78 + s * 0.04, -3.33, false);
  }
  for (const dy of [1.03, 1.11]) {
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.035, 10), mats.get('brass'));
    knob.rotation.x = Math.PI * 0.5;
    knob.position.set(2.23, dy, -3.32);
    g.add(knob);
  }
  // V-shaped chrome rabbit-ear TV antenna
  for (const dir of [-1, 1]) {
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.007, 0.54, 6), mats.get('brushedSteel'));
    ant.position.set(1.95 + dir * 0.18, 1.44, -3.56);
    ant.rotation.z = -dir * 0.55;
    g.add(ant);
  }

  if (assets?.hasGlb?.('mantel_clock_01')) {
    const clk = assets.instantiateGlb('mantel_clock_01', { targetHeight: 0.28, anchor: 'bottom' });
    if (clk) {
      clk.position.set(1.52, 0.66, -3.52);
      g.add(clk);
    }
  }

  // 1970s turned-wood standing floor lamp (торшер) beside left armchair & sofa
  const aptFloorLamp = createFloorLamp(THREE, mats, { withLight: true });
  aptFloorLamp.position.set(-3.22, 0, -2.28);
  g.add(aptFloorLamp);

  // CC0 Sofa, Armchair, Coffee Table (with lacy doily & tea glasses) & Framed Painting
  const sofa = mountLod(THREE, assets, 'Sofa_01', { targetHeight: 0.9, anchor: 'bottom' }, () => createArmchair(THREE, mats), 18, 40);
  sofa.position.set(-hw + 0.85, 0, -0.6);
  sofa.rotation.y = Math.PI * 0.5;
  g.add(sofa);

  const chair = mountLod(THREE, assets, 'ArmChair_01', { targetHeight: 0.92, anchor: 'bottom' }, () => createArmchair(THREE, mats), 18, 40);
  chair.position.set(-2.35, 0, -2.65);
  chair.rotation.y = Math.PI * 0.28;
  g.add(chair);

  const table = mountLod(THREE, assets, 'CoffeeTable_01', { targetHeight: 0.46, anchor: 'bottom' }, null, 18, 40);
  table.position.set(-2.05, 0, 1.55);
  table.rotation.y = Math.PI * 0.5;
  g.add(table);

  // Woven doily & twin Soviet podstakannik tea glasses on the coffee table
  const doily = new THREE.Mesh(new THREE.CircleGeometry(0.28, 16), mats.get('paperCream'));
  doily.rotation.x = -Math.PI * 0.5;
  doily.position.set(-2.05, 0.468, 1.55);
  g.add(doily);
  for (const [gx, gz] of [[-2.14, 1.44], [-1.96, 1.66]]) {
    const holder = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.034, 0.065, 10), mats.get('brass'));
    holder.position.set(gx, 0.502, gz);
    g.add(holder);
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.03, 0.1, 10), mats.get('clearGlass'));
    glass.position.set(gx, 0.525, gz);
    g.add(glass);
  }

  // Soft contact shadows grounding sofa, armchair, coffee table & TV console
  const shadowMat = mats.get('contactShadow');
  for (const [sx, sz, sw, sd] of [
    [-hw + 0.85, -0.6, 1.35, 2.3],
    [-2.35, -2.65, 1.25, 1.25],
    [-2.05, 1.55, 1.15, 1.35],
    [1.95, -3.55, 1.5, 0.9],
  ]) {
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(sw, sd), shadowMat);
    sh.rotation.x = -Math.PI * 0.5;
    sh.position.set(sx, 0.025, sz);
    sh.renderOrder = 2;
    g.add(sh);
  }

  if (assets?.hasGlb?.('fancy_picture_frame_01')) {
    const pf = assets.instantiateGlb('fancy_picture_frame_01', { targetHeight: 0.88, anchor: 'center' });
    if (pf) {
      pf.position.set(1.95, 2.08, -hd + 0.08);
      g.add(pf);
    }
    addBox(THREE, g, 0.88, 0.64, 0.03, mats.get('oilPainting'), 1.95, 2.08, -hd + 0.065, false);
  }

  // Suspended CC0 Chandelier + warm tungsten home glow
  const ch = mountLod(THREE, assets, 'Chandelier_01', { targetHeight: 0.78, anchor: 'top' }, () => createChandelier(THREE, mats), 18, 40);
  ch.position.set(0, h, -0.2);
  g.add(ch);
  const homeLight = new THREE.PointLight(0xffd699, 2.4, 11, 1.5);
  homeLight.position.set(0, h - 0.9, -0.2);
  g.add(homeLight);

  return { group: g, update: null };
}

/**
 * 10. Broadcast News & Podcast Studio (Телестудия и подкаст-зал)
 */
function buildNewsStudio(THREE, mats, options = {}) {
  const assets = options?.assets || null;
  const g = new THREE.Group();
  g.name = 'env-news-studio';

  const w = 11.4;
  const d = 11.2;
  const h = 4.65;
  const hw = w * 0.5;
  const hd = d * 0.5;

  const darkFloor = mats.get('studioDarkFloor');
  const wallMat = mats.get('studioAcousticWall');
  const walnut = mats.get('woodWalnut');
  const cyan = mats.get('studioLedCyan');
  const amber = mats.get('studioLedAmber');
  const screenMat = mats.get('studioBackdropScreen');
  const steel = mats.get('brushedSteel');

  // Glossy dark broadcast studio floor (flat y = 0 inside actor corridor!)
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, d), darkFloor);
  floor.rotation.x = -Math.PI * 0.5;
  floor.receiveShadow = true;
  g.add(floor);

  // Subtle recessed circular LED presenter ring around the central actor stage
  const stageRing = new THREE.Mesh(new THREE.RingGeometry(1.95, 2.04, 48), cyan);
  stageRing.rotation.x = -Math.PI * 0.5;
  stageRing.position.set(0, 0.012, 0);
  g.add(stageRing);

  // Studio enclosure walls & dark acoustic ceiling
  addBox(THREE, g, w, 0.16, d, wallMat, 0, h + 0.08, 0, false);
  addBox(THREE, g, w, h, 0.24, wallMat, 0, h * 0.5, -hd - 0.12, false);
  addBox(THREE, g, w, h, 0.24, wallMat, 0, h * 0.5, hd + 0.12, false);
  addBox(THREE, g, 0.24, h, d, wallMat, -hw - 0.12, h * 0.5, 0, false);
  addBox(THREE, g, 0.24, h, d, wallMat, hw + 0.12, h * 0.5, 0, false);

  // Panoramic LED broadcast video wall centered on back wall + warm walnut acoustic slat wings
  addBox(THREE, g, 6.2, 2.85, 0.14, mats.get('windowFrameDark'), 0, 2.35, -hd + 0.09);
  addBox(THREE, g, 5.9, 2.58, 0.06, screenMat, 0, 2.35, -hd + 0.16, false);
  addBox(THREE, g, 6.24, 0.055, 0.16, cyan, 0, 3.82, -hd + 0.12, false);
  addBox(THREE, g, 6.24, 0.055, 0.16, cyan, 0, 0.88, -hd + 0.12, false);

  // Vertical walnut acoustic slats + subtle warm amber studio accent strips along both side walls
  for (const side of [-1, 1]) {
    for (let z = -hd + 0.9; z <= hd - 1.2; z += 0.42) {
      addBox(THREE, g, 0.08, h - 0.35, 0.14, walnut, side * (hw - 0.06), h * 0.5, z, false);
    }
    for (const lz of [-3.2, 0.2, 3.4]) {
      addBox(THREE, g, 0.07, 3.2, 0.06, amber, side * (hw - 0.12), 2.1, lz, false);
    }
  }

  // Broadcast Anchor Desk positioned cleanly behind ACTOR_CORRIDOR (z = -3.45)
  const desk = createBroadcastDesk(THREE, mats);
  desk.position.set(0, 0, -3.55);
  g.add(desk);

  // Overhead aluminum lighting trusses & studio softboxes
  for (const tz of [-3.2, 0.4, 3.4]) {
    const truss = createStudioLightTruss(THREE, mats, 9.2);
    truss.position.set(0, h - 0.48, tz);
    g.add(truss);
  }

  // Balanced guest interview lounge (CC0 ArmChair + CoffeeTable on left, dark walnut guest chair on right)
  const guestChair = mountLod(THREE, assets, 'ArmChair_01', { targetHeight: 0.94, anchor: 'bottom' }, () => createArmchair(THREE, mats), 18, 40);
  guestChair.position.set(-3.55, 0, -0.5);
  guestChair.rotation.y = Math.PI * 0.35;
  g.add(guestChair);

  const guestChairR = mountLod(THREE, assets, 'ArmChair_01', { targetHeight: 0.94, anchor: 'bottom' }, () => createArmchair(THREE, mats), 18, 40);
  guestChairR.position.set(3.55, 0, -0.5);
  guestChairR.rotation.y = -Math.PI * 0.35;
  g.add(guestChairR);

  const guestTable = mountLod(THREE, assets, 'CoffeeTable_01', { targetHeight: 0.44, anchor: 'bottom' }, null, 18, 40);
  guestTable.position.set(-3.55, 0, 1.35);
  g.add(guestTable);

  // Detailed Broadcast Studio Camera on splayed dolly tripod with matte lens hood, teleprompter & red ON-AIR tally LED
  const camG = new THREE.Group();
  camG.position.set(3.7, 0, 1.75);
  camG.rotation.y = -0.35;
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.3;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 1.28, 8), steel);
    leg.position.set(Math.sin(a) * 0.28, 0.6, Math.cos(a) * 0.28);
    leg.rotation.set(Math.cos(a) * 0.26, 0, -Math.sin(a) * 0.26);
    camG.add(leg);
  }
  addBox(THREE, camG, 0.26, 0.14, 0.26, mats.get('castIron'), 0, 1.22, 0);
  addBox(THREE, camG, 0.34, 0.28, 0.56, mats.get('windowFrameDark'), 0, 1.48, 0.04);
  // Teleprompter matte hood + angled half-mirror glass + red tally beacon
  addBox(THREE, camG, 0.38, 0.32, 0.28, mats.get('castIron'), 0, 1.48, -0.36);
  const prompterGlass = addBox(THREE, camG, 0.32, 0.26, 0.02, mats.get('clearGlass'), 0, 1.48, -0.44, false);
  prompterGlass.rotation.x = 0.55;
  addBox(THREE, camG, 0.14, 0.06, 0.06, mats.get('taillightRed'), 0, 1.66, -0.36, false);
  const camShadow = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15), mats.get('contactShadow'));
  camShadow.rotation.x = -Math.PI * 0.5;
  camShadow.position.y = 0.015;
  camG.add(camShadow);
  g.add(camG);

  // Sleek dark charcoal architectural studio planters with dark soil, grounded CC0 greenery & warm uplights
  for (const [px, pz] of [[3.85, -3.15], [-3.85, -3.15]]) {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.38, 0.58, 16), mats.get('windowFrameDark'));
    pot.position.set(px, 0.29, pz);
    pot.castShadow = true;
    pot.receiveShadow = true;
    g.add(pot);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.025, 8, 20), steel);
    rim.rotation.x = Math.PI * 0.5;
    rim.position.set(px, 0.57, pz);
    g.add(rim);
    const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.04, 14), mats.get('darkBark'));
    soil.position.set(px, 0.55, pz);
    g.add(soil);
    if (assets?.hasGlb?.('shrub_02')) {
      const sh = mountLod(THREE, assets, 'shrub_02', { targetHeight: 0.95, anchor: 'bottom' }, null, 18, 40);
      sh.position.set(px, 0.52, pz);
      g.add(sh);
    }
    const accentUp = new THREE.PointLight(0xffe0b0, 1.15, 3.4, 1.8);
    accentUp.position.set(px, 1.35, pz + 0.35);
    g.add(accentUp);
  }

  // Calibrated 3-point broadcast studio lighting (cool cyan rim + crisp neutral key + warm accent)
  const keyLight = new THREE.PointLight(0xf6f8ff, 2.8, 13, 1.4);
  keyLight.position.set(1.8, 3.7, 2.2);
  g.add(keyLight);
  const rimCyan = new THREE.PointLight(0x52c8ff, 2.2, 10, 1.5);
  rimCyan.position.set(0, 2.8, -4.4);
  g.add(rimCyan);
  const rimWarm = new THREE.PointLight(0xffbe6b, 1.5, 10, 1.5);
  rimWarm.position.set(-4.2, 2.6, 0.2);
  g.add(rimWarm);

  return { group: g, update: null };
}

/**
 * 11. Grand Classical Reading Hall & Library (Читальный зал библиотеки)
 */
function buildGrandLibrary(THREE, mats, options = {}) {
  const assets = options?.assets || null;
  const g = new THREE.Group();
  g.name = 'env-grand-library';

  const w = 12.6;
  const d = 14.4;
  const h = 6.2;
  const hw = w * 0.5;
  const hd = d * 0.5;
  const walnut = mats.get('woodWalnut');
  const marble = mats.get('marbleMantel');
  const plaster = mats.get('interiorPlaster');
  const trim = mats.get('limestoneTrim');
  const iron = mats.get('castIron');

  // Parquet floor + wide marble central reading runner + rich woven crimson/gold aisle carpet (flat at y = 0!)
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mats.get('parquet'));
  floor.rotation.x = -Math.PI * 0.5;
  floor.receiveShadow = true;
  g.add(floor);
  addBox(THREE, g, 3.6, 0.014, d - 0.4, marble, 0, 0.007, 0, false);
  addBox(THREE, g, 2.05, 0.018, d - 2.2, mats.get('studyRug'), 0, 0.014, -0.3, false);

  // Coffered high classical ceiling + perimeter walls
  addBox(THREE, g, w, 0.2, d, mats.get('ceilingPlaster'), 0, h + 0.1, 0, false);
  for (const bz of [-4.6, -1.5, 1.5, 4.6]) {
    addBox(THREE, g, w - 0.2, 0.34, 0.32, walnut, 0, h - 0.17, bz, false);
  }
  addBox(THREE, g, w, h, 0.26, plaster, 0, h * 0.5, -hd - 0.13, false);
  addBox(THREE, g, w, h, 0.26, plaster, 0, h * 0.5, hd + 0.13, false);
  addBox(THREE, g, 0.26, h, d, plaster, -hw - 0.13, h * 0.5, 0, false);
  addBox(THREE, g, 0.26, h, d, plaster, hw + 0.13, h * 0.5, 0, false);

  // Second-tier mezzanine gallery walkway along back & right walls with wrought-iron balustrade
  addBox(THREE, g, w - 0.4, 0.24, 1.55, walnut, 0, 3.08, -hd + 0.82);
  addBox(THREE, g, 1.55, 0.24, d - 0.4, walnut, hw - 0.82, 3.08, 0);
  addBox(THREE, g, w - 2.0, 0.06, 0.08, iron, -0.7, 4.02, -hd + 1.55, false);
  addBox(THREE, g, 0.08, 0.06, d - 2.0, iron, hw - 1.55, 4.02, 0.7, false);
  for (let x = -hw + 0.6; x <= hw - 1.8; x += 0.42) {
    addBox(THREE, g, 0.032, 0.84, 0.032, iron, x, 3.6, -hd + 1.55, false);
  }
  for (let z = -hd + 1.8; z <= hd - 0.6; z += 0.42) {
    addBox(THREE, g, 0.032, 0.84, 0.032, iron, hw - 1.55, 3.6, z, false);
  }

  // Classical marble columns flanking the central hall
  for (const cz of [-4.6, -1.5, 1.5, 4.6]) {
    for (const cx of [-4.2, 4.2]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.29, h - 0.5, 14), marble);
      col.position.set(cx, (h - 0.5) * 0.5 + 0.25, cz);
      col.castShadow = true;
      col.receiveShadow = true;
      g.add(col);
      addBox(THREE, g, 0.72, 0.26, 0.72, trim, cx, 0.13, cz);
      addBox(THREE, g, 0.72, 0.24, 0.72, trim, cx, h - 0.24, cz, false);
    }
  }

  // Tall glowing clerestory windows on left wall pouring golden afternoon sunbeams
  for (const wz of [-3.4, 0.0, 3.4]) {
    addBox(THREE, g, 0.18, 4.2, 2.2, walnut, -hw + 0.05, 3.2, wz, false);
    addBox(THREE, g, 0.06, 3.9, 1.88, mats.get('studyWindowDaylight'), -hw + 0.11, 3.2, wz, false);
    addBox(THREE, g, 0.1, 3.9, 0.07, walnut, -hw + 0.13, 3.2, wz, false);
    addBox(THREE, g, 0.1, 0.07, 1.9, walnut, -hw + 0.13, 3.6, wz, false);
    for (const side of [-1, 1]) {
      const dr = createSculptedDrapery(THREE, mats, 0.75, 4.3, 6, side);
      dr.rotation.y = Math.PI * 0.5;
      dr.position.set(-hw + 0.22, 3.15, wz + side * 1.12);
      g.add(dr);
    }
    const shaft = createSunbeamShaft(THREE, mats, 2.1, 6.8, 'sunbeamWarm');
    shaft.position.set(-hw + 2.8, 2.4, wz);
    shaft.rotation.z = 0.68;
    g.add(shaft);
  }

  // Two tiers of CC0 wooden_bookshelf_worn richly stocked across ALL shelf rows with leather volumes
  const bookMats = [
    mats.get('velvetDrape'),
    mats.get('leatherGreen'),
    mats.get('woodWalnut'),
    mats.get('sovietBlueTrim'),
    mats.get('stuccoOchre'),
  ];
  const addShelf = (x, y, z, rotY, seed) => {
    const sh = mountLod(
      THREE,
      assets,
      'wooden_bookshelf_worn',
      { targetHeight: 2.45, anchor: 'bottom' },
      () => createBookshelf(THREE, mats, seed),
      20,
      46
    );
    sh.position.set(x, y, z);
    sh.rotation.y = rotY;
    g.add(sh);

    // Populate all 5 shelf levels with varied leather-bound book blocks so shelves look genuinely full
    const rngB = createSeededRng(seed * 37);
    const shelfYs = [0.22, 0.64, 1.06, 1.48, 1.9];
    for (let si = 0; si < shelfYs.length; si++) {
      const sy = shelfYs[si];
      if (si === 2 && assets?.hasGlb?.('book_encyclopedia_set_01')) {
        const bk = assets.instantiateGlb('book_encyclopedia_set_01', { targetHeight: 0.27, anchor: 'bottom' });
        if (bk) {
          bk.position.set(0, sy, 0.04);
          sh.add(bk);
          continue;
        }
      }
      let bx = -0.58;
      while (bx < 0.52) {
        const bw = 0.09 + rngB() * 0.13;
        const bh = 0.21 + rngB() * 0.1;
        const bm = bookMats[Math.floor(rngB() * bookMats.length)];
        const vol = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, 0.24), bm);
        vol.position.set(bx + bw * 0.5, sy + bh * 0.5, 0.03);
        sh.add(vol);
        bx += bw + 0.015;
      }
    }
  };
  for (const [bx, seed] of [[-4.2, 11], [-2.1, 12], [2.1, 13], [4.2, 14]]) {
    addShelf(bx, 0, -hd + 0.36, 0, seed);
    addShelf(bx, 3.2, -hd + 0.36, 0, seed + 20);
  }
  for (const [bz, seed] of [[-4.2, 31], [-1.5, 32], [1.5, 33], [4.2, 34]]) {
    addShelf(hw - 0.36, 0, bz, -Math.PI * 0.5, seed);
    addShelf(hw - 0.36, 3.2, bz, -Math.PI * 0.5, seed + 20);
  }

  // Focal back apse: framed oil painting inside ornate arch frame, marble busts on plinths & mantel clock
  addBox(THREE, g, 1.9, 1.05, 0.65, walnut, 0, 0.525, -hd + 0.45);
  if (assets?.hasGlb?.('mantel_clock_01')) {
    const ck = assets.instantiateGlb('mantel_clock_01', { targetHeight: 0.36, anchor: 'bottom' });
    if (ck) {
      ck.position.set(0, 1.06, -hd + 0.45);
      g.add(ck);
    }
  }
  if (assets?.hasGlb?.('ornate_mirror_01')) {
    const mr = assets.instantiateGlb('ornate_mirror_01', { targetHeight: 1.55, anchor: 'center' });
    if (mr) {
      mr.position.set(0, 2.28, -hd + 0.16);
      g.add(mr);
    }
  }
  // Classical landscape canvas nestled inside the ornate frame (eliminates blank orange panel)
  addBox(THREE, g, 0.84, 1.18, 0.04, mats.get('oilPainting'), 0, 2.22, -hd + 0.22, false);
  for (const bx of [-1.45, 1.45]) {
    addBox(THREE, g, 0.55, 1.15, 0.55, marble, bx, 0.575, -hd + 1.0);
    if (assets?.hasGlb?.('marble_bust_01')) {
      const bust = mountLod(THREE, assets, 'marble_bust_01', { targetHeight: 0.56, anchor: 'bottom' }, null, 18, 42);
      bust.position.set(bx, 1.16, -hd + 1.0);
      g.add(bust);
    }
  }

  // Oak & brass rolling mezzanine library ladders leaning against back-left & right-wall bookcases
  const ladderBack = createLibraryLadder(THREE, mats, 3.65);
  ladderBack.position.set(-3.1, 0, -hd + 1.05);
  g.add(ladderBack);
  const ladderRight = createLibraryLadder(THREE, mats, 3.65);
  ladderRight.position.set(hw - 1.05, 0, -2.8);
  ladderRight.rotation.y = -Math.PI * 0.5;
  g.add(ladderRight);

  // Grand oak reading tables flanking the central aisle + warm localized reading-lamp pools (x ∈ [-1.6, 1.6] open!)
  for (const [tx, tz] of [[-3.3, -2.5], [3.3, -2.5], [-3.3, 2.5], [3.3, 2.5]]) {
    const rt = createReadingTable(THREE, mats);
    rt.position.set(tx, 0, tz);
    rt.rotation.y = Math.PI * 0.5;
    g.add(rt);
    const ch = mountLod(THREE, assets, 'ArmChair_01', { targetHeight: 0.92, anchor: 'bottom' }, () => createArmchair(THREE, mats), 18, 42);
    ch.position.set(tx > 0 ? tx + 0.92 : tx - 0.92, 0, tz);
    ch.rotation.y = tx > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
    g.add(ch);
    const deskPool = new THREE.PointLight(0xffd68e, 1.05, 4.0, 1.7);
    deskPool.position.set(tx, 1.38, tz);
    g.add(deskPool);
  }

  // Twin suspended CC0 Chandeliers & warm library illumination
  for (const cz of [-2.8, 2.8]) {
    const ch = mountLod(THREE, assets, 'Chandelier_01', { targetHeight: 1.35, anchor: 'top' }, () => createChandelier(THREE, mats), 24, 52);
    ch.position.set(0, h, cz);
    g.add(ch);
    const pt = new THREE.PointLight(0xffdfb0, 2.6, 14, 1.4);
    pt.position.set(0, h - 1.6, cz);
    g.add(pt);
  }

  return { group: g, update: null };
}

/**
 * 12. Historic Railway Station Platform (Вокзальный перрон)
 */
function buildTrainStation(THREE, mats, options = {}) {
  const assets = options?.assets || null;
  const g = new THREE.Group();
  g.name = 'env-train-station';

  addHorizonGround(THREE, g, mats.get('railwayBallast'), -0.98, 240);

  // Elevated wide concrete/stone passenger platform centered at x = 0, top surface strictly at y = 0!
  addBox(THREE, g, 9.2, 0.96, 86, mats.get('sidewalk'), 0, -0.48, -6);
  // Yellow/cream platform safety edge line along track side (+X = 4.32)
  addBox(THREE, g, 0.24, 0.02, 86, mats.get('roadMarking'), 4.25, 0.01, -6, false);
  // Dark concrete platform apron overhang wall
  addBox(THREE, g, 0.35, 0.96, 86, mats.get('stonePlinth'), 4.52, -0.48, -6);

  // Riveted cast-iron gullwing station platform canopy overhead + hanging clock
  const canopy = createTrainCanopy(THREE, mats, 42);
  canopy.position.set(-0.6, 0, -6);
  g.add(canopy);

  // Railway tracks (ballast, timber sleepers, twin polished steel rails) on right side (x = 6.5 & x = 11.2)
  const railMat = mats.get('railSteel');
  const sleeperMat = mats.get('woodWeathered');
  for (const trackX of [6.5, 11.4]) {
    for (const rx of [-0.76, 0.76]) {
      addBox(THREE, g, 0.09, 0.16, 96, railMat, trackX + rx, -0.88, -6);
    }
    for (let sz = -48; sz <= 34; sz += 0.95) {
      addBox(THREE, g, 2.35, 0.12, 0.22, sleeperMat, trackX, -0.94, sz, false);
    }
  }

  // Parked Russian long-distance dark-green passenger train along Track 1 (x = 6.5) + second train on Track 2 for depth!
  for (const cz of [-21, 2.2]) {
    const car = createPassengerRailcar(THREE, mats, 22.4);
    car.position.set(6.5, -0.96, cz);
    g.add(car);
  }
  const farCar = createPassengerRailcar(THREE, mats, 22.4);
  farCar.position.set(11.4, -0.96, -32);
  g.add(farCar);

  // Overhead electrified railway catenary gantries & wires
  const iron = mats.get('castIron');
  const gantZs = [-30, -14, 2, 18];
  for (let i = 0; i < gantZs.length; i++) {
    const gz = gantZs[i];
    addBox(THREE, g, 0.26, 7.6, 0.26, iron, 14.2, 2.8, gz);
    addBox(THREE, g, 9.6, 0.22, 0.22, iron, 9.6, 6.2, gz);
    if (i > 0) {
      addCable(THREE, g, [6.5, 5.4, gantZs[i - 1]], [6.5, 5.4, gz], 0.14, iron);
      addCable(THREE, g, [11.4, 5.4, gantZs[i - 1]], [11.4, 5.4, gz], 0.14, iron);
    }
  }

  // Historic classical railway terminal building facade along left edge (x = -9.6)
  for (const [tz, seed] of [[-24, 121], [-6, 122], [12, 123]]) {
    const terminal = createHistoricBuilding(THREE, mats, {
      floors: 3,
      bays: 5,
      depth: 10,
      facadeMat: seed === 122 ? mats.get('stuccoOchre') : mats.get('brick'),
      seed,
      assets,
    });
    terminal.rotation.y = Math.PI * 0.5;
    terminal.position.set(-9.6, 0, tz);
    g.add(terminal);
  }

  // Platform props: illuminated Russian departure timetable board, CC0 benches, CC0 metal trash cans, porter luggage truck & CC0 vintage suitcases!
  const timetable = createStationTimetableBoard(THREE, mats);
  timetable.position.set(-3.35, 0, -1.2);
  timetable.rotation.y = Math.PI * 0.42;
  g.add(timetable);

  for (const bz of [-15, -5.2, 6.2]) {
    const bench = mountLod(
      THREE,
      assets,
      'painted_wooden_bench',
      { targetHeight: 0.86, anchor: 'bottom' },
      () => createParkBench(THREE, mats, 'historic'),
      26,
      58
    );
    bench.position.set(-3.2, 0, bz);
    bench.rotation.y = Math.PI * 0.5;
    g.add(bench);
    const bin = createTrashBin(THREE, mats);
    bin.position.set(-3.2, 0, bz + 1.45);
    g.add(bin);
  }

  if (assets?.hasGlb?.('utility_box_01')) {
    const ub = mountLod(THREE, assets, 'utility_box_01', { targetHeight: 1.38, anchor: 'bottom' }, null, 24, 54);
    ub.position.set(-4.0, 0, -10.8);
    ub.rotation.y = Math.PI * 0.5;
    g.add(ub);
  }
  const stCans = mountLod(THREE, assets, 'metal_trash_can', { targetHeight: 0.74, anchor: 'bottom' }, null, 22, 50);
  if (stCans && stCans.children.length > 0) {
    stCans.position.set(-3.9, 0, -12.3);
    stCans.rotation.y = Math.PI * 0.5;
    g.add(stCans);
  }

  // Porter's steel hand truck & stacked cargo crates + real CC0 leather travel suitcases beside benches
  const porterTruck = mountLod(THREE, assets, 'hand_truck', { targetHeight: 1.2, anchor: 'bottom' }, null, 24, 54);
  if (porterTruck && porterTruck.children.length > 0) {
    porterTruck.position.set(-2.75, 0, -8.8);
    porterTruck.rotation.y = Math.PI * 0.35;
    g.add(porterTruck);
  }
  const cargoCrate = mountLod(THREE, assets, 'wooden_crate_01', { targetHeight: 0.56, anchor: 'bottom' }, null, 22, 48);
  if (cargoCrate && cargoCrate.children.length > 0) {
    cargoCrate.position.set(-3.45, 0, -9.4);
    cargoCrate.rotation.y = 0.22;
    g.add(cargoCrate);
  }
  for (const [sx, sz, h, rot] of [
    [-2.45, -4.0, 0.54, 0.28],
    [-2.55, -13.6, 0.58, -0.32],
    [-2.55, 4.9, 0.52, 0.45],
  ]) {
    const suit = mountLod(
      THREE,
      assets,
      'vintage_suitcase',
      { targetHeight: h, anchor: 'bottom' },
      () => createVintageSuitcases(THREE, mats),
      26,
      56
    );
    suit.position.set(sx, 0, sz);
    suit.rotation.y = rot;
    g.add(suit);
  }

  for (const uz of [-7.6, 1.8]) {
    const urn = createStoneUrnPlanter(THREE, mats);
    urn.position.set(-4.15, 0, uz);
    g.add(urn);
  }

  for (const pz of [-22, 14]) {
    const lamp = createStreetLamp(THREE, mats, 'historic');
    lamp.position.set(2.8, 0, pz);
    g.add(lamp);
  }

  // Platform concrete weathering cracks, damp puddles & blown autumn leaves
  for (const [cx, cz, cw, cd, rot] of [
    [1.8, -5.5, 2.2, 2.4, 0.3],
    [-1.4, -12.2, 2.0, 2.2, -0.4],
  ]) {
    const cr = new THREE.Mesh(new THREE.PlaneGeometry(cw, cd), mats.get('asphaltCrack'));
    cr.rotation.x = -Math.PI * 0.5;
    cr.rotation.z = rot;
    cr.position.set(cx, 0.008, cz);
    cr.renderOrder = 1;
    g.add(cr);
  }

  const puddleMat = mats.get('wetPuddle');
  for (const [px, pz, rx, rz] of [
    [2.6, -2.0, 1.8, 3.0],
    [-2.1, -8.5, 2.0, 2.8],
    [2.4, -14.2, 1.9, 2.7],
  ]) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(rx, rz), puddleMat);
    p.rotation.x = -Math.PI * 0.5;
    p.position.set(px, 0.012, pz);
    p.renderOrder = 2;
    g.add(p);
  }

  // Distant railway signal gantry, brick locomotive depot & treeline closing the far platform horizon
  addBox(THREE, g, 0.34, 8.2, 0.34, iron, -3.5, 3.1, -46);
  addBox(THREE, g, 0.34, 8.2, 0.34, iron, 14.5, 3.1, -46);
  addBox(THREE, g, 18.6, 0.45, 0.45, iron, 5.5, 6.8, -46);
  addBox(THREE, g, 0.45, 1.15, 0.35, iron, 6.5, 6.1, -45.7);
  addBox(THREE, g, 0.2, 0.2, 0.12, mats.get('trafficGreen'), 6.5, 6.35, -45.5, false);

  const farDepot = createHistoricBuilding(THREE, mats, {
    floors: 3,
    bays: 6,
    depth: 9,
    facadeMat: mats.get('brick'),
    seed: 129,
  });
  farDepot.position.set(-2.5, -0.96, -64);
  g.add(farDepot);
  for (const [tx, tz, seed] of [[15, -42, 125], [17, -54, 126], [10, -56, 127], [-8, -50, 128]]) {
    const tr = createTree(THREE, mats, 'linden', 1.25, { seed });
    tr.position.set(tx, -0.96, tz);
    g.add(tr);
  }

  return { group: g, update: null };
}

/**
 * 13. Classical Granite River Embankment (Набережная реки)
 */
function buildRiverEmbankment(THREE, mats, options = {}) {
  const assets = options?.assets || null;
  const g = new THREE.Group();
  g.name = 'env-river-embankment';

  // Wide river surface on the right (+X) reflecting sky & distant classical skyline
  const river = new THREE.Mesh(new THREE.PlaneGeometry(160, 220), mats.get('riverWater'));
  river.rotation.x = -Math.PI * 0.5;
  river.position.set(62, -1.85, -16);
  g.add(river);

  // Continuous pink-granite embankment retaining wall with waterline algae/moss staining
  addBox(THREE, g, 14.8, 2.2, 148, mats.get('granitePink'), -2.8, -1.13, -24);
  const mossMat = mats.get('mossWaterline');
  for (let mz = -56; mz <= 22; mz += 12) {
    const mStrip = new THREE.Mesh(new THREE.PlaneGeometry(11.8, 0.95), mossMat);
    mStrip.rotation.y = Math.PI * 0.5;
    mStrip.position.set(4.64, -1.52, mz);
    mStrip.renderOrder = 2;
    g.add(mStrip);
  }

  const prom = new THREE.Mesh(new THREE.PlaneGeometry(14.4, 148), mats.get('cobblestone'));
  prom.rotation.x = -Math.PI * 0.5;
  prom.position.set(-2.8, 0, -24);
  prom.receiveShadow = true;
  g.add(prom);

  // Continuous granite & wrought-iron embankment balustrade + riverside mooring bollards along river edge (x = 4.35)
  for (let z = -60; z <= 28; z += 8.0) {
    const bal = createEmbankmentBalustrade(THREE, mats, 8.0);
    bal.position.set(4.35, 0, z);
    g.add(bal);
    if (z >= -28 && z <= 12) {
      const boll = createBollard(THREE, mats);
      boll.position.set(3.85, 0, z + 4.0);
      g.add(boll);
    }
  }

  // Classical 19th-century St. Petersburg / Moscow pastel facades lining the left bank
  const pals = [mats.get('stuccoOchre'), mats.get('stuccoSage'), mats.get('stuccoCream'), mats.get('stuccoTerracotta')];
  for (let i = 0; i < 5; i++) {
    const b = createHistoricBuilding(THREE, mats, {
      floors: i % 2 === 0 ? 4 : 3,
      bays: 5,
      depth: 10,
      facadeMat: pals[i % pals.length],
      seed: 130 + i,
      hasAwning: i === 2,
      hangingSign: i === 1 || i === 3,
      assets,
    });
    b.rotation.y = Math.PI * 0.5;
    b.position.set(-14.6, 0, -38 + i * 16.2);
    g.add(b);
  }

  // Classical domed landmark pavilion closing the left riverside vista
  const landmark = createHistoricBuilding(THREE, mats, {
    floors: 3,
    bays: 6,
    depth: 11,
    facadeMat: mats.get('stuccoCream'),
    seed: 139,
  });
  landmark.position.set(-11.5, 0, -58);
  g.add(landmark);
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 3.3, 2.8, 18), mats.get('limestoneTrim'));
  drum.position.set(-11.5, 13.8, -58);
  g.add(drum);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(3.05, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.52), mats.get('brass'));
  dome.position.set(-11.5, 15.15, -58);
  g.add(dome);
  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.22, 4.4, 10), mats.get('brass'));
  spire.position.set(-11.5, 19.6, -58);
  g.add(spire);

  // Sculpted 3-arch St. Petersburg pink-granite river bridge + classical far-end embankment building closing horizon!
  const bridge = createGraniteArchBridge(THREE, mats);
  bridge.position.set(31.5, -0.75, -50);
  g.add(bridge);

  const farApproach = createHistoricBuilding(THREE, mats, {
    floors: 4,
    bays: 6,
    depth: 10,
    facadeMat: mats.get('stuccoOchre'),
    seed: 141,
  });
  farApproach.position.set(0.5, 0, -68);
  g.add(farApproach);
  for (const [tx, tz, seed] of [[-2.5, -56, 136], [2.4, -58, 137]]) {
    const tr = createTree(THREE, mats, 'linden', 1.15, { seed });
    tr.position.set(tx, 0, tz);
    g.add(tr);
  }

  // Classic Moscow/Neva river pleasure launch (речной трамвайчик) gliding smoothly across the river
  const boat = createRiverPleasureBoat(THREE, mats);
  boat.position.set(17.5, -1.82, -20);
  boat.rotation.y = Math.PI * 0.5 + 0.08;
  g.add(boat);

  // Opposite bank distant silhouette buildings across the river
  for (let i = 0; i < 4; i++) {
    const farB = createHistoricBuilding(THREE, mats, {
      floors: 4,
      bays: 6,
      depth: 10,
      facadeMat: pals[(i + 1) % pals.length],
      seed: 145 + i,
    });
    farB.rotation.y = -Math.PI * 0.5;
    farB.position.set(56, -1.5, -42 + i * 20);
    g.add(farB);
  }

  // Historic double-lantern streetlamps, CC0 benches, CC0 metal trash cans, riverside café terrace, bike rack, urns & linden trees
  for (const lz of [-28, -16, -4, 8, 20]) {
    const l = createStreetLamp(THREE, mats, 'historic');
    l.position.set(3.55, 0, lz);
    g.add(l);
  }

  for (const [cx, cz, cream] of [[-7.2, -10.5, false], [-7.2, 0.5, true]]) {
    const cafe = createCafeTableSet(THREE, mats, { umbrella: true, cream });
    cafe.position.set(cx, 0, cz);
    cafe.rotation.y = Math.PI * 0.5;
    g.add(cafe);
  }
  const riverTerrace = mountLod(
    THREE,
    assets,
    'outdoor_table_chair_set_01',
    { targetHeight: 0.92, anchor: 'bottom' },
    () => createCafeTableSet(THREE, mats, { umbrella: false, cream: true }),
    26,
    58
  );
  riverTerrace.position.set(-7.1, 0, -5.2);
  riverTerrace.rotation.y = Math.PI * 0.48;
  g.add(riverTerrace);

  const riverBike = createBikeRack(THREE, mats);
  riverBike.position.set(-7.4, 0, 5.2);
  riverBike.rotation.y = Math.PI * 0.5;
  g.add(riverBike);

  for (const [ux, uz, rot] of [[-7.6, -13.6, 0.4], [-7.6, -2.5, 1.9], [3.3, -14.0, 0.8]]) {
    const urn = createStoneUrnPlanter(THREE, mats);
    urn.position.set(ux, 0, uz);
    urn.rotation.y = rot;
    g.add(urn);
  }

  for (const [bx, bz, rot] of [
    [3.15, -9.5, -Math.PI * 0.5],
    [3.15, 2.2, -Math.PI * 0.5],
    [-6.6, -7.8, Math.PI * 0.5],
  ]) {
    const bench = mountLod(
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

  for (const [tx, tz, seed] of [[-7.2, -16, 131], [-7.2, 4, 132], [-7.2, -32, 133], [-6.8, -46, 134]]) {
    const t = createTree(THREE, mats, 'linden', 1.05, { seed });
    t.position.set(tx, 0, tz);
    g.add(t);
  }

  for (const [px, pz, rx, rz] of [
    [-2.4, -3.6, 2.2, 3.6],
    [1.8, -11.5, 2.0, 3.2],
    [-1.8, -20.0, 2.1, 3.4],
  ]) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(rx, rz), mats.get('wetPuddle'));
    p.rotation.x = -Math.PI * 0.5;
    p.position.set(px, 0.012, pz);
    p.renderOrder = 2;
    g.add(p);
  }

  // Scattered autumn leaves drifting near balustrade plinths
  const leafMat = mats.get('fallenLeaves');
  for (const [lx, lz, sc, rot] of [
    [3.4, -5.8, 1.5, 0.6],
    [3.3, 4.4, 1.65, 2.1],
    [-6.2, -14.2, 1.7, 1.3],
  ]) {
    const lf = new THREE.Mesh(new THREE.PlaneGeometry(sc, sc), leafMat);
    lf.rotation.x = -Math.PI * 0.5;
    lf.rotation.z = rot;
    lf.position.set(lx, 0.014, lz);
    lf.renderOrder = 2;
    g.add(lf);
  }

  const riverMat = mats.get('riverWater');
  const update = (elapsed) => {
    river.position.y = -1.85 + Math.sin(elapsed * 1.4) * 0.022;
    boat.position.y = -1.82 + Math.sin(elapsed * 1.4 + 0.6) * 0.038;
    boat.rotation.z = Math.sin(elapsed * 1.1) * 0.018;
    if (riverMat?.normalMap) {
      riverMat.normalMap.offset.set(elapsed * 0.012, elapsed * 0.022);
    }
  };
  return { group: g, update };
}

/**
 * 14. Alpine Mountain Lake & Timber Pier (Горное озеро и пирс)
 */
function buildMountainLake(THREE, mats, options = {}) {
  const assets = options?.assets || null;
  const g = new THREE.Group();
  g.name = 'env-mountain-lake';

  // Sculpted shoreline & distant towering alpine peaks
  const terrain = createTerrain(THREE, mats.get('forestFloor'), 240, 220, 72, 72, mountainLakeHeightAt);
  g.add(terrain);

  // Sculpted continuous high-resolution alpine granite & snow-dusted mountain ridges (ZERO low-poly cones!)
  const buildAlpineRidge = (zCenter, width, depth, maxH, seed, snowLine) => {
    const geo = new THREE.PlaneGeometry(width, depth, 96, 26);
    geo.rotateX(-Math.PI * 0.5);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const cForest = new THREE.Color(0x2c3b30);
    const cGranite = new THREE.Color(0x525a63);
    const cSlate = new THREE.Color(0x6c7580);
    const cSnow = new THREE.Color(0xdce5ee);
    const tmp = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vz = pos.getZ(i);
      // Smooth bell envelope across Z so front & back skirt seamlessly below lake waterline
      const envZ = Math.max(0, Math.cos((vz / (depth * 0.5)) * Math.PI * 0.5));
      const envX = Math.max(0.15, Math.cos((vx / (width * 0.52)) * Math.PI * 0.42));
      // Multi-octave ridged alpine peaks: 1 - |sin| creates natural razor crags and saddles
      const r1 = 1 - Math.abs(Math.sin(vx * 0.036 + seed) * Math.cos(vz * 0.045 - seed * 0.4));
      const r2 = 1 - Math.abs(Math.sin(vx * 0.082 - vz * 0.06 + seed * 1.7));
      const r3 = 0.5 + 0.5 * Math.sin(vx * 0.17 + vz * 0.19 + seed * 2.9);
      const peakFactor = Math.pow(r1 * 0.62 + r2 * 0.28 + r3 * 0.1, 1.55);
      const h = -1.6 + Math.pow(envZ, 1.15) * envX * peakFactor * maxH;
      pos.setY(i, h);

      // Altitude + ridge-slope natural alpine color banding (conifer base -> dark granite -> snow caps)
      if (h < 2.2) {
        tmp.copy(cForest).lerp(cGranite, Math.max(0, (h + 0.5) / 2.7));
      } else if (h < snowLine) {
        const t = (h - 2.2) / Math.max(1, snowLine - 2.2);
        tmp.copy(cGranite).lerp(cSlate, t);
      } else {
        const snowBlend = Math.min(1, (h - snowLine) / 6.5 + r3 * 0.25);
        tmp.copy(cSlate).lerp(cSnow, snowBlend);
      }
      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, mats.get('alpineRock'));
    mesh.position.set(0, 0, zCenter);
    mesh.receiveShadow = true;
    return mesh;
  };
  g.add(buildAlpineRidge(-60, 210, 42, 27, 1.4, 11.0));
  g.add(buildAlpineRidge(-86, 260, 54, 44, 3.8, 14.5));

  // Deep crystal alpine lake reflecting sky & mountains
  const lake = new THREE.Mesh(new THREE.PlaneGeometry(180, 96), mats.get('lakeWater'));
  lake.rotation.x = -Math.PI * 0.5;
  lake.position.set(0, -0.35, -38);
  g.add(lake);

  // Packed gravel approach trail leading cleanly onto the wooden pier (flat y = 0 in ACTOR_CORRIDOR!)
  const approach = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 10.5), mats.get('dirtTrack'));
  approach.rotation.x = -Math.PI * 0.5;
  approach.position.set(0, 0.014, 1.6);
  approach.receiveShadow = true;
  g.add(approach);

  // Weathered lakeside wooden pier extending from z = -2.2 out over the water to z = -15.2
  const pier = createWoodenPier(THREE, mats, 13.0, 3.2);
  pier.position.set(0, -0.06, -8.8);
  g.add(pier);

  // Hero CC0 mossy shoreline boulders, fallen driftwood & stumps with 3-tier mobile LOD
  for (const [rx, rz, id, h, rot, seed] of [
    [-4.2, -3.8, 'rock_moss_set_01', 1.35, 0.6, 141],
    [4.4, -4.2, 'rock_moss_set_02', 1.48, 2.1, 142],
    [-8.5, -7.2, 'rock_moss_set_02', 1.85, 1.4, 143],
    [9.2, -8.0, 'rock_moss_set_01', 1.75, 3.2, 144],
    [-5.8, 2.2, 'rock_moss_set_01', 1.15, 0.9, 145],
  ]) {
    const r = mountLod(
      THREE,
      assets,
      id,
      { targetHeight: h, anchor: 'bottom', yOffset: -0.1 },
      () => createMossyRockCluster(THREE, mats, seed),
      28,
      68
    );
    r.position.set(rx, mountainLakeHeightAt(rx, rz), rz);
    r.rotation.y = rot;
    g.add(r);
  }

  const driftwood = mountLod(
    THREE,
    assets,
    'dead_tree_trunk',
    { targetWidth: 3.4, anchor: 'bottom', yOffset: -0.08 },
    () => createFallenLog(THREE, mats, 3.4),
    30,
    68
  );
  driftwood.position.set(5.4, mountainLakeHeightAt(5.4, -1.6), -1.6);
  driftwood.rotation.y = 0.72;
  g.add(driftwood);

  // Hero foreground curved-bough conifers & birches framing the lakeside cove
  for (const [tx, tz, sp, sc, seed] of [
    [-5.8, -1.2, 'spruce', 1.24, 1401],
    [6.2, -0.4, 'birch', 1.16, 1402],
    [-9.2, -5.5, 'spruce', 1.35, 1403],
    [10.2, -5.2, 'spruce', 1.32, 1404],
    [-6.6, 4.8, 'birch', 1.12, 1405],
  ]) {
    const t = createTree(THREE, mats, sp, sc, { seed });
    t.position.set(tx, mountainLakeHeightAt(tx, tz) - 0.08, tz);
    g.add(t);
  }

  // Instanced curved-bough alpine spruce & birch timberline along left/right shores & continuous far shoreline
  const rng = createSeededRng(1442);
  const grove = [];
  for (let i = 0; i < 165; i++) {
    const isFar = i >= 74;
    const x = isFar ? (rng() - 0.5) * 124 : (rng() > 0.5 ? 1 : -1) * (9.5 + rng() * 34);
    const z = isFar ? -43 - rng() * 14 : -18 + rng() * 36;
    const y = isFar ? -0.15 + rng() * 1.6 : mountainLakeHeightAt(x, z);
    if (!isFar && y < -0.15) continue;
    grove.push({
      species: rng() > 0.26 ? 'spruce' : 'birch',
      x,
      y: y - 0.12,
      z,
      scale: isFar ? 1.05 + rng() * 0.72 : 0.9 + rng() * 0.65,
      rot: rng() * Math.PI * 2,
      tint: (rng() - 0.5) * 1.4,
    });
  }
  g.add(createInstancedForestGrove(THREE, mats, grove));

  // Handcrafted wooden rowboat moored in open lake water on left side of pier + taut rope line & pier-head lantern
  const rowboat = createWoodenRowboat(THREE, mats);
  rowboat.position.set(-2.95, -0.32, -11.4);
  rowboat.rotation.y = -0.32;
  g.add(rowboat);
  addCable(THREE, g, [-1.28, 0.28, -14.6], [-2.35, -0.02, -9.8], 0.24, mats.get('woodWeathered'));

  // Rustic lakeside pier-head timber post lantern with warm glowing amber bulb
  addBox(THREE, g, 0.14, 1.95, 0.14, mats.get('darkBark'), -1.35, 1.02, -14.2);
  addBox(THREE, g, 0.42, 0.08, 0.1, mats.get('castIron'), -1.18, 1.92, -14.2, false);
  const pierBulb = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.24, 10), mats.get('lampBulbWarm'));
  pierBulb.position.set(-1.02, 1.72, -14.2);
  g.add(pierBulb);
  const pierCap = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.1, 8), mats.get('castIron'));
  pierCap.position.set(-1.02, 1.88, -14.2);
  g.add(pierCap);
  const pierGlow = new THREE.PointLight(0xffc478, 1.45, 7.8, 1.6);
  pierGlow.position.set(-1.02, 1.68, -14.2);
  g.add(pierGlow);

  // Shoreline CC0 ferns, alpine wildflowers & lakeside reed tufts
  if (assets?.hasGlb?.('fern_02')) {
    for (let i = 0; i < 14; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const fx = side * (3.2 + rng() * 4.5);
      const fz = -2.8 + rng() * 6.5;
      const fern = mountLod(THREE, assets, 'fern_02', { targetHeight: 0.62, anchor: 'bottom', yOffset: -0.04 }, null, 20, 48);
      fern.position.set(fx, mountainLakeHeightAt(fx, fz), fz);
      fern.rotation.y = rng() * Math.PI * 2;
      g.add(fern);
    }
  }
  for (const [fx, fz, seed] of [
    [-2.8, -2.5, 1421],
    [2.9, -2.2, 1422],
    [-3.6, 0.6, 1423],
    [3.5, 1.2, 1424],
    [-4.8, -1.8, 1425],
    [4.4, -0.5, 1426],
  ]) {
    const wf = createWildflowerPatch(THREE, mats, seed);
    wf.position.set(fx, mountainLakeHeightAt(fx, fz), fz);
    g.add(wf);
  }

  const update = (elapsed) => {
    lake.position.y = -0.35 + Math.sin(elapsed * 1.2) * 0.018;
    rowboat.position.y = -0.32 + Math.sin(elapsed * 1.25 + 0.5) * 0.032;
    rowboat.rotation.z = Math.sin(elapsed * 0.95) * 0.042;
    rowboat.rotation.x = Math.cos(elapsed * 0.8) * 0.022;
  };
  return { group: g, update };
}

/**
 * 15. Winter Siberian Taiga & Snow-Covered Log Lodge (Зимний лес и заимка)
 */
function buildWinterTaiga(THREE, mats, options = {}) {
  const assets = options?.assets || null;
  const g = new THREE.Group();
  g.name = 'env-winter-taiga';

  // Sculpted snow_02 photo-PBR rolling winter terrain (flat packed trail in ACTOR_CORRIDOR!)
  const terrain = createTerrain(THREE, mats.get('snowGround'), 220, 220, 68, 68, winterTaigaHeightAt);
  g.add(terrain);

  // Cozy snow-roofed Siberian log hunting lodge (заимка) with warm glowing windows
  const lodge = createVillageIzba(THREE, mats, {
    width: 6.8,
    depth: 7.6,
    snowRoof: true,
    trimMat: mats.get('sovietRed'),
  });
  lodge.position.set(8.6, winterTaigaHeightAt(8.6, -11.5) - 0.06, -11.5);
  lodge.rotation.y = -Math.PI * 0.32;
  g.add(lodge);

  // Warm cabin window & porch spill PointLight casting cozy golden light onto crisp snow
  const cabinGlow = new THREE.PointLight(0xffb45c, 2.8, 12, 1.6);
  cabinGlow.position.set(5.8, 2.1, -8.5);
  g.add(cabinGlow);

  // Firewood stack, rustic wooden fence & snow-dusted bench beside the trail
  const wood = createFirewoodStack(THREE, mats);
  wood.position.set(5.4, winterTaigaHeightAt(5.4, -7.2), -7.2);
  wood.rotation.y = -Math.PI * 0.32;
  g.add(wood);

  for (let i = 0; i < 3; i++) {
    const f = createPicketFenceSegment(THREE, mats, 3.1, 1.05);
    f.position.set(4.6 + i * 2.2, winterTaigaHeightAt(4.6 + i * 2.2, -4.6), -4.6 - i * 1.5);
    f.rotation.y = -0.58;
    g.add(f);
  }

  const bench = mountLod(
    THREE,
    assets,
    'painted_wooden_bench',
    { targetHeight: 0.86, anchor: 'bottom' },
    () => createParkBench(THREE, mats, 'soviet'),
    26,
    58
  );
  bench.position.set(-3.2, winterTaigaHeightAt(-3.2, -3.5), -3.5);
  bench.rotation.y = Math.PI * 0.42;
  g.add(bench);

  // Half-buried mossy boulders & fallen snow-dusted log with 3-tier mobile LOD
  for (const [rx, rz, id, h, rot, seed] of [
    [-4.2, -8.5, 'rock_moss_set_01', 1.15, 0.7, 151],
    [4.4, 2.2, 'rock_moss_set_02', 1.08, 2.0, 152],
    [-4.6, 1.6, 'rock_moss_set_02', 1.2, 1.3, 153],
  ]) {
    const r = mountLod(
      THREE,
      assets,
      id,
      { targetHeight: h, anchor: 'bottom', yOffset: -0.14 },
      () => createMossyRockCluster(THREE, mats, seed),
      28,
      64
    );
    r.position.set(rx, winterTaigaHeightAt(rx, rz), rz);
    r.rotation.y = rot;
    g.add(r);
  }

  const log = mountLod(
    THREE,
    assets,
    'dead_tree_trunk',
    { targetWidth: 3.3, anchor: 'bottom', yOffset: -0.12 },
    () => createFallenLog(THREE, mats, 3.3),
    30,
    64
  );
  log.position.set(-4.5, winterTaigaHeightAt(-4.5, -12.5), -12.5);
  log.rotation.y = 0.48;
  g.add(log);

  // Hero 3D curved-bough snow-dusted spruces (ZERO cones!)
  for (const [tx, tz, sc, seed] of [
    [-4.8, -5.2, 1.26, 1501],
    [-5.2, 2.5, 1.18, 1502],
    [5.4, 1.8, 1.22, 1503],
    [-3.9, -15.4, 1.34, 1504],
    [2.8, -17.2, 1.28, 1505],
  ]) {
    const t = createTree(THREE, mats, 'snow-spruce', sc, { seed });
    t.position.set(tx, winterTaigaHeightAt(tx, tz) - 0.1, tz);
    t.rotation.y = seed * 0.73;
    g.add(t);
  }

  // Dense instanced snowy taiga spruce & winter silver-birch forest closing the entire horizon
  const rng = createSeededRng(1551);
  const placements = [];
  for (let i = 0; i < 165; i++) {
    const angle = rng() * Math.PI * 2;
    const rad = 6.2 + rng() * 48;
    const x = Math.cos(angle) * rad;
    const z = Math.sin(angle) * rad - 8;
    const tc = Math.abs(z) < 4.5 ? 0 : Math.sin(z * 0.075) * 1.5;
    if (Math.abs(x - tc) < 3.8) continue;
    if (Math.hypot(x - 8.6, z + 11.5) < 6.8) continue; // keep cabin yard clear
    if (x > 1.2 && x < 7.8 && z > -9.2 && z < 0.8) continue; // keep sightline to cabin porch unobstructed!
    placements.push({
      species: rng() > 0.2 ? 'snow-spruce' : 'birch',
      x,
      y: winterTaigaHeightAt(x, z) - 0.16,
      z,
      scale: 0.9 + rng() * 0.68,
      rot: rng() * Math.PI * 2,
      tint: (rng() - 0.5) * 1.2,
    });
  }
  for (let i = 0; i < 36; i++) {
    const z = -22 - rng() * 32;
    const x = (rng() - 0.5) * 44;
    placements.push({
      species: 'snow-spruce',
      x,
      y: winterTaigaHeightAt(x, z) - 0.16,
      z,
      scale: 1.05 + rng() * 0.65,
      rot: rng() * Math.PI * 2,
      tint: (rng() - 0.5) * 1.1,
    });
  }
  // Sculpted snowdrift caps resting naturally on firewood stack roof, fence rails & bench seat
  const snowMat = mats.get('snowGround');
  const woodSnow = new THREE.Mesh(new THREE.SphereGeometry(1.15, 12, 8), snowMat);
  woodSnow.scale.set(1.05, 0.22, 0.55);
  woodSnow.position.set(5.4, winterTaigaHeightAt(5.4, -7.2) + 1.38, -7.2);
  woodSnow.rotation.y = -Math.PI * 0.32;
  g.add(woodSnow);

  const benchSnow = new THREE.Mesh(new THREE.SphereGeometry(0.75, 10, 6), snowMat);
  benchSnow.scale.set(1.15, 0.12, 0.36);
  benchSnow.position.set(-3.2, winterTaigaHeightAt(-3.2, -3.5) + 0.49, -3.5);
  benchSnow.rotation.y = Math.PI * 0.42;
  g.add(benchSnow);

  // Rustic snow-capped wooden trail gate lantern post casting warm amber contrast against cool snow
  const lpY = winterTaigaHeightAt(3.4, -3.8);
  addBox(THREE, g, 0.16, 2.55, 0.16, mats.get('darkBark'), 3.4, lpY + 1.25, -3.8);
  addBox(THREE, g, 0.65, 0.1, 0.12, mats.get('darkBark'), 3.12, lpY + 2.38, -3.8);
  const lpCapSnow = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 6), snowMat);
  lpCapSnow.scale.set(1.4, 0.42, 0.75);
  lpCapSnow.position.set(3.22, lpY + 2.5, -3.8);
  g.add(lpCapSnow);
  const lpBulb = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.1, 0.28, 10), mats.get('lampBulbWarm'));
  lpBulb.position.set(2.86, lpY + 2.15, -3.8);
  g.add(lpBulb);
  const lpLight = new THREE.PointLight(0xffbe6b, 1.85, 8.8, 1.6);
  lpLight.position.set(2.86, lpY + 2.1, -3.8);
  g.add(lpLight);

  // Soft rising translucent woodsmoke puffs drifting upward from the Siberian lodge chimney
  const smokeMat = mats.get('chimneySmoke');
  const smokeBaseX = 8.6 + Math.cos(-Math.PI * 0.32) * (6.8 * 0.18) + Math.sin(-Math.PI * 0.32) * (-0.8);
  const smokeBaseZ = -11.5 - Math.sin(-Math.PI * 0.32) * (6.8 * 0.18) + Math.cos(-Math.PI * 0.32) * (-0.8);
  const smokeBaseY = winterTaigaHeightAt(8.6, -11.5) + 6.55;
  const smokePuffs = [];
  for (let i = 0; i < 6; i++) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.38, 10, 8), smokeMat);
    puff.position.set(smokeBaseX, smokeBaseY + i * 0.72, smokeBaseZ);
    g.add(puff);
    smokePuffs.push(puff);
  }

  g.add(createInstancedForestGrove(THREE, mats, placements, { snowy: true }));

  const update = (elapsed) => {
    for (let i = 0; i < smokePuffs.length; i++) {
      const phase = ((elapsed * 0.16 + i / smokePuffs.length) % 1 + 1) % 1;
      const puff = smokePuffs[i];
      puff.position.set(
        smokeBaseX + phase * 1.45 + Math.sin(elapsed * 0.7 + i) * 0.18,
        smokeBaseY + phase * 4.2,
        smokeBaseZ - phase * 0.65
      );
      const sc = 0.6 + phase * 2.1;
      puff.scale.set(sc * 1.15, sc * 0.78, sc);
    }
  };
  return { group: g, update };
}

export function createExtraEnvironmentCatalog(ACTOR_CORRIDOR) {
  return [
    {
      id: 'soviet-courtyard',
      title: 'Советский двор',
      subtitle: 'Двор-колодец, кирпичные и панельные дома, беседка и бельевые верёвки',
      category: 'soviet-street',
      categoryLabel: 'Советские улицы',
      era: '1970–1990',
      isIndoor: false,
      defaultWeather: 'sunset',
      actorCorridor: ACTOR_CORRIDOR,
      groundHeightAt: () => 0,
      cameraPresets: {
        establishing: { label: 'Общий план', pos: [0.8, 2.9, 9.5], target: [-0.4, 2.2, -12] },
        actor: { label: 'Коридор актёра', pos: [1.3, 1.65, 4.6], target: [0, 1.35, -4.0] },
        detail: { label: 'Беседка и двор', pos: [3.2, 1.9, -4.2], target: [-2.4, 1.3, -11.5] },
        aerial: { label: 'Сверху', pos: [12, 16, 18], target: [0, 1.5, -10] },
      },
      builder: buildSovietCourtyard,
    },
    {
      id: 'cozy-apartment',
      title: 'Советская квартира',
      subtitle: 'Паркет, стенка, ковёр на стене, ретро-телевизор и дневной свет',
      category: 'interior',
      categoryLabel: 'Кабинеты и интерьеры',
      era: '1975–1995',
      isIndoor: true,
      defaultWeather: 'sunset',
      actorCorridor: ACTOR_CORRIDOR,
      groundHeightAt: () => 0,
      cameraPresets: {
        establishing: { label: 'Общий план', pos: [1.65, 1.68, 3.6], target: [-0.85, 1.28, -2.0] },
        actor: { label: 'Коридор актёра', pos: [-1.1, 1.58, 3.1], target: [0.2, 1.2, -2.4] },
        detail: { label: 'Диван и окно', pos: [1.8, 1.5, 1.2], target: [-2.4, 1.25, -1.6] },
        aerial: { label: 'Широкий угол', pos: [2.8, 2.55, 3.5], target: [-0.6, 1.1, -1.4] },
      },
      builder: buildCozyApartment,
    },
    {
      id: 'news-studio',
      title: 'Телестудия',
      subtitle: 'Эфирный стол, акустические панели, экран, LED-подсветка и софиты',
      category: 'interior',
      categoryLabel: 'Кабинеты и интерьеры',
      era: 'XXI век',
      isIndoor: true,
      defaultWeather: 'clear',
      actorCorridor: ACTOR_CORRIDOR,
      groundHeightAt: () => 0,
      cameraPresets: {
        establishing: { label: 'Общий план', pos: [1.6, 2.05, 4.5], target: [0, 1.45, -2.8] },
        actor: { label: 'Коридор актёра', pos: [-1.1, 1.65, 3.5], target: [0, 1.35, -3.2] },
        detail: { label: 'Эфирный стол', pos: [-2.2, 1.75, 0.2], target: [0.2, 1.2, -3.5] },
        aerial: { label: 'Широкий угол', pos: [4.2, 3.4, 4.4], target: [-0.4, 1.3, -2.2] },
      },
      builder: buildNewsStudio,
    },
    {
      id: 'grand-library',
      title: 'Читальный зал',
      subtitle: 'Двухъярусная галерея, колонны, стеллажи, зелёные лампы и люстры',
      category: 'interior',
      categoryLabel: 'Кабинеты и интерьеры',
      era: 'XIX–XX век',
      isIndoor: true,
      defaultWeather: 'sunset',
      actorCorridor: ACTOR_CORRIDOR,
      groundHeightAt: () => 0,
      cameraPresets: {
        establishing: { label: 'Общий план', pos: [1.35, 2.35, 5.6], target: [-0.3, 2.1, -4.5] },
        actor: { label: 'Коридор актёра', pos: [-1.1, 1.65, 3.8], target: [0, 1.5, -4.0] },
        detail: { label: 'Столы и галерея', pos: [1.8, 2.1, 1.8], target: [-3.2, 1.7, -3.2] },
        aerial: { label: 'Широкий угол', pos: [4.4, 4.5, 5.6], target: [-0.4, 1.8, -3.5] },
      },
      builder: buildGrandLibrary,
    },
    {
      id: 'train-station',
      title: 'Вокзальный перрон',
      subtitle: 'Клёпаный навес, пассажирский вагон, рельсы и исторический вокзал',
      category: 'historic-city',
      categoryLabel: 'Исторические города',
      era: 'XX век',
      isIndoor: false,
      defaultWeather: 'sunset',
      actorCorridor: ACTOR_CORRIDOR,
      groundHeightAt: () => 0,
      cameraPresets: {
        establishing: { label: 'Общий план', pos: [1.65, 2.38, 11.2], target: [0.2, 2.15, -16] },
        actor: { label: 'Коридор актёра', pos: [-1.1, 1.65, 4.6], target: [0.6, 1.4, -4.5] },
        detail: { label: 'Вагон и часы', pos: [-2.4, 2.0, 2.4], target: [5.2, 2.0, -7.5] },
        aerial: { label: 'Сверху', pos: [14, 15, 20], target: [1.0, 1.5, -10] },
      },
      builder: buildTrainStation,
    },
    {
      id: 'river-embankment',
      title: 'Набережная реки',
      subtitle: 'Гранитный парапет, водная гладь, каменный мост и классические дома',
      category: 'historic-city',
      categoryLabel: 'Исторические города',
      era: 'XVIII–XIX век',
      isIndoor: false,
      defaultWeather: 'sunset',
      actorCorridor: ACTOR_CORRIDOR,
      groundHeightAt: () => 0,
      cameraPresets: {
        establishing: { label: 'Общий план', pos: [-0.6, 2.85, 10.6], target: [2.2, 2.1, -16] },
        actor: { label: 'Коридор актёра', pos: [-1.2, 1.65, 4.6], target: [0.8, 1.4, -5.0] },
        detail: { label: 'Парапет и река', pos: [-2.8, 2.0, 2.2], target: [6.5, 1.1, -12] },
        aerial: { label: 'Сверху', pos: [18, 16, 20], target: [-1.0, 1.5, -14] },
      },
      builder: buildRiverEmbankment,
    },
    {
      id: 'mountain-lake',
      title: 'Горное озеро',
      subtitle: 'Деревянный пирс, зеркальная вода, скальные пики и таёжный берег',
      category: 'forest',
      categoryLabel: 'Леса и природа',
      era: 'Природа',
      isIndoor: false,
      defaultWeather: 'clear',
      actorCorridor: ACTOR_CORRIDOR,
      groundHeightAt: mountainLakeHeightAt,
      cameraPresets: {
        establishing: { label: 'Пирс и горы', pos: [1.6, 2.65, 7.6], target: [-0.4, 1.8, -18] },
        actor: { label: 'Коридор актёра', pos: [1.2, 1.65, 4.4], target: [0, 1.35, -8.0] },
        detail: { label: 'Берег и валуны', pos: [-4.2, 2.0, 1.5], target: [3.2, 0.9, -10.5] },
        aerial: { label: 'Над озером', pos: [16, 15, 16], target: [0, 1.5, -14] },
      },
      builder: buildMountainLake,
    },
    {
      id: 'winter-taiga',
      title: 'Зимняя тайга',
      subtitle: 'Заснеженная тропа, бревенчатая заимка, ели в снегу и тёплый очаг',
      category: 'forest',
      categoryLabel: 'Леса и природа',
      era: 'Зима / Природа',
      isIndoor: false,
      defaultWeather: 'clear',
      actorCorridor: ACTOR_CORRIDOR,
      groundHeightAt: winterTaigaHeightAt,
      cameraPresets: {
        establishing: { label: 'Зимняя тропа', pos: [-0.8, 2.6, 9.2], target: [1.8, 1.9, -11] },
        actor: { label: 'Коридор актёра', pos: [-1.2, 1.65, 4.5], target: [0.8, 1.4, -5.0] },
        detail: { label: 'Заимка в лесу', pos: [-1.8, 2.1, -1.8], target: [8.2, 1.8, -11.5] },
        aerial: { label: 'Над тайгой', pos: [16, 17, 18], target: [2.0, 1.5, -10] },
      },
      builder: buildWinterTaiga,
    },
  ];
}
