import {
  Color3,
  DynamicTexture,
  Effect,
  Engine,
  GlowLayer,
  Mesh,
  MeshBuilder,
  Scene,
  ShaderMaterial,
  ShadowGenerator,
  StandardMaterial,
  TransformNode,
  Vector3,
  VertexBuffer,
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
  onActiveProjectChange?: (idx: number) => void,
  glowLayer?: GlowLayer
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

  // Shared additive radial tungsten corona sprite & soft Fresnel volumetric light-cone shader
  // (works in both High & Low-End modes so lamps always radiate visible warm incandescent light!)
  const bulbCoronaTex = new DynamicTexture('tungstenCoronaTex', 128, scene, false);
  const bcCtx = bulbCoronaTex.getContext() as CanvasRenderingContext2D;
  const bcGrad = bcCtx.createRadialGradient(64, 64, 2, 64, 64, 62);
  bcGrad.addColorStop(0.0, 'rgba(255, 248, 224, 1.0)');
  bcGrad.addColorStop(0.18, 'rgba(255, 212, 132, 0.88)');
  bcGrad.addColorStop(0.45, 'rgba(245, 152, 62, 0.34)');
  bcGrad.addColorStop(0.75, 'rgba(210, 104, 34, 0.08)');
  bcGrad.addColorStop(1.0, 'rgba(180, 80, 20, 0.0)');
  bcCtx.fillStyle = bcGrad;
  bcCtx.fillRect(0, 0, 128, 128);
  bulbCoronaTex.update();
  bulbCoronaTex.hasAlpha = true;

  const bulbCoronaMat = new StandardMaterial('tungstenCoronaMat', scene);
  bulbCoronaMat.emissiveTexture = bulbCoronaTex;
  bulbCoronaMat.opacityTexture = bulbCoronaTex;
  bulbCoronaMat.diffuseColor = Color3.Black();
  bulbCoronaMat.specularColor = Color3.Black();
  bulbCoronaMat.disableLighting = true;
  bulbCoronaMat.disableDepthWrite = true;
  bulbCoronaMat.alphaMode = Engine.ALPHA_ADD;
  disposables.push(bulbCoronaTex, bulbCoronaMat);

  // Inner warm-lit enamel liner for open-bottom lamp shades (replaces solid flat white cylinder cap)
  const shadeInnerMat = new StandardMaterial('lampShadeInnerMat', scene);
  shadeInnerMat.emissiveColor = new Color3(1.45, 0.96, 0.44);
  shadeInnerMat.diffuseColor = Color3.Black();
  shadeInnerMat.disableLighting = true;
  shadeInnerMat.backFaceCulling = false;
  disposables.push(shadeInnerMat);

  if (!Effect.ShadersStore['tungstenConeVertexShader']) {
    Effect.ShadersStore['tungstenConeVertexShader'] = `
      precision highp float;
      attribute vec3 position;
      attribute vec3 normal;
      attribute vec2 uv;
      uniform mat4 worldView;
      uniform mat4 worldViewProjection;
      varying vec2 vUv;
      varying vec3 vViewPos;
      varying vec3 vViewNormal;
      void main(void) {
        vec4 vp = worldView * vec4(position, 1.0);
        vUv = uv;
        vViewPos = vp.xyz;
        vViewNormal = normalize((worldView * vec4(normal, 0.0)).xyz);
        gl_Position = worldViewProjection * vec4(position, 1.0);
      }
    `;
    Effect.ShadersStore['tungstenConeFragmentShader'] = `
      precision highp float;
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec3 vViewPos;
      varying vec3 vViewNormal;
      void main(void) {
        vec3 viewDir = normalize(-vViewPos);
        // Edge-softening Fresnel in view space so the cone never shows hard polygon outlines
        float edgeSoft = pow(abs(dot(normalize(vViewNormal), viewDir)), 1.55);
        // Bright directly beneath the shade rim (vUv.y near 1), tapering softly toward the floor (vUv.y near 0)
        float topFade = 1.0 - smoothstep(0.88, 1.0, vUv.y);
        float vertical = pow(clamp(vUv.y, 0.0, 1.0), 1.75) * topFade;
        float alpha = vertical * edgeSoft * uOpacity;
        if (alpha < 0.002) discard;
        gl_FragColor = vec4(uColor * alpha, alpha);
      }
    `;
  }

  const createLampConeMat = (name: string, color: Color3, opacity: number): ShaderMaterial => {
    const sm = new ShaderMaterial(
      name,
      scene,
      { vertex: 'tungstenCone', fragment: 'tungstenCone' },
      {
        attributes: ['position', 'normal', 'uv'],
        uniforms: ['worldView', 'worldViewProjection', 'uColor', 'uOpacity'],
        needAlphaBlending: true,
      }
    );
    sm.setColor3('uColor', color);
    sm.setFloat('uOpacity', opacity);
    sm.backFaceCulling = false;
    sm.disableDepthWrite = true;
    sm.alphaMode = Engine.ALPHA_ADD;
    disposables.push(sm);
    return sm;
  };

  const hangingConeMat = createLampConeMat('hangingLampConeMat', new Color3(1.0, 0.72, 0.34), 0.24);
  const deskConeMat = createLampConeMat('deskLampConeMat', new Color3(1.0, 0.78, 0.42), 0.22);

  // Structural trim helpers so crates & rugged equipment cases read as physical hardware, not plain blocks
  const addWoodenCrateTrim = (
    host: Mesh,
    w: number,
    h: number,
    d: number,
    onPart?: (m: Mesh) => void
  ) => {
    const t = 0.026;
    const reg = (m: Mesh) => {
      m.parent = host;
      m.receiveShadows = true;
      if (host.metadata) m.metadata = { ...host.metadata };
      onPart?.(m);
    };
    // 4 vertical corner timber battens
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const post = MeshBuilder.CreateBox(`${host.name}_p_${sx}_${sz}`, { width: 0.055, height: h + 0.01, depth: 0.055 }, scene);
        post.position.set(sx * (w / 2 - 0.018), 0, sz * (d / 2 - 0.018));
        post.material = mats.woodBeam;
        reg(post);
      }
    }
    // Top & bottom perimeter framing rails + dark steel corner brackets
    for (const sy of [-1, 1]) {
      const y = sy * (h / 2 - 0.024);
      for (const sz of [-1, 1]) {
        const railX = MeshBuilder.CreateBox(`${host.name}_rx_${sy}_${sz}`, { width: w + 0.016, height: 0.048, depth: t }, scene);
        railX.position.set(0, y, sz * (d / 2 + t * 0.2));
        railX.material = mats.woodBeam;
        reg(railX);
      }
      for (const sx of [-1, 1]) {
        const railZ = MeshBuilder.CreateBox(`${host.name}_rz_${sy}_${sx}`, { width: t, height: 0.048, depth: d + 0.016 }, scene);
        railZ.position.set(sx * (w / 2 + t * 0.2), y, 0);
        railZ.material = mats.woodBeam;
        reg(railZ);
      }
    }
    // Slightly overhanging top crate lid with dark steel latches on front
    const lid = MeshBuilder.CreateBox(`${host.name}_lid`, { width: w + 0.036, height: 0.026, depth: d + 0.036 }, scene);
    lid.position.set(0, h / 2 + 0.008, 0);
    lid.material = mats.woodBeam;
    reg(lid);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const corner = MeshBuilder.CreateBox(`${host.name}_brk_${sx}_${sz}`, { width: 0.068, height: 0.056, depth: 0.068 }, scene);
        corner.position.set(sx * (w / 2 - 0.01), h / 2 - 0.01, sz * (d / 2 - 0.01));
        corner.material = mats.darkSteel;
        reg(corner);
      }
    }
  };

  const addRuggedCaseDetails = (
    host: Mesh,
    w: number,
    h: number,
    d: number,
    frontFace: '+x' | '-x' | '+z' | '-z',
    onPart?: (m: Mesh) => void
  ) => {
    const reg = (m: Mesh) => {
      m.parent = host;
      m.receiveShadows = true;
      if (host.metadata) m.metadata = { ...host.metadata };
      onPart?.(m);
    };
    // Recessed gasket lip + protruding molded upper lid rim
    const lip = MeshBuilder.CreateBox(`${host.name}_lip`, { width: w + 0.016, height: 0.018, depth: d + 0.016 }, scene);
    lip.position.set(0, h * 0.24, 0);
    lip.material = mats.rubberBlack;
    reg(lip);

    const lidCap = MeshBuilder.CreateBox(`${host.name}_cap`, { width: w + 0.01, height: h * 0.2, depth: d + 0.01 }, scene);
    lidCap.position.set(0, h * 0.41, 0);
    lidCap.material = host.material;
    reg(lidCap);

    // 4 rubber corner shock bumpers
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const pad = MeshBuilder.CreateBox(`${host.name}_bumper_${sx}_${sz}`, { width: 0.04, height: h + 0.012, depth: 0.04 }, scene);
        pad.position.set(sx * (w / 2 - 0.008), 0, sz * (d / 2 - 0.008));
        pad.material = mats.rubberBlack;
        reg(pad);
      }
    }

    // 2 brushed-steel front toggle clasps + molded carry handle on the facing side
    const alongX = frontFace === '+z' || frontFace === '-z';
    const sign = frontFace === '+x' || frontFace === '+z' ? 1 : -1;
    const faceDist = (alongX ? d : w) / 2 + 0.011;
    const span = (alongX ? w : d) * 0.28;
    for (const off of [-span, span]) {
      const clasp = MeshBuilder.CreateBox(
        `${host.name}_clasp_${off}`,
        { width: alongX ? 0.028 : 0.016, height: 0.055, depth: alongX ? 0.016 : 0.028 },
        scene
      );
      clasp.position.set(alongX ? off : sign * faceDist, h * 0.22, alongX ? sign * faceDist : off);
      clasp.material = mats.brushedSteel;
      reg(clasp);
    }

    const handleBar = MeshBuilder.CreateBox(
      `${host.name}_handle`,
      { width: alongX ? span * 1.15 : 0.026, height: 0.022, depth: alongX ? 0.026 : span * 1.15 },
      scene
    );
    handleBar.position.set(alongX ? 0 : sign * (faceDist + 0.014), -0.01, alongX ? sign * (faceDist + 0.014) : 0);
    handleBar.material = mats.rubberBlack;
    reg(handleBar);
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
  pcFront.material = mats.pcMeshGrille;
  addPcPart(pcFront, true);

  for (const fx of [-0.09, 0.09]) {
    for (const fz of [-0.18, 0.18]) {
      const foot = MeshBuilder.CreateCylinder(`pcFoot_${fx}_${fz}`, { height: 0.016, diameter: 0.036, tessellation: 12 }, scene);
      foot.position.set(fx, -0.004, fz);
      foot.material = mats.rubberBlack;
      addPcPart(foot, false);
    }
  }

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

  // --- MECHANICAL KEYBOARD, STITCHED DESK MAT, GAMING MOUSE & ENAMEL CAMP COFFEE MUG ---
  const deskPad = MeshBuilder.CreateBox('deskMousepad', { width: 0.78, height: 0.006, depth: 0.34 }, scene);
  deskPad.position.set(-0.22, 0.923, 0.28);
  deskPad.rotation.y = Math.PI / 2;
  deskPad.material = mats.deskMat;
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

  // Survivor Enamel Camp Mug ("IT FUEL") with rolled steel rim & dark coffee inside
  const coffeeMug = MeshBuilder.CreateCylinder('coffeeMug', { height: 0.096, diameter: 0.082, tessellation: 20 }, scene);
  coffeeMug.position.set(-0.31, 0.968, 0.78);
  coffeeMug.material = mats.campMugEnamel;
  addBenchPart(coffeeMug, false);

  const mugRim = MeshBuilder.CreateTorus('coffeeMugRim', { diameter: 0.082, thickness: 0.008, tessellation: 20 }, scene);
  mugRim.position.set(0, 0.047, 0);
  mugRim.material = mats.brushedSteel;
  mugRim.parent = coffeeMug;

  const mugCoffee = MeshBuilder.CreateCylinder('coffeeMugLiquid', { height: 0.004, diameter: 0.072, tessellation: 18 }, scene);
  mugCoffee.position.set(0, 0.036, 0);
  mugCoffee.material = mats.rubberBlack;
  mugCoffee.parent = coffeeMug;

  const mugHandle = MeshBuilder.CreateTorus('mugHandle', { diameter: 0.056, thickness: 0.011, tessellation: 14 }, scene);
  mugHandle.position.set(-0.31, 0.968, 0.822);
  mugHandle.rotation.z = Math.PI / 2;
  mugHandle.material = mats.campMugEnamel;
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
    { width: 0.62, height: 0.007, depth: 0.34 },
    scene
  );
  esdRepairMat.position.set(-0.24, 0.924, -0.88);
  esdRepairMat.rotation.y = Math.PI / 2;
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

  // Soldering Iron Station (dark steel enclosure + angled 350°C digital faceplate + coiled cradle & sponge)
  const solderBase = MeshBuilder.CreateBox('solderStationBase', { width: 0.125, height: 0.078, depth: 0.145 }, scene);
  solderBase.position.set(-0.22, 0.963, -1.07);
  solderBase.rotation.y = -0.15;
  solderBase.material = mats.darkSteel;
  addBenchPart(solderBase, false);

  const solderFace = MeshBuilder.CreatePlane('solderStationFacePlane', { width: 0.132, height: 0.068 }, scene);
  solderFace.position.set(-0.064, 0.002, 0);
  solderFace.rotation.y = Math.PI / 2;
  solderFace.material = mats.solderStationFace;
  solderFace.parent = solderBase;

  const solderKnob = MeshBuilder.CreateCylinder('solderTempKnob', { height: 0.018, diameter: 0.024, tessellation: 14 }, scene);
  solderKnob.position.set(-0.071, 0.0, 0.032);
  solderKnob.rotation.z = Math.PI / 2;
  solderKnob.material = mats.rubberBlack;
  solderKnob.parent = solderBase;

  const solderSponge = MeshBuilder.CreateBox('solderSponge', { width: 0.065, height: 0.012, depth: 0.065 }, scene);
  solderSponge.position.set(-0.32, 0.933, -1.08);
  solderSponge.rotation.y = -0.15;
  solderSponge.material = mats.yellowHazard;
  addBenchPart(solderSponge, false);

  const solderLed = MeshBuilder.CreateSphere('solderStationLed', { diameter: 0.01 }, scene);
  solderLed.position.set(-0.066, 0.022, -0.044);
  solderLed.material = mats.ledAmberEmissive;
  solderLed.parent = solderBase;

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
    { height: 0.16, diameterTop: 0.08, diameterBottom: 0.22, tessellation: 22, cap: Mesh.NO_CAP },
    scene
  );
  lampShade.position.set(-0.04, 1.4, 0.96);
  lampShade.rotation.z = 0.45;
  lampShade.material = mats.lampShadeEnamel;
  addBenchPart(lampShade, false);

  const deskShadeInner = MeshBuilder.CreateCylinder(
    'deskLampShadeInner',
    { height: 0.152, diameterTop: 0.074, diameterBottom: 0.212, tessellation: 22, cap: Mesh.NO_CAP, sideOrientation: Mesh.BACKSIDE },
    scene
  );
  deskShadeInner.material = shadeInnerMat;
  deskShadeInner.parent = lampShade;

  const deskBulb = MeshBuilder.CreateSphere('deskLampBulb', { diameter: 0.068, segments: 14 }, scene);
  deskBulb.position.set(0, -0.045, 0);
  deskBulb.material = mats.lampBulbEmissive;
  deskBulb.parent = lampShade;

  const deskCorona = MeshBuilder.CreatePlane('deskLampCorona', { size: 0.28 }, scene);
  deskCorona.position.set(0, -0.055, 0);
  deskCorona.billboardMode = Mesh.BILLBOARDMODE_ALL;
  deskCorona.material = bulbCoronaMat;
  deskCorona.isPickable = false;
  deskCorona.parent = lampShade;
  crispScreens.push(deskCorona);

  const deskLightCone = MeshBuilder.CreateCylinder(
    'deskLampVolCone',
    { height: 0.68, diameterTop: 0.2, diameterBottom: 0.78, tessellation: 24, cap: Mesh.NO_CAP },
    scene
  );
  deskLightCone.position.set(0, -0.41, 0);
  deskLightCone.material = deskConeMat;
  deskLightCone.isPickable = false;
  deskLightCone.parent = lampShade;
  crispScreens.push(deskLightCone);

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

  // Under-bench: Perforated Spare Tower PC Case, Red Hardware Parts Organizer, & Retail GPU/Motherboard Boxes
  const spareTower = MeshBuilder.CreateBox('underSparePcTower', { width: 0.24, height: 0.45, depth: 0.48 }, scene);
  spareTower.position.set(0.04, 0.52, -0.78);
  spareTower.rotation.y = 0.08;
  spareTower.material = mats.darkSteel;
  addBenchPart(spareTower);

  // Perforated honeycomb airflow side vent + front I/O panel & power LED on spare PC tower
  const spareVent = MeshBuilder.CreatePlane('underSparePcVent', { width: 0.36, height: 0.34 }, scene);
  spareVent.position.set(-0.123, -0.01, -0.02);
  spareVent.rotation.y = Math.PI / 2;
  spareVent.material = mats.pcMeshGrille;
  spareVent.parent = spareTower;

  const spareFrontMesh = MeshBuilder.CreatePlane('underSparePcFrontMesh', { width: 0.2, height: 0.36 }, scene);
  spareFrontMesh.position.set(0, -0.02, -0.243);
  spareFrontMesh.material = mats.pcMeshGrille;
  spareFrontMesh.parent = spareTower;

  const spareIoStrip = MeshBuilder.CreateBox('underSparePcIo', { width: 0.21, height: 0.042, depth: 0.016 }, scene);
  spareIoStrip.position.set(0, 0.19, -0.241);
  spareIoStrip.material = mats.rubberBlack;
  spareIoStrip.parent = spareTower;

  const sparePwrBtn = MeshBuilder.CreateCylinder('underSparePcPwr', { height: 0.012, diameter: 0.018, tessellation: 12 }, scene);
  sparePwrBtn.position.set(-0.06, 0.19, -0.251);
  sparePwrBtn.rotation.x = Math.PI / 2;
  sparePwrBtn.material = mats.brushedSteel;
  sparePwrBtn.parent = spareTower;

  for (const fx of [-0.085, 0.085]) {
    for (const fz of [-0.18, 0.18]) {
      const f = MeshBuilder.CreateCylinder(`underSpareFoot_${fx}_${fz}`, { height: 0.02, diameter: 0.036, tessellation: 10 }, scene);
      f.position.set(fx, -0.232, fz);
      f.material = mats.rubberBlack;
      f.parent = spareTower;
    }
  }

  const partsOrganizer = MeshBuilder.CreateBox('underPartsOrganizer', { width: 0.34, height: 0.26, depth: 0.44 }, scene);
  partsOrganizer.position.set(0.0, 0.415, -0.14);
  partsOrganizer.material = mats.redToolbox;
  addBenchPart(partsOrganizer);
  addRuggedCaseDetails(partsOrganizer, 0.34, 0.26, 0.44, '-x');

  const gpuCartonBox = MeshBuilder.CreateBox('underGpuBox', { width: 0.36, height: 0.14, depth: 0.48 }, scene);
  gpuCartonBox.position.set(0.02, 0.355, 0.54);
  gpuCartonBox.rotation.y = -0.12;
  gpuCartonBox.material = mats.hardwareBoxGpu;
  addBenchPart(gpuCartonBox);

  const moboCartonBox = MeshBuilder.CreateBox('underMoboBox', { width: 0.34, height: 0.12, depth: 0.42 }, scene);
  moboCartonBox.position.set(0.04, 0.485, 0.56);
  moboCartonBox.rotation.y = 0.1;
  moboCartonBox.material = mats.hardwareBoxMobo;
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

  // Coiled Cat6 LAN & Yellow Power Cables hung from steel peg hooks with Velcro straps & dangling RJ45 tails
  const addPegCableCoil = (
    name: string,
    y: number,
    z: number,
    diam: number,
    thick: number,
    mat: typeof mats.cat6Blue
  ) => {
    const hook = MeshBuilder.CreateCylinder(`${name}_hook`, { height: 0.075, diameter: 0.01, tessellation: 10 }, scene);
    hook.position.set(0.42, y + diam * 0.47, z);
    hook.rotation.z = Math.PI / 2;
    hook.material = mats.brushedSteel;
    addBenchPart(hook, false);

    for (const off of [-0.01, 0.01]) {
      const loop = MeshBuilder.CreateTorus(
        `${name}_loop_${off}`,
        { diameter: diam, thickness: thick, tessellation: 22 },
        scene
      );
      loop.position.set(0.41 + off, y, z);
      loop.rotation.z = Math.PI / 2;
      loop.material = mat;
      addBenchPart(loop, false);
    }

    const strap = MeshBuilder.CreateBox(`${name}_strap`, { width: 0.042, height: 0.026, depth: 0.048 }, scene);
    strap.position.set(0.41, y + diam * 0.46, z);
    strap.material = mats.rubberBlack;
    addBenchPart(strap, false);

    const tail = MeshBuilder.CreateTube(
      `${name}_tail`,
      {
        path: [
          new Vector3(0.405, y - diam * 0.42, z + 0.03),
          new Vector3(0.398, y - diam * 0.68, z + 0.045),
          new Vector3(0.402, y - diam * 0.92, z + 0.028),
        ],
        radius: thick * 0.45,
        tessellation: 8,
      },
      scene
    );
    tail.material = mat;
    addBenchPart(tail, false);

    const plug = MeshBuilder.CreateBox(`${name}_rj45`, { width: 0.016, height: 0.028, depth: 0.018 }, scene);
    plug.position.set(0.402, y - diam * 0.98, z + 0.028);
    plug.material = mats.brushedSteel;
    addBenchPart(plug, false);
  };

  addPegCableCoil('pegCat6CoilBlue', 1.78, 1.07, 0.21, 0.018, mats.cat6Blue);
  addPegCableCoil('pegCat6CoilYellow', 1.54, -0.88, 0.17, 0.015, mats.yellowHazard);

  // Hanging Dev / Gaming Headset on Peg Hook (arched C-headband, padded earcups & boom mic!)
  const hsHook = MeshBuilder.CreateCylinder('pegHeadsetHook', { height: 0.09, diameter: 0.012, tessellation: 10 }, scene);
  hsHook.position.set(0.41, 2.31, 1.08);
  hsHook.rotation.z = Math.PI / 2;
  hsHook.material = mats.brushedSteel;
  addBenchPart(hsHook, false);

  const archPts: Vector3[] = [];
  for (let s = 0; s <= 12; s++) {
    const a = -0.15 + (s / 12) * (Math.PI + 0.3);
    archPts.push(new Vector3(0.39, 2.2 + Math.sin(a) * 0.105, 1.08 + Math.cos(a) * 0.095));
  }
  const headsetBand = MeshBuilder.CreateTube(
    'pegHeadsetBand',
    { path: archPts, radius: 0.014, tessellation: 12 },
    scene
  );
  headsetBand.material = mats.rubberBlack;
  addBenchPart(headsetBand, false);

  for (const ez of [0.995, 1.165]) {
    const cup = MeshBuilder.CreateCylinder(`pegHeadsetCup_${ez}`, { height: 0.044, diameter: 0.092, tessellation: 18 }, scene);
    cup.position.set(0.39, 2.155, ez);
    cup.rotation.x = Math.PI / 2;
    cup.material = mats.darkSteel;
    addBenchPart(cup, false);

    const cushion = MeshBuilder.CreateTorus(`pegHeadsetPad_${ez}`, { diameter: 0.082, thickness: 0.02, tessellation: 18 }, scene);
    cushion.position.set(0.39, 2.155, ez + (ez < 1.08 ? 0.022 : -0.022));
    cushion.rotation.x = Math.PI / 2;
    cushion.material = mats.rubberBlack;
    addBenchPart(cushion, false);
  }

  const boomMic = MeshBuilder.CreateTube(
    'pegHeadsetMic',
    {
      path: [
        new Vector3(0.38, 2.14, 1.165),
        new Vector3(0.34, 2.1, 1.14),
        new Vector3(0.33, 2.09, 1.09),
      ],
      radius: 0.005,
      tessellation: 8,
    },
    scene
  );
  boomMic.material = mats.darkSteel;
  addBenchPart(boomMic, false);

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

  // 3E. Rackmount UPS Battery Backup (Bottom Shelf Left — with perforated intake vents + LCD)
  const upsChassis = MeshBuilder.CreateBox('rackUpsChassis', { width: 0.58, height: 0.34, depth: 0.54 }, scene);
  upsChassis.position.set(0, 0.36, -0.18);
  upsChassis.material = mats.rubberBlack;
  addRackPart(upsChassis);

  const upsVent = MeshBuilder.CreatePlane('rackUpsVent', { width: 0.46, height: 0.1 }, scene);
  upsVent.position.set(0.293, 0.26, -0.18);
  upsVent.rotation.y = -Math.PI / 2;
  upsVent.material = mats.pcMeshGrille;
  addRackPart(upsVent, false);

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

  // 4-Bay NAS Storage Unit (distinct drive sleds, eject latches & bezel) + Wi-Fi AP on Shelf y = 0.62
  const nasBox = MeshBuilder.CreateBox('rackNasBox', { width: 0.42, height: 0.28, depth: 0.36 }, scene);
  nasBox.position.set(0.06, 0.78, -0.22);
  nasBox.material = mats.darkSteel;
  addRackPart(nasBox);

  const nasBezel = MeshBuilder.CreateBox('nasFrontBezel', { width: 0.018, height: 0.265, depth: 0.345 }, scene);
  nasBezel.position.set(0.272, 0.78, -0.22);
  nasBezel.material = mats.rubberBlack;
  addRackPart(nasBezel, false);

  for (let bay = 0; bay < 4; bay++) {
    const bz = -0.325 + bay * 0.068;
    const sled = MeshBuilder.CreateBox(`nasDriveSled_${bay}`, { width: 0.016, height: 0.21, depth: 0.056 }, scene);
    sled.position.set(0.281, 0.77, bz);
    sled.material = mats.darkSteel;
    addRackPart(sled, false);

    const latch = MeshBuilder.CreateBox(`nasSledLatch_${bay}`, { width: 0.012, height: 0.022, depth: 0.044 }, scene);
    latch.position.set(0.291, 0.7, bz);
    latch.material = mats.brushedSteel;
    addRackPart(latch, false);

    const bayLed = MeshBuilder.CreateSphere(`nasBayLed_${bay}`, { diameter: 0.013 }, scene);
    bayLed.position.set(0.292, 0.855, bz);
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
    const ant = MeshBuilder.CreateCylinder(`rackApAnt_${az}`, { height: 0.22, diameter: 0.012, tessellation: 10 }, scene);
    ant.position.set(0.0, 0.79, az);
    ant.rotation.z = 0.14;
    ant.material = mats.darkSteel;
    addRackPart(ant, false);
  }

  // NATO-Style Red Fuel Jerrycan on bottom rack shelf beside UPS (beveled shoulder + 3-bar welded handle + angled spout)
  const jerryRed = MeshBuilder.CreateBox('jerrycanRed', { width: 0.21, height: 0.36, depth: 0.31 }, scene);
  jerryRed.position.set(0.02, 0.36, 0.28);
  jerryRed.rotation.y = 0.08;
  jerryRed.material = mats.redToolbox;
  addRackPart(jerryRed);

  const jerryShoulder = MeshBuilder.CreateBox('jerryShoulder', { width: 0.175, height: 0.045, depth: 0.265 }, scene);
  jerryShoulder.position.set(0, 0.195, 0);
  jerryShoulder.material = mats.redToolbox;
  jerryShoulder.parent = jerryRed;

  // 3-bar welded tubular top carry handle
  for (const hx of [-0.055, 0, 0.055]) {
    const grip = MeshBuilder.CreateCylinder(`jerryGrip_${hx}`, { height: 0.19, diameter: 0.018, tessellation: 10 }, scene);
    grip.position.set(hx, 0.258, -0.02);
    grip.rotation.x = Math.PI / 2;
    grip.material = mats.redToolbox;
    grip.parent = jerryRed;
  }
  for (const hz of [-0.11, 0.07]) {
    const riser = MeshBuilder.CreateBox(`jerryRiser_${hz}`, { width: 0.13, height: 0.055, depth: 0.022 }, scene);
    riser.position.set(0, 0.23, hz);
    riser.material = mats.redToolbox;
    riser.parent = jerryRed;
  }

  const jerryNeck = MeshBuilder.CreateCylinder('jerryNeck', { height: 0.065, diameter: 0.042, tessellation: 12 }, scene);
  jerryNeck.position.set(0, 0.228, 0.105);
  jerryNeck.rotation.x = 0.32;
  jerryNeck.material = mats.redToolbox;
  jerryNeck.parent = jerryRed;

  const jerryCap = MeshBuilder.CreateCylinder('jerryCap', { height: 0.032, diameter: 0.054, tessellation: 14 }, scene);
  jerryCap.position.set(0, 0.262, 0.118);
  jerryCap.rotation.x = 0.32;
  jerryCap.material = mats.brushedSteel;
  jerryCap.parent = jerryRed;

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

  // Yellow Rugged IT Field Diagnostic Pelican-Style Case (latches, lid rim, bumpers & handle)
  const fieldDiagCase = MeshBuilder.CreateBox('itFieldDiagCase', { width: 0.32, height: 0.15, depth: 0.44 }, scene);
  fieldDiagCase.position.set(0.02, 0.705, -0.06);
  fieldDiagCase.rotation.y = 0.06;
  fieldDiagCase.material = mats.yellowHazard;
  addHwBenchPart(fieldDiagCase);
  addRuggedCaseDetails(fieldDiagCase, 0.32, 0.15, 0.44, '+x');

  // Spool of Blue Cat6 LAN Cable (realistic stacked coil rings)
  for (let coil = 0; coil < 2; coil++) {
    const cat6Spool = MeshBuilder.CreateTorus(
      `benchCat6Spool_${coil}`,
      { diameter: 0.28 - coil * 0.03, thickness: 0.034, tessellation: 22 },
      scene
    );
    cat6Spool.position.set(0.04, 0.648 + coil * 0.028, 0.48);
    cat6Spool.material = mats.cat6Blue;
    addHwBenchPart(cat6Spool, false);
  }

  // Kotak P3K Medkit tucked on lower shelf (overhanging lid, metal clasps, arched carry handle & raised cross)
  const medkit = MeshBuilder.CreateBox('medkitBox', { width: 0.27, height: 0.21, depth: 0.35 }, scene);
  medkit.position.set(0.04, 0.305, -0.32);
  medkit.rotation.y = 0.1;
  medkit.material = mats.medkitWhite;
  addHwBenchPart(medkit);
  addRuggedCaseDetails(medkit, 0.27, 0.21, 0.35, '+x');

  const medHandle = MeshBuilder.CreateTorus('medkitTopHandle', { diameter: 0.12, thickness: 0.016, tessellation: 14 }, scene);
  medHandle.position.set(0, 0.115, 0);
  medHandle.rotation.z = Math.PI / 2;
  medHandle.scaling.x = 0.62;
  medHandle.material = mats.brushedSteel;
  medHandle.parent = medkit;

  const crossH = MeshBuilder.CreateBox('medkitCrossH', { width: 0.012, height: 0.034, depth: 0.11 }, scene);
  crossH.position.set(0.141, 0.0, 0);
  crossH.material = mats.medkitCross;
  crossH.parent = medkit;

  const crossV = MeshBuilder.CreateBox('medkitCrossV', { width: 0.012, height: 0.11, depth: 0.034 }, scene);
  crossV.position.set(0.141, 0.0, 0);
  crossV.material = mats.medkitCross;
  crossV.parent = medkit;

  // Rugged Olive Spare Hardware Military Case on lower shelf right
  const hwCrate = MeshBuilder.CreateBox('hwSpareCrate', { width: 0.35, height: 0.25, depth: 0.47 }, scene);
  hwCrate.position.set(0.02, 0.325, 0.34);
  hwCrate.material = mats.oliveMetal;
  addHwBenchPart(hwCrate);
  addRuggedCaseDetails(hwCrate, 0.35, 0.25, 0.47, '+x');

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

  const radioCrateBottom = MeshBuilder.CreateBox('radioCrateBottom', { width: 1.12, height: 0.72, depth: 0.68 }, scene);
  radioCrateBottom.position.set(0.04, 0.36, 0);
  radioCrateBottom.material = mats.woodCrate;
  addRadioPart(radioCrateBottom);
  addWoodenCrateTrim(radioCrateBottom, 1.12, 0.72, 0.68);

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

  // 12V Car Battery (with 6 cell filler caps & dual terminals) + Finned DC-AC Inverter beside crates
  const battery = MeshBuilder.CreateBox('carBattery', { width: 0.34, height: 0.24, depth: 0.22 }, scene);
  battery.position.set(-0.74, 0.12, -0.04);
  battery.rotation.y = 0.22;
  battery.material = mats.rubberBlack;
  addRadioPart(battery);

  for (let cap = 0; cap < 6; cap++) {
    const c = MeshBuilder.CreateCylinder(`batCellCap_${cap}`, { height: 0.016, diameter: 0.028, tessellation: 10 }, scene);
    c.position.set(-0.11 + cap * 0.044, 0.126, 0.02);
    c.material = mats.darkSteel;
    c.parent = battery;
  }

  const batTermPos = MeshBuilder.CreateCylinder('batPos', { height: 0.042, diameter: 0.028, tessellation: 12 }, scene);
  batTermPos.position.set(-0.11, 0.14, -0.065);
  batTermPos.material = mats.redToolbox;
  batTermPos.parent = battery;

  const batTermNeg = MeshBuilder.CreateCylinder('batNeg', { height: 0.042, diameter: 0.028, tessellation: 12 }, scene);
  batTermNeg.position.set(0.11, 0.14, -0.065);
  batTermNeg.material = mats.brushedSteel;
  batTermNeg.parent = battery;

  const inverterBox = MeshBuilder.CreateBox('powerInverterBox', { width: 0.22, height: 0.095, depth: 0.16 }, scene);
  inverterBox.position.set(-0.72, 0.295, -0.02);
  inverterBox.rotation.y = 0.22;
  inverterBox.material = mats.redToolbox;
  addRadioPart(inverterBox, false);

  const inverterFront = MeshBuilder.CreateBox('powerInverterFront', { width: 0.205, height: 0.082, depth: 0.014 }, scene);
  inverterFront.position.set(0, 0, -0.082);
  inverterFront.material = mats.darkSteel;
  inverterFront.parent = inverterBox;

  // =========================================================================
  // 5. AMBIENT SURVIVAL & BUNKER NETWORKING PROPS
  // =========================================================================
  // Open-Frame Industrial Portable Fuel Generator (Rear-Left Corner x = -2.45, z = -2.45)
  const genRoot = new TransformNode('generatorRoot', scene);
  genRoot.parent = root;
  genRoot.position.set(-2.45, 0, -2.45);
  genRoot.rotation.y = 0.38;

  // Welded tubular steel roll-cage frame (4 uprights + 4 top rails + 4 bottom skids)
  const cageW = 0.84;
  const cageH = 0.56;
  const cageD = 0.56;
  const cageY0 = 0.1;
  for (const gx of [-cageW / 2, cageW / 2]) {
    for (const gz of [-cageD / 2, cageD / 2]) {
      const post = MeshBuilder.CreateCylinder(
        `genCagePost_${gx}_${gz}`,
        { height: cageH, diameter: 0.032, tessellation: 12 },
        scene
      );
      post.position.set(gx, cageY0 + cageH / 2, gz);
      post.material = mats.darkSteel;
      post.parent = genRoot;
      cast(post);
    }
  }
  for (const gy of [cageY0, cageY0 + cageH]) {
    for (const gz of [-cageD / 2, cageD / 2]) {
      const railX = MeshBuilder.CreateCylinder(
        `genCageRX_${gy}_${gz}`,
        { height: cageW + 0.03, diameter: 0.032, tessellation: 12 },
        scene
      );
      railX.position.set(0, gy, gz);
      railX.rotation.z = Math.PI / 2;
      railX.material = mats.darkSteel;
      railX.parent = genRoot;
    }
    for (const gx of [-cageW / 2, cageW / 2]) {
      const railZ = MeshBuilder.CreateCylinder(
        `genCageRZ_${gy}_${gx}`,
        { height: cageD + 0.03, diameter: 0.032, tessellation: 12 },
        scene
      );
      railZ.position.set(gx, gy, 0);
      railZ.rotation.x = Math.PI / 2;
      railZ.material = mats.darkSteel;
      railZ.parent = genRoot;
    }
  }

  // Rear rubber transport wheels + brushed steel hubs, front anti-vibration feet
  for (const wz of [-cageD / 2 - 0.04, cageD / 2 + 0.04]) {
    const wheel = MeshBuilder.CreateCylinder(
      `genWheel_${wz}`,
      { height: 0.068, diameter: 0.22, tessellation: 20 },
      scene
    );
    wheel.position.set(-cageW * 0.34, 0.11, wz);
    wheel.rotation.x = Math.PI / 2;
    wheel.material = mats.rubberBlack;
    wheel.parent = genRoot;
    cast(wheel);

    const hub = MeshBuilder.CreateCylinder(
      `genHub_${wz}`,
      { height: 0.074, diameter: 0.1, tessellation: 16 },
      scene
    );
    hub.position.set(-cageW * 0.34, 0.11, wz);
    hub.rotation.x = Math.PI / 2;
    hub.material = mats.brushedSteel;
    hub.parent = genRoot;
  }
  for (const fz of [-cageD / 2 + 0.04, cageD / 2 - 0.04]) {
    const foot = MeshBuilder.CreateCylinder(`genFoot_${fz}`, { height: 0.1, diameter: 0.065, tessellation: 12 }, scene);
    foot.position.set(cageW * 0.36, 0.05, fz);
    foot.material = mats.rubberBlack;
    foot.parent = genRoot;
  }

  // Engine core (animated vibration target — all mechanical sub-parts vibrate with it inside the cage!)
  const generatorBody = MeshBuilder.CreateBox('generatorBody', { width: 0.34, height: 0.26, depth: 0.32 }, scene);
  generatorBody.position.set(-0.08, 0.27, 0.02);
  generatorBody.material = mats.darkSteel;
  generatorBody.parent = genRoot;
  cast(generatorBody);

  // Stacked aluminum cylinder cooling fins
  for (let fin = 0; fin < 5; fin++) {
    const finPlate = MeshBuilder.CreateBox(`genFin_${fin}`, { width: 0.2, height: 0.016, depth: 0.22 }, scene);
    finPlate.position.set(-0.06, 0.14 + fin * 0.028, 0.0);
    finPlate.material = mats.brushedSteel;
    finPlate.parent = generatorBody;
  }

  // Cylindrical copper-wound alternator drum + brushed steel end bell
  const genAlternator = MeshBuilder.CreateCylinder('genAlternator', { height: 0.3, diameter: 0.24, tessellation: 20 }, scene);
  genAlternator.position.set(0.24, -0.02, 0);
  genAlternator.rotation.z = Math.PI / 2;
  genAlternator.material = mats.brushedSteel;
  genAlternator.parent = generatorBody;
  cast(genAlternator);

  // Perforated rusted exhaust muffler + bent tailpipe
  const genMuffler = MeshBuilder.CreateCylinder('genMuffler', { height: 0.26, diameter: 0.14, tessellation: 16 }, scene);
  genMuffler.position.set(-0.14, 0.1, -0.18);
  genMuffler.rotation.z = Math.PI / 2;
  genMuffler.material = mats.corrugatedRust;
  genMuffler.parent = generatorBody;

  // Black recoil pull-start shroud + starter cord T-grip
  const genRecoil = MeshBuilder.CreateCylinder('genRecoil', { height: 0.06, diameter: 0.2, tessellation: 18 }, scene);
  genRecoil.position.set(-0.1, -0.01, 0.18);
  genRecoil.rotation.x = Math.PI / 2;
  genRecoil.material = mats.rubberBlack;
  genRecoil.parent = generatorBody;

  const genGrip = MeshBuilder.CreateCylinder('genPullGrip', { height: 0.09, diameter: 0.022, tessellation: 10 }, scene);
  genGrip.position.set(-0.1, 0.06, 0.23);
  genGrip.rotation.z = Math.PI / 2;
  genGrip.material = mats.redToolbox;
  genGrip.parent = generatorBody;

  // Sculpted overhead yellow hazard fuel tank + raised filler cap
  const genFuelTank = MeshBuilder.CreateBox('genFuelTank', { width: 0.68, height: 0.135, depth: 0.44 }, scene);
  genFuelTank.position.set(0.05, 0.3, -0.02);
  genFuelTank.material = mats.yellowHazard;
  genFuelTank.parent = generatorBody;
  cast(genFuelTank);

  const genFuelCap = MeshBuilder.CreateCylinder('genFuelCap', { height: 0.036, diameter: 0.078, tessellation: 16 }, scene);
  genFuelCap.position.set(-0.14, 0.382, 0.04);
  genFuelCap.material = mats.rubberBlack;
  genFuelCap.parent = generatorBody;

  // Front Control Panel (AC outlets, breaker toggle, analog voltmeter & running green LED)
  const genPanel = MeshBuilder.CreateBox('genControlPanel', { width: 0.03, height: 0.28, depth: 0.44 }, scene);
  genPanel.position.set(cageW / 2 - 0.01, 0.34, 0);
  genPanel.material = mats.rubberBlack;
  genPanel.parent = genRoot;

  for (const sz of [-0.11, 0.02]) {
    const socket = MeshBuilder.CreateCylinder(`genAcSocket_${sz}`, { height: 0.024, diameter: 0.068, tessellation: 14 }, scene);
    socket.position.set(cageW / 2 + 0.008, 0.31, sz);
    socket.rotation.z = Math.PI / 2;
    socket.material = mats.darkSteel;
    socket.parent = genRoot;
  }
  const genBreaker = MeshBuilder.CreateBox('genBreakerBtn', { width: 0.02, height: 0.045, depth: 0.036 }, scene);
  genBreaker.position.set(cageW / 2 + 0.01, 0.41, 0.14);
  genBreaker.material = mats.redToolbox;
  genBreaker.parent = genRoot;

  const genRunLed = MeshBuilder.CreateSphere('genRunLed', { diameter: 0.018 }, scene);
  genRunLed.position.set(cageW / 2 + 0.012, 0.42, -0.15);
  genRunLed.material = mats.ledGreenEmissive;
  genRunLed.parent = genRoot;

  // Heavy Oil Drum with rolled steel chime ribs (Rear-Right Corner x = +2.65, z = -2.45)
  const oilDrum = MeshBuilder.CreateCylinder('interiorOilDrum', { height: 0.92, diameter: 0.58, tessellation: 24 }, scene);
  oilDrum.position.set(2.65, 0.46, -2.45);
  oilDrum.material = mats.corrugatedRust;
  oilDrum.parent = root;
  cast(oilDrum);
  for (const ry of [-0.44, -0.16, 0.16, 0.44]) {
    const rib = MeshBuilder.CreateTorus(`oilDrumRib_${ry}`, { diameter: 0.59, thickness: 0.022, tessellation: 24 }, scene);
    rib.position.set(0, ry, 0);
    rib.material = mats.darkSteel;
    rib.parent = oilDrum;
  }

  // Leaning Shovel near back door
  const shovelShaft = MeshBuilder.CreateCylinder('shovelShaft', { height: 1.35, diameter: 0.036, tessellation: 12 }, scene);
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

  // Framed wooden shipping crate + rugged olive military footlocker beneath Front Window Left edge
  const frontCrateL = MeshBuilder.CreateBox('frontCrateL', { width: 0.68, height: 0.5, depth: 0.58 }, scene);
  frontCrateL.position.set(-2.35, 0.25, 2.65);
  frontCrateL.rotation.y = 0.16;
  frontCrateL.material = mats.woodCrate;
  frontCrateL.parent = root;
  cast(frontCrateL);
  addWoodenCrateTrim(frontCrateL, 0.68, 0.5, 0.58);

  const frontCrateS = MeshBuilder.CreateBox('frontCrateSmall', { width: 0.44, height: 0.34, depth: 0.42 }, scene);
  frontCrateS.position.set(-1.62, 0.17, 2.74);
  frontCrateS.rotation.y = -0.22;
  frontCrateS.material = mats.oliveMetal;
  frontCrateS.parent = root;
  cast(frontCrateS);
  addRuggedCaseDetails(frontCrateS, 0.44, 0.34, 0.42, '-z');

  // Black Generator Power Cable lying flush against wooden floorboards (pinned with gaffer tape strips)
  const powerCable = MeshBuilder.CreateTube(
    'floorPowerCable',
    {
      path: [
        new Vector3(-2.05, 0.011, -2.18),
        new Vector3(-1.35, 0.011, -1.78),
        new Vector3(-0.1, 0.011, -1.42),
        new Vector3(1.55, 0.011, -0.85),
        new Vector3(2.65, 0.011, 0.12),
      ],
      radius: 0.011,
      tessellation: 10,
    },
    scene
  );
  powerCable.material = mats.rubberBlack;
  powerCable.parent = root;

  // Slim Cat6 Ethernet Trunk Cable taped flush to the floor from Server Rack -> Dev Workstation -> Uplink Router
  const lanTrunkCable = MeshBuilder.CreateTube(
    'floorCat6Trunk',
    {
      path: [
        new Vector3(-2.82, 0.008, 0.32),
        new Vector3(-1.65, 0.008, 0.42),
        new Vector3(-0.15, 0.008, 0.52),
        new Vector3(1.45, 0.008, 0.54),
        new Vector3(2.62, 0.008, 0.5),
      ],
      radius: 0.0075,
      tessellation: 10,
    },
    scene
  );
  lanTrunkCable.material = mats.cat6Blue;
  lanTrunkCable.parent = root;

  const lanUplinkBranch = MeshBuilder.CreateTube(
    'floorCat6UplinkBranch',
    {
      path: [
        new Vector3(1.45, 0.008, 0.54),
        new Vector3(1.98, 0.008, 1.32),
        new Vector3(2.38, 0.008, 2.02),
      ],
      radius: 0.007,
      tessellation: 10,
    },
    scene
  );
  lanUplinkBranch.material = mats.cat6Blue;
  lanUplinkBranch.parent = root;

  // Matte black gaffer-tape floor strips securing the Cat6 & generator cables cleanly against the planks
  const tapeStrips: Array<[number, number, number]> = [
    [-1.4, 0.44, 0.08],
    [0.2, 0.52, -0.05],
    [1.82, 1.05, 0.85],
    [-0.55, -1.55, -0.28],
  ];
  tapeStrips.forEach(([tx, tz, rotY], idx) => {
    const tape = MeshBuilder.CreateBox(`floorCableTape_${idx}`, { width: 0.065, height: 0.005, depth: 0.22 }, scene);
    tape.position.set(tx, 0.011, tz);
    tape.rotation.y = rotY;
    tape.material = mats.rubberBlack;
    tape.receiveShadows = true;
    tape.parent = root;
  });

  // =========================================================================
  // 6. SWAYING HANGING CAGED TUNGSTEN BULB (Ceiling Center x=0, z=+0.35)
  // =========================================================================
  const hangingLampPivot = new TransformNode('hangingLampPivot', scene);
  hangingLampPivot.parent = root;
  hangingLampPivot.position.set(0, 3.16, 0.35);

  const lampCord = MeshBuilder.CreateCylinder('hangingLampCord', { height: 0.66, diameter: 0.016, tessellation: 12 }, scene);
  lampCord.position.set(0, -0.33, 0);
  lampCord.material = mats.rubberBlack;
  lampCord.parent = hangingLampPivot;

  // Brass E27 lamp socket collar above open hollow enamel reflector hood
  const lampSocket = MeshBuilder.CreateCylinder('hangingLampSocket', { height: 0.07, diameter: 0.058, tessellation: 16 }, scene);
  lampSocket.position.set(0, -0.68, 0);
  lampSocket.material = mats.copperAccent;
  lampSocket.parent = hangingLampPivot;

  const lampHood = MeshBuilder.CreateCylinder(
    'hangingLampHood',
    { height: 0.145, diameterTop: 0.088, diameterBottom: 0.38, tessellation: 28, cap: Mesh.NO_CAP },
    scene
  );
  lampHood.position.set(0, -0.75, 0);
  lampHood.material = mats.darkSteel;
  lampHood.parent = hangingLampPivot;

  // Warm illuminated inner enamel reflector lining (avoids harsh solid flat white cylinder bottom cap)
  const lampHoodInner = MeshBuilder.CreateCylinder(
    'hangingLampHoodInner',
    { height: 0.138, diameterTop: 0.082, diameterBottom: 0.368, tessellation: 28, cap: Mesh.NO_CAP, sideOrientation: Mesh.BACKSIDE },
    scene
  );
  lampHoodInner.position.set(0, -0.752, 0);
  lampHoodInner.material = shadeInnerMat;
  lampHoodInner.parent = hangingLampPivot;

  const hoodRim = MeshBuilder.CreateTorus('hangingLampHoodRim', { diameter: 0.376, thickness: 0.012, tessellation: 28 }, scene);
  hoodRim.position.set(0, -0.82, 0);
  hoodRim.material = mats.darkSteel;
  hoodRim.parent = hangingLampPivot;

  // Elongated Edison glass bulb + glowing HDR tungsten filament core
  const lampBulb = MeshBuilder.CreateSphere('hangingLampBulb', { diameterX: 0.092, diameterY: 0.125, diameterZ: 0.092, segments: 18 }, scene);
  lampBulb.position.set(0, -0.815, 0);
  lampBulb.material = mats.lampBulbEmissive;
  lampBulb.parent = hangingLampPivot;

  // Soft additive warm incandescent corona halo right around the bulb (radiates clearly in High & Low modes!)
  const lampCorona = MeshBuilder.CreatePlane('hangingLampCorona', { size: 0.62 }, scene);
  lampCorona.position.set(0, -0.82, 0);
  lampCorona.billboardMode = Mesh.BILLBOARDMODE_ALL;
  lampCorona.material = bulbCoronaMat;
  lampCorona.isPickable = false;
  lampCorona.parent = hangingLampPivot;
  crispScreens.push(lampCorona);

  // Protective industrial wire guard cage (horizontal ring + 4 arched ribs)
  const cageRing = MeshBuilder.CreateTorus('lampCageRing', { diameter: 0.175, thickness: 0.008, tessellation: 20 }, scene);
  cageRing.position.set(0, -0.835, 0);
  cageRing.material = mats.darkSteel;
  cageRing.parent = hangingLampPivot;

  for (let r = 0; r < 4; r++) {
    const a = (r / 4) * Math.PI;
    const ribPts: Vector3[] = [];
    for (let s = 0; s <= 10; s++) {
      const th = (s / 10) * Math.PI;
      const rad = 0.088;
      const rx = Math.cos(a) * Math.cos(th) * rad;
      const rz = Math.sin(a) * Math.cos(th) * rad;
      const ry = -0.78 - Math.sin(th) * 0.125;
      ribPts.push(new Vector3(rx, ry, rz));
    }
    const rib = MeshBuilder.CreateTube(`lampCageRib_${r}`, { path: ribPts, radius: 0.004, tessellation: 6 }, scene);
    rib.material = mats.darkSteel;
    rib.parent = hangingLampPivot;
  }

  // Soft volumetric dusty tungsten light cone pouring downward & swaying in sync with the hanging lamp!
  const hangingLightCone = MeshBuilder.CreateCylinder(
    'hangingLampVolCone',
    { height: 2.15, diameterTop: 0.36, diameterBottom: 2.55, tessellation: 32, cap: Mesh.NO_CAP },
    scene
  );
  hangingLightCone.position.set(0, -1.89, 0);
  hangingLightCone.material = hangingConeMat;
  hangingLightCone.isPickable = false;
  hangingLightCone.parent = hangingLampPivot;
  crispScreens.push(hangingLightCone);

  // Soft ambient contact shadows grounding heavy floor props (desk, server rack, bench, generator, crates)
  const contactTex = new DynamicTexture('indoorContactShadowTex', 64, scene, false);
  const csCtx = contactTex.getContext() as CanvasRenderingContext2D;
  const csGrad = csCtx.createRadialGradient(32, 32, 4, 32, 32, 30);
  csGrad.addColorStop(0, 'rgba(6, 5, 4, 0.72)');
  csGrad.addColorStop(0.55, 'rgba(6, 5, 4, 0.34)');
  csGrad.addColorStop(1, 'rgba(6, 5, 4, 0)');
  csCtx.fillStyle = csGrad;
  csCtx.fillRect(0, 0, 64, 64);
  contactTex.update();
  contactTex.hasAlpha = true;

  const contactMat = new StandardMaterial('indoorContactShadowMat', scene);
  contactMat.diffuseTexture = contactTex;
  contactMat.opacityTexture = contactTex;
  contactMat.disableLighting = true;
  contactMat.specularColor = Color3.Black();
  disposables.push(contactTex, contactMat);

  const contactSpots: Array<[string, number, number, number, number]> = [
    ['csWorkbench', 2.95, 0.55, 1.45, 2.75],
    ['csServerRack', -3.14, 0.08, 1.05, 1.35],
    ['csStorageBench', -3.18, 1.92, 0.92, 1.78],
    ['csRadioDesk', 2.68, 2.32, 1.25, 1.15],
    ['csGenerator', -2.45, -2.45, 1.18, 0.95],
    ['csFrontCrates', -2.02, 2.68, 1.45, 0.92],
  ];
  contactSpots.forEach(([name, cx, cz, w, d]) => {
    const disc = MeshBuilder.CreateGround(name, { width: w, height: d, subdivisions: 1 }, scene);
    disc.position.set(cx, 0.005, cz);
    disc.material = contactMat;
    disc.isPickable = false;
    disc.parent = root;
  });

  // Merge non-interactive static decorative props by material (reduces indoor draw calls by ~90+)
  // and exclude non-emissive meshes from GlowLayer so GlowLayer only blurs actual LEDs & tungsten bulbs!
  const dynamicRoots = new Set<TransformNode>([
    hangingLampPivot,
    pcFanRotor,
    generatorBody,
    ...skillNotes.map((sn) => sn.pivot),
  ]);
  const isDynamicMesh = (m: Mesh): boolean => {
    if (m === generatorBody || m.billboardMode !== Mesh.BILLBOARDMODE_NONE) return true;
    let p = m.parent;
    while (p) {
      if (dynamicRoots.has(p as TransformNode)) return true;
      p = p.parent;
    }
    return false;
  };
  const hotspotSet = new Set<Mesh>([
    ...workbenchMeshes,
    ...corkboardMeshes,
    ...toolrackMeshes,
    ...radioMeshes,
  ]);
  const keepGlowingRe = /(Bulb|Led|Glow|RamBar|ShadeInner|HoodInner)/i;
  const decorBuckets = new Map<string, Mesh[]>();

  root.computeWorldMatrix(true);
  root.getChildTransformNodes(false).forEach((tn) => tn.computeWorldMatrix(true));
  const allProps = root.getChildMeshes(false).slice();
  allProps.forEach((m) => m.computeWorldMatrix(true));
  for (const m of allProps) {
    if (!(m instanceof Mesh) || m.getTotalVertices() === 0) continue;
    const isDyn = isDynamicMesh(m);
    const isInteractive = hotspotSet.has(m) || Boolean(m.metadata?.stationId);
    const isGlowMesh = keepGlowingRe.test(m.name);

    if (!isGlowMesh) {
      glowLayer?.addExcludedMesh(m);
    }

    if (
      !isDyn &&
      !isInteractive &&
      !isGlowMesh &&
      !m.name.startsWith('cs') &&
      m.material &&
      !(m.material instanceof ShaderMaterial) &&
      m.isVerticesDataPresent(VertexBuffer.PositionKind) &&
      m.isVerticesDataPresent(VertexBuffer.NormalKind) &&
      m.isVerticesDataPresent(VertexBuffer.UVKind) &&
      !shadowGen?.getShadowMap()?.renderList?.includes(m)
    ) {
      const key = String(m.material.uniqueId);
      let bucket = decorBuckets.get(key);
      if (!bucket) {
        bucket = [];
        decorBuckets.set(key, bucket);
      }
      m.computeWorldMatrix(true);
      bucket.push(m);
      continue;
    }

    if (!isDyn) {
      m.computeWorldMatrix(true);
      m.freezeWorldMatrix();
      m.doNotSyncBoundingInfo = true;
    }
  }

  // Reparent merge candidates & any child nodes directly under root before merging so disposing
  // a merged parent never wipes out child meshes queued in another material bucket.
  decorBuckets.forEach((meshes) => {
    for (const m of meshes) {
      for (const child of m.getChildren().slice()) {
        if (child instanceof TransformNode) child.setParent(root);
      }
      m.setParent(root);
    }
  });

  let propBatch = 0;
  decorBuckets.forEach((meshes) => {
    const valid = meshes.filter((m) => !m.isDisposed() && m.isVerticesDataPresent(VertexBuffer.PositionKind));
    if (valid.length > 1) {
      const merged = Mesh.MergeMeshes(valid, true, true, undefined, false, false);
      if (merged) {
        merged.name = `indoorDecorBatch_${propBatch++}`;
        merged.parent = root;
        merged.receiveShadows = true;
        merged.isPickable = false;
        merged.computeWorldMatrix(true);
        merged.freezeWorldMatrix();
        merged.doNotSyncBoundingInfo = true;
        glowLayer?.addExcludedMesh(merged);
      }
    } else if (valid.length === 1) {
      valid[0].computeWorldMatrix(true);
      valid[0].freezeWorldMatrix();
      valid[0].doNotSyncBoundingInfo = true;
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
