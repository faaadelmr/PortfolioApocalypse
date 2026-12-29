import {
  Color3,
  Effect,
  GlowLayer,
  Matrix,
  Mesh,
  Quaternion,
  Scene,
  ShaderMaterial,
  TransformNode,
  Vector2,
  Vector3,
  VertexData,
} from '@babylonjs/core';
import { seededRandom } from './materials';

export interface GrassWindUpdateContext {
  time: number;
  moonIntensity: number;
  rainWetness: number;
  fireIntensity: number;
  streetIntensity: number;
  playerPos: Vector3;
  cameraForward: Vector3;
  flashlightOn: boolean;
}

export interface ProceduralGrassField {
  mesh: Mesh;
  setLowEndMode: (low: boolean) => void;
  update: (ctx: GrassWindUpdateContext) => void;
  dispose: () => void;
}

const GRASS_VERTEX_SHADER = `
precision highp float;

attribute vec3 position;
attribute vec2 uv;
attribute vec4 aGrassData; // x: heightScale, y: phase, z: colorMix, w: stiffness

#include<instancesDeclaration>

uniform mat4 viewProjection;
uniform float uTime;
uniform vec2 uWindDir;
uniform float uWindStrength;

varying vec2 vUv;
varying vec3 vWorldPos;
varying float vColorMix;
varying float vGust;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float valueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

void main(void) {
  #include<instancesVertex>

  vec3 localPos = position;
  localPos.y *= aGrassData.x;

  // World position of the blade root (column 3 of instance matrix)
  vec3 rootWorld = (finalWorld * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  vec4 worldPos = finalWorld * vec4(localPos, 1.0);

  // 2-octave traveling spatial wind field across world XZ
  vec2 flowUv = rootWorld.xz * 0.16 - uWindDir * (uTime * 0.62);
  float n1 = valueNoise(flowUv);
  float n2 = valueNoise(flowUv * 2.15 + vec2(4.3, 2.1) - uWindDir * (uTime * 0.25));
  float gustField = smoothstep(0.16, 0.92, n1 * 0.68 + n2 * 0.32);

  // Secondary cross-turbulence & high-frequency tip flutter
  float phase = aGrassData.y;
  float flutter = sin(uTime * 3.8 + phase + rootWorld.x * 0.9) * 0.075
                + cos(uTime * 2.3 + phase * 1.7 + rootWorld.z * 0.8) * 0.05;

  vec2 perpDir = vec2(-uWindDir.y, uWindDir.x);
  float bendWeight = uv.y * uv.y * aGrassData.w;
  float mainPush = (0.14 + gustField * 0.56) * uWindStrength * aGrassData.x;
  vec2 windOffset = (uWindDir * mainPush + perpDir * (flutter * (0.45 + gustField))) * bendWeight;

  worldPos.xz += windOffset;
  // Preserve approximate blade arc length when bent by strong gusts
  worldPos.y -= length(windOffset) * 0.28 * uv.y;

  vUv = uv;
  vWorldPos = worldPos.xyz;
  vColorMix = aGrassData.z;
  vGust = gustField;

  gl_Position = viewProjection * worldPos;
}
`;

const GRASS_FRAGMENT_SHADER = `
precision highp float;

uniform vec3 uCameraPos;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform float uMoonIntensity;
uniform float uWetness;
uniform vec3 uFirePos;
uniform float uFireIntensity;
uniform vec3 uStreetPos;
uniform float uStreetIntensity;
uniform vec3 uFlashPos;
uniform vec3 uFlashDir;
uniform float uFlashOn;

varying vec2 vUv;
varying vec3 vWorldPos;
varying float vColorMix;
varying float vGust;

void main(void) {
  // Post-apocalypse dry olive / dead straw palette with root AO & rain-wet darkening
  vec3 rootCol = vec3(0.055, 0.062, 0.042);
  vec3 oliveMid = vec3(0.175, 0.21, 0.115);
  vec3 dryStraw = vec3(0.32, 0.275, 0.155);
  vec3 tipTint = mix(oliveMid, dryStraw, vColorMix);
  vec3 albedo = mix(rootCol, tipTint, smoothstep(0.0, 0.92, vUv.y));
  // Wet grass looks richer and darker in albedo while catching brighter wet specular sheen
  albedo *= mix(1.0, 0.72, uWetness);

  // Subtle ambient + dynamic moonlight (flashes with lightning!) + wet grazing sheen on tips
  float ao = mix(0.28, 1.0, smoothstep(0.0, 0.72, vUv.y));
  vec3 moonDir = normalize(vec3(-0.35, 0.58, 0.74));
  float moonScale = uMoonIntensity / 1.45;
  float moonWrap = 0.42 + 0.58 * clamp(vUv.y * 0.85 + vGust * 0.28, 0.0, 1.0);
  vec3 lighting = vec3(0.11, 0.145, 0.175) * ao
                + vec3(0.24, 0.31, 0.40) * moonWrap * moonScale * ao * (0.85 + 0.25 * moonDir.y);

  // Warm flickering fire barrel light + backlit blade translucency
  vec3 viewDir = normalize(uCameraPos - vWorldPos);
  vec3 toFire = uFirePos - vWorldPos;
  float fireDist = length(toFire);
  vec3 fireDir = toFire / max(fireDist, 0.001);
  float fireAtten = 1.0 / (1.0 + 0.11 * fireDist * fireDist);
  float fireBacklit = pow(clamp(dot(viewDir, -fireDir), 0.0, 1.0), 2.5) * vUv.y;
  lighting += vec3(1.0, 0.44, 0.13) * (fireAtten * uFireIntensity * 0.065) * (0.45 + 0.55 * vUv.y + fireBacklit * 0.95);

  // Wet raindrop specular glint along upper bent blades
  float wetSheen = uWetness * pow(vUv.y, 1.6) * (0.25 + 0.75 * vGust);
  lighting += vec3(0.28, 0.36, 0.44) * wetSheen * moonScale;

  // Flickering broken streetlamp sodium pool
  vec3 toStreet = uStreetPos - vWorldPos;
  float streetDist = length(toStreet);
  float streetAtten = 1.0 / (1.0 + 0.06 * streetDist * streetDist);
  lighting += vec3(1.0, 0.68, 0.34) * (streetAtten * uStreetIntensity * 0.035) * (0.4 + 0.6 * vUv.y);

  // Player flashlight cone when toggled on (key F)
  if (uFlashOn > 0.5) {
    vec3 fromCam = vWorldPos - uFlashPos;
    float camDist = length(fromCam);
    vec3 rayDir = fromCam / max(camDist, 0.001);
    float spotDot = dot(rayDir, normalize(uFlashDir));
    float cone = smoothstep(0.76, 0.95, spotDot);
    float distFade = 1.0 / (1.0 + 0.025 * camDist * camDist);
    lighting += vec3(0.98, 0.95, 0.86) * (cone * distFade * 1.45) * (0.5 + 0.5 * vUv.y);
  }

  vec3 color = albedo * lighting;

  // Match scene FOGMODE_EXP2 atmospheric mist
  float viewDist = length(vWorldPos - uCameraPos);
  float fogFactor = clamp(exp(-pow(viewDist * uFogDensity, 2.0)), 0.0, 1.0);
  color = mix(uFogColor, color, fogFactor);

  gl_FragColor = vec4(color, 1.0);
}
`;

function createGrassBladeMesh(scene: Scene): Mesh {
  // 3-segment tapered curved blade (7 vertices, 5 triangles) for smooth GPU bending
  const positions = [
    -0.028, 0.0, 0.0,
     0.028, 0.0, 0.0,
    -0.022, 0.15, 0.015,
     0.022, 0.15, 0.015,
    -0.013, 0.31, 0.048,
     0.013, 0.31, 0.048,
     0.0,   0.46, 0.095,
  ];
  const uvs = [
    0.0, 0.0,
    1.0, 0.0,
    0.0, 0.34,
    1.0, 0.34,
    0.0, 0.68,
    1.0, 0.68,
    0.5, 1.0,
  ];
  const indices = [
    0, 1, 2, 1, 3, 2,
    2, 3, 4, 3, 5, 4,
    4, 5, 6,
  ];

  const mesh = new Mesh('wastelandProceduralGrass', scene);
  const vd = new VertexData();
  vd.positions = positions;
  vd.uvs = uvs;
  vd.indices = indices;
  vd.applyToMesh(mesh);
  return mesh;
}

export function createProceduralGrassField(
  scene: Scene,
  parent: TransformNode,
  sampleGroundY: (x: number, z: number) => number,
  firePosition: Vector3,
  streetLightPos: Vector3,
  glowLayer?: GlowLayer
): ProceduralGrassField {
  if (!Effect.ShadersStore['grassFieldVertexShader']) {
    Effect.ShadersStore['grassFieldVertexShader'] = GRASS_VERTEX_SHADER;
    Effect.ShadersStore['grassFieldFragmentShader'] = GRASS_FRAGMENT_SHADER;
  }

  const grassMat = new ShaderMaterial(
    'proceduralGrassWindMat',
    scene,
    { vertex: 'grassField', fragment: 'grassField' },
    {
      attributes: ['position', 'uv', 'world0', 'world1', 'world2', 'world3', 'aGrassData'],
      uniforms: [
        'world',
        'viewProjection',
        'uTime',
        'uWindDir',
        'uWindStrength',
        'uCameraPos',
        'uFogColor',
        'uFogDensity',
        'uMoonIntensity',
        'uWetness',
        'uFirePos',
        'uFireIntensity',
        'uStreetPos',
        'uStreetIntensity',
        'uFlashPos',
        'uFlashDir',
        'uFlashOn',
      ],
      needAlphaBlending: false,
    }
  );
  grassMat.backFaceCulling = false;

  // Prevailing wind blowing right-to-left across yard (matching ash, smoke & ground mist)
  grassMat.setVector2('uWindDir', new Vector2(-0.88, -0.47).normalize());
  grassMat.setFloat('uWindStrength', 1.0);
  grassMat.setFloat('uTime', 0);
  grassMat.setColor3('uFogColor', scene.fogColor ?? new Color3(0.058, 0.072, 0.082));
  grassMat.setFloat('uFogDensity', scene.fogDensity || 0.044);
  grassMat.setFloat('uMoonIntensity', 1.45);
  grassMat.setFloat('uWetness', 0.85);
  grassMat.setVector3('uFirePos', firePosition.add(new Vector3(0, 0.55, 0)));
  grassMat.setFloat('uFireIntensity', 38.0);
  grassMat.setVector3('uStreetPos', streetLightPos.clone());
  grassMat.setFloat('uStreetIntensity', 22.0);
  grassMat.setVector3('uFlashPos', Vector3.Zero());
  grassMat.setVector3('uFlashDir', Vector3.Forward());
  grassMat.setFloat('uFlashOn', 0);

  const mesh = createGrassBladeMesh(scene);
  mesh.material = grassMat;
  mesh.parent = parent;
  mesh.isPickable = false;
  mesh.receiveShadows = false;
  glowLayer?.addExcludedMesh(mesh);

  const rand = seededRandom(314159);
  const FULL_COUNT = 4400;
  const LOW_COUNT = 2000;

  const isValidGrassSpot = (x: number, z: number): boolean => {
    // Keep completely outside the shack floor footprint
    if (x > -4.6 && x < 4.6 && z > -4.35 && z < 4.48) return false;
    // Charred scorched earth clearing around burning oil barrel
    if (Math.hypot(x - firePosition.x, z - firePosition.z) < 1.15) return false;
    // Clear directly beneath wrecked car chassis
    if (Math.hypot(x - -4.3, z - 9.6) < 1.55) return false;
    return true;
  };

  // Generate clumped wild grass tufts distributed evenly across front & both side window yards
  interface BladeSpec {
    x: number;
    y: number;
    z: number;
    yaw: number;
    pitch: number;
    width: number;
    height: number;
    phase: number;
    colorMix: number;
    stiffness: number;
  }

  const blades: BladeSpec[] = [];
  let guard = 0;

  while (blades.length < FULL_COUNT && guard < FULL_COUNT * 4) {
    guard++;
    const rZone = rand();
    let cx = 0;
    let cz = 0;
    let tallBonus = 1.0;

    if (rZone < 0.62) {
      // Main front yard framed by the barricaded window (z = 4.6..19.5)
      cx = (rand() - 0.5) * 24.0;
      cz = 4.55 + Math.pow(rand(), 1.15) * 15.5;
      // Slightly taller weeds along perimeter fence & wrecked car
      if (cz > 10.5 || Math.abs(cx) > 6.5) tallBonus = 1.25;
    } else if (rZone < 0.81) {
      // Left curtained window exterior
      cx = -4.65 - rand() * 7.2;
      cz = -4.2 + rand() * 9.0;
    } else {
      // Right curtained window exterior
      cx = 4.65 + rand() * 7.2;
      cz = -4.2 + rand() * 9.0;
    }

    if (!isValidGrassSpot(cx, cz)) continue;

    // Clump 3-6 blades into one natural wild tuft
    const tuftCount = 3 + Math.floor(rand() * 4);
    const tuftColor = rand();
    const tuftHeight = (0.65 + rand() * 0.9) * tallBonus;

    for (let b = 0; b < tuftCount && blades.length < FULL_COUNT; b++) {
      const ang = rand() * Math.PI * 2;
      const rad = rand() * 0.22;
      const bx = cx + Math.cos(ang) * rad;
      const bz = cz + Math.sin(ang) * rad;
      if (!isValidGrassSpot(bx, bz)) continue;

      blades.push({
        x: bx,
        y: sampleGroundY(bx, bz) - 0.02,
        z: bz,
        yaw: rand() * Math.PI * 2,
        pitch: (rand() - 0.5) * 0.22,
        width: 0.88 + rand() * 0.58,
        height: tuftHeight * (0.78 + rand() * 0.42),
        phase: rand() * Math.PI * 2,
        colorMix: Math.min(1, Math.max(0, tuftColor + (rand() - 0.5) * 0.28)),
        stiffness: 0.75 + rand() * 0.5,
      });
    }
  }

  // Fisher-Yates shuffle so reducing thinInstanceCount in low-end mode keeps uniform yard coverage
  for (let i = blades.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = blades[i];
    blades[i] = blades[j];
    blades[j] = tmp;
  }

  const count = blades.length;
  const matrices = new Float32Array(count * 16);
  const grassData = new Float32Array(count * 4);
  const m = new Matrix();
  const q = new Quaternion();
  const scale = new Vector3();
  const pos = new Vector3();

  for (let i = 0; i < count; i++) {
    const b = blades[i];
    scale.set(b.width, 1.0, b.width);
    Quaternion.FromEulerAnglesToRef(b.pitch, b.yaw, 0, q);
    pos.set(b.x, b.y, b.z);
    Matrix.ComposeToRef(scale, q, pos, m);
    m.copyToArray(matrices, i * 16);

    grassData[i * 4] = b.height;
    grassData[i * 4 + 1] = b.phase;
    grassData[i * 4 + 2] = b.colorMix;
    grassData[i * 4 + 3] = b.stiffness;
  }

  mesh.thinInstanceSetBuffer('matrix', matrices, 16, true);
  mesh.thinInstanceSetBuffer('aGrassData', grassData, 4, true);
  mesh.thinInstanceRefreshBoundingInfo(true);
  mesh.computeWorldMatrix(true);
  mesh.freezeWorldMatrix();

  const update = (ctx: GrassWindUpdateContext) => {
    // Organic slow storm-gust swell in wind strength
    const stormSwell =
      0.88 + Math.sin(ctx.time * 0.42) * 0.24 + Math.sin(ctx.time * 1.13) * 0.12;
    grassMat.setFloat('uTime', ctx.time);
    grassMat.setFloat('uWindStrength', stormSwell);
    grassMat.setVector3('uCameraPos', ctx.playerPos);
    grassMat.setColor3('uFogColor', scene.fogColor);
    grassMat.setFloat('uMoonIntensity', ctx.moonIntensity);
    grassMat.setFloat('uWetness', ctx.rainWetness);
    grassMat.setFloat('uFireIntensity', ctx.fireIntensity);
    grassMat.setFloat('uStreetIntensity', ctx.streetIntensity);
    grassMat.setVector3('uFlashPos', ctx.playerPos);
    grassMat.setVector3('uFlashDir', ctx.cameraForward);
    grassMat.setFloat('uFlashOn', ctx.flashlightOn ? 1.0 : 0.0);
  };

  const setLowEndMode = (low: boolean) => {
    mesh.thinInstanceCount = Math.min(count, low ? LOW_COUNT : count);
  };

  return {
    mesh,
    setLowEndMode,
    update,
    dispose: () => {
      mesh.dispose();
      grassMat.dispose();
    },
  };
}
