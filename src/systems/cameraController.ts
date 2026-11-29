import { Scene, UniversalCamera, Vector3 } from '@babylonjs/core';
import { StationId } from '../data/portfolioData';
import { SHACK_BOUNDS } from '../scene/shack';

interface CameraPreset {
  position: Vector3;
  target: Vector3;
}

// Carefully composed viewpoints:
// - overview: framed inside the shack so workbench+tools (right), tool rack+corkboard (left),
//   and wide barricaded window with zombies & burning barrel (front-center) are all immediately visible!
// - stations: framed slightly off-center-left so the right slide-in drawer doesn't block the 3D subject.
const STATION_PRESETS: Record<StationId, CameraPreset> = {
  overview: {
    position: new Vector3(-0.22, 1.66, -2.05),
    target: new Vector3(0.12, 1.48, 2.8),
  },
  workbench: {
    position: new Vector3(1.16, 1.68, 0.62),
    target: new Vector3(3.45, 1.64, 0.62),
  },
  corkboard: {
    position: new Vector3(-2.64, 1.7, 1.46),
    target: new Vector3(-2.64, 1.69, 3.07),
  },
  toolrack: {
    position: new Vector3(-1.12, 1.62, 1.72),
    target: new Vector3(-3.48, 1.58, 1.72),
  },
  radio: {
    position: new Vector3(1.52, 1.28, 1.04),
    target: new Vector3(2.94, 0.94, 2.02),
  },
  window: {
    position: new Vector3(-0.22, 1.64, 1.88),
    target: new Vector3(0.55, 1.44, 7.6),
  },
  windowLeft: {
    position: new Vector3(-2.12, 1.66, -1.48),
    target: new Vector3(-6.4, 1.48, -1.2),
  },
  windowRight: {
    position: new Vector3(2.12, 1.66, -1.75),
    target: new Vector3(6.4, 1.48, -2.05),
  },
};

export interface CameraController {
  camera: UniversalCamera;
  focusStation: (station: StationId) => void;
  getCurrentStation: () => StationId;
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
  camera.fov = 0.96; // slightly wide cinematic interior FOV (~55 deg vertical)
  camera.inertia = 0.72;
  camera.angularSensibility = 2400;
  camera.attachControl(canvas, true);

  // Disable built-in arrow/WASD camera movement so we handle clamped interior walking cleanly
  camera.keysUp = [];
  camera.keysDown = [];
  camera.keysLeft = [];
  camera.keysRight = [];

  let currentStation: StationId = 'overview';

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

  // WASD movement state
  const keysPressed = new Set<string>();
  const moveSpeed = 2.15;
  const eyeHeight = 1.66;
  let walkBobTime = 0;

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
    currentStation = station;

    fromPos.copyFrom(camera.position);
    toPos.copyFrom(preset.position);

    fromRotX = camera.rotation.x;
    fromRotY = camera.rotation.y;
    const goalRot = computeTargetRotation(preset.position, preset.target);
    toRotX = goalRot.rx;
    toRotY = normalizeAngleDelta(fromRotY, goalRot.ry);

    transElapsed = 0;
    isTransitioning = true;
    onStationChange?.(station);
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
  };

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

    // Clamp pitch so the visitor never flips upside down
    const maxPitch = Math.PI * 0.42;
    if (camera.rotation.x > maxPitch) camera.rotation.x = maxPitch;
    if (camera.rotation.x < -maxPitch) camera.rotation.x = -maxPitch;

    // Free interior walking when in overview mode
    if (currentStation === 'overview') {
      let forwardInput = 0;
      let rightInput = 0;
      if (keysPressed.has('w') || keysPressed.has('arrowup')) forwardInput += 1;
      if (keysPressed.has('s') || keysPressed.has('arrowdown')) forwardInput -= 1;
      if (keysPressed.has('d') || keysPressed.has('arrowright')) rightInput += 1;
      if (keysPressed.has('a') || keysPressed.has('arrowleft')) rightInput -= 1;

      if (forwardInput !== 0 || rightInput !== 0) {
        const yaw = camera.rotation.y;
        const fx = Math.sin(yaw);
        const fz = Math.cos(yaw);
        const rx = Math.cos(yaw);
        const rz = -Math.sin(yaw);

        let mx = fx * forwardInput + rx * rightInput;
        let mz = fz * forwardInput + rz * rightInput;
        const len = Math.hypot(mx, mz) || 1;
        mx = (mx / len) * moveSpeed * dt;
        mz = (mz / len) * moveSpeed * dt;

        camera.position.x = Math.max(
          SHACK_BOUNDS.minX,
          Math.min(SHACK_BOUNDS.maxX, camera.position.x + mx)
        );
        camera.position.z = Math.max(
          SHACK_BOUNDS.minZ,
          Math.min(SHACK_BOUNDS.maxZ, camera.position.z + mz)
        );

        walkBobTime += dt * 7.5;
        camera.position.y = eyeHeight + Math.sin(walkBobTime) * 0.028;
      } else {
        // Gentle idle breathing settling back to eye height
        camera.position.y += (eyeHeight - camera.position.y) * Math.min(1, dt * 6);
      }
    }
  };

  return {
    camera,
    focusStation,
    getCurrentStation: () => currentStation,
    update,
    dispose: () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      camera.dispose();
    },
  };
}
