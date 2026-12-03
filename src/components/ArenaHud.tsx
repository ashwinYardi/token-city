import React from 'react';
import { ArrowLeft, Crosshair, Flame, KeyRound, ShieldAlert, Timer } from 'lucide-react';
import type { ArenaHudState } from '../types/game';

interface Props {
  hud: ArenaHudState;
  onTempChange: (temp: number) => void;
  onAction: () => void;
  onExit: () => void;
}

export const ArenaHud: React.FC<Props> = ({ hud, onTempChange, onAction, onExit }) => {
  const pct = Math.min(100, Math.round((hud.progressCurrent / Math.max(1, hud.progressTotal)) * 100));

  return (
    <div className="arena-hud-layer">
      {/* Top Bar */}
      <div className="arena-top-bar">
        <button type="button" className="hud-pill hud-btn" onClick={onExit}>
          <ArrowLeft size={16} />
          <span>Back to the island</span>
        </button>

        <div className="hud-pill arena-title-pill">
          <strong>{hud.title}</strong>
          <span className="arena-sep">·</span>
          <span className="mono-num">
            {hud.progressLabel}: {hud.progressCurrent} / {hud.progressTotal} ({pct}%)
          </span>
        </div>

        <div className="hud-pill arena-stats-pill mono-num">
          <Timer size={15} />
          <span>{hud.timeSec.toFixed(1)}s</span>
          <span className="arena-sep">·</span>
          <ShieldAlert size={15} />
          <span>{hud.mistakes} mistakes</span>
        </div>
      </div>

      {/* Live Status / Radar Prompt */}
      <div className="arena-banner-stack">
        {hud.promptText && (
          <div className="arena-prompt-card">
            <div className="arena-prompt-main">{hud.promptText}</div>
            {hud.radarHint && <div className="arena-radar-line mono-num">{hud.radarHint}</div>}
          </div>
        )}
        <div className={`arena-status-pill tone-${hud.statusTone}`}>{hud.statusBanner}</div>
      </div>

      {/* Bottom Episode-Specific Tool Controls */}
      <div className="arena-bottom-dock">
        {hud.episodeId === 'l0-what-is-an-llm' && typeof hud.temperature === 'number' && (
          <div className="arena-dial-card">
            <div className="dial-header">
              <Flame size={16} />
              <span>Randomness dial (temperature)</span>
              <strong className="mono-num">{hud.temperature.toFixed(2)}</strong>
            </div>
            <input
              type="range"
              min={0}
              max={2}
              step={0.05}
              value={hud.temperature}
              onChange={(e) => onTempChange(Number(e.target.value))}
            />
            <div className="dial-zones mono-num">
              <span>0.0 · loops</span>
              <span className="good">0.7–1.0 · sweet spot</span>
              <span>2.0 · chaos</span>
            </div>
          </div>
        )}

        {hud.episodeId === 'l0-tokens' && (
          <div className="arena-tool-bar">
            <button type="button" className="btn-primary" onClick={onAction}>
              <Crosshair size={16} />
              <span>Fire the BPE shrink ray (F or click)</span>
            </button>
            {typeof hud.bossHp === 'number' && (
              <span className="hud-pill mono-num">Hidden “r” cores left {hud.bossHp} / {hud.bossMaxHp}</span>
            )}
          </div>
        )}

        {hud.episodeId === 'l0-context-window' && (
          <div className="arena-tool-bar">
            <span className={`hud-pill mono-num ${hud.hasKeyCode ? 'pill-good' : ''}`}>
              <KeyRound size={15} />
              <span>Code 7492: {hud.hasKeyCode ? 'got it' : 'grab it at the gate'}</span>
            </span>
            <span className="hud-pill mono-num">
              Window Left: {hud.contextBudget ?? 24} / 24 steps
            </span>
            <span className="hud-pill mono-num">
              KV Cache Saved: {hud.cacheSavedPct ?? 0}%
            </span>
          </div>
        )}

        <div className="arena-controls-hint">{hud.subtitle}</div>
      </div>
    </div>
  );
};
