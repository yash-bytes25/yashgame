export type ScreenId =
  | 'menu'
  | 'characters'
  | 'modes'
  | 'settings'
  | 'fighting'
  | 'paused'
  | 'results';

export type GameMode = 'quick' | 'practice' | 'tournament' | 'career';

export type Difficulty = 'easy' | 'normal' | 'hard' | 'pro';

export type GraphicsQuality = 'low' | 'medium' | 'high';

export type TouchControlMode = 'auto' | 'always' | 'off';

export type Stance = 'orthodox' | 'southpaw';

export type HairStyle =
  | 'fade'
  | 'cornrows'
  | 'buzz'
  | 'dreads'
  | 'slickback'
  | 'mohawk'
  | 'shaved'
  | 'curly';

export type FacialHair = 'none' | 'stubble' | 'goatee' | 'fullbeard' | 'mustache';

export type PunchType =
  | 'jab'
  | 'cross'
  | 'leftHook'
  | 'rightHook'
  | 'leftUppercut'
  | 'rightUppercut'
  | 'bodyJab'
  | 'bodyHook';

export type HitZone = 'head' | 'upperBody' | 'lowerBody' | 'leftSide' | 'rightSide';

export type FighterState =
  | 'idle'
  | 'moving'
  | 'punching'
  | 'blocking'
  | 'slipping'
  | 'dodging'
  | 'hit'
  | 'stunned'
  | 'knockdown'
  | 'getup'
  | 'victory'
  | 'defeated';

export interface FighterAttributes {
  power: number; // 50 - 99
  speed: number;
  stamina: number;
  defence: number;
  agility: number;
  recovery: number;
}

export interface FighterAppearance {
  skinBase: string;
  skinShadow: string;
  skinHighlight: string;
  eyeColor: string;
  hairColor: string;
  hairStyle: HairStyle;
  facialHair: FacialHair;
  heightMeters: number; // e.g., 1.78 - 1.98
  weightKg: number; // e.g., 72 - 112
  shoulderWidth: number; // multiplier 0.92 - 1.14
  chestDepth: number; // multiplier 0.92 - 1.12
  waistWidth: number; // multiplier 0.90 - 1.10
  muscleBulk: number; // multiplier 0.88 - 1.16
  reachScale: number; // multiplier 0.94 - 1.10
  jawWidth: number; // multiplier 0.88 - 1.12
  browHeight: number; // offset
  noseScale: number; // multiplier 0.88 - 1.15
  shortsPrimary: string;
  shortsSecondary: string;
  shortsTrim: string;
  shortsStripe: 'vertical' | 'horizontal' | 'panel' | 'chevron';
  glovePrimary: string;
  gloveSecondary: string;
  wrapColor: string;
  bootColor: string;
  bootAccent: string;
}

export interface FaceCropConfig {
  /** Normalized center X (0..1) of the face after portrait rotation */
  cx: number;
  /** Normalized center Y (0..1) of the face after portrait rotation */
  cy: number;
  /** Width fraction (0..1) of the source photo to crop across the face oval */
  cropW: number;
  /** Height fraction (0..1) of the source photo to crop across the face oval */
  cropH: number;
  /** Optional horizontal mirror (-1 or 1) */
  flipX?: boolean;
  /** Brightness adjustment multiplier for arena lighting balance */
  brightness?: number;
  /** Contrast adjustment multiplier */
  contrast?: number;
}

export interface FighterProfile {
  id: string;
  name: string;
  nickname: string;
  country: string;
  weightClass: string;
  style: string;
  record: string;
  stance: Stance;
  bio: string;
  rank: number; // 1 = Champion, 8 = Prospect
  attributes: FighterAttributes;
  appearance: FighterAppearance;
  portraitUrl?: string;
  /** Rotation in degrees to make portrait upright (e.g. -90) */
  portraitRotate?: number;
  /** Zoom factor for CSS portrait framing */
  portraitScale?: number;
  /** CSS object-position for clean portrait framing */
  portraitPosition?: string;
  /** Crop region mapping the real face accurately onto the 3D head mesh */
  faceCrop?: FaceCropConfig;
  externalModelUrl?: string; // Pipeline slot for external rigged GLB replacement
}

export interface PunchSpec {
  type: PunchType;
  label: string;
  shortLabel: string;
  side: 'left' | 'right';
  targetHeight: 'head' | 'body';
  windup: number; // seconds
  active: number; // seconds
  recovery: number; // seconds
  staminaCost: number;
  baseDamage: number;
  reach: number; // meters
  velocityFactor: number;
  balanceDamage: number;
  stunPower: number;
  arc: 'straight' | 'hook' | 'uppercut';
}

export interface FighterMatchStats {
  punchesThrown: number;
  punchesLanded: number;
  powerLanded: number;
  blocks: number;
  dodges: number;
  counters: number;
  knockdowns: number;
  bestCombo: number;
  damageDealt: number;
}

export interface RoundScore {
  round: number;
  player: number;
  opponent: number;
}

export interface MatchResult {
  winner: 'player' | 'opponent' | 'draw';
  method: 'KO' | 'TKO' | 'DECISION';
  roundEnded: number;
  durationSeconds: number;
  playerId: string;
  opponentId: string;
  playerStats: FighterMatchStats;
  opponentStats: FighterMatchStats;
  scores: RoundScore[];
  mode: GameMode;
}

export interface MatchSettings {
  difficulty: Difficulty;
  totalRounds: number;
  roundDuration: number; // seconds
  graphicsQuality: GraphicsQuality;
  touchControls: TouchControlMode;
  masterVolume: number; // 0-1
  crowdVolume: number; // 0-1
  cameraSensitivity: number; // 0.5-1.5
  showControlHints: boolean;
}

export interface HudSnapshot {
  phase: 'intro' | 'fighting' | 'roundEnd' | 'knockdown' | 'ko' | 'victory';
  round: number;
  totalRounds: number;
  timeRemaining: number;
  playerHealth: number;
  playerMaxHealth: number;
  playerStamina: number;
  playerMaxStamina: number;
  playerBalance: number;
  playerState: FighterState;
  playerCombo: number;
  playerKnockdowns: number;
  opponentHealth: number;
  opponentMaxHealth: number;
  opponentStamina: number;
  opponentMaxStamina: number;
  opponentBalance: number;
  opponentState: FighterState;
  opponentCombo: number;
  opponentKnockdowns: number;
  scores: RoundScore[];
  knockdownTarget: 'player' | 'opponent' | null;
  knockdownCount: number;
  recoveryProgress: number; // 0-1 when player is knocked down
  bannerText: string | null;
  bannerTone: 'gold' | 'red' | 'blue' | 'neutral';
  calloutText: string | null;
  calloutId: number;
  practiceLastPunch: string | null;
  practiceLastDamage: number;
  practiceLastZone: HitZone | null;
  playerStats: FighterMatchStats;
  opponentStats: FighterMatchStats;
}

export interface InputState {
  moveX: number; // -1..1 lateral
  moveY: number; // -1..1 forward/back
  blocking: boolean;
  bodyModifier: boolean;
  dodgeQueued: boolean;
  dodgeDir: number; // -1 left, 0 back, 1 right
  punchQueue: PunchType | null;
  getupTap: boolean;
}

export interface TournamentState {
  active: boolean;
  roundIndex: number; // 0 = QF, 1 = SF, 2 = Final
  playerId: string;
  bracket: string[]; // 8 fighter IDs
  winners: (string | null)[]; // 4 QF + 2 SF + 1 Final
}

export interface CareerState {
  playerId: string | null;
  wins: number;
  losses: number;
  kos: number;
  defeatedIds: string[];
  currentRank: number; // 8 down to 1 (Champion)
  isChampion: boolean;
}
