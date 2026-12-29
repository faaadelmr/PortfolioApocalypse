import {
  Color3,
  DynamicTexture,
  PBRMaterial,
  Scene,
} from '@babylonjs/core';
import {
  CertificationItem,
  ProjectItem,
  SkillPinNote,
  STATION_CONTENT,
} from '../data/portfolioData';
import { drawImageCover, seededRandom } from './materials';

export type CertBoardHit =
  | { kind: 'cert'; certIndex: number; cert: CertificationItem }
  | { kind: 'scroll'; dir: -1 | 1 };

export type ProjectBoardHit =
  | { kind: 'project'; projectIndex: number; project: ProjectItem }
  | { kind: 'scroll'; dir: -1 | 1 };

export type ProfileBoardHit =
  | { kind: 'bio' }
  | { kind: 'story' }
  | { kind: 'cv' }
  | { kind: 'career'; entryIndex: number; title: string; meta: string };

export interface ProfileWallBoardController {
  material: PBRMaterial;
  texture: DynamicTexture;
  hitTest: (u: number, v: number) => ProfileBoardHit | null;
  setHover: (hit: ProfileBoardHit | null) => void;
  dispose: () => void;
}

export interface CertWallBoardController {
  material: PBRMaterial;
  texture: DynamicTexture;
  hitTest: (u: number, v: number) => CertBoardHit | null;
  setHover: (hit: CertBoardHit | null) => void;
  scroll: (dir: -1 | 1) => boolean;
  getScrollInfo: () => { row: number; maxRow: number; total: number };
  dispose: () => void;
}

export interface ProjectWallBoardController {
  material: PBRMaterial;
  texture: DynamicTexture;
  hitTest: (u: number, v: number) => ProjectBoardHit | null;
  setHover: (hit: ProjectBoardHit | null) => void;
  scroll: (dir: -1 | 1) => boolean;
  getActiveProjectIndex: () => number;
  setActiveProjectIndex: (idx: number) => void;
  getLoadedImage: (idx: number) => HTMLImageElement | null;
  dispose: () => void;
}

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const SCROLL_UP_RECT: Rect = { x: 956, y: 74, w: 48, h: 64 };
const SCROLL_DOWN_RECT: Rect = { x: 956, y: 430, w: 48, h: 64 };
const SCROLL_TRACK_RECT: Rect = { x: 970, y: 150, w: 20, h: 268 };

function pointInRect(px: number, py: number, r: Rect): boolean {
  return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
}

function createBoardPbr(
  scene: Scene,
  name: string,
  tex: DynamicTexture,
  colorHex: string,
  roughness: number,
  metallic: number
): PBRMaterial {
  tex.anisotropicFilteringLevel = Math.min(8, scene.getEngine().getCaps().maxAnisotropy || 4);
  const mat = new PBRMaterial(name, scene);
  mat.albedoColor = Color3.FromHexString(colorHex);
  mat.roughness = roughness;
  mat.metallic = metallic;
  mat.maxSimultaneousLights = 6;
  mat.albedoTexture = tex;
  return mat;
}

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxW: number): string {
  if (ctx.measureText(text).width <= maxW) return text;
  let out = text;
  while (out.length > 4 && ctx.measureText(`${out}…`).width > maxW) {
    out = out.slice(0, -1);
  }
  return `${out.trim()}…`;
}

function drawWrapped(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxW: number,
  lineH: number,
  maxLines: number
): void {
  const words = text.split(' ');
  let line = '';
  let row = 0;
  for (let i = 0; i < words.length; i++) {
    const candidate = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(candidate).width <= maxW) {
      line = candidate;
    } else {
      if (row === maxLines - 1) {
        ctx.fillText(truncateText(ctx, `${line} ${words[i]}`, maxW), x, y + row * lineH);
        return;
      }
      ctx.fillText(line, x, y + row * lineH);
      row++;
      line = words[i];
    }
  }
  if (line && row < maxLines) {
    ctx.fillText(line, x, y + row * lineH);
  }
}

function hitTestScrollbar(px: number, py: number): -1 | 1 | null {
  if (pointInRect(px, py, SCROLL_UP_RECT)) return -1;
  if (pointInRect(px, py, SCROLL_DOWN_RECT)) return 1;
  if (pointInRect(px, py, SCROLL_TRACK_RECT)) {
    return py < SCROLL_TRACK_RECT.y + SCROLL_TRACK_RECT.h / 2 ? -1 : 1;
  }
  return null;
}

function drawBoardScrollbar(
  ctx: CanvasRenderingContext2D,
  scrollRow: number,
  maxScrollRow: number,
  visibleRows: number,
  totalRows: number,
  hoveredDir: -1 | 1 | null,
  thumbColor: string
): void {
  const drawArrowBtn = (rect: Rect, dir: -1 | 1, enabled: boolean) => {
    const active = enabled && hoveredDir === dir;
    ctx.fillStyle = active ? '#b86c25' : enabled ? '#2d251e' : '#191512';
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
    ctx.strokeStyle = active ? '#f7bd6f' : enabled ? '#8c6f4a' : '#3a322a';
    ctx.lineWidth = 2;
    ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);
    ctx.fillStyle = enabled ? '#f4dfc0' : '#574c41';
    ctx.beginPath();
    if (dir < 0) {
      ctx.moveTo(rect.x + 24, rect.y + 20);
      ctx.lineTo(rect.x + 36, rect.y + 42);
      ctx.lineTo(rect.x + 12, rect.y + 42);
    } else {
      ctx.moveTo(rect.x + 24, rect.y + 44);
      ctx.lineTo(rect.x + 36, rect.y + 22);
      ctx.lineTo(rect.x + 12, rect.y + 22);
    }
    ctx.closePath();
    ctx.fill();
  };

  drawArrowBtn(SCROLL_UP_RECT, -1, scrollRow > 0);
  ctx.fillStyle = '#120f0d';
  ctx.fillRect(SCROLL_TRACK_RECT.x, SCROLL_TRACK_RECT.y, SCROLL_TRACK_RECT.w, SCROLL_TRACK_RECT.h);
  ctx.strokeStyle = '#4a3d2f';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(SCROLL_TRACK_RECT.x, SCROLL_TRACK_RECT.y, SCROLL_TRACK_RECT.w, SCROLL_TRACK_RECT.h);

  const thumbH = Math.max(46, (visibleRows / Math.max(visibleRows, totalRows)) * SCROLL_TRACK_RECT.h);
  const ratio = maxScrollRow > 0 ? scrollRow / maxScrollRow : 0;
  const thumbY = SCROLL_TRACK_RECT.y + ratio * (SCROLL_TRACK_RECT.h - thumbH);
  ctx.fillStyle = thumbColor;
  ctx.fillRect(SCROLL_TRACK_RECT.x + 3, thumbY + 2, SCROLL_TRACK_RECT.w - 6, thumbH - 4);
  drawArrowBtn(SCROLL_DOWN_RECT, 1, scrollRow < maxScrollRow);
}

function buildGridRects(
  cols: number,
  rows: number,
  padX: number,
  startY: number,
  cardW: number,
  cardH: number,
  gapX: number,
  gapY: number
): Rect[] {
  const out: Rect[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      out.push({ x: padX + c * (cardW + gapX), y: startY + r * (cardH + gapY), w: cardW, h: cardH });
    }
  }
  return out;
}

// =========================================================================
// 1. INTERACTIVE SCROLLABLE 3D CERTIFICATE GALLERY WALL (ALL 15 CERTS)
// =========================================================================
export function createCertWallBoard(scene: Scene): CertWallBoardController {
  const certs = STATION_CONTENT.toolrack.certifications ?? [];
  const W = 1024;
  const H = 512;
  const cols = 3;
  const visibleRows = 2;
  const totalRows = Math.ceil(certs.length / cols);
  const maxScrollRow = Math.max(0, totalRows - visibleRows);

  const texture = new DynamicTexture('interactive_cert_wall_tex', { width: W, height: H }, scene, true);
  const material = createBoardPbr(scene, 'interactiveCertWallMat', texture, '#ece5da', 0.72, 0.05);

  const images: Array<HTMLImageElement | null> = certs.map(() => null);
  const loadingFlags: boolean[] = certs.map(() => false);
  let scrollRow = 0;
  let hoverKey = '';
  let hoveredHit: CertBoardHit | null = null;
  const slotRects = buildGridRects(cols, visibleRows, 22, 74, 298, 202, 16, 16);

  const loadCertIndex = (i: number) => {
    if (i < 0 || i >= certs.length || loadingFlags[i]) return;
    loadingFlags[i] = true;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      images[i] = img;
      const first = scrollRow * cols;
      if (i >= first && i < first + cols * visibleRows) {
        redraw();
      }
    };
    img.src = certs[i].imageUrl;
  };

  const ensureVisibleLoaded = () => {
    const start = scrollRow * cols;
    const end = Math.min(certs.length, start + cols * (visibleRows + 1));
    for (let i = start; i < end; i++) loadCertIndex(i);
  };

  const redraw = () => {
    const ctx = texture.getContext() as CanvasRenderingContext2D;

    // Deep dark timber/slate gallery backing
    ctx.fillStyle = '#1a1714';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#624d36';
    ctx.lineWidth = 6;
    ctx.strokeRect(6, 6, W - 12, H - 12);

    const firstIdx = scrollRow * cols;
    const lastIdx = Math.min(certs.length, firstIdx + cols * visibleRows);

    // Header Bar
    ctx.fillStyle = '#27211b';
    ctx.fillRect(22, 16, W - 44, 44);
    ctx.strokeStyle = '#8b6d47';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(22, 16, W - 44, 44);

    ctx.fillStyle = '#ecd7b4';
    ctx.font = 'bold 19px monospace';
    ctx.fillText(
      `SERTIFIKAT  ·  ${firstIdx + 1}-${lastIdx} DARI ${certs.length}`,
      38,
      44
    );

    ctx.fillStyle = '#d49a4c';
    ctx.font = 'bold 13px monospace';
    ctx.fillText('SCROLL / KLIK ▲ ▼  ·  KLIK SERTIFIKAT', 676, 43);

    // 6 Visible Certificate Frames
    for (let s = 0; s < slotRects.length; s++) {
      const rect = slotRects[s];
      const certIdx = firstIdx + s;
      if (certIdx >= certs.length) {
        ctx.fillStyle = '#141210';
        ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
        ctx.strokeStyle = '#2e2720';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);
        continue;
      }

      const cert = certs[certIdx];
      const isHovered = hoveredHit?.kind === 'cert' && hoveredHit.certIndex === certIdx;

      // Outer frame
      ctx.fillStyle = isHovered ? '#2a2117' : '#120f0d';
      ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
      ctx.strokeStyle = isHovered ? '#f5b056' : '#735a3c';
      ctx.lineWidth = isHovered ? 4 : 2.5;
      ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);

      // Inner ivory certificate mat
      const ix = rect.x + 8;
      const iy = rect.y + 8;
      const iw = rect.w - 16;
      const ih = rect.h - 48;
      ctx.fillStyle = '#ddd4c3';
      ctx.fillRect(ix, iy, iw, ih);

      const img = images[certIdx];
      if (img) {
        drawImageCover(ctx, img, ix + 3, iy + 3, iw - 6, ih - 6);
      } else {
        ctx.fillStyle = '#eae2d2';
        ctx.fillRect(ix + 4, iy + 4, iw - 8, ih - 8);
        ctx.strokeStyle = '#8b7355';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(ix + 12, iy + 12, iw - 24, ih - 24);
        ctx.fillStyle = '#2e241a';
        ctx.font = 'bold 14px monospace';
        ctx.fillText('MEMUAT SERTIFIKAT...', ix + 56, iy + 78);
      }

      // Hover overlay pill
      if (isHovered) {
        ctx.fillStyle = 'rgba(20, 14, 9, 0.84)';
        ctx.fillRect(ix + iw - 122, iy + 8, 114, 24);
        ctx.strokeStyle = '#f5b056';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(ix + iw - 122, iy + 8, 114, 24);
        ctx.fillStyle = '#fde6bc';
        ctx.font = 'bold 11px monospace';
        ctx.fillText('KLIK PERBESAR', ix + iw - 112, iy + 24);
      }

      // Index badge top-left
      ctx.fillStyle = 'rgba(18, 14, 10, 0.82)';
      ctx.fillRect(ix + 6, iy + 6, 36, 20);
      ctx.fillStyle = '#e5be7c';
      ctx.font = 'bold 12px monospace';
      ctx.fillText(`#${String(certIdx + 1).padStart(2, '0')}`, ix + 12, iy + 20);

      // Nameplate bottom
      ctx.fillStyle = isHovered ? '#ffe0a8' : '#dfd0b8';
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText(truncateText(ctx, cert.title, rect.w - 20), rect.x + 10, rect.y + rect.h - 22);

      ctx.fillStyle = '#9c8a72';
      ctx.font = '11px monospace';
      ctx.fillText(`${cert.issuer} · ${cert.date}`, rect.x + 10, rect.y + rect.h - 7);
    }

    drawBoardScrollbar(
      ctx,
      scrollRow,
      maxScrollRow,
      visibleRows,
      totalRows,
      hoveredHit?.kind === 'scroll' ? hoveredHit.dir : null,
      '#c88c42'
    );
    texture.update();
  };

  redraw();
  ensureVisibleLoaded();

  const hitTest = (u: number, v: number): CertBoardHit | null => {
    const px = u * W;
    const py = (1 - v) * H;
    const scrollDir = hitTestScrollbar(px, py);
    if (scrollDir !== null) return { kind: 'scroll', dir: scrollDir };

    const firstIdx = scrollRow * cols;
    for (let s = 0; s < slotRects.length; s++) {
      const certIdx = firstIdx + s;
      if (certIdx < certs.length && pointInRect(px, py, slotRects[s])) {
        return { kind: 'cert', certIndex: certIdx, cert: certs[certIdx] };
      }
    }
    return null;
  };

  const setHover = (hit: CertBoardHit | null) => {
    const nextKey = !hit
      ? ''
      : hit.kind === 'cert'
        ? `c:${hit.certIndex}`
        : `s:${hit.dir}`;
    if (nextKey === hoverKey) return;
    hoverKey = nextKey;
    hoveredHit = hit;
    redraw();
  };

  const scroll = (dir: -1 | 1): boolean => {
    const next = Math.max(0, Math.min(maxScrollRow, scrollRow + dir));
    if (next === scrollRow) return false;
    scrollRow = next;
    ensureVisibleLoaded();
    redraw();
    return true;
  };

  return {
    material,
    texture,
    hitTest,
    setHover,
    scroll,
    getScrollInfo: () => ({ row: scrollRow, maxRow: maxScrollRow, total: certs.length }),
    dispose: () => {
      texture.dispose();
      material.dispose();
    },
  };
}

// =========================================================================
// 2. INTERACTIVE SCROLLABLE 3D PROJECT BOARD ON MEJA DEV PEGBOARD (ALL 10 PROJECTS)
// =========================================================================
export function createProjectWallBoard(
  scene: Scene,
  onActiveProjectChange?: (idx: number) => void
): ProjectWallBoardController {
  const projects = STATION_CONTENT.workbench.projects ?? [];
  const W = 1024;
  const H = 512;
  const cols = 2;
  const visibleRows = 2;
  const totalRows = Math.ceil(projects.length / cols);
  const maxScrollRow = Math.max(0, totalRows - visibleRows);

  const texture = new DynamicTexture('interactive_proj_wall_tex', { width: W, height: H }, scene, true);
  const material = createBoardPbr(scene, 'interactiveProjWallMat', texture, '#ece5d8', 0.76, 0.04);

  const images: Array<HTMLImageElement | null> = projects.map(() => null);
  const loadingFlags: boolean[] = projects.map(() => false);
  let scrollRow = 0;
  let activeProjectIndex = 0;
  let hoverKey = '';
  let hoveredHit: ProjectBoardHit | null = null;
  const slotRects = buildGridRects(cols, visibleRows, 22, 74, 452, 202, 18, 16);

  const loadProjectIndex = (i: number) => {
    if (i < 0 || i >= projects.length || loadingFlags[i]) return;
    loadingFlags[i] = true;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      images[i] = img;
      const first = scrollRow * cols;
      if (i >= first && i < first + cols * visibleRows) {
        redraw();
      }
      if (i === activeProjectIndex) {
        onActiveProjectChange?.(activeProjectIndex);
      }
    };
    img.src = projects[i].imageUrl;
  };

  const ensureVisibleLoaded = () => {
    const start = scrollRow * cols;
    const end = Math.min(projects.length, start + cols * (visibleRows + 1));
    for (let i = start; i < end; i++) loadProjectIndex(i);
  };

  const redraw = () => {
    const ctx = texture.getContext() as CanvasRenderingContext2D;

    // Dark weathered pegboard slate backing
    ctx.fillStyle = '#251d16';
    ctx.fillRect(0, 0, W, H);

    // Subtle pegboard holes texture behind cards
    ctx.fillStyle = '#130e0a';
    for (let y = 14; y < H; y += 22) {
      for (let x = 14; x < W; x += 22) {
        ctx.beginPath();
        ctx.arc(x, y, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.strokeStyle = '#5f4934';
    ctx.lineWidth = 5;
    ctx.strokeRect(4, 4, W - 8, H - 8);

    const firstIdx = scrollRow * cols;
    const lastIdx = Math.min(projects.length, firstIdx + cols * visibleRows);

    // Header Bar
    ctx.fillStyle = '#151c24';
    ctx.fillRect(22, 16, W - 44, 44);
    ctx.strokeStyle = '#2c465c';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(22, 16, W - 44, 44);

    ctx.fillStyle = '#e6f2fc';
    ctx.font = 'bold 19px monospace';
    ctx.fillText(
      `ARSIP PROYEK FADEL  ·  ${firstIdx + 1}-${lastIdx} DARI ${projects.length}`,
      38,
      44
    );

    ctx.fillStyle = '#5cc8f5';
    ctx.font = 'bold 13px monospace';
    ctx.fillText('SCROLL / KLIK ▲ ▼  ·  KLIK KARTU PROYEK', 654, 43);

    // 4 Visible Pinned Project Cards
    for (let s = 0; s < slotRects.length; s++) {
      const rect = slotRects[s];
      const projIdx = firstIdx + s;
      if (projIdx >= projects.length) continue;

      const proj = projects[projIdx];
      const isHovered = hoveredHit?.kind === 'project' && hoveredHit.projectIndex === projIdx;
      const isActive = projIdx === activeProjectIndex;

      // Drop shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
      ctx.fillRect(rect.x + 4, rect.y + 5, rect.w, rect.h);

      // Card paper/dossier body
      ctx.fillStyle = isHovered ? '#1a2430' : '#121922';
      ctx.fillRect(rect.x, rect.y, rect.w, rect.h);

      ctx.strokeStyle = isHovered ? '#f5b056' : isActive ? '#38bdf8' : '#314252';
      ctx.lineWidth = isHovered ? 4 : isActive ? 2.5 : 2;
      ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);

      // Left thumbnail box
      const tx = rect.x + 12;
      const ty = rect.y + 24;
      const tw = 204;
      const th = 148;
      ctx.fillStyle = '#090d13';
      ctx.fillRect(tx, ty, tw, th);

      const img = images[projIdx];
      if (img) {
        drawImageCover(ctx, img, tx, ty, tw, th);
      } else {
        ctx.fillStyle = '#182433';
        ctx.fillRect(tx, ty, tw, th);
        ctx.fillStyle = '#7dd3fc';
        ctx.font = 'bold 15px monospace';
        ctx.fillText(truncateText(ctx, proj.title, tw - 16), tx + 10, ty + 78);
      }
      ctx.strokeStyle = 'rgba(255,255,255,0.14)';
      ctx.lineWidth = 1;
      ctx.strokeRect(tx, ty, tw, th);

      // Right info panel
      const rx = tx + tw + 14;
      const rw = rect.w - (rx - rect.x) - 12;

      // Status pill + index
      const isLive = proj.status === 'active';
      ctx.fillStyle = isLive ? 'rgba(34, 197, 94, 0.2)' : 'rgba(148, 163, 184, 0.16)';
      ctx.fillRect(rx, ty, 64, 20);
      ctx.fillStyle = isLive ? '#4ade80' : '#94a3b8';
      ctx.font = 'bold 11px monospace';
      ctx.fillText(isLive ? 'AKTIF' : 'ARSIP', rx + 12, ty + 14);

      ctx.fillStyle = '#7c8ea3';
      ctx.font = '11px monospace';
      ctx.fillText(proj.date, rx + 74, ty + 14);

      // Title
      ctx.fillStyle = isHovered ? '#ffdfa8' : '#f1f5f9';
      ctx.font = 'bold 18px sans-serif';
      ctx.fillText(truncateText(ctx, proj.title, rw), rx, ty + 44);

      ctx.fillStyle = '#a9b8c8';
      ctx.font = '12px sans-serif';
      drawWrapped(ctx, proj.description, rx, ty + 68, rw, 17, 2);

      // Tech stack chips (up to 3 fitting chips)
      let chipX = rx;
      const chipY = ty + 100;
      ctx.font = 'bold 11px monospace';
      for (const tech of proj.technologies.slice(0, 4)) {
        const cw = Math.ceil(ctx.measureText(tech).width) + 12;
        if (chipX + cw > rx + rw) break;
        ctx.fillStyle = '#1e2f40';
        ctx.fillRect(chipX, chipY, cw, 20);
        ctx.fillStyle = '#7dd3fc';
        ctx.fillText(tech, chipX + 6, chipY + 14);
        chipX += cw + 6;
      }

      // Click CTA
      ctx.fillStyle = isHovered ? '#f5b056' : '#64748b';
      ctx.font = 'bold 12px monospace';
      ctx.fillText(isHovered ? '▶ KLIK BUKA DETAIL & LINK' : 'KLIK UNTUK DETAIL →', rx, ty + 144);

      // Red pushpin at top-center of card
      ctx.fillStyle = '#cc3228';
      ctx.beginPath();
      ctx.arc(rect.x + rect.w / 2, rect.y + 11, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffaba3';
      ctx.beginPath();
      ctx.arc(rect.x + rect.w / 2 - 2, rect.y + 9, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    drawBoardScrollbar(
      ctx,
      scrollRow,
      maxScrollRow,
      visibleRows,
      totalRows,
      hoveredHit?.kind === 'scroll' ? hoveredHit.dir : null,
      '#38bdf8'
    );
    texture.update();
  };

  redraw();
  ensureVisibleLoaded();

  const hitTest = (u: number, v: number): ProjectBoardHit | null => {
    const px = u * W;
    const py = (1 - v) * H;
    const scrollDir = hitTestScrollbar(px, py);
    if (scrollDir !== null) return { kind: 'scroll', dir: scrollDir };

    const firstIdx = scrollRow * cols;
    for (let s = 0; s < slotRects.length; s++) {
      const projIdx = firstIdx + s;
      if (projIdx < projects.length && pointInRect(px, py, slotRects[s])) {
        return { kind: 'project', projectIndex: projIdx, project: projects[projIdx] };
      }
    }
    return null;
  };

  const setHover = (hit: ProjectBoardHit | null) => {
    const nextKey = !hit
      ? ''
      : hit.kind === 'project'
        ? `p:${hit.projectIndex}`
        : `s:${hit.dir}`;
    if (nextKey === hoverKey) return;
    hoverKey = nextKey;
    hoveredHit = hit;
    if (hit?.kind === 'project' && hit.projectIndex !== activeProjectIndex) {
      activeProjectIndex = hit.projectIndex;
      onActiveProjectChange?.(activeProjectIndex);
    }
    redraw();
  };

  const scroll = (dir: -1 | 1): boolean => {
    const next = Math.max(0, Math.min(maxScrollRow, scrollRow + dir));
    if (next === scrollRow) return false;
    scrollRow = next;
    activeProjectIndex = scrollRow * cols;
    ensureVisibleLoaded();
    onActiveProjectChange?.(activeProjectIndex);
    redraw();
    return true;
  };

  return {
    material,
    texture,
    hitTest,
    setHover,
    scroll,
    getActiveProjectIndex: () => activeProjectIndex,
    setActiveProjectIndex: (idx: number) => {
      if (idx < 0 || idx >= projects.length || idx === activeProjectIndex) return;
      activeProjectIndex = idx;
      loadProjectIndex(idx);
      onActiveProjectChange?.(activeProjectIndex);
      redraw();
    },
    getLoadedImage: (idx: number) => {
      loadProjectIndex(idx);
      return images[idx] ?? null;
    },
    dispose: () => {
      texture.dispose();
      material.dispose();
    },
  };
}

// =========================================================================
// 3. PHYSICAL 3D PINNED SKILL STICKY-NOTE TEXTURE GENERATOR
// =========================================================================
export function createSkillNoteMaterial(
  scene: Scene,
  note: SkillPinNote
): { material: PBRMaterial; texture: DynamicTexture } {
  const size = 256;
  const texture = new DynamicTexture(`skill_note_tex_${note.id}`, size, scene, true);
  const ctx = texture.getContext() as CanvasRenderingContext2D;

  // Paper base fill
  ctx.fillStyle = note.color;
  ctx.fillRect(0, 0, size, size);

  // Subtle weathered paper shading & top header band
  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, 'rgba(255,255,255,0.14)');
  grad.addColorStop(0.7, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(20,14,8,0.18)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = note.accent;
  ctx.fillRect(0, 0, size, 12);

  // Subtle horizontal notebook lines
  ctx.strokeStyle = 'rgba(30, 24, 18, 0.12)';
  ctx.lineWidth = 1;
  for (let y = 78; y < 224; y += 26) {
    ctx.beginPath();
    ctx.moveTo(14, y);
    ctx.lineTo(size - 14, y);
    ctx.stroke();
  }

  // Category meta pill
  ctx.fillStyle = note.accent;
  ctx.font = 'bold 12px monospace';
  ctx.fillText(note.meta, 16, 34);

  // Bold Title (2 lines)
  const titleLines = note.shortTitle.split('\n');
  ctx.fillStyle = '#1b1611';
  ctx.font = 'bold 23px sans-serif';
  titleLines.forEach((line, idx) => {
    ctx.fillText(line, 16, 62 + idx * 25);
  });

  // Bulleted key skills
  ctx.fillStyle = '#241e17';
  ctx.font = 'bold 14px monospace';
  const tagsToShow = note.tags.slice(0, 5);
  tagsToShow.forEach((tag, idx) => {
    ctx.fillText(`• ${tag}`, 18, 120 + idx * 22);
  });

  // Bottom click cue strip
  ctx.fillStyle = 'rgba(24, 18, 12, 0.85)';
  ctx.fillRect(14, 224, size - 28, 22);
  ctx.fillStyle = '#f8e6c6';
  ctx.font = 'bold 11px monospace';
  ctx.fillText('KLIK PIN NOTE UNTUK CEK →', 34, 239);

  // Subtle curled bottom-right corner shadow
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath();
  ctx.moveTo(size, size - 20);
  ctx.lineTo(size - 20, size);
  ctx.lineTo(size, size);
  ctx.closePath();
  ctx.fill();

  texture.update();

  const material = createBoardPbr(scene, `skillNoteMat_${note.id}`, texture, '#f0eae0', 0.88, 0.02);
  return { material, texture };
}

export function createProfileWallBoard(scene: Scene): ProfileWallBoardController {
  const data = STATION_CONTENT.corkboard;
  const profile = data.profile!;
  const entries = data.entries ?? [];
  const W = 1024;
  const H = 1024;

  const texture = new DynamicTexture('interactive_profile_cork_tex', { width: W, height: H }, scene, true);
  const material = createBoardPbr(scene, 'interactiveProfileCorkMat', texture, '#e8dfd1', 0.86, 0.03);

  const corkBg = document.createElement('canvas');
  corkBg.width = W;
  corkBg.height = H;
  const bgCtx = corkBg.getContext('2d')!;
  bgCtx.fillStyle = '#68482d';
  bgCtx.fillRect(0, 0, W, H);
  const rand = seededRandom(7731);
  for (let i = 0; i < 4200; i++) {
    const x = rand() * W;
    const y = rand() * H;
    const s = 1.5 + rand() * 3.8;
    bgCtx.fillStyle =
      rand() > 0.5 ? 'rgba(34, 20, 10, 0.34)' : 'rgba(176, 134, 88, 0.25)';
    bgCtx.fillRect(x, y, s, s);
  }
  // Subtle edge vignette on cork
  const vig = bgCtx.createRadialGradient(W / 2, H / 2, W * 0.28, W / 2, H / 2, W * 0.72);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(18, 11, 6, 0.42)');
  bgCtx.fillStyle = vig;
  bgCtx.fillRect(0, 0, W, H);

  // Interactive card regions
  const bioRect: Rect = { x: 28, y: 74, w: 516, h: 332 };
  const storyRect: Rect = { x: 28, y: 424, w: 516, h: 198 };
  const cvRect: Rect = { x: 566, y: 74, w: 430, h: 548 };

  // Chronological left-to-right ISOmedik career steps:
  // entries[3] = Admin Claim (2023-2025), entries[2] = Finance Reconcile (2025-2026), entries[1] = IT Junior (2026-Kini)
  const careerCards: Array<{
    rect: Rect;
    entryIndex: number;
    step: string;
    bg: string;
    accent: string;
    active?: boolean;
  }> = [
      {
        rect: { x: 28, y: 656, w: 308, h: 334 },
        entryIndex: 3,
        step: '01',
        bg: '#e1d6be',
        accent: '#6f4e2a',
      },
      {
        rect: { x: 358, y: 656, w: 308, h: 334 },
        entryIndex: 2,
        step: '02',
        bg: '#e6cf99',
        accent: '#8a5216',
      },
      {
        rect: { x: 688, y: 656, w: 308, h: 334 },
        entryIndex: 1,
        step: '03',
        bg: '#c7ddb9',
        accent: '#235a2a',
        active: true,
      },
    ];

  let portraitImg: HTMLImageElement | null = null;
  let hoverKey = '';
  let hoveredHit: ProfileBoardHit | null = null;

  const drawPin = (ctx: CanvasRenderingContext2D, x: number, y: number, color = '#cc3228') => {
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.arc(x + 3, y + 4, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.arc(x - 2.5, y - 2.5, 2.6, 0, Math.PI * 2);
    ctx.fill();
  };

  const redraw = () => {
    const ctx = texture.getContext() as CanvasRenderingContext2D;
    ctx.drawImage(corkBg, 0, 0);

    // Header Brass/Iron Banner
    ctx.fillStyle = '#1f1914';
    ctx.fillRect(24, 16, W - 48, 44);
    ctx.strokeStyle = '#8b6d47';
    ctx.lineWidth = 2;
    ctx.strokeRect(24, 16, W - 48, 44);

    ctx.fillStyle = '#efe0c2';
    ctx.font = 'bold 20px monospace';
    ctx.fillText('PAPAN PROFIL & KARIER: FADEL MUHAMAD RIFAI', 40, 44);
    ctx.fillStyle = '#e5a44d';
    ctx.font = 'bold 13px monospace';
    ctx.fillText('KLIK KARTU / Resume', 824, 43);

    // --- 1. IDENTITY & POLAROID PHOTO CARD (TOP-LEFT) ---
    {
      const r = bioRect;
      const isHov = hoveredHit?.kind === 'bio';
      ctx.fillStyle = 'rgba(0,0,0,0.42)';
      ctx.fillRect(r.x + 6, r.y + 7, r.w, r.h);

      ctx.fillStyle = '#ece3d0';
      ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.strokeStyle = isHov ? '#e68a24' : '#857056';
      ctx.lineWidth = isHov ? 5 : 2;
      ctx.strokeRect(r.x, r.y, r.w, r.h);

      // Top dark dossier strip
      ctx.fillStyle = '#251e18';
      ctx.fillRect(r.x, r.y, r.w, 34);
      ctx.fillStyle = '#f0c682';
      ctx.font = 'bold 13px monospace';
      ctx.fillText('DOSSIER IDENTITAS PENYINTAS // AKTIF', r.x + 16, r.y + 22);

      // Polaroid frame with real photo
      const px = r.x + 18;
      const py = r.y + 50;
      const pw = 148;
      const ph = 184;
      ctx.fillStyle = '#f7f3ea';
      ctx.fillRect(px, py, pw, ph);
      ctx.strokeStyle = 'rgba(30, 22, 16, 0.25)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(px, py, pw, ph);

      ctx.fillStyle = '#1f1c18';
      ctx.fillRect(px + 8, py + 8, pw - 16, 140);
      if (portraitImg) {
        drawImageCover(ctx, portraitImg, px + 8, py + 8, pw - 16, 140);
      } else {
        ctx.fillStyle = '#5c5249';
        ctx.beginPath();
        ctx.arc(px + pw / 2, py + 58, 24, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(px + 38, py + 90, 72, 48);
      }
      ctx.fillStyle = '#2c2219';
      ctx.font = 'bold 12px monospace';
      ctx.fillText(profile.callsign, px + 11, py + 170);

      // Identity Details right of Polaroid
      const ix = px + pw + 18;
      const iw = r.w - (ix - r.x) - 16;

      ctx.fillStyle = '#1b1510';
      ctx.font = 'bold 22px sans-serif';
      ctx.fillText(truncateText(ctx, profile.name, iw), ix, r.y + 76);

      ctx.fillStyle = '#993e18';
      ctx.font = 'bold 15px monospace';
      ctx.fillText(profile.role.toUpperCase(), ix, r.y + 102);

      ctx.fillStyle = '#473a2d';
      ctx.font = '14px monospace';
      ctx.fillText(profile.badge, ix, r.y + 128);
      ctx.fillText(profile.email, ix, r.y + 150);
      ctx.fillText(`Web: ${profile.website}`, ix, r.y + 172);

      // Bio quote snippet
      ctx.fillStyle = '#2e241b';
      ctx.font = 'italic 14px sans-serif';
      drawWrapped(ctx, `"${data.intro}"`, ix, r.y + 202, iw, 19, 3);

      // Bottom metrics bar inside bio card
      ctx.fillStyle = '#26201a';
      ctx.fillRect(r.x + 16, r.y + r.h - 46, r.w - 32, 32);
      ctx.fillStyle = '#e5cfa6';
      ctx.font = 'bold 13px monospace';
      ctx.fillText('10 PROYEK  ·  15 SERTIFIKAT  ·  GITHUB @faaadelmr', r.x + 28, r.y + r.h - 25);
      if (isHov) {
        ctx.fillStyle = '#f5b056';
        ctx.fillText('▶ BUKA', r.x + r.w - 86, r.y + r.h - 25);
      }
    }

    // --- 2. ORIGIN STORY & EDUCATION CARD (MID-LEFT) ---
    {
      const r = storyRect;
      const isHov = hoveredHit?.kind === 'story';
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.fillRect(r.x + 6, r.y + 7, r.w, r.h);

      ctx.fillStyle = '#ded4c2';
      ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.strokeStyle = isHov ? '#e68a24' : '#857056';
      ctx.lineWidth = isHov ? 5 : 2;
      ctx.strokeRect(r.x, r.y, r.w, r.h);

      ctx.fillStyle = '#8c3b1e';
      ctx.font = 'bold 13px monospace';
      ctx.fillText('PERJALANAN & PENDIDIKAN  ·  2022-2026', r.x + 18, r.y + 28);

      ctx.fillStyle = '#1f1812';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText('Dari Administrasi Klaim Hingga IT Junior', r.x + 18, r.y + 56);

      ctx.fillStyle = '#362c22';
      ctx.font = '14px sans-serif';
      const storyText = entries[0]?.description ?? '';
      drawWrapped(ctx, storyText, r.x + 18, r.y + 82, r.w - 36, 20, 3);

      // Education pill footer
      ctx.fillStyle = '#2d251d';
      ctx.fillRect(r.x + 18, r.y + r.h - 40, r.w - 36, 28);
      ctx.fillStyle = '#f1d6a8';
      ctx.font = 'bold 12px monospace';
      ctx.fillText(truncateText(ctx, profile.education, r.w - 52), r.x + 26, r.y + r.h - 21);
    }

    // --- 3. PINNED A4 ATS CV DOCUMENT SHEET (RIGHT COLUMN — public/resume/ats.pdf) ---
    {
      const r = cvRect;
      const isHov = hoveredHit?.kind === 'cv';
      ctx.fillStyle = 'rgba(0,0,0,0.48)';
      ctx.fillRect(r.x + 8, r.y + 9, r.w, r.h);

      // Crisp clean white-ivory A4 resume paper matching real ats.pdf!
      ctx.fillStyle = '#f6f5f2';
      ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.strokeStyle = isHov ? '#e68a24' : '#9c9284';
      ctx.lineWidth = isHov ? 5 : 2;
      ctx.strokeRect(r.x, r.y, r.w, r.h);

      // Corner red "Resume · PDF" ribbon badge
      ctx.fillStyle = '#b42b22';
      ctx.fillRect(r.x + r.w - 134, r.y + 12, 122, 28);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 13px monospace';
      ctx.fillText('Resume · PDF', r.x + r.w - 122, r.y + 31);

      // Authentic miniature header of ats.pdf
      const mx = r.x + 22;
      ctx.fillStyle = '#111827';
      ctx.font = 'bold 19px sans-serif';
      ctx.fillText(truncateText(ctx, profile.name, r.w - 170), mx, r.y + 44);
      ctx.fillStyle = '#4b5563';
      ctx.font = '14px sans-serif';
      ctx.fillText('Web Developer  ·  IT Junior', mx, r.y + 66);
      ctx.fillStyle = '#6b7280';
      ctx.font = '11px monospace';
      ctx.fillText(`${profile.email} · ${profile.website}`, mx, r.y + 86);

      ctx.fillStyle = '#e5e7eb';
      ctx.fillRect(mx, r.y + 96, r.w - 44, 2);

      // Two-column ATS layout replica (Left: Profile + Experience + Projects | Right: Skills + Education)
      const colLW = 248;
      const colRX = mx + colLW + 14;
      const colRW = r.w - 44 - colLW - 14;

      // Left Col: Profile
      ctx.fillStyle = '#1f2937';
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText('Profile', mx, r.y + 118);
      ctx.fillStyle = '#4b5563';
      ctx.font = '11px sans-serif';
      drawWrapped(ctx, data.intro, mx, r.y + 135, colLW, 14, 3);

      // Left Col: Experience
      ctx.fillStyle = '#1f2937';
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText('Experience', mx, r.y + 194);

      const cvJobs = [
        ['IT Junior, ISOmedik', 'Feb 2026-Kini', '• SQL operasional, dashboard, VB.Net & PC repair'],
        ['Finance Reconcile, ISOmedik', 'Okt 2025-Feb 2026', '• Rekonsiliasi data RS & transaksi internal'],
        ['Admin Claim, ISOmedik', 'Nov 2023-Okt 2025', '• Input klaim, scan & pengarsipan dokumen'],
      ];
      cvJobs.forEach(([role, period, bullet], idx) => {
        const jy = r.y + 214 + idx * 54;
        ctx.fillStyle = '#111827';
        ctx.font = 'bold 12px sans-serif';
        ctx.fillText(role, mx, jy);
        ctx.fillStyle = '#6b7280';
        ctx.font = '10px monospace';
        ctx.fillText(period, mx, jy + 14);
        ctx.fillStyle = '#4b5563';
        ctx.font = '10.5px sans-serif';
        ctx.fillText(truncateText(ctx, bullet, colLW), mx, jy + 30);
      });

      // Left Col: Projects
      ctx.fillStyle = '#1f2937';
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText('Featured Projects', mx, r.y + 392);
      ctx.fillStyle = '#111827';
      ctx.font = 'bold 11.5px sans-serif';
      ctx.fillText('• InGameTracker (Rust · Win32 ETW)', mx, r.y + 412);
      ctx.fillText('• PDF-adel (Local Browser PDF)', mx, r.y + 430);
      ctx.fillText('• ohmycode & Lunga Resume AI', mx, r.y + 448);

      // Right Col: Skills Pills (matching real ats.pdf!)
      ctx.fillStyle = '#1f2937';
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText('Skills', colRX, r.y + 118);

      const atsSkills = [
        'SQL',
        'VB.Net',
        'AI Coding',
        'Dashboard BI',
        'Adv. Excel',
        'Reconcile',
        'Admin Klaim',
        'OS & Driver',
        'PC Repair',
      ];
      let sy = r.y + 130;
      ctx.font = 'bold 10.5px monospace';
      atsSkills.forEach((sk) => {
        ctx.fillStyle = '#e5e7eb';
        ctx.fillRect(colRX, sy, colRW, 20);
        ctx.fillStyle = '#1f2937';
        ctx.fillText(sk, colRX + 8, sy + 14);
        sy += 24;
      });

      // Right Col: Education
      ctx.fillStyle = '#1f2937';
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText('Education', colRX, r.y + 370);
      ctx.fillStyle = '#111827';
      ctx.font = 'bold 11.5px sans-serif';
      ctx.fillText('S.Kom Ilmu', colRX, r.y + 388);
      ctx.fillText('Komputer', colRX, r.y + 403);
      ctx.fillStyle = '#4b5563';
      ctx.font = '10.5px sans-serif';
      ctx.fillText('Univ. Dian', colRX, r.y + 422);
      ctx.fillText('Nusantara', colRX, r.y + 436);
      ctx.fillText('Lulus 2026', colRX, r.y + 452);

      // Prominent Interactive Bottom Action Bar on CV Sheet
      ctx.fillStyle = isHov ? '#b85c16' : '#1b2430';
      ctx.fillRect(r.x + 16, r.y + r.h - 60, r.w - 32, 44);
      ctx.strokeStyle = isHov ? '#ffd38a' : '#38bdf8';
      ctx.lineWidth = 2;
      ctx.strokeRect(r.x + 16, r.y + r.h - 60, r.w - 32, 44);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 15px monospace';
      ctx.fillText('▶ KLIK BUKA & UNDUH Resume (PDF)', r.x + 56, r.y + r.h - 33);
    }

    // --- 4. BOTTOM 3-STEP ISOMEDIK CAREER TIMELINE CARDS ---
    careerCards.forEach((card) => {
      const entry = entries[card.entryIndex];
      if (!entry) return;
      const r = card.rect;
      const isHov = hoveredHit?.kind === 'career' && hoveredHit.entryIndex === card.entryIndex;

      ctx.fillStyle = 'rgba(0,0,0,0.42)';
      ctx.fillRect(r.x + 5, r.y + 6, r.w, r.h);

      ctx.fillStyle = card.bg;
      ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.fillStyle = card.accent;
      ctx.fillRect(r.x, r.y, r.w, 12);

      ctx.strokeStyle = isHov ? '#e68a24' : 'rgba(40, 30, 20, 0.38)';
      ctx.lineWidth = isHov ? 5 : 2;
      ctx.strokeRect(r.x, r.y, r.w, r.h);

      // Step badge & period
      ctx.fillStyle = card.accent;
      ctx.font = 'bold 13px monospace';
      ctx.fillText(`TAHAP ${card.step}  ·  ${entry.meta}`, r.x + 16, r.y + 40);

      if (card.active) {
        ctx.fillStyle = '#1e5b27';
        ctx.fillRect(r.x + r.w - 76, r.y + 22, 62, 22);
        ctx.fillStyle = '#d9f9d6';
        ctx.font = 'bold 11px monospace';
        ctx.fillText('AKTIF', r.x + r.w - 64, r.y + 37);
      }

      // Role Title
      ctx.fillStyle = '#1b1510';
      ctx.font = 'bold 20px sans-serif';
      const cleanTitle = entry.title.replace(', ISOmedik', '');
      ctx.fillText(cleanTitle, r.x + 16, r.y + 74);
      ctx.fillStyle = '#5c4936';
      ctx.font = 'bold 13px monospace';
      ctx.fillText('ISOmedik', r.x + 16, r.y + 96);

      // Full description wrapped cleanly
      ctx.fillStyle = '#2d241b';
      ctx.font = '14px sans-serif';
      drawWrapped(ctx, entry.description, r.x + 16, r.y + 124, r.w - 32, 20, 6);

      // Tech/Skill tags at bottom
      const tags = entry.tags ?? [];
      let tx = r.x + 16;
      const ty = r.y + r.h - 68;
      ctx.font = 'bold 11px monospace';
      for (const tg of tags.slice(0, 3)) {
        const tw = Math.ceil(ctx.measureText(tg).width) + 12;
        if (tx + tw > r.x + r.w - 14) break;
        ctx.fillStyle = 'rgba(28, 22, 16, 0.14)';
        ctx.fillRect(tx, ty, tw, 22);
        ctx.fillStyle = '#231b13';
        ctx.fillText(tg, tx + 6, ty + 15);
        tx += tw + 6;
      }

      // Bottom hover cue
      ctx.fillStyle = isHov ? '#9c3f14' : '#574837';
      ctx.font = 'bold 12px monospace';
      ctx.fillText(isHov ? '▶ KLIK LIHAT DETAIL TAHAP' : 'KLIK DETAIL KARIER →', r.x + 16, r.y + r.h - 18);
    });

    // --- 5. TACTICAL RED STRING & PUSHPINS LINKING BIO → CAREER 01 → 02 → 03 → Resume ---
    const pins: Array<[number, number]> = [
      [bioRect.x + bioRect.w / 2, bioRect.y + 12],
      [storyRect.x + 28, storyRect.y + 12],
      [careerCards[0].rect.x + careerCards[0].rect.w / 2, careerCards[0].rect.y + 12],
      [careerCards[1].rect.x + careerCards[1].rect.w / 2, careerCards[1].rect.y + 12],
      [careerCards[2].rect.x + careerCards[2].rect.w / 2, careerCards[2].rect.y + 12],
      [cvRect.x + cvRect.w / 2, cvRect.y + 12],
    ];

    ctx.strokeStyle = '#b92c22';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(pins[2][0], pins[2][1]);
    ctx.lineTo(pins[3][0], pins[3][1]);
    ctx.lineTo(pins[4][0], pins[4][1]);
    ctx.lineTo(pins[5][0], pins[5][1]);
    ctx.stroke();

    for (const [px, py] of pins) {
      drawPin(ctx, px, py);
    }

    texture.update();
  };

  redraw();

  // Load real portrait photo asynchronously onto the Polaroid frame
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    portraitImg = img;
    redraw();
  };
  img.src = profile.avatarUrl;

  const hitTest = (u: number, v: number): ProfileBoardHit | null => {
    const px = u * W;
    const py = (1 - v) * H;
    if (pointInRect(px, py, cvRect)) return { kind: 'cv' };
    if (pointInRect(px, py, bioRect)) return { kind: 'bio' };
    if (pointInRect(px, py, storyRect)) return { kind: 'story' };
    for (const card of careerCards) {
      if (pointInRect(px, py, card.rect)) {
        const entry = entries[card.entryIndex];
        if (entry) {
          return {
            kind: 'career',
            entryIndex: card.entryIndex,
            title: entry.title,
            meta: entry.meta,
          };
        }
      }
    }
    return null;
  };

  const setHover = (hit: ProfileBoardHit | null) => {
    const nextKey = !hit
      ? ''
      : hit.kind === 'career'
        ? `career:${hit.entryIndex}`
        : hit.kind;
    if (nextKey === hoverKey) return;
    hoverKey = nextKey;
    hoveredHit = hit;
    redraw();
  };

  return {
    material,
    texture,
    hitTest,
    setHover,
    dispose: () => {
      texture.dispose();
      material.dispose();
    },
  };
}
