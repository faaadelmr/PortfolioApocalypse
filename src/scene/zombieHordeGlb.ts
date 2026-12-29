import '@babylonjs/loaders/glTF';
import {
  AnimationGroup,
  AssetContainer,
  CascadedShadowGenerator,
  Color3,
  DynamicTexture,
  GlowLayer,
  Mesh,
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
import { sampleWastelandGroundY } from './wasteland';

export interface ZombieUpdateContext {
  time: number;
  dt: number;
  playerPos: Vector3;
  cameraForward: Vector3;
  flashlightOn: boolean;
  rainWetness?: number;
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
  | 'slumpedDrifter'
  | 'brokenRightArm'
  | 'clutchChest'
  | 'oneArmReach'
  | 'shamblingReach';

interface ZombieLookSpec {
  id: string;
  skinTint: Color3;
  pantsTint: Color3;
  heightScale: number;
  buildScale: number; // kept near-uniform to heightScale so skulls never stretch into ovals
  animSpeedMul: number;
}

// Grounded undead skin tones & dirty survivor fabric shades (zero cartoon tints or primitive block props)
const ZOMBIE_LOOKS: ZombieLookSpec[] = [
  { id: 'ashen_denim', skinTint: Color3.FromHexString('#8b8d7e'), pantsTint: Color3.FromHexString('#364352'), heightScale: 1.02, buildScale: 1.03, animSpeedMul: 0.92 },
  { id: 'sallow_cargo', skinTint: Color3.FromHexString('#988e76'), pantsTint: Color3.FromHexString('#484e3b'), heightScale: 1.06, buildScale: 1.05, animSpeedMul: 0.86 },
  { id: 'mortuary_charcoal', skinTint: Color3.FromHexString('#909599'), pantsTint: Color3.FromHexString('#343638'), heightScale: 0.96, buildScale: 0.95, animSpeedMul: 1.04 },
  { id: 'bruised_khaki', skinTint: Color3.FromHexString('#82776e'), pantsTint: Color3.FromHexString('#6a5f4c'), heightScale: 1.0, buildScale: 1.01, animSpeedMul: 0.95 },
  { id: 'mud_rot_twill', skinTint: Color3.FromHexString('#726b5e'), pantsTint: Color3.FromHexString('#4d3e32'), heightScale: 1.04, buildScale: 1.06, animSpeedMul: 0.84 },
  { id: 'dried_blood_grey', skinTint: Color3.FromHexString('#866e66'), pantsTint: Color3.FromHexString('#5b5c5a'), heightScale: 0.94, buildScale: 0.93, animSpeedMul: 1.08 },
  { id: 'swamp_navy', skinTint: Color3.FromHexString('#7a8274'), pantsTint: Color3.FromHexString('#2e3645'), heightScale: 1.01, buildScale: 1.0, animSpeedMul: 0.9 },
  { id: 'soot_maroon', skinTint: Color3.FromHexString('#66605b'), pantsTint: Color3.FromHexString('#4c3234'), heightScale: 1.07, buildScale: 1.06, animSpeedMul: 0.82 },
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
  inFrontView: boolean;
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

export async function loadGlbZombieHorde(
  scene: Scene,
  csmShadowGenerator?: CascadedShadowGenerator,
  glowLayer?: GlowLayer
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
  const disposables: Array<{ dispose: () => void }> = [];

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

  // Separate PBR material sets per anatomy zone (Skin / Matte Cloth Pants / Wet Dead Eyes / Eyelashes)
  // Fixes the shiny porcelain spec-gloss look of the source GLB while preserving all sculpted veins & wounds.
  const skinMaterials: PBRMaterial[] = [];
  const pantsMaterials: PBRMaterial[] = [];
  let eyeMaterial: PBRMaterial | null = null;
  let lashMaterial: PBRMaterial | null = null;

  const baseMat = container.materials[0];
  if (baseMat && baseMat instanceof PBRMaterial) {
    ZOMBIE_LOOKS.forEach((look) => {
      const skin = baseMat.clone(`glbZombieSkin_${look.id}`);
      if (skin) {
        skin.albedoColor = look.skinTint;
        // Tame the overly bright GLB specular-glossiness map so dead skin reads matte/clammy, never latex
        skin.reflectivityColor = new Color3(0.14, 0.14, 0.14);
        skin.microSurface = 0.36;
        if (skin.bumpTexture) skin.bumpTexture.level = 1.45;
        skin.maxSimultaneousLights = 6;
        skin.clearCoat.isEnabled = true;
        skin.clearCoat.intensity = 0.0;
        skin.clearCoat.roughness = 0.24;
        skin.sheen.isEnabled = true;
        skin.sheen.intensity = 0.22;
        skin.sheen.roughness = 0.65;
        skin.sheen.albedoScaling = true;
        skin.sheen.color = new Color3(0.58, 0.72, 0.84);
        skinMaterials.push(skin);
        disposables.push(skin);
      }

      const pants = baseMat.clone(`glbZombiePants_${look.id}`);
      if (pants) {
        pants.albedoColor = look.pantsTint;
        // Dead-matte dirty cloth trousers with zero plastic specular sheen
        pants.reflectivityColor = new Color3(0.05, 0.05, 0.05);
        pants.microSurface = 0.14;
        if (pants.bumpTexture) pants.bumpTexture.level = 1.05;
        pants.maxSimultaneousLights = 6;
        pants.sheen.isEnabled = true;
        pants.sheen.intensity = 0.16;
        pants.sheen.roughness = 0.85;
        pants.sheen.albedoScaling = true;
        pants.sheen.color = new Color3(0.62, 0.66, 0.7);
        pantsMaterials.push(pants);
        disposables.push(pants);
      }
    });

    eyeMaterial = baseMat.clone('glbZombieEyes');
    if (eyeMaterial) {
      eyeMaterial.albedoColor = new Color3(0.84, 0.82, 0.75);
      eyeMaterial.reflectivityColor = new Color3(0.32, 0.32, 0.32);
      eyeMaterial.microSurface = 0.72;
      eyeMaterial.maxSimultaneousLights = 6;
      disposables.push(eyeMaterial);
    }

    lashMaterial = baseMat.clone('glbZombieLashes');
    if (lashMaterial) {
      lashMaterial.albedoColor = new Color3(0.14, 0.12, 0.11);
      lashMaterial.reflectivityColor = new Color3(0.04, 0.04, 0.04);
      lashMaterial.microSurface = 0.12;
      lashMaterial.maxSimultaneousLights = 6;
      disposables.push(lashMaterial);
    }
  }

  // Soft dark radial contact shadow disc grounding each zombie's feet onto the mud terrain
  const footShadowTex = new DynamicTexture('zombieFootShadowTex', 64, scene, false);
  const fsCtx = footShadowTex.getContext() as CanvasRenderingContext2D;
  const fsGrad = fsCtx.createRadialGradient(32, 32, 4, 32, 32, 30);
  fsGrad.addColorStop(0, 'rgba(5, 5, 5, 0.74)');
  fsGrad.addColorStop(0.55, 'rgba(5, 5, 5, 0.34)');
  fsGrad.addColorStop(1, 'rgba(5, 5, 5, 0)');
  fsCtx.fillStyle = fsGrad;
  fsCtx.fillRect(0, 0, 64, 64);
  footShadowTex.update();
  footShadowTex.hasAlpha = true;

  const footShadowMat = new StandardMaterial('zombieFootShadowMat', scene);
  footShadowMat.diffuseTexture = footShadowTex;
  footShadowMat.opacityTexture = footShadowTex;
  footShadowMat.disableLighting = true;
  footShadowMat.specularColor = Color3.Black();
  disposables.push(footShadowTex, footShadowMat);

  interface SpawnSpec {
    pos: Vector3;
    yaw: number;
    role: GlbRole;
    wanderRadius: number;
  }

  const spawns: SpawnSpec[] = [
    // --- 7 CLOSE FRONT-WINDOW CROSS-WALKERS ---
    { pos: new Vector3(-3.0, 0, 5.15), yaw: 1.35, role: 'crossWalker', wanderRadius: 3.4 },
    { pos: new Vector3(-1.3, 0, 5.05), yaw: -1.42, role: 'crossWalker', wanderRadius: 3.2 },
    { pos: new Vector3(0.45, 0, 5.25), yaw: 1.75, role: 'crossWalker', wanderRadius: 3.5 },
    { pos: new Vector3(2.1, 0, 5.12), yaw: -1.9, role: 'crossWalker', wanderRadius: 3.3 },
    { pos: new Vector3(-2.2, 0, 5.95), yaw: 0.65, role: 'crossWalker', wanderRadius: 3.0 },
    { pos: new Vector3(-0.2, 0, 6.15), yaw: -0.95, role: 'crossWalker', wanderRadius: 3.2 },
    { pos: new Vector3(1.55, 0, 6.05), yaw: 2.35, role: 'crossWalker', wanderRadius: 3.1 },

    // --- 8 MID-GROUND SWARM (around fire barrel, wrecked sedan & streetlamp) ---
    { pos: new Vector3(-3.9, 0, 7.1), yaw: 0.9, role: 'frontSwarm', wanderRadius: 2.8 },
    { pos: new Vector3(-1.8, 0, 7.35), yaw: 2.6, role: 'frontSwarm', wanderRadius: 2.8 },
    { pos: new Vector3(-0.3, 0, 7.65), yaw: -1.2, role: 'frontSwarm', wanderRadius: 2.9 },
    { pos: new Vector3(1.1, 0, 7.7), yaw: 1.1, role: 'frontSwarm', wanderRadius: 2.7 },
    { pos: new Vector3(3.1, 0, 7.45), yaw: -2.5, role: 'frontSwarm', wanderRadius: 2.9 },
    { pos: new Vector3(-2.6, 0, 9.0), yaw: 1.85, role: 'frontSwarm', wanderRadius: 3.0 },
    { pos: new Vector3(0.4, 0, 9.15), yaw: -0.4, role: 'frontSwarm', wanderRadius: 3.1 },
    { pos: new Vector3(2.8, 0, 8.95), yaw: -1.65, role: 'frontSwarm', wanderRadius: 3.1 },

    // --- 4 LEFT & RIGHT FLANK SWARM (passing behind curtained side windows) ---
    { pos: new Vector3(-5.45, 0, -1.8), yaw: 0.25, role: 'flankSwarm', wanderRadius: 2.2 },
    { pos: new Vector3(-5.95, 0, -0.5), yaw: 2.85, role: 'flankSwarm', wanderRadius: 2.4 },
    { pos: new Vector3(5.45, 0, -2.0), yaw: -0.2, role: 'flankSwarm', wanderRadius: 2.2 },
    { pos: new Vector3(5.95, 0, -0.6), yaw: -2.9, role: 'flankSwarm', wanderRadius: 2.4 },

    // --- 3 DISTANT FOG SILHOUETTES ---
    { pos: new Vector3(-3.2, 0, 12.1), yaw: 1.4, role: 'distant', wanderRadius: 3.2 },
    { pos: new Vector3(0.2, 0, 11.8), yaw: -1.6, role: 'distant', wanderRadius: 3.2 },
    { pos: new Vector3(3.4, 0, 12.3), yaw: -0.9, role: 'distant', wanderRadius: 3.2 },
  ];

  const ARM_STYLES: ArmPostureStyle[] = [
    'limpHang',
    'slumpedDrifter',
    'brokenRightArm',
    'limpHang',
    'clutchChest',
    'oneArmReach',
    'limpHang',
    'slumpedDrifter',
    'shamblingReach',
    'brokenRightArm',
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
    const skinIdx = idx % ZOMBIE_LOOKS.length;
    const pantsIdx = (idx * 3 + Math.floor(idx / ZOMBIE_LOOKS.length)) % ZOMBIE_LOOKS.length;
    const look = ZOMBIE_LOOKS[skinIdx];

    const inst = container.instantiateModelsToScene(
      (name) => `${name}_z${idx}`,
      false,
      { doNotInstantiate: true }
    );
    instantiatedEntries.push(inst);

    const wrapper = new TransformNode(`aaaZombie_${idx}_${look.id}`, scene);
    wrapper.parent = root;
    wrapper.position.copyFrom(spec.pos);
    clampOutsideShack(wrapper.position);
    wrapper.position.y = sampleWastelandGroundY(wrapper.position.x, wrapper.position.z);
    wrapper.rotation.y = spec.yaw;

    wrapper.scaling.set(
      normScale * look.buildScale,
      normScale * look.heightScale,
      normScale * look.buildScale
    );

    // Grounded contact shadow disc beneath zombie feet (scales inversely with wrapper so it's always ~0.95m)
    const footShadow = MeshBuilder.CreateGround(
      `zFootShadow_${idx}`,
      { width: 0.96 / (normScale * look.buildScale), height: 0.96 / (normScale * look.buildScale), subdivisions: 1 },
      scene
    );
    footShadow.position.y = 0.016 / (normScale * look.heightScale);
    footShadow.material = footShadowMat;
    footShadow.isPickable = false;
    footShadow.parent = wrapper;
    glowLayer?.addExcludedMesh(footShadow);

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

      rn.getChildMeshes(false).forEach((m) => {
        const isPants = m.name.includes('Bottoms');
        const isLashes = m.name.includes('Eyelashes');
        const isEyes = m.name.includes('default');
        if (isPants && pantsMaterials.length > 0) {
          m.material = pantsMaterials[pantsIdx % pantsMaterials.length];
        } else if (isLashes && lashMaterial) {
          m.material = lashMaterial;
        } else if (isEyes && eyeMaterial) {
          m.material = eyeMaterial;
        } else if (skinMaterials.length > 0) {
          m.material = skinMaterials[skinIdx % skinMaterials.length];
        }
        m.receiveShadows = true;
        // Exclude all 407k skinned zombie vertices from GlowLayer (saves a full skinned scene pass every frame!)
        if (m instanceof Mesh) {
          glowLayer?.addExcludedMesh(m);
        }
        // Only primary torso/pants meshes of close/mid zombies cast CSM shadows (skip eyes, lashes & fog silhouettes)
        if (csmShadowGenerator && spec.role !== 'distant' && !isLashes && !isEyes) {
          csmShadowGenerator.addShadowCaster(m, false);
        }
      });
    });

    // Measure exact world meters per Hips_01 local unit
    let hipsToWorldZ = 0.01728556 * normScale * look.buildScale;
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

    let animGroup: AnimationGroup | null = null;
    const baseAnimSpeed = Math.max(
      0.76,
      Math.min(1.22, (0.9 + rand() * 0.2) * look.animSpeedMul)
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
      headTiltBias: (rand() - 0.5) * 0.36,
      hunchBias: 0.12 + rand() * 0.18,
      twitchTimer: 2.0 + rand() * 5.0,
      twitchBurst: 0,
      twitchSign: rand() > 0.5 ? 1 : -1,
      agitation: 0,
      inFrontView: true,
      enabled: true,
    });
  });

  // Reusable scratch quaternions (zero GC allocations per frame)
  const qTmp = new Quaternion();
  const qDelta = new Quaternion();
  let animTime = 0;

  // Anatomically verified upper-body posture blending (in Mixamo arm bone space:
  // rx≈+1.18 drops arm smoothly along sides; LeftForeArm +Z bends forward, RightForeArm -Z bends forward)
  const afterAnimObs = scene.onAfterAnimationsObservable.add(() => {
    for (let i = 0; i < instances.length; i++) {
      const z = instances[i];
      if (!z.enabled || !z.inFrontView) continue;

      const t = animTime * z.baseAnimSpeed + z.phase;
      const strideSwing = Math.sin(t * 2.05);
      const slowSway = Math.sin(t * 0.85);
      const twitch = z.twitchBurst * z.twitchBurst;

      let lBlend = 0.82;
      let rBlend = 0.82;
      let lArmX = 1.18;
      let lArmY = 0.04;
      let lArmZ = 0.12 + strideSwing * 0.16;
      let lForeX = 0.06;
      let lForeZ = 0.34 + Math.max(0, strideSwing) * 0.14;

      let rArmX = 1.18;
      let rArmY = -0.04;
      let rArmZ = -0.12 - strideSwing * 0.16;
      let rForeX = 0.06;
      let rForeZ = -0.34 - Math.max(0, -strideSwing) * 0.14;

      if (z.armStyle === 'slumpedDrifter') {
        lBlend = 0.72;
        rBlend = 0.74;
        lArmX = 1.08;
        lArmZ = 0.24 + strideSwing * 0.18;
        lForeZ = 0.48;
        rArmX = 1.1;
        rArmZ = -0.22 - strideSwing * 0.18;
        rForeZ = -0.46;
      } else if (z.armStyle === 'brokenRightArm') {
        lBlend = 0.78;
        rBlend = 0.9;
        lArmX = 1.12;
        lArmZ = 0.26 + strideSwing * 0.12;
        lForeZ = 0.52;
        rArmX = 1.24;
        rArmY = 0.22;
        rArmZ = -0.22 - slowSway * 0.08;
        rForeZ = -0.18;
      } else if (z.armStyle === 'clutchChest') {
        lBlend = 0.85;
        rBlend = 0.84;
        lArmX = 0.95;
        lArmY = -0.22;
        lArmZ = 0.52 + slowSway * 0.05;
        lForeX = 0.35;
        lForeZ = 0.95;
        rArmX = 1.2;
        rArmZ = -0.1 - strideSwing * 0.18;
        rForeZ = -0.28;
      } else if (z.armStyle === 'oneArmReach') {
        lBlend = 0.22; // keeps most of native reaching mocap on left arm
        rBlend = 0.84; // right arm hangs heavy at side
        rArmX = 1.22;
        rArmZ = -0.12 - strideSwing * 0.16;
        rForeZ = -0.26;
      } else if (z.armStyle === 'shamblingReach') {
        lBlend = 0.32;
        rBlend = 0.35;
      }

      // When directly caught in player flashlight beam, arms ease slightly upward in agitation
      if (z.agitation > 0.08) {
        lBlend = Math.max(0.18, lBlend - z.agitation * 0.38);
        rBlend = Math.max(0.18, rBlend - z.agitation * 0.32);
      }

      const slerpBone = (
        bone: TransformNode | null,
        rx: number,
        ry: number,
        rz: number,
        weight: number
      ) => {
        if (!bone) return;
        Quaternion.FromEulerAnglesToRef(rx, ry, rz, qTmp);
        if (!bone.rotationQuaternion) bone.rotationQuaternion = qTmp.clone();
        else Quaternion.SlerpToRef(bone.rotationQuaternion, qTmp, weight, bone.rotationQuaternion);
      };
      slerpBone(z.bones.leftArm, lArmX, lArmY, lArmZ, lBlend);
      slerpBone(z.bones.leftForeArm, lForeX, 0, lForeZ, lBlend);
      slerpBone(z.bones.rightArm, rArmX, rArmY, rArmZ, rBlend);
      slerpBone(z.bones.rightForeArm, rForeX, 0, rForeZ, rBlend);

      if (z.bones.spine && z.bones.spine.rotationQuaternion) {
        Quaternion.FromEulerAnglesToRef(
          z.hunchBias + Math.sin(t * 1.35) * 0.04,
          slowSway * 0.06,
          z.headTiltBias * 0.3 + strideSwing * 0.05,
          qDelta
        );
        z.bones.spine.rotationQuaternion.multiplyInPlace(qDelta);
      }

      if (z.bones.head && z.bones.head.rotationQuaternion) {
        Quaternion.FromEulerAnglesToRef(
          0.14 + slowSway * 0.08 + twitch * 0.16,
          Math.cos(t * 0.68) * 0.18,
          z.headTiltBias + slowSway * 0.1 + twitch * 0.28 * z.twitchSign,
          qDelta
        );
        z.bones.head.rotationQuaternion.multiplyInPlace(qDelta);
      }
    }
  });

  const toZombie = new Vector3();
  let lastWetness = -1;

  const update = (ctx: ZombieUpdateContext) => {
    const { time, dt, playerPos, cameraForward, flashlightOn } = ctx;
    animTime = time;

    // Sync rain wetness onto rotting skin (clammy glistening rain sheen vs dry dead-matte flesh)
    const wet = ctx.rainWetness ?? 0;
    if (Math.abs(wet - lastWetness) > 0.02) {
      lastWetness = wet;
      for (let m = 0; m < skinMaterials.length; m++) {
        skinMaterials[m].microSurface = 0.34 + wet * 0.24;
        skinMaterials[m].clearCoat.intensity = wet * 0.44;
      }
    }

    for (let i = 0; i < instances.length; i++) {
      const z = instances[i];
      if (!z.enabled) continue;

      toZombie.set(
        z.wrapper.position.x - playerPos.x,
        1.4 - playerPos.y,
        z.wrapper.position.z - playerPos.z
      );
      const distToPlayer = toZombie.length();
      const inv = 1 / (distToPlayer || 1);
      const viewDot =
        toZombie.x * inv * cameraForward.x +
        toZombie.y * inv * cameraForward.y +
        toZombie.z * inv * cameraForward.z;
      z.inFrontView = distToPlayer < 4.5 || viewDot > -0.25;

      let litByFlashlight = false;
      if (flashlightOn && distToPlayer < 14 && viewDot > 0.88) {
        litByFlashlight = true;
      }

      const targetAgitation = litByFlashlight ? 1.0 : 0;
      z.agitation += (targetAgitation - z.agitation) * Math.min(1, dt * 2.0);

      z.twitchTimer -= dt * (1.0 + z.agitation * 1.4);
      if (z.twitchTimer <= 0) {
        z.twitchBurst = 1.0;
        z.twitchSign = rand() > 0.5 ? 1 : -1;
        z.twitchTimer = 2.4 + rand() * 5.2;
      }
      z.twitchBurst = Math.max(0, z.twitchBurst - dt * 6.0);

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

      // Advance position in lockstep with the extracted Mixamo Hips_01 stride curve and plant feet on terrain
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
              z.wrapper.position.y = sampleWastelandGroundY(
                z.wrapper.position.x,
                z.wrapper.position.z
              );
            }
          }
        }
      }
    }
  };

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
      disposables.forEach((d) => d.dispose());
      container.dispose();
      root.dispose();
    },
  };
}
