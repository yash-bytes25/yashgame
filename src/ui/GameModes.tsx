import React from 'react';
import { ArrowLeft, Swords, Trophy, Award, Dumbbell, RotateCcw } from 'lucide-react';
import { useGameStore } from '../store/gameStore';
import { getFighterById } from '../game/characters/roster';

interface GameModesProps {
  onLaunchMode: (mode: 'quick' | 'practice' | 'tournament' | 'career') => void;
}

export const GameModes: React.FC<GameModesProps> = ({ onLaunchMode }) => {
  const setScreen = useGameStore((s) => s.setScreen);
  const playerFighterId = useGameStore((s) => s.playerFighterId);
  const career = useGameStore((s) => s.career);
  const resetCareer = useGameStore((s) => s.resetCareer);
  const startTournament = useGameStore((s) => s.startTournament);
  const startCareer = useGameStore((s) => s.startCareer);

  const player = getFighterById(playerFighterId);

  const handleTournament = () => {
    startTournament(playerFighterId);
    onLaunchMode('tournament');
  };

  const handleCareer = () => {
    if (!career.playerId || career.playerId !== playerFighterId) {
      startCareer(playerFighterId);
    }
    onLaunchMode('career');
  };

  return (
    <div className="pointer-events-auto fixed inset-0 z-20 flex flex-col justify-between bg-[#090a0d]/88 p-6 md:p-10">
      <div className="flex items-center justify-between gap-4">
        <button
          onClick={() => setScreen('menu')}
          className="inline-flex items-center gap-2 whitespace-nowrap rounded-md border border-white/15 bg-[#12141a] px-3.5 py-2 text-xs font-semibold text-white/85 transition-colors hover:border-white/35 hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back
        </button>
        <div className="text-xs font-medium text-white/60">
          Selected Fighter: <span className="font-semibold text-white">{player.name}</span>
        </div>
      </div>

      <div className="ui-fade-in mx-auto w-full max-w-4xl">
        <h2 className="font-display text-4xl font-extrabold text-[#f4f1ea] md:text-5xl">
          Game Modes
        </h2>
        <p className="mt-1.5 text-sm text-white/65">
          Choose a single bout, spar with live hit data, conquer the 8-fighter knockout bracket,
          or climb the championship rankings.
        </p>

        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
          {/* Quick Fight */}
          <button
            onClick={() => onLaunchMode('quick')}
            className="flex flex-col items-start justify-between rounded-lg border border-white/12 bg-[#12141a] p-5 text-left transition-colors hover:border-[#d93829]"
          >
            <div className="w-full">
              <div className="flex items-center justify-between">
                <Swords className="h-5 w-5 text-[#d93829]" />
                <span className="font-mono-num text-[11px] text-white/50">1v1 Match</span>
              </div>
              <h3 className="mt-3 font-display text-2xl font-bold text-[#f2f0ea]">Quick Fight</h3>
              <p className="mt-1 text-xs leading-relaxed text-white/65">
                Jump straight into a regulation championship bout against your selected opponent.
              </p>
            </div>
            <div className="mt-4 text-xs font-bold text-[#d93829]">Enter Ring</div>
          </button>

          {/* Practice Mode */}
          <button
            onClick={() => onLaunchMode('practice')}
            className="flex flex-col items-start justify-between rounded-lg border border-white/12 bg-[#12141a] p-5 text-left transition-colors hover:border-[#d4a24c]"
          >
            <div className="w-full">
              <div className="flex items-center justify-between">
                <Dumbbell className="h-5 w-5 text-[#d4a24c]" />
                <span className="font-mono-num text-[11px] text-white/50">Sparring</span>
              </div>
              <h3 className="mt-3 font-display text-2xl font-bold text-[#f2f0ea]">
                Practice Mode
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-white/65">
                Unlimited stamina and live punch readout showing exact hit zone and damage per
                strike.
              </p>
            </div>
            <div className="mt-4 text-xs font-bold text-[#d4a24c]">Start Sparring</div>
          </button>

          {/* Tournament Mode */}
          <button
            onClick={handleTournament}
            className="flex flex-col items-start justify-between rounded-lg border border-white/12 bg-[#12141a] p-5 text-left transition-colors hover:border-[#2563eb]"
          >
            <div className="w-full">
              <div className="flex items-center justify-between">
                <Trophy className="h-5 w-5 text-[#4f8ef7]" />
                <span className="font-mono-num text-[11px] text-white/50">3 Bouts</span>
              </div>
              <h3 className="mt-3 font-display text-2xl font-bold text-[#f2f0ea]">
                Tournament Mode
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-white/65">
                Single-elimination 8-fighter bracket. Win quarterfinal, semifinal, and final to
                claim the cup.
              </p>
            </div>
            <div className="mt-4 text-xs font-bold text-[#4f8ef7]">Begin Bracket</div>
          </button>

          {/* Career Mode */}
          <div className="flex flex-col justify-between rounded-lg border border-white/12 bg-[#12141a] p-5 text-left">
            <div>
              <div className="flex items-center justify-between">
                <Award className="h-5 w-5 text-[#d4a24c]" />
                <span className="font-mono-num text-[11px] text-white/55">
                  {career.playerId
                    ? career.isChampion
                      ? 'Champion'
                      : `Rank #${career.currentRank}`
                    : 'Unranked'}
                </span>
              </div>
              <h3 className="mt-3 font-display text-2xl font-bold text-[#f2f0ea]">Career Mode</h3>
              <p className="mt-1 text-xs leading-relaxed text-white/65">
                {career.playerId
                  ? `Record: ${career.wins}W - ${career.losses}L (${career.kos} KO) · Defeated ${career.defeatedIds.length}/7 contenders.`
                  : 'Climb from #8 prospect to #1 World Champion. Progress saves automatically.'}
              </p>
            </div>
            <div className="mt-4 flex items-center justify-between gap-2">
              <button
                onClick={handleCareer}
                className="text-xs font-bold text-[#d4a24c] hover:text-[#e7bc70]"
              >
                {career.playerId === playerFighterId ? 'Continue Career' : 'Start Career'}
              </button>
              {career.playerId && (
                <button
                  onClick={resetCareer}
                  className="inline-flex items-center gap-1 text-[11px] text-white/45 hover:text-white/80"
                >
                  <RotateCcw className="h-3 w-3" />
                  Reset
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="text-xs text-white/40">
        All fights use Rapier 3D collision detection and 10-point-must round scoring.
      </div>
    </div>
  );
};
