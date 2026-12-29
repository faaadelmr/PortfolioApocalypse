import {
  Color3,
  DynamicTexture,
  PBRMaterial,
  Scene,
  StandardMaterial,
  Texture,
} from '@babylonjs/core';
import { ProjectItem } from '../data/portfolioData';

export interface MaterialLibrary {
  woodFloor: PBRMaterial;
  woodWall: PBRMaterial;
  woodBeam: PBRMaterial;
  woodPlankBarricade: PBRMaterial;
  woodBench: PBRMaterial;
  woodCrate: PBRMaterial;
  corrugatedRust: PBRMaterial;
  darkSteel: PBRMaterial;
  brushedSteel: PBRMaterial;
  redToolbox: PBRMaterial;
  oliveMetal: PBRMaterial;
  yellowHazard: PBRMaterial;
  pegboard: PBRMaterial;
  devMonitorMain: StandardMaterial;
  devMonitorMainTexture: DynamicTexture;
  devMonitorCode: StandardMaterial;
  laptopScreen: StandardMaterial;
  motherboardPcb: PBRMaterial;
  serverFrontPanel: PBRMaterial;
  networkSwitchFace: PBRMaterial;
  upsScreen: StandardMaterial;
  multimeterFace: PBRMaterial;
  cat6Blue: PBRMaterial;
  esdMat: PBRMaterial;
  deskMat: PBRMaterial;
  hardwareBoxGpu: PBRMaterial;
  hardwareBoxMobo: PBRMaterial;
  solderStationFace: PBRMaterial;
  pcMeshGrille: PBRMaterial;
  lampShadeEnamel: PBRMaterial;
  campMugEnamel: PBRMaterial;
  copperAccent: PBRMaterial;
  radioFace: StandardMaterial;
  wastelandGround: PBRMaterial;
  deadBark: PBRMaterial;
  rubberBlack: PBRMaterial;
  medkitWhite: PBRMaterial;
  medkitCross: PBRMaterial;
  curtainCloth: PBRMaterial;
  glassGrimy: PBRMaterial;
  lampBulbEmissive: StandardMaterial;
  ledRedEmissive: StandardMaterial;
  ledGreenEmissive: StandardMaterial;
  ledCyanEmissive: StandardMaterial;
  ledAmberEmissive: StandardMaterial;
  emberEmissive: StandardMaterial;
  dispose: () => void;
}

export function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Converts a grayscale heightmap DynamicTexture in-place into a tileable
 * tangent-space RGB normal map via 3x3 Sobel filter (zero extra GPU memory).
 */
export function bakeHeightToNormal(tex: DynamicTexture, strength = 2.6): void {
  const { width: w, height: h } = tex.getSize();
  const ctx = tex.getContext() as CanvasRenderingContext2D;
  const src = ctx.getImageData(0, 0, w, h);
  const d = src.data;
  const out = ctx.createImageData(w, h);
  const od = out.data;

  const sample = (x: number, y: number): number => {
    const wx = (x + w) % w;
    const wy = (y + h) % h;
    return d[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const nx = -dx;
      const ny = -dy;
      const nz = 1.0;
      const inv = 1 / Math.hypot(nx, ny, nz);

      const i = (y * w + x) * 4;
      od[i] = Math.round((nx * inv * 0.5 + 0.5) * 255);
      od[i + 1] = Math.round((ny * inv * 0.5 + 0.5) * 255);
      od[i + 2] = Math.round((nz * inv * 0.5 + 0.5) * 255);
      od[i + 3] = 255;
    }
  }
  ctx.putImageData(out, 0, 0);
  tex.update();
}

export function applyOrmTexture(
  mat: PBRMaterial,
  ormTex: DynamicTexture,
  aoStrength = 0.85,
  metallic = 1.0,
  roughness = 1.0
): void {
  mat.metallicTexture = ormTex;
  mat.useRoughnessFromMetallicTextureAlpha = false;
  mat.useAmbientOcclusionFromMetallicTextureRed = true;
  mat.useRoughnessFromMetallicTextureGreen = true;
  mat.useMetallnessFromMetallicTextureBlue = true;
  mat.ambientTextureStrength = aoStrength;
  mat.metallic = metallic;
  mat.roughness = roughness;
}

function createWoodTextures(
  scene: Scene,
  name: string,
  baseHex: [number, number, number],
  plankCount: number,
  seed: number,
  uScale = 1,
  vScale = 1
): { albedo: DynamicTexture; bump: DynamicTexture; orm: DynamicTexture } {
  const size = 512;
  const albedo = new DynamicTexture(`${name}_albedo`, size, scene, true);
  const bump = new DynamicTexture(`${name}_bump`, size, scene, true);
  const orm = new DynamicTexture(`${name}_orm`, size, scene, true);
  const ctx = albedo.getContext() as CanvasRenderingContext2D;
  const bCtx = bump.getContext() as CanvasRenderingContext2D;
  const oCtx = orm.getContext() as CanvasRenderingContext2D;
  const rand = seededRandom(seed);

  const plankH = size / plankCount;

  // Base fill (ORM: R=AO 245, G=Roughness ~228/255=0.89, B=Metallic 5/255=0.02)
  ctx.fillStyle = `rgb(${baseHex[0]}, ${baseHex[1]}, ${baseHex[2]})`;
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);
  oCtx.fillStyle = 'rgb(245, 228, 5)';
  oCtx.fillRect(0, 0, size, size);

  for (let p = 0; p < plankCount; p++) {
    const y0 = p * plankH;
    const toneShift = (rand() - 0.5) * 28;
    const r = Math.max(15, Math.min(240, baseHex[0] + toneShift));
    const g = Math.max(12, Math.min(235, baseHex[1] + toneShift * 0.85));
    const b = Math.max(10, Math.min(220, baseHex[2] + toneShift * 0.7));

    ctx.fillStyle = `rgb(${r | 0}, ${g | 0}, ${b | 0})`;
    ctx.fillRect(0, y0, size, plankH);

    // Per-plank subtle roughness variation
    const plankRough = Math.max(190, Math.min(248, (224 + (rand() - 0.5) * 36) | 0));
    oCtx.fillStyle = `rgb(245, ${plankRough}, 5)`;
    oCtx.fillRect(0, y0, size, plankH);

    // Subtle wood grain fibers
    for (let i = 0; i < 60; i++) {
      const gy = y0 + rand() * plankH;
      const dark = rand() > 0.4;
      ctx.strokeStyle = dark
        ? `rgba(18, 12, 8, ${0.06 + rand() * 0.14})`
        : `rgba(180, 145, 105, ${0.04 + rand() * 0.08})`;
      ctx.lineWidth = 0.7 + rand() * 1.8;
      ctx.beginPath();
      ctx.moveTo(0, gy);
      const wave = (rand() - 0.5) * 6;
      ctx.bezierCurveTo(size * 0.33, gy + wave, size * 0.66, gy - wave, size, gy);
      ctx.stroke();

      bCtx.strokeStyle = dark ? 'rgba(60,60,60,0.34)' : 'rgba(185,185,185,0.26)';
      bCtx.lineWidth = 1.2;
      bCtx.beginPath();
      bCtx.moveTo(0, gy);
      bCtx.lineTo(size, gy);
      bCtx.stroke();
    }

    // Wood knot
    if (rand() > 0.35) {
      const kx = 40 + rand() * (size - 80);
      const ky = y0 + plankH * (0.28 + rand() * 0.44);
      const kr = 4 + rand() * 7;
      ctx.fillStyle = 'rgba(22, 14, 9, 0.45)';
      ctx.beginPath();
      ctx.ellipse(kx, ky, kr * 1.6, kr * 0.7, 0, 0, Math.PI * 2);
      ctx.fill();

      bCtx.fillStyle = 'rgba(40, 40, 40, 0.55)';
      bCtx.beginPath();
      bCtx.ellipse(kx, ky, kr * 1.6, kr * 0.7, 0, 0, Math.PI * 2);
      bCtx.fill();
    }

    // Grime / worn oil stain patches (slightly smoother roughness on worn spots)
    for (let s = 0; s < 3; s++) {
      const sx = rand() * size;
      const sy = y0 + rand() * plankH;
      const sr = 24 + rand() * 48;
      const grad = ctx.createRadialGradient(sx, sy, 2, sx, sy, sr);
      grad.addColorStop(0, `rgba(15, 12, 9, ${0.12 + rand() * 0.16})`);
      grad.addColorStop(1, 'rgba(15, 12, 9, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(sx - sr, y0, sr * 2, plankH);

      const oGrad = oCtx.createRadialGradient(sx, sy, 2, sx, sy, sr);
      oGrad.addColorStop(0, 'rgba(205, 150, 8, 0.55)');
      oGrad.addColorStop(1, 'rgba(205, 150, 8, 0)');
      oCtx.fillStyle = oGrad;
      oCtx.fillRect(sx - sr, y0, sr * 2, plankH);
    }

    // Plank horizontal gap seam (deep AO + recessed micro-crevice + subtle dust deposition + chamfered top specular edge)
    ctx.fillStyle = 'rgba(10, 7, 5, 0.85)';
    ctx.fillRect(0, y0, size, 2.5);
    // Settled fine pale dust deposition along upper crevice lip
    ctx.fillStyle = 'rgba(182, 168, 148, 0.14)';
    ctx.fillRect(0, y0 + 2.5, size, 3.0);
    bCtx.fillStyle = '#101010';
    bCtx.fillRect(0, y0, size, 3.5);
    // Chamfered bevel catch-edge right below seam for crisp specular edge highlight
    bCtx.fillStyle = '#dcdcdc';
    bCtx.fillRect(0, y0 + 3.5, size, 2.0);
    oCtx.fillStyle = 'rgb(60, 250, 0)';
    oCtx.fillRect(0, y0, size, 4);
    oCtx.fillStyle = 'rgb(250, 158, 8)';
    oCtx.fillRect(0, y0 + 4, size, 2);

    // Vertical end-butt joint + rusty nail heads
    const jointX = (rand() * 0.7 + 0.15) * size;
    ctx.fillStyle = 'rgba(12, 8, 6, 0.75)';
    ctx.fillRect(jointX, y0, 2, plankH);
    bCtx.fillStyle = '#181818';
    bCtx.fillRect(jointX, y0, 2.5, plankH);
    oCtx.fillStyle = 'rgb(80, 248, 0)';
    oCtx.fillRect(jointX, y0, 3, plankH);

    for (const offset of [-10, 12]) {
      for (const ny of [y0 + plankH * 0.28, y0 + plankH * 0.72]) {
        ctx.fillStyle = '#241c17';
        ctx.beginPath();
        ctx.arc(jointX + offset, ny, 2.4, 0, Math.PI * 2);
        ctx.fill();
        oCtx.fillStyle = 'rgb(160, 130, 180)';
        oCtx.beginPath();
        oCtx.arc(jointX + offset, ny, 2.6, 0, Math.PI * 2);
        oCtx.fill();
      }
    }
  }

  albedo.update();
  bakeHeightToNormal(bump, 2.4);
  orm.update();
  albedo.wrapU = albedo.wrapV = Texture.WRAP_ADDRESSMODE;
  bump.wrapU = bump.wrapV = Texture.WRAP_ADDRESSMODE;
  orm.wrapU = orm.wrapV = Texture.WRAP_ADDRESSMODE;
  albedo.uScale = bump.uScale = orm.uScale = uScale;
  albedo.vScale = bump.vScale = orm.vScale = vScale;

  return { albedo, bump, orm };
}

function createCorrugatedRustTextures(scene: Scene): {
  albedo: DynamicTexture;
  bump: DynamicTexture;
  orm: DynamicTexture;
} {
  const size = 512;
  const albedo = new DynamicTexture('corrugated_albedo', size, scene, true);
  const bump = new DynamicTexture('corrugated_bump', size, scene, true);
  const orm = new DynamicTexture('corrugated_orm', size, scene, true);
  const ctx = albedo.getContext() as CanvasRenderingContext2D;
  const bCtx = bump.getContext() as CanvasRenderingContext2D;
  const oCtx = orm.getContext() as CanvasRenderingContext2D;
  const rand = seededRandom(8841);

  const ribs = 16;
  const ribW = size / ribs;
  for (let i = 0; i < ribs; i++) {
    const x = i * ribW;
    const grad = ctx.createLinearGradient(x, 0, x + ribW, 0);
    grad.addColorStop(0, '#3e4244');
    grad.addColorStop(0.35, '#686e71');
    grad.addColorStop(0.55, '#555b5e');
    grad.addColorStop(1, '#313537');
    ctx.fillStyle = grad;
    ctx.fillRect(x, 0, ribW + 1, size);

    const bGrad = bCtx.createLinearGradient(x, 0, x + ribW, 0);
    bGrad.addColorStop(0, '#242424');
    bGrad.addColorStop(0.5, '#e8e8e8');
    bGrad.addColorStop(1, '#242424');
    bCtx.fillStyle = bGrad;
    bCtx.fillRect(x, 0, ribW + 1, size);

    // Bare galvanized steel ribs: chamfered shiny crest (G~62, B~242) vs dusty recessed trough (AO~135, G~165)
    const oGrad = oCtx.createLinearGradient(x, 0, x + ribW, 0);
    oGrad.addColorStop(0, 'rgb(135, 165, 190)');
    oGrad.addColorStop(0.45, 'rgb(252, 62, 242)');
    oGrad.addColorStop(0.55, 'rgb(252, 62, 242)');
    oGrad.addColorStop(1, 'rgb(135, 165, 190)');
    oCtx.fillStyle = oGrad;
    oCtx.fillRect(x, 0, ribW + 1, size);

    // Subtle dust deposition accumulated inside recessed rib valleys
    ctx.fillStyle = 'rgba(165, 152, 134, 0.08)';
    ctx.fillRect(x, 0, 3, size);
  }

  // Heavy rust blotches & streaks: matte non-metallic rough oxide (G~238, B~14) over shiny steel!
  for (let i = 0; i < 65; i++) {
    const rx = rand() * size;
    const ry = rand() * size;
    const rw = 18 + rand() * 70;
    const rh = 24 + rand() * 110;
    const radius = Math.max(rw, rh);
    const alpha = 0.38 + rand() * 0.45;
    const grad = ctx.createRadialGradient(rx, ry, 4, rx, ry, radius);
    const rustTone = rand() > 0.5 ? '118, 52, 24' : '82, 34, 16';
    grad.addColorStop(0, `rgba(${rustTone}, ${alpha})`);
    grad.addColorStop(0.6, `rgba(74, 34, 18, ${0.18 + rand() * 0.2})`);
    grad.addColorStop(1, 'rgba(74, 34, 18, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(rx - rw, ry - rh, rw * 2, rh * 2);

    const oGrad = oCtx.createRadialGradient(rx, ry, 4, rx, ry, radius);
    oGrad.addColorStop(0, `rgba(185, 242, 12, ${Math.min(1, alpha + 0.2)})`);
    oGrad.addColorStop(0.65, `rgba(195, 228, 35, ${alpha * 0.55})`);
    oGrad.addColorStop(1, 'rgba(195, 228, 35, 0)');
    oCtx.fillStyle = oGrad;
    oCtx.fillRect(rx - rw, ry - rh, rw * 2, rh * 2);

    // Subtle pitted rust height noise
    bCtx.fillStyle = `rgba(110, 110, 110, ${alpha * 0.28})`;
    bCtx.beginPath();
    bCtx.arc(rx, ry, radius * 0.45, 0, Math.PI * 2);
    bCtx.fill();
  }

  albedo.update();
  bakeHeightToNormal(bump, 3.2);
  orm.update();
  albedo.wrapU = albedo.wrapV = Texture.WRAP_ADDRESSMODE;
  bump.wrapU = bump.wrapV = Texture.WRAP_ADDRESSMODE;
  orm.wrapU = orm.wrapV = Texture.WRAP_ADDRESSMODE;
  albedo.uScale = bump.uScale = orm.uScale = 2;
  albedo.vScale = bump.vScale = orm.vScale = 1.5;
  return { albedo, bump, orm };
}

function createPegboardTextures(scene: Scene): {
  albedo: DynamicTexture;
  bump: DynamicTexture;
} {
  const size = 512;
  const albedo = new DynamicTexture('pegboard_tex', size, scene, true);
  const bump = new DynamicTexture('pegboard_bump', size, scene, true);
  const ctx = albedo.getContext() as CanvasRenderingContext2D;
  const bCtx = bump.getContext() as CanvasRenderingContext2D;
  const rand = seededRandom(409);

  ctx.fillStyle = '#5c4632';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#c8c8c8';
  bCtx.fillRect(0, 0, size, size);

  // Oil / tool silhouette smudges
  for (let i = 0; i < 24; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 30 + rand() * 65;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, 'rgba(22, 16, 11, 0.25)');
    g.addColorStop(1, 'rgba(22, 16, 11, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Peg holes grid with recessed normal bevel (circular holes matched to 2.2:1 pegboard aspect)
  const step = 28;
  for (let y = 14; y < size; y += step) {
    for (let x = 14; x < size; x += step) {
      ctx.fillStyle = '#18120d';
      ctx.beginPath();
      ctx.arc(x, y, 2.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(130, 102, 74, 0.35)';
      ctx.lineWidth = 1;
      ctx.stroke();

      bCtx.fillStyle = '#181818';
      bCtx.beginPath();
      bCtx.arc(x, y, 3.3, 0, Math.PI * 2);
      bCtx.fill();
    }
  }

  albedo.update();
  bakeHeightToNormal(bump, 2.8);
  albedo.wrapU = albedo.wrapV = Texture.WRAP_ADDRESSMODE;
  bump.wrapU = bump.wrapV = Texture.WRAP_ADDRESSMODE;
  albedo.uScale = bump.uScale = 2.2;
  albedo.vScale = bump.vScale = 1.0;
  return { albedo, bump };
}

function createWastelandGroundTextures(scene: Scene): {
  albedo: DynamicTexture;
  bump: DynamicTexture;
  orm: DynamicTexture;
} {
  const size = 512;
  const albedo = new DynamicTexture('ground_albedo', size, scene, true);
  const bump = new DynamicTexture('ground_bump', size, scene, true);
  const orm = new DynamicTexture('ground_orm', size, scene, true);
  const ctx = albedo.getContext() as CanvasRenderingContext2D;
  const bCtx = bump.getContext() as CanvasRenderingContext2D;
  const oCtx = orm.getContext() as CanvasRenderingContext2D;
  const rand = seededRandom(1984);

  ctx.fillStyle = '#24211c';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);
  oCtx.fillStyle = 'rgb(240, 242, 4)';
  oCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 1800; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 2 + rand() * 14;
    const v = 24 + ((rand() * 28) | 0);
    ctx.fillStyle = `rgba(${v + 4}, ${v + 1}, ${v - 3}, ${0.22 + rand() * 0.35})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    const bv = 60 + ((rand() * 130) | 0);
    bCtx.fillStyle = `rgba(${bv},${bv},${bv},0.35)`;
    bCtx.beginPath();
    bCtx.arc(x, y, r * 0.7, 0, Math.PI * 2);
    bCtx.fill();
  }

  // Scattered damp mud sheen pockets catching moonlight & firelight (low roughness G~98)
  for (let p = 0; p < 14; p++) {
    const px = rand() * size;
    const py = rand() * size;
    const pr = 22 + rand() * 48;
    const wet = oCtx.createRadialGradient(px, py, 4, px, py, pr);
    wet.addColorStop(0, 'rgba(210, 96, 12, 0.75)');
    wet.addColorStop(0.65, 'rgba(225, 165, 8, 0.35)');
    wet.addColorStop(1, 'rgba(240, 242, 4, 0)');
    oCtx.fillStyle = wet;
    oCtx.fillRect(px - pr, py - pr, pr * 2, pr * 2);

    const darkMud = ctx.createRadialGradient(px, py, 4, px, py, pr);
    darkMud.addColorStop(0, 'rgba(12, 11, 9, 0.35)');
    darkMud.addColorStop(1, 'rgba(12, 11, 9, 0)');
    ctx.fillStyle = darkMud;
    ctx.fillRect(px - pr, py - pr, pr * 2, pr * 2);
  }

  // Cracked dry mud veins (recessed height + dark AO)
  ctx.strokeStyle = 'rgba(10, 9, 8, 0.45)';
  ctx.lineWidth = 1.5;
  bCtx.strokeStyle = '#181818';
  bCtx.lineWidth = 2.0;
  oCtx.strokeStyle = 'rgb(88, 250, 0)';
  oCtx.lineWidth = 2.2;
  for (let c = 0; c < 35; c++) {
    let cx = rand() * size;
    let cy = rand() * size;
    ctx.beginPath();
    bCtx.beginPath();
    oCtx.beginPath();
    ctx.moveTo(cx, cy);
    bCtx.moveTo(cx, cy);
    oCtx.moveTo(cx, cy);
    for (let s = 0; s < 5; s++) {
      cx += (rand() - 0.5) * 44;
      cy += (rand() - 0.5) * 44;
      ctx.lineTo(cx, cy);
      bCtx.lineTo(cx, cy);
      oCtx.lineTo(cx, cy);
    }
    ctx.stroke();
    bCtx.stroke();
    oCtx.stroke();
  }

  albedo.update();
  bakeHeightToNormal(bump, 2.8);
  orm.update();
  albedo.wrapU = albedo.wrapV = Texture.WRAP_ADDRESSMODE;
  bump.wrapU = bump.wrapV = Texture.WRAP_ADDRESSMODE;
  orm.wrapU = orm.wrapV = Texture.WRAP_ADDRESSMODE;
  albedo.uScale = bump.uScale = orm.uScale = 14;
  albedo.vScale = bump.vScale = orm.vScale = 14;
  return { albedo, bump, orm };
}

/**
 * Shared 256x256 brushed & micro-scratched metal normal map reused across
 * steel, painted toolboxes, copper accents & server rack faceplates.
 */
function createBrushedMetalNormalMap(scene: Scene): DynamicTexture {
  const size = 256;
  const tex = new DynamicTexture('brushed_metal_normal', size, scene, true);
  const ctx = tex.getContext() as CanvasRenderingContext2D;
  const rand = seededRandom(7177);

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  // Fine directional brushed metal streaks
  for (let i = 0; i < 260; i++) {
    const y = rand() * size;
    const v = 96 + ((rand() * 64) | 0);
    ctx.strokeStyle = `rgba(${v},${v},${v},0.35)`;
    ctx.lineWidth = 0.8 + rand() * 1.1;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y + (rand() - 0.5) * 3);
    ctx.stroke();
  }

  // Random surface micro-scratches, chamfered panel seams & wear dings
  for (let s = 0; s < 38; s++) {
    const sx = rand() * size;
    const sy = rand() * size;
    const ang = rand() * Math.PI * 2;
    const len = 10 + rand() * 34;
    ctx.strokeStyle = rand() > 0.3 ? 'rgba(42,42,42,0.45)' : 'rgba(205,205,205,0.35)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + Math.cos(ang) * len, sy + Math.sin(ang) * len);
    ctx.stroke();
  }

  // Subtle chamfered panel bevel & micro-crevice border for crisp edge highlights
  ctx.strokeStyle = '#383838';
  ctx.lineWidth = 2;
  ctx.strokeRect(2, 2, size - 4, size - 4);
  ctx.strokeStyle = '#d4d4d4';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(4, 4, size - 8, size - 8);

  bakeHeightToNormal(tex, 2.1);
  tex.wrapU = tex.wrapV = Texture.WRAP_ADDRESSMODE;
  tex.uScale = 2;
  tex.vScale = 2;
  return tex;
}

function createBarkNormalMap(scene: Scene): DynamicTexture {
  const size = 256;
  const tex = new DynamicTexture('dead_bark_normal', size, scene, true);
  const ctx = tex.getContext() as CanvasRenderingContext2D;
  const rand = seededRandom(5519);

  ctx.fillStyle = '#787878';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 120; i++) {
    const x = rand() * size;
    const dark = rand() > 0.45;
    ctx.strokeStyle = dark ? 'rgba(24,24,24,0.65)' : 'rgba(210,210,210,0.45)';
    ctx.lineWidth = 1.5 + rand() * 3.5;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.bezierCurveTo(
      x + (rand() - 0.5) * 18,
      size * 0.33,
      x + (rand() - 0.5) * 18,
      size * 0.66,
      x,
      size
    );
    ctx.stroke();
  }

  bakeHeightToNormal(tex, 3.0);
  tex.wrapU = tex.wrapV = Texture.WRAP_ADDRESSMODE;
  tex.uScale = 2;
  tex.vScale = 3;
  return tex;
}

function createRadioFaceTexture(scene: Scene): DynamicTexture {
  const tex = new DynamicTexture('radio_face', { width: 512, height: 256 }, scene, true);
  const ctx = tex.getContext() as CanvasRenderingContext2D;

  ctx.fillStyle = '#1b1d19';
  ctx.fillRect(0, 0, 512, 256);

  // Illuminated amber frequency scale window
  ctx.fillStyle = '#33220f';
  ctx.fillRect(28, 28, 300, 74);
  ctx.strokeStyle = '#6c5a40';
  ctx.lineWidth = 3;
  ctx.strokeRect(28, 28, 300, 74);

  // Ticks
  ctx.strokeStyle = '#e7a44d';
  ctx.lineWidth = 2;
  for (let x = 44; x < 312; x += 12) {
    const tall = (x - 44) % 36 === 0;
    ctx.beginPath();
    ctx.moveTo(x, 86);
    ctx.lineTo(x, tall ? 52 : 68);
    ctx.stroke();
  }
  // Red needle
  ctx.strokeStyle = '#e24434';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(192, 32);
  ctx.lineTo(192, 96);
  ctx.stroke();

  ctx.fillStyle = '#f2be72';
  ctx.font = 'bold 16px monospace';
  ctx.fillText('144.80 MHz  TX/RX', 42, 48);

  // VU meter right
  ctx.fillStyle = '#2b271c';
  ctx.fillRect(352, 28, 130, 74);
  ctx.strokeStyle = '#5c5848';
  ctx.strokeRect(352, 28, 130, 74);
  ctx.strokeStyle = '#d49a4c';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(417, 94, 42, Math.PI * 1.15, Math.PI * 1.85);
  ctx.stroke();
  ctx.strokeStyle = '#df513a';
  ctx.beginPath();
  ctx.moveTo(417, 94);
  ctx.lineTo(439, 54);
  ctx.stroke();

  // Speaker grille slits
  ctx.fillStyle = '#0d0e0c';
  for (let row = 0; row < 7; row++) {
    ctx.fillRect(34, 128 + row * 15, 220, 7);
  }

  // Dial markings bottom right
  ctx.fillStyle = '#9e9784';
  ctx.font = '13px monospace';
  ctx.fillText('VOL      SQUELCH    TUNE', 278, 226);

  tex.update();
  return tex;
}

export function drawImageCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number
): void {
  const scale = Math.max(dw / img.width, dh / img.height);
  const sw = img.width * scale;
  const sh = img.height * scale;
  ctx.save();
  ctx.beginPath();
  ctx.rect(dx, dy, dw, dh);
  ctx.clip();
  ctx.drawImage(img, dx + (dw - sw) / 2, dy + (dh - sh) / 2, sw, sh);
  ctx.restore();
}

export interface MainMonitorPreview {
  project: ProjectItem;
  image: HTMLImageElement | null;
  index: number;
  total: number;
}

export function drawDevMonitorMain(
  tex: DynamicTexture,
  tick: number,
  zombieCount: number,
  preview?: MainMonitorPreview
): void {
  const ctx = tex.getContext() as CanvasRenderingContext2D;
  const w = 1024;
  const h = 512;

  // Deep IDE dark background
  ctx.fillStyle = '#090e14';
  ctx.fillRect(0, 0, w, h);

  // Subtle ambient teal-slate top glow
  const topGrad = ctx.createLinearGradient(0, 0, w, h);
  topGrad.addColorStop(0, 'rgba(26, 54, 72, 0.28)');
  topGrad.addColorStop(0.5, 'rgba(10, 16, 24, 0.0)');
  topGrad.addColorStop(1, 'rgba(42, 28, 16, 0.24)');
  ctx.fillStyle = topGrad;
  ctx.fillRect(0, 0, w, h);

  // Window Top Bar
  ctx.fillStyle = '#111923';
  ctx.fillRect(0, 0, w, 44);
  ctx.fillStyle = '#1e2c3b';
  ctx.fillRect(0, 44, w, 2);

  // Window control dots
  const dotColors = ['#ef5350', '#f5a623', '#4ade80'];
  dotColors.forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(24 + i * 20, 22, 6, 0, Math.PI * 2);
    ctx.fill();
  });

  ctx.fillStyle = '#e2edf8';
  ctx.font = 'bold 17px monospace';
  ctx.fillText('FADEL_DEV // IT WORKSTATION & PROJECT PREVIEW', 96, 28);

  // Live Perimeter Alert Pill (Top-Right)
  ctx.fillStyle = '#2d1414';
  ctx.fillRect(760, 10, 244, 26);
  ctx.strokeStyle = '#c84537';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(760, 10, 244, 26);
  ctx.fillStyle = Math.floor(tick * 2) % 2 === 0 ? '#ff5f52' : '#9c2d23';
  ctx.beginPath();
  ctx.arc(778, 23, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f8c4be';
  ctx.font = 'bold 13px monospace';
  ctx.fillText(`PERIMETER: ${zombieCount} ZOMBI AKTIF`, 792, 27);

  // --- LEFT SECTION: LIVE SELECTED PROJECT PREVIEW STAGE ---
  if (preview) {
    const { project, image, index, total } = preview;
    ctx.fillStyle = '#101822';
    ctx.fillRect(24, 66, 618, 424);
    ctx.strokeStyle = '#2d4760';
    ctx.lineWidth = 2;
    ctx.strokeRect(24, 66, 618, 424);

    // Big Live Screenshot Viewport
    const px = 38;
    const py = 80;
    const pw = 590;
    const ph = 264;
    ctx.fillStyle = '#070b10';
    ctx.fillRect(px, py, pw, ph);
    if (image) {
      drawImageCover(ctx, image, px, py, pw, ph);
    } else {
      ctx.fillStyle = '#152230';
      ctx.fillRect(px, py, pw, ph);
      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 24px monospace';
      ctx.fillText(project.title, px + 24, py + 138);
    }
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.25)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(px, py, pw, ph);

    ctx.fillStyle = 'rgba(9, 14, 20, 0.84)';
    ctx.fillRect(px + 10, py + 10, 178, 26);
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 13px monospace';
    ctx.fillText(`PRATINJAU #${String(index + 1).padStart(2, '0')} / ${total}`, px + 20, py + 28);

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 23px sans-serif';
    ctx.fillText(project.title, 38, 378);

    const isLive = project.status === 'active';
    ctx.fillStyle = isLive ? 'rgba(34, 197, 94, 0.22)' : 'rgba(148, 163, 184, 0.18)';
    ctx.fillRect(466, 358, 72, 24);
    ctx.fillStyle = isLive ? '#4ade80' : '#94a3b8';
    ctx.font = 'bold 12px monospace';
    ctx.fillText(isLive ? 'AKTIF' : 'ARSIP', 480, 374);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '12px monospace';
    ctx.fillText(project.date, 548, 374);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '14px sans-serif';
    const maxChars = 76;
    const d1 = project.description.slice(0, maxChars);
    const rest = project.description.slice(maxChars).trim();
    ctx.fillText(d1, 38, 405);
    if (rest) {
      ctx.fillText(rest.length > maxChars ? `${rest.slice(0, maxChars - 1)}…` : rest, 38, 425);
    }

    let tx = 38;
    ctx.font = 'bold 12px monospace';
    for (const tech of project.technologies.slice(0, 5)) {
      const tw = Math.ceil(ctx.measureText(tech).width) + 16;
      if (tx + tw > 626) break;
      ctx.fillStyle = '#182838';
      ctx.fillRect(tx, 442, tw, 24);
      ctx.strokeStyle = '#2d4b66';
      ctx.lineWidth = 1;
      ctx.strokeRect(tx, 442, tw, 24);
      ctx.fillStyle = '#7dd3fc';
      ctx.fillText(tech, tx + 8, 458);
      tx += tw + 8;
    }

    ctx.fillStyle = '#f5b056';
    ctx.font = 'bold 12px monospace';
    ctx.fillText('KLIK MONITOR / KARTU PAPAN DI ATAS UNTUK DETAIL & LINK LIVE', 38, 482);
  } else {
    ctx.fillStyle = '#0e1620';
    ctx.fillRect(24, 66, 618, 424);
    ctx.strokeStyle = '#1f2f40';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(24, 66, 618, 424);
    ctx.fillStyle = '#7dd3fc';
    ctx.font = 'bold 18px monospace';
    ctx.fillText('MEMUAT PRATINJAU PROYEK...', 184, 282);
  }

  // --- RIGHT SIDEBAR: OPERATOR & REAL-TIME TELEMETRY ---
  ctx.fillStyle = '#0d141d';
  ctx.fillRect(662, 66, 338, 424);
  ctx.strokeStyle = '#223344';
  ctx.lineWidth = 2;
  ctx.strokeRect(662, 66, 338, 424);

  ctx.fillStyle = '#f59e0b';
  ctx.font = 'bold 14px monospace';
  ctx.fillText('// OPERATOR STATUS', 680, 96);

  const infoLines = [
    ['NAMA ', 'Fadel M. Rifai, S.Kom'],
    ['ROLE ', 'IT Junior @ ISOmedik'],
    ['GELAR', 'S.Kom UNDIRA (2026)'],
    ['STACK', 'SQL · VB.Net · Rust · TS'],
    ['CERT ', '15 Codepolitan Verified'],
  ];
  infoLines.forEach(([k, v], i) => {
    const yy = 124 + i * 26;
    ctx.fillStyle = '#64748b';
    ctx.font = 'bold 13px monospace';
    ctx.fillText(k, 680, yy);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '13px monospace';
    ctx.fillText(v, 742, yy);
  });

  // Live Animated FPS / Frametime Telemetry Chart (IGT inspired!)
  ctx.fillStyle = '#070b10';
  ctx.fillRect(680, 266, 302, 118);
  ctx.strokeStyle = '#1e3346';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(680, 266, 302, 118);

  const fpsNow = Math.round(142 + Math.sin(tick * 2.1) * 5);
  const low1 = Math.round(118 + Math.cos(tick * 1.7) * 4);
  ctx.fillStyle = '#38bdf8';
  ctx.font = 'bold 13px monospace';
  ctx.fillText(`IGT TELEMETRY   ${fpsNow} FPS`, 692, 288);
  ctx.fillStyle = '#4ade80';
  ctx.font = '12px monospace';
  ctx.fillText(`1% LOW: ${low1}   GPU: 58°C`, 692, 306);

  // Grid lines
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
  ctx.lineWidth = 1;
  for (let gy = 322; gy <= 372; gy += 16) {
    ctx.beginPath();
    ctx.moveTo(690, gy);
    ctx.lineTo(972, gy);
    ctx.stroke();
  }

  // Animated sparkline
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  for (let s = 0; s < 36; s++) {
    const sx = 690 + s * 8;
    const wave =
      Math.sin(tick * 3.4 + s * 0.45) * 9 +
      Math.cos(tick * 5.1 + s * 0.85) * 4;
    const sy = 348 + wave;
    if (s === 0) ctx.moveTo(sx, sy);
    else ctx.lineTo(sx, sy);
  }
  ctx.stroke();

  // Bottom CLI Terminal Strip
  ctx.fillStyle = '#060a0e';
  ctx.fillRect(680, 400, 302, 74);
  ctx.strokeStyle = '#1c2b3a';
  ctx.strokeRect(680, 400, 302, 74);
  ctx.fillStyle = '#4ade80';
  ctx.font = '13px monospace';
  ctx.fillText('$ npx ohmycode --port 9966', 692, 424);
  ctx.fillStyle = '#94a3b8';
  ctx.fillText('> git + kanban UI ready', 692, 444);
  ctx.fillStyle = '#e2e8f0';
  ctx.fillText('> klik meja: buka 10 proyek', 692, 464);
  if (Math.floor(tick * 2) % 2 === 0) {
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(928, 452, 9, 14);
  }

  // Subtle CRT/LCD pixel scanline sheen
  ctx.fillStyle = 'rgba(0, 0, 0, 0.12)';
  for (let y = 0; y < h; y += 4) {
    ctx.fillRect(0, y, w, 1);
  }

  tex.update();
}

function createDevMonitorCodeTexture(scene: Scene): DynamicTexture {
  const tex = new DynamicTexture('dev_code_tex', { width: 512, height: 512 }, scene, true);
  const ctx = tex.getContext() as CanvasRenderingContext2D;
  const w = 512;
  const h = 512;

  ctx.fillStyle = '#0b1017';
  ctx.fillRect(0, 0, w, h);

  // Editor Tab Bar
  ctx.fillStyle = '#121a24';
  ctx.fillRect(0, 0, w, 34);
  ctx.fillStyle = '#0b1017';
  ctx.fillRect(0, 0, 168, 34);
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(0, 0, 168, 3);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 13px monospace';
  ctx.fillText('presentmon.rs', 18, 22);
  ctx.fillStyle = '#64748b';
  ctx.fillText('reconcile.sql', 186, 22);
  ctx.fillText('ohmycode.ts', 332, 22);

  // Gutter
  ctx.fillStyle = '#0e141d';
  ctx.fillRect(0, 34, 42, 336);

  const codeLines: Array<[string, string]> = [
    ['// In Game Tracker: Win32 ETW Sampler', '#64748b'],
    ['pub fn sample_etw_frame(pid: u32) -> Metrics {', '#7dd3fc'],
    ['  let delta_ms = presentmon::next_ms(pid);', '#e2e8f0'],
    ['  let fps = (1000.0 / delta_ms).min(999.0);', '#a5f3fc'],
    ['  overlay::push_hud(fps, gpu::temp_c());', '#fde68a'],
    ['  Metrics { fps, low_1pct: calc_low() }', '#86efac'],
    ['}', '#7dd3fc'],
    ['', '#64748b'],
    ['-- ISOmedik IT Junior: Finance Reconcile SQL', '#64748b'],
    ['SELECT c.claim_no, h.rs_name,', '#c084fc'],
    ['  (c.billed_amt - h.paid_amt) AS variance', '#e2e8f0'],
    ['FROM claims_daily c', '#c084fc'],
    ['JOIN hospital_ledger h ON h.id = c.rs_id', '#7dd3fc'],
    ['WHERE c.status = \'VERIFIED\'', '#86efac'],
    ['ORDER BY variance DESC LIMIT 50;', '#c084fc'],
  ];

  ctx.font = '13px monospace';
  codeLines.forEach(([line, color], idx) => {
    const y = 58 + idx * 20;
    ctx.fillStyle = '#475569';
    ctx.fillText(String(idx + 1).padStart(2, ' '), 10, y);
    ctx.fillStyle = color;
    ctx.fillText(line, 52, y);
  });

  // Integrated Terminal Drawer (Bottom)
  ctx.fillStyle = '#070a0f';
  ctx.fillRect(0, 368, w, 144);
  ctx.fillStyle = '#1e2c3d';
  ctx.fillRect(0, 368, w, 2);

  ctx.fillStyle = '#f59e0b';
  ctx.font = 'bold 12px monospace';
  ctx.fillText('TERMINAL  ·  BASH / POWERSHELL  ·  NODE v22', 14, 390);

  const termLines: Array<[string, string]> = [
    ['$ cargo build --release --bin igt', '#4ade80'],
    ['  Finished release target(s) in 2.41s', '#94a3b8'],
    ['$ npx ohmycode --port 9966', '#38bdf8'],
    ['  [ok] Git & Kanban ready at :9966', '#cbd5e1'],
    ['$ sqlplus isomedik/prod @audit_claims.sql', '#f59e0b'],
  ];
  ctx.font = '13px monospace';
  termLines.forEach(([txt, col], idx) => {
    ctx.fillStyle = col;
    ctx.fillText(txt, 14, 414 + idx * 20);
  });

  tex.update();
  return tex;
}

function createLaptopScreenTexture(scene: Scene): DynamicTexture {
  const tex = new DynamicTexture('laptop_screen_tex', { width: 512, height: 256 }, scene, true);
  const ctx = tex.getContext() as CanvasRenderingContext2D;

  const drawFrame = (img?: HTMLImageElement) => {
    ctx.fillStyle = '#0c121a';
    ctx.fillRect(0, 0, 512, 256);

    // Browser bar
    ctx.fillStyle = '#16202c';
    ctx.fillRect(0, 0, 512, 30);
    ctx.fillStyle = '#0a0f16';
    ctx.fillRect(68, 6, 390, 18);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '11px monospace';
    ctx.fillText('https://lungaresume.vercel.app  ·  AI Resume Builder', 78, 19);

    if (img) {
      drawImageCover(ctx, img, 0, 30, 512, 226);
    } else {
      ctx.fillStyle = '#121d2b';
      ctx.fillRect(0, 30, 512, 226);
      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText('Lunga Resume: AI CV Builder', 94, 140);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '13px monospace';
      ctx.fillText('Next.js · TypeScript · ATS-Friendly', 112, 168);
    }
    tex.update();
  };

  drawFrame();

  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => drawFrame(img);
  img.src = '/project/lungaresume.png';

  return tex;
}

function createMotherboardPcbTexture(scene: Scene): DynamicTexture {
  const size = 256;
  const tex = new DynamicTexture('mobo_pcb_tex', size, scene, true);
  const ctx = tex.getContext() as CanvasRenderingContext2D;
  const rand = seededRandom(9012);

  // Dark matte emerald-slate PCB base
  ctx.fillStyle = '#10291c';
  ctx.fillRect(0, 0, size, size);

  // Fine copper/gold circuit traces
  ctx.strokeStyle = 'rgba(78, 168, 114, 0.32)';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 42; i++) {
    const x1 = rand() * size;
    const y1 = rand() * size;
    const xm = x1 + (rand() - 0.5) * 70;
    const ym = y1;
    const x2 = xm + (rand() - 0.5) * 40;
    const y2 = y1 + (rand() - 0.5) * 70;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(xm, ym);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  // VRM heatsink blocks (top & left of CPU)
  ctx.fillStyle = '#22282d';
  ctx.fillRect(22, 14, 128, 22);
  ctx.fillRect(14, 42, 24, 96);
  ctx.strokeStyle = '#525e66';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(22, 14, 128, 22);
  ctx.strokeRect(14, 42, 24, 96);

  // CPU Socket frame
  ctx.fillStyle = '#1b2024';
  ctx.fillRect(58, 52, 76, 76);
  ctx.strokeStyle = '#a3aeb5';
  ctx.lineWidth = 3;
  ctx.strokeRect(62, 56, 68, 68);
  ctx.fillStyle = '#6c777e';
  ctx.fillRect(72, 66, 48, 48);

  // 4 Vertical DDR DIMM RAM slots (right of CPU)
  for (let r = 0; r < 4; r++) {
    ctx.fillStyle = r % 2 === 0 ? '#111619' : '#2a343b';
    ctx.fillRect(156 + r * 15, 36, 9, 108);
    ctx.fillStyle = '#c9a24b';
    ctx.fillRect(158 + r * 15, 42, 5, 96);
  }

  // 2 Horizontal PCIe x16 Slots
  for (let p = 0; p < 2; p++) {
    const py = 160 + p * 36;
    ctx.fillStyle = '#15191c';
    ctx.fillRect(28, py, 124, 14);
    ctx.strokeStyle = '#b0bac0';
    ctx.lineWidth = 2;
    ctx.strokeRect(28, py, 124, 14);
  }

  // Chipset heatsink bottom right
  ctx.fillStyle = '#20262b';
  ctx.fillRect(168, 174, 68, 56);
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(172, 178, 60, 48);
  ctx.fillStyle = '#d4e2ec';
  ctx.font = 'bold 11px monospace';
  ctx.fillText('IT-LAB', 180, 206);

  // CR2032 CMOS coin battery
  ctx.fillStyle = '#b9c4ca';
  ctx.beginPath();
  ctx.arc(138, 224, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#4a555c';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Golden SMD capacitors & mounting holes
  for (let c = 0; c < 18; c++) {
    ctx.fillStyle = c % 2 === 0 ? '#b7903d' : '#859299';
    ctx.beginPath();
    ctx.arc(46 + (c % 6) * 8, 42, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }

  tex.update();
  return tex;
}

function createServerFrontPanelTexture(scene: Scene): DynamicTexture {
  const tex = new DynamicTexture('server_front_tex', { width: 512, height: 256 }, scene, true);
  const ctx = tex.getContext() as CanvasRenderingContext2D;

  // Brushed dark steel rack faceplate
  ctx.fillStyle = '#181c20';
  ctx.fillRect(0, 0, 512, 256);

  // Top & bottom subtle bevel rails
  ctx.fillStyle = '#2a3036';
  ctx.fillRect(0, 0, 512, 10);
  ctx.fillRect(0, 246, 512, 10);

  // Rack ears left & right
  ctx.fillStyle = '#262c32';
  ctx.fillRect(0, 10, 28, 236);
  ctx.fillRect(484, 10, 28, 236);
  for (const ex of [14, 498]) {
    for (const ey of [44, 128, 212]) {
      ctx.fillStyle = '#090b0d';
      ctx.beginPath();
      ctx.arc(ex, ey, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#65717a';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }

  // 8 Hot-Swap Drive Bays (4 cols x 2 rows)
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 4; col++) {
      const bx = 42 + col * 86;
      const by = 48 + row * 94;
      ctx.fillStyle = '#0f1215';
      ctx.fillRect(bx, by, 78, 82);
      ctx.strokeStyle = '#363f47';
      ctx.lineWidth = 2;
      ctx.strokeRect(bx, by, 78, 82);

      // Drive vent grille dots
      ctx.fillStyle = '#22282e';
      for (let vy = by + 12; vy < by + 68; vy += 10) {
        ctx.fillRect(bx + 8, vy, 46, 5);
      }

      // Red/cyan latch handle
      ctx.fillStyle = col === 0 ? '#a83428' : '#266185';
      ctx.fillRect(bx + 60, by + 14, 10, 54);
    }
  }

  // Right-side ventilation & stenciled node badge
  ctx.fillStyle = '#111519';
  ctx.fillRect(394, 48, 80, 176);
  ctx.strokeStyle = '#2c353d';
  ctx.strokeRect(394, 48, 80, 176);

  ctx.fillStyle = '#38bdf8';
  ctx.font = 'bold 13px monospace';
  ctx.fillText('NODE-IT', 404, 74);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '11px monospace';
  ctx.fillText('SQL / DB', 404, 96);
  ctx.fillText('RUST', 404, 114);
  ctx.fillText('LARAVEL', 404, 132);
  ctx.fillText('NEXT.JS', 404, 150);
  ctx.fillStyle = '#4ade80';
  ctx.fillText('ONLINE', 404, 198);

  // Header strip silkscreen
  ctx.fillStyle = '#cbd5e1';
  ctx.font = 'bold 14px monospace';
  ctx.fillText('RACKMOUNT SERVER 2U // FADEL-LAB // RAID-10', 42, 32);

  tex.update();
  return tex;
}

function createNetworkSwitchTexture(scene: Scene): DynamicTexture {
  const tex = new DynamicTexture('net_switch_tex', { width: 512, height: 128 }, scene, true);
  const ctx = tex.getContext() as CanvasRenderingContext2D;

  ctx.fillStyle = '#1c2228';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#394550';
  ctx.lineWidth = 3;
  ctx.strokeRect(2, 2, 508, 124);

  ctx.fillStyle = '#38bdf8';
  ctx.font = 'bold 13px monospace';
  ctx.fillText('CAT6 GIGABIT SWITCH 24P // BUNKER-LAN', 22, 26);

  // 2 rows x 12 RJ45 Ethernet ports
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 12; col++) {
      const px = 22 + col * 30;
      const py = 40 + row * 38;
      ctx.fillStyle = '#080a0c';
      ctx.fillRect(px, py, 22, 26);
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(px, py, 22, 26);
      // Tiny gold contact pins
      ctx.fillStyle = '#c89e40';
      ctx.fillRect(px + 4, py + 4, 14, 4);
    }
  }

  // 4 SFP uplink cages right side
  for (let s = 0; s < 4; s++) {
    const sx = 398 + (s % 2) * 44;
    const sy = 40 + Math.floor(s / 2) * 38;
    ctx.fillStyle = '#0c1116';
    ctx.fillRect(sx, sy, 34, 26);
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2;
    ctx.strokeRect(sx, sy, 34, 26);
  }

  tex.update();
  return tex;
}

function createUpsScreenTexture(scene: Scene): DynamicTexture {
  const tex = new DynamicTexture('ups_screen_tex', { width: 256, height: 128 }, scene, true);
  const ctx = tex.getContext() as CanvasRenderingContext2D;

  ctx.fillStyle = '#061a1e';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = '#22b8cf';
  ctx.lineWidth = 3;
  ctx.strokeRect(6, 6, 244, 116);

  ctx.fillStyle = '#66e3f5';
  ctx.font = 'bold 16px monospace';
  ctx.fillText('UPS 1500VA · GEN SYNC', 18, 32);

  ctx.fillStyle = '#a5f3fc';
  ctx.font = '15px monospace';
  ctx.fillText('AC: 220V  LOAD: 46%', 18, 62);
  ctx.fillStyle = '#4ade80';
  ctx.fillText('BATT: 94%  [ONLINE]', 18, 88);

  // Segmented battery bar
  for (let i = 0; i < 10; i++) {
    ctx.fillStyle = i < 9 ? '#4ade80' : '#1e3a3a';
    ctx.fillRect(18 + i * 22, 98, 18, 14);
  }

  tex.update();
  return tex;
}

function createMultimeterFaceTexture(scene: Scene): DynamicTexture {
  const tex = new DynamicTexture('multimeter_tex', { width: 256, height: 256 }, scene, true);
  const ctx = tex.getContext() as CanvasRenderingContext2D;

  // Rugged yellow bumper + dark face
  ctx.fillStyle = '#d4a024';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#1e2022';
  ctx.fillRect(18, 16, 220, 224);

  // Olive LCD Readout
  ctx.fillStyle = '#7e8f6b';
  ctx.fillRect(34, 28, 188, 62);
  ctx.strokeStyle = '#0f120e';
  ctx.lineWidth = 3;
  ctx.strokeRect(34, 28, 188, 62);
  ctx.fillStyle = '#111a0e';
  ctx.font = 'bold 34px monospace';
  ctx.fillText('12.04 V', 50, 70);
  ctx.font = 'bold 11px monospace';
  ctx.fillText('DC AUTO', 164, 42);

  // Rotary selector dial
  ctx.fillStyle = '#2e3338';
  ctx.beginPath();
  ctx.arc(128, 148, 42, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#d4a024';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#141618';
  ctx.save();
  ctx.translate(128, 148);
  ctx.rotate(-0.45);
  ctx.fillRect(-7, -36, 14, 72);
  ctx.fillStyle = '#f5f5f5';
  ctx.fillRect(-3, -34, 6, 14);
  ctx.restore();

  // Banana plug sockets bottom
  const plugs: Array<[number, string]> = [
    [68, '#b82a24'],
    [128, '#141618'],
    [188, '#b82a24'],
  ];
  for (const [px, col] of plugs) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(px, 214, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#090a0b';
    ctx.beginPath();
    ctx.arc(px, 214, 7, 0, Math.PI * 2);
    ctx.fill();
  }

  tex.update();
  return tex;
}

function createCurtainTexture(scene: Scene): {
  albedo: DynamicTexture;
  bump: DynamicTexture;
} {
  const size = 256;
  const albedo = new DynamicTexture('curtain_albedo', size, scene, true);
  const bump = new DynamicTexture('curtain_bump', size, scene, true);
  const ctx = albedo.getContext() as CanvasRenderingContext2D;
  const bCtx = bump.getContext() as CanvasRenderingContext2D;
  const rand = seededRandom(3319);

  // Aged dusty linen/canvas base
  ctx.fillStyle = '#6f6556';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Vertical cloth drape shading + fine woven crosshatch
  for (let x = 0; x < size; x += 4) {
    const fold = Math.sin((x / size) * Math.PI * 10) * 18;
    ctx.fillStyle =
      fold > 0
        ? `rgba(215, 200, 175, ${fold / 160})`
        : `rgba(18, 15, 12, ${-fold / 110})`;
    ctx.fillRect(x, 0, 4, size);

    const bv = Math.max(20, Math.min(235, 128 + fold * 4));
    bCtx.fillStyle = `rgb(${bv | 0},${bv | 0},${bv | 0})`;
    bCtx.fillRect(x, 0, 4, size);
  }

  // Fine linen weave
  ctx.fillStyle = 'rgba(20, 16, 12, 0.08)';
  for (let y = 0; y < size; y += 3) {
    ctx.fillRect(0, y, size, 1);
  }

  // Heavy grime & water stains near bottom hem
  const bottomGrime = ctx.createLinearGradient(0, size * 0.55, 0, size);
  bottomGrime.addColorStop(0, 'rgba(22, 18, 13, 0)');
  bottomGrime.addColorStop(1, 'rgba(18, 14, 10, 0.68)');
  ctx.fillStyle = bottomGrime;
  ctx.fillRect(0, size * 0.55, size, size * 0.45);

  // Dust & mildew blotches
  for (let i = 0; i < 24; i++) {
    const rx = rand() * size;
    const ry = rand() * size;
    const rr = 12 + rand() * 34;
    const g = ctx.createRadialGradient(rx, ry, 2, rx, ry, rr);
    g.addColorStop(0, `rgba(28, 22, 16, ${0.15 + rand() * 0.2})`);
    g.addColorStop(1, 'rgba(28, 22, 16, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(rx - rr, ry - rr, rr * 2, rr * 2);
  }

  albedo.update();
  bakeHeightToNormal(bump, 2.2);
  return { albedo, bump };
}

/**
 * Procedural dirty & rain-streaked window glass (dusty rim corners + vertical rain streaks)
 * so looking through the barricaded windows catches realistic firelight & moonlight refractions.
 */
function createGrimyGlassTextures(scene: Scene): {
  albedo: DynamicTexture;
  normal: DynamicTexture;
} {
  const size = 256;
  const albedo = new DynamicTexture('grimyGlass_albedo', size, scene, true);
  const normal = new DynamicTexture('grimyGlass_normal', size, scene, true);
  const ctx = albedo.getContext() as CanvasRenderingContext2D;
  const nCtx = normal.getContext() as CanvasRenderingContext2D;
  const rand = seededRandom(6109);

  ctx.clearRect(0, 0, size, size);
  nCtx.fillStyle = '#808080';
  nCtx.fillRect(0, 0, size, size);

  // Subtle dusty edge vignette so center glass stays clear for viewing zombies outside
  const edge = ctx.createRadialGradient(128, 128, 48, 128, 128, 175);
  edge.addColorStop(0, 'rgba(130, 145, 145, 0.08)');
  edge.addColorStop(0.65, 'rgba(110, 118, 114, 0.26)');
  edge.addColorStop(1, 'rgba(72, 66, 56, 0.58)');
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, size, size);

  // Grime smudges & condensation blotches
  for (let i = 0; i < 36; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 10 + rand() * 32;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, `rgba(125, 122, 112, ${0.06 + rand() * 0.14})`);
    g.addColorStop(1, 'rgba(125, 122, 112, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Vertical rainwater streaks & beaded droplets catching specular glints
  for (let s = 0; s < 42; s++) {
    const sx = rand() * size;
    const sy = rand() * size * 0.4;
    const len = 35 + rand() * 145;
    ctx.strokeStyle = `rgba(185, 205, 215, ${0.12 + rand() * 0.2})`;
    ctx.lineWidth = 1.0 + rand() * 1.4;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(sx + (rand() - 0.5) * 6, sy + len * 0.5, sx + (rand() - 0.5) * 4, sy + len);
    ctx.stroke();

    nCtx.strokeStyle = 'rgba(220, 220, 220, 0.72)';
    nCtx.lineWidth = 2.0;
    nCtx.beginPath();
    nCtx.moveTo(sx, sy);
    nCtx.lineTo(sx, sy + len);
    nCtx.stroke();

    // Bead at streak bottom
    nCtx.fillStyle = '#f0f0f0';
    nCtx.beginPath();
    nCtx.arc(sx, sy + len, 2.2, 0, Math.PI * 2);
    nCtx.fill();
  }

  albedo.hasAlpha = true;
  albedo.update();
  bakeHeightToNormal(normal, 2.6);
  return { albedo, normal };
}

type WeatheredStyle = 'yellowHazard' | 'oliveCrate' | 'redSteel' | 'darkSteel' | 'brushedSteel' | 'medkit' | 'rubber';

/**
 * Generates weathered industrial PBR texture sets (albedo + tangent-space normal + packed ORM)
 * with panel seams, rivets, chipped bare-metal edge wear, rust drips, grime & stencil markings
 * so zero props ever render as flat untextured solid-color blocks.
 */
function createWeatheredPropTextures(
  scene: Scene,
  name: string,
  baseRgb: [number, number, number],
  style: WeatheredStyle,
  seed: number
): { albedo: DynamicTexture; bump: DynamicTexture; orm: DynamicTexture } {
  const size = 256;
  const albedo = new DynamicTexture(`${name}_albedo`, size, scene, true);
  const bump = new DynamicTexture(`${name}_bump`, size, scene, true);
  const orm = new DynamicTexture(`${name}_orm`, size, scene, true);
  const ctx = albedo.getContext() as CanvasRenderingContext2D;
  const bCtx = bump.getContext() as CanvasRenderingContext2D;
  const oCtx = orm.getContext() as CanvasRenderingContext2D;
  const rand = seededRandom(seed);

  const isBareMetal = style === 'darkSteel' || style === 'brushedSteel';
  const baseRough = style === 'brushedSteel' ? 76 : style === 'darkSteel' ? 124 : style === 'rubber' ? 228 : style === 'medkit' ? 122 : 148;
  const baseMetal = style === 'brushedSteel' ? 236 : style === 'darkSteel' ? 210 : 12;

  ctx.fillStyle = `rgb(${baseRgb[0]},${baseRgb[1]},${baseRgb[2]})`;
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);
  oCtx.fillStyle = `rgb(245,${baseRough},${baseMetal})`;
  oCtx.fillRect(0, 0, size, size);

  // Subtle surface grain / mottled paint variation
  for (let i = 0; i < 420; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 3 + rand() * 20;
    const delta = ((rand() - 0.5) * 34) | 0;
    const cr = Math.max(8, Math.min(245, baseRgb[0] + delta));
    const cg = Math.max(8, Math.min(245, baseRgb[1] + delta));
    const cb = Math.max(8, Math.min(245, baseRgb[2] + delta));
    ctx.fillStyle = `rgba(${cr},${cg},${cb},${0.16 + rand() * 0.22})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    const bv = 104 + ((rand() * 48) | 0);
    bCtx.fillStyle = `rgba(${bv},${bv},${bv},0.22)`;
    bCtx.fillRect(x, y, style === 'brushedSteel' || style === 'darkSteel' ? 24 : 4, 2);
  }

  // Style-specific industrial details
  if (style === 'yellowHazard') {
    // Diagonal black caution stripe band across lower trim
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, size - 48, size, 40);
    ctx.clip();
    ctx.fillStyle = '#1a1814';
    for (let sx = -64; sx < size + 64; sx += 28) {
      ctx.beginPath();
      ctx.moveTo(sx, size - 48);
      ctx.lineTo(sx + 14, size - 48);
      ctx.lineTo(sx - 6, size - 8);
      ctx.lineTo(sx - 20, size - 8);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    // Stamped cooling louver slits
    for (let ly = 36; ly < 156; ly += 16) {
      ctx.fillStyle = 'rgba(18, 15, 11, 0.72)';
      ctx.fillRect(34, ly, size - 68, 6);
      bCtx.fillStyle = '#1c1c1c';
      bCtx.fillRect(34, ly, size - 68, 6);
      bCtx.fillStyle = '#dcdcdc';
      bCtx.fillRect(34, ly + 6, size - 68, 2);
      oCtx.fillStyle = 'rgb(70, 240, 10)';
      oCtx.fillRect(34, ly, size - 68, 6);
    }
  } else if (style === 'oliveCrate') {
    // Stamped military reinforcement ribs + white stencil markings
    for (const ry of [44, 128, 212]) {
      ctx.fillStyle = 'rgba(20, 24, 16, 0.36)';
      ctx.fillRect(16, ry, size - 32, 12);
      bCtx.fillStyle = '#d4d4d4';
      bCtx.fillRect(16, ry, size - 32, 8);
      bCtx.fillStyle = '#383838';
      bCtx.fillRect(16, ry + 8, size - 32, 4);
    }
    ctx.fillStyle = 'rgba(222, 214, 188, 0.56)';
    ctx.font = 'bold 20px monospace';
    ctx.fillText('IT-OPS // 04', 44, 102);
    ctx.font = 'bold 12px monospace';
    ctx.fillText('SPARE PARTS · HANDLE DRY', 36, 174);
  } else if (style === 'redSteel') {
    // Embossed X reinforcement stamp (jerrycan / toolbox steel wall)
    ctx.strokeStyle = 'rgba(42, 12, 10, 0.45)';
    ctx.lineWidth = 10;
    bCtx.strokeStyle = '#303030';
    bCtx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(34, 34);
    ctx.lineTo(size - 34, size - 34);
    ctx.moveTo(size - 34, 34);
    ctx.lineTo(34, size - 34);
    ctx.stroke();
    bCtx.beginPath();
    bCtx.moveTo(34, 34);
    bCtx.lineTo(size - 34, size - 34);
    bCtx.moveTo(size - 34, 34);
    bCtx.lineTo(34, size - 34);
    bCtx.stroke();
  } else if (style === 'medkit') {
    // Subtle corner wear, seam & medical stencil
    ctx.strokeStyle = 'rgba(72, 68, 60, 0.45)';
    ctx.lineWidth = 3;
    ctx.strokeRect(10, 10, size - 20, size - 20);
    ctx.fillStyle = 'rgba(130, 36, 30, 0.55)';
    ctx.font = 'bold 14px monospace';
    ctx.fillText('FIRST AID · P3K', 56, 232);
  } else if (style === 'rubber') {
    // Fine pebbled grip pattern
    for (let y = 4; y < size; y += 8) {
      for (let x = 4; x < size; x += 8) {
        const v = 95 + ((rand() * 70) | 0);
        bCtx.fillStyle = `rgb(${v},${v},${v})`;
        bCtx.fillRect(x, y, 4, 4);
      }
    }
  }

  // Welded panel border, corner rivets & grime AO vignette
  if (style !== 'rubber') {
    ctx.strokeStyle = 'rgba(16, 14, 11, 0.65)';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, size - 8, size - 8);
    bCtx.strokeStyle = '#242424';
    bCtx.lineWidth = 4;
    bCtx.strokeRect(4, 4, size - 8, size - 8);
    oCtx.strokeStyle = 'rgb(95, 225, 16)';
    oCtx.lineWidth = 6;
    oCtx.strokeRect(4, 4, size - 8, size - 8);

    // Chipped bare-steel edge wear exposing shiny grey metal along perimeter
    if (!isBareMetal) {
      for (let e = 0; e < 34; e++) {
        const horiz = rand() > 0.5;
        const ex = horiz ? rand() * size : rand() > 0.5 ? 5 : size - 9;
        const ey = horiz ? (rand() > 0.5 ? 5 : size - 9) : rand() * size;
        const ew = horiz ? 4 + rand() * 14 : 3;
        const eh = horiz ? 3 : 4 + rand() * 14;
        ctx.fillStyle = rand() > 0.35 ? 'rgba(138, 144, 148, 0.72)' : 'rgba(92, 42, 20, 0.75)';
        ctx.fillRect(ex, ey, ew, eh);
        oCtx.fillStyle = 'rgb(220, 72, 225)';
        oCtx.fillRect(ex, ey, ew, eh);
      }
    }

    // Rivet bolts along border
    for (let r = 24; r < size - 16; r += 36) {
      for (const [rx, ry] of [[r, 12], [r, size - 12], [12, r], [size - 12, r]]) {
        ctx.fillStyle = 'rgba(20, 18, 15, 0.58)';
        ctx.beginPath();
        ctx.arc(rx, ry, 2.6, 0, Math.PI * 2);
        ctx.fill();
        bCtx.fillStyle = '#e8e8e8';
        bCtx.beginPath();
        bCtx.arc(rx, ry, 2.4, 0, Math.PI * 2);
        bCtx.fill();
      }
    }
  }

  // Dirty grime & oil drips concentrated near bottom edges
  const bottomDirt = ctx.createLinearGradient(0, size * 0.55, 0, size);
  bottomDirt.addColorStop(0, 'rgba(18, 14, 10, 0)');
  bottomDirt.addColorStop(1, 'rgba(18, 14, 10, 0.42)');
  ctx.fillStyle = bottomDirt;
  ctx.fillRect(0, size * 0.55, size, size * 0.45);

  albedo.update();
  bakeHeightToNormal(bump, 2.3);
  orm.update();
  albedo.wrapU = albedo.wrapV = Texture.WRAP_ADDRESSMODE;
  bump.wrapU = bump.wrapV = Texture.WRAP_ADDRESSMODE;
  orm.wrapU = orm.wrapV = Texture.WRAP_ADDRESSMODE;
  return { albedo, bump, orm };
}

function createBarkAlbedoTexture(scene: Scene): DynamicTexture {
  const size = 256;
  const tex = new DynamicTexture('dead_bark_albedo', size, scene, true);
  const ctx = tex.getContext() as CanvasRenderingContext2D;
  const rand = seededRandom(5521);

  ctx.fillStyle = '#3a3128';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 160; i++) {
    const x = rand() * size;
    const dark = rand() > 0.4;
    ctx.strokeStyle = dark
      ? `rgba(18, 14, 10, ${0.32 + rand() * 0.45})`
      : `rgba(105, 92, 74, ${0.18 + rand() * 0.25})`;
    ctx.lineWidth = 1.4 + rand() * 3.2;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.bezierCurveTo(x + (rand() - 0.5) * 16, size * 0.35, x + (rand() - 0.5) * 16, size * 0.7, x, size);
    ctx.stroke();
  }
  tex.wrapU = tex.wrapV = Texture.WRAP_ADDRESSMODE;
  tex.uScale = 2;
  tex.vScale = 3;
  tex.update();
  return tex;
}

function createEsdMatTextures(scene: Scene): { albedo: DynamicTexture; bump: DynamicTexture } {
  const w = 512;
  const h = 256;
  const albedo = new DynamicTexture('esd_mat_albedo', { width: w, height: h }, scene, true);
  const bump = new DynamicTexture('esd_mat_bump', { width: w, height: h }, scene, true);
  const ctx = albedo.getContext() as CanvasRenderingContext2D;
  const bCtx = bump.getContext() as CanvasRenderingContext2D;
  const rand = seededRandom(4217);

  // Dark muted slate-teal anti-static silicone mat (not bright neon cyan!)
  ctx.fillStyle = '#24414a';
  ctx.fillRect(0, 0, w, h);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, w, h);

  // Outer raised silicone rim + molded top magnetic screw tray cells
  ctx.strokeStyle = '#182c33';
  ctx.lineWidth = 6;
  ctx.strokeRect(5, 5, w - 10, h - 10);
  bCtx.strokeStyle = '#e0e0e0';
  bCtx.lineWidth = 6;
  bCtx.strokeRect(5, 5, w - 10, h - 10);

  for (let i = 0; i < 8; i++) {
    const cx = 18 + i * 58;
    ctx.fillStyle = '#1b3138';
    ctx.fillRect(cx, 16, 48, 38);
    ctx.strokeStyle = '#335964';
    ctx.lineWidth = 2;
    ctx.strokeRect(cx, 16, 48, 38);
    bCtx.fillStyle = '#303030';
    bCtx.fillRect(cx, 16, 48, 38);
    bCtx.strokeStyle = '#d8d8d8';
    bCtx.lineWidth = 2;
    bCtx.strokeRect(cx, 16, 48, 38);
  }

  // Metric repair grid + bottom ruler scale + ESD badge
  ctx.strokeStyle = 'rgba(155, 205, 215, 0.22)';
  ctx.lineWidth = 1;
  for (let gx = 24; gx < w - 20; gx += 20) {
    ctx.beginPath();
    ctx.moveTo(gx, 66);
    ctx.lineTo(gx, h - 26);
    ctx.stroke();
  }
  for (let gy = 66; gy <= h - 26; gy += 20) {
    ctx.beginPath();
    ctx.moveTo(24, gy);
    ctx.lineTo(w - 24, gy);
    ctx.stroke();
  }
  // Ruler ticks along lower margin
  ctx.strokeStyle = 'rgba(205, 228, 232, 0.52)';
  for (let rx = 24; rx < w - 24; rx += 8) {
    const major = (rx - 24) % 40 === 0;
    ctx.beginPath();
    ctx.moveTo(rx, h - 12);
    ctx.lineTo(rx, h - (major ? 22 : 17));
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(200, 225, 230, 0.55)';
  ctx.font = 'bold 12px monospace';
  ctx.fillText('ESD SAFE · 500°C HEAT RESISTANT · IT-REPAIR', 28, h - 32);

  // Realistic solder flux & scorch wear patches
  for (let s = 0; s < 14; s++) {
    const sx = 40 + rand() * (w - 80);
    const sy = 74 + rand() * (h - 110);
    const sr = 10 + rand() * 24;
    const g = ctx.createRadialGradient(sx, sy, 1, sx, sy, sr);
    g.addColorStop(0, 'rgba(18, 16, 13, 0.34)');
    g.addColorStop(1, 'rgba(18, 16, 13, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(sx - sr, sy - sr, sr * 2, sr * 2);
  }

  albedo.update();
  bakeHeightToNormal(bump, 2.2);
  return { albedo, bump };
}

function createCat6CableTextures(scene: Scene): { albedo: DynamicTexture; bump: DynamicTexture } {
  const size = 128;
  const albedo = new DynamicTexture('cat6_albedo', size, scene, true);
  const bump = new DynamicTexture('cat6_bump', size, scene, true);
  const ctx = albedo.getContext() as CanvasRenderingContext2D;
  const bCtx = bump.getContext() as CanvasRenderingContext2D;
  const rand = seededRandom(3197);

  // Muted industrial cobalt-slate PVC cable jacket (never bright baby-blue plastic)
  ctx.fillStyle = '#264d73';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Diagonal twisted-pair jacket ribs & subtle dust grime
  for (let i = -size; i < size * 2; i += 10) {
    ctx.strokeStyle = 'rgba(12, 22, 34, 0.28)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + size, size);
    ctx.stroke();

    bCtx.strokeStyle = '#505050';
    bCtx.lineWidth = 3;
    bCtx.beginPath();
    bCtx.moveTo(i, 0);
    bCtx.lineTo(i + size, size);
    bCtx.stroke();
  }
  for (let d = 0; d < 90; d++) {
    ctx.fillStyle = `rgba(38, 34, 28, ${0.12 + rand() * 0.2})`;
    ctx.fillRect(rand() * size, rand() * size, 6 + rand() * 14, 3 + rand() * 6);
  }

  albedo.update();
  bakeHeightToNormal(bump, 1.9);
  albedo.wrapU = albedo.wrapV = Texture.WRAP_ADDRESSMODE;
  bump.wrapU = bump.wrapV = Texture.WRAP_ADDRESSMODE;
  albedo.uScale = bump.uScale = 4;
  albedo.vScale = bump.vScale = 2;
  return { albedo, bump };
}

function createHardwareBoxTextures(
  scene: Scene,
  kind: 'gpu' | 'mobo'
): { albedo: DynamicTexture; bump: DynamicTexture } {
  const size = 256;
  const albedo = new DynamicTexture(`hwBox_${kind}_albedo`, size, scene, true);
  const bump = new DynamicTexture(`hwBox_${kind}_bump`, size, scene, true);
  const ctx = albedo.getContext() as CanvasRenderingContext2D;
  const bCtx = bump.getContext() as CanvasRenderingContext2D;
  const rand = seededRandom(kind === 'gpu' ? 6111 : 6119);

  // Matte printed retail carton (dark obsidian GPU box vs weathered kraft-slate Motherboard box)
  ctx.fillStyle = kind === 'gpu' ? '#1c2024' : '#3d3933';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Corrugated cardboard subtle horizontal grain
  for (let y = 0; y < size; y += 4) {
    ctx.fillStyle = y % 8 === 0 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.06)';
    ctx.fillRect(0, y, size, 2);
    bCtx.fillStyle = y % 8 === 0 ? '#929292' : '#707070';
    bCtx.fillRect(0, y, size, 2);
  }

  // Printed accent stripe & hardware spec typography
  ctx.fillStyle = kind === 'gpu' ? '#b85c1c' : '#2f5d78';
  ctx.fillRect(0, 22, size, 28);
  ctx.fillStyle = '#e8e4dc';
  ctx.font = 'bold 17px monospace';
  ctx.fillText(kind === 'gpu' ? 'RTX-LAB // GPU SPARE' : 'ATX-PRO // MAINBOARD', 16, 42);

  // Stylized schematic box graphic
  ctx.strokeStyle = kind === 'gpu' ? 'rgba(220, 128, 56, 0.55)' : 'rgba(130, 185, 215, 0.55)';
  ctx.lineWidth = 2;
  ctx.strokeRect(18, 66, 220, 96);
  ctx.fillStyle = 'rgba(20, 24, 28, 0.5)';
  ctx.fillRect(22, 70, 212, 88);
  if (kind === 'gpu') {
    for (const cx of [78, 178]) {
      ctx.strokeStyle = '#6c767e';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, 114, 30, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else {
    ctx.strokeStyle = '#7c8e99';
    ctx.strokeRect(44, 84, 52, 52);
    for (let r = 0; r < 4; r++) ctx.fillRect(114 + r * 12, 84, 6, 56);
    ctx.strokeRect(174, 92, 42, 42);
  }

  // Shipping barcode sticker + transparent amber packing tape across middle seam
  ctx.fillStyle = '#d4cbb8';
  ctx.fillRect(18, 182, 92, 48);
  ctx.fillStyle = '#141414';
  for (let bx = 24; bx < 104; bx += 4) {
    ctx.fillRect(bx, 188, (bx % 8 === 0 ? 2.5 : 1.2), 26);
  }
  ctx.font = 'bold 9px monospace';
  ctx.fillText(kind === 'gpu' ? 'SN-GPU-8842' : 'SN-ATX-4091', 24, 224);

  // Scuffed kraft-brown corner wear & packing tape strip
  ctx.fillStyle = 'rgba(154, 122, 76, 0.34)';
  ctx.fillRect(0, size / 2 - 12, size, 24);
  bCtx.fillStyle = '#b4b4b4';
  bCtx.fillRect(0, size / 2 - 12, size, 24);

  ctx.strokeStyle = 'rgba(136, 114, 84, 0.45)';
  ctx.lineWidth = 5;
  ctx.strokeRect(3, 3, size - 6, size - 6);
  bCtx.strokeStyle = '#282828';
  bCtx.lineWidth = 4;
  bCtx.strokeRect(3, 3, size - 6, size - 6);

  for (let g = 0; g < 18; g++) {
    const gx = rand() * size;
    const gy = rand() * size;
    const gr = 12 + rand() * 26;
    const dg = ctx.createRadialGradient(gx, gy, 2, gx, gy, gr);
    dg.addColorStop(0, 'rgba(16, 14, 11, 0.28)');
    dg.addColorStop(1, 'rgba(16, 14, 11, 0)');
    ctx.fillStyle = dg;
    ctx.fillRect(gx - gr, gy - gr, gr * 2, gr * 2);
  }

  albedo.update();
  bakeHeightToNormal(bump, 2.0);
  return { albedo, bump };
}

function createSolderStationFaceTexture(scene: Scene): DynamicTexture {
  const tex = new DynamicTexture('solder_face_tex', { width: 256, height: 128 }, scene, true);
  const ctx = tex.getContext() as CanvasRenderingContext2D;

  ctx.fillStyle = '#181c20';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = '#48525a';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 248, 120);

  // Digital temperature LED readout
  ctx.fillStyle = '#090b0c';
  ctx.fillRect(18, 18, 112, 46);
  ctx.strokeStyle = '#364048';
  ctx.lineWidth = 2;
  ctx.strokeRect(18, 18, 112, 46);
  ctx.fillStyle = '#f59e0b';
  ctx.font = 'bold 28px monospace';
  ctx.fillText('350°C', 28, 50);

  // Rotary knob markings right side
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(192, 64, 34, Math.PI * 0.75, Math.PI * 2.25);
  ctx.stroke();
  ctx.fillStyle = '#2d3338';
  ctx.beginPath();
  ctx.arc(192, 64, 24, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(192, 64);
  ctx.lineTo(208, 48);
  ctx.stroke();

  // Power rocker switch & iron connector jack
  ctx.fillStyle = '#a82820';
  ctx.fillRect(24, 80, 34, 26);
  ctx.fillStyle = '#0d0f11';
  ctx.beginPath();
  ctx.arc(96, 93, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#7c8790';
  ctx.lineWidth = 2;
  ctx.stroke();

  tex.update();
  return tex;
}

function createPcMeshGrilleTextures(scene: Scene): {
  albedo: DynamicTexture;
  bump: DynamicTexture;
  orm: DynamicTexture;
} {
  const size = 256;
  const albedo = new DynamicTexture('pcMesh_albedo', size, scene, true);
  const bump = new DynamicTexture('pcMesh_bump', size, scene, true);
  const orm = new DynamicTexture('pcMesh_orm', size, scene, true);
  const ctx = albedo.getContext() as CanvasRenderingContext2D;
  const bCtx = bump.getContext() as CanvasRenderingContext2D;
  const oCtx = orm.getContext() as CanvasRenderingContext2D;

  ctx.fillStyle = '#23272b';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#c8c8c8';
  bCtx.fillRect(0, 0, size, size);
  oCtx.fillStyle = 'rgb(225, 132, 196)';
  oCtx.fillRect(0, 0, size, size);

  // Dark recessed honeycomb / perforated airflow mesh
  const step = 12;
  for (let row = 0; row < size / step; row++) {
    const y = row * step + 6;
    const xOff = row % 2 === 0 ? 0 : step / 2;
    for (let x = xOff + 6; x < size; x += step) {
      ctx.fillStyle = '#07090b';
      ctx.beginPath();
      ctx.arc(x, y, 3.6, 0, Math.PI * 2);
      ctx.fill();
      bCtx.fillStyle = '#181818';
      bCtx.beginPath();
      bCtx.arc(x, y, 4.0, 0, Math.PI * 2);
      bCtx.fill();
      oCtx.fillStyle = 'rgb(45, 250, 0)';
      oCtx.beginPath();
      oCtx.arc(x, y, 4.2, 0, Math.PI * 2);
      oCtx.fill();
    }
  }
  // Outer steel bezel frame
  ctx.strokeStyle = '#383f46';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, size - 10, size - 10);
  bCtx.strokeStyle = '#e8e8e8';
  bCtx.lineWidth = 10;
  bCtx.strokeRect(5, 5, size - 10, size - 10);

  albedo.update();
  bakeHeightToNormal(bump, 2.8);
  orm.update();
  return { albedo, bump, orm };
}

function createDeskMatTextures(scene: Scene): { albedo: DynamicTexture; bump: DynamicTexture } {
  const w = 512;
  const h = 256;
  const albedo = new DynamicTexture('deskMat_albedo', { width: w, height: h }, scene, true);
  const bump = new DynamicTexture('deskMat_bump', { width: w, height: h }, scene, true);
  const ctx = albedo.getContext() as CanvasRenderingContext2D;
  const bCtx = bump.getContext() as CanvasRenderingContext2D;
  const rand = seededRandom(8123);

  ctx.fillStyle = '#1d2024';
  ctx.fillRect(0, 0, w, h);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, w, h);

  // Fine micro-woven neoprene cloth grain
  for (let y = 0; y < h; y += 3) {
    ctx.fillStyle = y % 6 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(0, y, w, 1.5);
    bCtx.fillStyle = y % 6 === 0 ? '#949494' : '#6c6c6c';
    bCtx.fillRect(0, y, w, 1.5);
  }
  // Subtle blueprint crosshair & wrist wear sheen
  ctx.strokeStyle = 'rgba(130, 155, 175, 0.12)';
  ctx.lineWidth = 1;
  ctx.strokeRect(14, 14, w - 28, h - 28);
  ctx.fillStyle = 'rgba(165, 185, 200, 0.22)';
  ctx.font = 'bold 11px monospace';
  ctx.fillText('FADEL-DEV // WORKSTATION MAT', 24, h - 22);

  // Stitched perimeter border
  ctx.strokeStyle = '#3a424a';
  ctx.setLineDash([5, 4]);
  ctx.lineWidth = 2.5;
  ctx.strokeRect(6, 6, w - 12, h - 12);
  ctx.setLineDash([]);
  bCtx.strokeStyle = '#dcdcdc';
  bCtx.lineWidth = 4;
  bCtx.strokeRect(6, 6, w - 12, h - 12);

  for (let s = 0; s < 12; s++) {
    const sx = 60 + rand() * (w - 120);
    const sy = 50 + rand() * (h - 100);
    const sr = 24 + rand() * 44;
    const g = ctx.createRadialGradient(sx, sy, 2, sx, sy, sr);
    g.addColorStop(0, 'rgba(65, 72, 78, 0.12)');
    g.addColorStop(1, 'rgba(65, 72, 78, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(sx - sr, sy - sr, sr * 2, sr * 2);
  }

  albedo.update();
  bakeHeightToNormal(bump, 1.6);
  return { albedo, bump };
}

export function createMaterialLibrary(scene: Scene): MaterialLibrary {
  const disposables: { dispose: () => void }[] = [];
  const maxAniso = Math.min(8, scene.getEngine().getCaps().maxAnisotropy || 4);

  const registerPbr = (
    name: string,
    colorHex: string,
    roughness: number,
    metallic: number
  ): PBRMaterial => {
    const mat = new PBRMaterial(name, scene);
    mat.albedoColor = Color3.FromHexString(colorHex);
    mat.roughness = roughness;
    mat.metallic = metallic;
    mat.maxSimultaneousLights = 6;
    disposables.push(mat);
    return mat;
  };

  const setAniso = (...textures: DynamicTexture[]) => {
    for (const t of textures) t.anisotropicFilteringLevel = maxAniso;
  };

  const applyRimSheen = (
    mat: PBRMaterial,
    colorHex: string,
    intensity: number,
    roughness = 0.45
  ): void => {
    mat.sheen.isEnabled = true;
    mat.sheen.color = Color3.FromHexString(colorHex);
    mat.sheen.intensity = intensity;
    mat.sheen.roughness = roughness;
    mat.sheen.albedoScaling = false;
  };

  // Floor wood
  const floorTex = createWoodTextures(scene, 'floorWood', [74, 53, 37], 8, 101, 2.5, 2.5);
  setAniso(floorTex.albedo, floorTex.bump, floorTex.orm);
  disposables.push(floorTex.albedo, floorTex.bump, floorTex.orm);
  const woodFloor = registerPbr('woodFloor', '#c9b7a2', 0.86, 0.04);
  woodFloor.albedoTexture = floorTex.albedo;
  woodFloor.bumpTexture = floorTex.bump;
  woodFloor.bumpTexture.level = 0.72;
  applyOrmTexture(woodFloor, floorTex.orm, 0.85, 1.0, 0.96);

  // Wall wood
  const wallTex = createWoodTextures(scene, 'wallWood', [88, 66, 47], 10, 202, 2.2, 1.4);
  setAniso(wallTex.albedo, wallTex.bump, wallTex.orm);
  disposables.push(wallTex.albedo, wallTex.bump, wallTex.orm);
  const woodWall = registerPbr('woodWall', '#c5b19b', 0.9, 0.02);
  woodWall.albedoTexture = wallTex.albedo;
  woodWall.bumpTexture = wallTex.bump;
  woodWall.bumpTexture.level = 0.78;
  applyOrmTexture(woodWall, wallTex.orm, 0.85, 1.0, 1.0);

  // Structural beams
  const beamTex = createWoodTextures(scene, 'beamWood', [58, 41, 28], 4, 303, 1.5, 1);
  setAniso(beamTex.albedo, beamTex.bump, beamTex.orm);
  disposables.push(beamTex.albedo, beamTex.bump, beamTex.orm);
  const woodBeam = registerPbr('woodBeam', '#b39a82', 0.92, 0.02);
  woodBeam.albedoTexture = beamTex.albedo;
  woodBeam.bumpTexture = beamTex.bump;
  woodBeam.bumpTexture.level = 0.76;
  applyOrmTexture(woodBeam, beamTex.orm, 0.88, 1.0, 1.0);

  // Barricade planks (slightly paler raw weathered timber nailed over windows)
  const barTex = createWoodTextures(scene, 'barricadeWood', [118, 91, 63], 3, 404, 1.2, 1);
  setAniso(barTex.albedo, barTex.bump, barTex.orm);
  disposables.push(barTex.albedo, barTex.bump, barTex.orm);
  const woodPlankBarricade = registerPbr('woodPlankBarricade', '#cfb99e', 0.88, 0.02);
  woodPlankBarricade.albedoTexture = barTex.albedo;
  woodPlankBarricade.bumpTexture = barTex.bump;
  woodPlankBarricade.bumpTexture.level = 0.84;
  applyOrmTexture(woodPlankBarricade, barTex.orm, 0.85, 1.0, 0.98);
  applyRimSheen(woodPlankBarricade, '#9ab6cc', 0.34, 0.52);

  // Workbench wood (oily worn oak with subtle clearcoat sheen)
  const benchTex = createWoodTextures(scene, 'benchWood', [96, 68, 43], 5, 505, 1.6, 1);
  setAniso(benchTex.albedo, benchTex.bump, benchTex.orm);
  disposables.push(benchTex.albedo, benchTex.bump, benchTex.orm);
  const woodBench = registerPbr('woodBench', '#cdb398', 0.78, 0.05);
  woodBench.albedoTexture = benchTex.albedo;
  woodBench.bumpTexture = benchTex.bump;
  woodBench.bumpTexture.level = 0.62;
  applyOrmTexture(woodBench, benchTex.orm, 0.8, 1.0, 0.88);
  woodBench.clearCoat.isEnabled = true;
  woodBench.clearCoat.intensity = 0.22;
  woodBench.clearCoat.roughness = 0.45;

  // Supply crates
  const crateTex = createWoodTextures(scene, 'crateWood', [104, 83, 56], 6, 606, 1, 1);
  setAniso(crateTex.albedo, crateTex.bump, crateTex.orm);
  disposables.push(crateTex.albedo, crateTex.bump, crateTex.orm);
  const woodCrate = registerPbr('woodCrate', '#cbb79b', 0.9, 0.02);
  woodCrate.albedoTexture = crateTex.albedo;
  woodCrate.bumpTexture = crateTex.bump;
  woodCrate.bumpTexture.level = 0.72;
  applyOrmTexture(woodCrate, crateTex.orm, 0.85, 1.0, 1.0);

  // Corrugated rusty tin (ORM separates gleaming bare steel ribs from matte rough rust)
  const corrTex = createCorrugatedRustTextures(scene);
  setAniso(corrTex.albedo, corrTex.bump, corrTex.orm);
  disposables.push(corrTex.albedo, corrTex.bump, corrTex.orm);
  const corrugatedRust = registerPbr('corrugatedRust', '#d1c8be', 1.0, 1.0);
  corrugatedRust.albedoTexture = corrTex.albedo;
  corrugatedRust.bumpTexture = corrTex.bump;
  corrugatedRust.bumpTexture.level = 0.95;
  applyOrmTexture(corrugatedRust, corrTex.orm, 0.9, 1.0, 1.0);
  applyRimSheen(corrugatedRust, '#9cb6cc', 0.36, 0.44);

  // Shared brushed/micro-scratched metal normal map (for server/switch faceplates & copper)
  const metalNormal = createBrushedMetalNormalMap(scene);
  setAniso(metalNormal);
  disposables.push(metalNormal);

  // Full weathered Albedo + Normal + ORM textures for EVERY industrial/metal/painted prop (zero flat cubes!)
  const makeWeatheredMat = (
    name: string,
    rgb: [number, number, number],
    style: WeatheredStyle,
    seed: number,
    bumpLevel: number,
    clearCoat?: { intensity: number; roughness: number },
    rimHex?: string
  ): PBRMaterial => {
    const t = createWeatheredPropTextures(scene, name, rgb, style, seed);
    setAniso(t.albedo, t.bump, t.orm);
    disposables.push(t.albedo, t.bump, t.orm);
    const mat = registerPbr(name, '#ffffff', 1.0, 1.0);
    mat.albedoTexture = t.albedo;
    mat.bumpTexture = t.bump;
    mat.bumpTexture.level = bumpLevel;
    applyOrmTexture(mat, t.orm, 0.88, 1.0, 1.0);
    if (clearCoat) {
      mat.clearCoat.isEnabled = true;
      mat.clearCoat.intensity = clearCoat.intensity;
      mat.clearCoat.roughness = clearCoat.roughness;
    }
    if (rimHex) applyRimSheen(mat, rimHex, 0.38, 0.42);
    return mat;
  };

  const darkSteel = makeWeatheredMat('darkSteel', [52, 56, 60], 'darkSteel', 7101, 0.55, undefined, '#90aec8');
  const brushedSteel = makeWeatheredMat('brushedSteel', [156, 164, 170], 'brushedSteel', 7102, 0.4);
  const redToolbox = makeWeatheredMat('redToolbox', [138, 42, 32], 'redSteel', 7103, 0.62, { intensity: 0.48, roughness: 0.28 });
  const oliveMetal = makeWeatheredMat('oliveMetal', [68, 78, 54], 'oliveCrate', 7104, 0.65);
  const yellowHazard = makeWeatheredMat('yellowHazard', [184, 138, 44], 'yellowHazard', 7105, 0.62, { intensity: 0.25, roughness: 0.4 });
  const rubberBlack = makeWeatheredMat('rubberBlack', [32, 31, 30], 'rubber', 7106, 0.5);
  const medkitWhite = makeWeatheredMat('medkitWhite', [206, 200, 188], 'medkit', 7107, 0.42, { intensity: 0.35, roughness: 0.34 });

  const medkitCross = registerPbr('medkitCross', '#a62820', 0.46, 0.02);
  medkitCross.emissiveColor = new Color3(0.08, 0.01, 0.01);

  // Weathered side-window curtain fabric
  const curtTex = createCurtainTexture(scene);
  disposables.push(curtTex.albedo, curtTex.bump);
  const curtainCloth = registerPbr('curtainCloth', '#c2b6a3', 0.94, 0.02);
  curtainCloth.albedoTexture = curtTex.albedo;
  curtainCloth.bumpTexture = curtTex.bump;
  curtainCloth.bumpTexture.level = 0.72;
  curtainCloth.backFaceCulling = false;
  applyRimSheen(curtainCloth, '#d8c6a8', 0.55, 0.62);

  // Pegboard with recessed peg-hole normal map
  const pegTex = createPegboardTextures(scene);
  disposables.push(pegTex.albedo, pegTex.bump);
  const pegboard = registerPbr('pegboard', '#d4c2ae', 0.84, 0.05);
  pegboard.albedoTexture = pegTex.albedo;
  pegboard.bumpTexture = pegTex.bump;
  pegboard.bumpTexture.level = 0.65;

  // IT Dev Workstation Main Monitor (1024x512 dynamic project dashboard + live telemetry)
  const devMonitorMainTexture = new DynamicTexture(
    'dev_monitor_main_tex',
    { width: 1024, height: 512 },
    scene,
    true
  );
  drawDevMonitorMain(devMonitorMainTexture, 0, 22);
  disposables.push(devMonitorMainTexture);

  const devMonitorMain = new StandardMaterial('devMonitorMain', scene);
  devMonitorMain.emissiveTexture = devMonitorMainTexture;
  devMonitorMain.diffuseColor = Color3.Black();
  devMonitorMain.specularColor = new Color3(0.08, 0.12, 0.16);
  devMonitorMain.disableLighting = true;
  disposables.push(devMonitorMain);

  // Secondary Portrait Code Editor & Terminal Monitor
  const devCodeTex = createDevMonitorCodeTexture(scene);
  disposables.push(devCodeTex);
  const devMonitorCode = new StandardMaterial('devMonitorCode', scene);
  devMonitorCode.emissiveTexture = devCodeTex;
  devMonitorCode.diffuseColor = Color3.Black();
  devMonitorCode.specularColor = new Color3(0.08, 0.12, 0.16);
  devMonitorCode.disableLighting = true;
  disposables.push(devMonitorCode);

  // Rugged Dev Laptop Screen (showing Lunga Resume)
  const laptopTex = createLaptopScreenTexture(scene);
  disposables.push(laptopTex);
  const laptopScreen = new StandardMaterial('laptopScreen', scene);
  laptopScreen.emissiveTexture = laptopTex;
  laptopScreen.diffuseColor = Color3.Black();
  laptopScreen.specularColor = new Color3(0.1, 0.12, 0.14);
  laptopScreen.disableLighting = true;
  disposables.push(laptopScreen);

  // Motherboard PCB (satin fiberglass solder mask — restrained clearcoat avoids mirror glare on pegboard)
  const moboTex = createMotherboardPcbTexture(scene);
  setAniso(moboTex);
  disposables.push(moboTex);
  const motherboardPcb = registerPbr('motherboardPcb', '#c9dad0', 0.56, 0.08);
  motherboardPcb.albedoTexture = moboTex;
  motherboardPcb.bumpTexture = metalNormal;
  motherboardPcb.bumpTexture.level = 0.16;
  motherboardPcb.clearCoat.isEnabled = true;
  motherboardPcb.clearCoat.intensity = 0.22;
  motherboardPcb.clearCoat.roughness = 0.44;

  // 2U Rackmount Server Front Faceplate
  const srvTex = createServerFrontPanelTexture(scene);
  setAniso(srvTex);
  disposables.push(srvTex);
  const serverFrontPanel = registerPbr('serverFrontPanel', '#ced6dc', 0.4, 0.78);
  serverFrontPanel.albedoTexture = srvTex;
  serverFrontPanel.bumpTexture = metalNormal;
  serverFrontPanel.bumpTexture.level = 0.28;

  // 24-Port Managed Gigabit Network Switch Faceplate
  const swTex = createNetworkSwitchTexture(scene);
  setAniso(swTex);
  disposables.push(swTex);
  const networkSwitchFace = registerPbr('networkSwitchFace', '#d2dae0', 0.38, 0.8);
  networkSwitchFace.albedoTexture = swTex;
  networkSwitchFace.bumpTexture = metalNormal;
  networkSwitchFace.bumpTexture.level = 0.28;

  // UPS LCD Display Screen
  const upsTex = createUpsScreenTexture(scene);
  disposables.push(upsTex);
  const upsScreen = new StandardMaterial('upsScreen', scene);
  upsScreen.emissiveTexture = upsTex;
  upsScreen.diffuseColor = Color3.Black();
  upsScreen.disableLighting = true;
  disposables.push(upsScreen);

  // Fluke-style Digital Multimeter Face (matte dielectric plastic housing)
  const multiTex = createMultimeterFaceTexture(scene);
  disposables.push(multiTex);
  const multimeterFace = registerPbr('multimeterFace', '#e2d8be', 0.5, 0.02);
  multimeterFace.albedoTexture = multiTex;

  // Textured IT Hardware, Workbench, Retail Boxes & Cable PBR Materials (zero flat solid plastic!)
  const cat6Tex = createCat6CableTextures(scene);
  setAniso(cat6Tex.albedo, cat6Tex.bump);
  disposables.push(cat6Tex.albedo, cat6Tex.bump);
  const cat6Blue = registerPbr('cat6Blue', '#c8d2dc', 0.62, 0.02);
  cat6Blue.albedoTexture = cat6Tex.albedo;
  cat6Blue.bumpTexture = cat6Tex.bump;
  cat6Blue.bumpTexture.level = 0.55;

  const esdTex = createEsdMatTextures(scene);
  setAniso(esdTex.albedo, esdTex.bump);
  disposables.push(esdTex.albedo, esdTex.bump);
  const esdMat = registerPbr('esdMat', '#d2dcde', 0.88, 0.0);
  esdMat.albedoTexture = esdTex.albedo;
  esdMat.bumpTexture = esdTex.bump;
  esdMat.bumpTexture.level = 0.58;

  const deskMatTex = createDeskMatTextures(scene);
  setAniso(deskMatTex.albedo, deskMatTex.bump);
  disposables.push(deskMatTex.albedo, deskMatTex.bump);
  const deskMat = registerPbr('deskMat', '#d4d8dc', 0.92, 0.0);
  deskMat.albedoTexture = deskMatTex.albedo;
  deskMat.bumpTexture = deskMatTex.bump;
  deskMat.bumpTexture.level = 0.45;

  const gpuBoxTex = createHardwareBoxTextures(scene, 'gpu');
  setAniso(gpuBoxTex.albedo, gpuBoxTex.bump);
  disposables.push(gpuBoxTex.albedo, gpuBoxTex.bump);
  const hardwareBoxGpu = registerPbr('hardwareBoxGpu', '#dedad2', 0.84, 0.02);
  hardwareBoxGpu.albedoTexture = gpuBoxTex.albedo;
  hardwareBoxGpu.bumpTexture = gpuBoxTex.bump;
  hardwareBoxGpu.bumpTexture.level = 0.52;

  const moboBoxTex = createHardwareBoxTextures(scene, 'mobo');
  setAniso(moboBoxTex.albedo, moboBoxTex.bump);
  disposables.push(moboBoxTex.albedo, moboBoxTex.bump);
  const hardwareBoxMobo = registerPbr('hardwareBoxMobo', '#dedad2', 0.86, 0.02);
  hardwareBoxMobo.albedoTexture = moboBoxTex.albedo;
  hardwareBoxMobo.bumpTexture = moboBoxTex.bump;
  hardwareBoxMobo.bumpTexture.level = 0.55;

  const solderFaceTex = createSolderStationFaceTexture(scene);
  setAniso(solderFaceTex);
  disposables.push(solderFaceTex);
  const solderStationFace = registerPbr('solderStationFace', '#e4e8ec', 0.46, 0.2);
  solderStationFace.albedoTexture = solderFaceTex;
  solderStationFace.emissiveColor = new Color3(0.18, 0.11, 0.02);

  const pcMeshTex = createPcMeshGrilleTextures(scene);
  setAniso(pcMeshTex.albedo, pcMeshTex.bump, pcMeshTex.orm);
  disposables.push(pcMeshTex.albedo, pcMeshTex.bump, pcMeshTex.orm);
  const pcMeshGrille = registerPbr('pcMeshGrille', '#d2d8dc', 1.0, 1.0);
  pcMeshGrille.albedoTexture = pcMeshTex.albedo;
  pcMeshGrille.bumpTexture = pcMeshTex.bump;
  pcMeshGrille.bumpTexture.level = 0.88;
  applyOrmTexture(pcMeshGrille, pcMeshTex.orm, 0.9, 1.0, 1.0);

  // Clean weathered enamel for desk lamp shade & camp mug (avoids crate stencils or jerrycan X-stamp)
  const lampShadeEnamel = registerPbr('lampShadeEnamel', '#3a4636', 0.36, 0.38);
  lampShadeEnamel.bumpTexture = metalNormal;
  lampShadeEnamel.bumpTexture.level = 0.32;
  lampShadeEnamel.clearCoat.isEnabled = true;
  lampShadeEnamel.clearCoat.intensity = 0.45;
  lampShadeEnamel.clearCoat.roughness = 0.28;

  const campMugEnamel = registerPbr('campMugEnamel', '#7c241e', 0.28, 0.18);
  campMugEnamel.bumpTexture = metalNormal;
  campMugEnamel.bumpTexture.level = 0.22;
  campMugEnamel.clearCoat.isEnabled = true;
  campMugEnamel.clearCoat.intensity = 0.72;
  campMugEnamel.clearCoat.roughness = 0.16;

  const copperAccent = registerPbr('copperAccent', '#c2723e', 0.24, 0.94);
  copperAccent.bumpTexture = metalNormal;
  copperAccent.bumpTexture.level = 0.25;

  // Radio face
  const radioTex = createRadioFaceTexture(scene);
  disposables.push(radioTex);
  const radioFace = new StandardMaterial('radioFace', scene);
  radioFace.diffuseTexture = radioTex;
  radioFace.emissiveTexture = radioTex;
  radioFace.emissiveColor = new Color3(0.55, 0.45, 0.35);
  disposables.push(radioFace);

  // Wasteland exterior ground (normal map + cracked AO + damp mud sheen pockets + 8x aniso)
  const groundTex = createWastelandGroundTextures(scene);
  setAniso(groundTex.albedo, groundTex.bump, groundTex.orm);
  disposables.push(groundTex.albedo, groundTex.bump, groundTex.orm);
  const wastelandGround = registerPbr('wastelandGround', '#a49b8e', 1.0, 1.0);
  wastelandGround.albedoTexture = groundTex.albedo;
  wastelandGround.bumpTexture = groundTex.bump;
  wastelandGround.bumpTexture.level = 0.9;
  applyOrmTexture(wastelandGround, groundTex.orm, 0.88, 1.0, 1.0);

  const barkAlbedo = createBarkAlbedoTexture(scene);
  const barkNormal = createBarkNormalMap(scene);
  setAniso(barkAlbedo, barkNormal);
  disposables.push(barkAlbedo, barkNormal);
  const deadBark = registerPbr('deadBark', '#c8beb2', 0.94, 0.0);
  deadBark.albedoTexture = barkAlbedo;
  deadBark.bumpTexture = barkNormal;
  deadBark.bumpTexture.level = 0.92;
  applyRimSheen(deadBark, '#86a6c2', 0.42, 0.5);

  // Grimy rain-streaked glass panes with realistic dusty corners, raindrop normals & Fresnel clearcoat
  const glassTex = createGrimyGlassTextures(scene);
  setAniso(glassTex.albedo, glassTex.normal);
  disposables.push(glassTex.albedo, glassTex.normal);
  const glassGrimy = registerPbr('glassGrimy', '#96a6a8', 0.26, 0.0);
  glassGrimy.albedoTexture = glassTex.albedo;
  glassGrimy.useAlphaFromAlbedoTexture = true;
  glassGrimy.bumpTexture = glassTex.normal;
  glassGrimy.bumpTexture.level = 0.48;
  glassGrimy.alpha = 0.72;
  glassGrimy.indexOfRefraction = 1.52;
  glassGrimy.clearCoat.isEnabled = true;
  glassGrimy.clearCoat.intensity = 0.78;
  glassGrimy.clearCoat.roughness = 0.16;
  glassGrimy.backFaceCulling = false;

  // Emissive lights & indicators (true HDR > 1.0 on tungsten filament so ACES filmic + bloom produce a hot white-gold core)
  const lampBulbEmissive = new StandardMaterial('lampBulbEmissive', scene);
  lampBulbEmissive.emissiveColor = new Color3(3.2, 2.25, 1.15);
  lampBulbEmissive.diffuseColor = Color3.Black();
  lampBulbEmissive.disableLighting = true;
  disposables.push(lampBulbEmissive);

  const ledRedEmissive = new StandardMaterial('ledRedEmissive', scene);
  ledRedEmissive.emissiveColor = new Color3(0.95, 0.18, 0.12);
  ledRedEmissive.disableLighting = true;
  disposables.push(ledRedEmissive);

  const ledGreenEmissive = new StandardMaterial('ledGreenEmissive', scene);
  ledGreenEmissive.emissiveColor = new Color3(0.28, 0.88, 0.36);
  ledGreenEmissive.disableLighting = true;
  disposables.push(ledGreenEmissive);

  const ledCyanEmissive = new StandardMaterial('ledCyanEmissive', scene);
  ledCyanEmissive.emissiveColor = new Color3(0.18, 0.78, 0.96);
  ledCyanEmissive.disableLighting = true;
  disposables.push(ledCyanEmissive);

  const ledAmberEmissive = new StandardMaterial('ledAmberEmissive', scene);
  ledAmberEmissive.emissiveColor = new Color3(0.98, 0.62, 0.14);
  ledAmberEmissive.disableLighting = true;
  disposables.push(ledAmberEmissive);

  const emberEmissive = new StandardMaterial('emberEmissive', scene);
  emberEmissive.emissiveColor = new Color3(1.0, 0.38, 0.08);
  emberEmissive.disableLighting = true;
  disposables.push(emberEmissive);

  return {
    woodFloor,
    woodWall,
    woodBeam,
    woodPlankBarricade,
    woodBench,
    woodCrate,
    corrugatedRust,
    darkSteel,
    brushedSteel,
    redToolbox,
    oliveMetal,
    yellowHazard,
    pegboard,
    devMonitorMain,
    devMonitorMainTexture,
    devMonitorCode,
    laptopScreen,
    motherboardPcb,
    serverFrontPanel,
    networkSwitchFace,
    upsScreen,
    multimeterFace,
    cat6Blue,
    esdMat,
    deskMat,
    hardwareBoxGpu,
    hardwareBoxMobo,
    solderStationFace,
    pcMeshGrille,
    lampShadeEnamel,
    campMugEnamel,
    copperAccent,
    radioFace,
    wastelandGround,
    deadBark,
    rubberBlack,
    medkitWhite,
    medkitCross,
    curtainCloth,
    glassGrimy,
    lampBulbEmissive,
    ledRedEmissive,
    ledGreenEmissive,
    ledCyanEmissive,
    ledAmberEmissive,
    emberEmissive,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
