import {
  Camera,
  Color3,
  Color4,
  DefaultRenderingPipeline,
  DirectionalLight,
  GlowLayer,
  HemisphericLight,
  ImageProcessingConfiguration,
  PointLight,
  Scene,
  ShadowGenerator,
  SpotLight,
  Vector3,
} from '@babylonjs/core';

export interface LightingRig {
  shadowGenerator: ShadowGenerator;
  glowLayer: GlowLayer;
  hangingLight: PointLight;
  deskLight: PointLight;
  fireLight: PointLight;
  flashlight: SpotLight;
  setFlashlightEnabled: (enabled: boolean) => void;
  isFlashlightEnabled: () => boolean;
  setLowEndMode: (low: boolean) => void;
  update: (time: number, dt: number, lampWorldPos: Vector3) => void;
  dispose: () => void;
}

export function createLightingRig(
  scene: Scene,
  camera: Camera,
  lampPos: Vector3,
  deskLampPos: Vector3,
  firePos: Vector3
): LightingRig {
  // --- ATMOSPHERIC APOCALYPSE SKY & FOG ---
  scene.clearColor = new Color4(0.035, 0.046, 0.056, 1);
  scene.fogMode = Scene.FOGMODE_EXP2;
  scene.fogColor = new Color3(0.058, 0.072, 0.082);
  scene.fogDensity = 0.044;

  // Cinematic tone mapping & subtle contrast grading
  scene.imageProcessingConfiguration.toneMappingEnabled = true;
  scene.imageProcessingConfiguration.toneMappingType =
    ImageProcessingConfiguration.TONEMAPPING_ACES;
  scene.imageProcessingConfiguration.exposure = 1.35;
  scene.imageProcessingConfiguration.contrast = 1.15;

  // Subtle ambient moonlight fill so deep shadows remain readable
  const hemi = new HemisphericLight('ambientHemi', new Vector3(0.1, 1, -0.2), scene);
  hemi.diffuse = new Color3(0.36, 0.46, 0.56);
  hemi.groundColor = new Color3(0.18, 0.14, 0.11);
  hemi.intensity = 0.58;

  // Cold apocalypse moonlight pouring from front-left exterior into the wasteland & window
  const moonLight = new DirectionalLight('moonLight', new Vector3(0.35, -0.58, -0.74), scene);
  moonLight.diffuse = new Color3(0.62, 0.76, 0.92);
  moonLight.specular = new Color3(0.48, 0.62, 0.78);
  moonLight.intensity = 1.45;

  // Main warm hanging tungsten bulb inside the shack (calibrated for PBR inverse-square falloff)
  const hangingLight = new PointLight('hangingLampLight', lampPos.clone(), scene);
  hangingLight.diffuse = new Color3(1.0, 0.74, 0.44);
  hangingLight.specular = new Color3(1.0, 0.84, 0.6);
  hangingLight.intensity = 14.0;
  hangingLight.range = 13.0;

  // PCF soft shadow generator attached to the hanging tungsten lamp
  const shadowGenerator = new ShadowGenerator(1024, hangingLight);
  shadowGenerator.usePercentageCloserFiltering = true;
  shadowGenerator.filteringQuality = ShadowGenerator.QUALITY_LOW;
  shadowGenerator.bias = 0.004;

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

  // Glow layer for emissive bulbs, CRT phosphor screen, radio LEDs, embers
  const glowLayer = new GlowLayer('apocGlow', scene, {
    mainTextureFixedSize: 512,
    blurKernelSize: 32,
  });
  glowLayer.intensity = 0.48;

  // --- AAA PHOTOREALISTIC POST-PROCESSING PIPELINE ---
  // samples = 1 + FXAA avoids ANGLE/D3D11 WebGL2 MSAA+Stencil depth corruption with HighlightLayer/GlowLayer and doubles FPS!
  const aaaPipeline = new DefaultRenderingPipeline('aaaPipeline', true, scene, [camera]);
  aaaPipeline.samples = 1;
  aaaPipeline.fxaaEnabled = true;

  // Subtle realistic HDR bloom on fire, hanging bulb filament, streetlight & CRT
  aaaPipeline.bloomEnabled = true;
  aaaPipeline.bloomThreshold = 0.82;
  aaaPipeline.bloomWeight = 0.34;
  aaaPipeline.bloomKernel = 36;
  aaaPipeline.bloomScale = 0.5;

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

  // ACES Filmic color grading + subtle atmospheric vignette
  aaaPipeline.imageProcessingEnabled = true;
  aaaPipeline.imageProcessing.toneMappingEnabled = true;
  aaaPipeline.imageProcessing.toneMappingType =
    ImageProcessingConfiguration.TONEMAPPING_ACES;
  aaaPipeline.imageProcessing.exposure = 1.38;
  aaaPipeline.imageProcessing.contrast = 1.18;
  aaaPipeline.imageProcessing.vignetteEnabled = true;
  aaaPipeline.imageProcessing.vignetteWeight = 1.8;
  aaaPipeline.imageProcessing.vignetteStretch = 0.4;
  aaaPipeline.imageProcessing.vignetteColor = new Color4(0.02, 0.02, 0.025, 1);

  // Lightning storm timer
  let nextLightningIn = 8.5;
  let lightningFlash = 0;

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

    // Occasional distant apocalypse storm lightning illuminating the zombie horde
    nextLightningIn -= dt;
    if (nextLightningIn <= 0) {
      lightningFlash = 1.0;
      nextLightningIn = 11 + Math.random() * 14;
    }

    if (lightningFlash > 0.01) {
      lightningFlash = Math.max(0, lightningFlash - dt * 3.8);
      const pulse = lightningFlash > 0.55 ? 1.0 : lightningFlash * 0.8;
      moonLight.intensity = 1.45 + pulse * 4.2;
      scene.fogColor.set(
        0.058 + pulse * 0.15,
        0.072 + pulse * 0.18,
        0.082 + pulse * 0.22
      );
    } else {
      moonLight.intensity = 1.45;
      scene.fogColor.set(0.058, 0.072, 0.082);
    }
  };

  const setLowEndMode = (low: boolean) => {
    aaaPipeline.bloomEnabled = !low;
    aaaPipeline.sharpenEnabled = !low;
    aaaPipeline.grainEnabled = !low;
    aaaPipeline.chromaticAberrationEnabled = !low;
    glowLayer.isEnabled = !low;
    hangingLight.shadowEnabled = !low;
  };

  return {
    shadowGenerator,
    glowLayer,
    hangingLight,
    deskLight,
    fireLight,
    flashlight,
    setFlashlightEnabled,
    isFlashlightEnabled: () => flashlightOn,
    setLowEndMode,
    update,
    dispose: () => {
      aaaPipeline.dispose();
      shadowGenerator.dispose();
      glowLayer.dispose();
      hemi.dispose();
      moonLight.dispose();
      hangingLight.dispose();
      deskLight.dispose();
      corkLight.dispose();
      fireLight.dispose();
      flashlight.dispose();
    },
  };
}
