import {
  FreeCameraMouseInput,
  Scene,
  UniversalCamera,
  Vector3,
} from '@babylonjs/core';
import { StationId } from '../data/portfolioData';
import { SHACK_BOUNDS } from '../scene/shack';

interface CameraPreset {
  position: Vector3;
  target: Vector3;
  /** Extra pullback distance (meters) on narrow/portrait viewports so full wall/desk stays in frame */
  portraitPullback: number;
}

const STATION_PRESETS: Record<StationId, CameraPreset> = {
  overview: {
    position: new Vector3(-0.22, 1.66, -2.05),
    target: new Vector3(0.12, 1.48, 2.8),
    portraitPullback: 0.52,
  },
  workbench: {
    position: new Vector3(1.16, 1.68, 0.62),
    target: new Vector3(3.45, 1.64, 0.62),
    portraitPullback: 1.22,
  },
  corkboard: {
    position: new Vector3(-2.64, 1.7, 1.46),
    target: new Vector3(-2.64, 1.69, 3.07),
    portraitPullback: 0.72,
  },
  toolrack: {
    position: new Vector3(-1.12, 1.62, 1.72),
    target: new Vector3(-3.48, 1.58, 1.72),
    portraitPullback: 1.22,
  },
  radio: {
    position: new Vector3(1.52, 1.28, 1.04),
    target: new Vector3(2.94, 0.94, 2.02),
    portraitPullback: 0.55,
  },
  window: {
    position: new Vector3(-0.22, 1.64, 1.88),
    target: new Vector3(0.55, 1.44, 7.6),
    portraitPullback: 0.45,
  },
  windowLeft: {
    position: new Vector3(-2.12, 1.66, -1.48),
    target: new Vector3(-6.4, 1.48, -1.2),
    portraitPullback: 0.55,
  },
  windowRight: {
    position: new Vector3(2.12, 1.66, -1.75),
    target: new Vector3(6.4, 1.48, -2.05),
    portraitPullback: 0.55,
  },
};

export interface CameraController {
  camera: UniversalCamera;
  focusStation: (station: StationId) => void;
  getCurrentStation: () => StationId;
  getFocusDistance: () => number;
  setMoveInput: (x: number, y: number) => void;
  update: (dt: number) => void;
  dispose: () => void;
}

export function createCameraController(
  scene: Scene,
  canvas: HTMLCanvasElement,
  onStationChange?: (station: StationId) => void,
  isInputBlocked?: () => boolean
): CameraController {
  const start = STATION_PRESETS.overview;
  const camera = new UniversalCamera('survivorCam', start.position.clone(), scene);
  camera.setTarget(start.target.clone());
  camera.minZ = 0.08;
  camera.maxZ = 95;
  camera.fov = 0.96;
  camera.inertia = 0.72;
  camera.angularSensibility = 2400;
  camera.attachControl(canvas, true);

  // Disable Babylon's default touch input (which moves forward on 1-finger drag and clips through walls)
  // and keep mouse input strictly for desktop mouse pointers while handling touch look cleanly below.
  camera.inputs.removeByType('FreeCameraTouchInput');
  const mouseInput = camera.inputs.attached.mouse as FreeCameraMouseInput | undefined;
  if (mouseInput) {
    mouseInput.touchEnabled = false;
  }

  // Disable built-in arrow/WASD camera movement so we handle clamped interior walking cleanly
  camera.keysUp = [];
  camera.keysDown = [];
  camera.keysLeft = [];
  camera.keysRight = [];

  let currentStation: StationId = 'overview';

  // Compute aspect-adaptive FOV & station camera position so mobile portrait & tablet frames stay wide & uncropped
  const getPortraitFactor = (): number => {
    const w = canvas.clientWidth || window.innerWidth || 1280;
    const h = canvas.clientHeight || window.innerHeight || 720;
    const aspect = w / Math.max(1, h);
    // 0 on widescreen desktop (>= 1.38), ramps smoothly to 1 on narrow portrait mobile (<= 0.50)
    return Math.max(0, Math.min(1, (1.38 - aspect) / (1.38 - 0.5)));
  };

  const getResponsivePresetPos = (station: StationId): Vector3 => {
    const preset = STATION_PRESETS[station];
    const pf = getPortraitFactor();
    if (pf <= 0.01) return preset.position.clone();

    const away = preset.position.subtract(preset.target);
    away.y = 0;
    const len = away.length();
    if (len < 0.001) return preset.position.clone();
    away.scaleInPlace((preset.portraitPullback * pf) / len);

    const out = preset.position.add(away);
    // Clamp safely inside the interior walls so camera never clips outside the shack
    out.x = Math.max(-2.95, Math.min(2.95, out.x));
    out.z = Math.max(-2.72, Math.min(2.62, out.z));
    return out;
  };

  const applyResponsiveFov = () => {
    const pf = getPortraitFactor();
    // Medium-format 50mm framing: 0.88 rad (~50.4 deg) on desktop -> 1.28 rad on narrow mobile portrait
    camera.fov = 0.88 + pf * 0.4;
  };

  applyResponsiveFov();
  camera.position.copyFrom(getResponsivePresetPos('overview'));
  camera.setTarget(start.target.clone());

  // Transition animation state
  let isTransitioning = false;
  let transElapsed = 0;
  const transDuration = 0.85;
  const fromPos = new Vector3();
  const toPos = new Vector3();
  let fromRotX = 0;
  let fromRotY = 0;
  let toRotX = 0;
  let toRotY = 0;

  // WASD + Virtual Touch Joystick movement state
  const keysPressed = new Set<string>();
  let joyX = 0;
  let joyY = 0;
  const moveSpeed = 2.15;
  const eyeHeight = 1.66;
  let walkBobTime = 0;

  // Dedicated smooth single-finger touch-to-look state (works simultaneously with left-thumb joystick)
  let lookPointerId: number | null = null;
  let lastTouchX = 0;
  let lastTouchY = 0;
  let touchVelYaw = 0;
  let touchVelPitch = 0;

  const normalizeAngleDelta = (from: number, to: number): number => {
    let diff = (to - from) % (Math.PI * 2);
    if (diff > Math.PI) diff -= Math.PI * 2;
    if (diff < -Math.PI) diff += Math.PI * 2;
    return from + diff;
  };

  const computeTargetRotation = (pos: Vector3, target: Vector3): { rx: number; ry: number } => {
    const dir = target.subtract(pos).normalize();
    const ry = Math.atan2(dir.x, dir.z);
    const rx = -Math.asin(Math.max(-0.98, Math.min(0.98, dir.y)));
    return { rx, ry };
  };

  const focusStation = (station: StationId) => {
    const preset = STATION_PRESETS[station];
    const responsivePos = getResponsivePresetPos(station);
    currentStation = station;

    fromPos.copyFrom(camera.position);
    toPos.copyFrom(responsivePos);

    fromRotX = camera.rotation.x;
    fromRotY = camera.rotation.y;
    const goalRot = computeTargetRotation(responsivePos, preset.target);
    toRotX = goalRot.rx;
    toRotY = normalizeAngleDelta(fromRotY, goalRot.ry);

    touchVelYaw = 0;
    touchVelPitch = 0;
    transElapsed = 0;
    isTransitioning = true;
    onStationChange?.(station);
  };

  const setMoveInput = (x: number, y: number) => {
    joyX = Math.max(-1, Math.min(1, x));
    joyY = Math.max(-1, Math.min(1, y));
    if ((Math.abs(joyX) > 0.1 || Math.abs(joyY) > 0.1) && currentStation !== 'overview' && !isTransitioning) {
      currentStation = 'overview';
      onStationChange?.('overview');
    }
  };

  const onPointerDown = (e: PointerEvent) => {
    if (e.pointerType !== 'touch' || isInputBlocked?.()) return;
    if (lookPointerId === null) {
      lookPointerId = e.pointerId;
      lastTouchX = e.clientX;
      lastTouchY = e.clientY;
      touchVelYaw = 0;
      touchVelPitch = 0;
    }
  };

  const onPointerMove = (e: PointerEvent) => {
    if (e.pointerType !== 'touch' || e.pointerId !== lookPointerId) return;
    if (isInputBlocked?.()) {
      lookPointerId = null;
      return;
    }
    const dx = e.clientX - lastTouchX;
    const dy = e.clientY - lastTouchY;
    lastTouchX = e.clientX;
    lastTouchY = e.clientY;

    if (isTransitioning && Math.hypot(dx, dy) > 4) {
      isTransitioning = false;
    }

    // Scale angular speed by viewport shortest side so phones & tablets feel equally natural
    const minDim = Math.max(320, Math.min(canvas.clientWidth || 390, canvas.clientHeight || 720));
    const sens = 2.15 / minDim;
    const dYaw = dx * sens;
    const dPitch = dy * sens;
    camera.rotation.y += dYaw;
    camera.rotation.x += dPitch;
    touchVelYaw = dYaw;
    touchVelPitch = dPitch;
  };

  const onPointerUpOrCancel = (e: PointerEvent) => {
    if (e.pointerId === lookPointerId) {
      lookPointerId = null;
    }
  };

  const onResizeViewport = () => {
    applyResponsiveFov();
    // Re-frame the active station cleanly when rotating mobile/tablet between portrait & landscape
    if (currentStation !== 'overview' && !isTransitioning) {
      const preset = STATION_PRESETS[currentStation];
      const nextPos = getResponsivePresetPos(currentStation);
      fromPos.copyFrom(camera.position);
      toPos.copyFrom(nextPos);
      fromRotX = camera.rotation.x;
      fromRotY = camera.rotation.y;
      const goalRot = computeTargetRotation(nextPos, preset.target);
      toRotX = goalRot.rx;
      toRotY = normalizeAngleDelta(fromRotY, goalRot.ry);
      transElapsed = 0;
      isTransitioning = true;
    }
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    if (isInputBlocked?.()) return;
    const k = e.key.toLowerCase();
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
      keysPressed.add(k);
      // Walking while inspecting exits inspection smoothly
      if (currentStation !== 'overview' && !isTransitioning) {
        currentStation = 'overview';
        onStationChange?.('overview');
      }
      isTransitioning = false;
    }
  };

  const onKeyUp = (e: KeyboardEvent) => {
    keysPressed.delete(e.key.toLowerCase());
  };

  const onBlur = () => {
    keysPressed.clear();
    joyX = 0;
    joyY = 0;
    lookPointerId = null;
    touchVelYaw = 0;
    touchVelPitch = 0;
  };

  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove, { passive: true });
  window.addEventListener('pointerup', onPointerUpOrCancel);
  window.addEventListener('pointercancel', onPointerUpOrCancel);
  window.addEventListener('resize', onResizeViewport);
  window.addEventListener('orientationchange', onResizeViewport);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);

  const easeOutExpo = (x: number): number =>
    x >= 1 ? 1 : 1 - Math.pow(2, -10 * x);

  const update = (dt: number) => {
    if (isTransitioning) {
      transElapsed += dt;
      const t = Math.min(1, transElapsed / transDuration);
      const k = easeOutExpo(t);

      Vector3.LerpToRef(fromPos, toPos, k, camera.position);
      camera.rotation.x = fromRotX + (toRotX - fromRotX) * k;
      camera.rotation.y = fromRotY + (toRotY - fromRotY) * k;
      camera.rotation.z = 0;

      if (t >= 1) {
        isTransitioning = false;
      }
      return;
    }

    // Apply smooth inertia glide after lifting touch finger
    if (lookPointerId === null && (Math.abs(touchVelYaw) > 0.0001 || Math.abs(touchVelPitch) > 0.0001)) {
      const damp = Math.pow(0.0015, dt);
      touchVelYaw *= damp;
      touchVelPitch *= damp;
      camera.rotation.y += touchVelYaw;
      camera.rotation.x += touchVelPitch;
    }

    // Clamp pitch so the visitor never flips upside down
    const maxPitch = Math.PI * 0.42;
    if (camera.rotation.x > maxPitch) camera.rotation.x = maxPitch;
    if (camera.rotation.x < -maxPitch) camera.rotation.x = -maxPitch;

    // Free interior walking when in overview mode (WASD + Touch Joystick)
    if (currentStation === 'overview') {
      let forwardInput = joyY;
      let rightInput = joyX;
      if (keysPressed.has('w') || keysPressed.has('arrowup')) forwardInput += 1;
      if (keysPressed.has('s') || keysPressed.has('arrowdown')) forwardInput -= 1;
      if (keysPressed.has('d') || keysPressed.has('arrowright')) rightInput += 1;
      if (keysPressed.has('a') || keysPressed.has('arrowleft')) rightInput -= 1;

      const mag = Math.hypot(forwardInput, rightInput);
      if (mag > 0.04) {
        const clampedMag = Math.min(1, mag);
        const nf = forwardInput / mag;
        const nr = rightInput / mag;
        const yaw = camera.rotation.y;
        const fx = Math.sin(yaw);
        const fz = Math.cos(yaw);
        const rx = Math.cos(yaw);
        const rz = -Math.sin(yaw);

        const mx = (fx * nf + rx * nr) * moveSpeed * clampedMag * dt;
        const mz = (fz * nf + rz * nr) * moveSpeed * clampedMag * dt;

        camera.position.x = Math.max(
          SHACK_BOUNDS.minX,
          Math.min(SHACK_BOUNDS.maxX, camera.position.x + mx)
        );
        camera.position.z = Math.max(
          SHACK_BOUNDS.minZ,
          Math.min(SHACK_BOUNDS.maxZ, camera.position.z + mz)
        );

        walkBobTime += dt * 7.5 * clampedMag;
        camera.position.y = eyeHeight + Math.sin(walkBobTime) * 0.028 * clampedMag;
      } else {
        // Gentle idle breathing settling back to eye height
        camera.position.y += (eyeHeight - camera.position.y) * Math.min(1, dt * 6);
      }
    }
  };

  const getFocusDistance = (): number => {
    const preset = STATION_PRESETS[currentStation];
    return Vector3.Distance(camera.position, preset.target);
  };

  return {
    camera,
    focusStation,
    getCurrentStation: () => currentStation,
    getFocusDistance,
    setMoveInput,
    update,
    dispose: () => {
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUpOrCancel);
      window.removeEventListener('pointercancel', onPointerUpOrCancel);
      window.removeEventListener('resize', onResizeViewport);
      window.removeEventListener('orientationchange', onResizeViewport);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      camera.dispose();
    },
  };
}
