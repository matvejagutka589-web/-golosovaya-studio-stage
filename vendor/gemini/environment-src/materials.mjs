/**
 * Shared PBR Material Library for Golosovaya 3D Environments.
 * Uses calibrated roughness/metalness contrast across adjacent architectural materials,
 * avoids multiplicative tint darkening on textured maps, and provides software-WebGL safe glass.
 */

import { createPbrTextures } from './textures.mjs';

export function createMaterialLibrary(THREE, { isSoftwareGl = false, maxAnisotropy = 4 } = {}) {
  const texLib = createPbrTextures(THREE, maxAnisotropy);
  const T = texLib.sets;
  const cache = new Map();

  function reg(name, mat) {
    mat.name = name;
    cache.set(name, mat);
    return mat;
  }

  const std = (name, params) => reg(name, new THREE.MeshStandardMaterial(params));
  const phys = (name, params) => reg(name, new THREE.MeshPhysicalMaterial(params));

  // --- Roads & Terrain (Physical PBR with dynamic dry/wet rain response) ---
  phys('asphalt', {
    color: 0xffffff,
    map: T.asphalt.map,
    bumpMap: T.asphalt.bumpMap,
    bumpScale: 0.032,
    roughnessMap: T.asphalt.roughnessMap,
    roughness: 0.9,
    metalness: 0.04,
    clearcoat: 0.0,
    clearcoatRoughness: 0.14,
    envMapIntensity: 0.95,
  });

  phys('cobblestone', {
    color: 0xffffff,
    map: T.cobblestone.map,
    bumpMap: T.cobblestone.bumpMap,
    bumpScale: 0.052,
    roughnessMap: T.cobblestone.roughnessMap,
    roughness: 0.78,
    metalness: 0.06,
    clearcoat: 0.0,
    clearcoatRoughness: 0.16,
    envMapIntensity: 0.95,
  });

  phys('sidewalk', {
    color: 0xffffff,
    map: T.sidewalk.map,
    bumpMap: T.sidewalk.bumpMap,
    bumpScale: 0.026,
    roughnessMap: T.sidewalk.roughnessMap,
    roughness: 0.88,
    metalness: 0.03,
    clearcoat: 0.0,
    clearcoatRoughness: 0.18,
    envMapIntensity: 0.85,
  });

  phys('graniteCurb', {
    color: 0x8e8c87,
    bumpMap: T.surfaceMicroWear.bumpMap,
    bumpScale: 0.022,
    roughnessMap: T.surfaceMicroWear.roughnessMap,
    roughness: 0.66,
    metalness: 0.08,
    clearcoat: 0.0,
    clearcoatRoughness: 0.2,
    envMapIntensity: 0.85,
  });

  std('roadMarking', {
    color: 0xffffff,
    map: T.wornRoadPaint.map,
    transparent: true,
    opacity: 0.84,
    depthWrite: false,
    roughness: 0.82,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  phys('dirtTrack', {
    color: 0xe2d2bc,
    map: T.dirtTrack.map,
    bumpMap: T.dirtTrack.bumpMap,
    bumpScale: 0.044,
    roughnessMap: T.dirtTrack.roughnessMap,
    roughness: 0.95,
    metalness: 0.0,
    clearcoat: 0.0,
    clearcoatRoughness: 0.28,
  });

  std('forestFloor', {
    color: 0xffffff,
    map: T.forestFloor.map,
    bumpMap: T.forestFloor.bumpMap,
    bumpScale: 0.05,
    roughnessMap: T.forestFloor.roughnessMap,
    roughness: 0.94,
    metalness: 0.0,
  });

  std('meadowGrass', {
    color: 0xffffff,
    map: T.meadowGrass.map,
    bumpMap: T.meadowGrass.bumpMap,
    bumpScale: 0.04,
    roughnessMap: T.meadowGrass.roughnessMap,
    roughness: 0.94,
    metalness: 0.0,
  });

  std('creekWater', {
    color: 0x1a3946,
    normalMap: T.waterRipple.normalMap,
    normalScale: new THREE.Vector2(0.14, 0.14),
    roughness: 0.09,
    metalness: 0.34,
    envMapIntensity: 1.65,
    transparent: true,
    opacity: 0.88,
  });

  // --- Architecture Facades ---
  std('sovietPanel', {
    color: 0xffffff,
    map: T.sovietPanel.map,
    bumpMap: T.sovietPanel.bumpMap,
    bumpScale: 0.035,
    roughnessMap: T.sovietPanel.roughnessMap,
    roughness: 0.88,
    metalness: 0.02,
  });

  std('stuccoOchre', {
    color: 0xffffff,
    map: T.stuccoWarm.map,
    bumpMap: T.stuccoWarm.bumpMap,
    bumpScale: 0.025,
    roughnessMap: T.stuccoWarm.roughnessMap,
    roughness: 0.85,
    metalness: 0.02,
  });

  std('stuccoSage', {
    color: 0xb6c4b2,
    bumpMap: T.surfaceMicroWear.bumpMap,
    bumpScale: 0.028,
    roughnessMap: T.surfaceMicroWear.roughnessMap,
    roughness: 0.88,
    metalness: 0.02,
  });

  std('stuccoTerracotta', {
    color: 0xc4866c,
    bumpMap: T.surfaceMicroWear.bumpMap,
    bumpScale: 0.028,
    roughnessMap: T.surfaceMicroWear.roughnessMap,
    roughness: 0.88,
    metalness: 0.02,
  });

  std('stuccoCream', {
    color: 0xe2d8c4,
    bumpMap: T.surfaceMicroWear.bumpMap,
    bumpScale: 0.024,
    roughnessMap: T.surfaceMicroWear.roughnessMap,
    roughness: 0.85,
    metalness: 0.02,
  });

  std('brick', {
    color: 0xffffff,
    map: T.brick.map,
    bumpMap: T.brick.bumpMap,
    bumpScale: 0.045,
    roughnessMap: T.brick.roughnessMap,
    roughness: 0.9,
    metalness: 0.02,
  });

  std('stonePlinth', {
    color: 0x7d7a73,
    bumpMap: T.cobblestone.bumpMap,
    bumpScale: 0.036,
    roughnessMap: T.surfaceMicroWear.roughnessMap,
    roughness: 0.84,
    metalness: 0.04,
  });

  std('limestoneTrim', {
    color: 0xc6bdb0,
    bumpMap: T.surfaceMicroWear.bumpMap,
    bumpScale: 0.02,
    roughnessMap: T.surfaceMicroWear.roughnessMap,
    roughness: 0.84,
    metalness: 0.03,
  });

  phys('curtainGlass', {
    color: 0xffffff,
    map: T.curtainGlass.map,
    bumpMap: T.curtainGlass.bumpMap,
    bumpScale: 0.022,
    roughnessMap: T.curtainGlass.roughnessMap,
    roughness: 0.12,
    metalness: 0.66,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.65,
  });

  phys('curtainGlassBronze', {
    color: 0xffffff,
    map: T.curtainGlassBronze.map,
    bumpMap: T.curtainGlassBronze.bumpMap,
    bumpScale: 0.022,
    roughnessMap: T.curtainGlassBronze.roughnessMap,
    roughness: 0.12,
    metalness: 0.66,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.65,
  });

  std('modernConcrete', {
    color: 0xc2c5ca,
    bumpMap: T.surfaceMicroWear.bumpMap,
    bumpScale: 0.02,
    roughnessMap: T.surfaceMicroWear.roughnessMap,
    roughness: 0.8,
    metalness: 0.05,
  });

  phys('roofSlate', {
    color: 0xffffff,
    map: T.roofSeam.map,
    bumpMap: T.roofSeam.bumpMap,
    bumpScale: 0.034,
    roughnessMap: T.roofSeam.roughnessMap,
    roughness: 0.58,
    metalness: 0.25,
    clearcoat: 0.0,
    clearcoatRoughness: 0.18,
  });

  phys('roofGreenMetal', {
    color: 0x3a574a,
    bumpMap: T.roofSeam.bumpMap,
    bumpScale: 0.03,
    roughnessMap: T.surfaceMicroWear.roughnessMap,
    roughness: 0.54,
    metalness: 0.34,
    clearcoat: 0.0,
    clearcoatRoughness: 0.2,
  });

  // --- Windows & Glass (Photorealistic textured depth + clearcoat reflection!) ---
  phys('windowGlassDark', {
    color: 0xffffff,
    map: T.windowReflectiveDark.map,
    bumpMap: T.windowReflectiveDark.bumpMap,
    bumpScale: 0.008,
    roughnessMap: T.windowReflectiveDark.roughnessMap,
    roughness: 0.1,
    metalness: 0.52,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    envMapIntensity: 2.05,
  });

  phys('windowGlassWarm', {
    color: 0xffffff,
    map: T.windowInteriorWarm.map,
    emissive: 0xffc478,
    emissiveMap: T.windowInteriorWarm.map,
    emissiveIntensity: 0.55,
    bumpMap: T.windowInteriorWarm.bumpMap,
    bumpScale: 0.008,
    roughnessMap: T.windowInteriorWarm.roughnessMap,
    roughness: 0.12,
    metalness: 0.26,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.75,
  });

  std('studyWindowDaylight', {
    color: 0xffe6ba,
    emissive: 0xffbf6b,
    emissiveIntensity: 1.55,
    roughness: 0.14,
    metalness: 0.04,
  });

  phys('clearGlass', isSoftwareGl
    ? {
        color: 0xc8dde8,
        roughness: 0.14,
        metalness: 0.1,
        transparent: true,
        opacity: 0.38,
      }
    : {
        color: 0xd8eaf4,
        roughness: 0.08,
        metalness: 0.05,
        transmission: 0.72,
        ior: 1.5,
        thickness: 0.08,
        transparent: true,
        opacity: 0.85,
      });

  std('windowFrameWhite', {
    color: 0xd2ccc0,
    bumpMap: T.surfaceMicroWear.bumpMap,
    bumpScale: 0.014,
    roughnessMap: T.surfaceMicroWear.roughnessMap,
    roughness: 0.72,
    metalness: 0.04,
  });

  std('windowFrameDark', {
    color: 0x2e343a,
    bumpMap: T.surfaceMicroWear.bumpMap,
    bumpScale: 0.012,
    roughnessMap: T.surfaceMicroWear.roughnessMap,
    roughness: 0.46,
    metalness: 0.58,
  });

  // --- Wood & Interiors ---
  std('timberLogs', {
    color: 0xffffff,
    map: T.timberLogs.map,
    bumpMap: T.timberLogs.bumpMap,
    bumpScale: 0.045,
    roughnessMap: T.timberLogs.roughnessMap,
    roughness: 0.86,
    metalness: 0.0,
  });

  std('woodPlank', {
    color: 0x8e6b48,
    bumpMap: T.woodWalnut.bumpMap,
    bumpScale: 0.022,
    roughness: 0.82,
    metalness: 0.0,
  });

  std('woodWeathered', {
    color: 0x7b6d5d,
    bumpMap: T.timberLogs.bumpMap,
    bumpScale: 0.028,
    roughness: 0.9,
    metalness: 0.0,
  });

  std('woodWalnut', {
    color: 0xffffff,
    map: T.woodWalnut.map,
    bumpMap: T.woodWalnut.bumpMap,
    bumpScale: 0.015,
    roughnessMap: T.woodWalnut.roughnessMap,
    roughness: 0.38,
    metalness: 0.04,
  });

  std('parquet', {
    color: 0xffffff,
    map: T.parquet.map,
    bumpMap: T.parquet.bumpMap,
    bumpScale: 0.014,
    roughnessMap: T.parquet.roughnessMap,
    roughness: 0.42,
    metalness: 0.04,
  });

  std('studyRug', {
    color: 0xd8cec4,
    map: T.studyRug.map,
    bumpMap: T.studyRug.bumpMap,
    bumpScale: 0.025,
    roughnessMap: T.studyRug.roughnessMap,
    roughness: 0.96,
    metalness: 0.0,
    envMapIntensity: 0.22,
  });

  std('interiorPlaster', {
    color: 0xd9d0be,
    bumpMap: T.stuccoWarm.bumpMap,
    bumpScale: 0.01,
    roughness: 0.86,
    metalness: 0.0,
  });

  std('ceilingPlaster', {
    color: 0xede8dc,
    roughness: 0.88,
    metalness: 0.0,
  });

  std('leatherGreen', {
    color: 0x244634,
    roughness: 0.48,
    metalness: 0.05,
  });

  std('leatherBrown', {
    color: 0x5d3522,
    roughness: 0.46,
    metalness: 0.06,
  });

  // --- Metals & Painted Accents (micro-wear patina kills plastic sheen) ---
  std('castIron', {
    color: 0x282d31,
    bumpMap: T.surfaceMicroWear.bumpMap,
    bumpScale: 0.018,
    roughnessMap: T.surfaceMicroWear.roughnessMap,
    roughness: 0.5,
    metalness: 0.84,
    envMapIntensity: 1.15,
  });

  std('brushedSteel', {
    color: 0xa4acb3,
    bumpMap: T.surfaceMicroWear.bumpMap,
    bumpScale: 0.01,
    roughnessMap: T.surfaceMicroWear.roughnessMap,
    roughness: 0.32,
    metalness: 0.88,
    envMapIntensity: 1.25,
  });

  std('brass', {
    color: 0xc89d4c,
    bumpMap: T.surfaceMicroWear.bumpMap,
    bumpScale: 0.01,
    roughnessMap: T.surfaceMicroWear.roughnessMap,
    roughness: 0.28,
    metalness: 0.88,
    envMapIntensity: 1.25,
  });

  std('sovietRed', {
    color: 0x982d25,
    bumpMap: T.surfaceMicroWear.bumpMap,
    bumpScale: 0.022,
    roughnessMap: T.surfaceMicroWear.roughnessMap,
    roughness: 0.56,
    metalness: 0.18,
  });

  std('sovietBlueTrim', {
    color: 0x396480,
    bumpMap: T.surfaceMicroWear.bumpMap,
    bumpScale: 0.016,
    roughnessMap: T.surfaceMicroWear.roughnessMap,
    roughness: 0.62,
    metalness: 0.08,
  });

  std('benchWood', {
    color: 0x986236,
    bumpMap: T.woodWalnut.bumpMap,
    bumpScale: 0.018,
    roughnessMap: T.surfaceMicroWear.roughnessMap,
    roughness: 0.66,
    metalness: 0.02,
  });

  // --- Vehicles (deep clearcoat metallic enamel vs matte vulcanized tires) ---
  phys('carEnamelCream', {
    color: 0xd4c8ae,
    roughness: 0.18,
    metalness: 0.28,
    clearcoat: 0.94,
    clearcoatRoughness: 0.1,
    envMapIntensity: 1.35,
  });

  phys('carEnamelNavy', {
    color: 0x223850,
    roughness: 0.16,
    metalness: 0.56,
    clearcoat: 0.98,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.45,
  });

  phys('carEnamelSilver', {
    color: 0x86909c,
    roughness: 0.16,
    metalness: 0.78,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.5,
  });

  std('tireRubber', {
    color: 0x222426,
    roughness: 0.9,
    metalness: 0.02,
  });

  // --- Emissives (Lamps & Lanterns) ---
  std('lampBulbWarm', {
    color: 0xfff2cf,
    emissive: 0xffc872,
    emissiveIntensity: 1.5,
    roughness: 0.2,
    metalness: 0.0,
  });

  std('lampBulbCool', {
    color: 0xedf6ff,
    emissive: 0xcbe4ff,
    emissiveIntensity: 1.35,
    roughness: 0.2,
    metalness: 0.0,
  });

  std('bankerShade', {
    color: 0x217a4b,
    emissive: 0x1c7844,
    emissiveIntensity: 0.72,
    roughness: 0.26,
    metalness: 0.06,
  });

  std('taillightRed', {
    color: 0xc92c24,
    emissive: 0xb8241e,
    emissiveIntensity: 0.6,
    roughness: 0.2,
    metalness: 0.1,
  });

  // --- Nature (Trees, Foliage, Rocks) ---
  std('birchBark', {
    color: 0xffffff,
    map: T.birchBark.map,
    bumpMap: T.birchBark.bumpMap,
    bumpScale: 0.025,
    roughness: 0.84,
    metalness: 0.0,
  });

  std('darkBark', {
    color: 0xffffff,
    map: T.darkBark.map,
    bumpMap: T.darkBark.bumpMap,
    bumpScale: 0.04,
    roughness: 0.92,
    metalness: 0.0,
  });

  std('spruceFoliage', {
    color: 0xcfdcb2,
    map: T.pineBranchSpray.map,
    alphaTest: 0.34,
    side: THREE.DoubleSide,
    vertexColors: true,
    roughness: 0.88,
    metalness: 0.0,
    envMapIntensity: 0.48,
  });

  std('birchFoliage', {
    color: 0xe6f0c8,
    map: T.leafCluster.map,
    alphaTest: 0.38,
    side: THREE.DoubleSide,
    vertexColors: true,
    roughness: 0.8,
    metalness: 0.0,
    envMapIntensity: 0.6,
  });

  std('lindenFoliage', {
    color: 0xcbe0ae,
    map: T.leafCluster.map,
    alphaTest: 0.38,
    side: THREE.DoubleSide,
    vertexColors: true,
    roughness: 0.82,
    metalness: 0.0,
    envMapIntensity: 0.58,
  });

  std('mossyRock', {
    color: 0xffffff,
    map: T.graniteRock.map,
    bumpMap: T.graniteRock.bumpMap,
    bumpScale: 0.065,
    roughnessMap: T.graniteRock.roughnessMap,
    roughness: 0.9,
    metalness: 0.04,
  });

  std('contactShadow', {
    color: 0xffffff,
    map: T.contactShadow.map,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    roughness: 1.0,
    metalness: 0.0,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  std('paperCream', {
    color: 0xefe9d9,
    roughness: 0.86,
    metalness: 0.0,
  });

  // --- Architectural Detail & Interior Realism Materials ---
  std('sovietSignProducts', {
    color: 0xffffff,
    map: T.sovietSignProducts.map,
    bumpMap: T.sovietSignProducts.bumpMap,
    bumpScale: 0.015,
    roughnessMap: T.sovietSignProducts.roughnessMap,
    roughness: 0.38,
    metalness: 0.18,
  });

  std('sovietSignBooks', {
    color: 0xffffff,
    map: T.sovietSignBooks.map,
    bumpMap: T.sovietSignBooks.bumpMap,
    bumpScale: 0.015,
    roughnessMap: T.sovietSignBooks.roughnessMap,
    roughness: 0.38,
    metalness: 0.18,
  });

  std('oilPainting', {
    color: 0xffffff,
    map: T.oilPainting.map,
    bumpMap: T.oilPainting.bumpMap,
    bumpScale: 0.012,
    roughness: 0.54,
    metalness: 0.02,
  });

  std('velvetDrape', {
    color: 0xffffff,
    map: T.velvetDrape.map,
    bumpMap: T.velvetDrape.bumpMap,
    bumpScale: 0.035,
    roughnessMap: T.velvetDrape.roughnessMap,
    roughness: 0.92,
    metalness: 0.0,
  });

  std('boiserie', {
    color: 0xffffff,
    map: T.boiserie.map,
    bumpMap: T.boiserie.bumpMap,
    bumpScale: 0.032,
    roughnessMap: T.boiserie.roughnessMap,
    roughness: 0.44,
    metalness: 0.04,
  });

  std('marbleMantel', {
    color: 0xd8d2c6,
    bumpMap: T.stuccoWarm.bumpMap,
    bumpScale: 0.008,
    roughness: 0.24,
    metalness: 0.05,
  });

  std('hearthEmber', {
    color: 0xff8b36,
    emissive: 0xff6218,
    emissiveIntensity: 2.1,
    roughness: 0.4,
    metalness: 0.0,
  });

  std('awningFabric', {
    color: 0x8c342b,
    roughness: 0.88,
    metalness: 0.0,
  });

  std('trafficGreen', {
    color: 0x39b86c,
    emissive: 0x22c864,
    emissiveIntensity: 1.4,
    roughness: 0.25,
    metalness: 0.05,
  });

  std('forestFern', {
    color: 0xffffff,
    map: T.fernFrond.map,
    alphaTest: 0.38,
    side: THREE.DoubleSide,
    roughness: 0.86,
    metalness: 0.0,
  });

  std('spruceInner', {
    color: 0x9ab384,
    map: T.pineBranchSpray.map,
    alphaTest: 0.34,
    side: THREE.DoubleSide,
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.0,
    envMapIntensity: 0.42,
  });

  std('birchLeafLight', {
    color: 0xf4f8d6,
    map: T.leafCluster.map,
    alphaTest: 0.38,
    side: THREE.DoubleSide,
    vertexColors: true,
    roughness: 0.76,
    metalness: 0.0,
    envMapIntensity: 0.65,
  });

  // --- Weathering, Puddles, Architectural Pockets & Volumetric Light Shafts ---
  std('wetPuddle', {
    color: 0x111820,
    alphaMap: T.puddleAlpha.map,
    normalMap: T.waterRipple.normalMap,
    normalScale: new THREE.Vector2(0.08, 0.08),
    roughness: 0.04,
    metalness: 0.42,
    envMapIntensity: 1.65,
    transparent: true,
    opacity: 0.64,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  std('wallGrime', {
    color: 0xffffff,
    map: T.wallGrime.map,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
    roughness: 0.96,
    metalness: 0.0,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  std('fallenLeaves', {
    color: 0xffffff,
    map: T.fallenLeaves.map,
    alphaTest: 0.22,
    transparent: true,
    roughness: 0.88,
    metalness: 0.0,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  std('interiorCurtain', {
    color: 0xdcd2be,
    roughness: 0.9,
    metalness: 0.0,
  });

  std('darkInterior', {
    color: 0x101318,
    roughness: 0.98,
    metalness: 0.0,
  });

  reg(
    'sunbeamWarm',
    new THREE.MeshBasicMaterial({
      color: 0xffd796,
      map: T.sunbeam.map,
      transparent: true,
      opacity: 0.13,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    })
  );

  reg(
    'sunbeamForest',
    new THREE.MeshBasicMaterial({
      color: 0xfff0c2,
      map: T.sunbeam.map,
      transparent: true,
      opacity: 0.1,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    })
  );

  // --- Winter Taiga, Railway, Broadcast Studio, Embankment, Alpine Lake & Soviet Apartment Materials ---
  std('snowGround', {
    color: 0xf1f5fa,
    bumpMap: T.forestFloor.bumpMap,
    bumpScale: 0.028,
    roughness: 0.82,
    metalness: 0.02,
    envMapIntensity: 0.72,
  });

  std('snowSpruceFoliage', {
    color: 0xdbe6e8,
    map: T.pineBranchSpray.map,
    alphaTest: 0.34,
    side: THREE.DoubleSide,
    vertexColors: true,
    roughness: 0.84,
    metalness: 0.02,
    envMapIntensity: 0.65,
  });

  std('railwayBallast', {
    color: 0x8e877e,
    bumpMap: T.dirtTrack.bumpMap,
    bumpScale: 0.055,
    roughness: 0.94,
    metalness: 0.04,
  });

  std('railSteel', {
    color: 0x7c8288,
    roughness: 0.28,
    metalness: 0.92,
    envMapIntensity: 1.35,
  });

  phys('trainCarGreen', {
    color: 0x244838,
    bumpMap: T.surfaceMicroWear.bumpMap,
    bumpScale: 0.014,
    roughnessMap: T.surfaceMicroWear.roughnessMap,
    roughness: 0.4,
    metalness: 0.28,
    clearcoat: 0.58,
    clearcoatRoughness: 0.24,
    envMapIntensity: 1.25,
  });

  phys('graniteParapet', {
    color: 0x998f85,
    bumpMap: T.surfaceMicroWear.bumpMap,
    bumpScale: 0.026,
    roughnessMap: T.surfaceMicroWear.roughnessMap,
    roughness: 0.74,
    metalness: 0.06,
    clearcoat: 0.0,
    clearcoatRoughness: 0.18,
    envMapIntensity: 0.82,
  });

  std('riverWater', {
    color: 0x1b3344,
    normalMap: T.waterRipple.normalMap,
    normalScale: new THREE.Vector2(0.14, 0.14),
    roughness: 0.11,
    metalness: 0.36,
    envMapIntensity: 1.55,
    transparent: true,
    opacity: 0.96,
  });

  std('lakeWater', {
    color: 0x163a4d,
    normalMap: T.waterRipple.normalMap,
    normalScale: new THREE.Vector2(0.11, 0.11),
    roughness: 0.08,
    metalness: 0.38,
    envMapIntensity: 1.75,
    transparent: true,
    opacity: 0.94,
  });

  std('alpineRock', {
    color: 0xffffff,
    vertexColors: true,
    bumpMap: T.graniteRock.bumpMap,
    bumpScale: 0.08,
    roughness: 0.88,
    metalness: 0.04,
  });

  std('studioDarkFloor', {
    color: 0x151a23,
    bumpMap: T.sidewalk.bumpMap,
    bumpScale: 0.006,
    roughness: 0.24,
    metalness: 0.16,
    envMapIntensity: 0.38,
  });

  std('studioAcousticWall', {
    color: 0x1f2530,
    bumpMap: T.woodWalnut.bumpMap,
    bumpScale: 0.02,
    roughness: 0.84,
    metalness: 0.04,
  });

  std('studioLedCyan', {
    color: 0x8be4ff,
    emissive: 0x38b6ff,
    emissiveIntensity: 1.85,
    roughness: 0.2,
    metalness: 0.0,
  });

  std('studioLedAmber', {
    color: 0xffd596,
    emissive: 0xf59e38,
    emissiveIntensity: 1.65,
    roughness: 0.2,
    metalness: 0.0,
  });

  let studioScreenTex = null;
  if (typeof document !== 'undefined') {
    const sc = document.createElement('canvas');
    sc.width = 1024;
    sc.height = 512;
    const ctx = sc.getContext('2d');
    if (ctx) {
      const grad = ctx.createLinearGradient(0, 0, 1024, 512);
      grad.addColorStop(0, '#07142b');
      grad.addColorStop(0.5, '#0f2b54');
      grad.addColorStop(1, '#081730');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 1024, 512);

      // Subtle latitude/longitude broadcast grid
      ctx.strokeStyle = 'rgba(110, 195, 255, 0.11)';
      ctx.lineWidth = 1.5;
      for (let x = 0; x <= 1024; x += 64) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, 512);
        ctx.stroke();
      }
      for (let y = 0; y <= 512; y += 64) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(1024, y);
        ctx.stroke();
      }

      // Stylized Eurasian / global landmass silhouette dots for editorial newsroom wall
      ctx.fillStyle = 'rgba(96, 184, 248, 0.18)';
      const blobs = [
        [210, 210, 95, 58], [320, 290, 56, 72], [540, 190, 170, 74],
        [500, 290, 68, 86], [710, 240, 115, 62], [810, 355, 64, 42],
      ];
      for (const [bx, by, rx, ry] of blobs) {
        ctx.beginPath();
        ctx.ellipse(bx, by, rx, ry, -0.12, 0, Math.PI * 2);
        ctx.fill();
      }

      // Concentric broadcast globe arcs & glowing orbital nodes
      ctx.strokeStyle = 'rgba(120, 215, 255, 0.34)';
      ctx.lineWidth = 2.5;
      for (const r of [105, 190, 285]) {
        ctx.beginPath();
        ctx.arc(512, 248, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(245, 168, 72, 0.32)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(512, 248, 360, 128, -0.14, 0, Math.PI * 2);
      ctx.stroke();

      // Top-left red ON-AIR indicator badge & editorial studio branding bar
      ctx.fillStyle = '#c82824';
      ctx.fillRect(54, 46, 156, 42);
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 22px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('● ЭФИР · LIVE', 132, 68);

      // Lower-third broadcast news ticker band
      ctx.fillStyle = 'rgba(10, 26, 52, 0.85)';
      ctx.fillRect(48, 412, 928, 54);
      ctx.fillStyle = '#f59e38';
      ctx.fillRect(48, 412, 928, 4);
      ctx.fillStyle = 'rgba(220, 238, 255, 0.78)';
      ctx.font = '600 22px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('НОВОСТИ · АНАЛИТИКА · ПРЯМОЙ ЭФИР', 76, 442);

      studioScreenTex = new THREE.CanvasTexture(sc);
      studioScreenTex.colorSpace = THREE.SRGBColorSpace;
      studioScreenTex.anisotropy = Math.min(8, maxAnisotropy);
      studioScreenTex.needsUpdate = true;
    }
  }

  std('studioBackdropScreen', {
    color: studioScreenTex ? 0xffffff : 0x1a3452,
    map: studioScreenTex,
    emissive: 0x20548c,
    emissiveMap: studioScreenTex,
    emissiveIntensity: 0.96,
    roughness: 0.28,
    metalness: 0.08,
  });

  std('wallpaperRetro', {
    color: 0xffffff,
    map: T.wallpaperRetro.map,
    bumpMap: T.wallpaperRetro.bumpMap,
    bumpScale: 0.018,
    roughnessMap: T.wallpaperRetro.roughnessMap,
    roughness: 0.9,
    metalness: 0.0,
  });

  std('wallCarpet', {
    color: 0xffffff,
    map: T.wallCarpet.map,
    bumpMap: T.wallCarpet.bumpMap,
    bumpScale: 0.03,
    roughnessMap: T.wallCarpet.roughnessMap,
    roughness: 0.96,
    metalness: 0.0,
    envMapIntensity: 0.22,
  });

  std('terracottaTile', {
    color: 0xa66146,
    bumpMap: T.brick.bumpMap,
    bumpScale: 0.022,
    roughness: 0.68,
    metalness: 0.04,
  });

  // --- Authentic Signage, Clock Dial & Living Environmental Accent Materials ---
  std('stationClockDial', {
    color: 0xffffff,
    map: T.stationClockDial.map,
    bumpMap: T.stationClockDial.bumpMap,
    bumpScale: 0.01,
    roughness: 0.34,
    metalness: 0.08,
    emissive: 0x3a3224,
    emissiveMap: T.stationClockDial.map,
    emissiveIntensity: 0.25,
  });

  std('enamelPlatformSign', {
    color: 0xffffff,
    map: T.enamelPlatformSign.map,
    roughness: 0.32,
    metalness: 0.22,
  });

  std('trainRouteBoard', {
    color: 0xffffff,
    map: T.trainRouteBoard.map,
    roughness: 0.34,
    metalness: 0.18,
  });

  std('houseNumberPlaque', {
    color: 0xffffff,
    map: T.houseNumberPlaque.map,
    roughness: 0.32,
    metalness: 0.2,
  });

  std('soyuzpechatSign', {
    color: 0xffffff,
    map: T.soyuzpechatSign.map,
    roughness: 0.36,
    metalness: 0.16,
  });

  std('sovietNoticeBoard', {
    color: 0xffffff,
    map: T.sovietNoticeBoard.map,
    bumpMap: T.sovietNoticeBoard.bumpMap,
    bumpScale: 0.015,
    roughness: 0.82,
    metalness: 0.02,
  });

  std('tulleCurtain', {
    color: 0xf6f3ea,
    roughness: 0.92,
    metalness: 0.0,
    transparent: true,
    opacity: 0.44,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  std('chimneySmoke', {
    color: 0xe6ecf4,
    roughness: 1.0,
    metalness: 0.0,
    transparent: true,
    opacity: 0.26,
    depthWrite: false,
  });

  std('laundryFabricA', {
    color: 0x7ea4be,
    roughness: 0.9,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

  std('laundryFabricB', {
    color: 0xebe2ce,
    roughness: 0.9,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

  std('laundryFabricC', {
    color: 0xb85848,
    roughness: 0.9,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

  std('flowerYellow', {
    color: 0xe5b842,
    roughness: 0.78,
    metalness: 0.0,
  });

  std('flowerBlue', {
    color: 0x6282be,
    roughness: 0.78,
    metalness: 0.0,
  });

  std('mushroomCapRed', {
    color: 0xa83024,
    roughness: 0.48,
    metalness: 0.02,
  });

  std('mushroomStem', {
    color: 0xe4dac6,
    roughness: 0.84,
    metalness: 0.0,
  });

  std('cafeUmbrella', {
    color: 0x9c3a2e,
    roughness: 0.86,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

  std('cafeUmbrellaCream', {
    color: 0xe2d6be,
    roughness: 0.86,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

  // --- Weathering Decals, Patina, Authentic Russian Paints & Additional Vehicles ---
  std('asphaltPatch', {
    color: 0xffffff,
    map: T.asphaltPatch.map,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
    roughness: 0.78,
    metalness: 0.05,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  std('asphaltCrack', {
    color: 0xffffff,
    map: T.asphaltCrack.map,
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
    roughness: 0.65,
    metalness: 0.04,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });

  std('plasterDamage', {
    color: 0xffffff,
    map: T.plasterDamage.map,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    roughness: 0.94,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  std('rustStreak', {
    color: 0xffffff,
    map: T.rustStreak.map,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    roughness: 0.92,
    metalness: 0.08,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  std('mossWaterline', {
    color: 0xffffff,
    map: T.mossWaterline.map,
    transparent: true,
    opacity: 0.84,
    depthWrite: false,
    roughness: 0.95,
    metalness: 0.0,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  std('rustMetal', {
    color: 0x5d4638,
    bumpMap: T.graniteRock.bumpMap,
    bumpScale: 0.028,
    roughness: 0.78,
    metalness: 0.52,
  });

  std('agedShutterBlue', {
    color: 0x4b6b7d,
    bumpMap: T.woodWalnut.bumpMap,
    bumpScale: 0.018,
    roughness: 0.76,
    metalness: 0.04,
  });

  std('agedShutterGreen', {
    color: 0x46634f,
    bumpMap: T.woodWalnut.bumpMap,
    bumpScale: 0.018,
    roughness: 0.78,
    metalness: 0.04,
  });

  std('agedShutterOchre', {
    color: 0x9b794a,
    bumpMap: T.woodWalnut.bumpMap,
    bumpScale: 0.018,
    roughness: 0.76,
    metalness: 0.04,
  });

  std('courtyardFenceGreen', {
    color: 0x3f6b51,
    roughness: 0.62,
    metalness: 0.24,
  });

  std('courtyardFenceYellow', {
    color: 0xc29b46,
    roughness: 0.58,
    metalness: 0.16,
  });

  std('granitePink', {
    color: 0xa48a80,
    bumpMap: T.graniteRock.bumpMap,
    bumpScale: 0.032,
    roughness: 0.68,
    metalness: 0.06,
    envMapIntensity: 0.78,
  });

  phys('carEnamelBurgundy', {
    color: 0x5c2224,
    roughness: 0.22,
    metalness: 0.42,
    clearcoat: 0.92,
    clearcoatRoughness: 0.14,
    envMapIntensity: 1.35,
  });

  phys('carEnamelForest', {
    color: 0x2c4338,
    roughness: 0.24,
    metalness: 0.36,
    clearcoat: 0.84,
    clearcoatRoughness: 0.16,
    envMapIntensity: 1.25,
  });

  phys('busYellow', {
    color: 0xd4a43e,
    roughness: 0.34,
    metalness: 0.18,
    clearcoat: 0.64,
    clearcoatRoughness: 0.22,
    envMapIntensity: 1.15,
  });

  phys('busCream', {
    color: 0xe6decb,
    roughness: 0.36,
    metalness: 0.12,
    clearcoat: 0.55,
    clearcoatRoughness: 0.24,
    envMapIntensity: 1.05,
  });

  std('boatHullWhite', {
    color: 0xe6e2d8,
    roughness: 0.38,
    metalness: 0.08,
  });

  std('boatHullNavy', {
    color: 0x1e344a,
    roughness: 0.34,
    metalness: 0.16,
  });

  std('sovietSignPharmacy', {
    color: 0xffffff,
    map: T.sovietSignPharmacy.map,
    bumpMap: T.sovietSignPharmacy.bumpMap,
    bumpScale: 0.015,
    roughness: 0.36,
    metalness: 0.18,
  });

  std('sovietSignBakery', {
    color: 0xffffff,
    map: T.sovietSignBakery.map,
    bumpMap: T.sovietSignBakery.bumpMap,
    bumpScale: 0.015,
    roughness: 0.36,
    metalness: 0.18,
  });

  std('entranceNumber', {
    color: 0xffffff,
    map: T.entranceNumber.map,
    roughness: 0.32,
    metalness: 0.2,
  });

  std('stationTimetable', {
    color: 0xffffff,
    map: T.stationTimetable.map,
    roughness: 0.38,
    metalness: 0.12,
    emissive: 0x2a3a4a,
    emissiveMap: T.stationTimetable.map,
    emissiveIntensity: 0.38,
  });

  std('headlightGlass', {
    color: 0xfff6dc,
    emissive: 0xffe4a8,
    emissiveIntensity: 0.45,
    roughness: 0.12,
    metalness: 0.18,
    envMapIntensity: 1.5,
  });

  std('licensePlate', {
    color: 0xffffff,
    map: T.licensePlateSoviet.map,
    roughness: 0.42,
    metalness: 0.22,
  });

  std('tireWearTrack', {
    color: 0xffffff,
    map: T.tireWearTrack.map,
    transparent: true,
    opacity: 0.38,
    depthWrite: false,
    roughness: 0.46,
    metalness: 0.08,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  function get(name) {
    const m = cache.get(name);
    if (!m) throw new Error(`Unknown material: ${name}`);
    return m;
  }

  function setEmissiveScale(scale) {
    const s = Math.max(0.15, scale);
    cache.get('lampBulbWarm').emissiveIntensity = 1.45 * s;
    cache.get('lampBulbCool').emissiveIntensity = 1.3 * s;
    cache.get('windowGlassWarm').emissiveIntensity = 0.52 * s;
    cache.get('headlightGlass').emissiveIntensity = s > 0.8 ? 1.85 * s : 0.35 * s;
    cache.get('taillightRed').emissiveIntensity = s > 0.8 ? 1.35 * s : 0.55;
    cache.get('bankerShade').emissiveIntensity = 0.72 * Math.max(0.85, s);
    cache.get('hearthEmber').emissiveIntensity = 1.9 * Math.max(0.85, s);
    cache.get('studioLedCyan').emissiveIntensity = 1.65 * Math.max(0.9, s * 0.85);
    cache.get('studioLedAmber').emissiveIntensity = 1.5 * Math.max(0.9, s * 0.85);
  }

  /**
   * Modulates real PBR surface roughness, clearcoat sheen, and reflection intensity
   * for wet rainy streets vs dry daylight / golden sunset / twilight night.
   */
  function applyWeatherSurfaceState(weatherId = 'clear') {
    const isRain = weatherId === 'rain';
    const isNight = weatherId === 'night';

    // Physically accurate wet-surface darkening (water reduces diffuse albedo ~45% and adds selective specular clearcoat)
    const asphalt = cache.get('asphalt');
    if (asphalt) {
      asphalt.color.setHex(isRain ? 0x646a72 : 0xffffff);
      asphalt.roughness = isRain ? 0.3 : 0.9;
      asphalt.clearcoat = isRain ? 0.56 : 0.0;
      asphalt.clearcoatRoughness = isRain ? 0.18 : 0.14;
      asphalt.envMapIntensity = isRain ? 1.05 : 0.95;
    }

    const cobble = cache.get('cobblestone');
    if (cobble) {
      cobble.color.setHex(isRain ? 0x707780 : 0xffffff);
      cobble.roughness = isRain ? 0.28 : 0.78;
      cobble.clearcoat = isRain ? 0.54 : 0.0;
      cobble.clearcoatRoughness = isRain ? 0.18 : 0.16;
      cobble.envMapIntensity = isRain ? 1.05 : 0.95;
    }

    const sidewalk = cache.get('sidewalk');
    if (sidewalk) {
      sidewalk.color.setHex(isRain ? 0x787e86 : 0xffffff);
      sidewalk.roughness = isRain ? 0.34 : 0.88;
      sidewalk.clearcoat = isRain ? 0.44 : 0.0;
      sidewalk.clearcoatRoughness = isRain ? 0.22 : 0.18;
      sidewalk.envMapIntensity = isRain ? 0.92 : 0.85;
    }

    const curb = cache.get('graniteCurb');
    if (curb) {
      curb.color.setHex(isRain ? 0x5c6066 : 0x8e8c87);
      curb.roughness = isRain ? 0.3 : 0.66;
      curb.clearcoat = isRain ? 0.46 : 0.0;
      curb.envMapIntensity = isRain ? 0.92 : 0.85;
    }

    const parapet = cache.get('graniteParapet');
    if (parapet) {
      parapet.color.setHex(isRain ? 0x64605c : 0x998f85);
      parapet.roughness = isRain ? 0.32 : 0.74;
      parapet.clearcoat = isRain ? 0.46 : 0.0;
      parapet.envMapIntensity = isRain ? 0.92 : 0.82;
    }

    const dirt = cache.get('dirtTrack');
    if (dirt) {
      dirt.color.setHex(isRain ? 0x887664 : 0xe2d2bc);
      dirt.roughness = isRain ? 0.48 : 0.95;
      dirt.clearcoat = isRain ? 0.36 : 0.0;
    }

    const roofS = cache.get('roofSlate');
    if (roofS) {
      roofS.roughness = isRain ? 0.28 : 0.58;
      roofS.clearcoat = isRain ? 0.52 : 0.0;
    }

    const roofG = cache.get('roofGreenMetal');
    if (roofG) {
      roofG.roughness = isRain ? 0.26 : 0.54;
      roofG.clearcoat = isRain ? 0.54 : 0.0;
    }

    const puddle = cache.get('wetPuddle');
    if (puddle) {
      puddle.opacity = isRain ? 0.84 : isNight ? 0.76 : 0.62;
      puddle.roughness = isRain ? 0.04 : 0.04;
      puddle.envMapIntensity = isRain ? 1.45 : isNight ? 1.95 : 1.65;
    }

    const tireTrack = cache.get('tireWearTrack');
    if (tireTrack) {
      tireTrack.opacity = isRain ? 0.56 : 0.36;
      tireTrack.roughness = isRain ? 0.14 : 0.46;
    }
  }

  function dispose() {
    for (const mat of cache.values()) {
      if (Array.isArray(mat.userData?.__photoPbrClones)) {
        for (const t of mat.userData.__photoPbrClones) {
          t?.dispose?.();
        }
        mat.userData.__photoPbrClones = null;
      }
      mat.dispose?.();
    }
    cache.clear();
    studioScreenTex?.dispose?.();
    texLib.dispose();
  }

  return {
    get,
    all: cache,
    setEmissiveScale,
    applyWeatherSurfaceState,
    dispose,
  };
}
