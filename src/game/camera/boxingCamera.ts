import * as THREE from 'three';
import { RING_SURFACE_Y } from '../arena/boxingArena';

export type CameraMode = 'menu' | 'showcase' | 'fight' | 'knockdown' | 'victory';

export class BoxingCameraController {
  private camera: THREE.PerspectiveCamera;
  private targetPos = new THREE.Vector3(0, 2.8, 6.2);
  private targetLook = new THREE.Vector3(0, 1.85, 0);
  private currentLook = new THREE.Vector3(0, 1.85, 0);
  private userYawOffset = 0;
  private userPitchOffset = 0;
  private shakeStrength = 0;
  private orbitAngle = 0;

  // Scratch vectors to avoid per-frame allocations
  private _mid = new THREE.Vector3();
  private _diff = new THREE.Vector3();
  private _perp = new THREE.Vector3();

  constructor(camera: THREE.PerspectiveCamera) {
    this.camera = camera;
    this.camera.position.copy(this.targetPos);
    this.camera.lookAt(this.currentLook);
  }

  addUserOrbit(deltaYaw: number, deltaPitch: number): void {
    this.userYawOffset = THREE.MathUtils.clamp(this.userYawOffset + deltaYaw, -1.25, 1.25);
    this.userPitchOffset = THREE.MathUtils.clamp(this.userPitchOffset + deltaPitch, -0.25, 0.45);
  }

  addShake(intensity: number): void {
    this.shakeStrength = Math.min(0.28, this.shakeStrength + intensity);
  }

  resetUserOrbit(): void {
    this.userYawOffset = 0;
    this.userPitchOffset = 0;
  }

  update(
    dt: number,
    elapsed: number,
    mode: CameraMode,
    pPos: THREE.Vector3,
    oPos: THREE.Vector3,
    focusPos?: THREE.Vector3,
  ): void {
    let dampLambda = 6.0;

    if (mode === 'menu') {
      // Sweeping dramatic ring broadcast pan for title screen
      this.orbitAngle += dt * 0.14;
      const r = 5.4;
      this.targetPos.set(
        Math.sin(this.orbitAngle) * r,
        RING_SURFACE_Y + 1.85 + Math.sin(elapsed * 0.4) * 0.18,
        Math.cos(this.orbitAngle) * r,
      );
      this.targetLook.set(0, RING_SURFACE_Y + 1.15, 0);
      dampLambda = 4.0;
    } else if (mode === 'showcase') {
      // Close-up flattering 3/4 portrait showcase for Fighter Selection
      this.targetPos.set(0.28, RING_SURFACE_Y + 1.28, 3.05);
      this.targetLook.set(0.0, RING_SURFACE_Y + 0.98, 0.0);
      dampLambda = 7.0;
    } else if (mode === 'knockdown' && focusPos) {
      // Low dramatic ringside orbit around knocked down boxer
      this.orbitAngle += dt * 0.42;
      const r = 2.95;
      this.targetPos.set(
        focusPos.x + Math.cos(this.orbitAngle) * r,
        RING_SURFACE_Y + 1.18,
        focusPos.z + Math.sin(this.orbitAngle) * r,
      );
      this.targetLook.set(focusPos.x, RING_SURFACE_Y + 0.55, focusPos.z);
      dampLambda = 4.2;
    } else if (mode === 'victory' && focusPos) {
      this.orbitAngle += dt * 0.34;
      const r = 3.25;
      this.targetPos.set(
        focusPos.x + Math.cos(this.orbitAngle) * r,
        RING_SURFACE_Y + 1.55,
        focusPos.z + Math.sin(this.orbitAngle) * r,
      );
      this.targetLook.set(focusPos.x, RING_SURFACE_Y + 1.15, focusPos.z);
      dampLambda = 4.0;
    } else {
      // Active Fight broadcast 3rd-person camera framing both fighters side-by-side cleanly
      this._mid.addVectors(pPos, oPos).multiplyScalar(0.5);
      this._diff.subVectors(oPos, pPos);
      this._diff.y = 0;
      const dist = this._diff.length();
      if (dist > 0.01) this._diff.divideScalar(dist);
      else this._diff.set(1, 0, 0);

      // Perpendicular camera vector angled slightly behind player's side for clear punch telegraphing
      this._perp.set(-this._diff.z, 0, this._diff.x);
      if (this._perp.z < 0) this._perp.negate();

      // Rotate slightly by user drag offset
      const angle = this.userYawOffset - 0.28;
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);
      const camDirX = this._perp.x * cosA - this._perp.z * sinA;
      const camDirZ = this._perp.x * sinA + this._perp.z * cosA;

      // Dynamic zoom: tighter on inside exchanges, wider when circling
      const camDist = THREE.MathUtils.clamp(3.35 + dist * 0.65, 3.6, 5.25);
      const camHeight = RING_SURFACE_Y + 1.58 + this.userPitchOffset * 1.15 + dist * 0.08;

      this.targetPos.set(
        this._mid.x + camDirX * camDist,
        camHeight,
        this._mid.z + camDirZ * camDist,
      );

      // Gentle outer clamp so camera stays cleanly inside arena bowl
      const maxR = 6.2;
      const horizR = Math.hypot(this.targetPos.x, this.targetPos.z);
      if (horizR > maxR) {
        const s = maxR / horizR;
        this.targetPos.x *= s;
        this.targetPos.z *= s;
      }

      this.targetLook.set(
        this._mid.x,
        RING_SURFACE_Y + 1.16,
        this._mid.z,
      );
      dampLambda = 6.5;
    }

    // Smooth exponential damping
    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.targetPos.x, dampLambda, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, this.targetPos.y, dampLambda, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, this.targetPos.z, dampLambda, dt);

    this.currentLook.x = THREE.MathUtils.damp(this.currentLook.x, this.targetLook.x, dampLambda + 1.2, dt);
    this.currentLook.y = THREE.MathUtils.damp(this.currentLook.y, this.targetLook.y, dampLambda + 1.2, dt);
    this.currentLook.z = THREE.MathUtils.damp(this.currentLook.z, this.targetLook.z, dampLambda + 1.2, dt);

    // Apply decaying impact screen shake
    if (this.shakeStrength > 0.002) {
      this.camera.position.x += (Math.random() - 0.5) * this.shakeStrength;
      this.camera.position.y += (Math.random() - 0.5) * this.shakeStrength * 0.7;
      this.shakeStrength = THREE.MathUtils.damp(this.shakeStrength, 0, 14, dt);
    } else {
      this.shakeStrength = 0;
    }

    this.camera.lookAt(this.currentLook);
  }
}
