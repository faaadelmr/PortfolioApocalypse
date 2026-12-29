import {
  Color3,
  DynamicTexture,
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
import { GrassWindUpdateContext } from './grassField';

export interface TranslucentFoliageField {
  mesh: Mesh;
  setLowEndMode: (low: boolean) => void;
  update: (ctx: GrassWindUpdateContext) => void;
  dispose: () => void;
}

const LEAF_VERTEX_SHADER = `
precision highp float;

attribute vec3 position;
attribute vec3 normal;
attribute vec2 uv;
attribute vec4 aLeafData; // x: scale, y: phase, z: tintMix, w: flutterAmt

#include<instancesDeclaration>

uniform mat4 viewProjection;
uniform float uTime;
uniform vec2 uWindDir;
uniform float uWindStrength;

varying vec2 vUv;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying float vTintMix;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float valueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

void main(void) {
  #include<instancesVertex>

  vec3 localPos = position * aLeafData.x;
  vec3 rootWorld = (finalWorld * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  vec4 worldPos = finalWorld * vec4(localPos, 1.0);

  // Synced with ground grass spatial wind field + higher-frequency canopy rustle
  vec2 flowUv = rootWorld.xz * 0.14 - uWindDir * (uTime * 0.62);
  float gust = smoothstep(0.15, 0.92, valueNoise(flowUv) * 0.7 + valueNoise(flowUv * 2.1 + 3.1) * 0.3);

  float edgeMask = length(uv - vec2(0.5, 0.15));
  float phase = aLeafData.y;
  float flutter = sin(uTime * 4.8 + phase + worldPos.x * 2.1) * 0.055
                + cos(uTime * 3.1 + phase * 1.4 + worldPos.z * 1.8) * 0.04;

  vec2 perpDir = vec2(-uWindDir.y, uWindDir.x);
  vec2 sway = (uWindDir * (0.06 + gust * 0.24) * uWindStrength + perpDir * flutter) * edgeMask * aLeafData.w;
  worldPos.xz += sway;
  worldPos.y += sin(uTime * 3.6 + phase) * 0.025 * edgeMask * aLeafData.w;

  vUv = uv;
  vWorldPos = worldPos.xyz;
  vWorldNormal = normalize(mat3(finalWorld) * normal);
  vTintMix = aLeafData.z;

  gl_Position = viewProjection * worldPos;
}
`;

const LEAF_FRAGMENT_SHADER = `
precision highp float;

uniform sampler2D uLeafTex;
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
varying vec3 vWorldNormal;
varying float vTintMix;

// Physically-inspired backlit subsurface translucency for thin foliage
float calcTranslucency(vec3 viewDir, vec3 lightDir, vec3 nrm, float thickness) {
  vec3 transDir = normalize(lightDir + nrm * 0.32);
  float backDot = pow(clamp(dot(viewDir, -transDir), 0.0, 1.0), 3.0);
  float wrap = clamp(dot(-nrm, lightDir) * 0.5 + 0.5, 0.0, 1.0) * 0.35;
  return (backDot * 1.15 + wrap) * thickness;
}

void main(void) {
  vec4 tex = texture2D(uLeafTex, vUv);
  if (tex.a < 0.42) discard;

  // R = leaf luminance, G = thin-tissue translucency mask (dark veins block light, thin blades glow!)
  float leafShade = tex.r;
  float thickness = tex.g;

  // Weathered apocalypse olive-moss -> dry autumn amber leaf palette (darker & glossy when rain-soaked)
  vec3 oliveLeaf = vec3(0.16, 0.22, 0.11);
  vec3 amberLeaf = vec3(0.36, 0.23, 0.10);
  vec3 albedo = mix(oliveLeaf, amberLeaf, vTintMix) * (0.65 + 0.55 * leafShade) * mix(1.0, 0.78, uWetness);
  vec3 sssTint = mix(vec3(0.42, 0.56, 0.18), vec3(0.76, 0.42, 0.14), vTintMix);

  vec3 viewDir = normalize(uCameraPos - vWorldPos);
  vec3 nrm = normalize(vWorldNormal);
  if (!gl_FrontFacing) nrm = -nrm;

  // 1. Ambient + Dynamic Moonlight (synced to lightning!) + Wet Specular & Fresnel edge rim
  vec3 moonDir = normalize(vec3(-0.35, 0.58, 0.74));
  float moonScale = uMoonIntensity / 1.45;
  float moonDiff = clamp(dot(nrm, moonDir) * 0.55 + 0.45, 0.0, 1.0);
  float moonSss = calcTranslucency(viewDir, moonDir, nrm, thickness);
  float rim = pow(1.0 - clamp(abs(dot(nrm, viewDir)), 0.0, 1.0), 2.8);
  vec3 halfVec = normalize(moonDir + viewDir);
  float wetSpec = pow(max(dot(nrm, halfVec), 0.0), 28.0) * uWetness * moonScale;
  vec3 color = albedo * (vec3(0.10, 0.13, 0.16) + vec3(0.28, 0.36, 0.46) * moonDiff * moonScale);
  color += sssTint * vec3(0.32, 0.48, 0.62) * moonSss * 0.48 * moonScale;
  color += vec3(0.46, 0.64, 0.80) * (rim * (0.28 + 0.35 * moonDiff) + wetSpec * 0.45) * moonScale;

  // 2. Burning barrel warm backlit subsurface glow
  vec3 toFire = uFirePos - vWorldPos;
  float fireDist = length(toFire);
  vec3 fireDir = toFire / max(fireDist, 0.001);
  float fireAtten = 1.0 / (1.0 + 0.09 * fireDist * fireDist);
  float fireDiff = clamp(dot(nrm, fireDir) * 0.6 + 0.4, 0.0, 1.0);
  float fireSss = calcTranslucency(viewDir, fireDir, nrm, thickness);
  vec3 fireCol = vec3(1.0, 0.46, 0.14) * (fireAtten * uFireIntensity * 0.07);
  color += albedo * fireCol * fireDiff + sssTint * fireCol * fireSss * 1.45;

  // 3. Flickering streetlamp translucent halo
  vec3 toStreet = uStreetPos - vWorldPos;
  float streetDist = length(toStreet);
  vec3 streetDir = toStreet / max(streetDist, 0.001);
  float streetAtten = 1.0 / (1.0 + 0.055 * streetDist * streetDist);
  float streetSss = calcTranslucency(viewDir, streetDir, nrm, thickness);
  vec3 streetCol = vec3(1.0, 0.68, 0.34) * (streetAtten * uStreetIntensity * 0.04);
  color += albedo * streetCol * 0.65 + sssTint * streetCol * streetSss * 0.95;

  // 4. Player flashlight beam (lights front & shines through thin leaf edges)
  if (uFlashOn > 0.5) {
    vec3 fromCam = vWorldPos - uFlashPos;
    float camDist = length(fromCam);
    vec3 rayDir = fromCam / max(camDist, 0.001);
    float cone = smoothstep(0.76, 0.95, dot(rayDir, normalize(uFlashDir)));
    float distFade = 1.0 / (1.0 + 0.022 * camDist * camDist);
    vec3 flashCol = vec3(0.98, 0.95, 0.86) * (cone * distFade * 1.35);
    color += (albedo * 0.85 + sssTint * thickness * 0.55) * flashCol;
  }

  // Match scene FOGMODE_EXP2
  float viewDist = length(vWorldPos - uCameraPos);
  float fogFactor = clamp(exp(-pow(viewDist * uFogDensity, 2.0)), 0.0, 1.0);
  color = mix(uFogColor, color, fogFactor);

  gl_FragColor = vec4(color, 1.0);
}
`;

/**
 * Generates a 256x256 procedural multi-leaf twig texture:
 * R = leaf shading, G = subsurface translucency mask (thin tissue bright, veins dark), A = alpha cutout.
 */
function createLeafClusterTexture(scene: Scene): DynamicTexture {
  const size = 256;
  const tex = new DynamicTexture('translucentLeafClusterTex', size, scene, true);
  const ctx = tex.getContext() as CanvasRenderingContext2D;
  ctx.clearRect(0, 0, size, size);

  // Central woody stem (opaque, low translucency in G channel)
  ctx.strokeStyle = 'rgba(72, 28, 30, 1.0)';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(128, 244);
  ctx.quadraticCurveTo(124, 140, 128, 36);
  ctx.stroke();

  const drawLeaf = (cx: number, cy: number, rx: number, ry: number, angle: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);

    // Pointed organic leaf silhouette: bright G in center for strong backlit glow
    const grad = ctx.createRadialGradient(0, -ry * 0.1, 2, 0, 0, Math.max(rx, ry));
    grad.addColorStop(0.0, 'rgba(225, 245, 160, 1.0)');
    grad.addColorStop(0.68, 'rgba(185, 210, 125, 1.0)');
    grad.addColorStop(1.0, 'rgba(120, 130, 70, 1.0)');

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, ry);
    ctx.bezierCurveTo(rx * 1.15, ry * 0.45, rx * 1.05, -ry * 0.45, 0, -ry);
    ctx.bezierCurveTo(-rx * 1.05, -ry * 0.45, -rx * 1.15, ry * 0.45, 0, ry);
    ctx.closePath();
    ctx.fill();

    // Darker central midrib & lateral veins (thicker tissue -> lower G translucency)
    ctx.strokeStyle = 'rgba(78, 52, 40, 0.85)';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(0, ry * 0.9);
    ctx.lineTo(0, -ry * 0.82);
    ctx.stroke();

    ctx.lineWidth = 1.2;
    for (let v = -2; v <= 2; v++) {
      const vy = v * ry * 0.28;
      ctx.beginPath();
      ctx.moveTo(0, vy + 4);
      ctx.lineTo(rx * 0.62, vy - 10);
      ctx.moveTo(0, vy + 4);
      ctx.lineTo(-rx * 0.62, vy - 10);
      ctx.stroke();
    }

    ctx.restore();
  };

  // 9 overlapping leaves forming a rich wild twig cluster
  const specs: Array<[number, number, number, number, number]> = [
    [128, 54, 24, 42, 0.02],
    [82, 84, 23, 40, -0.68],
    [174, 86, 23, 40, 0.65],
    [66, 134, 25, 42, -0.95],
    [190, 136, 25, 42, 0.92],
    [94, 168, 22, 38, -0.52],
    [164, 170, 22, 38, 0.55],
    [76, 206, 20, 34, -0.82],
    [180, 206, 20, 34, 0.8],
  ];
  for (const [cx, cy, rx, ry, ang] of specs) {
    drawLeaf(cx, cy, rx, ry, ang);
  }

  tex.hasAlpha = true;
  tex.update();
  return tex;
}

/**
 * Crossed 2-card slightly arched foliage tuft (8 vertices, 4 triangles) so leaf clusters
 * look full and 3D from every viewing angle with zero flat billboard artifacts.
 */
function createCrossedLeafClusterMesh(scene: Scene): Mesh {
  const positions = [
    // Card A (XY plane, gentle arch)
    -0.5, 0.0,  0.04,
     0.5, 0.0,  0.04,
     0.5, 1.0, -0.06,
    -0.5, 1.0, -0.06,
    // Card B (crossed 68 deg around Y)
    -0.19, 0.0, -0.46,
     0.19, 0.0,  0.46,
     0.25, 1.0,  0.43,
    -0.25, 1.0, -0.43,
  ];
  const normals = [
    0, 0.25, 0.97,
    0, 0.25, 0.97,
    0, 0.35, 0.94,
    0, 0.35, 0.94,
    0.92, 0.25, -0.3,
    0.92, 0.25, -0.3,
    0.9, 0.35, -0.26,
    0.9, 0.35, -0.26,
  ];
  const uvs = [
    0, 0, 1, 0, 1, 1, 0, 1,
    0, 0, 1, 0, 1, 1, 0, 1,
  ];
  const indices = [0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7];

  const mesh = new Mesh('wastelandTranslucentLeaves', scene);
  const vd = new VertexData();
  vd.positions = positions;
  vd.normals = normals;
  vd.uvs = uvs;
  vd.indices = indices;
  vd.applyToMesh(mesh);
  return mesh;
}

export function createTranslucentFoliage(
  scene: Scene,
  parent: TransformNode,
  treeCoords: Array<[number, number]>,
  fencePositions: Array<[number, number]>,
  sampleGroundY: (x: number, z: number) => number,
  firePosition: Vector3,
  streetLightPos: Vector3,
  glowLayer?: GlowLayer
): TranslucentFoliageField {
  if (!Effect.ShadersStore['translucentLeavesVertexShader']) {
    Effect.ShadersStore['translucentLeavesVertexShader'] = LEAF_VERTEX_SHADER;
    Effect.ShadersStore['translucentLeavesFragmentShader'] = LEAF_FRAGMENT_SHADER;
  }

  const leafTex = createLeafClusterTexture(scene);
  const leafMat = new ShaderMaterial(
    'translucentLeavesMat',
    scene,
    { vertex: 'translucentLeaves', fragment: 'translucentLeaves' },
    {
      attributes: ['position', 'normal', 'uv', 'world0', 'world1', 'world2', 'world3', 'aLeafData'],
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
      samplers: ['uLeafTex'],
      needAlphaBlending: false,
    }
  );
  leafMat.backFaceCulling = false;
  leafMat.setTexture('uLeafTex', leafTex);
  leafMat.setVector2('uWindDir', new Vector2(-0.88, -0.47).normalize());
  leafMat.setFloat('uWindStrength', 1.0);
  leafMat.setFloat('uTime', 0);
  leafMat.setColor3('uFogColor', scene.fogColor ?? new Color3(0.058, 0.072, 0.082));
  leafMat.setFloat('uFogDensity', scene.fogDensity || 0.044);
  leafMat.setFloat('uMoonIntensity', 1.45);
  leafMat.setFloat('uWetness', 0.85);
  leafMat.setVector3('uFirePos', firePosition.add(new Vector3(0, 0.55, 0)));
  leafMat.setFloat('uFireIntensity', 38.0);
  leafMat.setVector3('uStreetPos', streetLightPos.clone());
  leafMat.setFloat('uStreetIntensity', 22.0);
  leafMat.setVector3('uFlashPos', Vector3.Zero());
  leafMat.setVector3('uFlashDir', Vector3.Forward());
  leafMat.setFloat('uFlashOn', 0);

  const mesh = createCrossedLeafClusterMesh(scene);
  mesh.material = leafMat;
  mesh.parent = parent;
  mesh.isPickable = false;
  mesh.receiveShadows = false;
  glowLayer?.addExcludedMesh(mesh);

  const rand = seededRandom(77813);

  interface LeafSpec {
    x: number;
    y: number;
    z: number;
    yaw: number;
    pitch: number;
    roll: number;
    scale: number;
    phase: number;
    tint: number;
    flutter: number;
  }

  const leaves: LeafSpec[] = [];

  // 1. Sparse weathered canopies clinging to the 8 apocalypse trees
  treeCoords.forEach(([tx, tz], idx) => {
    const h = 4.6 + (idx % 3) * 1.25;
    const clustersPerTree = 34;
    for (let c = 0; c < clustersPerTree; c++) {
      const ang = rand() * Math.PI * 2;
      const rad = 0.35 + rand() * 2.15;
      const ly = h * (0.48 + rand() * 0.54);
      leaves.push({
        x: tx + Math.cos(ang) * rad,
        y: ly,
        z: tz + Math.sin(ang) * rad,
        yaw: rand() * Math.PI * 2,
        pitch: (rand() - 0.5) * 0.75,
        roll: (rand() - 0.5) * 0.65,
        scale: 0.72 + rand() * 0.68,
        phase: rand() * Math.PI * 2,
        tint: 0.2 + rand() * 0.8,
        flutter: 0.85 + rand() * 0.5,
      });
    }
  });

  // 2. Wild backlit bushes & creeping vines along fence posts, car & front yard edges
  fencePositions.forEach(([fx, fz]) => {
    const gy = sampleGroundY(fx, fz);
    for (let b = 0; b < 9; b++) {
      const ang = rand() * Math.PI * 2;
      const rad = 0.12 + rand() * 0.75;
      leaves.push({
        x: fx + Math.cos(ang) * rad,
        y: gy + rand() * 1.25,
        z: fz + Math.sin(ang) * rad,
        yaw: rand() * Math.PI * 2,
        pitch: (rand() - 0.5) * 0.55,
        roll: (rand() - 0.5) * 0.45,
        scale: 0.42 + rand() * 0.44,
        phase: rand() * Math.PI * 2,
        tint: rand() * 0.75,
        flutter: 0.65 + rand() * 0.45,
      });
    }
  });

  // 3. Low overgrown shrubs framed clearly outside front & side windows (catches fire & moon SSS!)
  const shrubCenters: Array<[number, number]> = [
    [-3.6, 5.4],
    [3.8, 5.6],
    [-2.4, 8.6],
    [3.5, 8.2],
    [-5.3, 6.9],
    [5.4, 7.2],
    [-5.6, -1.6],
    [-6.2, 0.8],
    [5.6, -1.5],
    [6.1, 0.9],
  ];
  shrubCenters.forEach(([sx, sz]) => {
    const gy = sampleGroundY(sx, sz);
    for (let k = 0; k < 14; k++) {
      const ang = rand() * Math.PI * 2;
      const rad = rand() * 0.72;
      leaves.push({
        x: sx + Math.cos(ang) * rad,
        y: gy + rand() * 0.35,
        z: sz + Math.sin(ang) * rad,
        yaw: rand() * Math.PI * 2,
        pitch: (rand() - 0.5) * 0.45,
        roll: (rand() - 0.5) * 0.4,
        scale: 0.38 + rand() * 0.4,
        phase: rand() * Math.PI * 2,
        tint: rand() * 0.8,
        flutter: 0.7 + rand() * 0.45,
      });
    }
  });

  // Shuffle so low-end instance count reduction keeps balanced tree & shrub coverage
  for (let i = leaves.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = leaves[i];
    leaves[i] = leaves[j];
    leaves[j] = tmp;
  }

  const count = leaves.length;
  const lowCount = Math.round(count * 0.42);
  const matrices = new Float32Array(count * 16);
  const leafData = new Float32Array(count * 4);
  const m = new Matrix();
  const q = new Quaternion();
  const unitScale = Vector3.One();
  const pos = new Vector3();

  for (let i = 0; i < count; i++) {
    const lf = leaves[i];
    Quaternion.FromEulerAnglesToRef(lf.pitch, lf.yaw, lf.roll, q);
    pos.set(lf.x, lf.y, lf.z);
    Matrix.ComposeToRef(unitScale, q, pos, m);
    m.copyToArray(matrices, i * 16);

    leafData[i * 4] = lf.scale;
    leafData[i * 4 + 1] = lf.phase;
    leafData[i * 4 + 2] = lf.tint;
    leafData[i * 4 + 3] = lf.flutter;
  }

  mesh.thinInstanceSetBuffer('matrix', matrices, 16, true);
  mesh.thinInstanceSetBuffer('aLeafData', leafData, 4, true);
  mesh.thinInstanceRefreshBoundingInfo(true);
  mesh.computeWorldMatrix(true);
  mesh.freezeWorldMatrix();

  const update = (ctx: GrassWindUpdateContext) => {
    const stormSwell =
      0.88 + Math.sin(ctx.time * 0.42) * 0.24 + Math.sin(ctx.time * 1.13) * 0.12;
    leafMat.setFloat('uTime', ctx.time);
    leafMat.setFloat('uWindStrength', stormSwell);
    leafMat.setVector3('uCameraPos', ctx.playerPos);
    leafMat.setColor3('uFogColor', scene.fogColor);
    leafMat.setFloat('uMoonIntensity', ctx.moonIntensity);
    leafMat.setFloat('uWetness', ctx.rainWetness);
    leafMat.setFloat('uFireIntensity', ctx.fireIntensity);
    leafMat.setFloat('uStreetIntensity', ctx.streetIntensity);
    leafMat.setVector3('uFlashPos', ctx.playerPos);
    leafMat.setVector3('uFlashDir', ctx.cameraForward);
    leafMat.setFloat('uFlashOn', ctx.flashlightOn ? 1.0 : 0.0);
  };

  const setLowEndMode = (low: boolean) => {
    mesh.thinInstanceCount = Math.min(count, low ? lowCount : count);
  };

  return {
    mesh,
    setLowEndMode,
    update,
    dispose: () => {
      mesh.dispose();
      leafMat.dispose();
      leafTex.dispose();
    },
  };
}
