/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef } from 'react';
import { BoxingEngine } from './game/BoxingEngine';
import { GameMode } from './game/types';
import { useGameStore } from './store/gameStore';
import { CharacterSelect } from './ui/CharacterSelect';
import { FightHUD } from './ui/FightHUD';
import { GameModes } from './ui/GameModes';
import { MainMenu } from './ui/MainMenu';
import { MatchResults } from './ui/MatchResults';
import { PauseMenu } from './ui/PauseMenu';
import { SettingsModal } from './ui/SettingsModal';

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<BoxingEngine | null>(null);

  const screen = useGameStore((s) => s.screen);
  const previousScreen = useGameStore((s) => s.previousScreen);
  const settings = useGameStore((s) => s.settings);
  const webglError = useGameStore((s) => s.webglError);
  const setScreen = useGameStore((s) => s.setScreen);
  const setMode = useGameStore((s) => s.setMode);

  // Mount Three.js + Rapier engine exactly once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const initialSettings = useGameStore.getState().settings;
    const engine = new BoxingEngine(container, initialSettings, {
      onHudUpdate: (snap) => {
        useGameStore.getState().setHud(snap);
      },
      onPauseRequest: () => {
        const cur = useGameStore.getState().screen;
        if (cur === 'fighting') {
          engineRef.current?.setPaused(true);
          useGameStore.getState().setScreen('paused');
        } else if (cur === 'paused') {
          engineRef.current?.setPaused(false);
          useGameStore.getState().setScreen('fighting');
        }
      },
      onMatchComplete: (result) => {
        const store = useGameStore.getState();
        store.recordMatchResult(result);
        if (result.mode === 'tournament') {
          store.advanceTournament(result.winner === 'player');
        }
        store.setScreen('results');
      },
      onWebglError: (err) => {
        useGameStore.getState().setWebglError(err);
      },
    });

    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Sync live settings changes into the engine without recreating WebGL
  useEffect(() => {
    engineRef.current?.applySettings(settings);
  }, [settings]);

  // Keep 3D scene camera mode synchronized with UI screen transitions
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const state = useGameStore.getState();
    if (screen === 'menu') {
      engine.loadMenuFighters(state.playerFighterId, state.opponentFighterId);
    } else if (screen === 'characters') {
      engine.showCharacterPreview(state.playerFighterId);
    }
  }, [screen]);

  const launchFight = (mode: GameMode) => {
    const state = useGameStore.getState();
    setMode(mode);
    setScreen('fighting');
    engineRef.current?.startMatch(state.playerFighterId, state.opponentFighterId, mode);
  };

  const handlePause = () => {
    engineRef.current?.setPaused(true);
    setScreen('paused');
  };

  const handleResume = () => {
    engineRef.current?.setPaused(false);
    setScreen('fighting');
  };

  const handleRestart = () => {
    const state = useGameStore.getState();
    engineRef.current?.startMatch(state.playerFighterId, state.opponentFighterId, state.mode);
    setScreen('fighting');
  };

  const handleMainMenu = () => {
    engineRef.current?.setPaused(false);
    setScreen('menu');
  };

  const handleNextBout = () => {
    const state = useGameStore.getState();
    engineRef.current?.startMatch(state.playerFighterId, state.opponentFighterId, state.mode);
    setScreen('fighting');
  };

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#090a0d]">
      {/* Isolated Full-Viewport WebGL Canvas Container */}
      <div ref={mountRef} className="fixed inset-0 h-full w-full touch-none" />

      {/* Graceful WebGL fallback */}
      {webglError && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#090a0d] p-6 text-center">
          <div className="max-w-sm rounded-lg border border-white/15 bg-[#12141a] p-6">
            <h1 className="font-display text-2xl font-bold text-[#f4f1ea]">
              3D Renderer Unavailable
            </h1>
            <p className="mt-2 text-sm text-white/65">{webglError}</p>
          </div>
        </div>
      )}

      {/* Active UI Layer */}
      {screen === 'menu' && (
        <MainMenu
          onQuickFight={() => launchFight('quick')}
          onPractice={() => launchFight('practice')}
        />
      )}

      {screen === 'characters' && (
        <CharacterSelect
          onStartFight={() => launchFight('quick')}
          onPreviewFighter={(id) => engineRef.current?.showCharacterPreview(id)}
        />
      )}

      {screen === 'modes' && <GameModes onLaunchMode={launchFight} />}

      {(screen === 'fighting' || screen === 'paused') && (
        <FightHUD
          input={engineRef.current?.input ?? null}
          onPause={handlePause}
        />
      )}

      {screen === 'paused' && (
        <PauseMenu
          onResume={handleResume}
          onRestart={handleRestart}
          onSettings={() => setScreen('settings')}
          onMainMenu={handleMainMenu}
        />
      )}

      {screen === 'settings' && (
        <SettingsModal
          onBack={() => {
            if (previousScreen === 'fighting') {
              engineRef.current?.setPaused(true);
              setScreen('paused');
            } else {
              setScreen(previousScreen);
            }
          }}
        />
      )}

      {screen === 'results' && (
        <MatchResults
          onRematch={handleRestart}
          onNextBout={handleNextBout}
          onMainMenu={handleMainMenu}
        />
      )}
    </div>
  );
}
