import React, { useState } from 'react';
import { ArrowLeft, Play, Shuffle } from 'lucide-react';
import { FIGHTERS, getFighterById, getFighterOverall } from '../game/characters/roster';
import { useGameStore } from '../store/gameStore';
import { FighterAttributes } from '../game/types';
import { FighterPortrait } from './FighterPortrait';

interface CharacterSelectProps {
  onStartFight: () => void;
  onPreviewFighter: (fighterId: string) => void;
}

const STAT_ROWS: Array<{ key: keyof FighterAttributes; label: string }> = [
  { key: 'power', label: 'Power' },
  { key: 'speed', label: 'Speed' },
  { key: 'stamina', label: 'Stamina' },
  { key: 'defence', label: 'Defence' },
  { key: 'agility', label: 'Agility' },
  { key: 'recovery', label: 'Recovery' },
];

export const CharacterSelect: React.FC<CharacterSelectProps> = ({
  onStartFight,
  onPreviewFighter,
}) => {
  const setScreen = useGameStore((s) => s.setScreen);
  const playerFighterId = useGameStore((s) => s.playerFighterId);
  const opponentFighterId = useGameStore((s) => s.opponentFighterId);
  const setPlayerFighter = useGameStore((s) => s.setPlayerFighter);
  const setOpponentFighter = useGameStore((s) => s.setOpponentFighter);

  const [pickingSide, setPickingSide] = useState<'player' | 'opponent'>('player');

  const activeId = pickingSide === 'player' ? playerFighterId : opponentFighterId;
  const active = getFighterById(activeId);
  const player = getFighterById(playerFighterId);
  const opponent = getFighterById(opponentFighterId);
  const overall = getFighterOverall(active);

  const handleSelect = (id: string) => {
    if (pickingSide === 'player') {
      setPlayerFighter(id);
    } else {
      setOpponentFighter(id);
    }
    onPreviewFighter(id);
  };

  const handleRandomOpponent = () => {
    const others = FIGHTERS.filter((f) => f.id !== playerFighterId);
    const pick = others[Math.floor(Math.random() * others.length)];
    setOpponentFighter(pick.id);
    if (pickingSide === 'opponent') onPreviewFighter(pick.id);
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4 md:p-6">
      {/* Subtle side vignette keeping the rotating 3D fighter unobstructed */}
      <div
        className="pointer-events-none fixed inset-0 -z-10"
        style={{
          background:
            'linear-gradient(90deg, rgba(9,10,13,0.82) 0%, rgba(9,10,13,0.16) 34%, rgba(9,10,13,0.06) 66%, rgba(9,10,13,0.86) 100%)',
        }}
      />

      {/* Top Bar */}
      <div className="pointer-events-auto flex items-center justify-between gap-4">
        <button
          onClick={() => setScreen('menu')}
          className="inline-flex items-center gap-2 whitespace-nowrap rounded-md border border-white/15 bg-[#12141a]/92 px-3.5 py-2 text-xs font-semibold text-white/85 transition-colors hover:border-white/35 hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back
        </button>

        {/* Player / Opponent corner switch */}
        <div className="flex items-center gap-1 rounded-md border border-white/12 bg-[#12141a]/92 p-1">
          <button
            onClick={() => {
              setPickingSide('player');
              onPreviewFighter(playerFighterId);
            }}
            className={`whitespace-nowrap rounded px-3 py-1.5 text-xs font-bold transition-colors ${
              pickingSide === 'player'
                ? 'bg-[#d93829] text-white'
                : 'text-white/65 hover:text-white'
            }`}
          >
            Your Fighter
          </button>
          <button
            onClick={() => {
              setPickingSide('opponent');
              onPreviewFighter(opponentFighterId);
            }}
            className={`whitespace-nowrap rounded px-3 py-1.5 text-xs font-bold transition-colors ${
              pickingSide === 'opponent'
                ? 'bg-[#2563eb] text-white'
                : 'text-white/65 hover:text-white'
            }`}
          >
            Opponent
          </button>
        </div>

        <button
          onClick={onStartFight}
          className="inline-flex items-center gap-2 whitespace-nowrap rounded-md bg-[#d4a24c] px-4 py-2 text-xs font-extrabold tracking-wide text-[#090a0d] transition-colors hover:bg-[#e3b562]"
        >
          <Play className="h-3.5 w-3.5 fill-current" />
          Start Fight
        </button>
      </div>

      {/* Middle Left Info & Right Stats (leaves center wide open for 3D rotating fighter) */}
      <div className="my-auto flex items-center justify-between gap-4 py-2">
        <div className="pointer-events-auto ui-fade-in hidden w-64 space-y-2.5 md:block">
          <div className="flex items-center gap-3">
            <FighterPortrait
              fighter={active}
              size="lg"
              corner={pickingSide === 'player' ? 'red' : 'blue'}
            />
            <div className="min-w-0">
              <div className="text-[11px] font-semibold tracking-[0.12em] text-[#d4a24c]">
                {active.country} · Rank #{active.rank}
              </div>
              <h2 className="font-display text-3xl font-extrabold leading-[0.94] text-[#f4f1ea]">
                {active.name}
              </h2>
              <p className="mt-1 truncate text-xs font-medium text-white/70">
                &ldquo;{active.nickname}&rdquo;
              </p>
            </div>
          </div>
          <p className="text-xs font-medium text-white/75">{active.style}</p>
          <p className="text-xs leading-relaxed text-white/60">{active.bio}</p>
          <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 border-t border-white/10 pt-3 text-xs">
            <div>
              <span className="text-white/45">Division</span>
              <div className="font-semibold text-white/90">{active.weightClass}</div>
            </div>
            <div>
              <span className="text-white/45">Stance</span>
              <div className="font-semibold capitalize text-white/90">{active.stance}</div>
            </div>
            <div>
              <span className="text-white/45">Height</span>
              <div className="font-mono-num font-semibold text-white/90">
                {active.appearance.heightMeters.toFixed(2)} m
              </div>
            </div>
            <div>
              <span className="text-white/45">Weight</span>
              <div className="font-mono-num font-semibold text-white/90">
                {active.appearance.weightKg} kg
              </div>
            </div>
          </div>
          <div className="pt-1 text-xs text-white/50">
            Record: <span className="font-mono-num text-white/80">{active.record}</span>
          </div>
        </div>

        {/* Center hint (subtle, non-blocking) */}
        <div className="self-end pb-1 text-[11px] font-medium text-white/45">
          Drag to rotate 3D preview
        </div>

        {/* Compact Right Stats Panel */}
        <div className="pointer-events-auto ui-fade-in w-56 rounded-lg border border-white/12 bg-[#12141a]/92 p-4 sm:w-64">
          <div className="mb-3 flex items-baseline justify-between border-b border-white/10 pb-2">
            <div>
              <div className="text-[11px] text-white/50 md:hidden">{active.name}</div>
              <div className="text-xs font-semibold tracking-wide text-white/80">Attributes</div>
            </div>
            <div className="font-mono-num text-2xl font-bold text-[#d4a24c]">{overall}</div>
          </div>
          <div className="space-y-2.5">
            {STAT_ROWS.map(({ key, label }) => {
              const val = active.attributes[key];
              return (
                <div key={key}>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="text-white/70">{label}</span>
                    <span className="font-mono-num font-semibold text-white/95">{val}</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full transition-all duration-200"
                      style={{
                        width: `${val}%`,
                        backgroundColor:
                          pickingSide === 'player' ? '#d93829' : '#2563eb',
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mt-3 flex items-center justify-between border-t border-white/10 pt-2.5 text-[11px] text-white/60">
            <span className="truncate">
              {player.name.split(' ')[1]} vs {opponent.name.split(' ')[1]}
            </span>
            <button
              onClick={handleRandomOpponent}
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap font-semibold text-[#d4a24c] hover:text-[#e6ba6c]"
            >
              <Shuffle className="h-3 w-3" />
              Random
            </button>
          </div>
        </div>
      </div>

      {/* Bottom Compact 8-Fighter Roster Dock */}
      <div className="pointer-events-auto mx-auto w-full max-w-5xl rounded-lg border border-white/12 bg-[#12141a]/94 p-2">
        <div className="no-scrollbar flex items-stretch gap-2 overflow-x-auto">
          {FIGHTERS.map((f) => {
            const isPlayer = f.id === playerFighterId;
            const isOpponent = f.id === opponentFighterId;
            const isFocused = f.id === activeId;
            return (
              <button
                key={f.id}
                onClick={() => handleSelect(f.id)}
                className={`flex min-w-[110px] flex-1 flex-col items-start justify-between rounded-md border px-2.5 py-2 text-left transition-colors ${
                  isFocused
                    ? pickingSide === 'player'
                      ? 'border-[#d93829] bg-[#d93829]/18'
                      : 'border-[#2563eb] bg-[#2563eb]/20'
                    : 'border-white/10 bg-white/[0.03] hover:border-white/25 hover:bg-white/[0.07]'
                }`}
              >
                <div className="flex w-full items-center justify-between gap-1.5">
                  <FighterPortrait
                    fighter={f}
                    size="sm"
                    corner={isPlayer ? 'red' : isOpponent ? 'blue' : 'neutral'}
                  />
                  <span className="font-mono-num text-[10px] font-semibold text-white/65">
                    {isPlayer ? 'YOU' : isOpponent ? 'OPP' : getFighterOverall(f)}
                  </span>
                </div>
                <div className="mt-1.5 w-full truncate text-xs font-bold text-[#f2f0ea]">
                  {f.name}
                </div>
                <div className="w-full truncate text-[10px] text-white/55">
                  {f.weightClass} · {f.stance === 'southpaw' ? 'SP' : 'OR'}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
