import {
  Camera,
  CascadedShadowGenerator,
  Color3,
  Color4,
  ColorCurves,
  DefaultRenderingPipeline,
  DepthOfFieldEffectBlurLevel,
  DirectionalLight,
  Engine,
  GlowLayer,
  HemisphericLight,
  ImageProcessingConfiguration,
  MotionBlurPostProcess,
  PointLight,
  RawCubeTexture,
  Scene,
  ShadowGenerator,
  SpotLight,
  SSAO2RenderingPipeline,
  SSRRenderingPipeline,
  Texture,
  Vector3,
} from '@babylonjs/core';

export interface LightingRig {
  shadowGenerator: ShadowGenerator;
  csmShadowGenerator: CascadedShadowGenerator;
  glowLayer: GlowLayer;
  moonLight: DirectionalLight;
  hangingLight: PointLight;
  deskLight: PointLight;
  fireLight: PointLight;
  flashlight: SpotLight;
  setFlashlightEnabled: (enabled: boolean) => void;
  isFlashlightEnabled: () => boolean;
  setRainWetness: (wetness: number) => void;
  setOnLightningStrike: (cb: ((intensity: number) => void) | null) => void;
  setFocusDistance: (meters: number) => void;
  setLowEndMode: (low: boolean) => void;
  update: (time: number, dt: number, lampWorldPos: Vector3) => void;
  dispose: () => void;
}

function createBunkerEnvironmentTexture(scene: Scene): RawCubeTexture {
  const size = 32;
  const faces: Uint8Array[] = [];

  // Cube face basis vectors: [+X, -X, +Y, -Y, +Z, -Z]
  const faceDir = (face: number, u: number, v: number): [number, number, number] => {
    switch (face) {
      case 0: return [1, -v, -u];
      case 1: return [-1, -v, u];
      case 2: return [u, 1, v];
      case 3: return [u, -1, -v];
      case 4: return [u, -v, 1];
      default: return [-u, -v, -1];
    }
  };

  for (let f = 0; f < 6; f++) {
    const data = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y++) {
      const v = ((y + 0.5) / size) * 2 - 1;
      for (let x = 0; x < size; x++) {
        const u = ((x + 0.5) / size) * 2 - 1;
        const [dx, dy, dz] = faceDir(f, u, v);
        const invLen = 1 / Math.hypot(dx, dy, dz);
        const nx = dx * invLen;
        const ny = dy * invLen;
        const nz = dz * invLen;

        // Base dark timber bunker + warm ambient ground bounce (-Y) + diffuse overcast sky wrap (+Y)
        const bounce = Math.max(0, -ny);
        const overcast = Math.max(0, ny) * 0.5 + 0.5;
        let r = 0.08 + bounce * 0.085 + overcast * 0.055;
        let g = 0.068 + bounce * 0.065 + overcast * 0.065;
        let b = 0.062 + bounce * 0.048 + overcast * 0.078;

        // Warm overhead tungsten bulb reflection (+Y)
        const lamp = Math.pow(Math.max(0, ny), 3.0);
        r += lamp * 0.88;
        g += lamp * 0.58;
        b += lamp * 0.28;

        // Diffuse overcast cool sky pouring through front barricaded window (+Z)
        const windowCool = Math.pow(Math.max(0, nz * 0.85 + ny * 0.35), 2.2);
        r += windowCool * 0.28;
        g += windowCool * 0.38;
        b += windowCool * 0.52;

        // Subtle warm fire barrel rim from front-right (+X, +Z)
        const fireRim = Math.pow(Math.max(0, nx * 0.55 + nz * 0.8), 4.0);
        r += fireRim * 0.42;
        g += fireRim * 0.16;
        b += fireRim * 0.04;

        // Subtle cyan monitor bounce on right dev wall (+X)
        const deskBounce = Math.pow(Math.max(0, nx * 0.9 - ny * 0.2), 3.5);
        r += deskBounce * 0.06;
        g += deskBounce * 0.18;
        b += deskBounce * 0.26;

        const idx = (y * size + x) * 4;
        data[idx] = Math.min(255, Math.round(Math.min(1, r) * 255));
        data[idx + 1] = Math.min(255, Math.round(Math.min(1, g) * 255));
        data[idx + 2] = Math.min(255, Math.round(Math.min(1, b) * 255));
        data[idx + 3] = 255;
      }
    }
    faces.push(data);
  }

  return new RawCubeTexture(
    scene,
    faces,
    size,
    Engine.TEXTUREFORMAT_RGBA,
    Engine.TEXTURETYPE_UNSIGNED_BYTE,
    true,
    false,
    Texture.TRILINEAR_SAMPLINGMODE
  );
}

export function createLightingRig(
  scene: Scene,
  camera: Camera,
  lampPos: Vector3,
  deskLampPos: Vector3,
  firePos: Vector3
): LightingRig {
  // --- PROCEDURAL BUNKER IBL ENVIRONMENT MAP (PBR METALLIC & SPECULAR REFLECTIONS) ---
  const envTex = createBunkerEnvironmentTexture(scene);
  scene.environmentTexture = envTex;
  scene.environmentIntensity = 0.55;

  // --- ATMOSPHERIC APOCALYPSE SKY & FOG ---
  scene.clearColor = new Color4(0.035, 0.046, 0.056, 1);
  scene.fogMode = Scene.FOGMODE_EXP2;
  scene.fogColor = new Color3(0.058, 0.072, 0.082);
  scene.fogDensity = 0.044;

  // Diffuse overcast skylight + warm floor/earth ambient bounce light
  const hemi = new HemisphericLight('ambientHemi', new Vector3(0.1, 1, -0.2), scene);
  hemi.diffuse = new Color3(0.42, 0.5, 0.58);
  hemi.groundColor = new Color3(0.24, 0.2, 0.16);
  hemi.intensity = 0.64;

  // Cold apocalypse moonlight pouring from front-left exterior into the wasteland & window
  const moonLight = new DirectionalLight('moonLight', new Vector3(0.35, -0.58, -0.74), scene);
  moonLight.diffuse = new Color3(0.62, 0.76, 0.92);
  moonLight.specular = new Color3(0.48, 0.62, 0.78);
  moonLight.intensity = 1.45;

  // 2-cascade stabilized Cascaded Shadow Map (CSM) tuned for 60 FPS with crisp shadows across the visible yard
  const csmShadowGenerator = new CascadedShadowGenerator(768, moonLight);
  csmShadowGenerator.numCascades = 2;
  csmShadowGenerator.lambda = 0.68;
  csmShadowGenerator.shadowMaxZ = 22;
  csmShadowGenerator.cascadeBlendPercentage = 0.08;
  csmShadowGenerator.stabilizeCascades = true;
  csmShadowGenerator.autoCalcDepthBounds = false;
  csmShadowGenerator.usePercentageCloserFiltering = true;
  csmShadowGenerator.filteringQuality = ShadowGenerator.QUALITY_LOW;
  csmShadowGenerator.bias = 0.0028;
  csmShadowGenerator.normalBias = 0.016;
  csmShadowGenerator.setDarkness(0.24);
  const csmMap = csmShadowGenerator.getShadowMap();
  if (csmMap) csmMap.refreshRate = 2;

  // Main warm hanging tungsten bulb inside the shack (calibrated for PBR inverse-square falloff)
  const hangingLight = new PointLight('hangingLampLight', lampPos.clone(), scene);
  hangingLight.diffuse = new Color3(1.0, 0.74, 0.44);
  hangingLight.specular = new Color3(1.0, 0.84, 0.6);
  hangingLight.intensity = 14.0;
  hangingLight.range = 13.0;

  // 512x6 cubemap PCF soft shadow updated every 2nd frame (~8x faster than 1024 every frame, same soft tungsten feel)
  const shadowGenerator = new ShadowGenerator(512, hangingLight);
  shadowGenerator.usePercentageCloserFiltering = true;
  shadowGenerator.filteringQuality = ShadowGenerator.QUALITY_LOW;
  shadowGenerator.bias = 0.003;
  const indoorShadowMap = shadowGenerator.getShadowMap();
  if (indoorShadowMap) indoorShadowMap.refreshRate = 2;

  // Focused warm desk lamp illuminating the workbench, CRT, & pegboard tools
  const deskLight = new PointLight('deskLampLight', deskLampPos.clone(), scene);
  deskLight.diffuse = new Color3(1.0, 0.79, 0.48);
  deskLight.specular = new Color3(1.0, 0.88, 0.68);
  deskLight.intensity = 6.8;
  deskLight.range = 6.0;

  // Warm rim light above corkboard & left gear shelf
  const corkLight = new PointLight('corkLight', new Vector3(-2.35, 2.25, 2.15), scene);
  corkLight.diffuse = new Color3(0.96, 0.74, 0.48);
  corkLight.intensity = 5.2;
  corkLight.range = 6.5;

  // Flickering exterior burning barrel light (dramatically silhouettes zombies outside!)
  const fireLight = new PointLight(
    'barrelFireLight',
    firePos.add(new Vector3(0, 0.55, 0)),
    scene
  );
  fireLight.diffuse = new Color3(1.0, 0.46, 0.14);
  fireLight.specular = new Color3(1.0, 0.58, 0.25);
  fireLight.intensity = 38.0;
  fireLight.range = 24;

  // Player Camera Flashlight (SpotLight toggleable with 'F' or HUD button!)
  const flashlight = new SpotLight(
    'playerFlashlight',
    Vector3.Zero(),
    new Vector3(0, 0, 1),
    Math.PI * 0.36,
    1.6,
    scene
  );
  flashlight.parent = camera;
  flashlight.position.set(0.16, -0.14, 0.15);
  flashlight.diffuse = new Color3(0.99, 0.96, 0.88);
  flashlight.specular = new Color3(1.0, 0.98, 0.92);
  flashlight.range = 32;
  flashlight.intensity = 0;

  let flashlightOn = false;
  const setFlashlightEnabled = (enabled: boolean) => {
    flashlightOn = enabled;
    flashlight.intensity = enabled ? 55.0 : 0;
  };

  // Glow layer for emissive bulbs, CRT phosphor screen, radio LEDs, embers (256px soft blur = 4x less fillrate)
  const glowLayer = new GlowLayer('apocGlow', scene, {
    mainTextureFixedSize: 256,
    blurKernelSize: 24,
  });
  glowLayer.intensity = 0.5;

  // --- AAA PHOTOREALISTIC POST-PROCESSING PIPELINE ---
  // samples = 1 + FXAA avoids ANGLE/D3D11 WebGL2 MSAA+Stencil depth corruption with HighlightLayer/GlowLayer and doubles FPS!
  const aaaPipeline = new DefaultRenderingPipeline('aaaPipeline', true, scene, [camera]);
  aaaPipeline.samples = 1;
  aaaPipeline.fxaaEnabled = true;

  // Subtle realistic HDR bloom on fire, hanging bulb filament, streetlight & CRT
  aaaPipeline.bloomEnabled = true;
  aaaPipeline.bloomThreshold = 0.82;
  aaaPipeline.bloomWeight = 0.34;
  aaaPipeline.bloomKernel = 24;
  aaaPipeline.bloomScale = 0.35;

  // Crisp micro-detail sharpening (makes wood grain, rusty metal & zombie skin pop!)
  aaaPipeline.sharpenEnabled = true;
  aaaPipeline.sharpen.edgeAmount = 0.22;
  aaaPipeline.sharpen.colorAmount = 1.0;

  // Cinematic horror film grain & ultra-subtle optical lens chromatic aberration
  aaaPipeline.grainEnabled = true;
  aaaPipeline.grain.intensity = 7.0;
  aaaPipeline.grain.animated = true;

  aaaPipeline.chromaticAberrationEnabled = true;
  aaaPipeline.chromaticAberration.aberrationAmount = 3.2;
  aaaPipeline.chromaticAberration.radialIntensity = 0.6;

  // Medium-format 50mm f/8 Depth of Field (crisp subject focus, subtle distant atmospheric soften)
  aaaPipeline.depthOfFieldBlurLevel = DepthOfFieldEffectBlurLevel.Low;
  aaaPipeline.depthOfFieldEnabled = true;
  aaaPipeline.depthOfField.focalLength = 50;
  aaaPipeline.depthOfField.fStop = 8.0;
  aaaPipeline.depthOfField.lensSize = 44;
  aaaPipeline.depthOfField.focusDistance = 5200; // mm (5.2m default overview focus)

  // ACES Filmic Tone Mapping + Cinema Split-Tone Color Curves + Anti-Banding Dithering
  const filmicCurves = new ColorCurves();
  filmicCurves.globalSaturation = -6;
  filmicCurves.shadowsHue = 212;
  filmicCurves.shadowsDensity = 24;
  filmicCurves.shadowsSaturation = -10;
  filmicCurves.shadowsExposure = -6;
  filmicCurves.midtonesExposure = 2;
  filmicCurves.highlightsHue = 32;
  filmicCurves.highlightsDensity = 28;
  filmicCurves.highlightsSaturation = 8;
  filmicCurves.highlightsExposure = 4;

  aaaPipeline.imageProcessingEnabled = true;
  aaaPipeline.imageProcessing.toneMappingEnabled = true;
  aaaPipeline.imageProcessing.toneMappingType =
    ImageProcessingConfiguration.TONEMAPPING_ACES;
  aaaPipeline.imageProcessing.exposure = 1.36;
  aaaPipeline.imageProcessing.contrast = 1.22;
  aaaPipeline.imageProcessing.colorCurvesEnabled = true;
  aaaPipeline.imageProcessing.colorCurves = filmicCurves;
  aaaPipeline.imageProcessing.ditheringEnabled = true;
  aaaPipeline.imageProcessing.ditheringIntensity = 1.0 / 255.0;
  aaaPipeline.imageProcessing.vignetteEnabled = true;
  aaaPipeline.imageProcessing.vignetteWeight = 1.8;
  aaaPipeline.imageProcessing.vignetteStretch = 0.4;
  aaaPipeline.imageProcessing.vignetteColor = new Color4(0.02, 0.02, 0.025, 1);

  // Lightning storm timer (more frequent forked double-flash strikes during storm rain)
  let nextLightningIn = 5.5;
  let lightningFlash = 0;
  let onLightningStrike: ((intensity: number) => void) | null = null;

  const update = (time: number, dt: number, lampWorldPos: Vector3) => {
    hangingLight.position.copyFrom(lampWorldPos);

    // Subtle aging generator bulb voltage flicker
    const bulbFlicker =
      1.0 +
      Math.sin(time * 7.3) * 0.025 +
      (Math.sin(time * 23.1) > 0.96 ? -0.16 : 0);
    hangingLight.intensity = 14.0 * bulbFlicker;

    // Crackling fire barrel light flicker
    const fireWave =
      1.0 +
      Math.sin(time * 9.5) * 0.14 +
      Math.cos(time * 16.2) * 0.1 +
      Math.sin(time * 27.4) * 0.06;
    fireLight.intensity = 38.0 * fireWave;

    // Occasional apocalypse storm lightning illuminating the rain & zombie horde
    nextLightningIn -= dt;
    if (nextLightningIn <= 0) {
      lightningFlash = 1.0;
      const stormActive = currentWetness > 0.2;
      nextLightningIn = stormActive ? 6.5 + Math.random() * 8.5 : 16 + Math.random() * 14;
      onLightningStrike?.(stormActive ? 1.0 : 0.6);
    }

    if (lightningFlash > 0.01) {
      lightningFlash = Math.max(0, lightningFlash - dt * 3.1);
      // Realistic double-stroke lightning flicker
      const pulse =
        lightningFlash > 0.72
          ? 1.0
          : lightningFlash > 0.56
            ? 0.25
            : lightningFlash > 0.34
              ? 0.85
              : lightningFlash * 1.4;
      moonLight.intensity = 1.45 + pulse * 4.8;
      scene.fogColor.set(
        0.058 + pulse * 0.17,
        0.072 + pulse * 0.2,
        0.082 + pulse * 0.25
      );
    } else {
      moonLight.intensity = 1.45;
      scene.fogColor.set(0.058, 0.072, 0.082);
    }
  };

  // Screen-based camera motion blur (smooth pan & station swoop, 8 samples @ 0.75x ratio = ~3x faster!)
  const motionBlur = new MotionBlurPostProcess(
    'cameraMotionBlur',
    scene,
    0.75,
    camera,
    undefined,
    undefined,
    undefined,
    undefined,
    true,
    false
  );
  motionBlur.isObjectBased = false;
  motionBlur.motionStrength = 0.45;
  motionBlur.motionBlurSamples = 8;
  motionBlur.updateEffect();
  let motionBlurAttached = true;

  // WebGL2-safe half-res SSAO2 tuned for 60 FPS (fast separable bilateral blur + 8 samples)
  let ssaoPipeline: SSAO2RenderingPipeline | null = null;
  let ssaoUnsupported = false;

  const ensureSsaoPipeline = (): SSAO2RenderingPipeline | null => {
    if (ssaoPipeline || ssaoUnsupported) return ssaoPipeline;
    try {
      const ssao = new SSAO2RenderingPipeline(
        'bunkerSsao',
        scene,
        { ssaoRatio: 0.5, blurRatio: 0.5 },
        [camera],
        false
      );
      ssao.textureSamples = 1;
      ssao.samples = 8;
      ssao.radius = 0.65;
      ssao.totalStrength = 0.82;
      ssao.base = 0.24;
      ssao.maxZ = 34;
      ssao.expensiveBlur = false;
      ssao.bilateralSamples = 6;
      ssaoPipeline = ssao;
    } catch {
      ssaoUnsupported = true;
    }
    return ssaoPipeline;
  };

  // Lazy quarter-res Screen Space Reflections (SSR) activated when raining in High mode (~6x cheaper than 48-step half-res)
  let ssrPipeline: SSRRenderingPipeline | null = null;
  let ssrUnsupported = false;
  let isLowEnd = false;
  let currentWetness = 0;
  let targetFocusMm = 5200;
  let currentFocusMm = 5200;

  const ensureSsrPipeline = (): SSRRenderingPipeline | null => {
    if (ssrPipeline || ssrUnsupported) return ssrPipeline;
    try {
      const ssr = new SSRRenderingPipeline('rainSsrPipeline', scene, [camera], false);
      ssr.samples = 1;
      ssr.ssrDownsample = 2;
      ssr.blurDownsample = 2;
      ssr.blurDispersionStrength = 0.035;
      ssr.maxSteps = 20;
      ssr.step = 3;
      ssr.maxDistance = 24;
      ssr.thickness = 0.3;
      ssr.reflectivityThreshold = 0.24;
      ssr.roughnessFactor = 0.24;
      ssr.strength = 0;
      ssr.isEnabled = false;
      ssrPipeline = ssr;
    } catch {
      ssrUnsupported = true;
    }
    return ssrPipeline;
  };

  const syncSsrState = () => {
    const active = !isLowEnd && currentWetness > 0.04;
    scene.environmentIntensity = 0.55 + currentWetness * 0.28;
    if (active) {
      const ssr = ensureSsrPipeline();
      if (ssr) {
        ssr.isEnabled = true;
        ssr.strength = currentWetness * 1.15;
      }
    } else if (ssrPipeline) {
      ssrPipeline.strength = 0;
      ssrPipeline.isEnabled = false;
    }
  };

  const setRainWetness = (wetness: number) => {
    const clamped = Math.max(0, Math.min(1, wetness));
    if (Math.abs(clamped - currentWetness) < 0.002) return;
    currentWetness = clamped;
    syncSsrState();
  };

  const setFocusDistance = (meters: number) => {
    targetFocusMm = Math.max(900, Math.min(18000, meters * 1000));
  };

  const setLowEndMode = (low: boolean) => {
    isLowEnd = low;
    aaaPipeline.bloomEnabled = !low;
    aaaPipeline.sharpenEnabled = !low;
    aaaPipeline.grainEnabled = !low;
    aaaPipeline.chromaticAberrationEnabled = !low;
    aaaPipeline.depthOfFieldEnabled = !low;
    glowLayer.isEnabled = !low;
    hangingLight.shadowEnabled = !low;
    moonLight.shadowEnabled = !low;
    if (low) {
      if (ssaoPipeline) {
        ssaoPipeline.dispose(true);
        ssaoPipeline = null;
      }
    } else {
      ensureSsaoPipeline();
    }
    if (low && motionBlurAttached) {
      camera.detachPostProcess(motionBlur);
      motionBlurAttached = false;
    } else if (!low && !motionBlurAttached) {
      camera.attachPostProcess(motionBlur);
      motionBlurAttached = true;
    }
    syncSsrState();
  };

  return {
    shadowGenerator,
    csmShadowGenerator,
    glowLayer,
    moonLight,
    hangingLight,
    deskLight,
    fireLight,
    flashlight,
    setFlashlightEnabled,
    isFlashlightEnabled: () => flashlightOn,
    setRainWetness,
    setOnLightningStrike: (cb) => {
      onLightningStrike = cb;
    },
    setFocusDistance,
    setLowEndMode,
    update: (time: number, dt: number, lampWorldPos: Vector3) => {
      update(time, dt, lampWorldPos);
      if (aaaPipeline.depthOfFieldEnabled) {
        currentFocusMm += (targetFocusMm - currentFocusMm) * Math.min(1, dt * 6);
        aaaPipeline.depthOfField.focusDistance = currentFocusMm;
      }
    },
    dispose: () => {
      motionBlur.dispose(camera);
      ssaoPipeline?.dispose(true);
      ssrPipeline?.dispose();
      aaaPipeline.dispose();
      shadowGenerator.dispose();
      csmShadowGenerator.dispose();
      glowLayer.dispose();
      hemi.dispose();
      moonLight.dispose();
      hangingLight.dispose();
      deskLight.dispose();
      corkLight.dispose();
      fireLight.dispose();
      flashlight.dispose();
      envTex.dispose();
      scene.environmentTexture = null;
    },
  };
}
