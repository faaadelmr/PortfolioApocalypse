import {
  CascadedShadowGenerator,
  Color3,
  Color4,
  DynamicTexture,
  Effect,
  Engine,
  GlowLayer,
  Mesh,
  MeshBuilder,
  ParticleSystem,
  PBRMaterial,
  PointLight,
  Scene,
  ShaderMaterial,
  StandardMaterial,
  Texture,
  TransformNode,
  Vector3,
  VertexBuffer,
  VertexData,
} from '@babylonjs/core';
import { applyOrmTexture, bakeHeightToNormal, MaterialLibrary, seededRandom } from './materials';
import { createProceduralGrassField } from './grassField';
import { createTranslucentFoliage } from './foliage';
import { createVolumetricFog } from './volumetricFog';

export interface WastelandUpdateContext {
  time: number;
  dt: number;
  moonIntensity: number;
  fireIntensity: number;
  playerPos: Vector3;
  cameraForward: Vector3;
  flashlightOn: boolean;
}

export interface WastelandResult {
  root: TransformNode;
  firePosition: Vector3;
  setRainEnabled: (enabled: boolean) => void;
  isRainEnabled: () => boolean;
  getRainWetness: () => number;
  setLowEndMode: (low: boolean) => void;
  update: (ctx: WastelandUpdateContext) => void;
  dispose: () => void;
}

export function sampleWastelandGroundY(gx: number, gz: number): number {
  const distFromYard = Math.hypot(gx, gz - 6);
  const hillMask = Math.max(0, Math.min(1, (distFromYard - 12) / 14));
  const bump =
    (Math.sin(gx * 0.18) * Math.cos(gz * 0.16) * 0.85 +
      Math.sin(gx * 0.45 + gz * 0.35) * 0.35) *
    hillMask;
  return bump - 0.07;
}

function createSoftParticleTexture(scene: Scene, name: string): DynamicTexture {
  const size = 64;
  const tex = new DynamicTexture(name, size, scene, false);
  const ctx = tex.getContext() as CanvasRenderingContext2D;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.4, 'rgba(255, 240, 210, 0.65)');
  grad.addColorStop(1, 'rgba(255, 220, 180, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  tex.update();
  tex.hasAlpha = true;
  return tex;
}

function createPetalParticleTexture(scene: Scene): DynamicTexture {
  const size = 64;
  const tex = new DynamicTexture('petalParticleTex', size, scene, false);
  const ctx = tex.getContext() as CanvasRenderingContext2D;
  ctx.clearRect(0, 0, size, size);

  ctx.save();
  ctx.translate(32, 32);
  ctx.rotate(-0.35);

  const grad = ctx.createRadialGradient(-2, -6, 2, 0, 0, 26);
  grad.addColorStop(0, 'rgba(255, 248, 244, 1.0)');
  grad.addColorStop(0.65, 'rgba(236, 204, 198, 0.94)');
  grad.addColorStop(1, 'rgba(175, 130, 124, 0.85)');
  ctx.fillStyle = grad;

  // Curved organic blossom petal silhouette with subtle notch at tip
  ctx.beginPath();
  ctx.moveTo(0, 22);
  ctx.bezierCurveTo(18, 12, 20, -10, 5, -22);
  ctx.quadraticCurveTo(0, -17, -5, -22);
  ctx.bezierCurveTo(-20, -10, -18, 12, 0, 22);
  ctx.closePath();
  ctx.fill();

  // Delicate center vein
  ctx.strokeStyle = 'rgba(165, 118, 112, 0.35)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(0, 18);
  ctx.quadraticCurveTo(1, 0, 0, -15);
  ctx.stroke();

  ctx.restore();
  tex.update();
  tex.hasAlpha = true;
  return tex;
}

function createRainStreakTexture(scene: Scene): DynamicTexture {
  const tex = new DynamicTexture('rainStreakTex', { width: 16, height: 64 }, scene, false);
  const ctx = tex.getContext() as CanvasRenderingContext2D;
  ctx.clearRect(0, 0, 16, 64);

  const grad = ctx.createLinearGradient(8, 0, 8, 64);
  grad.addColorStop(0.0, 'rgba(195, 222, 244, 0.0)');
  grad.addColorStop(0.28, 'rgba(210, 232, 250, 0.65)');
  grad.addColorStop(0.84, 'rgba(232, 245, 255, 0.96)');
  grad.addColorStop(1.0, 'rgba(232, 245, 255, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(5, 1, 6, 62);

  tex.update();
  tex.hasAlpha = true;
  return tex;
}

/**
 * Generates a dramatic 1024x512 360-degree apocalypse storm sky texture:
 * brooding indigo/charcoal clouds, pale moonlight break, and smoldering distant city fire horizon.
 */
function createApocalypseSkyTexture(scene: Scene): DynamicTexture {
  const w = 1024;
  const h = 512;
  const tex = new DynamicTexture('apocSkyTex', { width: w, height: h }, scene, true);
  const ctx = tex.getContext() as CanvasRenderingContext2D;
  const rand = seededRandom(4049);

  // Vertical sky gradient: deep night zenith -> misty slate mid-sky -> smoldering burnt-amber horizon
  const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
  skyGrad.addColorStop(0.0, '#05080d');
  skyGrad.addColorStop(0.32, '#0d151e');
  skyGrad.addColorStop(0.48, '#1a232b');
  skyGrad.addColorStop(0.54, '#36231c'); // distant smoldering city glow
  skyGrad.addColorStop(0.6, '#141210');
  skyGrad.addColorStop(1.0, '#090908');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, w, h);

  // Distant burning city amber glow pockets along horizon
  for (let i = 0; i < 6; i++) {
    const gx = 120 + i * 165 + (rand() - 0.5) * 60;
    const gy = h * 0.52;
    const gr = 90 + rand() * 110;
    const g = ctx.createRadialGradient(gx, gy, 8, gx, gy, gr);
    g.addColorStop(0, 'rgba(210, 88, 32, 0.34)');
    g.addColorStop(0.5, 'rgba(130, 42, 18, 0.16)');
    g.addColorStop(1, 'rgba(60, 20, 12, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(gx - gr, gy - gr, gr * 2, gr * 2);
  }

  // Dramatic dark brooding storm cloud layers
  for (let c = 0; c < 95; c++) {
    const cx = rand() * w;
    const cy = 25 + rand() * (h * 0.48);
    const rx = 55 + rand() * 140;
    const ry = 14 + rand() * 34;
    const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, rx);
    const bright = rand() > 0.72;
    g.addColorStop(
      0,
      bright
        ? `rgba(74, 92, 108, ${0.14 + rand() * 0.14})`
        : `rgba(8, 11, 15, ${0.32 + rand() * 0.38})`
    );
    g.addColorStop(1, 'rgba(8, 11, 15, 0)');
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Faint stars peeking through upper storm gaps
  for (let s = 0; s < 140; s++) {
    const sx = rand() * w;
    const sy = rand() * (h * 0.35);
    ctx.fillStyle = `rgba(210, 228, 240, ${0.15 + rand() * 0.45})`;
    ctx.fillRect(sx, sy, 1.5, 1.5);
  }

  tex.update();
  return tex;
}

function createQuarantineSignTexture(scene: Scene): DynamicTexture {
  const tex = new DynamicTexture('quarantineSignTex', { width: 256, height: 256 }, scene, true);
  const ctx = tex.getContext() as CanvasRenderingContext2D;
  ctx.fillStyle = '#b48a24';
  ctx.fillRect(0, 0, 256, 256);

  // Diagonal hazard border stripes
  ctx.fillStyle = '#181512';
  ctx.fillRect(10, 10, 236, 236);
  ctx.fillStyle = '#b48a24';
  ctx.fillRect(22, 22, 212, 212);

  // Dark hazard triangle
  ctx.strokeStyle = '#191512';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(128, 44);
  ctx.lineTo(196, 150);
  ctx.lineTo(60, 150);
  ctx.closePath();
  ctx.stroke();

  ctx.fillStyle = '#191512';
  ctx.font = 'bold 64px sans-serif';
  ctx.fillText('!', 116, 138);

  ctx.font = 'bold 26px monospace';
  ctx.fillText('ZONA BAHAYA', 40, 194);
  ctx.font = 'bold 18px monospace';
  ctx.fillText('KARANTINA', 76, 220);

  // Rust & blood grime
  const grime = ctx.createRadialGradient(190, 200, 10, 190, 200, 95);
  grime.addColorStop(0, 'rgba(72, 24, 14, 0.72)');
  grime.addColorStop(1, 'rgba(72, 24, 14, 0)');
  ctx.fillStyle = grime;
  ctx.fillRect(0, 0, 256, 256);

  tex.update();
  return tex;
}

function createWeatheredCarTextures(scene: Scene): {
  albedo: DynamicTexture;
  bump: DynamicTexture;
  orm: DynamicTexture;
} {
  const size = 512;
  const albedo = new DynamicTexture('carPaint_albedo', size, scene, true);
  const bump = new DynamicTexture('carPaint_bump', size, scene, true);
  const orm = new DynamicTexture('carPaint_orm', size, scene, true);
  const ctx = albedo.getContext() as CanvasRenderingContext2D;
  const bCtx = bump.getContext() as CanvasRenderingContext2D;
  const oCtx = orm.getContext() as CanvasRenderingContext2D;
  const rand = seededRandom(8841);

  // Faded weathered slate-teal automotive enamel (smooth clear-coated base: rough ~88, metallic ~135)
  const baseGrad = ctx.createLinearGradient(0, 0, 0, size);
  baseGrad.addColorStop(0, '#44585c');
  baseGrad.addColorStop(0.55, '#34454a');
  baseGrad.addColorStop(1, '#263032');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);
  oCtx.fillStyle = 'rgb(245, 92, 138)';
  oCtx.fillRect(0, 0, size, size);

  // Sun-oxidized pale chalky patches on horizontal upper surfaces
  for (let i = 0; i < 45; i++) {
    const x = rand() * size;
    const y = rand() * size * 0.55;
    const r = 18 + rand() * 52;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, 'rgba(128, 140, 136, 0.24)');
    g.addColorStop(1, 'rgba(128, 140, 136, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
    oCtx.fillStyle = 'rgba(235, 195, 40, 0.35)';
    oCtx.beginPath();
    oCtx.arc(x, y, r * 0.85, 0, Math.PI * 2);
    oCtx.fill();
  }

  // Body panel door seams & horizontal chrome/rubber side beltline trim
  for (const sx of [168, 344]) {
    ctx.fillStyle = 'rgba(10, 12, 14, 0.78)';
    ctx.fillRect(sx, 0, 3, size);
    bCtx.fillStyle = '#181818';
    bCtx.fillRect(sx, 0, 4, size);
    oCtx.fillStyle = 'rgb(65, 240, 10)';
    oCtx.fillRect(sx, 0, 5, size);
  }
  ctx.fillStyle = 'rgba(24, 26, 28, 0.72)';
  ctx.fillRect(0, size * 0.56, size, 12);
  bCtx.fillStyle = '#d4d4d4';
  bCtx.fillRect(0, size * 0.56, size, 12);

  // Peeling rust blisters & vertical rainwater rust streaks dripping down body panels
  for (let r = 0; r < 68; r++) {
    const rx = rand() * size;
    const ry = rand() * size;
    const rr = 6 + rand() * 24;
    const rustGrad = ctx.createRadialGradient(rx, ry, 1, rx, ry, rr);
    rustGrad.addColorStop(0, 'rgba(108, 42, 18, 0.86)');
    rustGrad.addColorStop(0.6, 'rgba(84, 34, 16, 0.52)');
    rustGrad.addColorStop(1, 'rgba(84, 34, 16, 0)');
    ctx.fillStyle = rustGrad;
    ctx.fillRect(rx - rr, ry - rr, rr * 2, rr * 2);

    bCtx.fillStyle = 'rgba(52, 52, 52, 0.55)';
    bCtx.beginPath();
    bCtx.arc(rx, ry, rr * 0.55, 0, Math.PI * 2);
    bCtx.fill();

    // Matte rough rust (high G roughness, zero B metallic)
    oCtx.fillStyle = 'rgba(190, 242, 4, 0.82)';
    oCtx.beginPath();
    oCtx.arc(rx, ry, rr * 0.75, 0, Math.PI * 2);
    oCtx.fill();

    // Vertical drip streak
    const dripH = 22 + rand() * 75;
    const dripGrad = ctx.createLinearGradient(rx, ry, rx, ry + dripH);
    dripGrad.addColorStop(0, 'rgba(92, 38, 16, 0.55)');
    dripGrad.addColorStop(1, 'rgba(92, 38, 16, 0)');
    ctx.fillStyle = dripGrad;
    ctx.fillRect(rx - 2, ry, 4, dripH);
  }

  // Deep scratches exposing shiny bare steel + heavy lower mud splatter
  for (let s = 0; s < 26; s++) {
    const sx = rand() * size;
    const sy = rand() * size * 0.82;
    const len = 18 + rand() * 68;
    const ang = (rand() - 0.5) * 0.35;
    ctx.strokeStyle = 'rgba(176, 184, 188, 0.62)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + Math.cos(ang) * len, sy + Math.sin(ang) * len);
    ctx.stroke();

    oCtx.strokeStyle = 'rgb(240, 58, 238)';
    oCtx.lineWidth = 2;
    oCtx.beginPath();
    oCtx.moveTo(sx, sy);
    oCtx.lineTo(sx + Math.cos(ang) * len, sy + Math.sin(ang) * len);
    oCtx.stroke();
  }

  const mudGrad = ctx.createLinearGradient(0, size * 0.68, 0, size);
  mudGrad.addColorStop(0, 'rgba(42, 34, 24, 0)');
  mudGrad.addColorStop(0.55, 'rgba(42, 34, 24, 0.52)');
  mudGrad.addColorStop(1, 'rgba(30, 24, 18, 0.88)');
  ctx.fillStyle = mudGrad;
  ctx.fillRect(0, size * 0.68, size, size * 0.32);
  oCtx.fillStyle = 'rgba(170, 246, 0, 0.8)';
  oCtx.fillRect(0, size * 0.74, size, size * 0.26);

  albedo.update();
  bakeHeightToNormal(bump, 2.2);
  orm.update();
  albedo.wrapU = albedo.wrapV = Texture.WRAP_ADDRESSMODE;
  bump.wrapU = bump.wrapV = Texture.WRAP_ADDRESSMODE;
  orm.wrapU = orm.wrapV = Texture.WRAP_ADDRESSMODE;
  return { albedo, bump, orm };
}

function createWeatheredConcreteTextures(scene: Scene): {
  albedo: DynamicTexture;
  bump: DynamicTexture;
  orm: DynamicTexture;
} {
  const size = 256;
  const albedo = new DynamicTexture('concrete_albedo', size, scene, true);
  const bump = new DynamicTexture('concrete_bump', size, scene, true);
  const orm = new DynamicTexture('concrete_orm', size, scene, true);
  const ctx = albedo.getContext() as CanvasRenderingContext2D;
  const bCtx = bump.getContext() as CanvasRenderingContext2D;
  const oCtx = orm.getContext() as CanvasRenderingContext2D;
  const rand = seededRandom(7731);

  ctx.fillStyle = '#5c5a54';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);
  oCtx.fillStyle = 'rgb(235, 232, 6)';
  oCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 650; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 1.5 + rand() * 8;
    const shade = (64 + rand() * 58) | 0;
    ctx.fillStyle = `rgba(${shade}, ${shade - 2}, ${shade - 6}, 0.28)`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    const bv = (60 + rand() * 135) | 0;
    bCtx.fillStyle = `rgba(${bv},${bv},${bv},0.35)`;
    bCtx.fillRect(x, y, 3, 3);
  }
  // Rain grime drips & fractures
  for (let c = 0; c < 14; c++) {
    let cx = rand() * size;
    let cy = rand() * size;
    ctx.strokeStyle = 'rgba(20, 19, 17, 0.58)';
    ctx.lineWidth = 1.5;
    bCtx.strokeStyle = '#181818';
    bCtx.lineWidth = 2;
    ctx.beginPath();
    bCtx.beginPath();
    ctx.moveTo(cx, cy);
    bCtx.moveTo(cx, cy);
    for (let s = 0; s < 5; s++) {
      cx += (rand() - 0.5) * 38;
      cy += rand() * 34;
      ctx.lineTo(cx, cy);
      bCtx.lineTo(cx, cy);
    }
    ctx.stroke();
    bCtx.stroke();
  }
  // Caution bottom stripe stain & moss
  const dirt = ctx.createLinearGradient(0, size * 0.6, 0, size);
  dirt.addColorStop(0, 'rgba(32, 36, 26, 0)');
  dirt.addColorStop(1, 'rgba(24, 28, 20, 0.55)');
  ctx.fillStyle = dirt;
  ctx.fillRect(0, size * 0.6, size, size * 0.4);

  albedo.update();
  bakeHeightToNormal(bump, 2.5);
  orm.update();
  albedo.wrapU = albedo.wrapV = Texture.WRAP_ADDRESSMODE;
  bump.wrapU = bump.wrapV = Texture.WRAP_ADDRESSMODE;
  orm.wrapU = orm.wrapV = Texture.WRAP_ADDRESSMODE;
  return { albedo, bump, orm };
}

function createCarGrilleTexture(scene: Scene): DynamicTexture {
  const tex = new DynamicTexture('carGrilleTex', { width: 256, height: 128 }, scene, true);
  const ctx = tex.getContext() as CanvasRenderingContext2D;
  ctx.fillStyle = '#0c0e10';
  ctx.fillRect(0, 0, 256, 128);
  // Horizontal rusted chrome radiator slats + mesh backing
  ctx.strokeStyle = 'rgba(42, 46, 50, 0.7)';
  ctx.lineWidth = 2;
  for (let x = 8; x < 256; x += 12) {
    ctx.beginPath();
    ctx.moveTo(x, 8);
    ctx.lineTo(x, 120);
    ctx.stroke();
  }
  for (let y = 18; y < 118; y += 22) {
    ctx.fillStyle = '#4c5256';
    ctx.fillRect(6, y, 244, 7);
    ctx.fillStyle = 'rgba(116, 48, 22, 0.52)';
    ctx.fillRect(24, y + 1, 90, 5);
  }
  ctx.strokeStyle = '#6c7278';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 250, 122);
  tex.update();
  return tex;
}

function createRuinedBuildingTexture(scene: Scene): DynamicTexture {
  const tex = new DynamicTexture('ruinedBldgTex', { width: 256, height: 512 }, scene, true);
  const ctx = tex.getContext() as CanvasRenderingContext2D;
  const rand = seededRandom(5150);

  ctx.fillStyle = '#15181c';
  ctx.fillRect(0, 0, 256, 512);

  // Broken hollow skyscraper window grid
  for (let row = 0; row < 14; row++) {
    for (let col = 0; col < 5; col++) {
      const wx = 18 + col * 46;
      const wy = 24 + row * 34;
      const litEmber = rand() > 0.94;
      ctx.fillStyle = litEmber
        ? 'rgba(190, 74, 24, 0.55)'
        : rand() > 0.3
          ? '#07090b'
          : '#1e2329';
      ctx.fillRect(wx, wy, 30, 22);
    }
  }

  tex.update();
  return tex;
}

export function buildWasteland(
  scene: Scene,
  mats: MaterialLibrary,
  glowLayer?: GlowLayer,
  csmShadowGenerator?: CascadedShadowGenerator
): WastelandResult {
  const root = new TransformNode('wastelandRoot', scene);
  const disposables: { dispose: () => void }[] = [];
  const rand = seededRandom(90210);

  // --- 1. 360-DEGREE APOCALYPSE STORM SKY DOME ---
  const skyTex = createApocalypseSkyTexture(scene);
  const skyMat = new StandardMaterial('apocSkyMat', scene);
  skyMat.emissiveTexture = skyTex;
  skyMat.diffuseColor = Color3.Black();
  skyMat.specularColor = Color3.Black();
  skyMat.disableLighting = true;
  skyMat.backFaceCulling = false;
  skyMat.fogEnabled = false;
  disposables.push(skyTex, skyMat);

  const skyDome = MeshBuilder.CreateSphere(
    'apocSkyDome',
    { diameter: 150, segments: 24 },
    scene
  );
  skyDome.material = skyMat;
  skyDome.parent = root;
  glowLayer?.addExcludedMesh(skyDome);

  // --- 2. EERIE MOON + SOFT HALO ---
  const moonMat = new StandardMaterial('apocMoonMat', scene);
  moonMat.emissiveColor = new Color3(0.84, 0.9, 0.95);
  moonMat.diffuseColor = Color3.Black();
  moonMat.disableLighting = true;
  moonMat.fogEnabled = false;
  disposables.push(moonMat);

  const moon = MeshBuilder.CreateDisc('apocMoon', { radius: 2.8, tessellation: 32 }, scene);
  moon.position.set(-16, 18.5, 58);
  moon.billboardMode = 7;
  moon.material = moonMat;
  moon.parent = root;

  // --- 3. UNDULATING APOCALYPSE WASTELAND TERRAIN (flat around shack, rough outside!) ---
  const ground = MeshBuilder.CreateGround(
    'wastelandGroundMesh',
    { width: 120, height: 120, subdivisions: 36, updatable: true },
    scene
  );
  const gPos = ground.getVerticesData(VertexBuffer.PositionKind);
  const gIdx = ground.getIndices();
  if (gPos && gIdx) {
    for (let i = 0; i < gPos.length; i += 3) {
      const gx = gPos[i];
      const gz = gPos[i + 2] + 12;
      gPos[i + 1] = sampleWastelandGroundY(gx, gz) + 0.07;
    }
    const gNorms = new Float32Array(gPos.length);
    VertexData.ComputeNormals(gPos, gIdx, gNorms);
    ground.updateVerticesData(VertexBuffer.PositionKind, gPos);
    ground.updateVerticesData(VertexBuffer.NormalKind, gNorms);
    ground.refreshBoundingInfo();
  }
  ground.position.set(0, -0.07, 12);
  ground.material = mats.wastelandGround;
  ground.receiveShadows = true;
  ground.parent = root;

  // --- 4. DISTANT RUINED CITY SKYLINE (pushed back to z=32..52 with aerial perspective depth!) ---
  const bldgTex = createRuinedBuildingTexture(scene);
  const ruinMat = new StandardMaterial('distantRuinsMat', scene);
  ruinMat.diffuseTexture = bldgTex;
  ruinMat.emissiveTexture = bldgTex;
  ruinMat.emissiveColor = new Color3(0.22, 0.24, 0.28);
  disposables.push(bldgTex, ruinMat);

  const ruins: [number, number, number, number, number, number][] = [
    [-32, 9.5, 42, 8.5, 19, 0.08],
    [-21, 13.0, 48, 7.5, 26, -0.04],
    [-11, 8.5, 44, 6.5, 17, 0.05],
    [1.5, 12.0, 50, 8.0, 24, -0.03],
    [13, 14.5, 47, 9.0, 29, 0.06],
    [25, 9.0, 42, 7.5, 18, -0.07],
    [35, 11.5, 38, 8.0, 23, 0.04],
    [-36, 7.0, 24, 6.5, 14, 0.1],
    [36, 7.5, 26, 6.5, 15, -0.09],
  ];
  ruins.forEach(([x, y, z, w, h, rotY], idx) => {
    const b = MeshBuilder.CreateBox(`distantRuin_${idx}`, { width: w, height: h, depth: 6 }, scene);
    b.position.set(x, y - 0.5, z);
    b.rotation.y = rotY;
    b.material = ruinMat;
    b.parent = root;
    glowLayer?.addExcludedMesh(b);

    // Broken rooftop antenna spire on taller towers
    if (idx % 2 === 1) {
      const spire = MeshBuilder.CreateCylinder(
        `ruinSpire_${idx}`,
        { height: 6.5, diameterTop: 0.08, diameterBottom: 0.25, tessellation: 6 },
        scene
      );
      spire.position.set(x + (idx % 3 - 1) * 1.5, y + h / 2 + 2.6, z);
      spire.rotation.z = 0.08;
      spire.material = mats.darkSteel;
      spire.parent = root;
    }
  });

  // --- 5. SCULPTED MULTI-PART WRECKED SEDAN OUTSIDE FRONT-LEFT WINDOW (with flickering dying headlight!) ---
  const concreteTex = createWeatheredConcreteTextures(scene);
  disposables.push(concreteTex.albedo, concreteTex.bump, concreteTex.orm);
  const concreteMat = new PBRMaterial('concreteBarrierMat', scene);
  concreteMat.albedoColor = Color3.FromHexString('#c8c4bc');
  concreteMat.albedoTexture = concreteTex.albedo;
  concreteMat.bumpTexture = concreteTex.bump;
  concreteMat.bumpTexture.level = 0.85;
  applyOrmTexture(concreteMat, concreteTex.orm, 0.88, 1.0, 1.0);
  concreteMat.maxSimultaneousLights = 6;
  concreteMat.sheen.isEnabled = true;
  concreteMat.sheen.color = Color3.FromHexString('#8aa8c4');
  concreteMat.sheen.intensity = 0.34;
  concreteMat.sheen.roughness = 0.55;
  disposables.push(concreteMat);

  const carTex = createWeatheredCarTextures(scene);
  disposables.push(carTex.albedo, carTex.bump, carTex.orm);
  const carPaintMat = new PBRMaterial('wreckedCarMat', scene);
  carPaintMat.albedoColor = Color3.FromHexString('#d6dcde');
  carPaintMat.albedoTexture = carTex.albedo;
  carPaintMat.bumpTexture = carTex.bump;
  carPaintMat.bumpTexture.level = 0.68;
  applyOrmTexture(carPaintMat, carTex.orm, 0.9, 1.0, 1.0);
  carPaintMat.clearCoat.isEnabled = true;
  carPaintMat.clearCoat.intensity = 0.52;
  carPaintMat.clearCoat.roughness = 0.24;
  carPaintMat.maxSimultaneousLights = 6;
  carPaintMat.sheen.isEnabled = true;
  carPaintMat.sheen.color = Color3.FromHexString('#9ab8d2');
  carPaintMat.sheen.intensity = 0.45;
  carPaintMat.sheen.roughness = 0.38;
  disposables.push(carPaintMat);

  const carGlassMat = new PBRMaterial('wreckedCarGlassMat', scene);
  carGlassMat.albedoColor = Color3.FromHexString('#121c20');
  carGlassMat.roughness = 0.14;
  carGlassMat.metallic = 0.15;
  carGlassMat.alpha = 0.86;
  carGlassMat.clearCoat.isEnabled = true;
  carGlassMat.clearCoat.intensity = 0.92;
  carGlassMat.clearCoat.roughness = 0.1;
  carGlassMat.maxSimultaneousLights = 6;
  disposables.push(carGlassMat);

  const grilleTex = createCarGrilleTexture(scene);
  disposables.push(grilleTex);
  const grilleMat = new PBRMaterial('carGrilleMat', scene);
  grilleMat.albedoTexture = grilleTex;
  grilleMat.roughness = 0.55;
  grilleMat.metallic = 0.65;
  grilleMat.maxSimultaneousLights = 6;
  disposables.push(grilleMat);

  const tailLightMat = new PBRMaterial('carTailLightMat', scene);
  tailLightMat.albedoColor = Color3.FromHexString('#6b1412');
  tailLightMat.emissiveColor = new Color3(0.24, 0.02, 0.01);
  tailLightMat.roughness = 0.22;
  tailLightMat.clearCoat.isEnabled = true;
  tailLightMat.clearCoat.intensity = 0.85;
  disposables.push(tailLightMat);

  const headlightMat = new StandardMaterial('carHeadlightMat', scene);
  headlightMat.emissiveColor = new Color3(1.0, 0.78, 0.36);
  headlightMat.disableLighting = true;
  disposables.push(headlightMat);

  const carRoot = new TransformNode('wreckedCarRoot', scene);
  carRoot.parent = root;
  carRoot.position.set(-4.3, 0, 9.6);
  carRoot.rotation.y = 2.38; // front-right 3/4 angle showcasing grille, popped hood, windshield & wheels
  carRoot.rotation.z = -0.06; // tilted onto flat front-right tire

  // Undercarriage chassis frame & dark wheel-well backing so the sedan looks mechanically solid
  const carUnderbody = MeshBuilder.CreateBox('carUnderbody', { width: 1.56, height: 0.22, depth: 3.92 }, scene);
  carUnderbody.position.set(0, 0.36, 0.0);
  carUnderbody.material = mats.darkSteel;
  carUnderbody.parent = carRoot;

  // Main contoured lower body (mid cabin tub, front fender wings & rear quarter panels)
  const carBodyCenter = MeshBuilder.CreateBox('carBodyCenter', { width: 1.84, height: 0.54, depth: 2.08 }, scene);
  carBodyCenter.position.set(0, 0.66, -0.08);
  carBodyCenter.material = carPaintMat;
  carBodyCenter.parent = carRoot;

  // Sculpted tapered front nose & hood bay
  const carFrontNose = MeshBuilder.CreateBox('carFrontNose', { width: 1.78, height: 0.44, depth: 1.18 }, scene);
  carFrontNose.position.set(0, 0.61, 1.48);
  carFrontNose.rotation.x = 0.05;
  carFrontNose.material = carPaintMat;
  carFrontNose.parent = carRoot;

  // Recessed engine block peeking under popped dented hood
  const carEngineBlock = MeshBuilder.CreateBox('carEngineBlock', { width: 0.92, height: 0.3, depth: 0.85 }, scene);
  carEngineBlock.position.set(0, 0.72, 1.42);
  carEngineBlock.material = mats.darkSteel;
  carEngineBlock.parent = carRoot;

  // Slightly popped, angled hood lid with rusted dent patch
  const carHood = MeshBuilder.CreateBox('carPoppedHood', { width: 1.62, height: 0.045, depth: 1.24 }, scene);
  carHood.position.set(0, 0.93, 1.42);
  carHood.rotation.x = 0.14;
  carHood.material = carPaintMat;
  carHood.parent = carRoot;

  const carHoodRust = MeshBuilder.CreateBox('carHoodRustPatch', { width: 0.95, height: 0.014, depth: 0.72 }, scene);
  carHoodRust.position.set(0.24, 0.025, 0.15);
  carHoodRust.material = mats.corrugatedRust;
  carHoodRust.parent = carHood;

  // Sloped rear trunk deck & subtle rear deck lip
  const carTrunk = MeshBuilder.CreateBox('carTrunkDeck', { width: 1.78, height: 0.48, depth: 0.96 }, scene);
  carTrunk.position.set(0, 0.67, -1.56);
  carTrunk.rotation.x = -0.04;
  carTrunk.material = carPaintMat;
  carTrunk.parent = carRoot;

  // Sculpted upper semicircular wheel-arch fender flares & side door handles
  for (const fx of [-0.93, 0.93]) {
    for (const fz of [-1.28, 1.32]) {
      const archPts: Vector3[] = [];
      for (let s = 0; s <= 10; s++) {
        const a = (s / 10) * Math.PI;
        archPts.push(new Vector3(fx, 0.36 + Math.sin(a) * 0.41, fz + Math.cos(a) * 0.41));
      }
      const arch = MeshBuilder.CreateTube(
        `carWheelArch_${fx}_${fz}`,
        { path: archPts, radius: 0.036, tessellation: 10 },
        scene
      );
      arch.material = mats.rubberBlack;
      arch.parent = carRoot;
    }
    for (const hz of [0.1, -0.78]) {
      const handle = MeshBuilder.CreateBox(`carDoorHandle_${fx}_${hz}`, { width: 0.032, height: 0.028, depth: 0.14 }, scene);
      handle.position.set(fx * 1.0, 0.84, hz);
      handle.material = mats.brushedSteel;
      handle.parent = carRoot;
    }
  }

  // Wrap-around matte-black molded front & rear bumpers + front radiator grille + license plate
  const frontBumper = MeshBuilder.CreateBox('carFrontBumper', { width: 1.88, height: 0.22, depth: 0.22 }, scene);
  frontBumper.position.set(0, 0.38, 2.08);
  frontBumper.material = mats.rubberBlack;
  frontBumper.parent = carRoot;

  const rearBumper = MeshBuilder.CreateBox('carRearBumper', { width: 1.88, height: 0.22, depth: 0.2 }, scene);
  rearBumper.position.set(0, 0.4, -2.06);
  rearBumper.material = mats.rubberBlack;
  rearBumper.parent = carRoot;

  const frontGrille = MeshBuilder.CreateBox('carFrontGrille', { width: 0.88, height: 0.24, depth: 0.06 }, scene);
  frontGrille.position.set(0, 0.62, 2.07);
  frontGrille.material = grilleMat;
  frontGrille.parent = carRoot;

  const plate = MeshBuilder.CreateBox('carLicensePlate', { width: 0.36, height: 0.12, depth: 0.02 }, scene);
  plate.position.set(-0.08, 0.38, 2.2);
  plate.rotation.z = -0.14; // hanging crooked
  plate.material = mats.medkitWhite;
  plate.parent = carRoot;

  // Tapered Sedan Greenhouse: Roof panel + Sloped Windshield & Rear Glass + Angled A/B/C Pillars + Interior Seats
  const carRoof = MeshBuilder.CreateBox('carRoofPanel', { width: 1.46, height: 0.07, depth: 1.46 }, scene);
  carRoof.position.set(0, 1.45, -0.24);
  carRoof.material = carPaintMat;
  carRoof.parent = carRoot;

  // Dim interior silhouette (2 front seat backs + steering wheel visible behind glass)
  for (const sx of [-0.36, 0.36]) {
    const seat = MeshBuilder.CreateBox(`carSeat_${sx}`, { width: 0.44, height: 0.48, depth: 0.14 }, scene);
    seat.position.set(sx, 1.12, -0.2);
    seat.rotation.x = -0.18;
    seat.material = mats.rubberBlack;
    seat.parent = carRoot;
  }

  // Angled A-pillars (front), vertical B-pillars (center) & angled C-pillars (rear)
  for (const px of [-0.74, 0.74]) {
    const pillarA = MeshBuilder.CreateBox(`carPillarA_${px}`, { width: 0.075, height: 0.72, depth: 0.085 }, scene);
    pillarA.position.set(px, 1.18, 0.66);
    pillarA.rotation.x = -0.58;
    pillarA.rotation.z = px > 0 ? 0.16 : -0.16;
    pillarA.material = carPaintMat;
    pillarA.parent = carRoot;

    const pillarB = MeshBuilder.CreateBox(`carPillarB_${px}`, { width: 0.075, height: 0.56, depth: 0.11 }, scene);
    pillarB.position.set(px, 1.19, -0.2);
    pillarB.rotation.z = px > 0 ? 0.16 : -0.16;
    pillarB.material = carPaintMat;
    pillarB.parent = carRoot;

    const pillarC = MeshBuilder.CreateBox(`carPillarC_${px}`, { width: 0.09, height: 0.68, depth: 0.16 }, scene);
    pillarC.position.set(px, 1.18, -1.08);
    pillarC.rotation.x = 0.52;
    pillarC.rotation.z = px > 0 ? 0.16 : -0.16;
    pillarC.material = carPaintMat;
    pillarC.parent = carRoot;

    // Side window panes (driver front left smashed/open, remaining tinted panes intact)
    if (px > 0) {
      const sideGlassF = MeshBuilder.CreateBox(`carSideGlassF_${px}`, { width: 0.025, height: 0.46, depth: 0.72 }, scene);
      sideGlassF.position.set(px * 0.99, 1.18, 0.24);
      sideGlassF.rotation.z = 0.16;
      sideGlassF.material = carGlassMat;
      sideGlassF.parent = carRoot;
    }
    const sideGlassR = MeshBuilder.CreateBox(`carSideGlassR_${px}`, { width: 0.025, height: 0.44, depth: 0.7 }, scene);
    sideGlassR.position.set(px * 0.99, 1.18, -0.62);
    sideGlassR.rotation.z = px > 0 ? 0.16 : -0.16;
    sideGlassR.material = carGlassMat;
    sideGlassR.parent = carRoot;

    // Side wing mirrors on door shoulder
    const mirror = MeshBuilder.CreateBox(`carMirror_${px}`, { width: 0.16, height: 0.1, depth: 0.09 }, scene);
    mirror.position.set(px * 1.32, 0.98, 0.64);
    mirror.rotation.y = px > 0 ? -0.22 : 0.22;
    mirror.material = mats.rubberBlack;
    mirror.parent = carRoot;
  }

  // Sloped front windshield + rear window glass + wiper blades
  const windshield = MeshBuilder.CreateBox('carWindshield', { width: 1.46, height: 0.66, depth: 0.03 }, scene);
  windshield.position.set(0, 1.19, 0.65);
  windshield.rotation.x = -0.58;
  windshield.material = carGlassMat;
  windshield.parent = carRoot;

  for (const wx of [-0.32, 0.26]) {
    const wiper = MeshBuilder.CreateBox(`carWiper_${wx}`, { width: 0.42, height: 0.018, depth: 0.018 }, scene);
    wiper.position.set(wx, 0.96, 0.84);
    wiper.rotation.z = 0.14;
    wiper.material = mats.rubberBlack;
    wiper.parent = carRoot;
  }

  const rearGlass = MeshBuilder.CreateBox('carRearGlass', { width: 1.44, height: 0.62, depth: 0.03 }, scene);
  rearGlass.position.set(0, 1.19, -1.07);
  rearGlass.rotation.x = 0.52;
  rearGlass.material = carGlassMat;
  rearGlass.parent = carRoot;

  // Recessed front headlight housings (left smashed hollow dark bucket, right flickering amber lens!)
  const leftHeadlightSocket = MeshBuilder.CreateBox('carHeadlightBroken', { width: 0.34, height: 0.18, depth: 0.08 }, scene);
  leftHeadlightSocket.position.set(-0.66, 0.65, 2.05);
  leftHeadlightSocket.material = mats.rubberBlack;
  leftHeadlightSocket.parent = carRoot;

  const rightHeadlightBezel = MeshBuilder.CreateBox('carHeadlightBezel', { width: 0.36, height: 0.2, depth: 0.07 }, scene);
  rightHeadlightBezel.position.set(0.66, 0.65, 2.05);
  rightHeadlightBezel.material = mats.brushedSteel;
  rightHeadlightBezel.parent = carRoot;

  const carHeadlightMesh = MeshBuilder.CreateBox('carHeadlight', { width: 0.3, height: 0.14, depth: 0.06 }, scene);
  carHeadlightMesh.position.set(0.66, 0.65, 2.08);
  carHeadlightMesh.material = headlightMat;
  carHeadlightMesh.parent = carRoot;

  // Dual recessed rear ruby taillights + rusted exhaust tailpipe
  for (const tx of [-0.66, 0.66]) {
    const tail = MeshBuilder.CreateBox(`carTailLight_${tx}`, { width: 0.34, height: 0.15, depth: 0.06 }, scene);
    tail.position.set(tx, 0.72, -2.04);
    tail.material = tailLightMat;
    tail.parent = carRoot;
  }
  const tailpipe = MeshBuilder.CreateCylinder('carExhaustPipe', { height: 0.34, diameter: 0.075, tessellation: 14 }, scene);
  tailpipe.position.set(-0.52, 0.24, -2.04);
  tailpipe.rotation.x = Math.PI / 2;
  tailpipe.material = mats.corrugatedRust;
  tailpipe.parent = carRoot;

  // 4 High-Detail Rounded Tires + Recessed 5-Spoke Brushed-Steel Alloy Rims + Center Hubs
  for (const wx of [-0.88, 0.88]) {
    for (const wz of [-1.28, 1.32]) {
      const wheelPivot = new TransformNode(`carWheelPivot_${wx}_${wz}`, scene);
      wheelPivot.parent = carRoot;
      const flatDrop = wx > 0 && wz > 0 ? -0.05 : 0; // front-right flat tire sunk into mud
      wheelPivot.position.set(wx, 0.34 + flatDrop, wz);

      // Wide tread drum + rounded torus sidewall shoulders
      const tireTread = MeshBuilder.CreateCylinder(
        `carTire_${wx}_${wz}`,
        { height: 0.22, diameter: 0.66, tessellation: 24 },
        scene
      );
      tireTread.rotation.z = Math.PI / 2;
      tireTread.material = mats.rubberBlack;
      tireTread.parent = wheelPivot;

      const tireSidewall = MeshBuilder.CreateTorus(
        `carTireWall_${wx}_${wz}`,
        { diameter: 0.52, thickness: 0.15, tessellation: 24 },
        scene
      );
      tireSidewall.rotation.z = Math.PI / 2;
      tireSidewall.position.x = wx > 0 ? 0.045 : -0.045;
      tireSidewall.material = mats.rubberBlack;
      tireSidewall.parent = wheelPivot;

      // Recessed alloy rim barrel + 5 spokes + lug hub
      const rim = MeshBuilder.CreateCylinder(
        `carRim_${wx}_${wz}`,
        { height: 0.25, diameter: 0.38, tessellation: 20 },
        scene
      );
      rim.rotation.z = Math.PI / 2;
      rim.material = mats.brushedSteel;
      rim.parent = wheelPivot;

      const outerSide = wx > 0 ? 0.125 : -0.125;
      for (let sp = 0; sp < 5; sp++) {
        const ang = (sp / 5) * Math.PI * 2;
        const spoke = MeshBuilder.CreateBox(
          `carSpoke_${wx}_${wz}_${sp}`,
          { width: 0.025, height: 0.17, depth: 0.042 },
          scene
        );
        spoke.position.set(outerSide, Math.cos(ang) * 0.095, Math.sin(ang) * 0.095);
        spoke.rotation.x = ang;
        spoke.material = mats.darkSteel;
        spoke.parent = wheelPivot;
      }

      const hubCap = MeshBuilder.CreateCylinder(
        `carHub_${wx}_${wz}`,
        { height: 0.045, diameter: 0.11, tessellation: 14 },
        scene
      );
      hubCap.position.set(outerSide, 0, 0);
      hubCap.rotation.z = Math.PI / 2;
      hubCap.material = mats.brushedSteel;
      hubCap.parent = wheelPivot;
    }
  }

  // --- 6. TILTED BROKEN STREETLAMP & SAGGING POWER LINES (Front-Right Yard) ---
  const lampPostRoot = new TransformNode('brokenStreetlamp', scene);
  lampPostRoot.parent = root;
  lampPostRoot.position.set(4.5, 0, 9.4);
  lampPostRoot.rotation.z = 0.11; // bent from apocalypse impact

  const pole = MeshBuilder.CreateCylinder(
    'streetPole',
    { height: 6.4, diameterTop: 0.14, diameterBottom: 0.24, tessellation: 16 },
    scene
  );
  pole.position.set(0, 3.1, 0);
  pole.material = mats.darkSteel;
  pole.parent = lampPostRoot;

  const poleArm = MeshBuilder.CreateCylinder('streetArm', { height: 1.9, diameter: 0.1, tessellation: 8 }, scene);
  poleArm.position.set(-0.85, 6.05, 0);
  poleArm.rotation.z = Math.PI / 2 - 0.15;
  poleArm.material = mats.darkSteel;
  poleArm.parent = lampPostRoot;

  const streetBulbMat = new StandardMaterial('streetBulbMat', scene);
  streetBulbMat.emissiveColor = new Color3(1.0, 0.7, 0.35);
  streetBulbMat.disableLighting = true;
  disposables.push(streetBulbMat);

  const streetFixture = MeshBuilder.CreateBox('streetFixture', { width: 0.56, height: 0.16, depth: 0.26 }, scene);
  streetFixture.position.set(-1.68, 5.9, 0);
  streetFixture.material = mats.darkSteel;
  streetFixture.parent = lampPostRoot;

  const streetBulb = MeshBuilder.CreateSphere('streetBulb', { diameter: 0.24, segments: 8 }, scene);
  streetBulb.position.set(-1.68, 5.76, 0);
  streetBulb.material = streetBulbMat;
  streetBulb.parent = lampPostRoot;

  const streetLight = new PointLight('flickeringStreetLight', new Vector3(2.3, 5.4, 9.4), scene);
  streetLight.diffuse = new Color3(1.0, 0.68, 0.36);
  streetLight.intensity = 24.0;
  streetLight.range = 18;
  disposables.push(streetLight);

  // Second distant wooden utility pole on left + sagging overhead power wires!
  const utilPoleL = MeshBuilder.CreateCylinder(
    'utilPoleL',
    { height: 7.2, diameterTop: 0.16, diameterBottom: 0.26, tessellation: 8 },
    scene
  );
  utilPoleL.position.set(-6.8, 3.4, 12.2);
  utilPoleL.rotation.z = -0.09;
  utilPoleL.material = mats.deadBark;
  utilPoleL.parent = root;

  const utilCross = MeshBuilder.CreateBox('utilCrossL', { width: 1.9, height: 0.16, depth: 0.16 }, scene);
  utilCross.position.set(-6.5, 6.45, 12.2);
  utilCross.material = mats.deadBark;
  utilCross.parent = root;

  // Sagging power cable bridging between the two poles right across the upper skyline!
  const wirePoints: Vector3[] = [];
  for (let s = 0; s <= 12; s++) {
    const f = s / 12;
    const wx = -6.5 + (3.8 - -6.5) * f;
    const wz = 12.2 + (9.4 - 12.2) * f;
    const sag = Math.sin(f * Math.PI) * 1.15;
    wirePoints.push(new Vector3(wx, 6.4 - f * 0.45 - sag, wz));
  }
  const powerWire = MeshBuilder.CreateTube(
    'overheadPowerWire',
    { path: wirePoints, radius: 0.022, tessellation: 6 },
    scene
  );
  powerWire.material = mats.rubberBlack;
  powerWire.parent = root;

  // --- 7. CONCRETE JERSEY BARRIERS, QUARANTINE SIGN & BROKEN PERIMETER FENCE ---
  const barrierSpecs: [number, number, number][] = [
    [-1.6, 11.4, 0.12],
    [1.2, 11.7, -0.08],
    [4.4, 11.1, -0.35],
    [-6.6, 8.6, 0.55],
  ];
  barrierSpecs.forEach(([bx, bz, rotY], idx) => {
    const bNode = new TransformNode(`jerseyBarrierNode_${idx}`, scene);
    bNode.parent = root;
    bNode.position.set(bx, 0, bz);
    bNode.rotation.y = rotY;

    const foot = MeshBuilder.CreateBox(`jerseyBarrierBase_${idx}`, { width: 2.32, height: 0.32, depth: 0.64 }, scene);
    foot.position.set(0, 0.14, 0);
    foot.material = concreteMat;
    foot.parent = bNode;

    const mid = MeshBuilder.CreateBox(`jerseyBarrierMid_${idx}`, { width: 2.3, height: 0.28, depth: 0.44 }, scene);
    mid.position.set(0, 0.42, 0);
    mid.material = concreteMat;
    mid.parent = bNode;

    const top = MeshBuilder.CreateBox(`jerseyBarrierTop_${idx}`, { width: 2.28, height: 0.36, depth: 0.24 }, scene);
    top.position.set(0, 0.72, 0);
    top.material = concreteMat;
    top.parent = bNode;
  });

  // Tilted Quarantine Warning Sign right beside the roadblock
  const signTex = createQuarantineSignTexture(scene);
  const signMat = new PBRMaterial('quarantineSignMat', scene);
  signMat.albedoTexture = signTex;
  signMat.roughness = 0.65;
  signMat.metallic = 0.25;
  disposables.push(signTex, signMat);

  const signPost = MeshBuilder.CreateCylinder('signPost', { height: 2.1, diameter: 0.07 }, scene);
  signPost.position.set(-0.2, 1.0, 11.2);
  signPost.rotation.z = -0.16;
  signPost.material = mats.darkSteel;
  signPost.parent = root;

  const signBoard = MeshBuilder.CreateBox('quarantineBoard', { width: 0.78, height: 0.78, depth: 0.04 }, scene);
  signBoard.position.set(-0.36, 1.92, 11.2);
  signBoard.rotation.z = -0.16;
  signBoard.rotation.y = 0.2;
  signBoard.material = signMat;
  signBoard.parent = root;

  // Leaning Perimeter Fence Posts & Barbed Wire
  const fencePositions: [number, number][] = [
    [-8.2, 10.6],
    [-5.2, 11.2],
    [-2.4, 12.1],
    [0.8, 12.4],
    [3.9, 11.9],
    [7.2, 10.8],
    [-9.2, 4.0],
    [-9.4, -1.8],
    [9.2, 3.6],
    [9.2, -2.0],
  ];
  fencePositions.forEach(([fx, fz], idx) => {
    const post = MeshBuilder.CreateCylinder(
      `fencePost_${idx}`,
      { height: 1.85, diameterTop: 0.08, diameterBottom: 0.12, tessellation: 7 },
      scene
    );
    post.position.set(fx, 0.85, fz);
    post.rotation.z = ((idx % 3) - 1) * 0.11;
    post.material = mats.deadBark;
    post.parent = root;
  });

  for (let i = 0; i < 5; i++) {
    const p1 = fencePositions[i];
    const p2 = fencePositions[i + 1];
    for (const h of [0.85, 1.38]) {
      const wire = MeshBuilder.CreateTube(
        `fenceWire_${i}_${h}`,
        { path: [new Vector3(p1[0], h, p1[1]), new Vector3(p2[0], h - 0.08, p2[1])], radius: 0.014 },
        scene
      );
      wire.material = mats.darkSteel;
      wire.parent = root;
    }
  }

  // --- 8. GNARLED MULTI-BRANCHED DEAD TREES & SCATTERED RUBBLE ---
  const treeCoords: [number, number][] = [
    [-7.4, 14.5],
    [7.8, 13.4],
    [-11.8, 8.2],
    [11.4, 6.4],
    [-8.6, -4.4],
    [8.4, -4.6],
    [-2.2, 18.8],
    [4.6, 19.2],
  ];
  treeCoords.forEach(([tx, tz], idx) => {
    const treeNode = new TransformNode(`deadTree_${idx}`, scene);
    treeNode.parent = root;
    treeNode.position.set(tx, 0, tz);
    treeNode.rotation.y = idx * 1.15;

    const h = 4.6 + (idx % 3) * 1.25;
    const trunk = MeshBuilder.CreateCylinder(
      `treeTrunk_${idx}`,
      { height: h, diameterTop: 0.12, diameterBottom: 0.44, tessellation: 14 },
      scene
    );
    trunk.position.set(0, h / 2 - 0.1, 0);
    trunk.rotation.z = (idx % 2 === 0 ? 1 : -1) * 0.08;
    trunk.material = mats.deadBark;
    trunk.parent = treeNode;

    for (let b = 0; b < 4; b++) {
      const br = MeshBuilder.CreateCylinder(
        `treeBranch_${idx}_${b}`,
        { height: 2.1, diameterTop: 0.03, diameterBottom: 0.12, tessellation: 10 },
        scene
      );
      br.position.set((b - 1.5) * 0.38, h * (0.52 + b * 0.11), (b % 2 === 0 ? 1 : -1) * 0.28);
      br.rotation.z = (b - 1.5) * 0.72;
      br.rotation.x = b % 2 === 0 ? 0.48 : -0.45;
      br.material = mats.deadBark;
      br.parent = treeNode;
    }
  });

  // Scattered concrete rubble chunks & debris in the yard
  for (let r = 0; r < 14; r++) {
    const rx = (rand() - 0.5) * 14;
    const rz = 5.4 + rand() * 8.5;
    const rock = MeshBuilder.CreatePolyhedron(`rubble_${r}`, { type: 1, size: 0.18 + rand() * 0.24 }, scene);
    rock.position.set(rx, 0.08, rz);
    rock.scaling.y = 0.55;
    rock.rotation.set(rand(), rand(), rand());
    rock.material = concreteMat;
    rock.parent = root;
  }

  // --- 9. BURNING OIL BARREL RIGHT OUTSIDE FRONT WINDOW ---
  const firePosition = new Vector3(1.95, 0.98, 7.25);

  const burnBarrel = MeshBuilder.CreateCylinder(
    'burningBarrel',
    { height: 0.96, diameter: 0.64, tessellation: 24 },
    scene
  );
  burnBarrel.position.set(firePosition.x, 0.42, firePosition.z);
  burnBarrel.material = mats.corrugatedRust;
  burnBarrel.parent = root;
  for (const ry of [-0.45, -0.15, 0.15, 0.45]) {
    const rib = MeshBuilder.CreateTorus(`burnBarrelRib_${ry}`, { diameter: 0.65, thickness: 0.022, tessellation: 24 }, scene);
    rib.position.set(0, ry, 0);
    rib.material = mats.darkSteel;
    rib.parent = burnBarrel;
  }

  const emberPile = MeshBuilder.CreateCylinder(
    'emberPile',
    { height: 0.14, diameter: 0.54, tessellation: 16 },
    scene
  );
  emberPile.position.set(firePosition.x, 0.88, firePosition.z);
  emberPile.material = mats.emberEmissive;
  emberPile.parent = root;

  // Wrecked tipped oil barrel on left
  const extDebris = MeshBuilder.CreateCylinder(
    'wreckedBarrelOut',
    { height: 0.92, diameter: 0.58, tessellation: 24 },
    scene
  );
  extDebris.position.set(-2.9, 0.24, 6.8);
  extDebris.rotation.z = Math.PI / 2 - 0.12;
  extDebris.rotation.y = 0.6;
  extDebris.material = mats.corrugatedRust;
  extDebris.parent = root;
  for (const ry of [-0.43, -0.14, 0.14, 0.43]) {
    const rib = MeshBuilder.CreateTorus(`tippedBarrelRib_${ry}`, { diameter: 0.59, thickness: 0.02, tessellation: 24 }, scene);
    rib.position.set(0, ry, 0);
    rib.material = mats.darkSteel;
    rib.parent = extDebris;
  }

  // --- 10. PARTICLE SYSTEMS (Fire, Smoke, Ash, Rolling Ground Mist, Indoor Dust) ---
  const softTex = createSoftParticleTexture(scene, 'softParticleTex');
  disposables.push(softTex);

  const particleEntries: Array<{ ps: ParticleSystem; baseRate: number }> = [];

  const spawnParticles = (cfg: {
    name: string;
    cap: number;
    emitter: Vector3;
    minBox: Vector3;
    maxBox: Vector3;
    c1: Color4;
    c2: Color4;
    cDead: Color4;
    size: [number, number];
    life: [number, number];
    rate: number;
    blend: number;
    dir1: Vector3;
    dir2: Vector3;
    power: [number, number];
  }) => {
    const ps = new ParticleSystem(cfg.name, cfg.cap, scene);
    ps.particleTexture = softTex;
    ps.emitter = cfg.emitter;
    ps.minEmitBox = cfg.minBox;
    ps.maxEmitBox = cfg.maxBox;
    ps.color1 = cfg.c1;
    ps.color2 = cfg.c2;
    ps.colorDead = cfg.cDead;
    [ps.minSize, ps.maxSize] = cfg.size;
    [ps.minLifeTime, ps.maxLifeTime] = cfg.life;
    ps.emitRate = cfg.rate;
    ps.blendMode = cfg.blend;
    ps.direction1 = cfg.dir1;
    ps.direction2 = cfg.dir2;
    [ps.minEmitPower, ps.maxEmitPower] = cfg.power;
    ps.start();
    disposables.push(ps);
    particleEntries.push({ ps, baseRate: cfg.rate });
  };

  spawnParticles({
    name: 'barrelFirePS',
    cap: 85,
    emitter: firePosition.clone(),
    minBox: new Vector3(-0.18, -0.04, -0.18),
    maxBox: new Vector3(0.18, 0.04, 0.18),
    c1: new Color4(1.0, 0.68, 0.18, 0.95),
    c2: new Color4(0.95, 0.28, 0.05, 0.85),
    cDead: new Color4(0.2, 0.05, 0.02, 0.0),
    size: [0.24, 0.62],
    life: [0.35, 0.85],
    rate: 50,
    blend: ParticleSystem.BLENDMODE_ADD,
    dir1: new Vector3(-0.18, 1.3, -0.18),
    dir2: new Vector3(0.25, 2.2, 0.2),
    power: [0.45, 1.0],
  });

  spawnParticles({
    name: 'barrelSmokePS',
    cap: 45,
    emitter: firePosition.add(new Vector3(0, 0.45, 0)),
    minBox: new Vector3(-0.2, 0, -0.2),
    maxBox: new Vector3(0.2, 0.2, 0.2),
    c1: new Color4(0.2, 0.17, 0.16, 0.32),
    c2: new Color4(0.12, 0.12, 0.13, 0.2),
    cDead: new Color4(0.06, 0.06, 0.07, 0.0),
    size: [0.55, 1.75],
    life: [1.8, 3.2],
    rate: 12,
    blend: ParticleSystem.BLENDMODE_STANDARD,
    dir1: new Vector3(-0.6, 1.1, -0.2),
    dir2: new Vector3(-0.1, 1.8, 0.3),
    power: [0.5, 0.9],
  });

  spawnParticles({
    name: 'groundMistPS',
    cap: 65,
    emitter: new Vector3(0, 0.45, 8.2),
    minBox: new Vector3(-9, -0.2, -3.5),
    maxBox: new Vector3(9, 0.35, 5.5),
    c1: new Color4(0.42, 0.5, 0.56, 0.11),
    c2: new Color4(0.32, 0.38, 0.44, 0.08),
    cDead: new Color4(0.2, 0.24, 0.28, 0.0),
    size: [2.4, 4.6],
    life: [5.0, 8.5],
    rate: 9,
    blend: ParticleSystem.BLENDMODE_STANDARD,
    dir1: new Vector3(-0.55, 0.02, -0.1),
    dir2: new Vector3(-0.2, 0.08, 0.12),
    power: [0.25, 0.55],
  });

  spawnParticles({
    name: 'wastelandAshPS',
    cap: 120,
    emitter: new Vector3(0, 2.2, 8.5),
    minBox: new Vector3(-11, -1.8, -4),
    maxBox: new Vector3(11, 2.5, 9),
    c1: new Color4(1.0, 0.58, 0.22, 0.85),
    c2: new Color4(0.75, 0.72, 0.68, 0.45),
    cDead: new Color4(0.3, 0.28, 0.26, 0.0),
    size: [0.04, 0.11],
    life: [3.0, 6.0],
    rate: 22,
    blend: ParticleSystem.BLENDMODE_ADD,
    dir1: new Vector3(-1.2, -0.25, -0.35),
    dir2: new Vector3(-0.4, 0.35, 0.25),
    power: [0.4, 1.1],
  });

  spawnParticles({
    name: 'indoorDustPS',
    cap: 55,
    emitter: new Vector3(0, 1.6, 0.4),
    minBox: new Vector3(-2.6, -1.1, -2.0),
    maxBox: new Vector3(2.6, 1.2, 2.0),
    c1: new Color4(0.95, 0.82, 0.62, 0.26),
    c2: new Color4(0.85, 0.75, 0.6, 0.12),
    cDead: new Color4(0.7, 0.6, 0.5, 0.0),
    size: [0.018, 0.04],
    life: [4.0, 7.5],
    rate: 9,
    blend: ParticleSystem.BLENDMODE_ADD,
    dir1: new Vector3(-0.08, -0.05, -0.08),
    dir2: new Vector3(0.08, 0.08, 0.08),
    power: [0.08, 0.18],
  });

  // Drifting wind-blown blossom petals tumbling across the front & side yard
  const petalTex = createPetalParticleTexture(scene);
  disposables.push(petalTex);
  const petalsPS = new ParticleSystem('driftingPetalsPS', 95, scene);
  petalsPS.particleTexture = petalTex;
  petalsPS.emitter = new Vector3(2.2, 3.6, 9.2);
  petalsPS.minEmitBox = new Vector3(-11, -1.6, -5.0);
  petalsPS.maxEmitBox = new Vector3(11, 2.0, 7.5);
  petalsPS.color1 = new Color4(0.92, 0.76, 0.72, 0.88);
  petalsPS.color2 = new Color4(0.84, 0.58, 0.52, 0.78);
  petalsPS.colorDead = new Color4(0.45, 0.3, 0.28, 0.0);
  petalsPS.minSize = 0.065;
  petalsPS.maxSize = 0.145;
  petalsPS.minLifeTime = 4.5;
  petalsPS.maxLifeTime = 8.5;
  petalsPS.emitRate = 16;
  petalsPS.blendMode = ParticleSystem.BLENDMODE_STANDARD;
  petalsPS.direction1 = new Vector3(-1.35, -0.35, -0.58);
  petalsPS.direction2 = new Vector3(-0.55, 0.22, -0.14);
  petalsPS.minEmitPower = 0.65;
  petalsPS.maxEmitPower = 1.45;
  petalsPS.gravity = new Vector3(-0.24, -0.18, -0.12);
  petalsPS.minInitialRotation = 0;
  petalsPS.maxInitialRotation = Math.PI * 2;
  petalsPS.minAngularSpeed = -2.8;
  petalsPS.maxAngularSpeed = 2.8;
  petalsPS.start();
  disposables.push(petalsPS);
  particleEntries.push({ ps: petalsPS, baseRate: 16 });

  // Multi-layer apocalypse storm rain: wide yard sheet + dense close-up window curtain + roof eave drips + mud splashes
  const rainTex = createRainStreakTexture(scene);
  disposables.push(rainTex);

  const rainPS = new ParticleSystem('apocRainPS', 420, scene);
  rainPS.particleTexture = rainTex;
  rainPS.emitter = new Vector3(1.5, 8.6, 11.2);
  rainPS.minEmitBox = new Vector3(-13, -0.5, -5.5);
  rainPS.maxEmitBox = new Vector3(13, 1.5, 9.5);
  rainPS.color1 = new Color4(0.8, 0.9, 0.98, 0.58);
  rainPS.color2 = new Color4(0.66, 0.78, 0.9, 0.38);
  rainPS.colorDead = new Color4(0.5, 0.62, 0.74, 0.0);
  rainPS.minSize = 0.42;
  rainPS.maxSize = 0.74;
  rainPS.minScaleX = 0.065;
  rainPS.maxScaleX = 0.115;
  rainPS.minScaleY = 2.0;
  rainPS.maxScaleY = 3.2;
  rainPS.minLifeTime = 0.65;
  rainPS.maxLifeTime = 1.15;
  rainPS.emitRate = 280;
  rainPS.blendMode = ParticleSystem.BLENDMODE_ADD;
  rainPS.direction1 = new Vector3(-3.0, -13.5, -1.4);
  rainPS.direction2 = new Vector3(-2.0, -11.2, -0.7);
  rainPS.minEmitPower = 1.05;
  rainPS.maxEmitPower = 1.45;
  rainPS.start();
  disposables.push(rainPS);

  // Close-up heavy storm rain curtain directly outside front window (kept strictly outside z > 3.9m!)
  const windowRainPS = new ParticleSystem('windowStormRainPS', 620, scene);
  windowRainPS.particleTexture = rainTex;
  windowRainPS.emitter = new Vector3(0.2, 4.4, 6.4);
  windowRainPS.minEmitBox = new Vector3(-6.2, -0.4, -1.8);
  windowRainPS.maxEmitBox = new Vector3(6.2, 0.8, 3.4);
  windowRainPS.color1 = new Color4(0.86, 0.93, 1.0, 0.76);
  windowRainPS.color2 = new Color4(0.7, 0.82, 0.94, 0.54);
  windowRainPS.colorDead = new Color4(0.52, 0.64, 0.76, 0.0);
  windowRainPS.minSize = 0.36;
  windowRainPS.maxSize = 0.64;
  windowRainPS.minScaleX = 0.06;
  windowRainPS.maxScaleX = 0.1;
  windowRainPS.minScaleY = 2.2;
  windowRainPS.maxScaleY = 3.6;
  windowRainPS.minLifeTime = 0.38;
  windowRainPS.maxLifeTime = 0.68;
  windowRainPS.emitRate = 520;
  windowRainPS.blendMode = ParticleSystem.BLENDMODE_ADD;
  windowRainPS.direction1 = new Vector3(-2.8, -11.8, -0.65);
  windowRainPS.direction2 = new Vector3(-1.9, -9.8, -0.2);
  windowRainPS.minEmitPower = 0.95;
  windowRainPS.maxEmitPower = 1.3;
  windowRainPS.start();
  disposables.push(windowRainPS);

  // Steady rainwater streaming off the shack's front roof eave right past the broken window frame
  const roofDripPS = new ParticleSystem('roofEaveDripsPS', 90, scene);
  roofDripPS.particleTexture = rainTex;
  roofDripPS.emitter = new Vector3(0.1, 2.75, 3.46);
  roofDripPS.minEmitBox = new Vector3(-2.1, -0.02, -0.04);
  roofDripPS.maxEmitBox = new Vector3(2.1, 0.02, 0.06);
  roofDripPS.color1 = new Color4(0.9, 0.95, 1.0, 0.82);
  roofDripPS.color2 = new Color4(0.74, 0.84, 0.94, 0.6);
  roofDripPS.colorDead = new Color4(0.6, 0.72, 0.84, 0.0);
  roofDripPS.minSize = 0.14;
  roofDripPS.maxSize = 0.24;
  roofDripPS.minScaleX = 0.12;
  roofDripPS.maxScaleX = 0.2;
  roofDripPS.minScaleY = 2.0;
  roofDripPS.maxScaleY = 3.2;
  roofDripPS.minLifeTime = 0.42;
  roofDripPS.maxLifeTime = 0.72;
  roofDripPS.emitRate = 55;
  roofDripPS.blendMode = ParticleSystem.BLENDMODE_ADD;
  roofDripPS.direction1 = new Vector3(-0.35, -3.2, 0.08);
  roofDripPS.direction2 = new Vector3(-0.1, -2.4, 0.22);
  roofDripPS.gravity = new Vector3(-0.4, -7.5, 0);
  roofDripPS.minEmitPower = 0.6;
  roofDripPS.maxEmitPower = 1.0;
  roofDripPS.start();
  disposables.push(roofDripPS);

  // Ground raindrop splashes kicking up misty spray across puddles, mud & car roof
  const rainSplashPS = new ParticleSystem('rainGroundSplashPS', 150, scene);
  rainSplashPS.particleTexture = softTex;
  rainSplashPS.emitter = new Vector3(0, 0.04, 7.2);
  rainSplashPS.minEmitBox = new Vector3(-5.8, -0.02, -2.6);
  rainSplashPS.maxEmitBox = new Vector3(5.8, 0.06, 3.6);
  rainSplashPS.color1 = new Color4(0.76, 0.86, 0.95, 0.42);
  rainSplashPS.color2 = new Color4(0.6, 0.72, 0.84, 0.24);
  rainSplashPS.colorDead = new Color4(0.45, 0.56, 0.68, 0.0);
  rainSplashPS.minSize = 0.05;
  rainSplashPS.maxSize = 0.14;
  rainSplashPS.minLifeTime = 0.16;
  rainSplashPS.maxLifeTime = 0.34;
  rainSplashPS.emitRate = 110;
  rainSplashPS.blendMode = ParticleSystem.BLENDMODE_ADD;
  rainSplashPS.direction1 = new Vector3(-0.45, 0.9, -0.45);
  rainSplashPS.direction2 = new Vector3(0.45, 1.8, 0.45);
  rainSplashPS.gravity = new Vector3(0, -6.5, 0);
  rainSplashPS.minEmitPower = 0.4;
  rainSplashPS.maxEmitPower = 0.9;
  rainSplashPS.start();
  disposables.push(rainSplashPS);

  let rainEnabled = true;
  let isLowEnd = false;
  let rainWetness = 0.95;

  const syncRainEmitRate = () => {
    rainPS.emitRate = rainEnabled ? (isLowEnd ? 95 : 185) : 0;
    windowRainPS.emitRate = rainEnabled ? (isLowEnd ? 180 : 360) : 0;
    roofDripPS.emitRate = rainEnabled ? (isLowEnd ? 22 : 45) : 0;
    rainSplashPS.emitRate = rainEnabled ? (isLowEnd ? 36 : 75) : 0;
  };

  const applyWetMaterials = (w: number) => {
    const wetActive = w > 0.03;
    // Preserve irregular dry mud grit vs glossy wet pockets from ground ORM
    mats.wastelandGround.roughness = 1.0 - w * 0.24;
    mats.wastelandGround.clearCoat.isEnabled = wetActive;
    mats.wastelandGround.clearCoat.intensity = w * 0.68;
    mats.wastelandGround.clearCoat.roughness = 0.08 + (1 - w) * 0.16;

    // Exterior corrugated metal & wooden window barricades pick up wet specular sheen
    mats.corrugatedRust.clearCoat.isEnabled = wetActive;
    mats.corrugatedRust.clearCoat.intensity = w * 0.52;
    mats.corrugatedRust.clearCoat.roughness = 0.14;

    mats.woodPlankBarricade.clearCoat.isEnabled = wetActive;
    mats.woodPlankBarricade.clearCoat.intensity = w * 0.42;
    mats.woodPlankBarricade.clearCoat.roughness = 0.18;

    mats.glassGrimy.roughness = 0.26 - w * 0.16;
    mats.glassGrimy.alpha = 0.64 + w * 0.16;

    carPaintMat.clearCoat.intensity = 0.42 + w * 0.48;
    carPaintMat.clearCoat.roughness = 0.28 - w * 0.18;
  };
  applyWetMaterials(rainWetness);

  // --- 11B. ANIMATED RAIN-RIPPLED PUDDLES OUTSIDE FRONT WINDOW (signed-slope ripples + Fresnel sky/fire reflect) ---
  if (!Effect.ShadersStore['rainPuddleVertexShader']) {
    Effect.ShadersStore['rainPuddleVertexShader'] = `
      precision highp float;
      attribute vec3 position;
      attribute vec2 uv;
      uniform mat4 world;
      uniform mat4 viewProjection;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main(void) {
        vec4 wp = world * vec4(position, 1.0);
        vUv = uv;
        vWorldPos = wp.xyz;
        gl_Position = viewProjection * wp;
      }
    `;
    Effect.ShadersStore['rainPuddleFragmentShader'] = `
      precision highp float;
      uniform float uTime;
      uniform float uWetness;
      uniform float uMoonIntensity;
      uniform vec3 uCameraPos;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform vec3 uFirePos;
      uniform float uFireIntensity;
      uniform vec3 uStreetPos;
      uniform float uStreetIntensity;
      varying vec2 vUv;
      varying vec3 vWorldPos;

      float hash21(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.23);
        return fract(p.x * p.y);
      }

      // Signed-slope concentric raindrop ripple waves
      vec2 rippleSlope(vec2 uv, float t) {
        vec2 slope = vec2(0.0);
        for (int i = 0; i < 4; i++) {
          float fi = float(i);
          float period = 1.55 + fi * 0.37;
          float cell = floor(t / period + fi * 1.7);
          float age = fract(t / period + fi * 1.7);
          vec2 center = vec2(
            0.22 + 0.56 * hash21(vec2(cell, fi + 1.3)),
            0.22 + 0.56 * hash21(vec2(cell + 7.1, fi + 4.9))
          );
          vec2 d = uv - center;
          float r = length(d) + 0.0001;
          float wavePos = age * 0.42;
          float band = exp(-pow((r - wavePos) * 26.0, 2.0)) * (1.0 - age) * smoothstep(0.0, 0.08, age);
          float slopeMag = cos((r - wavePos) * 58.0) * band * 0.24;
          slope += (d / r) * slopeMag;
        }
        return slope;
      }

      void main(void) {
        if (uWetness < 0.04) discard;
        // Organic irregular puddle edge silhouette
        vec2 c = vUv * 2.0 - 1.0;
        float ang = atan(c.y, c.x);
        float irregular = 0.78 + 0.14 * sin(ang * 3.0 + 0.8) + 0.08 * cos(ang * 5.0 - 1.2);
        float radial = length(c) / irregular;
        float puddleMask = (1.0 - smoothstep(0.68, 1.0, radial)) * uWetness;
        if (puddleMask < 0.01) discard;

        vec2 sl = rippleSlope(vUv, uTime);
        vec3 nrm = normalize(vec3(-sl.x, 1.0, -sl.y));
        vec3 viewDir = normalize(uCameraPos - vWorldPos);
        float fresnel = 0.18 + 0.82 * pow(1.0 - clamp(dot(nrm, viewDir), 0.0, 1.0), 3.0);

        // Reflected storm sky + lightning flash
        float moonScale = uMoonIntensity / 1.45;
        vec3 refl = vec3(0.08, 0.12, 0.16) * moonScale;

        // Reflected specular shimmer from burning oil barrel
        vec3 fireDir = normalize(uFirePos - vWorldPos);
        float fireDist = length(uFirePos - vWorldPos);
        vec3 hFire = normalize(fireDir + viewDir);
        float fireSpec = pow(max(dot(nrm, hFire), 0.0), 34.0) / (1.0 + 0.06 * fireDist * fireDist);
        refl += vec3(1.0, 0.48, 0.16) * fireSpec * uFireIntensity * 0.14;

        // Reflected shimmer from broken flickering streetlamp
        vec3 streetDir = normalize(uStreetPos - vWorldPos);
        float streetDist = length(uStreetPos - vWorldPos);
        vec3 hStreet = normalize(streetDir + viewDir);
        float streetSpec = pow(max(dot(nrm, hStreet), 0.0), 42.0) / (1.0 + 0.04 * streetDist * streetDist);
        refl += vec3(1.0, 0.72, 0.36) * streetSpec * uStreetIntensity * 0.1;

        // Subtle bright ripple crest glints
        float rippleGlint = length(sl) * 1.9;
        vec3 col = mix(vec3(0.03, 0.038, 0.046), refl, fresnel) + vec3(0.38, 0.5, 0.6) * rippleGlint * moonScale;

        float viewDist = length(vWorldPos - uCameraPos);
        float fogFactor = clamp(exp(-pow(viewDist * uFogDensity, 2.0)), 0.0, 1.0);
        col = mix(uFogColor, col, fogFactor);

        gl_FragColor = vec4(col, clamp(puddleMask * (0.55 + 0.4 * fresnel), 0.0, 0.88));
      }
    `;
  }

  const puddleMat = new ShaderMaterial(
    'rainPuddleMat',
    scene,
    { vertex: 'rainPuddle', fragment: 'rainPuddle' },
    {
      attributes: ['position', 'uv'],
      uniforms: [
        'world',
        'viewProjection',
        'uTime',
        'uWetness',
        'uMoonIntensity',
        'uCameraPos',
        'uFogColor',
        'uFogDensity',
        'uFirePos',
        'uFireIntensity',
        'uStreetPos',
        'uStreetIntensity',
      ],
      needAlphaBlending: true,
    }
  );
  puddleMat.disableDepthWrite = true;
  puddleMat.alphaMode = Engine.ALPHA_COMBINE;
  puddleMat.setFloat('uTime', 0);
  puddleMat.setFloat('uWetness', rainWetness);
  puddleMat.setFloat('uMoonIntensity', 1.45);
  puddleMat.setColor3('uFogColor', scene.fogColor ?? new Color3(0.058, 0.072, 0.082));
  puddleMat.setFloat('uFogDensity', scene.fogDensity || 0.044);
  puddleMat.setVector3('uFirePos', firePosition.add(new Vector3(0, 0.55, 0)));
  puddleMat.setFloat('uFireIntensity', 38.0);
  puddleMat.setVector3('uStreetPos', streetLight.position.clone());
  puddleMat.setFloat('uStreetIntensity', 22.0);
  disposables.push(puddleMat);

  const puddleMeshes: Mesh[] = [];
  const puddleSpecs: Array<[string, number, number, number, number, number]> = [
    ['rainPuddle_0', -0.85, 6.45, 2.4, 1.85, 0.35],
    ['rainPuddle_1', 1.45, 8.65, 2.8, 2.1, -0.45],
  ];
  puddleSpecs.forEach(([name, px, pz, w, d, rotY]) => {
    const p = MeshBuilder.CreateGround(name, { width: w, height: d, subdivisions: 1 }, scene);
    p.position.set(px, sampleWastelandGroundY(px, pz) + 0.018, pz);
    p.rotation.y = rotY;
    p.material = puddleMat;
    p.isPickable = false;
    p.parent = root;
    glowLayer?.addExcludedMesh(p);
    puddleMeshes.push(p);
  });

  // --- 11. PROCEDURAL INSTANCED GRASS + TRANSLUCENT LEAVES + WIND FIELD ---
  const grassField = createProceduralGrassField(
    scene,
    root,
    sampleWastelandGroundY,
    firePosition,
    streetLight.position,
    glowLayer
  );
  disposables.push(grassField);

  const foliage = createTranslucentFoliage(
    scene,
    root,
    treeCoords,
    fencePositions,
    sampleWastelandGroundY,
    firePosition,
    streetLight.position,
    glowLayer
  );
  disposables.push(foliage);

  const volumetricFog = createVolumetricFog(
    scene,
    root,
    firePosition,
    streetLight.position,
    glowLayer
  );
  disposables.push(volumetricFog);

  // Flickering broken streetlight, dying car headlight, rain wetness, wind-blown grass & foliage
  const update = (ctx: WastelandUpdateContext) => {
    const { time, dt } = ctx;
    const targetWet = rainEnabled ? 1.0 : 0.0;
    if (Math.abs(targetWet - rainWetness) > 0.002) {
      const rate = rainEnabled ? 0.42 : 0.28;
      rainWetness += Math.sign(targetWet - rainWetness) * Math.min(Math.abs(targetWet - rainWetness), dt * rate);
      applyWetMaterials(rainWetness);
    }

    const lampGlitch =
      Math.sin(time * 19.3) * Math.sin(time * 7.1) > 0.72 ? 0.18 : 1.0;
    streetLight.intensity = 22.0 * lampGlitch;
    streetBulbMat.emissiveColor.set(
      1.0 * lampGlitch,
      0.7 * lampGlitch,
      0.35 * lampGlitch
    );

    const carBlink = Math.sin(time * 3.2) > 0.15 ? 1.0 : 0.25;
    headlightMat.emissiveColor.set(
      1.0 * carBlink,
      0.78 * carBlink,
      0.36 * carBlink
    );

    const stormSwell =
      0.88 + Math.sin(time * 0.42) * 0.24 + Math.sin(time * 1.13) * 0.12;
    petalsPS.gravity.x = -0.26 * stormSwell;
    petalsPS.gravity.z = -0.14 * stormSwell;

    const windCtx = {
      time,
      moonIntensity: ctx.moonIntensity,
      rainWetness,
      fireIntensity: ctx.fireIntensity,
      streetIntensity: streetLight.intensity,
      playerPos: ctx.playerPos,
      cameraForward: ctx.cameraForward,
      flashlightOn: ctx.flashlightOn,
    };
    grassField.update(windCtx);
    foliage.update(windCtx);
    volumetricFog.update(windCtx);

    puddleMat.setFloat('uTime', time);
    puddleMat.setFloat('uWetness', rainWetness);
    puddleMat.setFloat('uMoonIntensity', ctx.moonIntensity);
    puddleMat.setVector3('uCameraPos', ctx.playerPos);
    puddleMat.setColor3('uFogColor', scene.fogColor);
    puddleMat.setFloat('uFireIntensity', ctx.fireIntensity);
    puddleMat.setFloat('uStreetIntensity', streetLight.intensity);
  };

  // Soft ambient contact shadow discs anchoring key outdoor props to the ground
  const extContactTex = new DynamicTexture('extContactShadowTex', 64, scene, false);
  const ecsCtx = extContactTex.getContext() as CanvasRenderingContext2D;
  const ecsGrad = ecsCtx.createRadialGradient(32, 32, 4, 32, 32, 30);
  ecsGrad.addColorStop(0, 'rgba(4, 4, 4, 0.78)');
  ecsGrad.addColorStop(0.6, 'rgba(4, 4, 4, 0.35)');
  ecsGrad.addColorStop(1, 'rgba(4, 4, 4, 0)');
  ecsCtx.fillStyle = ecsGrad;
  ecsCtx.fillRect(0, 0, 64, 64);
  extContactTex.update();
  extContactTex.hasAlpha = true;

  const extContactMat = new StandardMaterial('extContactShadowMat', scene);
  extContactMat.diffuseTexture = extContactTex;
  extContactMat.opacityTexture = extContactTex;
  extContactMat.disableLighting = true;
  extContactMat.specularColor = Color3.Black();
  disposables.push(extContactTex, extContactMat);

  const extContacts: Array<[string, number, number, number, number, number]> = [
    ['extCsCar', -4.3, 9.6, 2.7, 4.9, 2.38],
    ['extCsBarrel', firePosition.x, firePosition.z, 1.35, 1.35, 0],
    ['extCsTippedBarrel', -2.9, 6.8, 1.35, 1.05, 0.6],
    ['extCsBarrier0', -1.6, 11.4, 2.7, 1.15, 0.12],
    ['extCsBarrier1', 1.2, 11.7, 2.7, 1.15, -0.08],
  ];
  extContacts.forEach(([name, cx, cz, w, d, rotY]) => {
    const disc = MeshBuilder.CreateGround(name, { width: w, height: d, subdivisions: 1 }, scene);
    disc.position.set(cx, sampleWastelandGroundY(cx, cz) + 0.015, cz);
    disc.rotation.y = rotY;
    disc.material = extContactMat;
    disc.isPickable = false;
    disc.parent = root;
  });

  // Merge static exterior sub-meshes by material (collapses ~155 exterior draw calls down to ~10!)
  // while keeping rubble faceted, emissives separate, and excluding non-emissives from GlowLayer.
  const keepSeparate = /^(apocSkyDome|apocMoon|wastelandGroundMesh|wastelandProceduralGrass|wastelandTranslucentLeaves|volFog|moonGodRay|streetLampVolCone|extCs|rainPuddle_|carHeadlight|streetBulb|emberPile)/;
  const keepInGlow = /^(apocMoon|carHeadlight|streetBulb|emberPile)$/;
  const skipCsm = /^(apocSkyDome|apocMoon|wastelandGroundMesh|wastelandProceduralGrass|wastelandTranslucentLeaves|volFog|moonGodRay|streetLampVolCone|extCs|rainPuddle_|distantRuin_|ruinSpire_|carHeadlight|carWindshield|carRearGlass|carSideGlass|carSpoke_|streetBulb|emberPile|fenceWire_|overheadPowerWire|rubble_)/;

  const mergeBuckets = new Map<string, { meshes: Mesh[]; castShadow: boolean }>();
  root.computeWorldMatrix(true);
  root.getChildTransformNodes(false).forEach((tn) => tn.computeWorldMatrix(true));
  const allInitial = root.getChildMeshes(false).slice();
  allInitial.forEach((m) => m.computeWorldMatrix(true));
  for (const m of allInitial) {
    if (!(m instanceof Mesh) || m.getTotalVertices() === 0) continue;
    if (m.name.startsWith('rubble_')) {
      m.convertToFlatShadedMesh();
    }
    if (keepSeparate.test(m.name) || !m.material) {
      if (!keepInGlow.test(m.name)) glowLayer?.addExcludedMesh(m);
      m.computeWorldMatrix(true);
      m.freezeWorldMatrix();
      m.doNotSyncBoundingInfo = true;
      continue;
    }
    if (
      m.isVerticesDataPresent(VertexBuffer.PositionKind) &&
      m.isVerticesDataPresent(VertexBuffer.NormalKind) &&
      m.isVerticesDataPresent(VertexBuffer.UVKind)
    ) {
      const castShadow = !skipCsm.test(m.name);
      const key = `${m.material.uniqueId}_${castShadow ? 'c' : 'n'}`;
      let bucket = mergeBuckets.get(key);
      if (!bucket) {
        bucket = { meshes: [], castShadow };
        mergeBuckets.set(key, bucket);
      }
      m.computeWorldMatrix(true);
      bucket.meshes.push(m);
    }
  }

  // Detach all merge candidates & their children directly under root first so disposing a merged parent
  // never prematurely disposes a child mesh waiting in another material bucket (prevents "Positions are required").
  mergeBuckets.forEach(({ meshes }) => {
    for (const m of meshes) {
      for (const child of m.getChildren().slice()) {
        if (child instanceof TransformNode) child.setParent(root);
      }
      m.setParent(root);
    }
  });

  let batchIdx = 0;
  mergeBuckets.forEach(({ meshes, castShadow }) => {
    const valid = meshes.filter((m) => !m.isDisposed() && m.isVerticesDataPresent(VertexBuffer.PositionKind));
    if (valid.length > 1) {
      const merged = Mesh.MergeMeshes(valid, true, true, undefined, false, false);
      if (merged) {
        merged.name = `wastelandStaticBatch_${batchIdx++}`;
        merged.parent = root;
        merged.receiveShadows = true;
        merged.computeWorldMatrix(true);
        merged.freezeWorldMatrix();
        merged.doNotSyncBoundingInfo = true;
        glowLayer?.addExcludedMesh(merged);
        if (csmShadowGenerator && castShadow) {
          csmShadowGenerator.addShadowCaster(merged, false);
        }
      }
    } else if (valid.length === 1) {
      const single = valid[0];
      single.receiveShadows = true;
      single.computeWorldMatrix(true);
      single.freezeWorldMatrix();
      single.doNotSyncBoundingInfo = true;
      glowLayer?.addExcludedMesh(single);
      if (csmShadowGenerator && castShadow) {
        csmShadowGenerator.addShadowCaster(single, false);
      }
    }
  });

  const setRainEnabled = (enabled: boolean) => {
    rainEnabled = enabled;
    syncRainEmitRate();
  };

  const setLowEndMode = (low: boolean) => {
    isLowEnd = low;
    const scale = low ? 0.45 : 1.0;
    for (const entry of particleEntries) {
      entry.ps.emitRate = Math.max(2, Math.round(entry.baseRate * scale));
    }
    syncRainEmitRate();
    grassField.setLowEndMode(low);
    foliage.setLowEndMode(low);
    volumetricFog.setLowEndMode(low);
    puddleMeshes.forEach((p) => p.setEnabled(!low));
  };

  return {
    root,
    firePosition,
    setRainEnabled,
    isRainEnabled: () => rainEnabled,
    getRainWetness: () => rainWetness,
    setLowEndMode,
    update,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
