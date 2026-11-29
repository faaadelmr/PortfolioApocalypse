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
  copperAccent: PBRMaterial;
  radioFace: StandardMaterial;
  wastelandGround: PBRMaterial;
  deadBark: PBRMaterial;
  rubberBlack: PBRMaterial;
  medkitWhite: PBRMaterial;
  medkitCross: StandardMaterial;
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

function createWoodTextures(
  scene: Scene,
  name: string,
  baseHex: [number, number, number],
  plankCount: number,
  seed: number,
  uScale = 1,
  vScale = 1
): { albedo: DynamicTexture; bump: DynamicTexture } {
  const size = 512;
  const albedo = new DynamicTexture(`${name}_albedo`, size, scene, true);
  const bump = new DynamicTexture(`${name}_bump`, size, scene, true);
  const ctx = albedo.getContext() as CanvasRenderingContext2D;
  const bCtx = bump.getContext() as CanvasRenderingContext2D;
  const rand = seededRandom(seed);

  const plankH = size / plankCount;

  // Base fill
  ctx.fillStyle = `rgb(${baseHex[0]}, ${baseHex[1]}, ${baseHex[2]})`;
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  for (let p = 0; p < plankCount; p++) {
    const y0 = p * plankH;
    const toneShift = (rand() - 0.5) * 28;
    const r = Math.max(15, Math.min(240, baseHex[0] + toneShift));
    const g = Math.max(12, Math.min(235, baseHex[1] + toneShift * 0.85));
    const b = Math.max(10, Math.min(220, baseHex[2] + toneShift * 0.7));

    ctx.fillStyle = `rgb(${r | 0}, ${g | 0}, ${b | 0})`;
    ctx.fillRect(0, y0, size, plankH);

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

      bCtx.strokeStyle = dark ? 'rgba(60,60,60,0.28)' : 'rgba(185,185,185,0.22)';
      bCtx.lineWidth = 1;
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
    }

    // Grime / stain patches
    for (let s = 0; s < 3; s++) {
      const sx = rand() * size;
      const sy = y0 + rand() * plankH;
      const sr = 24 + rand() * 48;
      const grad = ctx.createRadialGradient(sx, sy, 2, sx, sy, sr);
      grad.addColorStop(0, `rgba(15, 12, 9, ${0.12 + rand() * 0.16})`);
      grad.addColorStop(1, 'rgba(15, 12, 9, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(sx - sr, y0, sr * 2, plankH);
    }

    // Plank horizontal gap seam
    ctx.fillStyle = 'rgba(10, 7, 5, 0.85)';
    ctx.fillRect(0, y0, size, 2.5);
    bCtx.fillStyle = '#181818';
    bCtx.fillRect(0, y0, size, 3);

    // Vertical end-butt joint + rusty nail heads
    const jointX = (rand() * 0.7 + 0.15) * size;
    ctx.fillStyle = 'rgba(12, 8, 6, 0.75)';
    ctx.fillRect(jointX, y0, 2, plankH);
    bCtx.fillStyle = '#202020';
    bCtx.fillRect(jointX, y0, 2, plankH);

    for (const offset of [-10, 12]) {
      for (const ny of [y0 + plankH * 0.28, y0 + plankH * 0.72]) {
        ctx.fillStyle = '#241c17';
        ctx.beginPath();
        ctx.arc(jointX + offset, ny, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  albedo.update();
  bump.update();
  albedo.wrapU = albedo.wrapV = Texture.WRAP_ADDRESSMODE;
  bump.wrapU = bump.wrapV = Texture.WRAP_ADDRESSMODE;
  albedo.uScale = uScale;
  albedo.vScale = vScale;
  bump.uScale = uScale;
  bump.vScale = vScale;

  return { albedo, bump };
}

function createCorrugatedRustTextures(scene: Scene): {
  albedo: DynamicTexture;
  bump: DynamicTexture;
} {
  const size = 512;
  const albedo = new DynamicTexture('corrugated_albedo', size, scene, true);
  const bump = new DynamicTexture('corrugated_bump', size, scene, true);
  const ctx = albedo.getContext() as CanvasRenderingContext2D;
  const bCtx = bump.getContext() as CanvasRenderingContext2D;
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
    bGrad.addColorStop(0, '#2a2a2a');
    bGrad.addColorStop(0.5, '#e0e0e0');
    bGrad.addColorStop(1, '#2a2a2a');
    bCtx.fillStyle = bGrad;
    bCtx.fillRect(x, 0, ribW + 1, size);
  }

  // Heavy rust blotches & streaks
  for (let i = 0; i < 65; i++) {
    const rx = rand() * size;
    const ry = rand() * size;
    const rw = 18 + rand() * 70;
    const rh = 24 + rand() * 110;
    const grad = ctx.createRadialGradient(rx, ry, 4, rx, ry, Math.max(rw, rh));
    const rustTone = rand() > 0.5 ? '118, 52, 24' : '82, 34, 16';
    grad.addColorStop(0, `rgba(${rustTone}, ${0.38 + rand() * 0.45})`);
    grad.addColorStop(0.6, `rgba(74, 34, 18, ${0.18 + rand() * 0.2})`);
    grad.addColorStop(1, 'rgba(74, 34, 18, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(rx - rw, ry - rh, rw * 2, rh * 2);
  }

  albedo.update();
  bump.update();
  albedo.wrapU = albedo.wrapV = Texture.WRAP_ADDRESSMODE;
  bump.wrapU = bump.wrapV = Texture.WRAP_ADDRESSMODE;
  albedo.uScale = 2;
  albedo.vScale = 1.5;
  bump.uScale = 2;
  bump.vScale = 1.5;
  return { albedo, bump };
}

function createPegboardTexture(scene: Scene): DynamicTexture {
  const size = 512;
  const tex = new DynamicTexture('pegboard_tex', size, scene, true);
  const ctx = tex.getContext() as CanvasRenderingContext2D;
  const rand = seededRandom(409);

  ctx.fillStyle = '#5c4632';
  ctx.fillRect(0, 0, size, size);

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

  // Peg holes grid
  const step = 24;
  for (let y = 16; y < size; y += step) {
    for (let x = 16; x < size; x += step) {
      ctx.fillStyle = '#18120d';
      ctx.beginPath();
      ctx.arc(x, y, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(130, 102, 74, 0.35)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  tex.update();
  return tex;
}

function createWastelandGroundTextures(scene: Scene): {
  albedo: DynamicTexture;
  bump: DynamicTexture;
} {
  const size = 512;
  const albedo = new DynamicTexture('ground_albedo', size, scene, true);
  const bump = new DynamicTexture('ground_bump', size, scene, true);
  const ctx = albedo.getContext() as CanvasRenderingContext2D;
  const bCtx = bump.getContext() as CanvasRenderingContext2D;
  const rand = seededRandom(1984);

  ctx.fillStyle = '#24211c';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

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

  // Cracked dry mud veins
  ctx.strokeStyle = 'rgba(10, 9, 8, 0.45)';
  ctx.lineWidth = 1.5;
  for (let c = 0; c < 35; c++) {
    let cx = rand() * size;
    let cy = rand() * size;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    for (let s = 0; s < 5; s++) {
      cx += (rand() - 0.5) * 44;
      cy += (rand() - 0.5) * 44;
      ctx.lineTo(cx, cy);
    }
    ctx.stroke();
  }

  albedo.update();
  bump.update();
  albedo.wrapU = albedo.wrapV = Texture.WRAP_ADDRESSMODE;
  bump.wrapU = bump.wrapV = Texture.WRAP_ADDRESSMODE;
  albedo.uScale = 14;
  albedo.vScale = 14;
  bump.uScale = 14;
  bump.vScale = 14;
  return { albedo, bump };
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
    ['NAMA ', 'Fadel Muhamad Rifai'],
    ['ROLE ', 'IT Junior @ ISOmedik'],
    ['KAMPUS', 'S.Kom UNDIRA'],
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
  bump.update();
  return { albedo, bump };
}

export function createMaterialLibrary(scene: Scene): MaterialLibrary {
  const disposables: { dispose: () => void }[] = [];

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

  // Floor wood
  const floorTex = createWoodTextures(scene, 'floorWood', [74, 53, 37], 8, 101, 2.5, 2.5);
  disposables.push(floorTex.albedo, floorTex.bump);
  const woodFloor = registerPbr('woodFloor', '#c9b7a2', 0.86, 0.04);
  woodFloor.albedoTexture = floorTex.albedo;
  woodFloor.bumpTexture = floorTex.bump;
  woodFloor.bumpTexture.level = 0.65;

  // Wall wood
  const wallTex = createWoodTextures(scene, 'wallWood', [88, 66, 47], 10, 202, 2.2, 1.4);
  disposables.push(wallTex.albedo, wallTex.bump);
  const woodWall = registerPbr('woodWall', '#c5b19b', 0.9, 0.02);
  woodWall.albedoTexture = wallTex.albedo;
  woodWall.bumpTexture = wallTex.bump;
  woodWall.bumpTexture.level = 0.72;

  // Structural beams
  const beamTex = createWoodTextures(scene, 'beamWood', [58, 41, 28], 4, 303, 1.5, 1);
  disposables.push(beamTex.albedo, beamTex.bump);
  const woodBeam = registerPbr('woodBeam', '#b39a82', 0.92, 0.02);
  woodBeam.albedoTexture = beamTex.albedo;
  woodBeam.bumpTexture = beamTex.bump;
  woodBeam.bumpTexture.level = 0.7;

  // Barricade planks (slightly paler raw weathered timber nailed over windows)
  const barTex = createWoodTextures(scene, 'barricadeWood', [118, 91, 63], 3, 404, 1.2, 1);
  disposables.push(barTex.albedo, barTex.bump);
  const woodPlankBarricade = registerPbr('woodPlankBarricade', '#cfb99e', 0.88, 0.02);
  woodPlankBarricade.albedoTexture = barTex.albedo;
  woodPlankBarricade.bumpTexture = barTex.bump;
  woodPlankBarricade.bumpTexture.level = 0.8;

  // Workbench wood (oily worn oak)
  const benchTex = createWoodTextures(scene, 'benchWood', [96, 68, 43], 5, 505, 1.6, 1);
  disposables.push(benchTex.albedo, benchTex.bump);
  const woodBench = registerPbr('woodBench', '#cdb398', 0.78, 0.05);
  woodBench.albedoTexture = benchTex.albedo;
  woodBench.bumpTexture = benchTex.bump;
  woodBench.bumpTexture.level = 0.55;

  // Supply crates
  const crateTex = createWoodTextures(scene, 'crateWood', [104, 83, 56], 6, 606, 1, 1);
  disposables.push(crateTex.albedo, crateTex.bump);
  const woodCrate = registerPbr('woodCrate', '#cbb79b', 0.9, 0.02);
  woodCrate.albedoTexture = crateTex.albedo;
  woodCrate.bumpTexture = crateTex.bump;
  woodCrate.bumpTexture.level = 0.65;

  // Corrugated rusty tin
  const corrTex = createCorrugatedRustTextures(scene);
  disposables.push(corrTex.albedo, corrTex.bump);
  const corrugatedRust = registerPbr('corrugatedRust', '#d1c8be', 0.68, 0.62);
  corrugatedRust.albedoTexture = corrTex.albedo;
  corrugatedRust.bumpTexture = corrTex.bump;
  corrugatedRust.bumpTexture.level = 0.95;

  // Metals & Painted props
  const darkSteel = registerPbr('darkSteel', '#2e3133', 0.56, 0.78);
  const brushedSteel = registerPbr('brushedSteel', '#8e969a', 0.34, 0.88);
  const redToolbox = registerPbr('redToolbox', '#8c281e', 0.44, 0.38);
  const oliveMetal = registerPbr('oliveMetal', '#434d34', 0.58, 0.42);
  const yellowHazard = registerPbr('yellowHazard', '#b68a2c', 0.52, 0.25);
  const rubberBlack = registerPbr('rubberBlack', '#1b1a19', 0.88, 0.05);
  const medkitWhite = registerPbr('medkitWhite', '#cbc5b8', 0.5, 0.12);

  const medkitCross = new StandardMaterial('medkitCross', scene);
  medkitCross.diffuseColor = Color3.FromHexString('#a62820');
  medkitCross.emissiveColor = new Color3(0.12, 0.02, 0.02);
  disposables.push(medkitCross);

  // Weathered side-window curtain fabric
  const curtTex = createCurtainTexture(scene);
  disposables.push(curtTex.albedo, curtTex.bump);
  const curtainCloth = registerPbr('curtainCloth', '#c2b6a3', 0.94, 0.02);
  curtainCloth.albedoTexture = curtTex.albedo;
  curtainCloth.bumpTexture = curtTex.bump;
  curtainCloth.bumpTexture.level = 0.65;
  curtainCloth.backFaceCulling = false;

  // Pegboard
  const pegTex = createPegboardTexture(scene);
  disposables.push(pegTex);
  const pegboard = registerPbr('pegboard', '#d4c2ae', 0.84, 0.05);
  pegboard.albedoTexture = pegTex;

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

  // Motherboard PCB (for open PC tower & spare board on pegboard)
  const moboTex = createMotherboardPcbTexture(scene);
  disposables.push(moboTex);
  const motherboardPcb = registerPbr('motherboardPcb', '#c9dad0', 0.48, 0.34);
  motherboardPcb.albedoTexture = moboTex;

  // 2U Rackmount Server Front Faceplate
  const srvTex = createServerFrontPanelTexture(scene);
  disposables.push(srvTex);
  const serverFrontPanel = registerPbr('serverFrontPanel', '#ced6dc', 0.44, 0.72);
  serverFrontPanel.albedoTexture = srvTex;

  // 24-Port Managed Gigabit Network Switch Faceplate
  const swTex = createNetworkSwitchTexture(scene);
  disposables.push(swTex);
  const networkSwitchFace = registerPbr('networkSwitchFace', '#d2dae0', 0.42, 0.76);
  networkSwitchFace.albedoTexture = swTex;

  // UPS LCD Display Screen
  const upsTex = createUpsScreenTexture(scene);
  disposables.push(upsTex);
  const upsScreen = new StandardMaterial('upsScreen', scene);
  upsScreen.emissiveTexture = upsTex;
  upsScreen.diffuseColor = Color3.Black();
  upsScreen.disableLighting = true;
  disposables.push(upsScreen);

  // Fluke-style Digital Multimeter Face
  const multiTex = createMultimeterFaceTexture(scene);
  disposables.push(multiTex);
  const multimeterFace = registerPbr('multimeterFace', '#e2d8be', 0.52, 0.18);
  multimeterFace.albedoTexture = multiTex;

  // IT Hardware & Cable PBR Accents
  const cat6Blue = registerPbr('cat6Blue', '#1c5d99', 0.56, 0.08);
  const esdMat = registerPbr('esdMat', '#1c3a44', 0.84, 0.05);
  const copperAccent = registerPbr('copperAccent', '#b86b3a', 0.3, 0.88);

  // Radio face
  const radioTex = createRadioFaceTexture(scene);
  disposables.push(radioTex);
  const radioFace = new StandardMaterial('radioFace', scene);
  radioFace.diffuseTexture = radioTex;
  radioFace.emissiveTexture = radioTex;
  radioFace.emissiveColor = new Color3(0.55, 0.45, 0.35);
  disposables.push(radioFace);

  // Wasteland exterior ground
  const groundTex = createWastelandGroundTextures(scene);
  disposables.push(groundTex.albedo, groundTex.bump);
  const wastelandGround = registerPbr('wastelandGround', '#a49b8e', 0.96, 0.02);
  wastelandGround.albedoTexture = groundTex.albedo;
  wastelandGround.bumpTexture = groundTex.bump;
  wastelandGround.bumpTexture.level = 0.85;

  const deadBark = registerPbr('deadBark', '#2d2620', 0.96, 0.02);

  // Grimy dusty glass panes
  const glassGrimy = registerPbr('glassGrimy', '#7d8a88', 0.32, 0.05);
  glassGrimy.alpha = 0.22;
  glassGrimy.backFaceCulling = false;

  // Emissive lights & indicators
  const lampBulbEmissive = new StandardMaterial('lampBulbEmissive', scene);
  lampBulbEmissive.emissiveColor = new Color3(1.0, 0.72, 0.38);
  lampBulbEmissive.diffuseColor = new Color3(1.0, 0.85, 0.65);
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
