import { Difficulty, FighterProfile, FighterState, PunchType } from '../types';

export interface AIDecision {
  moveX: number;
  moveY: number;
  blocking: boolean;
  punch: PunchType | null;
  dodge: boolean;
  dodgeDir: number;
}

export interface AIContext {
  dt: number;
  difficulty: Difficulty;
  self: FighterProfile;
  selfHealthRatio: number;
  selfStaminaRatio: number;
  selfState: FighterState;
  oppHealthRatio: number;
  oppStaminaRatio: number;
  oppState: FighterState;
  oppPunchType: PunchType | null;
  oppPunchProgress: number;
  distance: number;
  isPracticeMode: boolean;
}

interface DiffTuning {
  reactionDelay: number;
  aggression: number;
  blockChance: number;
  dodgeChance: number;
  comboChance: number;
  decisionInterval: number;
}

const DIFF_CONFIG: Record<Difficulty, DiffTuning> = {
  easy: {
    reactionDelay: 0.45,
    aggression: 0.38,
    blockChance: 0.24,
    dodgeChance: 0.1,
    comboChance: 0.22,
    decisionInterval: 0.44,
  },
  normal: {
    reactionDelay: 0.28,
    aggression: 0.58,
    blockChance: 0.44,
    dodgeChance: 0.22,
    comboChance: 0.46,
    decisionInterval: 0.28,
  },
  hard: {
    reactionDelay: 0.18,
    aggression: 0.74,
    blockChance: 0.6,
    dodgeChance: 0.36,
    comboChance: 0.68,
    decisionInterval: 0.2,
  },
  pro: {
    reactionDelay: 0.11,
    aggression: 0.86,
    blockChance: 0.72,
    dodgeChance: 0.48,
    comboChance: 0.82,
    decisionInterval: 0.15,
  },
};

const COMBO_SEQUENCES: PunchType[][] = [
  ['jab', 'cross'],
  ['jab', 'jab', 'cross'],
  ['jab', 'cross', 'leftHook'],
  ['jab', 'bodyHook', 'leftHook'],
  ['bodyJab', 'rightHook'],
  ['leftHook', 'rightUppercut'],
  ['jab', 'rightUppercut', 'leftHook'],
  ['cross', 'leftHook', 'rightHook'],
];

export class FighterAI {
  private decisionTimer = 0;
  private circleDir = 1;
  private circleTimer = 2.0;
  private blockTimer = 0;
  private comboQueue: PunchType[] = [];
  private comboCooldown = 0;
  private currentMoveX = 0;
  private currentMoveY = 0;

  reset(): void {
    this.decisionTimer = 0.35;
    this.circleDir = Math.random() < 0.5 ? 1 : -1;
    this.circleTimer = 1.6 + Math.random() * 1.8;
    this.blockTimer = 0;
    this.comboQueue = [];
    this.comboCooldown = 0;
    this.currentMoveX = 0;
    this.currentMoveY = 0;
  }

  update(ctx: AIContext): AIDecision {
    const out: AIDecision = {
      moveX: this.currentMoveX,
      moveY: this.currentMoveY,
      blocking: false,
      punch: null,
      dodge: false,
      dodgeDir: 0,
    };

    // In Practice Mode the sparring partner stays defensive and throws occasional light jabs
    if (ctx.isPracticeMode) {
      this.decisionTimer -= ctx.dt;
      if (this.decisionTimer <= 0) {
        this.decisionTimer = 0.5;
        if (ctx.distance > 1.7) {
          this.currentMoveY = 0.45;
          this.currentMoveX = 0;
        } else if (ctx.distance < 1.15) {
          this.currentMoveY = -0.35;
          this.currentMoveX = Math.sin(performance.now() * 0.001) * 0.4;
        } else {
          this.currentMoveY = 0;
          this.currentMoveX = Math.sin(performance.now() * 0.0008) * 0.3;
        }
        if (ctx.oppState === 'punching' && Math.random() < 0.35) {
          this.blockTimer = 0.42;
        }
        if (ctx.distance < 1.48 && Math.random() < 0.16 && ctx.selfStaminaRatio > 0.3) {
          out.punch = 'jab';
        }
      }
      if (this.blockTimer > 0) {
        this.blockTimer -= ctx.dt;
        out.blocking = true;
      }
      out.moveX = this.currentMoveX;
      out.moveY = this.currentMoveY;
      return out;
    }

    const tune = DIFF_CONFIG[ctx.difficulty];
    this.comboCooldown = Math.max(0, this.comboCooldown - ctx.dt);
    this.blockTimer = Math.max(0, this.blockTimer - ctx.dt);

    // Periodic circle direction flip so movement looks organic
    this.circleTimer -= ctx.dt;
    if (this.circleTimer <= 0) {
      this.circleTimer = 1.4 + Math.random() * 2.4;
      this.circleDir = Math.random() < 0.5 ? 1 : -1;
    }

    // Immediate reactive defense when opponent initiates a punch in range
    if (
      ctx.oppState === 'punching' &&
      ctx.oppPunchProgress < 0.35 &&
      ctx.distance < 1.9 &&
      ctx.selfState !== 'punching' &&
      ctx.selfState !== 'stunned' &&
      this.blockTimer <= 0
    ) {
      const defIQ = tune.blockChance * (0.78 + ctx.self.attributes.defence / 220);
      const dodgeIQ = tune.dodgeChance * (0.75 + ctx.self.attributes.agility / 220);
      const roll = Math.random();
      if (roll < dodgeIQ * ctx.dt * 7.5 && ctx.selfStaminaRatio > 0.22) {
        out.dodge = true;
        out.dodgeDir = Math.random() < 0.4 ? -1 : Math.random() < 0.7 ? 1 : 0;
        // Slip and counter if high difficulty
        if (Math.random() < tune.comboChance * 0.65) {
          this.comboQueue = ['cross', 'leftHook'];
        }
        return out;
      } else if (roll < (dodgeIQ + defIQ) * ctx.dt * 7.5) {
        this.blockTimer = 0.28 + Math.random() * 0.32;
      }
    }

    // Follow active combo queue smoothly
    if (
      this.comboQueue.length > 0 &&
      ctx.selfState !== 'punching' &&
      ctx.selfState !== 'hit' &&
      ctx.selfState !== 'stunned' &&
      ctx.selfStaminaRatio > 0.16 &&
      this.comboCooldown <= 0
    ) {
      if (ctx.distance < 1.62) {
        out.punch = this.comboQueue.shift() ?? null;
        this.comboCooldown = 0.08 + tune.reactionDelay * 0.25;
        out.moveY = 0.45;
        out.moveX = this.circleDir * 0.2;
        return out;
      } else {
        this.comboQueue = [];
      }
    }

    // Strategic state evaluation timer
    this.decisionTimer -= ctx.dt;
    if (this.decisionTimer <= 0) {
      this.decisionTimer = tune.decisionInterval * (0.8 + Math.random() * 0.4);

      const idealRange = 1.24 + (ctx.self.appearance.reachScale - 0.95) * 1.4;
      const lowStamina = ctx.selfStaminaRatio < 0.28;
      const lowHealth = ctx.selfHealthRatio < 0.32;
      const oppHurt = ctx.oppState === 'stunned' || ctx.oppHealthRatio < 0.28;

      // Range & footwork strategy
      if (lowStamina && !oppHurt) {
        // Recover breathing room
        this.currentMoveY = ctx.distance < 1.85 ? -0.7 : 0;
        this.currentMoveX = this.circleDir * 0.72;
        if (ctx.distance < 1.65 && Math.random() < tune.blockChance) {
          this.blockTimer = 0.55;
        }
      } else if (oppHurt && ctx.selfStaminaRatio > 0.22) {
        // Press the finish!
        this.currentMoveY = ctx.distance > 1.15 ? 0.95 : 0.2;
        this.currentMoveX = this.circleDir * 0.22;
      } else if (lowHealth && ctx.distance < 1.45 && Math.random() < 0.42) {
        // Defensive shell & angle out
        this.currentMoveY = -0.6;
        this.currentMoveX = this.circleDir * 0.85;
        this.blockTimer = 0.45;
      } else if (ctx.distance > idealRange + 0.32) {
        // Close distance purposefully
        this.currentMoveY = 0.88;
        this.currentMoveX = this.circleDir * 0.36;
      } else if (ctx.distance < idealRange - 0.28) {
        // Manage inside spacing
        this.currentMoveY = Math.random() < 0.35 ? -0.52 : 0.1;
        this.currentMoveX = this.circleDir * 0.68;
      } else {
        // Optimal boxing range: lateral circling
        this.currentMoveY = (Math.random() - 0.48) * 0.35;
        this.currentMoveX = this.circleDir * (0.48 + Math.random() * 0.34);
      }

      // Offensive strike selection
      const canAttack =
        !lowStamina &&
        ctx.distance < 1.72 &&
        ctx.selfState !== 'punching' &&
        ctx.selfState !== 'hit' &&
        ctx.selfState !== 'stunned' &&
        this.blockTimer <= 0.05;

      if (canAttack) {
        const atkChance = tune.aggression * (oppHurt ? 1.35 : 0.92);
        if (Math.random() < atkChance) {
          if (Math.random() < tune.comboChance && ctx.selfStaminaRatio > 0.42 && ctx.distance < 1.54) {
            const seq = COMBO_SEQUENCES[Math.floor(Math.random() * COMBO_SEQUENCES.length)];
            out.punch = seq[0];
            this.comboQueue = seq.slice(1);
          } else {
            // Single intelligent strike matched to distance
            const r = Math.random();
            if (ctx.distance > 1.44) {
              out.punch = r < 0.6 ? 'jab' : r < 0.85 ? 'cross' : 'bodyJab';
            } else {
              out.punch =
                r < 0.22
                  ? 'jab'
                  : r < 0.42
                  ? 'cross'
                  : r < 0.6
                  ? 'leftHook'
                  : r < 0.76
                  ? 'rightHook'
                  : r < 0.88
                  ? 'bodyHook'
                  : Math.random() < 0.5
                  ? 'leftUppercut'
                  : 'rightUppercut';
            }
          }
          this.comboCooldown = 0.14 + tune.reactionDelay * 0.35;
        }
      }
    }

    if (this.blockTimer > 0 && !out.punch) {
      out.blocking = true;
    }

    out.moveX = this.currentMoveX;
    out.moveY = this.currentMoveY;
    return out;
  }
}
