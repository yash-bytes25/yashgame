import * as THREE from 'three';
import { FighterRig } from '../characters/fighterRig';
import { FighterState, PunchType } from '../types';

export interface FighterAnimContext {
  state: FighterState;
  stance: 'orthodox' | 'southpaw';
  elapsed: number;
  moveSpeed: number; // 0..1
  moveLocalX: number; // -1..1
  moveLocalY: number; // -1..1
  activePunch: PunchType | null;
  punchProgress: number; // 0..1 normalized across windup->active->recovery
  windupRatio: number;
  activeEndRatio: number;
  hitReactTimer: number; // >0 when recoiling
  hitReactSide: -1 | 0 | 1; // left/center/right
  hitReactHeight: 'head' | 'body';
  dodgeDir: number; // -1 left, 0 back, 1 right
  dodgeProgress: number; // 0..1
  knockdownProgress: number; // 0..1
  getupProgress: number; // 0..1
  staminaRatio: number; // 0..1
  balanceRatio: number; // 0..1
}

// Helper for smooth damped bone rotation
function dampRot(
  obj: THREE.Object3D,
  tx: number,
  ty: number,
  tz: number,
  lambda: number,
  dt: number,
) {
  obj.rotation.x = THREE.MathUtils.damp(obj.rotation.x, tx, lambda, dt);
  obj.rotation.y = THREE.MathUtils.damp(obj.rotation.y, ty, lambda, dt);
  obj.rotation.z = THREE.MathUtils.damp(obj.rotation.z, tz, lambda, dt);
}

/**
 * Procedural skeletal boxing animator:
 * Drives all 20 required motions with hip/torso torque, shoulder rotation,
 * elbow articulation, foot placement grounded at Y=0 relative to rig root,
 * and smooth exponential damping between every state transition.
 */
export function updateFighterAnimation(rig: FighterRig, ctx: FighterAnimContext, dt: number): void {
  const b = rig.bones;
  const t = ctx.elapsed;
  const mirror = ctx.stance === 'southpaw' ? -1 : 1;
  const hScale = rig.profile.appearance.heightMeters / 1.85;
  const breath = Math.sin(t * (2.6 + (1 - ctx.staminaRatio) * 2.2));
  const bounce = Math.abs(Math.sin(t * (3.1 + ctx.moveSpeed * 4.5)));

  // Baseline neutral boxing guard targets (orthodox faces +Z)
  let tiltX = 0;
  let tiltY = 0;
  let tiltZ = 0;
  let pelvisY = 0.91 * hScale - bounce * (0.022 + ctx.moveSpeed * 0.018);
  let pelvisRotY = mirror * -0.26; // bladed boxing stance angle
  let spineX = 0.14 + (1 - ctx.staminaRatio) * 0.06;
  let spineY = 0;
  let spineZ = 0;
  let chestX = 0.06 + breath * 0.022;
  let chestY = mirror * 0.12;
  let chestZ = 0;
  let neckX = -0.1;
  let neckY = mirror * 0.14;
  let headX = -0.05;
  let headY = 0;
  let headZ = 0;

  // Arms in classic tight boxing guard protecting chin & ribs
  let lUpperX = -0.92;
  let lUpperY = 0.24;
  let lUpperZ = 0.22;
  let lForeX = -1.72;
  let lForeY = -0.18;
  let lForeZ = 0;

  let rUpperX = -1.04;
  let rUpperY = -0.28;
  let rUpperZ = -0.2;
  let rForeX = -1.82;
  let rForeY = 0.2;
  let rForeZ = 0;

  // Southpaw flips lead/rear guard cleanly
  if (ctx.stance === 'southpaw') {
    [lUpperX, rUpperX] = [rUpperX, lUpperX];
    [lUpperY, rUpperY] = [-rUpperY, -lUpperY];
    [lUpperZ, rUpperZ] = [-rUpperZ, -lUpperZ];
    [lForeX, rForeX] = [rForeX, lForeX];
    [lForeY, rForeY] = [-rForeY, -lForeY];
  }

  // Legs (athletic crouched knees, staggered base)
  const stride = Math.sin(t * 7.5) * ctx.moveSpeed;
  const latSwing = Math.cos(t * 7.5) * ctx.moveSpeed * ctx.moveLocalX;
  let lHipX = -0.28 - (mirror > 0 ? 0.14 : -0.12) + stride * 0.24 * ctx.moveLocalY;
  let lHipZ = 0.09 + latSwing * 0.08;
  let lShinX = 0.34 - stride * 0.14;
  let lFootX = -0.08;

  let rHipX = -0.18 + (mirror > 0 ? 0.14 : -0.12) - stride * 0.24 * ctx.moveLocalY;
  let rHipZ = -0.09 - latSwing * 0.08;
  let rShinX = 0.32 + stride * 0.14;
  let rFootX = -0.14;

  // Subtle rhythm weave in idle
  chestZ += Math.sin(t * 1.9) * 0.032;
  chestY += Math.sin(t * 1.45) * 0.04;
  lUpperX += Math.sin(t * 3.8) * 0.05;
  rUpperX += Math.cos(t * 3.8) * 0.05;

  // Footwork lean toward movement direction
  if (ctx.moveSpeed > 0.05) {
    spineX += ctx.moveLocalY * 0.08 * ctx.moveSpeed;
    spineZ -= ctx.moveLocalX * 0.08 * ctx.moveSpeed;
  }

  let lambda = 16;

  // --- BLOCKING (High tight earmuff guard) ---
  if (ctx.state === 'blocking') {
    pelvisY -= 0.035;
    spineX = 0.24;
    headX = 0.18;
    neckX = 0.08;
    lUpperX = -1.48;
    lUpperY = 0.36;
    lUpperZ = 0.14;
    lForeX = -1.92;
    lForeY = -0.45;

    rUpperX = -1.48;
    rUpperY = -0.36;
    rUpperZ = -0.14;
    rForeX = -1.92;
    rForeY = 0.45;
    lHipX -= 0.08;
    rHipX -= 0.08;
    lShinX += 0.16;
    rShinX += 0.16;
    lambda = 22;
  }

  // --- DODGING / HEAD SLIPPING ---
  if (ctx.state === 'dodging' || ctx.state === 'slipping') {
    const p = Math.sin(ctx.dodgeProgress * Math.PI);
    if (ctx.dodgeDir === 0) {
      // Back weave / duck
      pelvisY -= p * 0.16;
      spineX = -0.16 * p + 0.08;
      lHipX -= 0.22 * p;
      rHipX -= 0.2 * p;
      lShinX += 0.36 * p;
      rShinX += 0.36 * p;
      lUpperX = -1.2;
      rUpperX = -1.2;
    } else {
      // Lateral head slip left/right
      pelvisY -= p * 0.11;
      spineZ = ctx.dodgeDir * -0.44 * p;
      spineX = 0.32 * p;
      chestY = ctx.dodgeDir * -0.25 * p;
      lHipX -= 0.14 * p;
      rHipX -= 0.14 * p;
      lShinX += 0.24 * p;
      rShinX += 0.24 * p;
    }
    lambda = 24;
  }

  // --- PUNCHING (All 8 visually distinct boxing techniques with full kinetic chain) ---
  if (ctx.state === 'punching' && ctx.activePunch) {
    const u = ctx.punchProgress;
    const w = ctx.windupRatio;
    const a = ctx.activeEndRatio;
    // Smooth curve: 0 -> 1 on windup/extension -> 0 on recovery
    let ext = 0;
    let load = 0;
    if (u < w) {
      load = u / Math.max(0.01, w);
    } else if (u < a) {
      const f = (u - w) / Math.max(0.01, a - w);
      ext = Math.sin(f * Math.PI * 0.5);
      load = 1 - f;
    } else {
      const f = (u - a) / Math.max(0.01, 1 - a);
      ext = Math.cos(f * Math.PI * 0.5);
    }

    lambda = 28;
    switch (ctx.activePunch) {
      case 'jab':
        pelvisRotY = -0.22 - ext * 0.18;
        chestY = 0.14 - ext * 0.36 + load * 0.1;
        spineX = 0.16 + ext * 0.12;
        headX = 0.04;
        headY = ext * 0.22;
        lUpperX = -0.92 - ext * 0.72 + load * 0.08;
        lUpperY = 0.2 - ext * 0.26;
        lUpperZ = 0.2 - ext * 0.14;
        lForeX = -1.72 + ext * 1.56;
        lForeY = -0.1 + ext * 0.1;
        // Rear hand tight to chin
        rUpperX = -1.25;
        rForeX = -1.96;
        break;

      case 'cross':
        pelvisRotY = -0.26 + ext * 0.62 - load * 0.26;
        chestY = 0.05 + ext * 0.68 - load * 0.3;
        spineX = 0.18 + ext * 0.18;
        headX = 0.08;
        headY = -ext * 0.42;
        rUpperX = -1.04 - ext * 0.66 + load * 0.18;
        rUpperY = -0.24 + ext * 0.32;
        rUpperZ = -0.18 + ext * 0.12;
        rForeX = -1.82 + ext * 1.66;
        rForeY = 0.16 - ext * 0.14;
        // Lead hand snaps back to guard cheek
        lUpperX = -1.28;
        lForeX = -1.96;
        pelvisY -= ext * 0.03;
        break;

      case 'leftHook':
        pelvisRotY = -0.1 + load * 0.36 - ext * 0.64;
        chestY = load * 0.42 - ext * 0.74;
        chestZ = ext * -0.12;
        spineX = 0.18 + ext * 0.1;
        lUpperX = -1.52 + load * 0.18;
        lUpperY = 0.92 * load - ext * 0.98;
        lUpperZ = 0.92 - ext * 0.32;
        lForeX = -1.54 + ext * 0.28;
        lForeY = 0.12;
        rUpperX = -1.28;
        rForeX = -1.95;
        break;

      case 'rightHook':
        pelvisRotY = -0.22 - load * 0.38 + ext * 0.68;
        chestY = -load * 0.44 + ext * 0.78;
        chestZ = ext * 0.12;
        spineX = 0.2 + ext * 0.1;
        rUpperX = -1.52 + load * 0.18;
        rUpperY = -0.92 * load + ext * 0.98;
        rUpperZ = -0.92 + ext * 0.32;
        rForeX = -1.54 + ext * 0.28;
        rForeY = -0.12;
        lUpperX = -1.28;
        lForeX = -1.95;
        break;

      case 'leftUppercut':
        pelvisY -= load * 0.11 - ext * 0.08;
        pelvisRotY = load * 0.28 - ext * 0.48;
        chestY = load * 0.32 - ext * 0.56;
        spineX = 0.24 * load - ext * 0.16;
        lUpperX = -0.35 * load - ext * 1.15;
        lUpperY = 0.18 - ext * 0.2;
        lUpperZ = 0.24;
        lForeX = -1.45 - ext * 0.38;
        rUpperX = -1.28;
        rForeX = -1.95;
        lShinX += load * 0.22;
        rShinX += load * 0.18;
        break;

      case 'rightUppercut':
        pelvisY -= load * 0.12 - ext * 0.09;
        pelvisRotY = -load * 0.32 + ext * 0.54;
        chestY = -load * 0.36 + ext * 0.62;
        spineX = 0.26 * load - ext * 0.18;
        rUpperX = -0.35 * load - ext * 1.18;
        rUpperY = -0.18 + ext * 0.2;
        rUpperZ = -0.24;
        rForeX = -1.45 - ext * 0.38;
        lUpperX = -1.28;
        lForeX = -1.95;
        lShinX += load * 0.2;
        rShinX += load * 0.22;
        break;

      case 'bodyJab':
        pelvisY -= ext * 0.18 + load * 0.06;
        spineX = 0.36 + ext * 0.18;
        chestY = -ext * 0.28;
        lUpperX = -0.82 - ext * 0.54;
        lUpperY = 0.18 - ext * 0.22;
        lForeX = -1.6 + ext * 1.38;
        rUpperX = -1.25;
        rForeX = -1.95;
        lShinX += ext * 0.28;
        rShinX += ext * 0.24;
        break;

      case 'bodyHook':
        pelvisY -= ext * 0.16 + load * 0.08;
        pelvisRotY = -load * 0.34 + ext * 0.58;
        spineX = 0.38 + ext * 0.1;
        chestY = -load * 0.36 + ext * 0.68;
        rUpperX = -1.04 + load * 0.18;
        rUpperY = -0.85 * load + ext * 0.85;
        rUpperZ = -0.78 + ext * 0.26;
        rForeX = -1.52 + ext * 0.34;
        lUpperX = -1.25;
        lForeX = -1.95;
        lShinX += ext * 0.26;
        rShinX += ext * 0.24;
        break;
    }
  }

  // --- HIT REACTION (Directional head snap / body fold) ---
  if (ctx.hitReactTimer > 0) {
    const snap = Math.min(1, ctx.hitReactTimer * 5.2);
    if (ctx.hitReactHeight === 'head') {
      headX = -0.46 * snap;
      neckX = -0.32 * snap;
      headY = ctx.hitReactSide * 0.68 * snap;
      headZ = ctx.hitReactSide * -0.28 * snap;
      chestX = -0.24 * snap;
      chestY += ctx.hitReactSide * 0.24 * snap;
      spineX = -0.1 * snap;
      lUpperX += 0.24 * snap;
      rUpperX += 0.24 * snap;
    } else {
      // Body shot fold & gasp
      pelvisY -= 0.08 * snap;
      spineX = 0.48 * snap;
      chestX = 0.26 * snap;
      headX = 0.24 * snap;
      rUpperX = -0.88;
      lUpperX = -0.88;
    }
    lambda = 30;
  }

  // --- STUNNED / ROCKED ---
  if (ctx.state === 'stunned') {
    const wobble = Math.sin(t * 7.2);
    chestZ = wobble * 0.14;
    headZ = -wobble * 0.2;
    headX = 0.16;
    spineX = 0.24;
    pelvisY -= 0.04;
    lUpperX = -0.68;
    rUpperX = -0.68;
    lForeX = -1.25;
    rForeX = -1.25;
    lambda = 10;
  }

  // --- KNOCKDOWN (Natural collapse backward/side onto canvas) ---
  if (ctx.state === 'knockdown' || ctx.state === 'defeated') {
    const k = THREE.MathUtils.smoothstep(ctx.knockdownProgress, 0, 1);
    tiltX = -k * (Math.PI * 0.49);
    tiltZ = k * 0.18;
    pelvisY = THREE.MathUtils.lerp(0.91 * hScale, 0.21, k);
    spineX = -0.12 * k;
    headX = 0.3 * k;
    lUpperX = -0.3 * k;
    lUpperZ = 0.9 * k;
    lForeX = -0.45 * k;
    rUpperX = -0.18 * k;
    rUpperZ = -0.8 * k;
    rForeX = -0.55 * k;
    lHipX = -0.14 * k;
    lShinX = 0.28 * k;
    rHipX = -0.06 * k;
    rShinX = 0.12 * k;
    lambda = 14;
  }

  // --- GET UP ---
  if (ctx.state === 'getup') {
    const g = ctx.getupProgress;
    const fallBack = 1 - THREE.MathUtils.smoothstep(g, 0, 0.92);
    tiltX = -fallBack * (Math.PI * 0.49);
    pelvisY = THREE.MathUtils.lerp(0.22, 0.91 * hScale, THREE.MathUtils.smoothstep(g, 0.1, 1));
    spineX = Math.sin(g * Math.PI) * 0.52;
    lShinX = Math.sin(g * Math.PI) * 0.72 + 0.28;
    rShinX = Math.sin(g * Math.PI) * 0.56 + 0.28;
    lUpperX = -0.92 * g - 0.3 * (1 - g);
    rUpperX = -1.04 * g - 0.3 * (1 - g);
    lambda = 12;
  }

  // --- VICTORY CELEBRATION ---
  if (ctx.state === 'victory') {
    const cheer = Math.sin(t * 5.2) * 0.08;
    pelvisY = 0.93 * hScale + Math.abs(Math.sin(t * 3.6)) * 0.05;
    pelvisRotY = 0;
    spineX = -0.08;
    chestY = Math.sin(t * 2.1) * 0.18;
    headX = -0.18;
    lUpperX = -2.65 + cheer;
    lUpperZ = 0.42;
    lForeX = -0.45;
    rUpperX = -2.65 - cheer;
    rUpperZ = -0.42;
    rForeX = -0.45;
    lHipX = -0.05;
    rHipX = -0.05;
    lShinX = 0.08;
    rShinX = 0.08;
    lambda = 10;
  }

  // Apply smoothly damped rotations & grounded pelvis height
  dampRot(b.bodyTilt, tiltX, tiltY, tiltZ, lambda, dt);
  b.pelvis.position.y = THREE.MathUtils.damp(b.pelvis.position.y, pelvisY, lambda, dt);
  dampRot(b.pelvis, 0, pelvisRotY, 0, lambda, dt);
  dampRot(b.spine, spineX, spineY, spineZ, lambda, dt);
  dampRot(b.chest, chestX, chestY, chestZ, lambda, dt);
  dampRot(b.neck, neckX, neckY, 0, lambda, dt);
  dampRot(b.head, headX, headY, headZ, lambda, dt);

  dampRot(b.leftUpperArm, lUpperX, lUpperY, lUpperZ, lambda, dt);
  dampRot(b.leftForearm, lForeX, lForeY, lForeZ, lambda, dt);
  dampRot(b.rightUpperArm, rUpperX, rUpperY, rUpperZ, lambda, dt);
  dampRot(b.rightForearm, rForeX, rForeY, rForeZ, lambda, dt);

  dampRot(b.leftHip, lHipX, 0, lHipZ, lambda, dt);
  dampRot(b.leftShin, lShinX, 0, 0, lambda, dt);
  dampRot(b.leftFoot, lFootX, 0, 0, lambda, dt);

  dampRot(b.rightHip, rHipX, 0, rHipZ, lambda, dt);
  dampRot(b.rightShin, rShinX, 0, 0, lambda, dt);
  dampRot(b.rightFoot, rFootX, 0, 0, lambda, dt);
}

/**
 * Showcase idle pose for Character Selection rotating preview
 */
export function updateShowcaseAnimation(rig: FighterRig, elapsed: number, dt: number): void {
  const ctx: FighterAnimContext = {
    state: 'idle',
    stance: rig.profile.stance,
    elapsed,
    moveSpeed: 0,
    moveLocalX: 0,
    moveLocalY: 0,
    activePunch: null,
    punchProgress: 0,
    windupRatio: 0.3,
    activeEndRatio: 0.6,
    hitReactTimer: 0,
    hitReactSide: 0,
    hitReactHeight: 'head',
    dodgeDir: 0,
    dodgeProgress: 0,
    knockdownProgress: 0,
    getupProgress: 0,
    staminaRatio: 1,
    balanceRatio: 1,
  };
  updateFighterAnimation(rig, ctx, dt);
}
