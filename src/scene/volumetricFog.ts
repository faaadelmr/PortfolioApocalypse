import {
  Color3,
  Effect,
  Engine,
  GlowLayer,
  Mesh,
  MeshBuilder,
  Scene,
  ShaderMaterial,
  TransformNode,
  Vector2,
  Vector3,
} from '@babylonjs/core';

export interface VolumetricFogUpdateContext {
  time: number;
  fireIntensity: number;
  streetIntensity: number;
  rainWetness: number;
  playerPos: Vector3;
  cameraForward: Vector3;
  flashlightOn: boolean;
}

export interface VolumetricFogSystem {
  setLowEndMode: (low: boolean) => void;
  update: (ctx: VolumetricFogUpdateContext) => void;
  dispose: () => void;
}

const VOL_FOG_VERT = `
precision highp float;

attribute vec3 position;
attribute vec3 normal;
attribute vec2 uv;

uniform mat4 world;
uniform mat4 viewProjection;

varying vec2 vUv;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;

void main(void) {
  vec4 wp = world * vec4(position, 1.0);
  vUv = uv;
  vWorldPos = wp.xyz;
  vWorldNormal = normalize(mat3(world) * normal);
  gl_Position = viewProjection * wp;
}
`;

// Outdoor volumetric fog curtains with height-exponential density, wind FBM & multi-light scattering
const VOL_FOG_FRAG = `
precision highp float;

uniform float uTime;
uniform vec2 uWindDir;
uniform float uDensity;
uniform vec3 uCameraPos;
uniform vec3 uFogTint;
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

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.52;
  for (int i = 0; i < 3; i++) {
    v += a * noise(p);
    p = p * 2.04 + vec2(3.7, 1.9);
    a *= 0.5;
  }
  return v;
}

void main(void) {
  // Soft oval edge mask so volumetric sheets never reveal rectangular borders (spec-safe ascending smoothstep)
  float edgeX = smoothstep(0.0, 0.24, vUv.x) * (1.0 - smoothstep(0.76, 1.0, vUv.x));
  float edgeY = smoothstep(0.0, 0.16, vUv.y) * (1.0 - smoothstep(0.28, 1.0, vUv.y));
  float heightFalloff = exp(-max(0.0, vWorldPos.y) * 0.42);

  // Fade out when viewed nearly edge-on to avoid card artifacts
  vec3 viewDir = normalize(uCameraPos - vWorldPos);
  float facing = pow(abs(dot(normalize(vWorldNormal), viewDir)), 0.75);

  // Wind-driven 3-octave FBM rolling volumetric mist
  vec2 drift = vWorldPos.xz * 0.14 + vec2(vWorldPos.y * 0.18, 0.0) - uWindDir * (uTime * 0.26);
  float mist = fbm(drift);
  float wisp = smoothstep(0.24, 0.88, mist);

  float alpha = wisp * edgeX * edgeY * heightFalloff * facing * uDensity;
  if (alpha < 0.004) discard;

  // Base cool moonlit storm fog
  vec3 scatter = uFogTint * 1.15;

  // Warm orange volumetric scatter blooming around the burning oil barrel
  vec3 toFire = uFirePos - vWorldPos;
  float fireDist = length(toFire);
  float fireGlow = 1.0 / (1.0 + 0.095 * fireDist * fireDist);
  scatter += vec3(1.0, 0.46, 0.14) * (fireGlow * uFireIntensity * 0.055);

  // Warm sodium scatter halo around flickering streetlamp
  vec3 toStreet = uStreetPos - vWorldPos;
  float streetDist = length(toStreet);
  float streetGlow = 1.0 / (1.0 + 0.05 * streetDist * streetDist);
  scatter += vec3(1.0, 0.70, 0.36) * (streetGlow * uStreetIntensity * 0.035);

  // Player flashlight volumetric beam scatter through the night mist
  if (uFlashOn > 0.5) {
    vec3 fromCam = vWorldPos - uFlashPos;
    float camDist = length(fromCam);
    vec3 rayDir = fromCam / max(camDist, 0.001);
    float cone = smoothstep(0.80, 0.96, dot(rayDir, normalize(uFlashDir)));
    float distFade = 1.0 / (1.0 + 0.018 * camDist * camDist);
    scatter += vec3(0.96, 0.94, 0.86) * (cone * distFade * 1.1);
    alpha += cone * distFade * wisp * 0.16;
  }

  gl_FragColor = vec4(scatter, clamp(alpha, 0.0, 0.42));
}
`;

// Volumetric moonlight god-ray shafts slanting into the bunker through window gaps
const GOD_RAY_FRAG = `
precision highp float;

uniform float uTime;
uniform vec3 uCameraPos;
uniform vec3 uRayColor;
uniform float uIntensity;

varying vec2 vUv;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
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
  // Cone fade from window opening (vUv.y = 1) down into cabin air (vUv.y = 0) (spec-safe ascending smoothstep)
  float lengthwise = smoothstep(0.0, 0.35, vUv.y) * (1.0 - smoothstep(0.82, 1.0, vUv.y));
  float across = smoothstep(0.0, 0.28, vUv.x) * (1.0 - smoothstep(0.72, 1.0, vUv.x));

  // Subtle barricade plank light-slat modulation + drifting indoor dust wisps
  float slats = 0.65 + 0.35 * sin(vUv.y * 18.0 + vUv.x * 3.0);
  float dust = 0.72 + 0.28 * noise(vec2(vUv.x * 5.0 + uTime * 0.08, vUv.y * 4.0 - uTime * 0.12));

  vec3 viewDir = normalize(uCameraPos - vWorldPos);
  float fresnel = pow(abs(dot(normalize(vWorldNormal), viewDir)), 1.15);

  float alpha = lengthwise * across * slats * dust * fresnel * uIntensity;
  if (alpha < 0.003) discard;

  gl_FragColor = vec4(uRayColor, clamp(alpha, 0.0, 0.24));
}
`;

export function createVolumetricFog(
  scene: Scene,
  parent: TransformNode,
  firePosition: Vector3,
  streetLightPos: Vector3,
  glowLayer?: GlowLayer
): VolumetricFogSystem {
  if (!Effect.ShadersStore['volumetricFogVertexShader']) {
    Effect.ShadersStore['volumetricFogVertexShader'] = VOL_FOG_VERT;
    Effect.ShadersStore['volumetricFogFragmentShader'] = VOL_FOG_FRAG;
    Effect.ShadersStore['volumetricGodRayVertexShader'] = VOL_FOG_VERT;
    Effect.ShadersStore['volumetricGodRayFragmentShader'] = GOD_RAY_FRAG;
  }

  const fogMat = new ShaderMaterial(
    'volumetricFogMat',
    scene,
    { vertex: 'volumetricFog', fragment: 'volumetricFog' },
    {
      attributes: ['position', 'normal', 'uv'],
      uniforms: [
        'world',
        'viewProjection',
        'uTime',
        'uWindDir',
        'uDensity',
        'uCameraPos',
        'uFogTint',
        'uFirePos',
        'uFireIntensity',
        'uStreetPos',
        'uStreetIntensity',
        'uFlashPos',
        'uFlashDir',
        'uFlashOn',
      ],
      needAlphaBlending: true,
    }
  );
  fogMat.backFaceCulling = false;
  fogMat.disableDepthWrite = true;
  fogMat.alphaMode = Engine.ALPHA_COMBINE;
  fogMat.setVector2('uWindDir', new Vector2(-0.88, -0.47).normalize());
  fogMat.setFloat('uDensity', 0.26);
  fogMat.setColor3('uFogTint', new Color3(0.16, 0.22, 0.27));
  fogMat.setVector3('uFirePos', firePosition.add(new Vector3(0, 0.55, 0)));
  fogMat.setFloat('uFireIntensity', 38.0);
  fogMat.setVector3('uStreetPos', streetLightPos.clone());
  fogMat.setFloat('uStreetIntensity', 22.0);
  fogMat.setVector3('uFlashPos', Vector3.Zero());
  fogMat.setVector3('uFlashDir', Vector3.Forward());
  fogMat.setFloat('uFlashOn', 0);

  const rayMat = new ShaderMaterial(
    'volumetricGodRayMat',
    scene,
    { vertex: 'volumetricGodRay', fragment: 'volumetricGodRay' },
    {
      attributes: ['position', 'normal', 'uv'],
      uniforms: ['world', 'viewProjection', 'uTime', 'uCameraPos', 'uRayColor', 'uIntensity'],
      needAlphaBlending: true,
    }
  );
  rayMat.backFaceCulling = false;
  rayMat.disableDepthWrite = true;
  rayMat.alphaMode = Engine.ALPHA_ADD;
  rayMat.setColor3('uRayColor', new Color3(0.46, 0.62, 0.78));
  rayMat.setFloat('uIntensity', 0.14);

  const fogMeshes: Mesh[] = [];
  const rayMeshes: Mesh[] = [];

  // 1. Layered outdoor volumetric fog planes across front yard & both side windows
  const fogSpecs: Array<[string, number, number, number, number, number, number]> = [
    // [name, w, h, x, y, z, rotY]
    ['volFogFront_0', 18, 4.6, 0, 1.9, 6.2, 0.04],
    ['volFogFront_1', 22, 5.4, -0.5, 2.2, 9.6, -0.05],
    ['volFogFront_2', 28, 6.4, 0.5, 2.6, 14.5, 0.03],
    ['volFogFront_3', 34, 7.6, 0, 3.1, 20.5, -0.02],
    ['volFogLeft_0', 12, 4.4, -6.4, 1.8, -0.4, Math.PI / 2],
    ['volFogRight_0', 12, 4.4, 6.4, 1.8, -0.4, -Math.PI / 2],
  ];

  fogSpecs.forEach(([name, w, h, x, y, z, rotY]) => {
    const plane = MeshBuilder.CreatePlane(name, { width: w, height: h }, scene);
    plane.position.set(x, y, z);
    plane.rotation.y = rotY;
    plane.material = fogMat;
    plane.parent = parent;
    plane.isPickable = false;
    plane.computeWorldMatrix(true);
    plane.freezeWorldMatrix();
    glowLayer?.addExcludedMesh(plane);
    fogMeshes.push(plane);
  });

  // 2. Volumetric moonlight god-ray shafts slanting in through front barricaded window
  const raySpecs: Array<[string, number, number, Vector3, Vector3]> = [
    [
      'moonGodRay_0',
      2.35,
      3.4,
      new Vector3(-0.35, 1.38, 1.85),
      new Vector3(0.58, 0.16, 0.05),
    ],
    [
      'moonGodRay_1',
      2.15,
      3.2,
      new Vector3(0.35, 1.32, 1.85),
      new Vector3(0.58, -0.14, -0.05),
    ],
    // Subtle volumetric cone under the exterior flickering streetlamp
    [
      'streetLampVolCone',
      4.4,
      5.6,
      new Vector3(streetLightPos.x, 2.8, streetLightPos.z),
      new Vector3(0, 0.25, 0),
    ],
  ];

  raySpecs.forEach(([name, w, h, pos, rot]) => {
    const shaft = MeshBuilder.CreatePlane(name, { width: w, height: h }, scene);
    shaft.position.copyFrom(pos);
    shaft.rotation.copyFrom(rot);
    shaft.material = rayMat;
    shaft.parent = parent;
    shaft.isPickable = false;
    shaft.computeWorldMatrix(true);
    shaft.freezeWorldMatrix();
    glowLayer?.addExcludedMesh(shaft);
    rayMeshes.push(shaft);
  });

  const update = (ctx: VolumetricFogUpdateContext) => {
    const fogColor = scene.fogColor;
    // Fog gets slightly thicker & moodier during rain, and flashes bright during lightning
    const density = 0.23 + ctx.rainWetness * 0.08;
    fogMat.setFloat('uTime', ctx.time);
    fogMat.setFloat('uDensity', density);
    fogMat.setVector3('uCameraPos', ctx.playerPos);
    fogMat.setColor3(
      'uFogTint',
      new Color3(
        Math.min(1, fogColor.r * 2.4),
        Math.min(1, fogColor.g * 2.5),
        Math.min(1, fogColor.b * 2.6)
      )
    );
    fogMat.setFloat('uFireIntensity', ctx.fireIntensity);
    fogMat.setFloat('uStreetIntensity', ctx.streetIntensity);
    fogMat.setVector3('uFlashPos', ctx.playerPos);
    fogMat.setVector3('uFlashDir', ctx.cameraForward);
    fogMat.setFloat('uFlashOn', ctx.flashlightOn ? 1.0 : 0.0);

    rayMat.setFloat('uTime', ctx.time);
    rayMat.setVector3('uCameraPos', ctx.playerPos);
    rayMat.setFloat('uIntensity', 0.12 + ctx.rainWetness * 0.04);
  };

  const setLowEndMode = (low: boolean) => {
    // On low-end PCs, keep only 2 front mist layers & skip god-ray overdraw
    fogMeshes.forEach((m, i) => m.setEnabled(!low || i < 2));
    rayMeshes.forEach((m) => m.setEnabled(!low));
  };

  return {
    setLowEndMode,
    update,
    dispose: () => {
      fogMeshes.forEach((m) => m.dispose());
      rayMeshes.forEach((m) => m.dispose());
      fogMat.dispose();
      rayMat.dispose();
    },
  };
}
