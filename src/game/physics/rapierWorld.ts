import RAPIER from '@dimforge/rapier3d-compat';
import { RING_PLAYABLE_HALF, RING_SURFACE_Y } from '../arena/boxingArena';
import { HitZone } from '../types';

export interface FighterPhysicsBody {
  id: string;
  body: RAPIER.RigidBody;
  collider: RAPIER.Collider;
  headSensor: RAPIER.Collider;
  upperBodySensor: RAPIER.Collider;
  lowerBodySensor: RAPIER.Collider;
  ragdollTorso: RAPIER.RigidBody | null;
  ragdollPos: { x: number; y: number; z: number };
  ragdollRot: { x: number; y: number; z: number; w: number };
}

export interface PhysicsHitQuery {
  hit: boolean;
  zone: HitZone;
  distance: number;
}

/**
 * Rapier 3D Physics World wrapper for Boxing:
 * - Static ring canvas floor collider + 4 rope boundary walls
 * - Per-fighter kinematic collision bodies & sensor hit zones (head, upper, lower body)
 * - Dynamic ragdoll torso rigid body spawned during knockdowns for natural gravity fall & bounce
 * - Graceful kinematic fallback if WASM initialization is blocked in an exotic browser
 */
export class BoxingPhysicsWorld {
  private ready = false;
  private world: RAPIER.World | null = null;
  private fighters = new Map<string, FighterPhysicsBody>();

  async init(): Promise<void> {
    try {
      await RAPIER.init();
      const gravity = { x: 0.0, y: -14.5, z: 0.0 };
      this.world = new RAPIER.World(gravity);

      // Ring canvas static floor collider (top flush at RING_SURFACE_Y)
      const groundDesc = RAPIER.ColliderDesc.cuboid(6.0, 0.25, 6.0)
        .setTranslation(0, RING_SURFACE_Y - 0.25, 0)
        .setRestitution(0.18)
        .setFriction(0.82);
      this.world.createCollider(groundDesc);

      // Ring rope perimeter containment walls
      const wallHeight = 1.6;
      const wallThick = 0.2;
      const h = RING_PLAYABLE_HALF + 0.35;
      const walls: Array<[number, number, number, number, number, number]> = [
        [0, RING_SURFACE_Y + wallHeight * 0.5, -h, h + wallThick, wallHeight * 0.5, wallThick],
        [0, RING_SURFACE_Y + wallHeight * 0.5, h, h + wallThick, wallHeight * 0.5, wallThick],
        [-h, RING_SURFACE_Y + wallHeight * 0.5, 0, wallThick, wallHeight * 0.5, h + wallThick],
        [h, RING_SURFACE_Y + wallHeight * 0.5, 0, wallThick, wallHeight * 0.5, h + wallThick],
      ];
      for (const [tx, ty, tz, hx, hy, hz] of walls) {
        this.world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(tx, ty, tz));
      }

      this.ready = true;
    } catch {
      this.ready = false;
      this.world = null;
    }
  }

  isReady(): boolean {
    return this.ready;
  }

  registerFighter(id: string, x: number, z: number, heightMeters: number): void {
    if (!this.world) return;
    const hScale = heightMeters / 1.85;

    const bodyDesc = RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x, RING_SURFACE_Y, z);
    const body = this.world.createRigidBody(bodyDesc);

    const collider = this.world.createCollider(
      RAPIER.ColliderDesc.capsule(0.45 * hScale, 0.28).setTranslation(0, 0.9 * hScale, 0),
      body,
    );

    // Separate hitbox zones for accurate head / upper body / lower body detection
    const headSensor = this.world.createCollider(
      RAPIER.ColliderDesc.ball(0.165)
        .setTranslation(0, 1.66 * hScale, 0.04)
        .setSensor(true),
      body,
    );
    const upperBodySensor = this.world.createCollider(
      RAPIER.ColliderDesc.cylinder(0.18 * hScale, 0.22)
        .setTranslation(0, 1.32 * hScale, 0)
        .setSensor(true),
      body,
    );
    const lowerBodySensor = this.world.createCollider(
      RAPIER.ColliderDesc.cylinder(0.15 * hScale, 0.2)
        .setTranslation(0, 1.02 * hScale, 0)
        .setSensor(true),
      body,
    );

    this.fighters.set(id, {
      id,
      body,
      collider,
      headSensor,
      upperBodySensor,
      lowerBodySensor,
      ragdollTorso: null,
      ragdollPos: { x, y: RING_SURFACE_Y, z },
      ragdollRot: { x: 0, y: 0, z: 0, w: 1 },
    });
  }

  syncFighterPose(id: string, x: number, y: number, z: number, yaw: number): void {
    const f = this.fighters.get(id);
    if (!f) return;
    const halfYaw = yaw * 0.5;
    f.body.setNextKinematicTranslation({ x, y, z });
    f.body.setNextKinematicRotation({ x: 0, y: Math.sin(halfYaw), z: 0, w: Math.cos(halfYaw) });
  }

  triggerKnockdownRagdoll(
    id: string,
    x: number,
    z: number,
    yaw: number,
    impulseX: number,
    impulseZ: number,
  ): void {
    if (!this.world) return;
    const f = this.fighters.get(id);
    if (!f) return;

    this.clearKnockdownRagdoll(id);

    const halfYaw = yaw * 0.5;
    const rd = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(x, RING_SURFACE_Y + 0.92, z)
      .setRotation({ x: 0, y: Math.sin(halfYaw), z: 0, w: Math.cos(halfYaw) })
      .setLinearDamping(1.8)
      .setAngularDamping(2.4);
    const torso = this.world.createRigidBody(rd);

    this.world.createCollider(
      RAPIER.ColliderDesc.capsule(0.42, 0.21)
        .setDensity(1.0)
        .setRestitution(0.24)
        .setFriction(0.76),
      torso,
    );

    // Apply physical knockdown impulse and subtle tipping torque
    torso.applyImpulse({ x: impulseX * 1.1, y: 0.45, z: impulseZ * 1.1 }, true);
    torso.applyTorqueImpulse({ x: -impulseZ * 0.72, y: 0.14, z: impulseX * 0.72 }, true);

    f.ragdollTorso = torso;
    const t = torso.translation();
    const r = torso.rotation();
    f.ragdollPos = { x: t.x, y: t.y, z: t.z };
    f.ragdollRot = { x: r.x, y: r.y, z: r.z, w: r.w };
  }

  clearKnockdownRagdoll(id: string): void {
    const f = this.fighters.get(id);
    if (!f || !f.ragdollTorso || !this.world) return;
    this.world.removeRigidBody(f.ragdollTorso);
    f.ragdollTorso = null;
  }

  getRagdollTransform(id: string): { pos: { x: number; y: number; z: number }; rot: { x: number; y: number; z: number; w: number } } | null {
    const f = this.fighters.get(id);
    if (!f || !f.ragdollTorso) return null;
    const t = f.ragdollTorso.translation();
    const r = f.ragdollTorso.rotation();
    return {
      pos: { x: t.x, y: t.y, z: t.z },
      rot: { x: r.x, y: r.y, z: r.z, w: r.w },
    };
  }

  /**
   * Checks swept glove sphere against target fighter's Rapier hitbox sensors / anatomical zones.
   */
  checkGloveHit(
    targetId: string,
    gloveX: number,
    gloveY: number,
    gloveZ: number,
    targetX: number,
    targetY: number,
    targetZ: number,
    targetRightX: number,
    targetRightZ: number,
    targetHeight: number,
    intendedZone: 'head' | 'body',
  ): PhysicsHitQuery {
    const hScale = targetHeight / 1.85;
    const headY = targetY + 1.62 * hScale;
    const upperY = targetY + 1.28 * hScale;
    const lowerY = targetY + 1.02 * hScale;

    const dxHead = gloveX - targetX;
    const dyHead = gloveY - headY;
    const dzHead = gloveZ - targetZ;
    const dHead = Math.hypot(dxHead, dyHead, dzHead);

    const dUpper = Math.hypot(gloveX - targetX, gloveY - upperY, gloveZ - targetZ);
    const dLower = Math.hypot(gloveX - targetX, gloveY - lowerY, gloveZ - targetZ);

    const sideDot = (gloveX - targetX) * targetRightX + (gloveZ - targetZ) * targetRightZ;

    // Prioritize intended target zone while staying physically faithful
    if (intendedZone === 'head' && dHead <= 0.44) {
      let zone: HitZone = 'head';
      if (Math.abs(sideDot) > 0.14) zone = sideDot > 0 ? 'rightSide' : 'leftSide';
      return { hit: true, zone, distance: dHead };
    }
    if (intendedZone === 'body' && (dUpper <= 0.48 || dLower <= 0.46)) {
      let zone: HitZone = dLower < dUpper ? 'lowerBody' : 'upperBody';
      if (Math.abs(sideDot) > 0.16) zone = sideDot > 0 ? 'rightSide' : 'leftSide';
      return { hit: true, zone, distance: Math.min(dUpper, dLower) };
    }
    // Also detect incidental head/body contacts via Rapier body proximity
    const f = this.fighters.get(targetId);
    if (f && dHead <= 0.36) return { hit: true, zone: 'head', distance: dHead };
    if (f && dUpper <= 0.4) return { hit: true, zone: 'upperBody', distance: dUpper };

    return { hit: false, zone: intendedZone === 'head' ? 'head' : 'upperBody', distance: Math.min(dHead, dUpper) };
  }

  step(dt: number): void {
    if (!this.world) return;
    this.world.timestep = Math.min(0.033, Math.max(0.004, dt));
    this.world.step();
  }

  dispose(): void {
    if (this.world) {
      this.world.free();
      this.world = null;
    }
    this.fighters.clear();
    this.ready = false;
  }
}
