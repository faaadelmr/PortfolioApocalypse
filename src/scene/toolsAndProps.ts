import {
  Mesh,
  MeshBuilder,
  Scene,
  ShadowGenerator,
  TransformNode,
  Vector3,
} from '@babylonjs/core';
import { SKILL_PIN_NOTES, SkillPinNote, StationId } from '../data/portfolioData';
import { MaterialLibrary } from './materials';
import {
  CertWallBoardController,
  createCertWallBoard,
  createProfileWallBoard,
  createProjectWallBoard,
  createSkillNoteMaterial,
  ProfileWallBoardController,
  ProjectWallBoardController,
} from './interactiveBoards';

export interface StationHotspot {
  stationId: Exclude<StationId, 'overview'>;
  meshes: Mesh[];
}

export interface SkillNoteProp {
  note: SkillPinNote;
  pivot: TransformNode;
  mesh: Mesh;
  baseX: number;
}

export interface PropsResult {
  root: TransformNode;
  hotspots: StationHotspot[];
  hangingLampPivot: TransformNode;
  deskLampPosition: Vector3;
  generatorBody: Mesh;
  radioTxLed: Mesh;
  pcFanRotor: TransformNode;
  serverLeds: Mesh[];
  crispScreens: Mesh[];
  certBoard: CertWallBoardController;
  projectBoard: ProjectWallBoardController;
  profileBoard: ProfileWallBoardController;
  skillNotes: SkillNoteProp[];
  dispose: () => void;
}

function tagStation(
  mesh: Mesh,
  stationId: Exclude<StationId, 'overview'>,
  bucket: Mesh[]
): Mesh {
  mesh.metadata = { ...(mesh.metadata || {}), stationId };
  bucket.push(mesh);
  return mesh;
}

export function buildToolsAndProps(
  scene: Scene,
  mats: MaterialLibrary,
  shadowGen?: ShadowGenerator,
  onActiveProjectChange?: (idx: number) => void
): PropsResult {
  const root = new TransformNode('propsRoot', scene);
  const disposables: Array<{ dispose: () => void }> = [];

  const certBoard = createCertWallBoard(scene);
  const projectBoard = createProjectWallBoard(scene, onActiveProjectChange);
  const profileBoard = createProfileWallBoard(scene);
  disposables.push(certBoard, projectBoard, profileBoard);

  const workbenchMeshes: Mesh[] = [];
  const corkboardMeshes: Mesh[] = [];
  const toolrackMeshes: Mesh[] = [];
  const radioMeshes: Mesh[] = [];
  const skillNotes: SkillNoteProp[] = [];

  const serverLeds: Mesh[] = [];
  const crispScreens: Mesh[] = [];

  const cast = (m: Mesh) => {
    m.receiveShadows = true;
    if (shadowGen) shadowGen.addShadowCaster(m, false);
  };

  const makePartAdder =
    (parent: TransformNode, stationId: Exclude<StationId, 'overview'>, bucket: Mesh[]) =>
    (m: Mesh, caster = true): Mesh => {
      m.parent = parent;
      if (caster) cast(m);
      else m.receiveShadows = true;
      return tagStation(m, stationId, bucket);
    };

  const benchRoot = new TransformNode('workbenchRoot', scene);
  benchRoot.parent = root;
  benchRoot.position.set(3.02, 0, 0.55);
  const addBenchPart = makePartAdder(benchRoot, 'workbench', workbenchMeshes);

  // --- HERO SILHOUETTES FIRST (for crisp HighlightLayer hover outlines) ---

  // 1A. Primary Widescreen Dev Monitor (Center-Right of Workbench, facing -X)
  const mainMonPivot = new TransformNode('mainMonitorPivot', scene);
  mainMonPivot.parent = benchRoot;
  mainMonPivot.position.set(0.16, 0.92, 0.16);
  mainMonPivot.rotation.y = -0.06;

  const mainMonChassis = MeshBuilder.CreateBox(
    'mainMonitorChassis',
    { width: 0.042, height: 0.42, depth: 0.74 },
    scene
  );
  mainMonChassis.position.set(0, 0.36, 0);
  mainMonChassis.material = mats.darkSteel;
  mainMonChassis.parent = mainMonPivot;
  cast(mainMonChassis);
  tagStation(mainMonChassis, 'workbench', workbenchMeshes);

  const mainMonScreen = MeshBuilder.CreatePlane(
    'mainMonitorScreen',
    { width: 0.7, height: 0.38 },
    scene
  );
  mainMonScreen.position.set(-0.023, 0.36, 0);
  mainMonScreen.rotation.y = Math.PI / 2;
  mainMonScreen.material = mats.devMonitorMain;
  mainMonScreen.parent = mainMonPivot;
  tagStation(mainMonScreen, 'workbench', workbenchMeshes);
  mainMonScreen.metadata = { ...mainMonScreen.metadata, monitorPreview: true };
  crispScreens.push(mainMonScreen);

  // 1B. Secondary Portrait Code Editor & Terminal Monitor (Angled Inward)
  const codeMonPivot = new TransformNode('codeMonitorPivot', scene);
  codeMonPivot.parent = benchRoot;
  codeMonPivot.position.set(0.05, 0.92, 0.76);
  codeMonPivot.rotation.y = -0.36;

  const codeMonChassis = MeshBuilder.CreateBox(
    'codeMonitorChassis',
    { width: 0.04, height: 0.5, depth: 0.38 },
    scene
  );
  codeMonChassis.position.set(0, 0.37, 0);
  codeMonChassis.material = mats.darkSteel;
  codeMonChassis.parent = codeMonPivot;
  cast(codeMonChassis);
  tagStation(codeMonChassis, 'workbench', workbenchMeshes);

  const codeMonScreen = MeshBuilder.CreatePlane(
    'codeMonitorScreen',
    { width: 0.34, height: 0.46 },
    scene
  );
  codeMonScreen.position.set(-0.022, 0.37, 0);
  codeMonScreen.rotation.y = Math.PI / 2;
  codeMonScreen.material = mats.devMonitorCode;
  codeMonScreen.parent = codeMonPivot;
  tagStation(codeMonScreen, 'workbench', workbenchMeshes);
  crispScreens.push(codeMonScreen);

  // 1C. Open Mid-Tower PC Repair Rig (Left-Rear of Workbench, Open Side Facing Room!)
  const pcPivot = new TransformNode('openPcPivot', scene);
  pcPivot.parent = benchRoot;
  pcPivot.position.set(0.14, 0.92, -0.94);
  pcPivot.rotation.y = 0.18;

  const addPcPart = (m: Mesh, caster = false): Mesh =>
    makePartAdder(pcPivot, 'workbench', workbenchMeshes)(m, caster);

  // Back plate, top, bottom, front mesh panel & rear I/O panel (open on -X side!)
  const pcBack = MeshBuilder.CreateBox('pcCaseBack', { width: 0.02, height: 0.48, depth: 0.46 }, scene);
  pcBack.position.set(0.11, 0.24, 0);
  pcBack.material = mats.darkSteel;
  addPcPart(pcBack, true);

  const pcTop = MeshBuilder.CreateBox('pcCaseTop', { width: 0.24, height: 0.02, depth: 0.46 }, scene);
  pcTop.position.set(0, 0.47, 0);
  pcTop.material = mats.darkSteel;
  addPcPart(pcTop, true);

  const pcFront = MeshBuilder.CreateBox('pcCaseFront', { width: 0.24, height: 0.48, depth: 0.025 }, scene);
  pcFront.position.set(0, 0.24, -0.22);
  pcFront.material = mats.rubberBlack;
  addPcPart(pcFront, true);

  // 1D. Rugged Dev Laptop (Open on desk showing Lunga Resume)
  const laptopPivot = new TransformNode('devLaptopPivot', scene);
  laptopPivot.parent = benchRoot;
  laptopPivot.position.set(-0.15, 0.92, -0.34);
  laptopPivot.rotation.y = 0.24;

  const laptopBase = MeshBuilder.CreateBox('laptopBase', { width: 0.24, height: 0.018, depth: 0.34 }, scene);
  laptopBase.position.set(0, 0.009, 0);
  laptopBase.material = mats.darkSteel;
  laptopBase.parent = laptopPivot;
  cast(laptopBase);
  tagStation(laptopBase, 'workbench', workbenchMeshes);

  const laptopLidPivot = new TransformNode('laptopLidPivot', scene);
  laptopLidPivot.parent = laptopPivot;
  laptopLidPivot.position.set(0.112, 0.016, 0);
  laptopLidPivot.rotation.z = -0.26;

  const laptopLid = MeshBuilder.CreateBox('laptopLid', { width: 0.014, height: 0.22, depth: 0.34 }, scene);
  laptopLid.position.set(0, 0.11, 0);
  laptopLid.material = mats.darkSteel;
  laptopLid.parent = laptopLidPivot;
  cast(laptopLid);
  tagStation(laptopLid, 'workbench', workbenchMeshes);

  const laptopScreenPlane = MeshBuilder.CreatePlane('laptopScreenPlane', { width: 0.31, height: 0.19 }, scene);
  laptopScreenPlane.position.set(-0.009, 0.112, 0);
  laptopScreenPlane.rotation.y = Math.PI / 2;
  laptopScreenPlane.material = mats.laptopScreen;
  laptopScreenPlane.parent = laptopLidPivot;
  tagStation(laptopScreenPlane, 'workbench', workbenchMeshes);
  crispScreens.push(laptopScreenPlane);

  // 1E. Heavy Scarred Timber Workbench Tabletop & Wall Pegboard
  const benchTop = MeshBuilder.CreateBox('benchTop', { width: 0.94, height: 0.07, depth: 2.52 }, scene);
  benchTop.position.set(0, 0.885, 0);
  benchTop.material = mats.woodBench;
  addBenchPart(benchTop);

  const pegPanel = MeshBuilder.CreateBox('pegboardPanel', { width: 0.04, height: 1.12, depth: 2.46 }, scene);
  pegPanel.position.set(0.46, 1.98, 0);
  pegPanel.material = mats.pegboard;
  addBenchPart(pegPanel);

  // --- MONITOR STANDS & STATUS LEDs ---
  for (const [prefix, piv] of [
    ['mainMon', mainMonPivot],
    ['codeMon', codeMonPivot],
  ] as const) {
    const standBase = MeshBuilder.CreateBox(
      `${prefix}Base`,
      { width: 0.18, height: 0.018, depth: 0.22 },
      scene
    );
    standBase.position.set(0.02, 0.009, 0);
    standBase.material = mats.rubberBlack;
    standBase.parent = piv;
    tagStation(standBase, 'workbench', workbenchMeshes);

    const standPole = MeshBuilder.CreateCylinder(
      `${prefix}Pole`,
      { height: 0.34, diameter: 0.036 },
      scene
    );
    standPole.position.set(0.05, 0.17, 0);
    standPole.material = mats.brushedSteel;
    standPole.parent = piv;
    tagStation(standPole, 'workbench', workbenchMeshes);

    const pwrLed = MeshBuilder.CreateSphere(`${prefix}Led`, { diameter: 0.012 }, scene);
    pwrLed.position.set(-0.022, 0.16, -0.14);
    pwrLed.material = mats.ledCyanEmissive;
    pwrLed.parent = piv;
  }

  // --- MECHANICAL KEYBOARD, MOUSEPAD, GAMING MOUSE & SURVIVOR COFFEE MUG ---
  const deskPad = MeshBuilder.CreateBox('deskMousepad', { width: 0.34, height: 0.006, depth: 0.78 }, scene);
  deskPad.position.set(-0.22, 0.923, 0.28);
  deskPad.material = mats.rubberBlack;
  addBenchPart(deskPad, false);

  const mechKb = MeshBuilder.CreateBox('mechKeyboard', { width: 0.14, height: 0.024, depth: 0.38 }, scene);
  mechKb.position.set(-0.21, 0.938, 0.18);
  mechKb.rotation.z = -0.07;
  mechKb.material = mats.darkSteel;
  addBenchPart(mechKb, false);

  // Individual subtle keycap rows + cyan edge backlight bar
  for (let row = 0; row < 4; row++) {
    const keyRow = MeshBuilder.CreateBox(
      `kbKeyRow_${row}`,
      { width: 0.022, height: 0.012, depth: 0.34 },
      scene
    );
    keyRow.position.set(-0.168 - row * 0.028, 0.953 - row * 0.002, 0.18);
    keyRow.rotation.z = -0.07;
    keyRow.material = row === 0 ? mats.rubberBlack : mats.brushedSteel;
    addBenchPart(keyRow, false);
  }

  const kbGlowBar = MeshBuilder.CreateBox('kbGlowStrip', { width: 0.008, height: 0.008, depth: 0.36 }, scene);
  kbGlowBar.position.set(-0.138, 0.944, 0.18);
  kbGlowBar.material = mats.ledCyanEmissive;
  addBenchPart(kbGlowBar, false);

  const gamingMouse = MeshBuilder.CreateBox('gamingMouse', { width: 0.11, height: 0.028, depth: 0.068 }, scene);
  gamingMouse.position.set(-0.22, 0.938, 0.52);
  gamingMouse.rotation.y = -0.14;
  gamingMouse.material = mats.darkSteel;
  addBenchPart(gamingMouse, false);

  const mouseScrollGlow = MeshBuilder.CreateBox('mouseScrollGlow', { width: 0.022, height: 0.008, depth: 0.012 }, scene);
  mouseScrollGlow.position.set(-0.19, 0.953, 0.515);
  mouseScrollGlow.rotation.y = -0.14;
  mouseScrollGlow.material = mats.ledAmberEmissive;
  addBenchPart(mouseScrollGlow, false);

  // Laptop keyboard inset
  const laptopKeys = MeshBuilder.CreateBox('laptopKeys', { width: 0.11, height: 0.005, depth: 0.28 }, scene);
  laptopKeys.position.set(0.02, 0.02, 0);
  laptopKeys.material = mats.rubberBlack;
  laptopKeys.parent = laptopPivot;

  // Survivor IT Coffee Mug ("IT FUEL")
  const coffeeMug = MeshBuilder.CreateCylinder('coffeeMug', { height: 0.1, diameter: 0.082 }, scene);
  coffeeMug.position.set(-0.31, 0.97, 0.78);
  coffeeMug.material = mats.redToolbox;
  addBenchPart(coffeeMug, false);

  const mugHandle = MeshBuilder.CreateTorus('mugHandle', { diameter: 0.056, thickness: 0.012, tessellation: 12 }, scene);
  mugHandle.position.set(-0.31, 0.97, 0.822);
  mugHandle.rotation.y = Math.PI / 2;
  mugHandle.material = mats.redToolbox;
  addBenchPart(mugHandle, false);

  // --- OPEN PC TOWER INTERNAL HARDWARE DETAILS ---
  const pcBottom = MeshBuilder.CreateBox('pcCaseBottom', { width: 0.24, height: 0.02, depth: 0.46 }, scene);
  pcBottom.position.set(0, 0.01, 0);
  pcBottom.material = mats.darkSteel;
  addPcPart(pcBottom);

  const pcRear = MeshBuilder.CreateBox('pcCaseRear', { width: 0.24, height: 0.48, depth: 0.02 }, scene);
  pcRear.position.set(0, 0.24, 0.22);
  pcRear.material = mats.darkSteel;
  addPcPart(pcRear);

  // PSU Shroud at bottom of case
  const pcPsu = MeshBuilder.CreateBox('pcPsuShroud', { width: 0.21, height: 0.1, depth: 0.42 }, scene);
  pcPsu.position.set(0.005, 0.065, 0);
  pcPsu.material = mats.rubberBlack;
  addPcPart(pcPsu);

  // Front Case Power LED & Front Mesh Accent
  const pcPwrLed = MeshBuilder.CreateSphere('pcFrontPwrLed', { diameter: 0.014 }, scene);
  pcPwrLed.position.set(-0.07, 0.44, -0.236);
  pcPwrLed.material = mats.ledCyanEmissive;
  pcPwrLed.parent = pcPivot;
  serverLeds.push(pcPwrLed);

  // Detailed Motherboard PCB inside the open chassis
  const pcMobo = MeshBuilder.CreatePlane('pcMotherboardPlane', { width: 0.34, height: 0.33 }, scene);
  pcMobo.position.set(0.095, 0.29, 0.01);
  pcMobo.rotation.y = Math.PI / 2;
  pcMobo.material = mats.motherboardPcb;
  addPcPart(pcMobo);

  // CPU Cooler Heatsink Block + Animated Spinning Fan Rotor!
  const cpuHeatsink = MeshBuilder.CreateBox('cpuHeatsink', { width: 0.045, height: 0.11, depth: 0.11 }, scene);
  cpuHeatsink.position.set(0.072, 0.33, 0.04);
  cpuHeatsink.material = mats.brushedSteel;
  addPcPart(cpuHeatsink);

  const fanRing = MeshBuilder.CreateTorus('cpuFanGlowRing', { diameter: 0.105, thickness: 0.009, tessellation: 20 }, scene);
  fanRing.position.set(0.045, 0.33, 0.04);
  fanRing.rotation.z = Math.PI / 2;
  fanRing.material = mats.ledCyanEmissive;
  fanRing.parent = pcPivot;

  const pcFanRotor = new TransformNode('pcFanRotor', scene);
  pcFanRotor.parent = pcPivot;
  pcFanRotor.position.set(0.043, 0.33, 0.04);

  const fanHub = MeshBuilder.CreateCylinder('pcFanHub', { height: 0.018, diameter: 0.032 }, scene);
  fanHub.rotation.z = Math.PI / 2;
  fanHub.material = mats.rubberBlack;
  fanHub.parent = pcFanRotor;

  for (let b = 0; b < 7; b++) {
    const angle = (b / 7) * Math.PI * 2;
    const blade = MeshBuilder.CreateBox(`pcFanBlade_${b}`, { width: 0.006, height: 0.036, depth: 0.016 }, scene);
    blade.position.set(0, Math.cos(angle) * 0.028, Math.sin(angle) * 0.028);
    blade.rotation.x = angle;
    blade.rotation.y = 0.32;
    blade.material = mats.darkSteel;
    blade.parent = pcFanRotor;
  }

  // 2 Vertical DDR RAM Sticks with aluminum heatspreaders
  for (let r = 0; r < 2; r++) {
    const ram = MeshBuilder.CreateBox(`pcRamStick_${r}`, { width: 0.038, height: 0.12, depth: 0.01 }, scene);
    ram.position.set(0.072, 0.33, -0.068 - r * 0.024);
    ram.material = mats.darkSteel;
    addPcPart(ram);

    const ramRgb = MeshBuilder.CreateBox(`pcRamBar_${r}`, { width: 0.006, height: 0.112, depth: 0.008 }, scene);
    ramRgb.position.set(0.052, 0.33, -0.068 - r * 0.024);
    ramRgb.material = mats.ledCyanEmissive;
    ramRgb.parent = pcPivot;
  }

  // Dual-Slot Graphics Card (GPU) with Copper Heatpipes & Amber Status Bar
  const gpuShroud = MeshBuilder.CreateBox('pcGpuShroud', { width: 0.13, height: 0.046, depth: 0.27 }, scene);
  gpuShroud.position.set(0.028, 0.19, 0.03);
  gpuShroud.material = mats.darkSteel;
  addPcPart(gpuShroud);

  const gpuPipe = MeshBuilder.CreateCylinder('pcGpuHeatpipe', { height: 0.24, diameter: 0.01 }, scene);
  gpuPipe.position.set(-0.038, 0.196, 0.03);
  gpuPipe.rotation.x = Math.PI / 2;
  gpuPipe.material = mats.copperAccent;
  addPcPart(gpuPipe);

  const gpuBadge = MeshBuilder.CreateBox('pcGpuLedBar', { width: 0.008, height: 0.01, depth: 0.09 }, scene);
  gpuBadge.position.set(-0.04, 0.205, 0.01);
  gpuBadge.material = mats.ledAmberEmissive;
  gpuBadge.parent = pcPivot;

  // Braided Internal Power Cables inside Open PC
  const atxCable = MeshBuilder.CreateTube(
    'pcAtxCable',
    {
      path: [
        new Vector3(0.08, 0.11, -0.14),
        new Vector3(0.02, 0.18, -0.15),
        new Vector3(0.06, 0.27, -0.13),
      ],
      radius: 0.009,
      tessellation: 8,
    },
    scene
  );
  atxCable.material = mats.redToolbox;
  atxCable.parent = pcPivot;

  const gpuPowerCable = MeshBuilder.CreateTube(
    'pcGpuCable',
    {
      path: [
        new Vector3(0.02, 0.11, -0.08),
        new Vector3(-0.04, 0.14, -0.07),
        new Vector3(-0.02, 0.19, -0.05),
      ],
      radius: 0.007,
      tessellation: 8,
    },
    scene
  );
  gpuPowerCable.material = mats.rubberBlack;
  gpuPowerCable.parent = pcPivot;

  // --- ESD ANTI-STATIC REPAIR MAT & HARDWARE DIAGNOSTIC TOOLS ---
  const esdRepairMat = MeshBuilder.CreateBox(
    'esdRepairMat',
    { width: 0.34, height: 0.007, depth: 0.62 },
    scene
  );
  esdRepairMat.position.set(-0.24, 0.924, -0.88);
  esdRepairMat.material = mats.esdMat;
  addBenchPart(esdRepairMat, false);

  // Yellow Fluke-Style Digital Multimeter
  const meterBody = MeshBuilder.CreateBox(
    'multimeterBody',
    { width: 0.17, height: 0.032, depth: 0.11 },
    scene
  );
  meterBody.position.set(-0.27, 0.942, -0.73);
  meterBody.rotation.y = 0.22;
  meterBody.material = mats.yellowHazard;
  addBenchPart(meterBody, false);

  const meterFace = MeshBuilder.CreatePlane('multimeterFacePlane', { width: 0.1, height: 0.16 }, scene);
  meterFace.position.set(-0.27, 0.96, -0.73);
  meterFace.rotation.x = Math.PI / 2;
  meterFace.rotation.y = Math.PI / 2 + 0.22;
  meterFace.material = mats.multimeterFace;
  addBenchPart(meterFace, false);

  // Soldering Iron Station & Glowing Tip
  const solderBase = MeshBuilder.CreateBox('solderStationBase', { width: 0.12, height: 0.075, depth: 0.14 }, scene);
  solderBase.position.set(-0.22, 0.962, -1.07);
  solderBase.rotation.y = -0.15;
  solderBase.material = mats.cat6Blue;
  addBenchPart(solderBase, false);

  const solderLed = MeshBuilder.CreateSphere('solderStationLed', { diameter: 0.012 }, scene);
  solderLed.position.set(-0.282, 0.98, -1.06);
  solderLed.material = mats.ledAmberEmissive;
  solderLed.parent = benchRoot;

  const solderIronHandle = MeshBuilder.CreateCylinder('solderIronHandle', { height: 0.13, diameter: 0.022 }, scene);
  solderIronHandle.position.set(-0.18, 0.942, -0.94);
  solderIronHandle.rotation.z = Math.PI / 2;
  solderIronHandle.rotation.y = 0.65;
  solderIronHandle.material = mats.rubberBlack;
  addBenchPart(solderIronHandle, false);

  const solderIronTip = MeshBuilder.CreateCylinder('solderIronTip', { height: 0.09, diameterTop: 0.003, diameterBottom: 0.01 }, scene);
  solderIronTip.position.set(-0.25, 0.942, -0.89);
  solderIronTip.rotation.z = Math.PI / 2;
  solderIronTip.rotation.y = 0.65;
  solderIronTip.material = mats.copperAccent;
  addBenchPart(solderIronTip, false);

  // Precision Screwdrivers + Thermal Paste Syringe + NVMe SSD Stick on ESD Mat
  [-0.59, -0.625, -0.66].forEach((sz, idx) => {
    const h = MeshBuilder.CreateCylinder(`benchPrecH_${idx}`, { height: 0.085, diameter: 0.016 }, scene);
    h.position.set(-0.14, 0.936, sz);
    h.rotation.z = Math.PI / 2;
    h.material = idx === 0 ? mats.cat6Blue : idx === 1 ? mats.redToolbox : mats.yellowHazard;
    addBenchPart(h, false);

    const s = MeshBuilder.CreateCylinder(`benchPrecS_${idx}`, { height: 0.09, diameter: 0.005 }, scene);
    s.position.set(-0.22, 0.936, sz);
    s.rotation.z = Math.PI / 2;
    s.material = mats.brushedSteel;
    addBenchPart(s, false);
  });

  // Thermal Paste Syringe
  const thermalTube = MeshBuilder.CreateCylinder('thermalPasteTube', { height: 0.11, diameter: 0.018 }, scene);
  thermalTube.position.set(-0.34, 0.936, -0.94);
  thermalTube.rotation.x = Math.PI / 2;
  thermalTube.rotation.y = 0.3;
  thermalTube.material = mats.brushedSteel;
  addBenchPart(thermalTube, false);

  // Loose M.2 NVMe SSD & USB Flash Drive on ESD Mat
  const nvmeSsd = MeshBuilder.CreateBox('nvmeSsdStick', { width: 0.08, height: 0.006, depth: 0.024 }, scene);
  nvmeSsd.position.set(-0.15, 0.932, -0.82);
  nvmeSsd.rotation.y = -0.25;
  nvmeSsd.material = mats.motherboardPcb;
  addBenchPart(nvmeSsd, false);

  // --- ARTICULATED DESK WORK LAMP (Illuminating the Dev Workstation) ---
  const lampBase = MeshBuilder.CreateCylinder('deskLampBase', { height: 0.03, diameter: 0.18 }, scene);
  lampBase.position.set(0.24, 0.935, 1.08);
  lampBase.material = mats.darkSteel;
  addBenchPart(lampBase, false);

  const lampArm1 = MeshBuilder.CreateCylinder('deskLampArm1', { height: 0.44, diameter: 0.02 }, scene);
  lampArm1.position.set(0.26, 1.14, 1.08);
  lampArm1.rotation.z = 0.18;
  lampArm1.material = mats.darkSteel;
  addBenchPart(lampArm1, false);

  const lampArm2 = MeshBuilder.CreateCylinder('deskLampArm2', { height: 0.34, diameter: 0.018 }, scene);
  lampArm2.position.set(0.11, 1.4, 1.02);
  lampArm2.rotation.z = 1.18;
  lampArm2.material = mats.darkSteel;
  addBenchPart(lampArm2, false);

  const lampShade = MeshBuilder.CreateCylinder(
    'deskLampShade',
    { height: 0.16, diameterTop: 0.08, diameterBottom: 0.22 },
    scene
  );
  lampShade.position.set(-0.04, 1.4, 0.96);
  lampShade.rotation.z = 0.45;
  lampShade.material = mats.oliveMetal;
  addBenchPart(lampShade, false);

  const deskBulb = MeshBuilder.CreateSphere('deskLampBulb', { diameter: 0.07 }, scene);
  deskBulb.position.set(-0.07, 1.36, 0.95);
  deskBulb.material = mats.lampBulbEmissive;
  addBenchPart(deskBulb, false);

  const deskLampPosition = new Vector3(3.02 - 0.1, 1.34, 0.55 + 0.95);

  // --- WORKBENCH STRUCTURE & LOWER SHELF IT HARDWARE STORAGE ---
  const benchShelf = MeshBuilder.CreateBox('benchLowerShelf', { width: 0.8, height: 0.05, depth: 2.32 }, scene);
  benchShelf.position.set(0.02, 0.26, 0);
  benchShelf.material = mats.woodBeam;
  addBenchPart(benchShelf);

  for (const lx of [-0.39, 0.39]) {
    for (const lz of [-1.14, 1.14]) {
      const leg = MeshBuilder.CreateBox(`benchLeg_${lx}_${lz}`, { width: 0.09, height: 0.86, depth: 0.09 }, scene);
      leg.position.set(lx, 0.43, lz);
      leg.material = mats.woodBeam;
      addBenchPart(leg);
    }
  }

  // Under-bench: Spare Tower PC Case, Red Hardware Parts Organizer, & Component Boxes
  const spareTower = MeshBuilder.CreateBox('underSparePcTower', { width: 0.24, height: 0.46, depth: 0.48 }, scene);
  spareTower.position.set(0.04, 0.515, -0.78);
  spareTower.rotation.y = 0.08;
  spareTower.material = mats.darkSteel;
  addBenchPart(spareTower);

  const partsOrganizer = MeshBuilder.CreateBox('underPartsOrganizer', { width: 0.34, height: 0.26, depth: 0.44 }, scene);
  partsOrganizer.position.set(0.0, 0.415, -0.14);
  partsOrganizer.material = mats.redToolbox;
  addBenchPart(partsOrganizer);

  const gpuCartonBox = MeshBuilder.CreateBox('underGpuBox', { width: 0.36, height: 0.14, depth: 0.48 }, scene);
  gpuCartonBox.position.set(0.02, 0.355, 0.54);
  gpuCartonBox.rotation.y = -0.12;
  gpuCartonBox.material = mats.woodCrate;
  addBenchPart(gpuCartonBox);

  const moboCartonBox = MeshBuilder.CreateBox('underMoboBox', { width: 0.34, height: 0.12, depth: 0.42 }, scene);
  moboCartonBox.position.set(0.04, 0.485, 0.56);
  moboCartonBox.rotation.y = 0.1;
  moboCartonBox.material = mats.cat6Blue;
  addBenchPart(moboCartonBox);

  // --- WALL-MOUNTED IT PEGBOARD WITH INTERACTIVE SCROLLABLE 10-PROJECT BOARD & PC PARTS ---
  for (const py of [1.42, 2.54]) {
    const hTrim = MeshBuilder.CreateBox(`pegHTrim_${py}`, { width: 0.06, height: 0.045, depth: 2.52 }, scene);
    hTrim.position.set(0.45, py, 0);
    hTrim.material = mats.woodBeam;
    addBenchPart(hTrim, false);
  }
  for (const pz of [-1.24, 1.24]) {
    const vTrim = MeshBuilder.CreateBox(`pegVTrim_${pz}`, { width: 0.06, height: 1.16, depth: 0.045 }, scene);
    vTrim.position.set(0.45, 1.98, pz);
    vTrim.material = mats.woodBeam;
    addBenchPart(vTrim, false);
  }

  // Interactive Scrollable 3D Project Showcase Board (All 10 Real Projects — Click & Scroll Directly!)
  const pegProjBoard = MeshBuilder.CreatePlane('pegProjectCardsStrip', { width: 1.48, height: 0.76 }, scene);
  pegProjBoard.position.set(0.432, 2.02, 0.18);
  pegProjBoard.rotation.y = Math.PI / 2;
  pegProjBoard.material = projectBoard.material;
  addBenchPart(pegProjBoard, false);
  pegProjBoard.metadata = { ...pegProjBoard.metadata, boardType: 'project' };

  // Spare Motherboard PCB hanging cleanly to the left of the Project Board
  const spareMoboBase = MeshBuilder.CreateBox('pegSpareMoboBase', { width: 0.014, height: 0.34, depth: 0.32 }, scene);
  spareMoboBase.position.set(0.428, 2.24, -0.88);
  spareMoboBase.material = mats.darkSteel;
  addBenchPart(spareMoboBase, false);

  const spareMoboFace = MeshBuilder.CreatePlane('pegSpareMoboFace', { width: 0.31, height: 0.33 }, scene);
  spareMoboFace.position.set(0.418, 2.24, -0.88);
  spareMoboFace.rotation.y = Math.PI / 2;
  spareMoboFace.material = mats.motherboardPcb;
  addBenchPart(spareMoboFace, false);

  // Hanging Spare Dual-Fan Graphics Card below spare motherboard
  const spareGpu = MeshBuilder.CreateBox('pegSpareGpu', { width: 0.042, height: 0.13, depth: 0.32 }, scene);
  spareGpu.position.set(0.415, 1.74, -0.88);
  spareGpu.material = mats.darkSteel;
  addBenchPart(spareGpu, false);

  for (const fz of [-0.96, -0.8]) {
    const gFan = MeshBuilder.CreateCylinder(`pegGpuFan_${fz}`, { height: 0.015, diameter: 0.095 }, scene);
    gFan.position.set(0.39, 1.74, fz);
    gFan.rotation.z = Math.PI / 2;
    gFan.material = mats.rubberBlack;
    addBenchPart(gFan, false);
  }

  // Coiled Blue & Yellow Cat6 LAN Ethernet Cables hanging cleanly on outer pegboard edges
  const cat6CoilBlue = MeshBuilder.CreateTorus(
    'pegCat6CoilBlue',
    { diameter: 0.22, thickness: 0.028, tessellation: 18 },
    scene
  );
  cat6CoilBlue.position.set(0.41, 1.74, 1.07);
  cat6CoilBlue.rotation.z = Math.PI / 2;
  cat6CoilBlue.material = mats.cat6Blue;
  addBenchPart(cat6CoilBlue, false);

  const cat6CoilYellow = MeshBuilder.CreateTorus(
    'pegCat6CoilYellow',
    { diameter: 0.18, thickness: 0.024, tessellation: 18 },
    scene
  );
  cat6CoilYellow.position.set(0.41, 1.54, -0.88);
  cat6CoilYellow.rotation.z = Math.PI / 2;
  cat6CoilYellow.material = mats.yellowHazard;
  addBenchPart(cat6CoilYellow, false);

  // Hanging Dev / Gaming Headset on Peg Hook (Top Right of Pegboard)
  const headsetBand = MeshBuilder.CreateTorus(
    'pegHeadsetBand',
    { diameter: 0.19, thickness: 0.022, tessellation: 16 },
    scene
  );
  headsetBand.position.set(0.39, 2.22, 1.08);
  headsetBand.rotation.z = Math.PI / 2;
  headsetBand.material = mats.rubberBlack;
  addBenchPart(headsetBand, false);

  for (const ez of [1.0, 1.16]) {
    const cup = MeshBuilder.CreateCylinder(`pegHeadsetCup_${ez}`, { height: 0.055, diameter: 0.095 }, scene);
    cup.position.set(0.39, 2.15, ez);
    cup.rotation.x = Math.PI / 2;
    cup.material = mats.darkSteel;
    addBenchPart(cup, false);
  }

  // Precision Screwdrivers tucked below Headset on Far Right Pegboard
  [0.99, 1.07, 1.15].forEach((sz, idx) => {
    const h = MeshBuilder.CreateCylinder(`pegSdH_${idx}`, { height: 0.09, diameter: 0.024 }, scene);
    h.position.set(0.41, 1.56, sz);
    h.material = idx === 1 ? mats.redToolbox : idx === 0 ? mats.cat6Blue : mats.yellowHazard;
    addBenchPart(h, false);

    const b = MeshBuilder.CreateCylinder(`pegSdB_${idx}`, { height: 0.13, diameter: 0.008 }, scene);
    b.position.set(0.41, 1.46, sz);
    b.material = mats.brushedSteel;
    addBenchPart(b, false);
  });

  // =========================================================================
  // 2. INTERACTIVE 3D TACTICAL PROFILE & ATS CV BOARD (Front-Left Pier x=-2.64, z=+3.07)
  // =========================================================================
  const corkRoot = new TransformNode('corkboardRoot', scene);
  corkRoot.parent = root;
  corkRoot.position.set(-2.64, 1.7, 3.07);

  const corkFrame = MeshBuilder.CreateBox('corkFrame', { width: 1.48, height: 1.24, depth: 0.06 }, scene);
  corkFrame.parent = corkRoot;
  corkFrame.material = mats.woodBeam;
  cast(corkFrame);
  tagStation(corkFrame, 'corkboard', corkboardMeshes);

  const corkFace = MeshBuilder.CreatePlane('corkFace', { width: 1.38, height: 1.14 }, scene);
  corkFace.position.set(0, 0, -0.034);
  corkFace.material = profileBoard.material;
  corkFace.parent = corkRoot;
  tagStation(corkFace, 'corkboard', corkboardMeshes);
  corkFace.metadata = { ...corkFace.metadata, boardType: 'profile' };

  const corkLampHood = MeshBuilder.CreateBox('corkLampHood', { width: 0.44, height: 0.06, depth: 0.14 }, scene);
  corkLampHood.position.set(0, 0.69, -0.11);
  corkLampHood.material = mats.darkSteel;
  corkLampHood.parent = corkRoot;
  tagStation(corkLampHood, 'corkboard', corkboardMeshes);

  // =========================================================================
  // 3. 19-INCH SERVER RACK + 3D CODEPOLITAN CERTIFICATE GALLERY WALL (Left Wall)
  //    Server rack at z = +0.22; Framed 3D Cert Wall + Hardware Bench at z = +1.92
  //    (Leaves left side window at z = -2.2..-0.8 completely clear!)
  // =========================================================================
  const rackRoot = new TransformNode('serverRackRoot', scene);
  rackRoot.parent = root;
  rackRoot.position.set(-3.14, 0, 0.08);
  const addRackPart = makePartAdder(rackRoot, 'toolrack', toolrackMeshes);

  // --- HERO SILHOUETTES FIRST (Server Units + Switch + UPS + 3D Certificate Wall) ---

  // 3A. 2U Database Server (DB-01: Oracle · MySQL · SQL)
  const dbServer = MeshBuilder.CreateBox('serverNodeDb', { width: 0.6, height: 0.25, depth: 0.92 }, scene);
  dbServer.position.set(0, 1.54, 0);
  dbServer.material = mats.darkSteel;
  addRackPart(dbServer);

  const dbFace = MeshBuilder.CreatePlane('serverNodeDbFace', { width: 0.9, height: 0.23 }, scene);
  dbFace.position.set(0.305, 1.54, 0);
  dbFace.rotation.y = -Math.PI / 2;
  dbFace.material = mats.serverFrontPanel;
  addRackPart(dbFace, false);

  // 3B. 2U Application & Build Server (APP-02: Rust · Laravel · Next.js)
  const appServer = MeshBuilder.CreateBox('serverNodeApp', { width: 0.6, height: 0.25, depth: 0.92 }, scene);
  appServer.position.set(0, 1.18, 0);
  appServer.material = mats.darkSteel;
  addRackPart(appServer);

  const appFace = MeshBuilder.CreatePlane('serverNodeAppFace', { width: 0.9, height: 0.23 }, scene);
  appFace.position.set(0.305, 1.18, 0);
  appFace.rotation.y = -Math.PI / 2;
  appFace.material = mats.serverFrontPanel;
  addRackPart(appFace, false);

  // 3C. 1U 24-Port Managed Gigabit Network Switch
  const netSwitch = MeshBuilder.CreateBox('networkSwitchBox', { width: 0.56, height: 0.14, depth: 0.92 }, scene);
  netSwitch.position.set(0, 1.94, 0);
  netSwitch.material = mats.darkSteel;
  addRackPart(netSwitch);

  const switchFace = MeshBuilder.CreatePlane('networkSwitchFacePlane', { width: 0.9, height: 0.125 }, scene);
  switchFace.position.set(0.285, 1.94, 0);
  switchFace.rotation.y = -Math.PI / 2;
  switchFace.material = mats.networkSwitchFace;
  addRackPart(switchFace, false);

  // 3D. Interactive Scrollable 3D Certificate Gallery Wall (Left Wall x = -3.48, z = +1.46)
  const certRoot = new TransformNode('certWallRoot', scene);
  certRoot.parent = root;
  certRoot.position.set(-3.48, 1.66, 1.46);

  const certFrame = MeshBuilder.CreateBox('certWallFrame', { width: 0.055, height: 0.88, depth: 1.52 }, scene);
  certFrame.parent = certRoot;
  certFrame.material = mats.woodBeam;
  cast(certFrame);
  tagStation(certFrame, 'toolrack', toolrackMeshes);

  const certFace = MeshBuilder.CreatePlane('certWallFace', { width: 1.44, height: 0.78 }, scene);
  certFace.position.set(0.032, 0, 0);
  certFace.rotation.y = -Math.PI / 2;
  certFace.material = certBoard.material;
  certFace.parent = certRoot;
  tagStation(certFace, 'toolrack', toolrackMeshes);
  certFace.metadata = { ...certFace.metadata, boardType: 'cert' };

  // Picture-lamp hood mounted above Certificate Gallery Wall
  const certLampHood = MeshBuilder.CreateBox('certLampHood', { width: 0.14, height: 0.055, depth: 0.68 }, scene);
  certLampHood.position.set(0.1, 0.51, 0);
  certLampHood.material = mats.darkSteel;
  certLampHood.parent = certRoot;
  tagStation(certLampHood, 'toolrack', toolrackMeshes);

  // 3D-2. Physical 3D Pinned Skill Sticky-Notes Board (Right beside Cert Wall at z = +2.60)
  const skillWallRoot = new TransformNode('skillPinWallRoot', scene);
  skillWallRoot.parent = root;
  skillWallRoot.position.set(-3.48, 1.62, 2.6);

  const skillBoardBacking = MeshBuilder.CreateBox(
    'skillBoardBacking',
    { width: 0.035, height: 1.04, depth: 0.66 },
    scene
  );
  skillBoardBacking.parent = skillWallRoot;
  skillBoardBacking.material = mats.darkSteel;
  cast(skillBoardBacking);
  tagStation(skillBoardBacking, 'toolrack', toolrackMeshes);

  // Wooden top & bottom rail on Skill Pin Board
  for (const sy of [-0.53, 0.53]) {
    const rail = MeshBuilder.CreateBox(`skillBoardRail_${sy}`, { width: 0.05, height: 0.04, depth: 0.7 }, scene);
    rail.position.set(0.005, sy, 0);
    rail.material = mats.woodBeam;
    rail.parent = skillWallRoot;
    tagStation(rail, 'toolrack', toolrackMeshes);
  }

  // 5 Physical 3D Pinned Sticky Notes (Individually Hoverable & Clickable!)
  const noteLayout: Array<{ y: number; z: number; rotX: number; size: number }> = [
    { y: 0.34, z: -0.155, rotX: -0.04, size: 0.255 },
    { y: 0.33, z: 0.155, rotX: 0.035, size: 0.255 },
    { y: 0.01, z: -0.155, rotX: 0.03, size: 0.255 },
    { y: 0.0, z: 0.155, rotX: -0.035, size: 0.255 },
    { y: -0.33, z: 0.0, rotX: 0.02, size: 0.275 },
  ];

  SKILL_PIN_NOTES.forEach((note, idx) => {
    const layout = noteLayout[idx] ?? noteLayout[noteLayout.length - 1];
    const { material: noteMat, texture: noteTex } = createSkillNoteMaterial(scene, note);
    disposables.push(noteMat, noteTex);

    const notePivot = new TransformNode(`skillNotePivot_${note.id}`, scene);
    notePivot.parent = skillWallRoot;
    notePivot.position.set(0.024, layout.y, layout.z);
    notePivot.rotation.x = layout.rotX;

    // Physical paper slab thickness
    const paperSlab = MeshBuilder.CreateBox(
      `skillNoteSlab_${note.id}`,
      { width: 0.008, height: layout.size, depth: layout.size },
      scene
    );
    paperSlab.parent = notePivot;
    paperSlab.material = mats.medkitWhite;
    tagStation(paperSlab, 'toolrack', toolrackMeshes);
    paperSlab.metadata = { ...paperSlab.metadata, skillNoteId: note.id };

    // Crisp printed face plane
    const noteFace = MeshBuilder.CreatePlane(
      `skillNoteFace_${note.id}`,
      { width: layout.size, height: layout.size },
      scene
    );
    noteFace.position.set(0.006, 0, 0);
    noteFace.rotation.y = -Math.PI / 2;
    noteFace.material = noteMat;
    noteFace.parent = notePivot;
    tagStation(noteFace, 'toolrack', toolrackMeshes);
    noteFace.metadata = { ...noteFace.metadata, skillNoteId: note.id };

    // 3D Physical Pushpin at top-center of sticky note
    const pinHead = MeshBuilder.CreateSphere(`skillNotePin_${note.id}`, { diameter: 0.022 }, scene);
    pinHead.position.set(0.016, layout.size * 0.43, 0);
    pinHead.material = idx % 2 === 0 ? mats.redToolbox : mats.yellowHazard;
    pinHead.parent = notePivot;

    skillNotes.push({
      note,
      pivot: notePivot,
      mesh: noteFace,
      baseX: 0.024,
    });
  });

  // 3E. Rackmount UPS Battery Backup (Bottom Shelf Left)
  const upsChassis = MeshBuilder.CreateBox('rackUpsChassis', { width: 0.58, height: 0.34, depth: 0.54 }, scene);
  upsChassis.position.set(0, 0.36, -0.18);
  upsChassis.material = mats.rubberBlack;
  addRackPart(upsChassis);

  const upsLcd = MeshBuilder.CreatePlane('rackUpsLcd', { width: 0.28, height: 0.14 }, scene);
  upsLcd.position.set(0.295, 0.4, -0.18);
  upsLcd.rotation.y = -Math.PI / 2;
  upsLcd.material = mats.upsScreen;
  addRackPart(upsLcd, false);
  crispScreens.push(upsLcd);

  // --- SERVER RACK FRAME, PULL HANDLES, PATCH CABLES, NAS & BLINKING LEDs ---
  for (const rx of [-0.32, 0.32]) {
    for (const rz of [-0.5, 0.5]) {
      const upright = MeshBuilder.CreateBox(
        `srvRackPost_${rx}_${rz}`,
        { width: 0.05, height: 2.24, depth: 0.05 },
        scene
      );
      upright.position.set(rx, 1.12, rz);
      upright.material = mats.darkSteel;
      addRackPart(upright);
    }
  }

  // Top exhaust cap & shelves inside server rack
  for (const sy of [0.16, 0.62, 1.0, 1.78, 2.22]) {
    const deck = MeshBuilder.CreateBox(`srvRackDeck_${sy}`, { width: 0.66, height: 0.036, depth: 1.04 }, scene);
    deck.position.set(0, sy, 0);
    deck.material = sy === 2.22 ? mats.darkSteel : mats.corrugatedRust;
    addRackPart(deck);
  }

  // Brushed Steel Rack Pull-Handles on both 2U Servers
  for (const sy of [1.54, 1.18]) {
    for (const hz of [-0.42, 0.42]) {
      const handle = MeshBuilder.CreateCylinder(`srvHandle_${sy}_${hz}`, { height: 0.14, diameter: 0.016 }, scene);
      handle.position.set(0.34, sy, hz);
      handle.material = mats.brushedSteel;
      addRackPart(handle, false);
    }
  }

  // Blinking Activity LEDs across Network Switch & 2U Server Drive Bays
  const ledSpecs: Array<{ x: number; y: number; z: number; mat: typeof mats.ledGreenEmissive }> = [
    // Switch port LEDs
    { x: 0.292, y: 1.985, z: -0.34, mat: mats.ledGreenEmissive },
    { x: 0.292, y: 1.985, z: -0.22, mat: mats.ledAmberEmissive },
    { x: 0.292, y: 1.985, z: -0.06, mat: mats.ledGreenEmissive },
    { x: 0.292, y: 1.985, z: 0.1, mat: mats.ledCyanEmissive },
    { x: 0.292, y: 1.985, z: 0.26, mat: mats.ledGreenEmissive },
    { x: 0.292, y: 1.985, z: 0.36, mat: mats.ledAmberEmissive },
    // DB-01 Server LEDs
    { x: 0.31, y: 1.6, z: -0.28, mat: mats.ledCyanEmissive },
    { x: 0.31, y: 1.6, z: -0.1, mat: mats.ledGreenEmissive },
    { x: 0.31, y: 1.6, z: 0.08, mat: mats.ledAmberEmissive },
    { x: 0.31, y: 1.5, z: 0.34, mat: mats.ledGreenEmissive },
    // APP-02 Server LEDs
    { x: 0.31, y: 1.24, z: -0.28, mat: mats.ledGreenEmissive },
    { x: 0.31, y: 1.24, z: -0.1, mat: mats.ledAmberEmissive },
    { x: 0.31, y: 1.24, z: 0.08, mat: mats.ledCyanEmissive },
    { x: 0.31, y: 1.14, z: 0.34, mat: mats.ledGreenEmissive },
  ];

  ledSpecs.forEach((spec, idx) => {
    const led = MeshBuilder.CreateSphere(`srvLed_${idx}`, { diameter: 0.016 }, scene);
    led.position.set(spec.x, spec.y, spec.z);
    led.material = spec.mat;
    led.parent = rackRoot;
    serverLeds.push(led);
  });

  // Curved Cat6 Ethernet Patch Cables looping down the rack front edge!
  const patchConfigs: Array<{ pts: Vector3[]; mat: typeof mats.cat6Blue }> = [
    {
      pts: [
        new Vector3(0.29, 1.94, -0.26),
        new Vector3(0.41, 1.9, -0.34),
        new Vector3(0.42, 1.72, -0.46),
        new Vector3(0.32, 1.55, -0.44),
      ],
      mat: mats.cat6Blue,
    },
    {
      pts: [
        new Vector3(0.29, 1.94, -0.04),
        new Vector3(0.43, 1.88, -0.22),
        new Vector3(0.45, 1.52, -0.48),
        new Vector3(0.32, 1.2, -0.46),
      ],
      mat: mats.cat6Blue,
    },
    {
      pts: [
        new Vector3(0.29, 1.94, 0.24),
        new Vector3(0.42, 1.89, 0.42),
        new Vector3(0.44, 1.38, 0.48),
        new Vector3(0.32, 0.84, 0.44),
      ],
      mat: mats.yellowHazard,
    },
  ];
  patchConfigs.forEach((cfg, idx) => {
    const cable = MeshBuilder.CreateTube(
      `rackPatchCable_${idx}`,
      { path: cfg.pts, radius: 0.009, tessellation: 8 },
      scene
    );
    cable.material = cfg.mat;
    cable.parent = rackRoot;
  });

  // 4-Bay NAS Storage Unit + Dual-Antenna Wi-Fi AP on Shelf y = 0.62
  const nasBox = MeshBuilder.CreateBox('rackNasBox', { width: 0.42, height: 0.28, depth: 0.36 }, scene);
  nasBox.position.set(0.06, 0.78, -0.22);
  nasBox.material = mats.darkSteel;
  addRackPart(nasBox);

  for (let bay = 0; bay < 4; bay++) {
    const bayLed = MeshBuilder.CreateSphere(`nasBayLed_${bay}`, { diameter: 0.013 }, scene);
    bayLed.position.set(0.275, 0.86, -0.32 + bay * 0.068);
    bayLed.material = bay % 2 === 0 ? mats.ledCyanEmissive : mats.ledGreenEmissive;
    bayLed.parent = rackRoot;
    serverLeds.push(bayLed);
  }

  // Wi-Fi Access Point Router beside NAS
  const rackAp = MeshBuilder.CreateBox('rackWifiAp', { width: 0.24, height: 0.055, depth: 0.3 }, scene);
  rackAp.position.set(0.08, 0.67, 0.24);
  rackAp.material = mats.rubberBlack;
  addRackPart(rackAp, false);

  for (const az of [0.14, 0.34]) {
    const ant = MeshBuilder.CreateCylinder(`rackApAnt_${az}`, { height: 0.22, diameter: 0.012 }, scene);
    ant.position.set(0.0, 0.79, az);
    ant.rotation.z = 0.14;
    ant.material = mats.darkSteel;
    addRackPart(ant, false);
  }

  // Red Fuel Jerrycan on bottom rack shelf beside UPS (generator survival link!)
  const jerryRed = MeshBuilder.CreateBox('jerrycanRed', { width: 0.24, height: 0.42, depth: 0.32 }, scene);
  jerryRed.position.set(0.02, 0.39, 0.28);
  jerryRed.rotation.y = 0.08;
  jerryRed.material = mats.redToolbox;
  addRackPart(jerryRed);

  const jerryCap = MeshBuilder.CreateCylinder('jerryCap', { height: 0.07, diameter: 0.055 }, scene);
  jerryCap.position.set(0.02, 0.63, 0.34);
  jerryCap.material = mats.darkSteel;
  addRackPart(jerryCap, false);

  // --- LOW IT HARDWARE STORAGE BENCH UNDER 3D CERTIFICATE WALL (x = -3.22, z = +1.92) ---
  const hwBenchRoot = new TransformNode('hwStorageBenchRoot', scene);
  hwBenchRoot.parent = root;
  hwBenchRoot.position.set(-3.22, 0, 1.92);
  const addHwBenchPart = makePartAdder(hwBenchRoot, 'toolrack', toolrackMeshes);

  const hwBenchTop = MeshBuilder.CreateBox('hwBenchTop', { width: 0.58, height: 0.06, depth: 1.58 }, scene);
  hwBenchTop.position.set(0, 0.6, 0);
  hwBenchTop.material = mats.woodBench;
  addHwBenchPart(hwBenchTop);

  const hwBenchShelf = MeshBuilder.CreateBox('hwBenchShelf', { width: 0.5, height: 0.04, depth: 1.46 }, scene);
  hwBenchShelf.position.set(0, 0.18, 0);
  hwBenchShelf.material = mats.woodBeam;
  addHwBenchPart(hwBenchShelf);

  for (const lx of [-0.24, 0.24]) {
    for (const lz of [-0.72, 0.72]) {
      const leg = MeshBuilder.CreateBox(`hwBenchLeg_${lx}_${lz}`, { width: 0.06, height: 0.58, depth: 0.06 }, scene);
      leg.position.set(lx, 0.29, lz);
      leg.material = mats.darkSteel;
      addHwBenchPart(leg);
    }
  }

  // Stack of 4 × 3.5" SATA Hard Drives on Storage Bench
  for (let d = 0; d < 4; d++) {
    const hdd = MeshBuilder.CreateBox(`stackHdd_${d}`, { width: 0.15, height: 0.028, depth: 0.11 }, scene);
    hdd.position.set(0.06, 0.646 + d * 0.03, -0.52);
    hdd.rotation.y = (d % 2 === 0 ? 1 : -1) * 0.08;
    hdd.material = d % 2 === 0 ? mats.brushedSteel : mats.darkSteel;
    addHwBenchPart(hdd, false);
  }

  // Yellow Rugged IT Field Diagnostic Case
  const fieldDiagCase = MeshBuilder.CreateBox('itFieldDiagCase', { width: 0.32, height: 0.16, depth: 0.44 }, scene);
  fieldDiagCase.position.set(0.02, 0.71, -0.06);
  fieldDiagCase.rotation.y = 0.06;
  fieldDiagCase.material = mats.yellowHazard;
  addHwBenchPart(fieldDiagCase);

  // Spool of Blue Cat6 LAN Cable
  const cat6Spool = MeshBuilder.CreateTorus('benchCat6Spool', { diameter: 0.3, thickness: 0.065, tessellation: 18 }, scene);
  cat6Spool.position.set(0.04, 0.665, 0.48);
  cat6Spool.material = mats.cat6Blue;
  addHwBenchPart(cat6Spool, false);

  // Kotak P3K Medkit tucked on lower shelf (survivor shelter grounding!)
  const medkit = MeshBuilder.CreateBox('medkitBox', { width: 0.28, height: 0.22, depth: 0.36 }, scene);
  medkit.position.set(0.04, 0.31, -0.32);
  medkit.rotation.y = 0.1;
  medkit.material = mats.medkitWhite;
  addHwBenchPart(medkit);

  const crossH = MeshBuilder.CreateBox('medkitCrossH', { width: 0.018, height: 0.038, depth: 0.12 }, scene);
  crossH.position.set(0.185, 0.32, -0.31);
  crossH.rotation.y = 0.1;
  crossH.material = mats.medkitCross;
  addHwBenchPart(crossH, false);

  const crossV = MeshBuilder.CreateBox('medkitCrossV', { width: 0.018, height: 0.12, depth: 0.038 }, scene);
  crossV.position.set(0.185, 0.32, -0.31);
  crossV.rotation.y = 0.1;
  crossV.material = mats.medkitCross;
  addHwBenchPart(crossV, false);

  // Spare Hardware Crate on lower shelf right
  const hwCrate = MeshBuilder.CreateBox('hwSpareCrate', { width: 0.36, height: 0.26, depth: 0.48 }, scene);
  hwCrate.position.set(0.02, 0.33, 0.34);
  hwCrate.material = mats.oliveMetal;
  addHwBenchPart(hwCrate);

  // =========================================================================
  // 4. HAM RADIO & TACTICAL NETWORK UPLINK STATION (Front-Right x=+2.68, z=+2.38)
  // =========================================================================
  const radioRoot = new TransformNode('radioStationRoot', scene);
  radioRoot.parent = root;
  radioRoot.position.set(2.68, 0, 2.38);
  radioRoot.rotation.y = Math.PI * 0.27;
  const addRadioPart = makePartAdder(radioRoot, 'radio', radioMeshes);

  // Hero Comms Hardware First (Ham Radio + Mesh Uplink Router + Crate)
  const radioBox = MeshBuilder.CreateBox('radioTransceiver', { width: 0.62, height: 0.32, depth: 0.36 }, scene);
  radioBox.position.set(-0.14, 0.9, 0.02);
  radioBox.material = mats.darkSteel;
  addRadioPart(radioBox);

  const uplinkRouter = MeshBuilder.CreateBox('tacticalUplinkRouter', { width: 0.28, height: 0.11, depth: 0.24 }, scene);
  uplinkRouter.position.set(0.36, 0.795, 0.04);
  uplinkRouter.rotation.y = -0.15;
  uplinkRouter.material = mats.rubberBlack;
  addRadioPart(uplinkRouter);

  const radioCrateBottom = MeshBuilder.CreateBox('radioCrateBottom', { width: 1.12, height: 0.74, depth: 0.68 }, scene);
  radioCrateBottom.position.set(0.04, 0.37, 0);
  radioCrateBottom.material = mats.woodCrate;
  addRadioPart(radioCrateBottom);

  const radioFacePlate = MeshBuilder.CreatePlane('radioFacePlate', { width: 0.56, height: 0.27 }, scene);
  radioFacePlate.position.set(-0.14, 0.9, -0.165);
  radioFacePlate.material = mats.radioFace;
  addRadioPart(radioFacePlate, false);

  // Radio tuning knobs
  for (const kx of [-0.06, 0.03, 0.11]) {
    const knob = MeshBuilder.CreateCylinder(`radioKnob_${kx}`, { height: 0.04, diameter: 0.042 }, scene);
    knob.position.set(kx, 0.835, -0.18);
    knob.rotation.x = Math.PI / 2;
    knob.material = mats.rubberBlack;
    addRadioPart(knob, false);
  }

  // Blinking Red TX LED & Green Power LED on Ham Radio
  const radioTxLed = MeshBuilder.CreateSphere('radioTxLed', { diameter: 0.026 }, scene);
  radioTxLed.position.set(-0.36, 1.0, -0.17);
  radioTxLed.material = mats.ledRedEmissive;
  addRadioPart(radioTxLed, false);

  const radioPwrLed = MeshBuilder.CreateSphere('radioPwrLed', { diameter: 0.02 }, scene);
  radioPwrLed.position.set(-0.3, 1.0, -0.17);
  radioPwrLed.material = mats.ledGreenEmissive;
  addRadioPart(radioPwrLed, false);

  // Handset mic resting beside radio
  const micHandle = MeshBuilder.CreateBox('radioMic', { width: 0.075, height: 0.048, depth: 0.15 }, scene);
  micHandle.position.set(-0.44, 0.768, -0.16);
  micHandle.rotation.y = 0.4;
  micHandle.material = mats.rubberBlack;
  addRadioPart(micHandle, false);

  // Tall whip antenna going up toward ceiling
  const antenna = MeshBuilder.CreateCylinder('radioAntenna', { height: 1.55, diameterTop: 0.008, diameterBottom: 0.02 }, scene);
  antenna.position.set(0.08, 1.83, 0.14);
  antenna.material = mats.brushedSteel;
  addRadioPart(antenna, false);

  // Dual articulated antennas + 3 blinking status LEDs on Tactical Mesh Uplink Router
  for (const ax of [0.27, 0.45]) {
    const rAnt = MeshBuilder.CreateCylinder(`uplinkAnt_${ax}`, { height: 0.34, diameter: 0.014 }, scene);
    rAnt.position.set(ax, 1.0, 0.12);
    rAnt.rotation.z = ax < 0.35 ? 0.14 : -0.14;
    rAnt.material = mats.darkSteel;
    addRadioPart(rAnt, false);
  }

  [0.29, 0.35, 0.41].forEach((lx, idx) => {
    const rLed = MeshBuilder.CreateSphere(`uplinkLed_${idx}`, { diameter: 0.015 }, scene);
    rLed.position.set(lx, 0.81, -0.085);
    rLed.material =
      idx === 0
        ? mats.ledCyanEmissive
        : idx === 1
          ? mats.ledGreenEmissive
          : mats.ledAmberEmissive;
    rLed.parent = radioRoot;
    serverLeds.push(rLed);
  });

  // 12V Car Battery + Compact DC-AC Inverter beside crates powering the Comms Station
  const battery = MeshBuilder.CreateBox('carBattery', { width: 0.34, height: 0.24, depth: 0.22 }, scene);
  battery.position.set(-0.74, 0.12, -0.04);
  battery.rotation.y = 0.22;
  battery.material = mats.rubberBlack;
  addRadioPart(battery);

  const batTermPos = MeshBuilder.CreateCylinder('batPos', { height: 0.04, diameter: 0.03 }, scene);
  batTermPos.position.set(-0.83, 0.26, -0.02);
  batTermPos.material = mats.redToolbox;
  addRadioPart(batTermPos, false);

  const inverterBox = MeshBuilder.CreateBox('powerInverterBox', { width: 0.22, height: 0.1, depth: 0.16 }, scene);
  inverterBox.position.set(-0.72, 0.29, -0.02);
  inverterBox.rotation.y = 0.22;
  inverterBox.material = mats.redToolbox;
  addRadioPart(inverterBox, false);

  // =========================================================================
  // 5. AMBIENT SURVIVAL & BUNKER NETWORKING PROPS
  // =========================================================================
  // Portable Fuel Generator (Rear-Left Corner x = -2.45, z = -2.45)
  const genRoot = new TransformNode('generatorRoot', scene);
  genRoot.parent = root;
  genRoot.position.set(-2.45, 0, -2.45);
  genRoot.rotation.y = 0.38;

  const generatorBody = MeshBuilder.CreateBox('generatorBody', { width: 0.82, height: 0.58, depth: 0.56 }, scene);
  generatorBody.position.set(0, 0.34, 0);
  generatorBody.material = mats.yellowHazard;
  generatorBody.parent = genRoot;
  cast(generatorBody);

  const genEngine = MeshBuilder.CreateCylinder('genEngine', { height: 0.42, diameter: 0.34 }, scene);
  genEngine.position.set(-0.12, 0.34, 0);
  genEngine.rotation.z = Math.PI / 2;
  genEngine.material = mats.darkSteel;
  genEngine.parent = genRoot;
  cast(genEngine);

  for (const gx of [-0.43, 0.43]) {
    const bar = MeshBuilder.CreateCylinder(`genCageV_${gx}`, { height: 0.66, diameter: 0.032 }, scene);
    bar.position.set(gx, 0.33, -0.3);
    bar.material = mats.darkSteel;
    bar.parent = genRoot;
  }
  const genTopBar = MeshBuilder.CreateCylinder('genCageTop', { height: 0.9, diameter: 0.032 }, scene);
  genTopBar.position.set(0, 0.66, -0.3);
  genTopBar.rotation.z = Math.PI / 2;
  genTopBar.material = mats.darkSteel;
  genTopBar.parent = genRoot;

  // Heavy Oil Drum (Rear-Right Corner x = +2.65, z = -2.45)
  const oilDrum = MeshBuilder.CreateCylinder('interiorOilDrum', { height: 0.92, diameter: 0.58 }, scene);
  oilDrum.position.set(2.65, 0.46, -2.45);
  oilDrum.material = mats.corrugatedRust;
  oilDrum.parent = root;
  cast(oilDrum);

  // Leaning Shovel near back door
  const shovelShaft = MeshBuilder.CreateCylinder('shovelShaft', { height: 1.35, diameter: 0.036 }, scene);
  shovelShaft.position.set(1.22, 0.65, -2.92);
  shovelShaft.rotation.x = -0.18;
  shovelShaft.rotation.z = 0.08;
  shovelShaft.material = mats.woodBench;
  shovelShaft.parent = root;
  cast(shovelShaft);

  const shovelBlade = MeshBuilder.CreateBox('shovelBlade', { width: 0.24, height: 0.3, depth: 0.02 }, scene);
  shovelBlade.position.set(1.28, 0.16, -2.79);
  shovelBlade.rotation.x = -0.18;
  shovelBlade.material = mats.darkSteel;
  shovelBlade.parent = root;
  cast(shovelBlade);

  // Wooden crates beneath Front Window Left edge
  const frontCrateL = MeshBuilder.CreateBox('frontCrateL', { width: 0.68, height: 0.52, depth: 0.58 }, scene);
  frontCrateL.position.set(-2.35, 0.26, 2.65);
  frontCrateL.rotation.y = 0.16;
  frontCrateL.material = mats.woodCrate;
  frontCrateL.parent = root;
  cast(frontCrateL);

  const frontCrateS = MeshBuilder.CreateBox('frontCrateSmall', { width: 0.44, height: 0.36, depth: 0.42 }, scene);
  frontCrateS.position.set(-1.62, 0.18, 2.74);
  frontCrateS.rotation.y = -0.22;
  frontCrateS.material = mats.oliveMetal;
  frontCrateS.parent = root;
  cast(frontCrateS);

  // Black Generator Power Cable snaking to Server Rack & Workbench
  const powerCable = MeshBuilder.CreateTube(
    'floorPowerCable',
    {
      path: [
        new Vector3(-2.1, 0.02, -2.1),
        new Vector3(-1.3, 0.02, -1.45),
        new Vector3(0.35, 0.02, -1.05),
        new Vector3(1.85, 0.02, -0.5),
        new Vector3(2.65, 0.02, 0.15),
      ],
      radius: 0.018,
      tessellation: 8,
    },
    scene
  );
  powerCable.material = mats.rubberBlack;
  powerCable.parent = root;

  // Blue Cat6 Ethernet Trunk Cable linking Left Server Rack -> Right Dev Workstation -> Uplink Router!
  const lanTrunkCable = MeshBuilder.CreateTube(
    'floorCat6Trunk',
    {
      path: [
        new Vector3(-2.82, 0.018, 0.35),
        new Vector3(-1.55, 0.018, 0.55),
        new Vector3(0.1, 0.018, 0.62),
        new Vector3(1.6, 0.018, 0.58),
        new Vector3(2.62, 0.018, 0.52),
      ],
      radius: 0.013,
      tessellation: 8,
    },
    scene
  );
  lanTrunkCable.material = mats.cat6Blue;
  lanTrunkCable.parent = root;

  const lanUplinkBranch = MeshBuilder.CreateTube(
    'floorCat6UplinkBranch',
    {
      path: [
        new Vector3(1.6, 0.018, 0.58),
        new Vector3(2.02, 0.018, 1.38),
        new Vector3(2.38, 0.018, 2.02),
      ],
      radius: 0.011,
      tessellation: 8,
    },
    scene
  );
  lanUplinkBranch.material = mats.cat6Blue;
  lanUplinkBranch.parent = root;

  // =========================================================================
  // 6. SWAYING HANGING CAGED TUNGSTEN BULB (Ceiling Center x=0, z=+0.35)
  // =========================================================================
  const hangingLampPivot = new TransformNode('hangingLampPivot', scene);
  hangingLampPivot.parent = root;
  hangingLampPivot.position.set(0, 3.16, 0.35);

  const lampCord = MeshBuilder.CreateCylinder('hangingLampCord', { height: 0.72, diameter: 0.016 }, scene);
  lampCord.position.set(0, -0.36, 0);
  lampCord.material = mats.rubberBlack;
  lampCord.parent = hangingLampPivot;

  const lampHood = MeshBuilder.CreateCylinder(
    'hangingLampHood',
    { height: 0.14, diameterTop: 0.09, diameterBottom: 0.36 },
    scene
  );
  lampHood.position.set(0, -0.74, 0);
  lampHood.material = mats.darkSteel;
  lampHood.parent = hangingLampPivot;

  const lampBulb = MeshBuilder.CreateSphere('hangingLampBulb', { diameter: 0.11 }, scene);
  lampBulb.position.set(0, -0.82, 0);
  lampBulb.material = mats.lampBulbEmissive;
  lampBulb.parent = hangingLampPivot;

  const cageRing = MeshBuilder.CreateTorus('lampCageRing', { diameter: 0.17, thickness: 0.01, tessellation: 16 }, scene);
  cageRing.position.set(0, -0.84, 0);
  cageRing.material = mats.darkSteel;
  cageRing.parent = hangingLampPivot;

  // Freeze all static cabin props (leave swaying lamp, vibrating generator, spinning fan & hoverable notes dynamic)
  const dynamicRoots = new Set<TransformNode>([
    hangingLampPivot,
    pcFanRotor,
    ...skillNotes.map((sn) => sn.pivot),
  ]);
  const isDynamicMesh = (m: Mesh): boolean => {
    if (m === generatorBody) return true;
    let p = m.parent;
    while (p) {
      if (dynamicRoots.has(p as TransformNode)) return true;
      p = p.parent;
    }
    return false;
  };
  root.getChildMeshes(false).forEach((m) => {
    if (m instanceof Mesh && !isDynamicMesh(m)) {
      m.computeWorldMatrix(true);
      m.freezeWorldMatrix();
    }
  });

  return {
    root,
    hotspots: [
      { stationId: 'workbench', meshes: workbenchMeshes },
      { stationId: 'corkboard', meshes: corkboardMeshes },
      { stationId: 'toolrack', meshes: toolrackMeshes },
      { stationId: 'radio', meshes: radioMeshes },
    ],
    hangingLampPivot,
    deskLampPosition,
    generatorBody,
    radioTxLed,
    pcFanRotor,
    serverLeds,
    crispScreens,
    certBoard,
    projectBoard,
    profileBoard,
    skillNotes,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
