import {
  Color3,
  DynamicTexture,
  Mesh,
  MeshBuilder,
  Scene,
  ShadowGenerator,
  StandardMaterial,
  TransformNode,
  Vector3,
  VertexBuffer,
  VertexData,
} from '@babylonjs/core';
import { MaterialLibrary } from './materials';

export interface ShackResult {
  root: TransformNode;
  windowHitMeshes: Mesh[];
  leftWindowHitMeshes: Mesh[];
  rightWindowHitMeshes: Mesh[];
  shadowCasters: Mesh[];
  update: (dt: number) => void;
}

export const SHACK_BOUNDS = {
  minX: -2.65,
  maxX: 2.55,
  minZ: -2.45,
  maxZ: 2.45,
};

function createBox(
  name: string,
  w: number,
  h: number,
  d: number,
  pos: Vector3,
  parent: TransformNode,
  scene: Scene
): Mesh {
  const m = MeshBuilder.CreateBox(name, { width: w, height: h, depth: d }, scene);
  m.position.copyFrom(pos);
  m.parent = parent;
  m.receiveShadows = true;
  return m;
}

export function buildShack(
  scene: Scene,
  mats: MaterialLibrary,
  shadowGen?: ShadowGenerator
): ShackResult {
  const root = new TransformNode('shackRoot', scene);
  const windowHitMeshes: Mesh[] = [];
  const leftWindowHitMeshes: Mesh[] = [];
  const rightWindowHitMeshes: Mesh[] = [];
  const shadowCasters: Mesh[] = [];

  const W = 7.2; // X: -3.6 .. +3.6
  const D = 6.4; // Z: -3.2 .. +3.2
  const H = 3.25;
  const T = 0.18;

  const halfW = W / 2;
  const halfD = D / 2;

  const addCaster = (m: Mesh) => {
    shadowCasters.push(m);
    if (shadowGen) shadowGen.addShadowCaster(m, false);
  };

  // --- FLOOR ---
  const floor = createBox('shackFloor', W + 0.4, 0.2, D + 0.4, new Vector3(0, -0.1, 0), root, scene);
  floor.material = mats.woodFloor;

  // Scattered loose floor repair planks & metal patch
  const floorPatch = createBox(
    'floorTinPatch',
    1.5,
    0.014,
    1.1,
    new Vector3(-0.9, 0.007, 1.35),
    root,
    scene
  );
  floorPatch.rotation.y = 0.08;
  floorPatch.material = mats.corrugatedRust;

  // --- FRONT WALL (z = +3.2) with WIDE BARRICADED WINDOW (x: -1.8 .. +2.0, y: 0.95 .. 2.45) ---
  const fwLower = createBox('frontWallLower', W, 0.95, T, new Vector3(0, 0.475, halfD), root, scene);
  fwLower.material = mats.woodWall;

  const fwUpper = createBox(
    'frontWallUpper',
    W,
    H - 2.45,
    T,
    new Vector3(0, 2.45 + (H - 2.45) / 2, halfD),
    root,
    scene
  );
  fwUpper.material = mats.woodWall;

  // Left pier (x: -3.6 .. -1.8 => width 1.8, center -2.7)
  const fwLeftPier = createBox(
    'frontWallLeftPier',
    1.8,
    1.5,
    T,
    new Vector3(-2.7, 1.7, halfD),
    root,
    scene
  );
  fwLeftPier.material = mats.woodWall;

  // Right pier (x: +2.0 .. +3.6 => width 1.6, center +2.8)
  const fwRightPier = createBox(
    'frontWallRightPier',
    1.6,
    1.5,
    T,
    new Vector3(2.8, 1.7, halfD),
    root,
    scene
  );
  fwRightPier.material = mats.woodWall;

  // Exterior & interior corrugated metal armor patches on front wall
  const frontPatchL = createBox(
    'frontRustPatchL',
    1.35,
    0.88,
    0.03,
    new Vector3(-2.65, 0.48, halfD - T / 2 - 0.018),
    root,
    scene
  );
  frontPatchL.material = mats.corrugatedRust;

  const frontPatchR = createBox(
    'frontRustPatchR',
    1.4,
    1.2,
    0.03,
    new Vector3(2.82, 1.72, halfD - T / 2 - 0.018),
    root,
    scene
  );
  frontPatchR.material = mats.corrugatedRust;

  // Front Window Frame & Sill (x: -1.8 .. +2.0, width 3.8, center +0.1)
  const winCenterX = 0.1;
  const winWidth = 3.8;
  const sill = createBox(
    'frontWinSill',
    winWidth + 0.24,
    0.1,
    0.34,
    new Vector3(winCenterX, 0.94, halfD - 0.03),
    root,
    scene
  );
  sill.material = mats.woodBeam;
  addCaster(sill);

  const lintel = createBox(
    'frontWinLintel',
    winWidth + 0.24,
    0.12,
    0.26,
    new Vector3(winCenterX, 2.47, halfD),
    root,
    scene
  );
  lintel.material = mats.woodBeam;

  for (const jx of [-1.84, 0.1, 2.04]) {
    const mullion = createBox(
      `frontWinMullion_${jx}`,
      jx === 0.1 ? 0.08 : 0.11,
      1.54,
      0.22,
      new Vector3(jx, 1.7, halfD),
      root,
      scene
    );
    mullion.material = mats.woodBeam;
    addCaster(mullion);
  }

  // Dusty partially broken glass panes
  const glassLeft = createBox(
    'frontGlassLeft',
    1.85,
    1.46,
    0.015,
    new Vector3(-0.86, 1.7, halfD + 0.02),
    root,
    scene
  );
  glassLeft.material = mats.glassGrimy;

  const glassRight = createBox(
    'frontGlassRight',
    1.85,
    1.46,
    0.015,
    new Vector3(1.06, 1.7, halfD + 0.02),
    root,
    scene
  );
  glassRight.material = mats.glassGrimy;

  // Crooked wooden barricade planks nailed across the front window (leaving wide dramatic sight gaps!)
  const frontPlankConfigs = [
    { x: 0.05, y: 1.13, w: 4.12, h: 0.17, rotZ: 0.022, zOff: -0.11 },
    { x: 0.16, y: 1.49, w: 4.05, h: 0.15, rotZ: -0.032, zOff: -0.125 },
    { x: 0.02, y: 1.92, w: 4.14, h: 0.16, rotZ: 0.018, zOff: -0.11 },
    { x: 0.12, y: 2.29, w: 4.04, h: 0.15, rotZ: -0.025, zOff: -0.125 },
    // Short diagonal reinforcement brace on the far right corner
    { x: 1.62, y: 1.65, w: 1.45, h: 0.13, rotZ: 0.92, zOff: -0.145 },
  ];

  frontPlankConfigs.forEach((p, idx) => {
    const plank = createBox(
      `frontBarricadePlank_${idx}`,
      p.w,
      p.h,
      0.036,
      new Vector3(p.x, p.y, halfD + p.zOff),
      root,
      scene
    );
    plank.rotation.z = p.rotZ;
    plank.material = mats.woodPlankBarricade;
    addCaster(plank);
    windowHitMeshes.push(plank);
  });

  // Invisible hit-volume right across the front window so clicking anywhere on the window triggers inspection
  const frontWinHit = createBox(
    'frontWindowHitbox',
    winWidth,
    1.5,
    0.25,
    new Vector3(winCenterX, 1.7, halfD - 0.05),
    root,
    scene
  );
  frontWinHit.isVisible = false;
  windowHitMeshes.push(frontWinHit);

  // --- LEFT WALL (x = -3.6) with SIDE BARRICADED WINDOW (z: -2.2 .. -0.8, y: 1.05 .. 2.3) ---
  const lwLower = createBox('leftWallLower', T, 1.05, D, new Vector3(-halfW, 0.525, 0), root, scene);
  lwLower.material = mats.woodWall;

  const lwUpper = createBox(
    'leftWallUpper',
    T,
    H - 2.3,
    D,
    new Vector3(-halfW, 2.3 + (H - 2.3) / 2, 0),
    root,
    scene
  );
  lwUpper.material = mats.woodWall;

  // Front section of left wall (z: -0.8 .. +3.2 => length 4.0, center +1.2)
  const lwFront = createBox('leftWallFront', T, 1.25, 4.0, new Vector3(-halfW, 1.675, 1.2), root, scene);
  lwFront.material = mats.woodWall;

  // Rear section of left wall (z: -3.2 .. -2.2 => length 1.0, center -2.7)
  const lwRear = createBox('leftWallRear', T, 1.25, 1.0, new Vector3(-halfW, 1.675, -2.7), root, scene);
  lwRear.material = mats.woodWall;

  // Left window sill, barricade planks & draped weathered curtains
  const lwSill = createBox('leftWinSill', 0.28, 0.08, 1.56, new Vector3(-halfW + 0.03, 1.03, -1.5), root, scene);
  lwSill.material = mats.woodBeam;

  [1.24, 1.64, 2.06].forEach((py, idx) => {
    const plank = createBox(
      `leftBarricadePlank_${idx}`,
      0.036,
      0.15,
      1.68,
      new Vector3(-halfW + 0.11, py, -1.5),
      root,
      scene
    );
    plank.rotation.x = idx % 2 === 0 ? 0.035 : -0.04;
    plank.material = mats.woodPlankBarricade;
    addCaster(plank);
    leftWindowHitMeshes.push(plank);
  });

  const leftWinHit = createBox(
    'leftWindowHitbox',
    0.3,
    1.35,
    1.5,
    new Vector3(-halfW + 0.12, 1.68, -1.5),
    root,
    scene
  );
  leftWinHit.isVisible = false;
  leftWindowHitMeshes.push(leftWinHit);

  // Helper to build a softly folded draped curtain panel hanging from a makeshift rod
  const curtainPivots: Array<{ node: TransformNode; baseRotZ: number; phase: number; side: number }> = [];
  const addWindowCurtains = (
    prefix: string,
    wallX: number,
    inwardDir: 1 | -1, // +1 for left wall, -1 for right wall
    centerZ: number,
    winSpan: number
  ) => {
    // Positioned cleanly inward so folded hems clear both barricade planks and window sill
    const rodX = wallX + inwardDir * 0.215;
    const rodY = 2.38;

    const rod = MeshBuilder.CreateCylinder(
      `${prefix}_rod`,
      { height: winSpan + 0.34, diameter: 0.024, tessellation: 14 },
      scene
    );
    rod.position.set(rodX, rodY, centerZ);
    rod.rotation.x = Math.PI / 2;
    rod.material = mats.darkSteel;
    rod.parent = root;

    // Steel wall mounting brackets supporting the curtain rod ends
    for (const bz of [-winSpan * 0.54, winSpan * 0.54]) {
      const bracket = MeshBuilder.CreateBox(
        `${prefix}_rodBracket_${bz}`,
        { width: 0.16, height: 0.032, depth: 0.026 },
        scene
      );
      bracket.position.set(wallX + inwardDir * 0.14, rodY, centerZ + bz);
      bracket.material = mats.darkSteel;
      bracket.parent = root;
    }

    // Two parted draped panels leaving an eerie gap in the middle to glimpse zombies outside
    const panelW = winSpan * 0.44;
    const panelH = 1.42;

    ([-1, 1] as const).forEach((half, hIdx) => {
      const pivot = new TransformNode(`${prefix}_curtPivot_${hIdx}`, scene);
      pivot.parent = root;
      pivot.position.set(rodX, rodY - 0.02, centerZ + half * (winSpan * 0.32));

      const panel = MeshBuilder.CreateGround(
        `${prefix}_curt_${hIdx}`,
        { width: panelW, height: panelH, subdivisionsX: 12, subdivisionsY: 8, updatable: true },
        scene
      );
      // Orient ground plane vertically along Z (width) and -Y (height) with organic cloth folds along X
      const pos = panel.getVerticesData(VertexBuffer.PositionKind);
      const idxArr = panel.getIndices();
      if (pos && idxArr) {
        for (let i = 0; i < pos.length; i += 3) {
          const origX = pos[i]; // across panel width (-panelW/2 .. +panelW/2)
          const origZ = pos[i + 2]; // along height (-panelH/2 .. +panelH/2)
          const dropT = (panelH / 2 - origZ) / panelH; // 0 at top rod, 1 at bottom hem
          const foldWave =
            Math.sin((origX / panelW) * Math.PI * 5.0 + hIdx * 1.3) * 0.028 * (0.4 + dropT * 0.75);
          // Slight natural pull toward outer edge near top, looser drape toward bottom
          const zPinch = origX * (0.86 + dropT * 0.22);

          pos[i] = foldWave * inwardDir + (0.015 + dropT * 0.032) * inwardDir;
          pos[i + 1] = -dropT * panelH;
          pos[i + 2] = zPinch;
        }
        const norms = new Float32Array(pos.length);
        VertexData.ComputeNormals(pos, idxArr, norms);
        panel.updateVerticesData(VertexBuffer.PositionKind, pos);
        panel.updateVerticesData(VertexBuffer.NormalKind, norms);
        panel.refreshBoundingInfo();
      }
      panel.material = mats.curtainCloth;
      panel.receiveShadows = true;
      panel.parent = pivot;
      if (inwardDir > 0) leftWindowHitMeshes.push(panel);
      else rightWindowHitMeshes.push(panel);

      curtainPivots.push({
        node: pivot,
        baseRotZ: 0,
        phase: hIdx * 1.9 + (inwardDir > 0 ? 0 : 2.7),
        side: inwardDir,
      });
    });
  };

  addWindowCurtains('leftWin', -halfW, 1, -1.5, 1.45);

  // --- RIGHT WALL (x = +3.6) with SIDE BARRICADED WINDOW (z: -2.4 .. -1.1, y: 1.05 .. 2.3) ---
  const rwLower = createBox('rightWallLower', T, 1.05, D, new Vector3(halfW, 0.525, 0), root, scene);
  rwLower.material = mats.woodWall;

  const rwUpper = createBox(
    'rightWallUpper',
    T,
    H - 2.3,
    D,
    new Vector3(halfW, 2.3 + (H - 2.3) / 2, 0),
    root,
    scene
  );
  rwUpper.material = mats.woodWall;

  // Front solid section of right wall behind workbench (z: -1.1 .. +3.2 => length 4.3, center +1.05)
  const rwFront = createBox('rightWallFront', T, 1.25, 4.3, new Vector3(halfW, 1.675, 1.05), root, scene);
  rwFront.material = mats.woodWall;

  // Rear section of right wall (z: -3.2 .. -2.4 => length 0.8, center -2.8)
  const rwRear = createBox('rightWallRear', T, 1.25, 0.8, new Vector3(halfW, 1.675, -2.8), root, scene);
  rwRear.material = mats.woodWall;

  // Corrugated metal patch behind workbench lower area
  const rwMetal = createBox(
    'rightWallMetalPatch',
    0.03,
    1.1,
    2.4,
    new Vector3(halfW - T / 2 - 0.018, 0.58, 0.7),
    root,
    scene
  );
  rwMetal.material = mats.corrugatedRust;

  // Right window barricade planks & draped weathered curtains
  [1.24, 1.66, 2.08].forEach((py, idx) => {
    const plank = createBox(
      `rightBarricadePlank_${idx}`,
      0.036,
      0.15,
      1.54,
      new Vector3(halfW - 0.11, py, -1.75),
      root,
      scene
    );
    plank.rotation.x = idx % 2 === 0 ? -0.04 : 0.03;
    plank.material = mats.woodPlankBarricade;
    addCaster(plank);
    rightWindowHitMeshes.push(plank);
  });

  const rightWinHit = createBox(
    'rightWindowHitbox',
    0.3,
    1.35,
    1.42,
    new Vector3(halfW - 0.12, 1.68, -1.75),
    root,
    scene
  );
  rightWinHit.isVisible = false;
  rightWindowHitMeshes.push(rightWinHit);

  addWindowCurtains('rightWin', halfW, -1, -1.75, 1.38);

  // --- BACK WALL (z = -3.2) with HEAVY BARRICADED SURVIVOR DOOR ---
  const bwLeft = createBox('backWallLeft', 2.9, H, T, new Vector3(-2.15, H / 2, -halfD), root, scene);
  bwLeft.material = mats.woodWall;

  const bwRight = createBox('backWallRight', 2.9, H, T, new Vector3(2.15, H / 2, -halfD), root, scene);
  bwRight.material = mats.woodWall;

  const bwHeader = createBox(
    'backWallHeader',
    1.4,
    H - 2.35,
    T,
    new Vector3(0, 2.35 + (H - 2.35) / 2, -halfD),
    root,
    scene
  );
  bwHeader.material = mats.woodWall;

  // Heavy Reinforced Door slab (x: -0.7 .. +0.7, y: 0 .. 2.35)
  const doorSlab = createBox('shackDoor', 1.32, 2.3, 0.1, new Vector3(0, 1.15, -halfD + 0.02), root, scene);
  doorSlab.material = mats.woodBeam;

  // Corrugated steel armor plate bolted to door
  const doorPlate = createBox(
    'doorArmorPlate',
    1.16,
    1.6,
    0.03,
    new Vector3(0, 1.05, -halfD + 0.085),
    root,
    scene
  );
  doorPlate.material = mats.corrugatedRust;

  // Door frame & steel barricade crossbar + heavy brackets
  for (const dx of [-0.68, 0.68]) {
    const jamb = createBox(`doorJamb_${dx}`, 0.12, 2.4, 0.24, new Vector3(dx, 1.2, -halfD + 0.02), root, scene);
    jamb.material = mats.woodBeam;

    const bracket = createBox(
      `doorBracket_${dx}`,
      0.1,
      0.14,
      0.16,
      new Vector3(dx, 1.22, -halfD + 0.15),
      root,
      scene
    );
    bracket.material = mats.darkSteel;
  }

  const doorCrossbar = createBox(
    'doorCrossbar',
    1.72,
    0.11,
    0.07,
    new Vector3(0, 1.22, -halfD + 0.17),
    root,
    scene
  );
  doorCrossbar.material = mats.woodPlankBarricade;
  addCaster(doorCrossbar);

  const doorDiagPlank = createBox(
    'doorDiagPlank',
    1.62,
    0.13,
    0.04,
    new Vector3(0, 1.72, -halfD + 0.13),
    root,
    scene
  );
  doorDiagPlank.rotation.z = -0.28;
  doorDiagPlank.material = mats.woodPlankBarricade;

  // --- STRUCTURAL CORNER POSTS & WINDOW-FLANKING WALL STUDS ---
  // Mid studs placed cleanly at the window piers so they never clip through the pegboard or server rack
  const postCoords: [number, number][] = [
    [-halfW + 0.11, halfD - 0.11],
    [halfW - 0.11, halfD - 0.11],
    [-halfW + 0.11, -halfD + 0.11],
    [halfW - 0.11, -halfD + 0.11],
    [-halfW + 0.08, -0.74],
    [halfW - 0.08, -1.04],
  ];
  postCoords.forEach(([px, pz], idx) => {
    const isMid = idx >= 4;
    const post = createBox(
      `cornerPost_${idx}`,
      isMid ? 0.12 : 0.18,
      H,
      isMid ? 0.12 : 0.18,
      new Vector3(px, H / 2, pz),
      root,
      scene
    );
    post.material = mats.woodBeam;
    addCaster(post);
  });

  // --- CEILING / CORRUGATED ROOF & EXPOSED TIMBER RAFTERS ---
  const roof = createBox('shackRoof', W + 0.7, 0.14, D + 0.7, new Vector3(0, H + 0.06, 0), root, scene);
  roof.material = mats.corrugatedRust;

  for (let rz = -2.4; rz <= 2.5; rz += 1.2) {
    const rafter = createBox(`rafter_${rz}`, W - 0.1, 0.16, 0.14, new Vector3(0, H - 0.09, rz), root, scene);
    rafter.material = mats.woodBeam;
    addCaster(rafter);
  }

  // Longitudinal ridge beam
  const ridgeBeam = createBox('ridgeBeam', 0.18, 0.18, D - 0.1, new Vector3(0, H - 0.1, 0), root, scene);
  ridgeBeam.material = mats.woodBeam;

  // Baked-style indoor room-perimeter wall/floor Ambient Occlusion grime strips (grounds all 4 walls!)
  const aoStripTex = new DynamicTexture('shackCornerAoTex', { width: 16, height: 64 }, scene, false);
  const aoCtx = aoStripTex.getContext() as CanvasRenderingContext2D;
  const aoGrad = aoCtx.createLinearGradient(0, 0, 0, 64);
  aoGrad.addColorStop(0.0, 'rgba(6, 5, 4, 0.72)');
  aoGrad.addColorStop(0.45, 'rgba(6, 5, 4, 0.28)');
  aoGrad.addColorStop(1.0, 'rgba(6, 5, 4, 0.0)');
  aoCtx.fillStyle = aoGrad;
  aoCtx.fillRect(0, 0, 16, 64);
  aoStripTex.update();
  aoStripTex.hasAlpha = true;

  const aoStripMat = new StandardMaterial('shackCornerAoMat', scene);
  aoStripMat.diffuseTexture = aoStripTex;
  aoStripMat.opacityTexture = aoStripTex;
  aoStripMat.disableLighting = true;
  aoStripMat.specularColor = Color3.Black();

  const floorAoSpecs: Array<[string, number, number, number, number, number]> = [
    ['floorAoFront', W - 0.16, 0.56, 0, halfD - 0.36, 0],
    ['floorAoBack', W - 0.16, 0.56, 0, -halfD + 0.36, Math.PI],
    ['floorAoLeft', D - 0.16, 0.56, -halfW + 0.36, 0, -Math.PI / 2],
    ['floorAoRight', D - 0.16, 0.56, halfW - 0.36, 0, Math.PI / 2],
  ];
  floorAoSpecs.forEach(([name, sw, sd, sx, sz, rotY]) => {
    const strip = MeshBuilder.CreateGround(name, { width: sw, height: sd, subdivisions: 1 }, scene);
    strip.position.set(sx, 0.006, sz);
    strip.rotation.y = rotY;
    strip.material = aoStripMat;
    strip.isPickable = false;
    strip.parent = root;
  });

  let curtainTime = 0;

  const update = (dt: number) => {
    curtainTime += dt;
    for (let i = 0; i < curtainPivots.length; i++) {
      const c = curtainPivots[i];
      c.node.rotation.z =
        c.baseRotZ +
        Math.sin(curtainTime * 1.15 + c.phase) * 0.02 * c.side +
        Math.sin(curtainTime * 2.4 + c.phase * 1.7) * 0.008 * c.side;
    }
  };

  // Freeze static architectural matrices while keeping smooth normals on curtain rods & cloth
  const dynamicCurtainNodes = new Set<TransformNode>(curtainPivots.map((c) => c.node));
  root.getChildMeshes(false).forEach((m) => {
    if (m.parent && dynamicCurtainNodes.has(m.parent as TransformNode)) return;
    m.computeWorldMatrix(true);
    m.freezeWorldMatrix();
  });

  return {
    root,
    windowHitMeshes,
    leftWindowHitMeshes,
    rightWindowHitMeshes,
    shadowCasters,
    update,
  };
}
