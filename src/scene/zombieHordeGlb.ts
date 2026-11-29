import '@babylonjs/loaders/glTF';
import {
  AnimationGroup,
  AssetContainer,
  Color3,
  MeshBuilder,
  PBRMaterial,
  Quaternion,
  Scene,
  SceneLoader,
  StandardMaterial,
  TransformNode,
  Vector3,
} from '@babylonjs/core';
import { seededRandom } from './materials';

export interface ZombieUpdateContext {
  time: number;
  dt: number;
  playerPos: Vector3;
  cameraForward: Vector3;
  flashlightOn: boolean;
}

export interface ZombieHordeResult {
  root: TransformNode;
  count: number;
  getActiveCount: () => number;
  setLowEndMode: (low: boolean) => void;
  update: (ctx: ZombieUpdateContext) => void;
  dispose: () => void;
}

type GlbRole = 'frontSwarm' | 'crossWalker' | 'flankSwarm' | 'distant';

type ArmPostureStyle =
  | 'limpHang'
  | 'brokenRightArm'
  | 'slumpedDrifter'
  | 'clutchChest'
  | 'twitchyTense'
  | 'oneArmReach';

type HeadPropType =
  | 'hardHat'
  | 'tacticalHelmet'
  | 'gasMask'
  | 'bloodBandage'
  | 'beanie'
  | 'longHair'
  | 'axeInSkull'
  | 'mohawk'
  | 'surgicalMask'
  | 'minerHelmet'
  | 'baseballCap'
  | 'arrowHead'
  | 'ironCage'
  | 'tornHood'
  | 'armyHelmet'
  | 'glowingEyes'
  | 'none';

type TorsoPropType =
  | 'hiVisVest'
  | 'armorVest'
  | 'hazardStraps'
  | 'impaledRebar'
  | 'emberCracks'
  | 'backpack'
  | 'butcherApron'
  | 'shoulderPad'
  | 'labCoatCollar'
  | 'hikerPack'
  | 'necroticBoils'
  | 'ammoRig'
  | 'boneSpurs'
  | 'none';

interface ZombieArchetypeVariant {
  id: string;
  albedoTint: Color3;
  emissiveTint?: Color3;
  heightScale: number;
  widthScale: number;
  depthScale: number;
  animSpeedMul: number;
  headProp: HeadPropType;
  torsoProp: TorsoPropType;
}

/**
 * 20 distinct photorealistic zombie character variants (exceeding 18+ unique looks)
 * combining unique skin/rot complexions, body builds, animation speeds, and Mixamo
 * bone-attached headgear, hair, masks, vests, backpacks, wounds & impaled weapons!
 */
const ZOMBIE_VARIANTS: ZombieArchetypeVariant[] = [
  {
    id: 'construction_worker',
    albedoTint: new Color3(0.92, 0.88, 0.78),
    heightScale: 1.02,
    widthScale: 1.08,
    depthScale: 1.05,
    animSpeedMul: 0.92,
    headProp: 'hardHat',
    torsoProp: 'hiVisVest',
  },
  {
    id: 'swat_infected',
    albedoTint: new Color3(0.76, 0.8, 0.74),
    heightScale: 1.07,
    widthScale: 1.12,
    depthScale: 1.08,
    animSpeedMul: 0.88,
    headProp: 'tacticalHelmet',
    torsoProp: 'armorVest',
  },
  {
    id: 'hazmat_gasmask',
    albedoTint: new Color3(0.88, 0.92, 0.74),
    heightScale: 1.0,
    widthScale: 1.02,
    depthScale: 1.02,
    animSpeedMul: 0.96,
    headProp: 'gasMask',
    torsoProp: 'hazardStraps',
  },
  {
    id: 'impaled_survivor',
    albedoTint: new Color3(0.84, 0.44, 0.4),
    heightScale: 0.98,
    widthScale: 0.96,
    depthScale: 0.98,
    animSpeedMul: 0.82,
    headProp: 'glowingEyes',
    torsoProp: 'impaledRebar',
  },
  {
    id: 'hospital_patient',
    albedoTint: new Color3(0.98, 0.95, 0.88),
    heightScale: 0.94,
    widthScale: 0.87,
    depthScale: 0.9,
    animSpeedMul: 1.08,
    headProp: 'bloodBandage',
    torsoProp: 'none',
  },
  {
    id: 'charred_corpse',
    albedoTint: new Color3(0.26, 0.22, 0.2),
    emissiveTint: new Color3(0.08, 0.02, 0.005),
    heightScale: 1.04,
    widthScale: 1.0,
    depthScale: 1.0,
    animSpeedMul: 0.78,
    headProp: 'glowingEyes',
    torsoProp: 'emberCracks',
  },
  {
    id: 'frostbite_drifter',
    albedoTint: new Color3(0.66, 0.78, 0.88),
    heightScale: 0.99,
    widthScale: 0.96,
    depthScale: 0.98,
    animSpeedMul: 0.9,
    headProp: 'beanie',
    torsoProp: 'backpack',
  },
  {
    id: 'banshee_screamer',
    albedoTint: new Color3(0.95, 0.96, 0.92),
    heightScale: 0.91,
    widthScale: 0.84,
    depthScale: 0.86,
    animSpeedMul: 1.24,
    headProp: 'longHair',
    torsoProp: 'none',
  },
  {
    id: 'hatchet_skull',
    albedoTint: new Color3(0.82, 0.56, 0.52),
    heightScale: 1.03,
    widthScale: 1.04,
    depthScale: 1.02,
    animSpeedMul: 0.86,
    headProp: 'axeInSkull',
    torsoProp: 'none',
  },
  {
    id: 'butcher_brute',
    albedoTint: new Color3(0.84, 0.74, 0.68),
    heightScale: 1.14,
    widthScale: 1.24,
    depthScale: 1.2,
    animSpeedMul: 0.72,
    headProp: 'glowingEyes',
    torsoProp: 'butcherApron',
  },
  {
    id: 'punk_raider',
    albedoTint: new Color3(0.76, 0.68, 0.8),
    heightScale: 1.01,
    widthScale: 0.95,
    depthScale: 0.96,
    animSpeedMul: 1.16,
    headProp: 'mohawk',
    torsoProp: 'shoulderPad',
  },
  {
    id: 'infected_surgeon',
    albedoTint: new Color3(0.9, 0.94, 0.84),
    heightScale: 0.97,
    widthScale: 0.92,
    depthScale: 0.94,
    animSpeedMul: 1.02,
    headProp: 'surgicalMask',
    torsoProp: 'labCoatCollar',
  },
  {
    id: 'coal_miner',
    albedoTint: new Color3(0.48, 0.45, 0.42),
    heightScale: 1.05,
    widthScale: 1.08,
    depthScale: 1.06,
    animSpeedMul: 0.84,
    headProp: 'minerHelmet',
    torsoProp: 'hazardStraps',
  },
  {
    id: 'scavenger_hiker',
    albedoTint: new Color3(0.86, 0.76, 0.62),
    heightScale: 0.99,
    widthScale: 0.98,
    depthScale: 0.98,
    animSpeedMul: 0.95,
    headProp: 'baseballCap',
    torsoProp: 'hikerPack',
  },
  {
    id: 'swamp_pierced',
    albedoTint: new Color3(0.54, 0.72, 0.5),
    heightScale: 1.02,
    widthScale: 1.0,
    depthScale: 1.0,
    animSpeedMul: 0.85,
    headProp: 'arrowHead',
    torsoProp: 'none',
  },
  {
    id: 'caged_juggernaut',
    albedoTint: new Color3(0.62, 0.56, 0.58),
    heightScale: 1.16,
    widthScale: 1.28,
    depthScale: 1.24,
    animSpeedMul: 0.68,
    headProp: 'ironCage',
    torsoProp: 'armorVest',
  },
  {
    id: 'hooded_stalker',
    albedoTint: new Color3(0.56, 0.58, 0.62),
    heightScale: 0.96,
    widthScale: 0.9,
    depthScale: 0.92,
    animSpeedMul: 1.12,
    headProp: 'tornHood',
    torsoProp: 'backpack',
  },
  {
    id: 'toxic_bloater',
    albedoTint: new Color3(0.74, 0.84, 0.46),
    emissiveTint: new Color3(0.03, 0.05, 0.01),
    heightScale: 1.08,
    widthScale: 1.32,
    depthScale: 1.28,
    animSpeedMul: 0.66,
    headProp: 'glowingEyes',
    torsoProp: 'necroticBoils',
  },
  {
    id: 'militia_trooper',
    albedoTint: new Color3(0.72, 0.74, 0.58),
    heightScale: 1.04,
    widthScale: 1.06,
    depthScale: 1.04,
    animSpeedMul: 0.94,
    headProp: 'armyHelmet',
    torsoProp: 'ammoRig',
  },
  {
    id: 'crimson_berserker',
    albedoTint: new Color3(0.8, 0.3, 0.26),
    heightScale: 1.01,
    widthScale: 1.02,
    depthScale: 1.0,
    animSpeedMul: 1.3,
    headProp: 'glowingEyes',
    torsoProp: 'boneSpurs',
  },
];

interface GlbZombieInstance {
  wrapper: TransformNode;
  animGroup: AnimationGroup | null;
  bones: {
    leftArm: TransformNode | null;
    leftForeArm: TransformNode | null;
    rightArm: TransformNode | null;
    rightForeArm: TransformNode | null;
    head: TransformNode | null;
    spine: TransformNode | null;
  };
  armStyle: ArmPostureStyle;
  role: GlbRole;
  homePos: Vector3;
  targetPos: Vector3;
  currentYaw: number;
  wanderRadius: number;
  baseAnimSpeed: number;
  hipsToWorldZ: number;
  prevHipsZ: number;
  hipsReady: boolean;
  phase: number;
  headTiltBias: number;
  hunchBias: number;
  twitchTimer: number;
  twitchBurst: number;
  twitchSign: number;
  agitation: number;
  enabled: boolean;
}

const SHACK_EXCLUSION = {
  minX: -5.05,
  maxX: 5.05,
  minZ: -4.75,
  maxZ: 4.82,
};

function clampOutsideShack(pos: Vector3): boolean {
  if (
    pos.x > SHACK_EXCLUSION.minX &&
    pos.x < SHACK_EXCLUSION.maxX &&
    pos.z > SHACK_EXCLUSION.minZ &&
    pos.z < SHACK_EXCLUSION.maxZ
  ) {
    const dFront = SHACK_EXCLUSION.maxZ - pos.z;
    const dBack = pos.z - SHACK_EXCLUSION.minZ;
    const dRight = SHACK_EXCLUSION.maxX - pos.x;
    const dLeft = pos.x - SHACK_EXCLUSION.minX;
    const m = Math.min(dFront, dBack, dRight, dLeft);
    if (m === dFront) pos.z = SHACK_EXCLUSION.maxZ;
    else if (m === dBack) pos.z = SHACK_EXCLUSION.minZ;
    else if (m === dRight) pos.x = SHACK_EXCLUSION.maxX;
    else pos.x = SHACK_EXCLUSION.minX;
    return true;
  }
  return false;
}

function normalizeAngle(a: number): number {
  let r = a % (Math.PI * 2);
  if (r > Math.PI) r -= Math.PI * 2;
  if (r < -Math.PI) r += Math.PI * 2;
  return r;
}

function lerpAngle(current: number, target: number, t: number): number {
  const diff = normalizeAngle(target - current);
  return current + diff * Math.min(1, t);
}

interface GearPalette {
  hardHatYellow: PBRMaterial;
  hiVisOrange: PBRMaterial;
  tacticalBlack: PBRMaterial;
  oliveArmy: PBRMaterial;
  burgundyCloth: PBRMaterial;
  darkHair: PBRMaterial;
  bloodBandage: PBRMaterial;
  rustIron: PBRMaterial;
  driedBlood: PBRMaterial;
  paleBone: PBRMaterial;
  labWhite: PBRMaterial;
  brownLeather: PBRMaterial;
  eyeGlow: StandardMaterial;
  headlampGlow: StandardMaterial;
  emberGlow: StandardMaterial;
  boilGlow: StandardMaterial;
  dispose: () => void;
}

function createGearPalette(scene: Scene): GearPalette {
  const items: { dispose: () => void }[] = [];
  const pbr = (name: string, hex: string, roughness: number, metallic: number): PBRMaterial => {
    const m = new PBRMaterial(name, scene);
    m.albedoColor = Color3.FromHexString(hex);
    m.roughness = roughness;
    m.metallic = metallic;
    items.push(m);
    return m;
  };
  const em = (name: string, color: Color3): StandardMaterial => {
    const m = new StandardMaterial(name, scene);
    m.emissiveColor = color;
    m.diffuseColor = Color3.Black();
    m.disableLighting = true;
    items.push(m);
    return m;
  };

  return {
    hardHatYellow: pbr('zg_hardHat', '#b88b1e', 0.42, 0.12),
    hiVisOrange: pbr('zg_hiVis', '#b84e18', 0.78, 0.04),
    tacticalBlack: pbr('zg_tactBlk', '#1e2022', 0.56, 0.32),
    oliveArmy: pbr('zg_olive', '#3d4730', 0.72, 0.18),
    burgundyCloth: pbr('zg_burgundy', '#4d1f24', 0.92, 0.02),
    darkHair: pbr('zg_hair', '#1a1512', 0.95, 0.02),
    bloodBandage: pbr('zg_bandage', '#b59d8d', 0.88, 0.02),
    rustIron: pbr('zg_rust', '#4a3226', 0.65, 0.76),
    driedBlood: pbr('zg_blood', '#4d0a09', 0.28, 0.08),
    paleBone: pbr('zg_bone', '#c8bfa2', 0.58, 0.04),
    labWhite: pbr('zg_lab', '#a8a69d', 0.85, 0.02),
    brownLeather: pbr('zg_leather', '#3a281d', 0.68, 0.08),
    eyeGlow: em('zg_eyeGlow', new Color3(0.86, 0.94, 0.48)),
    headlampGlow: em('zg_headlamp', new Color3(1.0, 0.78, 0.35)),
    emberGlow: em('zg_ember', new Color3(1.0, 0.34, 0.06)),
    boilGlow: em('zg_boil', new Color3(0.68, 0.78, 0.2)),
    dispose: () => items.forEach((d) => d.dispose()),
  };
}

/**
 * Attaches 3D headgear, masks, hair, or skull wounds directly to the Mixamo Head_06 bone (cm units!)
 */
function attachHeadProp(
  scene: Scene,
  headBone: TransformNode,
  prop: HeadPropType,
  gear: GearPalette,
  idx: number
): void {
  if (prop === 'none') return;
  const tag = `z${idx}_hp`;

  if (prop === 'hardHat') {
    const dome = MeshBuilder.CreateSphere(
      `${tag}_dome`,
      { diameterX: 22, diameterY: 16, diameterZ: 25, slice: 0.56, segments: 10 },
      scene
    );
    dome.position.set(0, 13.5, 2.2);
    dome.material = gear.hardHatYellow;
    dome.parent = headBone;

    const brim = MeshBuilder.CreateCylinder(
      `${tag}_brim`,
      { height: 1.2, diameterTop: 23, diameterBottom: 26, tessellation: 14 },
      scene
    );
    brim.position.set(0, 14.0, 3.6);
    brim.rotation.x = 0.08;
    brim.material = gear.hardHatYellow;
    brim.parent = headBone;
  } else if (prop === 'tacticalHelmet' || prop === 'armyHelmet') {
    const mat = prop === 'tacticalHelmet' ? gear.tacticalBlack : gear.oliveArmy;
    const shell = MeshBuilder.CreateSphere(
      `${tag}_helm`,
      { diameterX: 23.5, diameterY: 18, diameterZ: 25.5, slice: 0.58, segments: 10 },
      scene
    );
    shell.position.set(0, 12.8, 2.0);
    shell.material = mat;
    shell.parent = headBone;

    if (prop === 'tacticalHelmet') {
      const visor = MeshBuilder.CreateBox(`${tag}_visor`, { width: 17, height: 5.5, depth: 2 }, scene);
      visor.position.set(0, 11.2, 12.6);
      visor.rotation.x = -0.15;
      visor.material = gear.rustIron;
      visor.parent = headBone;
    }
  } else if (prop === 'minerHelmet') {
    const shell = MeshBuilder.CreateSphere(
      `${tag}_mhelm`,
      { diameterX: 22.5, diameterY: 16.5, diameterZ: 25, slice: 0.56, segments: 10 },
      scene
    );
    shell.position.set(0, 13.2, 2.2);
    shell.material = gear.tacticalBlack;
    shell.parent = headBone;

    const lampHousing = MeshBuilder.CreateCylinder(`${tag}_mlamp`, { height: 4.5, diameter: 5.2 }, scene);
    lampHousing.position.set(0, 15.8, 13.2);
    lampHousing.rotation.x = Math.PI / 2;
    lampHousing.material = gear.rustIron;
    lampHousing.parent = headBone;

    const lens = MeshBuilder.CreateSphere(`${tag}_mlens`, { diameter: 3.8, segments: 6 }, scene);
    lens.position.set(0, 15.8, 15.4);
    lens.material = gear.headlampGlow;
    lens.parent = headBone;
  } else if (prop === 'gasMask') {
    const mask = MeshBuilder.CreateSphere(
      `${tag}_gmask`,
      { diameterX: 16, diameterY: 15, diameterZ: 12, segments: 8 },
      scene
    );
    mask.position.set(0, 8.2, 9.2);
    mask.material = gear.tacticalBlack;
    mask.parent = headBone;

    for (const side of [-1, 1]) {
      const filter = MeshBuilder.CreateCylinder(`${tag}_flt_${side}`, { height: 6.5, diameter: 6.2 }, scene);
      filter.position.set(side * 6.5, 5.2, 13.2);
      filter.rotation.x = Math.PI / 2 + 0.25;
      filter.rotation.z = -side * 0.45;
      filter.material = gear.oliveArmy;
      filter.parent = headBone;

      const goggle = MeshBuilder.CreateCylinder(`${tag}_gog_${side}`, { height: 2.0, diameter: 4.8 }, scene);
      goggle.position.set(side * 3.8, 11.4, 13.6);
      goggle.rotation.x = Math.PI / 2;
      goggle.material = gear.rustIron;
      goggle.parent = headBone;
    }
  } else if (prop === 'bloodBandage') {
    const wrap = MeshBuilder.CreateCylinder(
      `${tag}_band`,
      { height: 8.5, diameterTop: 20.5, diameterBottom: 19.5, tessellation: 12 },
      scene
    );
    wrap.position.set(0, 12.6, 2.6);
    wrap.rotation.z = 0.16;
    wrap.material = gear.bloodBandage;
    wrap.parent = headBone;

    const stain = MeshBuilder.CreateSphere(`${tag}_bstain`, { diameter: 7.5, segments: 6 }, scene);
    stain.position.set(-4.2, 11.8, 11.2);
    stain.scaling.z = 0.4;
    stain.material = gear.driedBlood;
    stain.parent = headBone;
  } else if (prop === 'beanie') {
    const hat = MeshBuilder.CreateSphere(
      `${tag}_bean`,
      { diameterX: 21.5, diameterY: 19, diameterZ: 23.5, slice: 0.58, segments: 10 },
      scene
    );
    hat.position.set(0, 13.4, 1.5);
    hat.rotation.x = -0.18;
    hat.material = gear.burgundyCloth;
    hat.parent = headBone;
  } else if (prop === 'baseballCap') {
    const cap = MeshBuilder.CreateSphere(
      `${tag}_cap`,
      { diameterX: 21, diameterY: 14, diameterZ: 23, slice: 0.55, segments: 10 },
      scene
    );
    cap.position.set(0, 13.6, 2.0);
    cap.material = gear.oliveArmy;
    cap.parent = headBone;

    const bill = MeshBuilder.CreateBox(`${tag}_bill`, { width: 15, height: 1.2, depth: 10 }, scene);
    bill.position.set(0, 14.0, 13.5);
    bill.rotation.x = 0.12;
    bill.material = gear.oliveArmy;
    bill.parent = headBone;
  } else if (prop === 'longHair') {
    for (let h = 0; h < 7; h++) {
      const ang = Math.PI + (h - 3) * 0.48;
      const strand = MeshBuilder.CreateCylinder(
        `${tag}_lh_${h}`,
        { height: 28 + (h % 3) * 6, diameterTop: 6.5, diameterBottom: 1.8, tessellation: 6 },
        scene
      );
      strand.position.set(Math.sin(ang) * 9.8, 4.5, 2.0 + Math.cos(ang) * 10.2);
      strand.rotation.z = -Math.sin(ang) * 0.18;
      strand.rotation.x = 0.12;
      strand.material = gear.darkHair;
      strand.parent = headBone;
    }
  } else if (prop === 'mohawk') {
    for (let s = 0; s < 5; s++) {
      const spike = MeshBuilder.CreateCylinder(
        `${tag}_mh_${s}`,
        { height: 11, diameterTop: 0.8, diameterBottom: 4.5, tessellation: 5 },
        scene
      );
      spike.position.set(0, 19.5 - s * 1.4, 7.5 - s * 4.5);
      spike.rotation.x = -0.4 + s * 0.25;
      spike.material = gear.darkHair;
      spike.parent = headBone;
    }
  } else if (prop === 'axeInSkull') {
    const blade = MeshBuilder.CreateBox(`${tag}_axeb`, { width: 2.2, height: 12, depth: 14 }, scene);
    blade.position.set(7.5, 16.5, 4.5);
    blade.rotation.z = -0.58;
    blade.material = gear.rustIron;
    blade.parent = headBone;

    const handle = MeshBuilder.CreateCylinder(`${tag}_axeh`, { height: 34, diameter: 3.2 }, scene);
    handle.position.set(16.5, 25.0, 4.5);
    handle.rotation.z = -0.58;
    handle.material = gear.brownLeather;
    handle.parent = headBone;

    const blood = MeshBuilder.CreateSphere(`${tag}_axebl`, { diameter: 7.5, segments: 6 }, scene);
    blood.position.set(6.5, 15.0, 5.2);
    blood.material = gear.driedBlood;
    blood.parent = headBone;
  } else if (prop === 'surgicalMask') {
    const sm = MeshBuilder.CreateBox(`${tag}_smask`, { width: 13.5, height: 7.5, depth: 3.2 }, scene);
    sm.position.set(0, 6.2, 11.4);
    sm.material = gear.labWhite;
    sm.parent = headBone;

    const bloodDot = MeshBuilder.CreateSphere(`${tag}_sbl`, { diameter: 5.5, segments: 6 }, scene);
    bloodDot.position.set(1.2, 5.8, 12.9);
    bloodDot.scaling.z = 0.35;
    bloodDot.material = gear.driedBlood;
    bloodDot.parent = headBone;
  } else if (prop === 'arrowHead') {
    const shaft = MeshBuilder.CreateCylinder(`${tag}_arr`, { height: 42, diameter: 1.4 }, scene);
    shaft.position.set(2.0, 12.5, 5.0);
    shaft.rotation.z = 1.28;
    shaft.rotation.y = 0.35;
    shaft.material = gear.brownLeather;
    shaft.parent = headBone;
  } else if (prop === 'ironCage') {
    const ringTop = MeshBuilder.CreateTorus(`${tag}_ct`, { diameter: 25, thickness: 1.6, tessellation: 12 }, scene);
    ringTop.position.set(0, 17.0, 2.5);
    ringTop.material = gear.rustIron;
    ringTop.parent = headBone;

    const ringBot = MeshBuilder.CreateTorus(`${tag}_cb`, { diameter: 23, thickness: 1.6, tessellation: 12 }, scene);
    ringBot.position.set(0, 4.5, 3.0);
    ringBot.material = gear.rustIron;
    ringBot.parent = headBone;

    for (let b = 0; b < 6; b++) {
      const a = (b / 6) * Math.PI * 2;
      const bar = MeshBuilder.CreateCylinder(`${tag}_cbar_${b}`, { height: 15, diameter: 1.3 }, scene);
      bar.position.set(Math.sin(a) * 12, 10.8, 2.8 + Math.cos(a) * 12);
      bar.material = gear.rustIron;
      bar.parent = headBone;
    }
  } else if (prop === 'tornHood') {
    const hood = MeshBuilder.CreateSphere(
      `${tag}_hood`,
      { diameterX: 25, diameterY: 24, diameterZ: 27, slice: 0.72, segments: 10 },
      scene
    );
    hood.position.set(0, 11.2, 0.5);
    hood.rotation.x = -0.35;
    hood.material = gear.tacticalBlack;
    hood.parent = headBone;
  } else if (prop === 'glowingEyes') {
    for (const side of [-1, 1]) {
      const eye = MeshBuilder.CreateSphere(`${tag}_ge_${side}`, { diameter: 2.0, segments: 5 }, scene);
      eye.position.set(side * 3.2, 11.6, 11.4);
      eye.material = gear.eyeGlow;
      eye.parent = headBone;
    }
  }
}

/**
 * Attaches 3D vests, backpacks, impaled rebar, necrotic boils, etc. to Mixamo Spine2_04 bone (cm units!)
 */
function attachTorsoProp(
  scene: Scene,
  spineBone: TransformNode,
  prop: TorsoPropType,
  gear: GearPalette,
  idx: number
): void {
  if (prop === 'none') return;
  const tag = `z${idx}_tp`;

  if (prop === 'hiVisVest' || prop === 'armorVest' || prop === 'ammoRig') {
    const mat =
      prop === 'hiVisVest'
        ? gear.hiVisOrange
        : prop === 'armorVest'
          ? gear.tacticalBlack
          : gear.oliveArmy;
    const vest = MeshBuilder.CreateBox(`${tag}_vest`, { width: 32, height: 28, depth: 23 }, scene);
    vest.position.set(0, 5.5, 0.8);
    vest.material = mat;
    vest.parent = spineBone;

    if (prop === 'ammoRig') {
      for (const px of [-9, 0, 9]) {
        const pouch = MeshBuilder.CreateBox(`${tag}_p_${px}`, { width: 6.5, height: 10, depth: 5.5 }, scene);
        pouch.position.set(px, 1.5, 13.5);
        pouch.material = gear.brownLeather;
        pouch.parent = spineBone;
      }
    }
  } else if (prop === 'hazardStraps') {
    for (const sx of [-9, 9]) {
      const strap = MeshBuilder.CreateBox(`${tag}_str_${sx}`, { width: 4.5, height: 28, depth: 24 }, scene);
      strap.position.set(sx, 6.0, 0.5);
      strap.material = gear.hardHatYellow;
      strap.parent = spineBone;
    }
  } else if (prop === 'impaledRebar') {
    const bar = MeshBuilder.CreateCylinder(`${tag}_rebar`, { height: 78, diameter: 2.6 }, scene);
    bar.position.set(4, 6.5, 2);
    bar.rotation.x = 1.25;
    bar.rotation.z = 0.42;
    bar.material = gear.rustIron;
    bar.parent = spineBone;

    const wound = MeshBuilder.CreateSphere(`${tag}_rwound`, { diameter: 11, segments: 6 }, scene);
    wound.position.set(2, 6.5, 12.2);
    wound.scaling.z = 0.45;
    wound.material = gear.driedBlood;
    wound.parent = spineBone;
  } else if (prop === 'emberCracks') {
    for (let e = 0; e < 4; e++) {
      const ember = MeshBuilder.CreateSphere(`${tag}_em_${e}`, { diameter: 5.2, segments: 6 }, scene);
      ember.position.set((e - 1.5) * 6.5, 4 + (e % 2) * 5, 12.2);
      ember.scaling.z = 0.35;
      ember.material = gear.emberGlow;
      ember.parent = spineBone;
    }
  } else if (prop === 'backpack' || prop === 'hikerPack') {
    const pack = MeshBuilder.CreateBox(`${tag}_pack`, { width: 25, height: 32, depth: 15 }, scene);
    pack.position.set(0, 4.5, -17.5);
    pack.material = prop === 'hikerPack' ? gear.oliveArmy : gear.tacticalBlack;
    pack.parent = spineBone;

    if (prop === 'hikerPack') {
      const roll = MeshBuilder.CreateCylinder(`${tag}_roll`, { height: 28, diameter: 8.5 }, scene);
      roll.position.set(0, 22.5, -17.0);
      roll.rotation.z = Math.PI / 2;
      roll.material = gear.burgundyCloth;
      roll.parent = spineBone;
    }
  } else if (prop === 'butcherApron') {
    const apron = MeshBuilder.CreateBox(`${tag}_apron`, { width: 28, height: 42, depth: 3.5 }, scene);
    apron.position.set(0, -6.0, 12.8);
    apron.material = gear.brownLeather;
    apron.parent = spineBone;

    const splatter = MeshBuilder.CreateSphere(`${tag}_aspl`, { diameter: 15, segments: 6 }, scene);
    splatter.position.set(-3, -2, 14.5);
    splatter.scaling.z = 0.25;
    splatter.material = gear.driedBlood;
    splatter.parent = spineBone;
  } else if (prop === 'shoulderPad') {
    const pad = MeshBuilder.CreateSphere(`${tag}_spad`, { diameter: 16, segments: 8 }, scene);
    pad.position.set(17.5, 13.5, 0.5);
    pad.material = gear.tacticalBlack;
    pad.parent = spineBone;
  } else if (prop === 'labCoatCollar') {
    const mantle = MeshBuilder.CreateCylinder(
      `${tag}_coat`,
      { height: 14, diameterTop: 31, diameterBottom: 36, tessellation: 12 },
      scene
    );
    mantle.position.set(0, 10.5, 0.5);
    mantle.scaling.z = 0.72;
    mantle.material = gear.labWhite;
    mantle.parent = spineBone;
  } else if (prop === 'necroticBoils') {
    const spots: [number, number, number, number][] = [
      [-9, 9, 12.5, 7.2],
      [8, 5, 12.8, 8.4],
      [2, 12, 11.8, 6.2],
      [-13, 14, 5.0, 7.6],
      [14, 13, 4.5, 7.8],
    ];
    spots.forEach(([bx, by, bz, bd], bi) => {
      const boil = MeshBuilder.CreateSphere(`${tag}_bl_${bi}`, { diameter: bd, segments: 6 }, scene);
      boil.position.set(bx, by, bz);
      boil.material = gear.boilGlow;
      boil.parent = spineBone;
    });
  } else if (prop === 'boneSpurs') {
    for (let s = 0; s < 3; s++) {
      const spur = MeshBuilder.CreateCylinder(
        `${tag}_bs_${s}`,
        { height: 16, diameterTop: 0.8, diameterBottom: 3.4, tessellation: 5 },
        scene
      );
      spur.position.set(-14 - s * 2, 15 + s * 2, 3 - s * 2);
      spur.rotation.z = 0.65 + s * 0.2;
      spur.material = gear.paleBone;
      spur.parent = spineBone;
    }
  }
}

export async function loadGlbZombieHorde(
  scene: Scene
): Promise<ZombieHordeResult> {
  let container: AssetContainer;
  try {
    container = await SceneLoader.LoadAssetContainerAsync(
      '/models/zombies/',
      'zombie_main.glb',
      scene
    );
  } catch (err) {
    console.warn('Gagal memuat zombie_main.glb:', err);
    const emptyRoot = new TransformNode('emptyZombieHordeRoot', scene);
    return {
      root: emptyRoot,
      count: 0,
      getActiveCount: () => 0,
      setLowEndMode: () => {},
      update: () => {},
      dispose: () => emptyRoot.dispose(),
    };
  }

  const root = new TransformNode('glbZombieHordeRoot', scene);
  const rand = seededRandom(88421);
  const gearPalette = createGearPalette(scene);

  // Measure the model's exact world bounding box height via temporary probe
  let normScale = 0.01;
  let rawMinY = 0;
  const probe = container.instantiateModelsToScene(
    (name) => `probe_${name}`,
    false,
    { doNotInstantiate: true }
  );
  if (probe.rootNodes.length > 0) {
    const pRoot = probe.rootNodes[0];
    pRoot.computeWorldMatrix(true);
    let minY = Infinity;
    let maxY = -Infinity;
    pRoot.getChildMeshes(false).forEach((m) => {
      m.computeWorldMatrix(true);
      const bb = m.getBoundingInfo().boundingBox;
      if (bb.minimumWorld.y < minY) minY = bb.minimumWorld.y;
      if (bb.maximumWorld.y > maxY) maxY = bb.maximumWorld.y;
    });
    const rawH = maxY - minY;
    if (Number.isFinite(rawH) && rawH > 0.001) {
      normScale = 1.76 / rawH;
      rawMinY = minY;
    }
  }
  probe.dispose();

  // Extract Mixamo Hips_01 forward root-motion Z curve once and bake the clip in-place
  // so every zombie keeps real sway/bob with zero loop snap-back and zero runtime bone fighting.
  const hipsFrames: number[] = [];
  const hipsZValues: number[] = [];
  let hipsCycleZ = 131.66;
  const templateAnimGroup = container.animationGroups[0];
  if (templateAnimGroup) {
    for (const ta of templateAnimGroup.targetedAnimations) {
      const targetName = (ta.target as { name?: string } | null)?.name ?? '';
      if (targetName.includes('Hips_01') && ta.animation.targetProperty === 'position') {
        const keys = ta.animation.getKeys();
        if (keys.length >= 2) {
          for (let k = 0; k < keys.length; k++) {
            hipsFrames.push(keys[k].frame);
            hipsZValues.push((keys[k].value as Vector3).z);
          }
          hipsCycleZ = Math.max(1, hipsZValues[hipsZValues.length - 1] - hipsZValues[0]);
          ta.animation.setKeys(
            keys.map((k) => ({
              frame: k.frame,
              value: new Vector3((k.value as Vector3).x, (k.value as Vector3).y, 0),
            }))
          );
        }
        break;
      }
    }
  }

  const sampleHipsZ = (frame: number): number => {
    const n = hipsFrames.length;
    if (n < 2) return 0;
    if (frame <= hipsFrames[0]) return hipsZValues[0];
    if (frame >= hipsFrames[n - 1]) return hipsZValues[n - 1];
    let lo = 0;
    let hi = n - 1;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (hipsFrames[mid] <= frame) lo = mid;
      else hi = mid;
    }
    const f0 = hipsFrames[lo];
    const f1 = hipsFrames[hi];
    const alpha = f1 > f0 ? (frame - f0) / (f1 - f0) : 0;
    return hipsZValues[lo] + (hipsZValues[hi] - hipsZValues[lo]) * alpha;
  };

  // Build 20 distinct PBR material variants preserving the original embedded normal & spec/gloss textures!
  const variantMaterials: PBRMaterial[] = [];
  const baseMat = container.materials[0];
  if (baseMat && baseMat instanceof PBRMaterial) {
    ZOMBIE_VARIANTS.forEach((v) => {
      const cloned = baseMat.clone(`glbZombieMat_${v.id}`);
      if (cloned) {
        cloned.albedoColor = v.albedoTint;
        if (v.emissiveTint) {
          cloned.emissiveColor = v.emissiveTint;
        }
        variantMaterials.push(cloned);
      }
    });
  }

  interface SpawnSpec {
    pos: Vector3;
    yaw: number;
    role: GlbRole;
    wanderRadius: number;
  }

  // 22 densely framed AAA zombies (all 20 unique archetypes represented!) roaming aimlessly
  // across the front window, burning barrel, wrecked car, streetlight & side curtained windows — tuned for silky 60 FPS!
  const spawns: SpawnSpec[] = [
    // --- 7 CLOSE FRONT-WINDOW CROSS-WALKERS ---
    { pos: new Vector3(-3.0, 0, 5.15), yaw: 1.35, role: 'crossWalker', wanderRadius: 3.4 },
    { pos: new Vector3(-1.3, 0, 5.05), yaw: -1.42, role: 'crossWalker', wanderRadius: 3.2 },
    { pos: new Vector3(0.45, 0, 5.25), yaw: 1.75, role: 'crossWalker', wanderRadius: 3.5 },
    { pos: new Vector3(2.1, 0, 5.12), yaw: -1.9, role: 'crossWalker', wanderRadius: 3.3 },
    { pos: new Vector3(-2.2, 0, 5.95), yaw: 0.65, role: 'crossWalker', wanderRadius: 3.0 },
    { pos: new Vector3(-0.2, 0, 6.15), yaw: -0.95, role: 'crossWalker', wanderRadius: 3.2 },
    { pos: new Vector3(1.55, 0, 6.05), yaw: 2.35, role: 'crossWalker', wanderRadius: 3.1 },

    // --- 8 MID-GROUND DENSE SWARM (around fire barrel, wrecked car & flickering streetlamp!) ---
    { pos: new Vector3(-3.9, 0, 7.1), yaw: 0.9, role: 'frontSwarm', wanderRadius: 2.8 },
    { pos: new Vector3(-1.8, 0, 7.35), yaw: 2.6, role: 'frontSwarm', wanderRadius: 2.8 },
    { pos: new Vector3(-0.3, 0, 7.65), yaw: -1.2, role: 'frontSwarm', wanderRadius: 2.9 },
    { pos: new Vector3(1.1, 0, 7.7), yaw: 1.1, role: 'frontSwarm', wanderRadius: 2.7 },
    { pos: new Vector3(3.1, 0, 7.45), yaw: -2.5, role: 'frontSwarm', wanderRadius: 2.9 },
    { pos: new Vector3(-2.6, 0, 9.0), yaw: 1.85, role: 'frontSwarm', wanderRadius: 3.0 },
    { pos: new Vector3(0.4, 0, 9.15), yaw: -0.4, role: 'frontSwarm', wanderRadius: 3.1 },
    { pos: new Vector3(2.8, 0, 8.95), yaw: -1.65, role: 'frontSwarm', wanderRadius: 3.1 },

    // --- 4 LEFT & RIGHT FLANK SWARM (passing behind the curtained side windows!) ---
    { pos: new Vector3(-5.45, 0, -1.8), yaw: 0.25, role: 'flankSwarm', wanderRadius: 2.2 },
    { pos: new Vector3(-5.95, 0, -0.5), yaw: 2.85, role: 'flankSwarm', wanderRadius: 2.4 },
    { pos: new Vector3(5.45, 0, -2.0), yaw: -0.2, role: 'flankSwarm', wanderRadius: 2.2 },
    { pos: new Vector3(5.95, 0, -0.6), yaw: -2.9, role: 'flankSwarm', wanderRadius: 2.4 },

    // --- 3 DISTANT FOG SILHOUETTES ---
    { pos: new Vector3(-3.2, 0, 12.1), yaw: 1.4, role: 'distant', wanderRadius: 3.2 },
    { pos: new Vector3(0.2, 0, 11.8), yaw: -1.6, role: 'distant', wanderRadius: 3.2 },
    { pos: new Vector3(3.4, 0, 12.3), yaw: -0.9, role: 'distant', wanderRadius: 3.2 },
  ];

  // Realistic movie-zombie arm style distribution (mostly limp/hanging/broken/slumped, very rare reach!)
  const ARM_STYLES: ArmPostureStyle[] = [
    'limpHang',
    'slumpedDrifter',
    'brokenRightArm',
    'limpHang',
    'clutchChest',
    'twitchyTense',
    'limpHang',
    'slumpedDrifter',
    'brokenRightArm',
    'oneArmReach',
  ];

  const pickNextTarget = (
    home: Vector3,
    radius: number,
    role: GlbRole,
    currentPos?: Vector3
  ): Vector3 => {
    let best = new Vector3();
    for (let attempt = 0; attempt < 4; attempt++) {
      const angle = rand() * Math.PI * 2;
      const dist = (0.55 + rand() * 0.65) * radius;
      const candidate =
        role === 'crossWalker'
          ? new Vector3(-6.8 + rand() * 13.6, 0, 5.05 + rand() * 2.8)
          : role === 'flankSwarm'
            ? new Vector3(
                home.x < 0 ? -6.6 + rand() * 1.25 : 5.35 + rand() * 1.25,
                0,
                -4.2 + rand() * 7.2
              )
            : new Vector3(
                home.x + Math.cos(angle) * dist,
                0,
                home.z + Math.sin(angle) * dist
              );
      clampOutsideShack(candidate);
      best = candidate;
      if (
        !currentPos ||
        Math.hypot(candidate.x - currentPos.x, candidate.z - currentPos.z) >= 2.2
      ) {
        break;
      }
    }
    return best;
  };

  const instances: GlbZombieInstance[] = [];
  const instantiatedEntries: Array<{ dispose: () => void }> = [];

  spawns.forEach((spec, idx) => {
    const variantIdx = idx % ZOMBIE_VARIANTS.length;
    const variant = ZOMBIE_VARIANTS[variantIdx];

    const inst = container.instantiateModelsToScene(
      (name) => `${name}_z${idx}`,
      false,
      { doNotInstantiate: true }
    );
    instantiatedEntries.push(inst);

    const wrapper = new TransformNode(`aaaZombie_${idx}_${variant.id}`, scene);
    wrapper.parent = root;
    wrapper.position.copyFrom(spec.pos);
    clampOutsideShack(wrapper.position);
    wrapper.rotation.y = spec.yaw;

    wrapper.scaling.set(
      normScale * variant.widthScale,
      normScale * variant.heightScale,
      normScale * variant.depthScale
    );

    const bones: GlbZombieInstance['bones'] = {
      leftArm: null,
      leftForeArm: null,
      rightArm: null,
      rightForeArm: null,
      head: null,
      spine: null,
    };
    let hipsNode: TransformNode | null = null;

    inst.rootNodes.forEach((rn) => {
      rn.parent = wrapper;
      if (rn instanceof TransformNode) {
        rn.position.y -= rawMinY;

        const nodes = rn.getChildTransformNodes(false);
        for (let n = 0; n < nodes.length; n++) {
          const nm = nodes[n].name;
          if (!hipsNode && nm.includes('Hips_01')) hipsNode = nodes[n];
          else if (!bones.head && nm.includes('Head_06')) bones.head = nodes[n];
          else if (!bones.spine && nm.includes('Spine2_04')) bones.spine = nodes[n];
          else if (!bones.leftArm && nm.includes('LeftArm_09')) bones.leftArm = nodes[n];
          else if (!bones.leftForeArm && nm.includes('LeftForeArm_010')) bones.leftForeArm = nodes[n];
          else if (!bones.rightArm && nm.includes('RightArm_033')) bones.rightArm = nodes[n];
          else if (!bones.rightForeArm && nm.includes('RightForeArm_034')) bones.rightForeArm = nodes[n];
        }
      }

      if (variantMaterials.length > 0) {
        const chosenMat = variantMaterials[variantIdx % variantMaterials.length];
        rn.getChildMeshes(false).forEach((m) => {
          m.material = chosenMat;
          m.receiveShadows = true;
        });
      }
    });

    // Measure exact world meters per Hips_01 local unit (accounts for GLB parent matrix scale, e.g. 0.0173)
    let hipsToWorldZ = 0.01728556 * normScale * variant.depthScale;
    const hipsParent = (hipsNode as TransformNode | null)?.parent;
    if (hipsParent instanceof TransformNode) {
      const chain: TransformNode[] = [];
      let cur: TransformNode | null = hipsParent;
      while (cur) {
        chain.push(cur);
        cur = cur.parent instanceof TransformNode ? cur.parent : null;
      }
      for (let c = chain.length - 1; c >= 0; c--) {
        chain[c].computeWorldMatrix(true);
      }
      const measured = Vector3.TransformNormal(
        Vector3.Forward(),
        hipsParent.getWorldMatrix()
      ).length();
      if (Number.isFinite(measured) && measured > 0.0001 && measured < 0.1) {
        hipsToWorldZ = measured;
      }
    }

    if (bones.head) {
      attachHeadProp(scene, bones.head, variant.headProp, gearPalette, idx);
    }
    if (bones.spine) {
      attachTorsoProp(scene, bones.spine, variant.torsoProp, gearPalette, idx);
    }

    let animGroup: AnimationGroup | null = null;
    const baseAnimSpeed = Math.max(
      0.75,
      Math.min(1.3, (0.9 + rand() * 0.22) * variant.animSpeedMul)
    );
    if (inst.animationGroups.length > 0) {
      animGroup = inst.animationGroups[0];
      animGroup.start(true, baseAnimSpeed);
      const span = animGroup.to - animGroup.from;
      if (span > 0) {
        animGroup.goToFrame(animGroup.from + rand() * span);
      }
    }

    instances.push({
      wrapper,
      animGroup,
      bones,
      armStyle: ARM_STYLES[idx % ARM_STYLES.length],
      role: spec.role,
      homePos: wrapper.position.clone(),
      targetPos: pickNextTarget(wrapper.position, spec.wanderRadius, spec.role, wrapper.position),
      currentYaw: spec.yaw,
      wanderRadius: spec.wanderRadius,
      baseAnimSpeed,
      hipsToWorldZ,
      prevHipsZ: 0,
      hipsReady: false,
      phase: rand() * Math.PI * 2,
      headTiltBias: (rand() - 0.5) * 0.45,
      hunchBias: 0.14 + rand() * 0.22,
      twitchTimer: 1.5 + rand() * 4.5,
      twitchBurst: 0,
      twitchSign: rand() > 0.5 ? 1 : -1,
      agitation: 0,
      enabled: true,
    });
  });

  // Reusable scratch quaternions (zero GC allocations per frame!)
  const qTmp = new Quaternion();
  const qDelta = new Quaternion();
  let animTime = 0;

  // --- MOVIE-ZOMBIE UPPER-BODY MOTION ENGINE ---
  // Runs right after Mixamo mocap animates legs/pelvis, replacing the stiff "arms-straight-out"
  // pose with natural dead-weight limp arms, broken limbs, chest-clutching, slumped spines & lolling heads!
  const afterAnimObs = scene.onAfterAnimationsObservable.add(() => {
    for (let i = 0; i < instances.length; i++) {
      const z = instances[i];
      if (!z.enabled) continue;

      const t = animTime * z.baseAnimSpeed + z.phase;
      const strideSwing = Math.sin(t * 2.1);
      const slowSway = Math.sin(t * 0.85);
      const twitch = z.twitchBurst * z.twitchBurst;

      // Default limp dead-weight arm rotations in Mixamo arm bone local frame:
      // rx ≈ +1.28 drops arm straight down along sides; rz swings forward/backward; ry twists elbow
      let lArmX = 1.28;
      let lArmY = 0.08;
      let lArmZ = strideSwing * 0.16;
      let lForeX = 0.22;
      let lForeZ = 0.24 + Math.abs(strideSwing) * 0.1;

      let rArmX = 1.28;
      let rArmY = -0.08;
      let rArmZ = -strideSwing * 0.16;
      let rForeX = 0.22;
      let rForeZ = -0.24 - Math.abs(strideSwing) * 0.1;

      if (z.armStyle === 'limpHang') {
        // Walking Dead classic: heavy lifeless arms dangling straight down with lazy shoulder sway
        lArmX = 1.32 + slowSway * 0.06;
        lArmZ = strideSwing * 0.2;
        lForeZ = 0.18 + slowSway * 0.08;
        rArmX = 1.34 - slowSway * 0.06;
        rArmZ = -strideSwing * 0.18;
        rForeZ = -0.22 + slowSway * 0.08;
      } else if (z.armStyle === 'brokenRightArm') {
        // Right arm hangs dead & twisted awkwardly behind hip; left hangs crooked across waist
        lArmX = 1.18;
        lArmZ = 0.35 + strideSwing * 0.1;
        lForeZ = 0.72;
        rArmX = 1.42;
        rArmY = 0.45;
        rArmZ = -0.32 - slowSway * 0.08;
        rForeZ = -0.1;
      } else if (z.armStyle === 'slumpedDrifter') {
        // Exhausted heavy slouch, arms hanging slightly forward of thighs like dead weights
        lArmX = 1.16;
        lArmZ = 0.22 + strideSwing * 0.24;
        lForeZ = 0.34;
        rArmX = 1.18;
        rArmZ = 0.18 - strideSwing * 0.22;
        rForeZ = -0.32;
      } else if (z.armStyle === 'clutchChest') {
        // Left arm bent clutching injured chest/ribs; right arm dangling limp
        lArmX = 0.92;
        lArmY = -0.35;
        lArmZ = 0.68 + slowSway * 0.06;
        lForeZ = 1.25;
        rArmX = 1.34;
        rArmZ = -strideSwing * 0.22;
        rForeZ = -0.2;
      } else if (z.armStyle === 'twitchyTense') {
        // Tense low-hanging arms near thighs with subtle nervous tremor
        const tremor = Math.sin(t * 14.0) * 0.04;
        lArmX = 1.12 + tremor;
        lArmZ = 0.28 + strideSwing * 0.12;
        lForeZ = 0.56 + twitch * 0.25;
        rArmX = 1.14 - tremor;
        rArmZ = -0.24 - strideSwing * 0.12;
        rForeZ = -0.52 - twitch * 0.25;
      } else if (z.armStyle === 'oneArmReach') {
        // Only ONE arm partially groping blindly, the other hanging dead at the side
        lArmX = 0.52 + slowSway * 0.15;
        lArmZ = 0.58 + strideSwing * 0.14;
        lForeZ = 0.42;
        rArmX = 1.34;
        rArmZ = -strideSwing * 0.18;
        rForeZ = -0.2;
      }

      // If player shines flashlight directly on this zombie, arms tense slightly
      if (z.agitation > 0.2) {
        lArmX -= z.agitation * 0.22;
        rArmX -= z.agitation * 0.18;
      }

      const slerpBone = (bone: TransformNode | null, rx: number, ry: number, rz: number) => {
        if (!bone) return;
        Quaternion.FromEulerAnglesToRef(rx, ry, rz, qTmp);
        if (!bone.rotationQuaternion) bone.rotationQuaternion = qTmp.clone();
        else Quaternion.SlerpToRef(bone.rotationQuaternion, qTmp, 0.26, bone.rotationQuaternion);
      };
      slerpBone(z.bones.leftArm, lArmX, lArmY, lArmZ);
      slerpBone(z.bones.leftForeArm, lForeX, 0, lForeZ);
      slerpBone(z.bones.rightArm, rArmX, rArmY, rArmZ);
      slerpBone(z.bones.rightForeArm, rForeX, 0, rForeZ);

      // Organic slumped spine & asymmetric shoulder drop
      if (z.bones.spine && z.bones.spine.rotationQuaternion) {
        Quaternion.FromEulerAnglesToRef(
          z.hunchBias + Math.sin(t * 1.4) * 0.05,
          slowSway * 0.08,
          z.headTiltBias * 0.35 + strideSwing * 0.06,
          qDelta
        );
        z.bones.spine.rotationQuaternion.multiplyInPlace(qDelta);
      }

      // Heavy lolling head + eerie film-style sudden neck twitch
      if (z.bones.head && z.bones.head.rotationQuaternion) {
        Quaternion.FromEulerAnglesToRef(
          0.18 + slowSway * 0.1 + twitch * 0.22,
          Math.cos(t * 0.7) * 0.22,
          z.headTiltBias + slowSway * 0.14 + twitch * 0.36 * z.twitchSign,
          qDelta
        );
        z.bones.head.rotationQuaternion.multiplyInPlace(qDelta);
      }
    }
  });

  const toZombie = new Vector3();

  const update = (ctx: ZombieUpdateContext) => {
    const { time, dt, playerPos, cameraForward, flashlightOn } = ctx;
    animTime = time;

    for (let i = 0; i < instances.length; i++) {
      const z = instances[i];
      if (!z.enabled) continue;

      // Subtle flashlight detection ONLY when beam directly hits a nearby zombie
      toZombie.set(
        z.wrapper.position.x - playerPos.x,
        1.4 - playerPos.y,
        z.wrapper.position.z - playerPos.z
      );
      const distToPlayer = toZombie.length();
      let litByFlashlight = false;
      if (flashlightOn && distToPlayer < 14) {
        const inv = 1 / (distToPlayer || 1);
        const dot =
          toZombie.x * inv * cameraForward.x +
          toZombie.y * inv * cameraForward.y +
          toZombie.z * inv * cameraForward.z;
        if (dot > 0.88) litByFlashlight = true;
      }

      const targetAgitation = litByFlashlight ? 1.0 : 0;
      z.agitation += (targetAgitation - z.agitation) * Math.min(1, dt * 2.0);

      // Occasional eerie head twitch
      z.twitchTimer -= dt * (1.0 + z.agitation * 1.5);
      if (z.twitchTimer <= 0) {
        z.twitchBurst = 1.0;
        z.twitchSign = rand() > 0.5 ? 1 : -1;
        z.twitchTimer = 2.2 + rand() * 5.0;
      }
      z.twitchBurst = Math.max(0, z.twitchBurst - dt * 6.0);

      // Continuous steering along natural wandering waypoints (no slow-mo pauses)
      const dx = z.targetPos.x - z.wrapper.position.x;
      const dz = z.targetPos.z - z.wrapper.position.z;
      const dist = Math.hypot(dx, dz);

      if (dist < 0.75) {
        z.targetPos = pickNextTarget(z.homePos, z.wanderRadius, z.role, z.wrapper.position);
      } else {
        const desiredYaw = litByFlashlight
          ? Math.atan2(playerPos.x - z.wrapper.position.x, playerPos.z - z.wrapper.position.z)
          : Math.atan2(dx, dz);
        z.currentYaw = lerpAngle(z.currentYaw, desiredYaw, dt * 1.1);
        z.wrapper.rotation.y = z.currentYaw;
      }

      // Advance position strictly in sync with the extracted Mixamo Hips_01 stride curve
      if (z.animGroup) {
        z.animGroup.speedRatio = z.baseAnimSpeed * (1 + z.agitation * 0.12);
        const anim = z.animGroup.animatables[0];
        if (anim && hipsFrames.length >= 2) {
          const curZ = sampleHipsZ(anim.masterFrame);
          if (!z.hipsReady) {
            z.prevHipsZ = curZ;
            z.hipsReady = true;
          } else {
            let stepZ = curZ - z.prevHipsZ;
            if (stepZ < -hipsCycleZ * 0.5) stepZ += hipsCycleZ;
            z.prevHipsZ = curZ;
            const worldStep = Math.max(0, Math.min(0.08, stepZ * z.hipsToWorldZ));
            if (worldStep > 0.00001) {
              z.wrapper.position.x += Math.sin(z.currentYaw) * worldStep;
              z.wrapper.position.z += Math.cos(z.currentYaw) * worldStep;
              if (clampOutsideShack(z.wrapper.position)) {
                z.targetPos = pickNextTarget(z.homePos, z.wanderRadius, z.role, z.wrapper.position);
              }
            }
          }
        }
      }
    }
  };

  // 10 best-framed spawns across front, fire barrel, both curtained side windows & horizon
  const LOW_END_INDICES = new Set([0, 1, 2, 3, 7, 9, 11, 15, 17, 20]);
  let activeCount = instances.length;

  const setLowEndMode = (low: boolean) => {
    activeCount = 0;
    for (let i = 0; i < instances.length; i++) {
      const z = instances[i];
      const active = !low || LOW_END_INDICES.has(i);
      z.enabled = active;
      if (active) z.hipsReady = false;
      z.wrapper.setEnabled(active);
      if (z.animGroup) {
        if (active) {
          z.animGroup.play(true);
          z.animGroup.speedRatio = z.baseAnimSpeed;
        } else {
          z.animGroup.pause();
        }
      }
      if (active) activeCount++;
    }
  };

  return {
    root,
    count: instances.length,
    getActiveCount: () => activeCount,
    setLowEndMode,
    update,
    dispose: () => {
      if (afterAnimObs) scene.onAfterAnimationsObservable.remove(afterAnimObs);
      instantiatedEntries.forEach((e) => e.dispose());
      variantMaterials.forEach((m) => m.dispose());
      gearPalette.dispose();
      container.dispose();
      root.dispose();
    },
  };
}
