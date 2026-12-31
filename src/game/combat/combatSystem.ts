import {
  FighterMatchStats,
  FighterProfile,
  FighterState,
  HitZone,
  PunchSpec,
  PunchType,
} from '../types';

export const PUNCH_SPECS: Record<PunchType, PunchSpec> = {
  jab: {
    type: 'jab',
    label: 'Left Jab',
    shortLabel: 'JAB',
    side: 'left',
    targetHeight: 'head',
    windup: 0.085,
    active: 0.095,
    recovery: 0.16,
    staminaCost: 7,
    baseDamage: 6.5,
    reach: 1.56,
    velocityFactor: 1.0,
    balanceDamage: 6,
    stunPower: 0.15,
    arc: 'straight',
  },
  cross: {
    type: 'cross',
    label: 'Right Cross',
    shortLabel: 'CROSS',
    side: 'right',
    targetHeight: 'head',
    windup: 0.125,
    active: 0.11,
    recovery: 0.24,
    staminaCost: 12,
    baseDamage: 12.0,
    reach: 1.62,
    velocityFactor: 1.28,
    balanceDamage: 14,
    stunPower: 0.35,
    arc: 'straight',
  },
  leftHook: {
    type: 'leftHook',
    label: 'Left Hook',
    shortLabel: 'L HOOK',
    side: 'left',
    targetHeight: 'head',
    windup: 0.145,
    active: 0.115,
    recovery: 0.26,
    staminaCost: 14,
    baseDamage: 13.5,
    reach: 1.38,
    velocityFactor: 1.35,
    balanceDamage: 18,
    stunPower: 0.45,
    arc: 'hook',
  },
  rightHook: {
    type: 'rightHook',
    label: 'Right Hook',
    shortLabel: 'R HOOK',
    side: 'right',
    targetHeight: 'head',
    windup: 0.155,
    active: 0.12,
    recovery: 0.27,
    staminaCost: 15,
    baseDamage: 14.5,
    reach: 1.4,
    velocityFactor: 1.38,
    balanceDamage: 19,
    stunPower: 0.48,
    arc: 'hook',
  },
  leftUppercut: {
    type: 'leftUppercut',
    label: 'Left Uppercut',
    shortLabel: 'L UPPER',
    side: 'left',
    targetHeight: 'head',
    windup: 0.165,
    active: 0.12,
    recovery: 0.29,
    staminaCost: 16,
    baseDamage: 15.5,
    reach: 1.28,
    velocityFactor: 1.42,
    balanceDamage: 22,
    stunPower: 0.56,
    arc: 'uppercut',
  },
  rightUppercut: {
    type: 'rightUppercut',
    label: 'Right Uppercut',
    shortLabel: 'R UPPER',
    side: 'right',
    targetHeight: 'head',
    windup: 0.175,
    active: 0.125,
    recovery: 0.3,
    staminaCost: 17,
    baseDamage: 16.5,
    reach: 1.3,
    velocityFactor: 1.46,
    balanceDamage: 24,
    stunPower: 0.62,
    arc: 'uppercut',
  },
  bodyJab: {
    type: 'bodyJab',
    label: 'Body Jab',
    shortLabel: 'BODY JAB',
    side: 'left',
    targetHeight: 'body',
    windup: 0.095,
    active: 0.1,
    recovery: 0.17,
    staminaCost: 8,
    baseDamage: 6.2,
    reach: 1.5,
    velocityFactor: 0.96,
    balanceDamage: 8,
    stunPower: 0.1,
    arc: 'straight',
  },
  bodyHook: {
    type: 'bodyHook',
    label: 'Body Hook',
    shortLabel: 'BODY HOOK',
    side: 'right',
    targetHeight: 'body',
    windup: 0.145,
    active: 0.115,
    recovery: 0.25,
    staminaCost: 13,
    baseDamage: 11.5,
    reach: 1.34,
    velocityFactor: 1.22,
    balanceDamage: 16,
    stunPower: 0.22,
    arc: 'hook',
  },
};

export function createEmptyStats(): FighterMatchStats {
  return {
    punchesThrown: 0,
    punchesLanded: 0,
    powerLanded: 0,
    blocks: 0,
    dodges: 0,
    counters: 0,
    knockdowns: 0,
    bestCombo: 0,
    damageDealt: 0,
  };
}

export interface ImpactInput {
  spec: PunchSpec;
  attacker: FighterProfile;
  defender: FighterProfile;
  attackerStaminaRatio: number; // 0..1
  defenderState: FighterState;
  defenderBlocking: boolean;
  defenderDodging: boolean;
  distance: number;
  zone: HitZone;
  comboCount: number;
  gloveSpeed: number; // m/s approx
}

export interface ImpactResult {
  connected: boolean;
  blocked: boolean;
  dodged: boolean;
  isCounter: boolean;
  damage: number;
  staminaDamage: number;
  balanceDamage: number;
  triggerStun: boolean;
  triggerKnockdown: boolean;
  knockbackForce: number;
}

export function resolvePunchImpact(input: ImpactInput): ImpactResult {
  const {
    spec,
    attacker,
    defender,
    attackerStaminaRatio,
    defenderState,
    defenderBlocking,
    defenderDodging,
    distance,
    zone,
    comboCount,
    gloveSpeed,
  } = input;

  // Dodging / slipping avoids head shots cleanly and reduces body exposure
  if (defenderDodging) {
    return {
      connected: false,
      blocked: false,
      dodged: true,
      isCounter: false,
      damage: 0,
      staminaDamage: 0,
      balanceDamage: 0,
      triggerStun: false,
      triggerKnockdown: false,
      knockbackForce: 0,
    };
  }

  // Power attribute + stamina fatigue factor
  const powerMult = 0.72 + (attacker.attributes.power / 100) * 0.62;
  const fatigueMult = 0.68 + attackerStaminaRatio * 0.36;

  // Sweet-spot distance curve (too close = smothered, edge = glancing)
  const reach = spec.reach * attacker.appearance.reachScale;
  const normDist = Math.max(0.2, Math.min(1.25, distance / reach));
  let distMult = 1.0;
  if (normDist < 0.48) distMult = 0.78;
  else if (normDist > 0.92) distMult = 0.76;
  else distMult = 1.06;

  // Velocity contribution
  const speedMult = Math.max(0.8, Math.min(1.32, 0.78 + gloveSpeed * 0.045));

  // Location multiplier
  const zoneMult =
    zone === 'head'
      ? 1.18
      : zone === 'leftSide' || zone === 'rightSide'
      ? 1.08
      : zone === 'upperBody'
      ? 0.94
      : 0.88;

  // Defence resistance
  const defenceMit = 1.0 - (defender.attributes.defence / 100) * 0.24;

  // Counter-punch if hitting during opponent's punch or recovery
  const isCounter = defenderState === 'punching' && spec.targetHeight === 'head';
  const counterMult = isCounter ? 1.38 : 1.0;

  // Combo bonus
  const comboMult = 1.0 + Math.min(0.28, (comboCount - 1) * 0.07);

  let rawDamage =
    spec.baseDamage *
    powerMult *
    fatigueMult *
    distMult *
    speedMult *
    zoneMult *
    defenceMit *
    counterMult *
    comboMult;

  let blocked = false;
  let staminaDamage = spec.targetHeight === 'body' ? 11 + spec.baseDamage * 0.65 : 2.5;
  let balanceDamage = spec.balanceDamage * (isCounter ? 1.45 : 1.0);

  if (defenderBlocking) {
    // High guard blocks head well; body shots slip partially under guard
    const blockFactor = spec.targetHeight === 'head' ? 0.2 : 0.46;
    blocked = true;
    rawDamage *= blockFactor;
    staminaDamage += spec.baseDamage * 0.48;
    balanceDamage *= 0.34;
  }

  const finalDamage = Math.max(1, rawDamage);
  const triggerStun =
    !blocked &&
    (isCounter && spec.baseDamage >= 11 ? true : spec.stunPower >= 0.46 && distMult >= 0.95 && Math.random() < spec.stunPower * 0.55);

  const knockbackForce = blocked
    ? 0.08 * spec.velocityFactor
    : (0.14 + spec.baseDamage * 0.012) * (isCounter ? 1.25 : 1.0);

  return {
    connected: true,
    blocked,
    dodged: false,
    isCounter,
    damage: finalDamage,
    staminaDamage,
    balanceDamage,
    triggerStun,
    triggerKnockdown: false, // Evaluated in engine against remaining health & balance
    knockbackForce,
  };
}

export function getPunchDuration(spec: PunchSpec, speedAttr: number): {
  windup: number;
  active: number;
  recovery: number;
  total: number;
} {
  // Higher speed stat speeds up punch execution naturally (0.84x .. 1.12x)
  const scale = 1.16 - (speedAttr / 100) * 0.32;
  const windup = spec.windup * scale;
  const active = spec.active * scale;
  const recovery = spec.recovery * scale;
  return { windup, active, recovery, total: windup + active + recovery };
}

export function scoreRoundTenPoint(
  playerDamage: number,
  opponentDamage: number,
  playerKnockdownsScored: number,
  opponentKnockdownsScored: number,
): { player: number; opponent: number } {
  let p = 10;
  let o = 10;
  const diff = playerDamage - opponentDamage;
  if (diff > 6) {
    o = 9;
  } else if (diff < -6) {
    p = 9;
  } else {
    // Razor-close round edge
    if (diff >= 0) o = 9;
    else p = 9;
  }
  o -= playerKnockdownsScored;
  p -= opponentKnockdownsScored;
  return {
    player: Math.max(7, Math.min(10, p)),
    opponent: Math.max(7, Math.min(10, o)),
  };
}
