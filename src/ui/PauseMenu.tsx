import React from 'react';
import { Play, RotateCcw, SlidersHorizontal, Home } from 'lucide-react';

interface PauseMenuProps {
  onResume: () => void;
  onRestart: () => void;
  onSettings: () => void;
  onMainMenu: () => void;
}

export const PauseMenu: React.FC<PauseMenuProps> = ({
  onResume,
  onRestart,
  onSettings,
  onMainMenu,
}) => {
  return (
    <div className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-[#090a0d]/80 p-4">
      <div className="ui-fade-in w-full max-w-xs rounded-lg border border-white/15 bg-[#12141a] p-6 text-center">
        <h2 className="font-display text-4xl font-extrabold tracking-wide text-[#f4f1ea]">
          Paused
        </h2>
        <div className="mt-5 flex flex-col gap-2.5">
          <button
            onClick={onResume}
            className="inline-flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-md bg-[#d93829] px-4 py-3 text-sm font-bold text-white transition-colors hover:bg-[#e84435]"
          >
            <Play className="h-4 w-4 fill-current" />
            Resume Fight
          </button>
          <button
            onClick={onRestart}
            className="inline-flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-md border border-white/15 bg-white/[0.04] px-4 py-2.5 text-sm font-semibold text-white/90 transition-colors hover:border-white/35 hover:text-white"
          >
            <RotateCcw className="h-4 w-4" />
            Restart Bout
          </button>
          <button
            onClick={onSettings}
            className="inline-flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-md border border-white/15 bg-white/[0.04] px-4 py-2.5 text-sm font-semibold text-white/90 transition-colors hover:border-white/35 hover:text-white"
          >
            <SlidersHorizontal className="h-4 w-4" />
            Settings
          </button>
          <button
            onClick={onMainMenu}
            className="inline-flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-md border border-white/10 px-4 py-2.5 text-sm font-medium text-white/65 transition-colors hover:text-white"
          >
            <Home className="h-4 w-4" />
            Main Menu
          </button>
        </div>
      </div>
    </div>
  );
};
