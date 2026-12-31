import { create } from 'zustand';
import { FIGHTERS } from '../game/characters/roster';
import {
  CareerState,
  GameMode,
  HudSnapshot,
  MatchResult,
  MatchSettings,
  ScreenId,
  TournamentState,
} from '../game/types';

const STORAGE_SETTINGS_KEY = 'real_boxing_settings_v1';
const STORAGE_CAREER_KEY = 'real_boxing_career_v1';

const DEFAULT_SETTINGS: MatchSettings = {
  difficulty: 'normal',
  totalRounds: 3,
  roundDuration: 180,
  graphicsQuality: 'high',
  touchControls: 'always',
  masterVolume: 0.78,
  crowdVolume: 0.55,
  cameraSensitivity: 1.0,
  showControlHints: true,
};

const DEFAULT_CAREER: CareerState = {
  playerId: null,
  wins: 0,
  losses: 0,
  kos: 0,
  defeatedIds: [],
  currentRank: 8,
  isChampion: false,
};

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return { ...fallback, ...JSON.parse(raw) };
  } catch {
    return fallback;
  }
}

function saveJson(key: string, val: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch {
    // ignore quota errors
  }
}

function buildTournamentBracket(playerId: string): string[] {
  const others = FIGHTERS.filter((f) => f.id !== playerId).map((f) => f.id);
  // Deterministic-feeling shuffle
  for (let i = others.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [others[i], others[j]] = [others[j], others[i]];
  }
  return [playerId, ...others];
}

export interface GameStoreState {
  screen: ScreenId;
  previousScreen: ScreenId;
  mode: GameMode;
  playerFighterId: string;
  opponentFighterId: string;
  settings: MatchSettings;
  tournament: TournamentState;
  career: CareerState;
  hud: HudSnapshot | null;
  lastResult: MatchResult | null;
  webglError: string | null;

  setScreen: (screen: ScreenId) => void;
  setMode: (mode: GameMode) => void;
  setPlayerFighter: (id: string) => void;
  setOpponentFighter: (id: string) => void;
  updateSettings: (partial: Partial<MatchSettings>) => void;
  startTournament: (playerId: string) => void;
  advanceTournament: (playerWon: boolean) => string | null;
  startCareer: (playerId: string) => void;
  resetCareer: () => void;
  recordMatchResult: (result: MatchResult) => void;
  setHud: (snapshot: HudSnapshot) => void;
  setWebglError: (err: string | null) => void;
}

export const useGameStore = create<GameStoreState>((set, get) => ({
  screen: 'menu',
  previousScreen: 'menu',
  mode: 'quick',
  playerFighterId: FIGHTERS[0].id,
  opponentFighterId: FIGHTERS[1].id,
  settings: loadJson<MatchSettings>(STORAGE_SETTINGS_KEY, DEFAULT_SETTINGS),
  tournament: {
    active: false,
    roundIndex: 0,
    playerId: FIGHTERS[0].id,
    bracket: FIGHTERS.map((f) => f.id),
    winners: new Array(7).fill(null),
  },
  career: loadJson<CareerState>(STORAGE_CAREER_KEY, DEFAULT_CAREER),
  hud: null,
  lastResult: null,
  webglError: null,

  setScreen: (screen) =>
    set((s) => ({
      previousScreen: s.screen !== 'settings' && s.screen !== 'paused' ? s.screen : s.previousScreen,
      screen,
    })),

  setMode: (mode) => set({ mode }),

  setPlayerFighter: (id) =>
    set((s) => {
      let opp = s.opponentFighterId;
      if (opp === id) {
        opp = FIGHTERS.find((f) => f.id !== id)?.id ?? FIGHTERS[1].id;
      }
      return { playerFighterId: id, opponentFighterId: opp };
    }),

  setOpponentFighter: (id) =>
    set((s) => {
      if (id === s.playerFighterId) return s;
      return { opponentFighterId: id };
    }),

  updateSettings: (partial) =>
    set((s) => {
      const next = { ...s.settings, ...partial };
      saveJson(STORAGE_SETTINGS_KEY, next);
      return { settings: next };
    }),

  startTournament: (playerId) => {
    const bracket = buildTournamentBracket(playerId);
    set({
      mode: 'tournament',
      playerFighterId: playerId,
      opponentFighterId: bracket[1],
      tournament: {
        active: true,
        roundIndex: 0,
        playerId,
        bracket,
        winners: new Array(7).fill(null),
      },
    });
  },

  advanceTournament: (playerWon) => {
    const t = get().tournament;
    if (!t.active) return null;
    const winners = [...t.winners];
    if (t.roundIndex === 0) {
      winners[0] = playerWon ? t.bracket[0] : t.bracket[1];
      winners[1] = t.bracket[Math.random() < 0.5 ? 2 : 3];
      winners[2] = t.bracket[Math.random() < 0.5 ? 4 : 5];
      winners[3] = t.bracket[Math.random() < 0.5 ? 6 : 7];
      if (!playerWon) {
        set({ tournament: { ...t, winners, active: false } });
        return null;
      }
      set({
        opponentFighterId: winners[1]!,
        tournament: { ...t, winners, roundIndex: 1 },
      });
      return winners[1]!;
    }
    if (t.roundIndex === 1) {
      winners[4] = playerWon ? t.playerId : winners[1];
      winners[5] = Math.random() < 0.5 ? winners[2] : winners[3];
      if (!playerWon) {
        set({ tournament: { ...t, winners, active: false } });
        return null;
      }
      set({
        opponentFighterId: winners[5]!,
        tournament: { ...t, winners, roundIndex: 2 },
      });
      return winners[5]!;
    }
    // Final round
    winners[6] = playerWon ? t.playerId : winners[5];
    set({ tournament: { ...t, winners, active: false, roundIndex: 3 } });
    return null;
  },

  startCareer: (playerId) => {
    const next: CareerState = {
      playerId,
      wins: 0,
      losses: 0,
      kos: 0,
      defeatedIds: [],
      currentRank: 8,
      isChampion: false,
    };
    saveJson(STORAGE_CAREER_KEY, next);
    const ranked = [...FIGHTERS].filter((f) => f.id !== playerId).sort((a, b) => b.rank - a.rank);
    set({
      mode: 'career',
      playerFighterId: playerId,
      opponentFighterId: ranked[0]?.id ?? FIGHTERS[7].id,
      career: next,
    });
  },

  resetCareer: () => {
    saveJson(STORAGE_CAREER_KEY, DEFAULT_CAREER);
    set({ career: DEFAULT_CAREER });
  },

  recordMatchResult: (result) => {
    const state = get();
    set({ lastResult: result });

    if (result.mode === 'career' && state.career.playerId) {
      const c = { ...state.career };
      if (result.winner === 'player') {
        c.wins += 1;
        if (result.method === 'KO' || result.method === 'TKO') c.kos += 1;
        if (!c.defeatedIds.includes(result.opponentId)) {
          c.defeatedIds = [...c.defeatedIds, result.opponentId];
        }
        c.currentRank = Math.max(1, c.currentRank - 1);
        if (c.defeatedIds.length >= FIGHTERS.length - 1 || c.currentRank === 1) {
          c.isChampion = true;
        }
      } else if (result.winner === 'opponent') {
        c.losses += 1;
      }
      saveJson(STORAGE_CAREER_KEY, c);
      const remaining = [...FIGHTERS]
        .filter((f) => f.id !== c.playerId && !c.defeatedIds.includes(f.id))
        .sort((a, b) => b.rank - a.rank);
      set({
        career: c,
        opponentFighterId: remaining[0]?.id ?? state.opponentFighterId,
      });
    }
  },

  setHud: (snapshot) => set({ hud: snapshot }),
  setWebglError: (err) => set({ webglError: err }),
}));
