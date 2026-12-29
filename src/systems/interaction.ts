import {
  Color3,
  HighlightLayer,
  Mesh,
  PointerEventTypes,
  Scene,
} from '@babylonjs/core';
import { SkillPinNote, STATION_CONTENT, StationId } from '../data/portfolioData';
import { SkillNoteProp, StationHotspot } from '../scene/toolsAndProps';
import {
  CertWallBoardController,
  ProfileBoardHit,
  ProfileWallBoardController,
  ProjectWallBoardController,
} from '../scene/interactiveBoards';

export interface HoverTooltipInfo {
  title: string;
  sub: string;
  action?: string;
}

export interface DiegeticBoardDeps {
  getCurrentStation: () => StationId;
  certBoard: CertWallBoardController;
  projectBoard: ProjectWallBoardController;
  profileBoard: ProfileWallBoardController;
  skillNotes: SkillNoteProp[];
  isModalOpen: () => boolean;
}

export interface InteractionCallbacks {
  onHover: (info: HoverTooltipInfo | null, clientX: number, clientY: number) => void;
  onSelectStation: (stationId: Exclude<StationId, 'overview'>) => void;
  onOpenCert: (certIndex: number) => void;
  onOpenProject: (projectIndex: number) => void;
  onOpenSkillNote: (note: SkillPinNote) => void;
  onOpenProfileItem: (hit: ProfileBoardHit) => void;
  onScrollSound: () => void;
}

export interface InteractionSystem {
  update: (dt: number) => void;
  clearHover: () => void;
  dispose: () => void;
}

export function createInteractionSystem(
  scene: Scene,
  canvas: HTMLCanvasElement,
  hotspots: StationHotspot[],
  windowMeshes: Mesh[],
  leftWindowMeshes: Mesh[],
  rightWindowMeshes: Mesh[],
  boardDeps: DiegeticBoardDeps,
  callbacks: InteractionCallbacks
): InteractionSystem {
  windowMeshes.forEach((m) => {
    m.metadata = { ...(m.metadata || {}), stationId: 'window' };
  });
  leftWindowMeshes.forEach((m) => {
    m.metadata = { ...(m.metadata || {}), stationId: 'windowLeft' };
  });
  rightWindowMeshes.forEach((m) => {
    m.metadata = { ...(m.metadata || {}), stationId: 'windowRight' };
  });

  const stationMeshesMap = new Map<Exclude<StationId, 'overview'>, Mesh[]>();
  hotspots.forEach((h) => stationMeshesMap.set(h.stationId, h.meshes));
  stationMeshesMap.set('window', windowMeshes);
  stationMeshesMap.set('windowLeft', leftWindowMeshes);
  stationMeshesMap.set('windowRight', rightWindowMeshes);

  const skillNoteById = new Map<string, SkillNoteProp>();
  boardDeps.skillNotes.forEach((sn) => skillNoteById.set(sn.note.id, sn));

  const highlightLayer = new HighlightLayer('stationHighlight', scene);
  highlightLayer.innerGlow = false;
  highlightLayer.outerGlow = true;
  highlightLayer.blurHorizontalSize = 0.8;
  highlightLayer.blurVerticalSize = 0.8;

  let hoveredStation: Exclude<StationId, 'overview'> | null = null;
  let hoveredSkillNoteId: string | null = null;
  let hoveredBoardUnderCursor: 'cert' | 'project' | null = null;
  let activeTapPointerId: number | null = null;
  let pointerDownX = 0;
  let pointerDownY = 0;
  let pointerDownTime = 0;
  let lastWheelTime = 0;

  const clearHighlight = () => {
    highlightLayer.removeAllMeshes();
    hoveredStation = null;
    hoveredSkillNoteId = null;
  };

  const clearHover = () => {
    clearHighlight();
    hoveredBoardUnderCursor = null;
    boardDeps.certBoard.setHover(null);
    boardDeps.projectBoard.setHover(null);
    boardDeps.profileBoard.setHover(null);
    canvas.classList.remove('pointer-interactive');
    callbacks.onHover(null, 0, 0);
  };

  const highlightWholeStation = (next: Exclude<StationId, 'overview'>) => {
    if (hoveredStation === next && hoveredSkillNoteId === null) return;
    clearHighlight();
    hoveredStation = next;
    const meshes = stationMeshesMap.get(next) || [];
    const isWindowStation =
      next === 'window' || next === 'windowLeft' || next === 'windowRight';
    const glowColor = isWindowStation
      ? new Color3(0.86, 0.32, 0.24)
      : new Color3(0.92, 0.56, 0.22);
    for (let i = 0; i < Math.min(meshes.length, 10); i++) {
      if (meshes[i].isVisible) {
        highlightLayer.addMesh(meshes[i], glowColor);
      }
    }
  };

  const highlightSingleSkillNote = (noteProp: SkillNoteProp) => {
    if (hoveredSkillNoteId === noteProp.note.id) return;
    clearHighlight();
    hoveredSkillNoteId = noteProp.note.id;
    highlightLayer.addMesh(noteProp.mesh, new Color3(0.96, 0.68, 0.24));
  };

  const handlePointerMove = (clientX: number, clientY: number) => {
    if (boardDeps.isModalOpen()) {
      clearHover();
      return;
    }

    const rect = canvas.getBoundingClientRect();
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    const currentStation = boardDeps.getCurrentStation();
    const inDiegeticWall =
      currentStation === 'toolrack' ||
      currentStation === 'workbench' ||
      currentStation === 'corkboard';

    const pick = scene.pick(px, py, (mesh) => Boolean(mesh.metadata?.stationId));
    if (!pick?.hit || !pick.pickedMesh) {
      clearHover();
      return;
    }

    const meta = pick.pickedMesh.metadata as {
      stationId?: Exclude<StationId, 'overview'>;
      boardType?: 'cert' | 'project' | 'profile';
      skillNoteId?: string;
      monitorPreview?: boolean;
    };

    const pickedStation = meta.stationId ?? null;
    hoveredBoardUnderCursor =
      meta.boardType === 'cert' || meta.boardType === 'project' ? meta.boardType : null;

    // --- FINE-GRAINED DIRECT 3D WALL / DESK INTERACTION WHEN FOCUSED ---
    if (inDiegeticWall && pickedStation === currentStation) {
      // 0. Interactive 3D Tactical Profile & ATS CV Corkboard (Front-Left Pier)
      if (meta.boardType === 'profile') {
        clearHighlight();
        boardDeps.certBoard.setHover(null);
        boardDeps.projectBoard.setHover(null);
        const uv = pick.getTextureCoordinates();
        const hit = uv ? boardDeps.profileBoard.hitTest(uv.x, uv.y) : null;
        boardDeps.profileBoard.setHover(hit);

        if (hit) {
          canvas.classList.add('pointer-interactive');
          if (hit.kind === 'cv') {
            callbacks.onHover(
              {
                action: 'Klik buka & unduh PDF',
                title: 'Resume Fadel Muhamad Rifai, S.Kom',
                sub: 'Lihat atau unduh ats.pdf langsung',
              },
              clientX,
              clientY
            );
          } else if (hit.kind === 'bio') {
            callbacks.onHover(
              {
                action: 'Klik buka profil',
                title: 'Profil Fadel Muhamad Rifai, S.Kom',
                sub: 'IT Junior & Web Developer · S.Kom UNDIRA',
              },
              clientX,
              clientY
            );
          } else if (hit.kind === 'story') {
            callbacks.onHover(
              {
                action: 'Klik baca perjalanan',
                title: 'Dari Administrasi Klaim Hingga IT Junior',
                sub: 'Perjalanan karier & lulusan S.Kom UNDIRA',
              },
              clientX,
              clientY
            );
          } else {
            callbacks.onHover(
              {
                action: 'Klik detail tahap karier',
                title: hit.title,
                sub: hit.meta,
              },
              clientX,
              clientY
            );
          }
          return;
        }
        canvas.classList.remove('pointer-interactive');
        callbacks.onHover(null, clientX, clientY);
        return;
      }
      // 1. Scrollable 3D Certificate Wall (Left Wall)
      if (meta.boardType === 'cert') {
        clearHighlight();
        boardDeps.projectBoard.setHover(null);
        const uv = pick.getTextureCoordinates();
        const hit = uv ? boardDeps.certBoard.hitTest(uv.x, uv.y) : null;
        boardDeps.certBoard.setHover(hit);

        if (hit?.kind === 'cert') {
          canvas.classList.add('pointer-interactive');
          callbacks.onHover(
            {
              action: 'Klik untuk perbesar',
              title: hit.cert.title,
              sub: `${hit.cert.issuer} · ${hit.cert.date}`,
            },
            clientX,
            clientY
          );
          return;
        }
        if (hit?.kind === 'scroll') {
          canvas.classList.add('pointer-interactive');
          callbacks.onHover(
            {
              action: 'Klik atau Scroll',
              title: hit.dir < 0 ? 'Geser Sertifikat ke Atas' : 'Geser Sertifikat ke Bawah',
              sub: 'Gunakan roda mouse untuk melihat semua 15 sertifikat',
            },
            clientX,
            clientY
          );
          return;
        }
        canvas.classList.remove('pointer-interactive');
        callbacks.onHover(null, clientX, clientY);
        return;
      }

      // 2. Physical 3D Pinned Skill Sticky Notes (Left Wall)
      if (meta.skillNoteId) {
        boardDeps.certBoard.setHover(null);
        boardDeps.projectBoard.setHover(null);
        const sn = skillNoteById.get(meta.skillNoteId);
        if (sn) {
          highlightSingleSkillNote(sn);
          canvas.classList.add('pointer-interactive');
          callbacks.onHover(
            {
              action: 'Klik pin note',
              title: sn.note.title,
              sub: sn.note.tags.slice(0, 4).join(' · '),
            },
            clientX,
            clientY
          );
          return;
        }
      }

      // 3. Scrollable 3D Project Showcase Board (Right Wall Pegboard)
      if (meta.boardType === 'project') {
        clearHighlight();
        boardDeps.certBoard.setHover(null);
        const uv = pick.getTextureCoordinates();
        const hit = uv ? boardDeps.projectBoard.hitTest(uv.x, uv.y) : null;
        boardDeps.projectBoard.setHover(hit);

        if (hit?.kind === 'project') {
          canvas.classList.add('pointer-interactive');
          callbacks.onHover(
            {
              action: 'Klik untuk detail & link',
              title: hit.project.title,
              sub: hit.project.technologies.slice(0, 4).join(' · '),
            },
            clientX,
            clientY
          );
          return;
        }
        if (hit?.kind === 'scroll') {
          canvas.classList.add('pointer-interactive');
          callbacks.onHover(
            {
              action: 'Klik atau Scroll',
              title: hit.dir < 0 ? 'Geser Proyek ke Atas' : 'Geser Proyek ke Bawah',
              sub: 'Gunakan roda mouse untuk melihat semua 10 proyek',
            },
            clientX,
            clientY
          );
          return;
        }
        canvas.classList.remove('pointer-interactive');
        callbacks.onHover(null, clientX, clientY);
        return;
      }

      // 4. Main Widescreen Monitor Live Preview (Meja Dev)
      if (meta.monitorPreview) {
        clearHighlight();
        boardDeps.projectBoard.setHover(null);
        const projects = STATION_CONTENT.workbench.projects ?? [];
        const activeIdx = boardDeps.projectBoard.getActiveProjectIndex();
        const activeProj = projects[activeIdx];
        if (activeProj) {
          canvas.classList.add('pointer-interactive');
          callbacks.onHover(
            {
              action: 'Monitor Pratinjau · Klik detail',
              title: activeProj.title,
              sub: activeProj.technologies.slice(0, 4).join(' · '),
            },
            clientX,
            clientY
          );
          return;
        }
      }

      // Non-interactive surface of the currently focused station
      clearHover();
      return;
    }

    // --- ROOM-LEVEL STATION HOVER (OVERVIEW OR SWITCHING TO ANOTHER STATION) ---
    boardDeps.certBoard.setHover(null);
    boardDeps.projectBoard.setHover(null);
    boardDeps.profileBoard.setHover(null);
    if (pickedStation) {
      highlightWholeStation(pickedStation);
      canvas.classList.add('pointer-interactive');
      const content = STATION_CONTENT[pickedStation];
      callbacks.onHover(
        {
          action: 'Klik untuk periksa',
          title: content.hoverLabel,
          sub: content.hoverSub,
        },
        clientX,
        clientY
      );
    } else {
      clearHover();
    }
  };

  const handleClick = (clientX: number, clientY: number) => {
    if (boardDeps.isModalOpen()) return;

    const rect = canvas.getBoundingClientRect();
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    const currentStation = boardDeps.getCurrentStation();
    const inDiegeticWall =
      currentStation === 'toolrack' ||
      currentStation === 'workbench' ||
      currentStation === 'corkboard';

    const pick = scene.pick(px, py, (mesh) => Boolean(mesh.metadata?.stationId));
    if (!pick?.hit || !pick.pickedMesh) return;

    const meta = pick.pickedMesh.metadata as {
      stationId?: Exclude<StationId, 'overview'>;
      boardType?: 'cert' | 'project' | 'profile';
      skillNoteId?: string;
      monitorPreview?: boolean;
    };
    const pickedStation = meta.stationId;
    if (!pickedStation) return;

    // Direct 3D item clicks when already viewing that wall/desk
    if (inDiegeticWall && pickedStation === currentStation) {
      if (meta.boardType === 'profile') {
        const uv = pick.getTextureCoordinates();
        const hit = uv ? boardDeps.profileBoard.hitTest(uv.x, uv.y) : null;
        if (hit) {
          callbacks.onOpenProfileItem(hit);
        }
        return;
      }
      if (meta.boardType === 'cert') {
        const uv = pick.getTextureCoordinates();
        const hit = uv ? boardDeps.certBoard.hitTest(uv.x, uv.y) : null;
        if (hit?.kind === 'scroll') {
          if (boardDeps.certBoard.scroll(hit.dir)) callbacks.onScrollSound();
          return;
        }
        if (hit?.kind === 'cert') {
          callbacks.onOpenCert(hit.certIndex);
          return;
        }
        return;
      }

      if (meta.skillNoteId) {
        const sn = skillNoteById.get(meta.skillNoteId);
        if (sn) {
          callbacks.onOpenSkillNote(sn.note);
          return;
        }
      }

      if (meta.boardType === 'project') {
        const uv = pick.getTextureCoordinates();
        const hit = uv ? boardDeps.projectBoard.hitTest(uv.x, uv.y) : null;
        if (hit?.kind === 'scroll') {
          if (boardDeps.projectBoard.scroll(hit.dir)) callbacks.onScrollSound();
          return;
        }
        if (hit?.kind === 'project') {
          boardDeps.projectBoard.setActiveProjectIndex(hit.projectIndex);
          callbacks.onOpenProject(hit.projectIndex);
          return;
        }
        return;
      }

      if (meta.monitorPreview) {
        callbacks.onOpenProject(boardDeps.projectBoard.getActiveProjectIndex());
        return;
      }

      return;
    }

    // Otherwise zoom smoothly into the clicked station
    callbacks.onSelectStation(pickedStation);
  };

  const onWheel = (ev: WheelEvent) => {
    if (boardDeps.isModalOpen()) return;

    const currentStation = boardDeps.getCurrentStation();
    const targetBoard =
      currentStation === 'toolrack'
        ? 'cert'
        : currentStation === 'workbench'
          ? 'project'
          : hoveredBoardUnderCursor;

    if (!targetBoard) return;
    ev.preventDefault();

    const now = performance.now();
    if (now - lastWheelTime < 110) return;
    lastWheelTime = now;

    const dir: -1 | 1 = ev.deltaY > 0 ? 1 : -1;
    if (targetBoard === 'cert') {
      if (boardDeps.certBoard.scroll(dir)) {
        callbacks.onScrollSound();
      }
    } else if (targetBoard === 'project') {
      if (boardDeps.projectBoard.scroll(dir)) {
        callbacks.onScrollSound();
      }
    }
  };

  canvas.addEventListener('wheel', onWheel, { passive: false });

  const observer = scene.onPointerObservable.add((pointerInfo) => {
    const evt = pointerInfo.event as PointerEvent;

    if (pointerInfo.type === PointerEventTypes.POINTERDOWN) {
      activeTapPointerId = evt.pointerId;
      pointerDownX = evt.clientX;
      pointerDownY = evt.clientY;
      pointerDownTime = performance.now();
    } else if (pointerInfo.type === PointerEventTypes.POINTERMOVE) {
      // Skip ghost hover tooltips on touch screens
      if (evt.pointerType === 'touch') return;
      if (evt.buttons !== 0) {
        if (hoveredStation || hoveredSkillNoteId) clearHover();
        return;
      }
      handlePointerMove(evt.clientX, evt.clientY);
    } else if (pointerInfo.type === PointerEventTypes.POINTERUP) {
      if (activeTapPointerId !== null && evt.pointerId !== activeTapPointerId) return;
      activeTapPointerId = null;
      const dist = Math.hypot(evt.clientX - pointerDownX, evt.clientY - pointerDownY);
      const elapsed = performance.now() - pointerDownTime;
      const isTouch = evt.pointerType === 'touch';
      const maxDist = isTouch ? 20 : 8;
      const maxMs = isTouch ? 520 : 380;
      if (dist < maxDist && elapsed < maxMs) {
        handleClick(evt.clientX, evt.clientY);
      }
    }
  });

  // Smooth tactile lift animation for hovered physical 3D Skill Pin Notes
  const update = (dt: number) => {
    const rate = Math.min(1, dt * 12);
    for (const sn of boardDeps.skillNotes) {
      const targetX = sn.baseX + (hoveredSkillNoteId === sn.note.id ? 0.026 : 0);
      sn.pivot.position.x += (targetX - sn.pivot.position.x) * rate;
    }
  };

  return {
    update,
    clearHover,
    dispose: () => {
      canvas.removeEventListener('wheel', onWheel);
      if (observer) scene.onPointerObservable.remove(observer);
      highlightLayer.dispose();
    },
  };
}
