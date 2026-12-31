import React from 'react';
import { ArrowLeft } from 'lucide-react';
import { useGameStore } from '../store/gameStore';
import { Difficulty, GraphicsQuality, TouchControlMode } from '../game/types';

interface SettingsModalProps {
  onBack: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({ onBack }) => {
  const settings = useGameStore((s) => s.settings);
  const updateSettings = useGameStore((s) => s.updateSettings);

  const difficulties: Difficulty[] = ['easy', 'normal', 'hard', 'pro'];
  const qualities: GraphicsQuality[] = ['low', 'medium', 'high'];
  const roundOptions = [1, 3, 5, 12];
  const touchOptions: Array<{ id: TouchControlMode; label: string }> = [
    { id: 'always', label: 'Always On' },
    { id: 'auto', label: 'Auto' },
    { id: 'off', label: 'Off' },
  ];

  return (
    <div className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-[#090a0d]/88 p-4">
      <div className="ui-fade-in w-full max-w-lg rounded-lg border border-white/15 bg-[#12141a] p-6">
        <div className="mb-5 flex items-center justify-between border-b border-white/10 pb-3">
          <h2 className="font-display text-3xl font-bold text-[#f4f1ea]">Settings</h2>
          <button
            onClick={onBack}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-white/15 px-3 py-1.5 text-xs font-semibold text-white/80 hover:border-white/35 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Done
          </button>
        </div>

        <div className="space-y-4 text-xs">
          {/* AI Difficulty */}
          <div>
            <div className="mb-1.5 font-semibold text-white/75">AI Difficulty</div>
            <div className="grid grid-cols-4 gap-1.5">
              {difficulties.map((d) => (
                <button
                  key={d}
                  onClick={() => updateSettings({ difficulty: d })}
                  className={`rounded border px-2 py-2 font-semibold capitalize transition-colors ${
                    settings.difficulty === d
                      ? 'border-[#d4a24c] bg-[#d4a24c]/18 text-[#f4f1ea]'
                      : 'border-white/10 bg-white/[0.03] text-white/60 hover:text-white'
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>

          {/* Graphics Quality */}
          <div>
            <div className="mb-1.5 font-semibold text-white/75">
              Graphics Quality (Android / Desktop)
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {qualities.map((q) => (
                <button
                  key={q}
                  onClick={() => updateSettings({ graphicsQuality: q })}
                  className={`rounded border px-2 py-2 font-semibold capitalize transition-colors ${
                    settings.graphicsQuality === q
                      ? 'border-[#d4a24c] bg-[#d4a24c]/18 text-[#f4f1ea]'
                      : 'border-white/10 bg-white/[0.03] text-white/60 hover:text-white'
                  }`}
                >
                  {q}
                </button>
              ))}
            </div>
          </div>

          {/* Rounds */}
          <div>
            <div className="mb-1.5 font-semibold text-white/75">Match Length</div>
            <div className="grid grid-cols-4 gap-1.5">
              {roundOptions.map((r) => (
                <button
                  key={r}
                  onClick={() => updateSettings({ totalRounds: r })}
                  className={`font-mono-num rounded border px-2 py-2 font-semibold transition-colors ${
                    settings.totalRounds === r
                      ? 'border-[#d4a24c] bg-[#d4a24c]/18 text-[#f4f1ea]'
                      : 'border-white/10 bg-white/[0.03] text-white/60 hover:text-white'
                  }`}
                >
                  {r} {r === 1 ? 'Round' : 'Rounds'}
                </button>
              ))}
            </div>
          </div>

          {/* Touch Controls */}
          <div>
            <div className="mb-1.5 font-semibold text-white/75">On-Screen Touch Controls</div>
            <div className="grid grid-cols-3 gap-1.5">
              {touchOptions.map((t) => (
                <button
                  key={t.id}
                  onClick={() => updateSettings({ touchControls: t.id })}
                  className={`whitespace-nowrap rounded border px-2 py-2 font-semibold transition-colors ${
                    settings.touchControls === t.id
                      ? 'border-[#d4a24c] bg-[#d4a24c]/18 text-[#f4f1ea]'
                      : 'border-white/10 bg-white/[0.03] text-white/60 hover:text-white'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {/* Audio sliders */}
          <div className="grid grid-cols-2 gap-4 pt-1">
            <label className="block">
              <div className="mb-1 flex justify-between text-white/70">
                <span>Master Volume</span>
                <span className="font-mono-num">{Math.round(settings.masterVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.masterVolume}
                onChange={(e) => updateSettings({ masterVolume: parseFloat(e.target.value) })}
                className="w-full accent-[#d4a24c]"
              />
            </label>
            <label className="block">
              <div className="mb-1 flex justify-between text-white/70">
                <span>Crowd Volume</span>
                <span className="font-mono-num">{Math.round(settings.crowdVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.crowdVolume}
                onChange={(e) => updateSettings({ crowdVolume: parseFloat(e.target.value) })}
                className="w-full accent-[#d4a24c]"
              />
            </label>
          </div>

          <label className="block">
            <div className="mb-1 flex justify-between text-white/70">
              <span>Camera Sensitivity</span>
              <span className="font-mono-num">{settings.cameraSensitivity.toFixed(1)}x</span>
            </div>
            <input
              type="range"
              min={0.5}
              max={1.6}
              step={0.1}
              value={settings.cameraSensitivity}
              onChange={(e) => updateSettings({ cameraSensitivity: parseFloat(e.target.value) })}
              className="w-full accent-[#d4a24c]"
            />
          </label>
        </div>
      </div>
    </div>
  );
};
