import { Engine, Scene, Vector3 } from '@babylonjs/core';
import {
  createMaterialLibrary,
  drawDevMonitorMain,
  MainMonitorPreview,
} from './scene/materials';
import { buildShack } from './scene/shack';
import { buildToolsAndProps, PropsResult } from './scene/toolsAndProps';
import { buildWasteland } from './scene/wasteland';
import { loadGlbZombieHorde } from './scene/zombieHordeGlb';
import { createLightingRig } from './scene/lighting';
import { createCameraController } from './systems/cameraController';
import { createInteractionSystem, InteractionSystem } from './systems/interaction';
import { createAmbienceAudio } from './systems/audio';
import { createHudController } from './ui/hud';
import { STATION_CONTENT, StationId } from './data/portfolioData';

function detectLowEndDevice(engine: Engine): boolean {
  const saved = window.localStorage.getItem('shack-perf-mode');
  if (saved === 'low') return true;
  if (saved === 'high') return false;

  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  const cores = navigator.hardwareConcurrency || 4;
  if ((mem !== undefined && mem <= 4) || cores <= 4) return true;

  const renderer = engine.getGlInfo().renderer || '';
  return /intel\s+(hd|uhd|iris)|swiftshader|llvmpipe|mesa|mali-|adreno\s+[345]|powervr/i.test(
    renderer
  );
}

async function bootstrap() {
  const canvas = document.getElementById('renderCanvas') as HTMLCanvasElement | null;
  if (!canvas) {
    throw new Error('Elemen canvas #renderCanvas tidak ditemukan.');
  }

  const engine = new Engine(canvas, true, {
    antialias: true,
    stencil: true,
    powerPreference: 'high-performance',
  });
  let lowEndMode = detectLowEndDevice(engine);
  const applyResolutionScale = (low: boolean) => {
    // 1.15x cap + FXAA + Sharpen keeps High mode crisp while cutting HiDPI post-process fillrate ~40%
    const cap = low ? 1.0 : 1.15;
    engine.setHardwareScalingLevel(1 / Math.min(window.devicePixelRatio || 1, cap));
  };
  applyResolutionScale(lowEndMode);

  const scene = new Scene(engine);
  scene.skipPointerMovePicking = true;
  const audio = createAmbienceAudio();

  let cameraController!: ReturnType<typeof createCameraController>;
  let lighting!: ReturnType<typeof createLightingRig>;
  let wastelandRef: ReturnType<typeof buildWasteland> | null = null;
  let hordeRef: Awaited<ReturnType<typeof loadGlbZombieHorde>> | null = null;
  let propsRef: PropsResult | null = null;
  let interactionRef: InteractionSystem | null = null;
  let elapsed = 0;
  let zombieTotal = 22;

  const projects = STATION_CONTENT.workbench.projects ?? [];
  const getMonitorPreview = (): MainMonitorPreview | undefined => {
    if (!propsRef || projects.length === 0) return undefined;
    const idx = propsRef.projectBoard.getActiveProjectIndex();
    const project = projects[idx] ?? projects[0];
    return {
      project,
      image: propsRef.projectBoard.getLoadedImage(idx),
      index: idx,
      total: projects.length,
    };
  };

  const applyPerformanceMode = (low: boolean) => {
    lowEndMode = low;
    applyResolutionScale(low);
    lighting.setLowEndMode(low);
    wastelandRef?.setLowEndMode(low);
    if (hordeRef) {
      hordeRef.setLowEndMode(low);
      zombieTotal = hordeRef.getActiveCount();
    }
    hud.syncPerformanceMode(low);
  };

  const hud = createHudController({
    onSelectStation: (station: StationId) => {
      audio.playClick();
      interactionRef?.clearHover();
      cameraController.focusStation(station);
    },
    onToggleFlashlight: () => {
      audio.playClick();
      const next = !lighting.isFlashlightEnabled();
      lighting.setFlashlightEnabled(next);
      return next;
    },
    onToggleRain: () => {
      audio.playClick();
      if (!wastelandRef) return false;
      const next = !wastelandRef.isRainEnabled();
      wastelandRef.setRainEnabled(next);
      audio.setRainEnabled(next);
      return next;
    },
    onToggleAudio: () => audio.toggle(),
    onTogglePerformance: () => {
      audio.playClick();
      const next = !lowEndMode;
      window.localStorage.setItem('shack-perf-mode', next ? 'low' : 'high');
      applyPerformanceMode(next);
      drawDevMonitorMain(mats.devMonitorMainTexture, elapsed, zombieTotal, getMonitorPreview());
      return next;
    },
    onSyncProject: (projectIndex: number) => {
      propsRef?.projectBoard.setActiveProjectIndex(projectIndex);
    },
    onScrollBoard: (dir: -1 | 1) => {
      const station = cameraController.getCurrentStation();
      if (station === 'toolrack' && propsRef?.certBoard.scroll(dir)) {
        audio.playClick();
      } else if (station === 'workbench' && propsRef?.projectBoard.scroll(dir)) {
        audio.playClick();
      }
    },
    onMoveInput: (x: number, y: number) => {
      cameraController.setMoveInput(x, y);
    },
  });

  hud.setProgress(22, 'Membuat tekstur kayu, karat & peralatan...');
  const mats = createMaterialLibrary(scene);

  hud.setProgress(44, 'Membangun ruangan gubuk & barikade...');
  cameraController = createCameraController(
    scene,
    canvas,
    (station) => {
      interactionRef?.clearHover();
      hud.setActiveStation(station);
    },
    () => hud.isModalOpen()
  );

  lighting = createLightingRig(
    scene,
    cameraController.camera,
    new Vector3(0, 2.34, 0.35),
    new Vector3(2.92, 1.34, 1.5),
    new Vector3(1.95, 0.98, 7.25)
  );

  const shack = buildShack(scene, mats, lighting.shadowGenerator);
  shack.root.getChildMeshes(false).forEach((m) => {
    if (
      m.isVisible &&
      m.name !== 'shackFloor' &&
      !m.name.includes('Glass') &&
      !m.name.startsWith('floorAo')
    ) {
      lighting.csmShadowGenerator.addShadowCaster(m, false);
    }
  });

  hud.setProgress(66, 'Menata meja dev, rak server & galeri sertifikat...');
  const props = buildToolsAndProps(
    scene,
    mats,
    lighting.shadowGenerator,
    () => {
      drawDevMonitorMain(mats.devMonitorMainTexture, elapsed, zombieTotal, getMonitorPreview());
    },
    lighting.glowLayer
  );
  propsRef = props;
  lighting.deskLight.position.copyFrom(props.deskLampPosition);

  for (const screenMesh of props.crispScreens) {
    lighting.glowLayer.addExcludedMesh(screenMesh);
  }

  hud.setProgress(78, 'Menyiapkan lingkungan luar & memuat model zombi...');
  const wasteland = buildWasteland(scene, mats, lighting.glowLayer, lighting.csmShadowGenerator);
  wastelandRef = wasteland;
  lighting.fireLight.position.copyFrom(wasteland.firePosition).addInPlaceFromFloats(0, 0.55, 0);
  const horde = await loadGlbZombieHorde(scene, lighting.csmShadowGenerator, lighting.glowLayer);
  hordeRef = horde;
  applyPerformanceMode(lowEndMode);
  hud.syncRainState(wasteland.isRainEnabled());
  audio.setRainEnabled(wasteland.isRainEnabled());
  lighting.setRainWetness(wasteland.getRainWetness());
  lighting.setOnLightningStrike((intensity) => audio.playThunder(intensity));
  drawDevMonitorMain(mats.devMonitorMainTexture, 0, zombieTotal, getMonitorPreview());

  // Unlock storm rain + thunder soundscape automatically on first user gesture (unless user muted)
  const unlockStormAudio = (ev: Event) => {
    const target = ev.target as HTMLElement | null;
    if (target?.closest('#btn-audio')) return;
    if (audio.enable()) {
      hud.syncAudioState(true);
    }
    window.removeEventListener('pointerdown', unlockStormAudio);
    window.removeEventListener('keydown', unlockStormAudio);
  };
  window.addEventListener('pointerdown', unlockStormAudio, { passive: true });
  window.addEventListener('keydown', unlockStormAudio);

  const interaction = createInteractionSystem(
    scene,
    canvas,
    props.hotspots,
    shack.windowHitMeshes,
    shack.leftWindowHitMeshes,
    shack.rightWindowHitMeshes,
    {
      getCurrentStation: () => cameraController.getCurrentStation(),
      certBoard: props.certBoard,
      projectBoard: props.projectBoard,
      profileBoard: props.profileBoard,
      skillNotes: props.skillNotes,
      isModalOpen: () => hud.isModalOpen(),
    },
    {
      onHover: (info, x, y) => hud.setHover(info, x, y),
      onSelectStation: (stationId) => {
        audio.playClick();
        cameraController.focusStation(stationId);
      },
      onOpenCert: (certIndex) => {
        audio.playClick();
        hud.openCertLightbox(certIndex);
      },
      onOpenProject: (projectIndex) => {
        audio.playClick();
        hud.openProjectModal(projectIndex);
      },
      onOpenSkillNote: (note) => {
        audio.playClick();
        hud.openSkillNoteModal(note);
      },
      onOpenProfileItem: (hit) => {
        audio.playClick();
        hud.openProfileModal(hit);
      },
      onScrollSound: () => audio.playClick(),
    }
  );
  interactionRef = interaction;

  // Render loop animation state
  let lastCrtTick = 0;
  const lampWorldPos = new Vector3();
  const cameraForward = new Vector3();
  const baseGenY = props.generatorBody.position.y;

  scene.registerBeforeRender(() => {
    const dt = Math.min(0.05, engine.getDeltaTime() / 1000);
    elapsed += dt;

    // 1. Gently swaying hanging tungsten bulb inside the shack
    const swayX = Math.sin(elapsed * 1.15) * 0.055;
    const swayZ = Math.cos(elapsed * 0.82) * 0.038;
    props.hangingLampPivot.rotation.z = swayX;
    props.hangingLampPivot.rotation.x = swayZ;

    lampWorldPos.set(
      props.hangingLampPivot.position.x + Math.sin(swayX) * 0.82,
      props.hangingLampPivot.position.y - 0.82,
      props.hangingLampPivot.position.z - Math.sin(swayZ) * 0.82
    );

    // 2. Subtle generator mechanical vibration
    props.generatorBody.position.y = baseGenY + Math.sin(elapsed * 46) * 0.0022;

    // 3. Radio blinking TX indicator LED + spinning PC CPU cooler fan + blinking Server/Router LEDs
    const txOn = Math.sin(elapsed * 3.8) > 0.25;
    props.radioTxLed.isVisible = txOn;

    props.pcFanRotor.rotation.x += dt * 11.5;

    for (let i = 0; i < props.serverLeds.length; i++) {
      const speed = 3.2 + (i % 5) * 1.9;
      const threshold = i % 3 === 0 ? -0.45 : 0.12;
      props.serverLeds[i].isVisible =
        Math.sin(elapsed * speed + i * 2.13) + Math.cos(elapsed * (speed * 0.47) + i) * 0.4 >
        threshold;
    }

    // 4. Refresh Main Dev Monitor only when facing or inspecting Meja Dev (avoids idle 1024x512 GPU uploads)
    cameraController.camera.getDirectionToRef(Vector3.Forward(), cameraForward);
    const monitorInterval = lowEndMode ? 0.9 : 0.45;
    if (
      elapsed - lastCrtTick > monitorInterval &&
      (cameraController.getCurrentStation() === 'workbench' || cameraForward.x > 0.15)
    ) {
      lastCrtTick = elapsed;
      drawDevMonitorMain(
        mats.devMonitorMainTexture,
        elapsed,
        zombieTotal,
        getMonitorPreview()
      );
    }

    // 5. Animate lighting, 50mm f/8 focus, rain wetness + SSR, streetlight/car & grass
    lighting.setFocusDistance(cameraController.getFocusDistance());
    lighting.update(elapsed, dt, lampWorldPos);
    const flashlightOn = lighting.isFlashlightEnabled();
    wasteland.update({
      time: elapsed,
      dt,
      moonIntensity: lighting.moonLight.intensity,
      fireIntensity: lighting.fireLight.intensity,
      playerPos: cameraController.camera.position,
      cameraForward,
      flashlightOn,
    });
    lighting.setRainWetness(wasteland.getRainWetness());

    // 6. Animate lifelike zombie horde outside the shack (aware of player, flashlight & rain!)
    horde.update({
      time: elapsed,
      dt,
      playerPos: cameraController.camera.position,
      cameraForward,
      flashlightOn,
      rainWetness: wasteland.getRainWetness(),
    });

    // 7. Animate barricade plank rattle & hovered 3D sticky note lift
    shack.update(dt);
    interaction.update(dt);

    // 8. Update camera transitions & bounded walking
    cameraController.update(dt);
  });

  engine.runRenderLoop(() => {
    scene.render();
  });

  const onResize = () => engine.resize();
  window.addEventListener('resize', onResize);

  // Reveal scene once first frame is ready (with safety fallback so loader can never get stuck)
  let revealed = false;
  const safeReveal = () => {
    if (revealed) return;
    revealed = true;
    hud.revealScene(horde.count);
  };
  scene.executeWhenReady(safeReveal);
  window.setTimeout(safeReveal, 2500);

  // Clean GPU & DOM disposal on unload
  window.addEventListener('beforeunload', () => {
    window.removeEventListener('resize', onResize);
    window.removeEventListener('pointerdown', unlockStormAudio);
    window.removeEventListener('keydown', unlockStormAudio);
    interaction.dispose();
    props.dispose();
    cameraController.dispose();
    lighting.dispose();
    horde.dispose();
    wasteland.dispose();
    mats.dispose();
    audio.dispose();
    hud.dispose();
    scene.dispose();
    engine.dispose();
  });
}

bootstrap().catch((err) => {
  console.error('Gagal menginisialisasi adegan 3D:', err);
  const statusEl = document.getElementById('loader-status');
  if (statusEl) {
    statusEl.textContent = `Gagal memuat 3D: ${err instanceof Error ? err.message : String(err)}`;
  }
});
