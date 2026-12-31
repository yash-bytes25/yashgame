import React from 'react';
import { RotateCcw, Home, ArrowRight } from 'lucide-react';
import { getFighterById } from '../game/characters/roster';
import { useGameStore } from '../store/gameStore';
import { FighterPortrait } from './FighterPortrait';

interface MatchResultsProps {
  onRematch: () => void;
  onNextBout: () => void;
  onMainMenu: () => void;
}

export const MatchResults: React.FC<MatchResultsProps> = ({
  onRematch,
  onNextBout,
  onMainMenu,
}) => {
  const result = useGameStore((s) => s.lastResult);
  const tournament = useGameStore((s) => s.tournament);
  const career = useGameStore((s) => s.career);

  if (!result) return null;

  const player = getFighterById(result.playerId);
  const opponent = getFighterById(result.opponentId);
  const playerWon = result.winner === 'player';

  const mins = Math.floor(result.durationSeconds / 60);
  const secs = result.durationSeconds % 60;

  const pAcc =
    result.playerStats.punchesThrown > 0
      ? Math.round((result.playerStats.punchesLanded / result.playerStats.punchesThrown) * 100)
      : 0;
  const oAcc =
    result.opponentStats.punchesThrown > 0
      ? Math.round((result.opponentStats.punchesLanded / result.opponentStats.punchesThrown) * 100)
      : 0;

  const pTotal = result.scores.reduce((a, r) => a + r.player, 0);
  const oTotal = result.scores.reduce((a, r) => a + r.opponent, 0);

  const hasNextTournamentBout = result.mode === 'tournament' && playerWon && tournament.active;
  const hasNextCareerBout = result.mode === 'career' && playerWon && !career.isChampion;

  return (
    <div className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-[#090a0d]/85 p-4">
      <div className="ui-fade-in w-full max-w-xl rounded-lg border border-white/15 bg-[#12141a] p-6">
        <div className="border-b border-white/10 pb-4 text-center">
          <div className="text-xs font-semibold tracking-[0.18em] text-[#d4a24c]">
            {result.method} · ROUND {result.roundEnded} ·{' '}
            <span className="font-mono-num">
              {mins}:{secs.toString().padStart(2, '0')}
            </span>
          </div>
          <h2 className="mt-1 font-display text-5xl font-extrabold text-[#f4f1ea]">
            {result.winner === 'draw'
              ? 'Majority Draw'
              : playerWon
              ? `${player.name} Wins`
              : `${opponent.name} Wins`}
          </h2>
          {result.mode === 'career' && career.isChampion && (
            <p className="mt-1 text-xs font-bold text-[#d4a24c]">
              New World Champion Crowned
            </p>
          )}
        </div>

        {/* Stat Comparison Table */}
        <div className="my-5 grid grid-cols-3 gap-y-2.5 text-xs">
          <div className="flex items-center gap-2 font-display text-base font-bold text-[#e5483a]">
            <FighterPortrait fighter={player} size="sm" corner="red" />
            <span className="truncate">{player.name}</span>
          </div>
          <div className="self-center text-center text-[10px] uppercase tracking-wider text-white/40">
            Official Stats
          </div>
          <div className="flex items-center justify-end gap-2 text-right font-display text-base font-bold text-[#4f8ef7]">
            <span className="truncate">{opponent.name}</span>
            <FighterPortrait fighter={opponent} size="sm" corner="blue" />
          </div>

          <div className="font-mono-num text-white/90">
            {result.playerStats.punchesLanded}/{result.playerStats.punchesThrown} ({pAcc}%)
          </div>
          <div className="text-center text-white/55">Punches Landed</div>
          <div className="font-mono-num text-right text-white/90">
            {result.opponentStats.punchesLanded}/{result.opponentStats.punchesThrown} ({oAcc}%)
          </div>

          <div className="font-mono-num text-white/90">{result.playerStats.knockdowns}</div>
          <div className="text-center text-white/55">Knockdowns Scored</div>
          <div className="font-mono-num text-right text-white/90">
            {result.opponentStats.knockdowns}
          </div>

          <div className="font-mono-num text-white/90">{result.playerStats.counters}</div>
          <div className="text-center text-white/55">Counters</div>
          <div className="font-mono-num text-right text-white/90">
            {result.opponentStats.counters}
          </div>

          <div className="font-mono-num text-white/90">{result.playerStats.bestCombo}</div>
          <div className="text-center text-white/55">Best Combo</div>
          <div className="font-mono-num text-right text-white/90">
            {result.opponentStats.bestCombo}
          </div>

          {result.scores.length > 0 && (
            <>
              <div className="font-mono-num text-base font-bold text-[#d4a24c]">{pTotal}</div>
              <div className="self-center text-center text-white/55">Judges Score</div>
              <div className="font-mono-num text-right text-base font-bold text-[#d4a24c]">
                {oTotal}
              </div>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2.5 border-t border-white/10 pt-4">
          {hasNextTournamentBout || hasNextCareerBout ? (
            <button
              onClick={onNextBout}
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-md bg-[#d4a24c] px-5 py-2.5 text-sm font-extrabold text-[#090a0d] hover:bg-[#e3b562]"
            >
              Next Bout
              <ArrowRight className="h-4 w-4" />
            </button>
          ) : (
            <button
              onClick={onRematch}
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-md bg-[#d93829] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#e84435]"
            >
              <RotateCcw className="h-4 w-4" />
              Rematch
            </button>
          )}
          <button
            onClick={onMainMenu}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-md border border-white/15 bg-white/[0.04] px-5 py-2.5 text-sm font-semibold text-white/85 hover:border-white/35 hover:text-white"
          >
            <Home className="h-4 w-4" />
            Main Menu
          </button>
        </div>
      </div>
    </div>
  );
};
