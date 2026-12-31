import React, { useRef, useState } from 'react';
import { Pause } from 'lucide-react';
import { getFighterById } from '../game/characters/roster';
import { PunchType } from '../game/types';
import { useGameStore } from '../store/gameStore';
import { InputManager } from '../systems/input/inputManager';
import { FighterPortrait } from './FighterPortrait';

interface FightHUDProps {
  input: InputManager | null;
  onPause: () => void;
}

export const FightHUD: React.FC<FightHUDProps> = ({ input, onPause }) => {
  const hud = useGameStore((s) => s.hud);
  const mode = useGameStore((s) => s.mode);
  const playerFighterId = useGameStore((s) => s.playerFighterId);
  const opponentFighterId = useGameStore((s) => s.opponentFighterId);
  const settings = useGameStore((s) => s.settings);

  const player = getFighterById(playerFighterId);
  const opponent = getFighterById(opponentFighterId);

  // Virtual Joystick state (bottom-left)
  const joyRef = useRef<HTMLDivElement | null>(null);
  const activeJoyPointer = useRef<number | null>(null);
  const [joyKnob, setJoyKnob] = useState({ x: 0, y: 0 });
  const [blockHeld, setBlockHeld] = useState(false);
  const [bodyMode, setBodyMode] = useState(false);

  if (!hud) return null;

  const pHealthPct = Math.max(0, Math.min(100, (hud.playerHealth / hud.playerMaxHealth) * 100));
  const pStamPct = Math.max(0, Math.min(100, (hud.playerStamina / hud.playerMaxStamina) * 100));
  const oHealthPct = Math.max(0, Math.min(100, (hud.opponentHealth / hud.opponentMaxHealth) * 100));
  const oStamPct = Math.max(0, Math.min(100, (hud.opponentStamina / hud.opponentMaxStamina) * 100));

  const mins = Math.floor(Math.max(0, hud.timeRemaining) / 60);
  const secs = Math.floor(Math.max(0, hud.timeRemaining) % 60);
  const timerStr =
    mode === 'practice'
      ? 'SPAR'
      : `${mins}:${secs.toString().padStart(2, '0')}`;

  const pScoreTotal = hud.scores.reduce((a, r) => a + r.player, 0);
  const oScoreTotal = hud.scores.reduce((a, r) => a + r.opponent, 0);

  const isTouchDevice =
    typeof window !== 'undefined' &&
    ('ontouchstart' in window || navigator.maxTouchPoints > 0 || window.innerWidth <= 960);
  const showTouch =
    settings.touchControls === 'always' ||
    (settings.touchControls === 'auto' && isTouchDevice);

  // Multi-touch joystick handlers
  const updateJoystick = (clientX: number, clientY: number) => {
    const el = joyRef.current;
    if (!el || !input) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.36;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setJoyKnob({ x: dx, y: dy });
    // Screen Y down = backward (-1), up = forward (+1)
    input.setTouchJoystick(dx / maxR, -dy / maxR);
  };

  const handleJoyDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    activeJoyPointer.current = e.pointerId;
    updateJoystick(e.clientX, e.clientY);
  };

  const handleJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activeJoyPointer.current !== e.pointerId) return;
    e.stopPropagation();
    updateJoystick(e.clientX, e.clientY);
  };

  const handleJoyUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activeJoyPointer.current !== e.pointerId) return;
    e.stopPropagation();
    activeJoyPointer.current = null;
    setJoyKnob({ x: 0, y: 0 });
    input?.setTouchJoystick(0, 0);
  };

  const triggerPunch = (type: PunchType) => (e: React.PointerEvent) => {
    e.stopPropagation();
    e.preventDefault();
    input?.triggerTouchPunch(type);
  };

  const triggerUpper = (e: React.PointerEvent) => {
    e.stopPropagation();
    e.preventDefault();
    input?.triggerTouchUppercut();
  };

  const triggerDodge = (e: React.PointerEvent) => {
    e.stopPropagation();
    e.preventDefault();
    input?.triggerTouchDodge();
  };

  const handleBlockDown = (e: React.PointerEvent) => {
    e.stopPropagation();
    e.preventDefault();
    setBlockHeld(true);
    input?.setTouchBlocking(true);
  };

  const handleBlockUp = (e: React.PointerEvent) => {
    e.stopPropagation();
    e.preventDefault();
    setBlockHeld(false);
    input?.setTouchBlocking(false);
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-2.5 sm:p-4">
      {/* TOP BROADCAST BAR: Player | Round/Timer/Pause | Opponent */}
      <div className="flex items-start justify-between gap-2 sm:gap-4">
        {/* Top-Left: Player */}
        <div className="flex w-[38%] max-w-xs items-start gap-2">
          <FighterPortrait fighter={player} size="md" corner="red" className="hidden sm:block" />
          <FighterPortrait fighter={player} size="xs" corner="red" className="mt-0.5 sm:hidden" />
          <div className="min-w-0 flex-1">
            <div className="mb-1 flex items-baseline justify-between gap-2">
              <span className="truncate font-display text-base font-extrabold tracking-wide text-[#f4f1ea] sm:text-xl">
                {player.name}
              </span>
              <span className="font-mono-num shrink-0 text-[10px] font-semibold text-white/65 sm:text-xs">
                {Math.round(pHealthPct)}%
              </span>
            </div>
            {/* Health bar */}
            <div className="h-2.5 w-full overflow-hidden rounded-sm border border-white/15 bg-[#0e1016]/90 sm:h-3">
              <div
                className="h-full transition-[width] duration-100"
                style={{
                  width: `${pHealthPct}%`,
                  backgroundColor: pHealthPct < 28 ? '#ef4444' : '#d93829',
                }}
              />
            </div>
            {/* Stamina bar */}
            <div className="mt-1 h-1.5 w-[88%] overflow-hidden rounded-sm bg-[#0e1016]/85">
              <div
                className="h-full bg-[#d4a24c] transition-[width] duration-75"
                style={{ width: `${pStamPct}%` }}
              />
            </div>
            <div className="mt-0.5 flex items-center gap-2 text-[10px] text-white/55">
              <span className="capitalize">{player.stance}</span>
              {hud.playerKnockdowns > 0 && (
                <>
                  <span>·</span>
                  <span className="font-mono-num text-[#e5483a]">KD {hud.playerKnockdowns}</span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Top-Center: Round, Timer, Score, Pause */}
        <div className="flex shrink-0 flex-col items-center">
          <div className="flex items-center gap-2 rounded-md border border-white/15 bg-[#0d0f15]/92 px-2.5 py-1 sm:gap-3 sm:px-3.5 sm:py-1.5">
            <div className="text-center">
              <div className="font-display text-[10px] font-bold tracking-[0.14em] text-[#d4a24c] sm:text-[11px]">
                {mode === 'practice' ? 'PRACTICE' : `RD ${hud.round}/${hud.totalRounds}`}
              </div>
              <div className="font-mono-num text-lg font-bold leading-none text-[#f4f1ea] sm:text-2xl">
                {timerStr}
              </div>
            </div>
            <button
              onClick={onPause}
              aria-label="Pause Fight"
              className="pointer-events-auto flex h-8 w-8 items-center justify-center rounded border border-white/15 bg-white/[0.06] text-white/85 transition-colors hover:border-[#d4a24c] hover:text-white sm:h-9 sm:w-9"
            >
              <Pause className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </button>
          </div>
          {hud.scores.length > 0 && (
            <div className="font-mono-num mt-1 text-[10px] font-semibold text-white/70">
              {pScoreTotal} - {oScoreTotal}
            </div>
          )}
        </div>

        {/* Top-Right: Opponent */}
        <div className="flex w-[38%] max-w-xs items-start justify-end gap-2 text-right">
          <div className="min-w-0 flex-1">
            <div className="mb-1 flex items-baseline justify-between gap-2">
              <span className="font-mono-num shrink-0 text-[10px] font-semibold text-white/65 sm:text-xs">
                {Math.round(oHealthPct)}%
              </span>
              <span className="truncate font-display text-base font-extrabold tracking-wide text-[#f4f1ea] sm:text-xl">
                {opponent.name}
              </span>
            </div>
            {/* Health bar (drains inward) */}
            <div className="flex h-2.5 w-full justify-end overflow-hidden rounded-sm border border-white/15 bg-[#0e1016]/90 sm:h-3">
              <div
                className="h-full transition-[width] duration-100"
                style={{
                  width: `${oHealthPct}%`,
                  backgroundColor: oHealthPct < 28 ? '#f59e0b' : '#2563eb',
                }}
              />
            </div>
            {/* Stamina bar */}
            <div className="ml-auto mt-1 flex h-1.5 w-[88%] justify-end overflow-hidden rounded-sm bg-[#0e1016]/85">
              <div
                className="h-full bg-[#60a5fa] transition-[width] duration-75"
                style={{ width: `${oStamPct}%` }}
              />
            </div>
            <div className="mt-0.5 flex items-center justify-end gap-2 text-[10px] text-white/55">
              {hud.opponentKnockdowns > 0 && (
                <>
                  <span className="font-mono-num text-[#60a5fa]">KD {hud.opponentKnockdowns}</span>
                  <span>·</span>
                </>
              )}
              <span className="capitalize">{opponent.stance}</span>
            </div>
          </div>
          <FighterPortrait fighter={opponent} size="md" corner="blue" className="hidden sm:block" />
          <FighterPortrait fighter={opponent} size="xs" corner="blue" className="mt-0.5 sm:hidden" />
        </div>
      </div>

      {/* Practice Mode Strike Readout */}
      {mode === 'practice' && hud.practiceLastPunch && (
        <div className="mx-auto mt-1 text-center text-xs text-white/80">
          <span className="font-semibold text-[#d4a24c]">{hud.practiceLastPunch}</span>
          <span className="mx-1.5 text-white/35">·</span>
          <span className="font-mono-num">{hud.practiceLastDamage} DMG</span>
          {hud.practiceLastZone && (
            <>
              <span className="mx-1.5 text-white/35">·</span>
              <span className="capitalize text-white/65">{hud.practiceLastZone}</span>
            </>
          )}
        </div>
      )}

      {/* CENTER BANNERS & CALLOUTS */}
      <div className="my-auto flex flex-col items-center justify-center gap-2 text-center">
        {hud.bannerText && (
          <div
            className="font-display text-4xl font-extrabold tracking-[0.06em] sm:text-6xl"
            style={{
              color:
                hud.bannerTone === 'gold'
                  ? '#d4a24c'
                  : hud.bannerTone === 'red'
                  ? '#ef4444'
                  : hud.bannerTone === 'blue'
                  ? '#60a5fa'
                  : '#f4f1ea',
              textShadow: '0 4px 18px rgba(0,0,0,0.85)',
            }}
          >
            {hud.bannerText}
          </div>
        )}

        {hud.phase === 'knockdown' && hud.knockdownCount > 0 && (
          <div className="pointer-events-auto flex flex-col items-center gap-2">
            <div
              className="font-mono-num text-6xl font-bold leading-none text-[#f4f1ea] sm:text-7xl"
              style={{ textShadow: '0 4px 20px rgba(0,0,0,0.9)' }}
            >
              {hud.knockdownCount}
            </div>
            {hud.knockdownTarget === 'player' && (
              <div className="flex flex-col items-center gap-1.5">
                <div className="h-2.5 w-48 overflow-hidden rounded-full border border-white/25 bg-[#0e1016]">
                  <div
                    className="h-full bg-[#d4a24c] transition-[width] duration-75"
                    style={{ width: `${Math.round(hud.recoveryProgress * 100)}%` }}
                  />
                </div>
                <button
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    input?.triggerGetupTap();
                  }}
                  className="touch-btn rounded-md bg-[#d93829] px-5 py-2 text-xs font-extrabold tracking-wide text-white"
                >
                  TAP TO GET UP
                </button>
              </div>
            )}
          </div>
        )}

        {!hud.bannerText && hud.calloutText && (
          <div
            key={hud.calloutId}
            className="font-display text-2xl font-extrabold tracking-[0.12em] text-[#d4a24c] sm:text-3xl"
            style={{ textShadow: '0 3px 12px rgba(0,0,0,0.85)' }}
          >
            {hud.calloutText}
          </div>
        )}
      </div>

      {/* BOTTOM CONTROLS: Virtual Joystick (Left) + Boxing Action Buttons (Right) */}
      {showTouch ? (
        <div className="flex items-end justify-between gap-2 pb-1">
          {/* Bottom-Left Virtual Movement Joystick */}
          <div className="pointer-events-auto flex flex-col items-center gap-1">
            <div
              ref={joyRef}
              onPointerDown={handleJoyDown}
              onPointerMove={handleJoyMove}
              onPointerUp={handleJoyUp}
              onPointerCancel={handleJoyUp}
              className="relative flex h-28 w-28 touch-none items-center justify-center rounded-full border border-white/20 bg-[#0d0f15]/68 sm:h-32 sm:w-32"
            >
              {/* Crosshair ticks */}
              <div className="pointer-events-none h-px w-full bg-white/10" />
              <div className="pointer-events-none absolute h-full w-px bg-white/10" />
              {/* Inner thumb puck */}
              <div
                className="pointer-events-none absolute h-11 w-11 rounded-full border border-white/40 bg-[#d4a24c]/80 shadow-md sm:h-12 sm:w-12"
                style={{
                  transform: `translate3d(${joyKnob.x}px, ${joyKnob.y}px, 0)`,
                }}
              />
            </div>
            <span className="text-[10px] font-semibold tracking-wider text-white/45">MOVE</span>
          </div>

          {/* Bottom-Right Boxing Action Buttons */}
          <div className="pointer-events-auto flex flex-col items-end gap-1.5 sm:gap-2">
            {/* Row 1: Hooks & Uppercut & Body toggle */}
            <div className="flex items-center gap-1.5 sm:gap-2">
              <button
                onPointerDown={triggerPunch(bodyMode ? 'bodyHook' : 'leftHook')}
                className="touch-btn h-11 min-w-[66px] whitespace-nowrap rounded-md border border-white/20 bg-[#141720]/84 px-2.5 text-[11px] font-extrabold text-[#f2f0ea] hover:border-[#d4a24c] sm:h-12 sm:min-w-[82px] sm:text-xs"
              >
                L HOOK
              </button>
              <button
                onPointerDown={triggerPunch(bodyMode ? 'bodyHook' : 'rightHook')}
                className="touch-btn h-11 min-w-[66px] whitespace-nowrap rounded-md border border-white/20 bg-[#141720]/84 px-2.5 text-[11px] font-extrabold text-[#f2f0ea] hover:border-[#d4a24c] sm:h-12 sm:min-w-[82px] sm:text-xs"
              >
                R HOOK
              </button>
              <button
                onPointerDown={triggerUpper}
                className="touch-btn h-11 min-w-[68px] whitespace-nowrap rounded-md border border-[#d4a24c]/55 bg-[#2a2214]/86 px-2.5 text-[11px] font-extrabold text-[#f4d08a] hover:border-[#d4a24c] sm:h-12 sm:min-w-[84px] sm:text-xs"
              >
                UPPERCUT
              </button>
            </div>

            {/* Row 2: Jab, Cross, Dodge, Block, Body toggle */}
            <div className="flex items-center gap-1.5 sm:gap-2">
              <button
                onPointerDown={() => {
                  const next = !bodyMode;
                  setBodyMode(next);
                  input?.setTouchBodyModifier(next);
                }}
                data-active={bodyMode}
                className={`touch-btn h-11 min-w-[52px] whitespace-nowrap rounded-md border px-2 text-[10px] font-bold sm:h-12 sm:min-w-[58px] sm:text-[11px] ${
                  bodyMode
                    ? 'border-[#d4a24c] bg-[#d4a24c] text-[#090a0d]'
                    : 'border-white/18 bg-[#12141a]/80 text-white/75'
                }`}
              >
                BODY
              </button>
              <button
                onPointerDown={triggerDodge}
                className="touch-btn h-11 min-w-[60px] whitespace-nowrap rounded-md border border-white/22 bg-[#162033]/85 px-2.5 text-[11px] font-extrabold text-[#93c5fd] hover:border-[#60a5fa] sm:h-12 sm:min-w-[70px] sm:text-xs"
              >
                DODGE
              </button>
              <button
                onPointerDown={handleBlockDown}
                onPointerUp={handleBlockUp}
                onPointerCancel={handleBlockUp}
                onPointerLeave={handleBlockUp}
                data-active={blockHeld}
                className={`touch-btn h-11 min-w-[62px] whitespace-nowrap rounded-md border px-2.5 text-[11px] font-extrabold sm:h-12 sm:min-w-[72px] sm:text-xs ${
                  blockHeld
                    ? 'border-[#60a5fa] bg-[#2563eb] text-white'
                    : 'border-white/22 bg-[#141720]/84 text-white/90'
                }`}
              >
                BLOCK
              </button>
              <button
                onPointerDown={triggerPunch(bodyMode ? 'bodyJab' : 'jab')}
                className="touch-btn h-12 min-w-[62px] whitespace-nowrap rounded-md border border-[#d93829]/80 bg-[#b8241d]/88 px-3 text-xs font-extrabold text-white hover:bg-[#d93829] sm:h-14 sm:min-w-[76px] sm:text-sm"
              >
                JAB
              </button>
              <button
                onPointerDown={triggerPunch(bodyMode ? 'bodyHook' : 'cross')}
                className="touch-btn h-12 min-w-[68px] whitespace-nowrap rounded-md border border-[#e5483a] bg-[#d93829]/92 px-3 text-xs font-extrabold text-white hover:bg-[#e84435] sm:h-14 sm:min-w-[84px] sm:text-sm"
              >
                CROSS
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-center gap-3 pb-1 text-[11px] text-white/50">
          <span>WASD Move</span>
          <span>·</span>
          <span>LMB Jab / RMB Cross</span>
          <span>·</span>
          <span>Q / E Hooks</span>
          <span>·</span>
          <span>R Uppercut</span>
          <span>·</span>
          <span>F / G Body</span>
          <span>·</span>
          <span>Shift Block</span>
          <span>·</span>
          <span>Space Dodge</span>
        </div>
      )}
    </div>
  );
};
