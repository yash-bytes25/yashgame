import React from 'react';
import { Play, Users, Trophy, SlidersHorizontal, Dumbbell } from 'lucide-react';
import { useGameStore } from '../store/gameStore';
import { getFighterById } from '../game/characters/roster';
import { FighterPortrait } from './FighterPortrait';

interface MainMenuProps {
  onQuickFight: () => void;
  onPractice: () => void;
}

export const MainMenu: React.FC<MainMenuProps> = ({ onQuickFight, onPractice }) => {
  const setScreen = useGameStore((s) => s.setScreen);
  const playerFighterId = useGameStore((s) => s.playerFighterId);
  const opponentFighterId = useGameStore((s) => s.opponentFighterId);
  const settings = useGameStore((s) => s.settings);

  const player = getFighterById(playerFighterId);
  const opponent = getFighterById(opponentFighterId);

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-6 md:p-10">
      {/* Soft edge gradient scrim for high-contrast typography without covering the ring center */}
      <div
        className="pointer-events-none fixed inset-0 -z-10"
        style={{
          background:
            'linear-gradient(90deg, rgba(9,10,13,0.88) 0%, rgba(9,10,13,0.45) 42%, rgba(9,10,13,0.08) 72%, rgba(9,10,13,0.35) 100%)',
        }}
      />

      {/* Minimal Top Bar */}
      <div className="pointer-events-auto flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="font-display text-lg font-bold tracking-[0.14em] text-[#d4a24c]">
            REAL BOXING
          </span>
          <span className="text-xs text-white/35">·</span>
          <span className="text-xs font-medium text-white/65">
            Championship Series
          </span>
        </div>
        <button
          onClick={() => setScreen('settings')}
          className="inline-flex items-center gap-2 whitespace-nowrap rounded-md border border-white/15 bg-[#12141a]/90 px-3.5 py-2 text-xs font-semibold text-white/85 transition-colors hover:border-[#d4a24c]/60 hover:text-white"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          Settings
        </button>
      </div>

      {/* Main Left-Aligned Title & Action Menu */}
      <div className="pointer-events-auto ui-fade-in max-w-md space-y-6">
        <div>
          <div className="mb-3 flex items-center gap-2.5">
            <FighterPortrait fighter={player} size="sm" corner="red" />
            <div className="text-xs font-semibold tracking-[0.14em] text-[#d4a24c]">
              {player.name} <span className="text-white/45">vs</span> {opponent.name}
            </div>
            <FighterPortrait fighter={opponent} size="sm" corner="blue" />
          </div>
          <h1
            className="font-display text-5xl font-extrabold leading-[0.94] tracking-tight text-[#f4f1ea] sm:text-7xl"
            style={{ textWrap: 'balance' }}
          >
            Real Boxing Championship
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-white/70">
            Eight distinct fighters, Rapier physics combat, intelligent AI opponents, and full
            desktop and Android touch controls.
          </p>
        </div>

        <div className="flex flex-col gap-2.5 sm:max-w-xs">
          <button
            onClick={onQuickFight}
            className="inline-flex w-full items-center justify-between whitespace-nowrap rounded-md bg-[#d93829] px-5 py-3.5 text-sm font-bold tracking-wide text-white transition-colors hover:bg-[#e84435] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d4a24c]"
          >
            <span className="inline-flex items-center gap-2.5">
              <Play className="h-4 w-4 fill-current" />
              Play Fight
            </span>
            <span className="font-mono-num text-[11px] font-medium text-white/80">
              {settings.totalRounds}R · {settings.difficulty}
            </span>
          </button>

          <button
            onClick={() => setScreen('characters')}
            className="inline-flex w-full items-center gap-2.5 whitespace-nowrap rounded-md border border-white/15 bg-[#12141a]/92 px-5 py-3 text-sm font-semibold text-[#f2f0ea] transition-colors hover:border-[#d4a24c]/70 hover:bg-[#1a1d26]"
          >
            <Users className="h-4 w-4 text-[#d4a24c]" />
            Character Selection
          </button>

          <button
            onClick={() => setScreen('modes')}
            className="inline-flex w-full items-center gap-2.5 whitespace-nowrap rounded-md border border-white/15 bg-[#12141a]/92 px-5 py-3 text-sm font-semibold text-[#f2f0ea] transition-colors hover:border-white/35 hover:bg-[#1a1d26]"
          >
            <Trophy className="h-4 w-4 text-[#d4a24c]" />
            Game Modes
          </button>

          <button
            onClick={onPractice}
            className="inline-flex w-full items-center gap-2.5 whitespace-nowrap rounded-md border border-white/12 bg-[#12141a]/82 px-5 py-2.5 text-sm font-medium text-white/80 transition-colors hover:border-white/30 hover:text-white"
          >
            <Dumbbell className="h-4 w-4 text-white/60" />
            Practice Ring
          </button>
        </div>
      </div>

      {/* Quiet Bottom Metadata Strip */}
      <div className="pointer-events-auto flex flex-wrap items-center justify-between gap-3 text-xs text-white/55">
        <div className="flex flex-wrap items-center gap-2">
          <span>WASD Move</span>
          <span>·</span>
          <span>Click Jab / Cross</span>
          <span>·</span>
          <span>Q / E Hooks</span>
          <span>·</span>
          <span>R Uppercut</span>
          <span>·</span>
          <span>Shift Block</span>
          <span>·</span>
          <span>Space Dodge</span>
        </div>
        <span className="font-mono-num text-white/45">
          8 Fighters · Rapier 3D Physics
        </span>
      </div>
    </div>
  );
};
