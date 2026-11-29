import {
  Color3,
  Color4,
  DynamicTexture,
  GlowLayer,
  MeshBuilder,
  ParticleSystem,
  PBRMaterial,
  PointLight,
  Scene,
  StandardMaterial,
  TransformNode,
  Vector3,
  VertexBuffer,
  VertexData,
} from '@babylonjs/core';
import { MaterialLibrary, seededRandom } from './materials';

export interface WastelandResult {
  root: TransformNode;
  firePosition: Vector3;
  setLowEndMode: (low: boolean) => void;
  update: (time: number) => void;
  dispose: () => void;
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
  glowLayer?: GlowLayer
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
      const distFromYard = Math.hypot(gx, gz - 6);
      // Keep yard around shack & zombie walk path flat (y ~ -0.06), roll terrain gently beyond 12m!
      const hillMask = Math.max(0, Math.min(1, (distFromYard - 12) / 14));
      const bump =
        (Math.sin(gx * 0.18) * Math.cos(gz * 0.16) * 0.85 +
          Math.sin(gx * 0.45 + gz * 0.35) * 0.35) *
        hillMask;
      gPos[i + 1] = bump;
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

  // --- 4. DISTANT RUINED CITY SKYLINE (pushed back to z=32..52 with hollow windows & spires!) ---
  const bldgTex = createRuinedBuildingTexture(scene);
  const ruinMat = new StandardMaterial('distantRuinsMat', scene);
  ruinMat.diffuseTexture = bldgTex;
  ruinMat.emissiveTexture = bldgTex;
  ruinMat.emissiveColor = new Color3(0.45, 0.45, 0.5);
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

  // --- 5. WRECKED ABANDONED CAR OUTSIDE FRONT-LEFT WINDOW (with flickering dying headlight!) ---
  const concreteMat = new PBRMaterial('concreteBarrierMat', scene);
  concreteMat.albedoColor = Color3.FromHexString('#575550');
  concreteMat.roughness = 0.94;
  concreteMat.metallic = 0.04;
  disposables.push(concreteMat);

  const carPaintMat = new PBRMaterial('wreckedCarMat', scene);
  carPaintMat.albedoColor = Color3.FromHexString('#3d494c');
  carPaintMat.roughness = 0.72;
  carPaintMat.metallic = 0.45;
  disposables.push(carPaintMat);

  const headlightMat = new StandardMaterial('carHeadlightMat', scene);
  headlightMat.emissiveColor = new Color3(1.0, 0.78, 0.36);
  headlightMat.disableLighting = true;
  disposables.push(headlightMat);

  const carRoot = new TransformNode('wreckedCarRoot', scene);
  carRoot.parent = root;
  carRoot.position.set(-4.3, 0, 9.6);
  carRoot.rotation.y = 0.62;
  carRoot.rotation.z = -0.05; // tilted on flat tire!

  const carChassis = MeshBuilder.CreateBox('carChassis', { width: 1.9, height: 0.72, depth: 4.2 }, scene);
  carChassis.position.set(0, 0.62, 0);
  carChassis.material = carPaintMat;
  carChassis.parent = carRoot;

  const carCabin = MeshBuilder.CreateBox('carCabin', { width: 1.72, height: 0.64, depth: 2.0 }, scene);
  carCabin.position.set(0, 1.24, -0.22);
  carCabin.material = carPaintMat;
  carCabin.parent = carRoot;

  const carRustHood = MeshBuilder.CreateBox('carRustHood', { width: 1.68, height: 0.05, depth: 1.3 }, scene);
  carRustHood.position.set(0, 1.0, 1.32);
  carRustHood.rotation.x = 0.14; // popped damaged hood!
  carRustHood.material = mats.corrugatedRust;
  carRustHood.parent = carRoot;

  for (const wx of [-0.96, 0.96]) {
    for (const wz of [-1.25, 1.25]) {
      const wheel = MeshBuilder.CreateCylinder(
        `carWheel_${wx}_${wz}`,
        { height: 0.28, diameter: 0.68, tessellation: 12 },
        scene
      );
      wheel.position.set(wx, 0.33, wz);
      wheel.rotation.z = Math.PI / 2;
      wheel.material = mats.rubberBlack;
      wheel.parent = carRoot;
    }
  }

  // One surviving flickering amber headlight pointing vaguely across the muddy yard
  const carHeadlightMesh = MeshBuilder.CreateSphere('carHeadlight', { diameter: 0.22, segments: 8 }, scene);
  carHeadlightMesh.position.set(0.62, 0.68, 2.12);
  carHeadlightMesh.material = headlightMat;
  carHeadlightMesh.parent = carRoot;

  // --- 6. TILTED BROKEN STREETLAMP & SAGGING POWER LINES (Front-Right Yard) ---
  const lampPostRoot = new TransformNode('brokenStreetlamp', scene);
  lampPostRoot.parent = root;
  lampPostRoot.position.set(4.5, 0, 9.4);
  lampPostRoot.rotation.z = 0.11; // bent from apocalypse impact

  const pole = MeshBuilder.CreateCylinder(
    'streetPole',
    { height: 6.4, diameterTop: 0.14, diameterBottom: 0.24, tessellation: 10 },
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
    const barrier = MeshBuilder.CreateBox(
      `jerseyBarrier_${idx}`,
      { width: 2.3, height: 0.92, depth: 0.58 },
      scene
    );
    barrier.position.set(bx, 0.42, bz);
    barrier.rotation.y = rotY;
    barrier.material = concreteMat;
    barrier.parent = root;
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
      { height: h, diameterTop: 0.12, diameterBottom: 0.44, tessellation: 8 },
      scene
    );
    trunk.position.set(0, h / 2 - 0.1, 0);
    trunk.rotation.z = (idx % 2 === 0 ? 1 : -1) * 0.08;
    trunk.material = mats.deadBark;
    trunk.parent = treeNode;

    for (let b = 0; b < 4; b++) {
      const br = MeshBuilder.CreateCylinder(
        `treeBranch_${idx}_${b}`,
        { height: 2.1, diameterTop: 0.03, diameterBottom: 0.12, tessellation: 6 },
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
    { height: 0.96, diameter: 0.64, tessellation: 12 },
    scene
  );
  burnBarrel.position.set(firePosition.x, 0.42, firePosition.z);
  burnBarrel.material = mats.corrugatedRust;
  burnBarrel.parent = root;

  const emberPile = MeshBuilder.CreateCylinder(
    'emberPile',
    { height: 0.14, diameter: 0.54, tessellation: 10 },
    scene
  );
  emberPile.position.set(firePosition.x, 0.88, firePosition.z);
  emberPile.material = mats.emberEmissive;
  emberPile.parent = root;

  // Wrecked tipped oil barrel on left
  const extDebris = MeshBuilder.CreateCylinder(
    'wreckedBarrelOut',
    { height: 0.92, diameter: 0.58, tessellation: 12 },
    scene
  );
  extDebris.position.set(-2.9, 0.24, 6.8);
  extDebris.rotation.z = Math.PI / 2 - 0.12;
  extDebris.rotation.y = 0.6;
  extDebris.material = mats.corrugatedRust;
  extDebris.parent = root;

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

  // Flickering broken streetlight & dying car headlight animation
  const update = (time: number) => {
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
  };

  // All wasteland geometry is static; freeze world matrices once to skip per-frame matrix updates
  root.getChildMeshes(false).forEach((m) => {
    m.computeWorldMatrix(true);
    m.freezeWorldMatrix();
  });

  const setLowEndMode = (low: boolean) => {
    const scale = low ? 0.45 : 1.0;
    for (const entry of particleEntries) {
      entry.ps.emitRate = Math.max(2, Math.round(entry.baseRate * scale));
    }
  };

  return {
    root,
    firePosition,
    setLowEndMode,
    update,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
