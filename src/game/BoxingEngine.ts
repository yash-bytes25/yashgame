import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { FighterAI } from './ai/fighterAI';
import { updateFighterAnimation, updateShowcaseAnimation } from './animations/boxingAnimations';
import {
  ArenaHandles,
  buildBoxingArena,
  RING_PLAYABLE_HALF,
  RING_SURFACE_Y,
} from './arena/boxingArena';
import { BoxingCameraController, CameraMode } from './camera/boxingCamera';
import { buildFighterRig, FighterRig } from './characters/fighterRig';
import { getFighterById } from './characters/roster';
import { buildRefereeRig, RefereeRig } from './characters/refereeRig';
import {
  createEmptyStats,
  getPunchDuration,
  PUNCH_SPECS,
  resolvePunchImpact,
  scoreRoundTenPoint,
} from './combat/combatSystem';
import { BoxingPhysicsWorld } from './physics/rapierWorld';
import {
  FighterMatchStats,
  FighterProfile,
  FighterState,
  GameMode,
  GraphicsQuality,
  HitZone,
  HudSnapshot,
  MatchResult,
  MatchSettings,
  PunchType,
  RoundScore,
} from './types';
import { SoundEngine } from '../systems/audio/soundEngine';
import { InputManager } from '../systems/input/inputManager';

interface FighterRuntime {
  id: 'player' | 'opponent';
  profile: FighterProfile;
  rig: FighterRig;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  yaw: number;
  health: number;
  maxHealth: number;
  stamina: number;
  maxStamina: number;
  balance: number;
  state: FighterState;
  activePunch: PunchType | null;
  punchElapsed: number;
  punchTotal: number;
  punchWindup: number;
  punchActiveEnd: number;
  punchHitResolved: boolean;
  prevGlovePos: THREE.Vector3;
  dodgeTimer: number;
  dodgeDuration: number;
  dodgeDir: number;
  hitReactTimer: number;
  hitReactSide: -1 | 0 | 1;
  hitReactHeight: 'head' | 'body';
  hitFlashTimer: number;
  stunTimer: number;
  comboCount: number;
  comboResetTimer: number;
  roundKnockdowns: number;
  totalKnockdowns: number;
  roundDamageDealt: number;
  knockdownTimer: number;
  getupTimer: number;
  footstepTimer: number;
  stats: FighterMatchStats;
}

interface SweatParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onPauseRequest: () => void;
  onMatchComplete: (result: MatchResult) => void;
  onWebglError: (err: string) => void;
}

const isSoftwareGl = (() => {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
})();

export class BoxingEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private camCtrl!: BoxingCameraController;
  private arena!: ArenaHandles;
  private referee!: RefereeRig;
  private physics = new BoxingPhysicsWorld();
  private sound = new SoundEngine();
  public input = new InputManager();
  private ai = new FighterAI();

  private player: FighterRuntime | null = null;
  private opponent: FighterRuntime | null = null;
  private showcaseRig: FighterRig | null = null;
  private showcaseYaw = 0.25;
  private showcaseDragging = false;
  private showcaseLastX = 0;

  private sweatParticles: SweatParticle[] = [];
  private sweatGeo = new THREE.SphereGeometry(0.016, 6, 5);
  private sweatMat = new THREE.MeshBasicMaterial({
    color: 0xeaf4ff,
    transparent: true,
    opacity: 0.78,
  });

  private settings: MatchSettings;
  private mode: GameMode = 'quick';
  private sceneMode: 'menu' | 'showcase' | 'match' = 'menu';
  private paused = false;
  private frameId = 0;
  private disposed = false;
  private clock = new THREE.Clock();
  private elapsed = 0;
  private hudEmitTimer = 0;
  private hitStopTimer = 0;
  private crowdExcitement = 0.15;

  // Match state
  private phase: HudSnapshot['phase'] = 'intro';
  private phaseTimer = 0;
  private round = 1;
  private timeRemaining = 180;
  private matchElapsed = 0;
  private scores: RoundScore[] = [];
  private knockdownTarget: 'player' | 'opponent' | null = null;
  private knockdownCount = 0;
  private knockdownCountAccum = 0;
  private playerRecoveryProgress = 0;
  private bannerText: string | null = null;
  private bannerTone: HudSnapshot['bannerTone'] = 'gold';
  private calloutText: string | null = null;
  private calloutTimer = 0;
  private calloutId = 0;
  private practiceLastPunch: string | null = null;
  private practiceLastDamage = 0;
  private practiceLastZone: HitZone | null = null;

  // Scratch vectors (zero GC allocations in loop)
  private _v1 = new THREE.Vector3();
  private _v2 = new THREE.Vector3();
  private _v3 = new THREE.Vector3();
  private _v4 = new THREE.Vector3();
  private _q1 = new THREE.Quaternion();

  constructor(container: HTMLElement, settings: MatchSettings, callbacks: EngineCallbacks) {
    this.container = container;
    this.settings = { ...settings };
    this.callbacks = callbacks;

    this.initScene();
    void this.physics.init();
    this.initSweatPool();
    this.bindEvents();
    this.loadMenuFighters('venky-knight', 'mohan-warrior');
    this.startLoop();
  }

  private initScene(): void {
    try {
      this.renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      this.callbacks.onWebglError('WebGL is unavailable on this device or browser.');
      return;
    }

    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(this.getPixelRatioForQuality(this.settings.graphicsQuality));
    this.renderer.shadowMap.enabled = !isSoftwareGl && this.settings.graphicsQuality !== 'low';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h);
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x07090d);
    this.scene.fog = new THREE.FogExp2(0x07090d, 0.036);

    // Mandatory studio environment reflection map (RoomEnvironment + PMREMGenerator)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(46, w / h, 0.1, 80);
    this.camCtrl = new BoxingCameraController(this.camera);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.arena = buildBoxingArena(maxAniso, isSoftwareGl);
    this.scene.add(this.arena.group);

    this.referee = buildRefereeRig();
    this.referee.root.position.set(0, RING_SURFACE_Y, -1.65);
    this.scene.add(this.referee.root);

    this.sound.setVolumes(this.settings.masterVolume, this.settings.crowdVolume);

    if (!isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  private getPixelRatioForQuality(q: GraphicsQuality): number {
    if (isSoftwareGl) return 1;
    const dpr = window.devicePixelRatio || 1;
    if (q === 'low') return Math.min(dpr, 1.0);
    if (q === 'medium') return Math.min(dpr, 1.5);
    return Math.min(dpr, 2.0);
  }

  private initSweatPool(): void {
    for (let i = 0; i < 24; i++) {
      const m = new THREE.Mesh(this.sweatGeo, this.sweatMat);
      m.visible = false;
      this.scene.add(m);
      this.sweatParticles.push({
        mesh: m,
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 0.45,
      });
    }
  }

  private spawnSweatBurst(origin: THREE.Vector3, dirX: number, dirZ: number, count: number): void {
    let spawned = 0;
    for (const p of this.sweatParticles) {
      if (p.life > 0) continue;
      p.mesh.position.copy(origin);
      p.mesh.visible = true;
      p.vel.set(
        dirX * (1.8 + Math.random() * 2.2) + (Math.random() - 0.5) * 1.4,
        1.1 + Math.random() * 1.6,
        dirZ * (1.8 + Math.random() * 2.2) + (Math.random() - 0.5) * 1.4,
      );
      p.life = 0.28 + Math.random() * 0.25;
      p.maxLife = p.life;
      spawned++;
      if (spawned >= count) break;
    }
  }

  private updateSweatParticles(dt: number): void {
    for (const p of this.sweatParticles) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.mesh.visible = false;
        continue;
      }
      p.vel.y -= 9.2 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      const s = Math.max(0.1, p.life / p.maxLife);
      p.mesh.scale.setScalar(s);
    }
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored);

    // Showcase drag rotation
    this.container.addEventListener('pointerdown', this.handleShowcaseDown);
    window.addEventListener('pointermove', this.handleShowcaseMove);
    window.addEventListener('pointerup', this.handleShowcaseUp);

    this.input.attach(
      this.container,
      () => {
        if (this.sceneMode === 'match') {
          this.callbacks.onPauseRequest();
        }
      },
      (dx, dy) => {
        if (this.sceneMode === 'match' && !this.paused) {
          this.camCtrl.addUserOrbit(
            -dx * 0.005 * this.settings.cameraSensitivity,
            dy * 0.003 * this.settings.cameraSensitivity,
          );
        }
      },
    );
  }

  private handleShowcaseDown = (e: PointerEvent): void => {
    if (this.sceneMode !== 'showcase') return;
    this.showcaseDragging = true;
    this.showcaseLastX = e.clientX;
  };

  private handleShowcaseMove = (e: PointerEvent): void => {
    if (!this.showcaseDragging || this.sceneMode !== 'showcase') return;
    const dx = e.clientX - this.showcaseLastX;
    this.showcaseLastX = e.clientX;
    this.showcaseYaw += dx * 0.011;
  };

  private handleShowcaseUp = (): void => {
    this.showcaseDragging = false;
  };

  private handleResize = (): void => {
    if (this.disposed || !this.renderer) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(this.getPixelRatioForQuality(this.settings.graphicsQuality));
  };

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.paused = true;
  };

  private handleContextRestored = (): void => {
    this.paused = false;
  };

  private clearFighters(): void {
    if (this.player) {
      this.scene.remove(this.player.rig.bones.root);
      this.player.rig.dispose();
      this.player = null;
    }
    if (this.opponent) {
      this.scene.remove(this.opponent.rig.bones.root);
      this.opponent.rig.dispose();
      this.opponent = null;
    }
  }

  private clearShowcase(): void {
    if (this.showcaseRig) {
      this.scene.remove(this.showcaseRig.bones.root);
      this.showcaseRig.dispose();
      this.showcaseRig = null;
    }
  }

  private createRuntime(
    id: 'player' | 'opponent',
    profileId: string,
    x: number,
    z: number,
    corner: 'red' | 'blue',
  ): FighterRuntime {
    const profile = getFighterById(profileId);
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const rig = buildFighterRig(profile, maxAniso, corner);
    const pos = new THREE.Vector3(x, RING_SURFACE_Y, z);
    rig.bones.root.position.copy(pos);
    this.scene.add(rig.bones.root);

    const maxHealth = 100 + (profile.attributes.recovery - 75) * 0.65;
    const maxStamina = 100 + (profile.attributes.stamina - 75) * 0.9;

    this.physics.registerFighter(id, x, z, profile.appearance.heightMeters);

    return {
      id,
      profile,
      rig,
      pos,
      vel: new THREE.Vector3(),
      yaw: id === 'player' ? Math.PI * 0.5 : -Math.PI * 0.5,
      health: maxHealth,
      maxHealth,
      stamina: maxStamina,
      maxStamina,
      balance: 100,
      state: 'idle',
      activePunch: null,
      punchElapsed: 0,
      punchTotal: 0.4,
      punchWindup: 0.1,
      punchActiveEnd: 0.25,
      punchHitResolved: false,
      prevGlovePos: new THREE.Vector3(),
      dodgeTimer: 0,
      dodgeDuration: 0.34,
      dodgeDir: 0,
      hitReactTimer: 0,
      hitReactSide: 0,
      hitReactHeight: 'head',
      hitFlashTimer: 0,
      stunTimer: 0,
      comboCount: 0,
      comboResetTimer: 0,
      roundKnockdowns: 0,
      totalKnockdowns: 0,
      roundDamageDealt: 0,
      knockdownTimer: 0,
      getupTimer: 0,
      footstepTimer: 0,
      stats: createEmptyStats(),
    };
  }

  public loadMenuFighters(playerId: string, opponentId: string): void {
    if (
      this.sceneMode === 'menu' &&
      this.player?.profile.id === playerId &&
      this.opponent?.profile.id === opponentId
    ) {
      return;
    }
    this.clearShowcase();
    this.clearFighters();
    this.sceneMode = 'menu';
    this.paused = false;
    this.referee.root.visible = true;
    this.player = this.createRuntime('player', playerId, -0.95, 0.25, 'red');
    this.opponent = this.createRuntime('opponent', opponentId, 0.95, -0.25, 'blue');
    this.arena.scoreboard.update(1, this.settings.totalRounds, this.settings.roundDuration, this.player.profile.name, this.opponent.profile.name, 100, 100);
  }

  public showCharacterPreview(fighterId: string): void {
    this.clearFighters();
    this.clearShowcase();
    this.sceneMode = 'showcase';
    this.paused = false;
    this.referee.root.visible = false;
    const profile = getFighterById(fighterId);
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.showcaseRig = buildFighterRig(profile, maxAniso, 'none');
    this.showcaseRig.bones.root.position.set(0, RING_SURFACE_Y, 0);
    this.showcaseRig.bones.root.rotation.y = this.showcaseYaw;
    this.showcaseRig.setSweatLevel(0.24);
    this.scene.add(this.showcaseRig.bones.root);
  }

  public startMatch(playerId: string, opponentId: string, mode: GameMode): void {
    this.sound.unlock();
    this.clearShowcase();
    this.clearFighters();
    this.sceneMode = 'match';
    this.mode = mode;
    this.paused = false;
    this.referee.root.visible = true;
    this.camCtrl.resetUserOrbit();

    this.player = this.createRuntime('player', playerId, -1.15, 0.45, 'red');
    this.opponent = this.createRuntime('opponent', opponentId, 1.15, -0.45, 'blue');
    this.ai.reset();

    this.round = 1;
    this.timeRemaining = mode === 'practice' ? 999 : this.settings.roundDuration;
    this.matchElapsed = 0;
    this.scores = [];
    this.knockdownTarget = null;
    this.knockdownCount = 0;
    this.playerRecoveryProgress = 0;
    this.phase = 'intro';
    this.phaseTimer = 1.65;
    this.bannerText = mode === 'practice' ? 'PRACTICE RING' : `ROUND 1`;
    this.bannerTone = 'gold';
    this.calloutText = null;
    this.practiceLastPunch = null;
    this.practiceLastDamage = 0;
    this.practiceLastZone = null;
    this.crowdExcitement = 0.25;
    this.sound.playBell(1);
    this.emitHud();
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
  }

  public applySettings(next: MatchSettings): void {
    this.settings = { ...next };
    this.sound.setVolumes(next.masterVolume, next.crowdVolume);
    if (this.renderer) {
      this.renderer.setPixelRatio(this.getPixelRatioForQuality(next.graphicsQuality));
      this.renderer.shadowMap.enabled = !isSoftwareGl && next.graphicsQuality !== 'low';
      this.arena.setQuality(next.graphicsQuality, isSoftwareGl);
    }
  }

  private resetPositionsForRound(): void {
    if (!this.player || !this.opponent) return;
    this.player.pos.set(-1.15, RING_SURFACE_Y, 0.4);
    this.opponent.pos.set(1.15, RING_SURFACE_Y, -0.4);
    this.player.vel.set(0, 0, 0);
    this.opponent.vel.set(0, 0, 0);
    this.player.state = 'idle';
    this.opponent.state = 'idle';
    this.player.activePunch = null;
    this.opponent.activePunch = null;
    this.player.stunTimer = 0;
    this.opponent.stunTimer = 0;
    this.player.roundKnockdowns = 0;
    this.opponent.roundKnockdowns = 0;
    this.player.roundDamageDealt = 0;
    this.opponent.roundDamageDealt = 0;
    this.player.balance = 100;
    this.opponent.balance = 100;
    this.physics.clearKnockdownRagdoll('player');
    this.physics.clearKnockdownRagdoll('opponent');
  }

  private startPunch(f: FighterRuntime, type: PunchType): void {
    const spec = PUNCH_SPECS[type];
    const cost = this.mode === 'practice' && f.id === 'player' ? 0 : spec.staminaCost;
    if (f.stamina < Math.max(4, cost * 0.45)) return;

    f.stamina = Math.max(0, f.stamina - cost);
    f.state = 'punching';
    f.activePunch = type;
    const dur = getPunchDuration(spec, f.profile.attributes.speed);
    f.punchElapsed = 0;
    f.punchTotal = dur.total;
    f.punchWindup = dur.windup;
    f.punchActiveEnd = dur.windup + dur.active;
    f.punchHitResolved = false;
    f.stats.punchesThrown += 1;

    const marker = spec.side === 'left' ? f.rig.gloveLeftHitMarker : f.rig.gloveRightHitMarker;
    marker.getWorldPosition(f.prevGlovePos);

    this.sound.playWhoosh(spec.baseDamage >= 12);
  }

  private showCallout(text: string): void {
    this.calloutText = text;
    this.calloutTimer = 1.15;
    this.calloutId += 1;
  }

  private updateFighterCombat(
    f: FighterRuntime,
    other: FighterRuntime,
    moveX: number,
    moveY: number,
    wantBlock: boolean,
    wantDodge: boolean,
    dodgeDir: number,
    wantPunch: PunchType | null,
    dt: number,
  ): void {
    // Always face opponent when upright
    const dx = other.pos.x - f.pos.x;
    const dz = other.pos.z - f.pos.z;
    const dist = Math.hypot(dx, dz);
    const targetYaw = Math.atan2(dx, dz);
    if (f.state !== 'knockdown' && f.state !== 'defeated') {
      let deltaYaw = targetYaw - f.yaw;
      while (deltaYaw > Math.PI) deltaYaw -= Math.PI * 2;
      while (deltaYaw < -Math.PI) deltaYaw += Math.PI * 2;
      f.yaw += deltaYaw * (1 - Math.exp(-10 * dt));
    }

    // Decay transient timers
    if (f.hitReactTimer > 0) f.hitReactTimer = Math.max(0, f.hitReactTimer - dt);
    if (f.hitFlashTimer > 0) {
      f.hitFlashTimer = Math.max(0, f.hitFlashTimer - dt);
      f.rig.setHitFlash(f.hitFlashTimer * 4);
    } else {
      f.rig.setHitFlash(0);
    }
    if (f.comboResetTimer > 0) {
      f.comboResetTimer -= dt;
      if (f.comboResetTimer <= 0) f.comboCount = 0;
    }

    // Knockdown / Getup / Defeated / Victory locks
    if (f.state === 'knockdown' || f.state === 'defeated') {
      f.knockdownTimer += dt;
      const rag = this.physics.getRagdollTransform(f.id);
      if (rag) {
        // Subtle horizontal slide settle from Rapier ragdoll impulse
        f.pos.x = THREE.MathUtils.clamp(
          THREE.MathUtils.damp(f.pos.x, rag.pos.x, 4, dt),
          -RING_PLAYABLE_HALF,
          RING_PLAYABLE_HALF,
        );
        f.pos.z = THREE.MathUtils.clamp(
          THREE.MathUtils.damp(f.pos.z, rag.pos.z, 4, dt),
          -RING_PLAYABLE_HALF,
          RING_PLAYABLE_HALF,
        );
      }
      return;
    }

    if (f.state === 'getup') {
      f.getupTimer += dt;
      if (f.getupTimer >= 1.05) {
        f.state = 'idle';
        f.balance = 72;
        f.stunTimer = 0;
        this.physics.clearKnockdownRagdoll(f.id);
      }
      return;
    }

    if (f.state === 'victory') return;

    // Stamina & Balance recovery
    const stamRecRate = (f.state === 'blocking' ? 5.5 : 13.5) * (0.78 + f.profile.attributes.recovery / 160);
    if (f.state !== 'punching' && f.state !== 'dodging') {
      f.stamina = Math.min(f.maxStamina, f.stamina + stamRecRate * dt);
    }
    if (this.mode === 'practice' && f.id === 'player') {
      f.stamina = f.maxStamina;
      f.health = Math.min(f.maxHealth, f.health + 18 * dt);
    }
    if (this.mode === 'practice' && f.id === 'opponent') {
      f.health = Math.min(f.maxHealth, f.health + 14 * dt);
    }
    f.balance = Math.min(100, f.balance + 8.5 * dt);

    // Handle stunned state
    if (f.state === 'stunned') {
      f.stunTimer -= dt;
      if (f.stunTimer <= 0) {
        f.state = 'idle';
      }
      return;
    }

    // Handle active dodge / head slip
    if (f.state === 'dodging' || f.state === 'slipping') {
      f.dodgeTimer += dt;
      const rightX = -Math.cos(f.yaw);
      const rightZ = Math.sin(f.yaw);
      const fwdX = Math.sin(f.yaw);
      const fwdZ = Math.cos(f.yaw);
      const burst = 1.9 * Math.cos((f.dodgeTimer / f.dodgeDuration) * Math.PI * 0.5);
      if (f.dodgeDir === 0) {
        f.pos.x -= fwdX * burst * dt;
        f.pos.z -= fwdZ * burst * dt;
      } else {
        f.pos.x += rightX * f.dodgeDir * burst * dt;
        f.pos.z += rightZ * f.dodgeDir * burst * dt;
      }
      if (f.dodgeTimer >= f.dodgeDuration) {
        f.state = 'idle';
      }
    }

    // Handle active punch progression & swept glove collision
    if (f.state === 'punching' && f.activePunch) {
      f.punchElapsed += dt;
      const spec = PUNCH_SPECS[f.activePunch];
      // Slight forward step torque on punch extension
      if (f.punchElapsed >= f.punchWindup && f.punchElapsed <= f.punchActiveEnd && dist > 0.92) {
        const fwdX = Math.sin(f.yaw);
        const fwdZ = Math.cos(f.yaw);
        f.pos.x += fwdX * 0.62 * dt;
        f.pos.z += fwdZ * 0.62 * dt;
      }

      const marker = spec.side === 'left' ? f.rig.gloveLeftHitMarker : f.rig.gloveRightHitMarker;
      marker.getWorldPosition(this._v1);
      const gloveSpeed = this._v1.distanceTo(f.prevGlovePos) / Math.max(0.004, dt);
      f.prevGlovePos.copy(this._v1);

      if (
        !f.punchHitResolved &&
        f.punchElapsed >= f.punchWindup &&
        f.punchElapsed <= f.punchActiveEnd + 0.04 &&
        other.state !== 'knockdown' &&
        other.state !== 'defeated' &&
        other.state !== 'getup'
      ) {
        const targetRightX = -Math.cos(other.yaw);
        const targetRightZ = Math.sin(other.yaw);
        const hitQ = this.physics.checkGloveHit(
          other.id,
          this._v1.x,
          this._v1.y,
          this._v1.z,
          other.pos.x,
          other.pos.y,
          other.pos.z,
          targetRightX,
          targetRightZ,
          other.profile.appearance.heightMeters,
          spec.targetHeight,
        );

        // Guaranteed responsive feel inside sweet-spot boxing range
        const inReach = dist <= spec.reach * f.profile.appearance.reachScale + 0.08;
        if (hitQ.hit || (inReach && f.punchElapsed >= (f.punchWindup + f.punchActiveEnd) * 0.5)) {
          f.punchHitResolved = true;
          this.handlePunchLanding(f, other, spec.type, hitQ.zone, dist, gloveSpeed);
        }
      }

      if (f.punchElapsed >= f.punchTotal) {
        f.state = 'idle';
        f.activePunch = null;
      }
    }

    // State transitions from idle / moving / blocking
    const canAct = f.state === 'idle' || f.state === 'moving' || f.state === 'blocking';
    if (canAct) {
      if (wantDodge && f.stamina >= 10) {
        f.stamina -= 10;
        f.state = dodgeDir === 0 ? 'dodging' : 'slipping';
        f.dodgeTimer = 0;
        f.dodgeDuration = 0.34;
        f.dodgeDir = dodgeDir;
        f.stats.dodges += 1;
        this.sound.playWhoosh(false);
      } else if (wantPunch) {
        this.startPunch(f, wantPunch);
      } else if (wantBlock) {
        f.state = 'blocking';
      } else {
        f.state = Math.hypot(moveX, moveY) > 0.12 ? 'moving' : 'idle';
      }
    }

    // Locomotion relative to facing direction
    if (f.state === 'idle' || f.state === 'moving' || f.state === 'blocking') {
      const moveMult = f.state === 'blocking' ? 0.45 : 1.0;
      const baseSpeed = (1.9 + (f.profile.attributes.agility / 100) * 1.15) * moveMult;
      const fwdX = Math.sin(f.yaw);
      const fwdZ = Math.cos(f.yaw);
      const rightX = -Math.cos(f.yaw);
      const rightZ = Math.sin(f.yaw);

      const wx = (fwdX * moveY + rightX * moveX) * baseSpeed;
      const wz = (fwdZ * moveY + rightZ * moveX) * baseSpeed;
      f.vel.x = THREE.MathUtils.damp(f.vel.x, wx, 11, dt);
      f.vel.z = THREE.MathUtils.damp(f.vel.z, wz, 11, dt);

      f.pos.x += f.vel.x * dt;
      f.pos.z += f.vel.z * dt;

      if (Math.hypot(f.vel.x, f.vel.z) > 0.85) {
        f.footstepTimer -= dt;
        if (f.footstepTimer <= 0) {
          f.footstepTimer = 0.36;
          this.sound.playFootstep();
        }
      }
    } else {
      f.vel.x = THREE.MathUtils.damp(f.vel.x, 0, 10, dt);
      f.vel.z = THREE.MathUtils.damp(f.vel.z, 0, 10, dt);
      f.pos.x += f.vel.x * dt;
      f.pos.z += f.vel.z * dt;
    }
  }

  private handlePunchLanding(
    attacker: FighterRuntime,
    defender: FighterRuntime,
    type: PunchType,
    zone: HitZone,
    distance: number,
    gloveSpeed: number,
  ): void {
    const spec = PUNCH_SPECS[type];
    const result = resolvePunchImpact({
      spec,
      attacker: attacker.profile,
      defender: defender.profile,
      attackerStaminaRatio: attacker.stamina / attacker.maxStamina,
      defenderState: defender.state,
      defenderBlocking: defender.state === 'blocking',
      defenderDodging: defender.state === 'dodging' || defender.state === 'slipping',
      distance,
      zone,
      comboCount: attacker.comboCount + 1,
      gloveSpeed,
    });

    if (result.dodged) {
      defender.stats.dodges += 1;
      this.sound.playWhoosh(false);
      if (defender.id === 'player') this.showCallout('SLIP');
      return;
    }

    if (!result.connected) return;

    attacker.stats.punchesLanded += 1;
    if (spec.baseDamage >= 11) attacker.stats.powerLanded += 1;
    attacker.stats.damageDealt += result.damage;
    attacker.roundDamageDealt += result.damage;

    defender.stamina = Math.max(0, defender.stamina - result.staminaDamage);
    defender.health = Math.max(0, defender.health - result.damage);
    defender.balance = Math.max(0, defender.balance - result.balanceDamage);

    const impactDirX = Math.sin(attacker.yaw);
    const impactDirZ = Math.cos(attacker.yaw);

    // Push defender naturally (weighted, never flying unnaturally!)
    defender.pos.x += impactDirX * result.knockbackForce;
    defender.pos.z += impactDirZ * result.knockbackForce;

    // Practice telemetry readout
    if (this.mode === 'practice' && attacker.id === 'player') {
      this.practiceLastPunch = spec.label;
      this.practiceLastDamage = Math.round(result.damage * 10) / 10;
      this.practiceLastZone = zone;
    }

    if (result.blocked) {
      defender.stats.blocks += 1;
      defender.hitReactTimer = 0.08;
      this.sound.playPunchImpact(0.55, true, spec.targetHeight === 'body');
      this.camCtrl.addShake(0.025);
      return;
    }

    // Clean hit!
    attacker.comboCount += 1;
    attacker.comboResetTimer = 1.6;
    if (attacker.comboCount > attacker.stats.bestCombo) {
      attacker.stats.bestCombo = attacker.comboCount;
    }

    defender.hitReactTimer = spec.baseDamage >= 12 ? 0.24 : 0.16;
    defender.hitReactSide = spec.side === 'left' ? 1 : -1;
    defender.hitReactHeight = spec.targetHeight;
    defender.hitFlashTimer = 0.22;

    if (result.isCounter) {
      attacker.stats.counters += 1;
      this.showCallout('COUNTER');
      this.hitStopTimer = 0.04;
      this.crowdExcitement = Math.min(1, this.crowdExcitement + 0.35);
      this.sound.swellCrowd(0.85, 1.8);
    } else if (attacker.comboCount >= 3) {
      this.showCallout(`${attacker.comboCount} HIT COMBO`);
      this.crowdExcitement = Math.min(1, this.crowdExcitement + 0.18);
    }

    // Spawn sweat droplets off defender's head/shoulders
    const hitMarker = spec.targetHeight === 'head' ? defender.rig.headHitMarker : defender.rig.chestHitMarker;
    hitMarker.getWorldPosition(this._v2);
    this.spawnSweatBurst(this._v2, impactDirX, impactDirZ, spec.baseDamage >= 12 ? 7 : 3);

    this.sound.playPunchImpact(
      Math.min(1.4, 0.72 + result.damage / 18),
      false,
      spec.targetHeight === 'body',
    );
    this.camCtrl.addShake(Math.min(0.14, 0.032 + result.damage * 0.0045));

    // Evaluate knockdown in non-practice modes
    if (this.mode !== 'practice' && (defender.health <= 0.1 || (defender.balance <= 0.1 && defender.health < defender.maxHealth * 0.45))) {
      this.triggerKnockdown(attacker, defender, impactDirX, impactDirZ);
      return;
    }

    if (result.triggerStun && defender.state !== 'stunned') {
      defender.state = 'stunned';
      defender.stunTimer = 0.65;
      defender.activePunch = null;
      this.showCallout('STUNNED');
    }
  }

  private triggerKnockdown(
    attacker: FighterRuntime,
    defender: FighterRuntime,
    impX: number,
    impZ: number,
  ): void {
    defender.state = 'knockdown';
    defender.activePunch = null;
    defender.knockdownTimer = 0;
    defender.roundKnockdowns += 1;
    defender.totalKnockdowns += 1;
    attacker.stats.knockdowns += 1;

    this.knockdownTarget = defender.id;
    this.knockdownCount = 0;
    this.knockdownCountAccum = 0;
    this.playerRecoveryProgress = 0;
    this.phase = 'knockdown';
    this.bannerText = 'KNOCKDOWN!';
    this.bannerTone = defender.id === 'player' ? 'blue' : 'red';
    this.hitStopTimer = 0.09;
    this.crowdExcitement = 1.0;

    this.physics.triggerKnockdownRagdoll(defender.id, defender.pos.x, defender.pos.z, defender.yaw, impX, impZ);
    this.sound.playKnockdownThud();
    this.camCtrl.addShake(0.22);

    // 3 knockdowns in a single round = TKO!
    if (defender.roundKnockdowns >= 3) {
      this.finishMatch(attacker.id, 'TKO');
    }
  }

  private finishMatch(winner: 'player' | 'opponent' | 'draw', method: MatchResult['method']): void {
    if (!this.player || !this.opponent) return;
    this.phase = method === 'DECISION' ? 'victory' : 'ko';
    this.phaseTimer = 2.6;
    this.bannerText =
      method === 'DECISION'
        ? winner === 'player'
          ? 'VICTORY — DECISION'
          : winner === 'opponent'
          ? 'DEFEAT — DECISION'
          : 'DRAW'
        : method === 'TKO'
        ? 'KNOCKOUT (TKO)'
        : 'KNOCKOUT!';
    this.bannerTone = winner === 'player' ? 'gold' : 'red';

    if (winner === 'player') {
      this.player.state = 'victory';
      if (this.opponent.state !== 'knockdown') this.opponent.state = 'defeated';
    } else if (winner === 'opponent') {
      this.opponent.state = 'victory';
      if (this.player.state !== 'knockdown') this.player.state = 'defeated';
    }

    this.sound.playBell(3);
    this.sound.playVictoryFanfare();

    // Ensure final round is scored if ended on decision
    if (method === 'DECISION' && this.scores.length < this.round) {
      const s = scoreRoundTenPoint(
        this.player.roundDamageDealt,
        this.opponent.roundDamageDealt,
        this.opponent.roundKnockdowns,
        this.player.roundKnockdowns,
      );
      this.scores.push({ round: this.round, player: s.player, opponent: s.opponent });
    }

    const result: MatchResult = {
      winner,
      method,
      roundEnded: this.round,
      durationSeconds: Math.round(this.matchElapsed),
      playerId: this.player.profile.id,
      opponentId: this.opponent.profile.id,
      playerStats: { ...this.player.stats },
      opponentStats: { ...this.opponent.stats },
      scores: [...this.scores],
      mode: this.mode,
    };

    window.setTimeout(() => {
      if (!this.disposed && this.sceneMode === 'match') {
        this.callbacks.onMatchComplete(result);
      }
    }, 2200);
  }

  private resolveFighterSeparationAndRopes(): void {
    if (!this.player || !this.opponent) return;

    // Prevent fighter overlap
    const dx = this.opponent.pos.x - this.player.pos.x;
    const dz = this.opponent.pos.z - this.player.pos.z;
    const d = Math.hypot(dx, dz);
    const minSep = 0.86;
    if (d < minSep && d > 0.001) {
      const push = (minSep - d) * 0.5;
      const nx = dx / d;
      const nz = dz / d;
      this.player.pos.x -= nx * push;
      this.player.pos.z -= nz * push;
      this.opponent.pos.x += nx * push;
      this.opponent.pos.z += nz * push;
    }

    // Clamp against ring ropes and bounce ropes subtly on contact
    for (const f of [this.player, this.opponent]) {
      const limit = RING_PLAYABLE_HALF;
      if (f.pos.x > limit) {
        f.pos.x = limit;
        this.arena.triggerRopeBounce('east', 0.06);
      } else if (f.pos.x < -limit) {
        f.pos.x = -limit;
        this.arena.triggerRopeBounce('west', 0.06);
      }
      if (f.pos.z > limit) {
        f.pos.z = limit;
        this.arena.triggerRopeBounce('south', 0.06);
      } else if (f.pos.z < -limit) {
        f.pos.z = -limit;
        this.arena.triggerRopeBounce('north', 0.06);
      }
    }
  }

  private syncFighterVisuals(f: FighterRuntime, other: FighterRuntime, dt: number): void {
    f.rig.bones.root.position.set(f.pos.x, f.pos.y, f.pos.z);
    f.rig.bones.root.rotation.y = f.yaw;
    this.physics.syncFighterPose(f.id, f.pos.x, f.pos.y, f.pos.z, f.yaw);

    // Sweat ramps up across rounds & stamina loss
    const roundSweat = Math.min(0.65, (this.round - 1) * 0.25 + (1 - f.health / f.maxHealth) * 0.45);
    const staminaSweat = (1 - f.stamina / f.maxStamina) * 0.35;
    f.rig.setSweatLevel(Math.min(1, 0.14 + roundSweat + staminaSweat));

    const speed = Math.min(1, Math.hypot(f.vel.x, f.vel.z) / 2.6);
    const fwdX = Math.sin(f.yaw);
    const fwdZ = Math.cos(f.yaw);
    const rightX = -Math.cos(f.yaw);
    const rightZ = Math.sin(f.yaw);
    const localY = (f.vel.x * fwdX + f.vel.z * fwdZ) / 2.6;
    const localX = (f.vel.x * rightX + f.vel.z * rightZ) / 2.6;

    const pNorm = f.punchTotal > 0 ? Math.min(1, f.punchElapsed / f.punchTotal) : 0;
    const wRatio = f.punchTotal > 0 ? f.punchWindup / f.punchTotal : 0.3;
    const aRatio = f.punchTotal > 0 ? f.punchActiveEnd / f.punchTotal : 0.6;

    updateFighterAnimation(
      f.rig,
      {
        state: f.state,
        stance: f.profile.stance,
        elapsed: this.elapsed,
        moveSpeed: speed,
        moveLocalX: localX,
        moveLocalY: localY,
        activePunch: f.activePunch,
        punchProgress: pNorm,
        windupRatio: wRatio,
        activeEndRatio: aRatio,
        hitReactTimer: f.hitReactTimer,
        hitReactSide: f.hitReactSide,
        hitReactHeight: f.hitReactHeight,
        dodgeDir: f.dodgeDir,
        dodgeProgress: f.dodgeDuration > 0 ? Math.min(1, f.dodgeTimer / f.dodgeDuration) : 0,
        knockdownProgress: Math.min(1, f.knockdownTimer / 0.55),
        getupProgress: Math.min(1, f.getupTimer / 1.05),
        staminaRatio: f.stamina / f.maxStamina,
        balanceRatio: f.balance / 100,
      },
      dt,
    );

    // Keep contact shadow flat on ring canvas
    f.rig.contactShadow.position.y = 0.015;
    void other;
  }

  private emitHud(): void {
    if (!this.player || !this.opponent) return;
    this.callbacks.onHudUpdate({
      phase: this.phase,
      round: this.round,
      totalRounds: this.settings.totalRounds,
      timeRemaining: this.timeRemaining,
      playerHealth: this.player.health,
      playerMaxHealth: this.player.maxHealth,
      playerStamina: this.player.stamina,
      playerMaxStamina: this.player.maxStamina,
      playerBalance: this.player.balance,
      playerState: this.player.state,
      playerCombo: this.player.comboCount,
      playerKnockdowns: this.player.totalKnockdowns,
      opponentHealth: this.opponent.health,
      opponentMaxHealth: this.opponent.maxHealth,
      opponentStamina: this.opponent.stamina,
      opponentMaxStamina: this.opponent.maxStamina,
      opponentBalance: this.opponent.balance,
      opponentState: this.opponent.state,
      opponentCombo: this.opponent.comboCount,
      opponentKnockdowns: this.opponent.totalKnockdowns,
      scores: [...this.scores],
      knockdownTarget: this.knockdownTarget,
      knockdownCount: this.knockdownCount,
      recoveryProgress: this.playerRecoveryProgress,
      bannerText: this.bannerText,
      bannerTone: this.bannerTone,
      calloutText: this.calloutTimer > 0 ? this.calloutText : null,
      calloutId: this.calloutId,
      practiceLastPunch: this.practiceLastPunch,
      practiceLastDamage: this.practiceLastDamage,
      practiceLastZone: this.practiceLastZone,
      playerStats: { ...this.player.stats },
      opponentStats: { ...this.opponent.stats },
    });
  }

  private stepMatch(dt: number): void {
    if (!this.player || !this.opponent) return;

    if (this.calloutTimer > 0) this.calloutTimer = Math.max(0, this.calloutTimer - dt);
    this.crowdExcitement = THREE.MathUtils.damp(this.crowdExcitement, 0.14, 0.45, dt);

    const pInput = this.input.consumeInput();

    if (this.phase === 'intro') {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0.65 && this.phaseTimer > 0.58) {
        this.bannerText = 'FIGHT!';
      }
      if (this.phaseTimer <= 0) {
        this.phase = 'fighting';
        this.bannerText = null;
      }
    } else if (this.phase === 'fighting') {
      this.matchElapsed += dt;
      if (this.mode !== 'practice') {
        this.timeRemaining = Math.max(0, this.timeRemaining - dt);
      }

      const dist = this.player.pos.distanceTo(this.opponent.pos);
      const aiDec = this.ai.update({
        dt,
        difficulty: this.settings.difficulty,
        self: this.opponent.profile,
        selfHealthRatio: this.opponent.health / this.opponent.maxHealth,
        selfStaminaRatio: this.opponent.stamina / this.opponent.maxStamina,
        selfState: this.opponent.state,
        oppHealthRatio: this.player.health / this.player.maxHealth,
        oppStaminaRatio: this.player.stamina / this.player.maxStamina,
        oppState: this.player.state,
        oppPunchType: this.player.activePunch,
        oppPunchProgress:
          this.player.punchTotal > 0 ? this.player.punchElapsed / this.player.punchTotal : 0,
        distance: dist,
        isPracticeMode: this.mode === 'practice',
      });

      this.updateFighterCombat(
        this.player,
        this.opponent,
        pInput.moveX,
        pInput.moveY,
        pInput.blocking,
        pInput.dodgeQueued,
        pInput.dodgeDir,
        pInput.punchQueue,
        dt,
      );
      this.updateFighterCombat(
        this.opponent,
        this.player,
        aiDec.moveX,
        aiDec.moveY,
        aiDec.blocking,
        aiDec.dodge,
        aiDec.dodgeDir,
        aiDec.punch,
        dt,
      );

      this.resolveFighterSeparationAndRopes();

      // Check round end bell
      if (this.mode !== 'practice' && this.timeRemaining <= 0) {
        const s = scoreRoundTenPoint(
          this.player.roundDamageDealt,
          this.opponent.roundDamageDealt,
          this.opponent.roundKnockdowns,
          this.player.roundKnockdowns,
        );
        this.scores.push({ round: this.round, player: s.player, opponent: s.opponent });
        if (this.round >= this.settings.totalRounds) {
          const pTotal = this.scores.reduce((acc, r) => acc + r.player, 0);
          const oTotal = this.scores.reduce((acc, r) => acc + r.opponent, 0);
          const winner = pTotal > oTotal ? 'player' : oTotal > pTotal ? 'opponent' : 'draw';
          this.finishMatch(winner, 'DECISION');
        } else {
          this.phase = 'roundEnd';
          this.phaseTimer = 2.4;
          this.bannerText = `END OF ROUND ${this.round}`;
          this.bannerTone = 'gold';
          this.sound.playBell(3);
        }
      }
    } else if (this.phase === 'roundEnd') {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) {
        this.round += 1;
        this.timeRemaining = this.settings.roundDuration;
        // Corner stool partial recovery between rounds
        this.player.health = Math.min(this.player.maxHealth, this.player.health + 18);
        this.opponent.health = Math.min(this.opponent.maxHealth, this.opponent.health + 18);
        this.player.stamina = Math.min(this.player.maxStamina, this.player.stamina + 42);
        this.opponent.stamina = Math.min(this.opponent.maxStamina, this.opponent.stamina + 42);
        this.resetPositionsForRound();
        this.phase = 'intro';
        this.phaseTimer = 1.5;
        this.bannerText = `ROUND ${this.round}`;
        this.bannerTone = 'gold';
        this.sound.playBell(1);
      }
    } else if (this.phase === 'knockdown' && this.knockdownTarget) {
      const downed = this.knockdownTarget === 'player' ? this.player : this.opponent;
      const standing = this.knockdownTarget === 'player' ? this.opponent : this.player;

      this.knockdownCountAccum += dt;
      if (this.knockdownCountAccum >= 0.92) {
        this.knockdownCountAccum = 0;
        this.knockdownCount += 1;
        this.sound.playRefCountTick();
        if (this.knockdownCount >= 10) {
          this.finishMatch(standing.id, 'KO');
          return;
        }
      }

      if (downed.id === 'player') {
        if (pInput.getupTap || pInput.punchQueue !== null || pInput.dodgeQueued) {
          const boost = 0.14 + (downed.profile.attributes.recovery / 100) * 0.08 - (downed.totalKnockdowns - 1) * 0.03;
          this.playerRecoveryProgress = Math.min(1, this.playerRecoveryProgress + Math.max(0.06, boost));
        }
        // Subtle decay keeps tension
        this.playerRecoveryProgress = Math.max(0, this.playerRecoveryProgress - 0.04 * dt);
        if (this.playerRecoveryProgress >= 1 && this.knockdownCount >= 2) {
          downed.state = 'getup';
          downed.getupTimer = 0;
          downed.health = Math.max(downed.maxHealth * 0.34, downed.health);
          downed.balance = 72;
          this.phase = 'fighting';
          this.knockdownTarget = null;
          this.bannerText = null;
        }
      } else {
        // AI rise decision based on count, knockdowns, and recovery stat
        const riseTarget = 3 + downed.totalKnockdowns * 2 - (downed.profile.attributes.recovery - 75) * 0.06;
        if (this.knockdownCount >= Math.max(3, Math.round(riseTarget)) && downed.totalKnockdowns <= 3) {
          downed.state = 'getup';
          downed.getupTimer = 0;
          downed.health = Math.max(downed.maxHealth * (0.42 - downed.totalKnockdowns * 0.08), downed.health);
          downed.balance = 70;
          this.phase = 'fighting';
          this.knockdownTarget = null;
          this.bannerText = null;
        }
      }
    }

    // Step Rapier physics & update visuals
    this.physics.step(dt);
    this.syncFighterVisuals(this.player, this.opponent, dt);
    this.syncFighterVisuals(this.opponent, this.player, dt);

    this.arena.scoreboard.update(
      this.round,
      this.settings.totalRounds,
      this.mode === 'practice' ? 0 : this.timeRemaining,
      this.player.profile.name,
      this.opponent.profile.name,
      (this.player.health / this.player.maxHealth) * 100,
      (this.opponent.health / this.opponent.maxHealth) * 100,
    );

    // Emit throttled HUD snapshot (~18Hz) to keep React ultra smooth
    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.055) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }
  }

  private tick = (): void => {
    if (this.disposed || !this.renderer) return;
    const rawDt = this.clock.getDelta();
    const dt = Math.min(0.05, Math.max(0.001, rawDt));

    if (!this.paused) {
      this.elapsed += dt;

      if (this.hitStopTimer > 0) {
        this.hitStopTimer -= dt;
      } else if (this.sceneMode === 'match') {
        this.stepMatch(dt);
      } else if (this.sceneMode === 'showcase' && this.showcaseRig) {
        if (!this.showcaseDragging) {
          this.showcaseYaw += dt * 0.36;
        }
        this.showcaseRig.bones.root.rotation.y = THREE.MathUtils.damp(
          this.showcaseRig.bones.root.rotation.y,
          this.showcaseYaw,
          10,
          dt,
        );
        updateShowcaseAnimation(this.showcaseRig, this.elapsed, dt);
      } else if (this.sceneMode === 'menu' && this.player && this.opponent) {
        // Live breathing ring stare-down on main menu
        this.syncFighterVisuals(this.player, this.opponent, dt);
        this.syncFighterVisuals(this.opponent, this.player, dt);
      }

      this.updateSweatParticles(dt);
      this.arena.update(dt, this.elapsed, this.crowdExcitement);

      if (this.player && this.opponent) {
        const isCounting = this.phase === 'knockdown' && this.knockdownTarget !== null;
        const focus =
          this.knockdownTarget === 'player'
            ? this.player.pos
            : this.knockdownTarget === 'opponent'
            ? this.opponent.pos
            : undefined;
        this.referee.update(dt, this.elapsed, this.player.pos, this.opponent.pos, isCounting, focus);
      }

      let camMode: CameraMode = 'menu';
      let focusPos: THREE.Vector3 | undefined;
      if (this.sceneMode === 'showcase') {
        camMode = 'showcase';
      } else if (this.sceneMode === 'match' && this.player && this.opponent) {
        if (this.phase === 'knockdown' && this.knockdownTarget) {
          camMode = 'knockdown';
          focusPos = this.knockdownTarget === 'player' ? this.player.pos : this.opponent.pos;
        } else if (this.phase === 'ko' || this.phase === 'victory') {
          camMode = 'victory';
          focusPos = this.player.state === 'victory' ? this.player.pos : this.opponent.pos;
        } else {
          camMode = 'fight';
        }
      }

      this.camCtrl.update(
        dt,
        this.elapsed,
        camMode,
        this.player?.pos ?? this._v3.set(-1, RING_SURFACE_Y, 0),
        this.opponent?.pos ?? this._v4.set(1, RING_SURFACE_Y, 0),
        focusPos,
      );
      void this._q1;
    }

    this.renderer.render(this.scene, this.camera);

    if (isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private startLoop(): void {
    this.clock.start();
    if (isSoftwareGl) {
      this.frameId = window.setTimeout(this.tick, 16);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    this.container.removeEventListener('pointerdown', this.handleShowcaseDown);
    window.removeEventListener('pointermove', this.handleShowcaseMove);
    window.removeEventListener('pointerup', this.handleShowcaseUp);
    this.input.detach();

    this.clearFighters();
    this.clearShowcase();
    this.arena?.dispose();
    this.referee?.dispose();
    this.sweatGeo.dispose();
    this.sweatMat.dispose();
    this.physics.dispose();
    this.sound.dispose();

    if (this.renderer) {
      this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
      this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);
      this.renderer.dispose();
      this.renderer.domElement.remove();
    }
  }
}
