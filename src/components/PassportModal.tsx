import React, { useState } from 'react';
import {
  Award,
  Check,
  Download,
  Flame,
  Lock,
  Pencil,
  RotateCcw,
  Share2,
  Sparkles,
  X,
} from 'lucide-react';
import { AVATAR_ACCENTS, EPISODES, EPISODE_ORDER, NEXT_UP_IDS } from '../data/episodes';
import { CURRICULUM_DATA } from '../data/generated';
import type { EpisodeId, GameSaveState } from '../types/game';
import { openXShareIntent, renderPassportPng, triggerDownload } from '../utils/shareCard';
import { getPlayerRank } from '../utils/storage';

interface Props {
  state: GameSaveState;
  onClose: () => void;
  onUpdateProfile: (callsign: string, handle: string, accent: string) => void;
  onSelectEpisode: (id: EpisodeId) => void;
  onOpenAchievement: (id: EpisodeId) => void;
  onResetProgress: () => void;
}

export const PassportModal: React.FC<Props> = ({
  state,
  onClose,
  onUpdateProfile,
  onSelectEpisode,
  onOpenAchievement,
  onResetProgress,
}) => {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(state.profile.callsign);
  const [handle, setHandle] = useState(state.profile.handle);
  const [accent, setAccent] = useState(state.profile.avatarAccent);
  const [confirmReset, setConfirmReset] = useState(false);

  const unlockedIds = Object.keys(state.badges) as EpisodeId[];
  const unlockedCount = unlockedIds.length;
  const totalModules = CURRICULUM_DATA.modules.length;
  const rank = getPlayerRank(unlockedCount);

  const nextUpModules = CURRICULUM_DATA.modules.filter((m) => NEXT_UP_IDS.includes(m.id));
  const futureHighlights = [
    CURRICULUM_DATA.modules.find((m) => m.id === 'l1-attention'),
    CURRICULUM_DATA.modules.find((m) => m.id === 'l2-agents'),
    CURRICULUM_DATA.modules.find((m) => m.id === 'l3-rlvr-grpo'),
    CURRICULUM_DATA.modules.find((m) => m.id === 'l5-capstone'),
  ].filter(Boolean);

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateProfile(name.trim() || 'City Rider', handle.trim().replace(/^@/, ''), accent);
    setEditing(false);
  };

  const handleDownloadPassport = () => {
    const png = renderPassportPng(state);
    triggerDownload(png, 'token-city-ai-passport.png');
  };

  const handleSharePassport = () => {
    const text = `My Token City 3D AI Passport: ${unlockedCount} / ${totalModules}+ Badges unlocked (Rank: ${rank.title} · ${state.profile.streakDays}d streak)!\n\nLearning AI & LLMs hands-on from scratch — real Python labs + playable 3D skill tests.\nPlay free: https://ashwinyardi.github.io/token-city/`;
    openXShareIntent(text);
  };

  return (
    <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal-shell passport-modal staged-enter" role="dialog" aria-modal="true">
        <div className="modal-inner">
          <div className="modal-header-row">
            <span className="eyebrow">
              <Award size={14} /> TOKEN CITY PASSPORT &amp; LIVING BADGE CASE
            </span>
            <button type="button" className="icon-close-btn" onClick={onClose} aria-label="Close">
              <X size={18} />
            </button>
          </div>

          {/* Profile Header Card */}
          <div className="passport-profile-card">
            <div className="passport-id-left">
              <div
                className="passport-avatar"
                style={{ background: state.profile.avatarAccent }}
              >
                {(state.profile.callsign || 'C').slice(0, 1).toUpperCase()}
              </div>
              <div>
                <div className="passport-name-row">
                  <h2>{state.profile.callsign || 'City Rider'}</h2>
                  <button
                    type="button"
                    className="chip-btn"
                    onClick={() => setEditing((v) => !v)}
                  >
                    <Pencil size={13} />
                    <span>{editing ? 'Cancel' : 'Edit Profile'}</span>
                  </button>
                </div>
                <div className="passport-sub mono-num">
                  <span>{rank.title}</span>
                  {state.profile.handle && <span>· @{state.profile.handle}</span>}
                  <span>·</span>
                  <span className="streak-inline">
                    <Flame size={13} /> {state.profile.streakDays}d streak
                  </span>
                </div>
              </div>
            </div>

            <div className="passport-share-btns">
              <button type="button" className="btn-primary" onClick={handleSharePassport}>
                <Share2 size={15} />
                <span>Share Passport</span>
              </button>
              <button type="button" className="btn-secondary" onClick={handleDownloadPassport}>
                <Download size={15} />
                <span>Download PNG</span>
              </button>
            </div>
          </div>

          {editing && (
            <form className="profile-edit-box" onSubmit={handleSaveProfile}>
              <div className="edit-grid">
                <div className="field-group">
                  <label htmlFor="ed-name">Callsign</label>
                  <input
                    id="ed-name"
                    type="text"
                    maxLength={28}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>
                <div className="field-group">
                  <label htmlFor="ed-handle">X / IG Handle</label>
                  <input
                    id="ed-handle"
                    type="text"
                    maxLength={28}
                    value={handle}
                    onChange={(e) => setHandle(e.target.value)}
                    placeholder="@handle"
                  />
                </div>
              </div>
              <div className="accent-swatches">
                {AVATAR_ACCENTS.map((sw) => (
                  <button
                    key={sw.id}
                    type="button"
                    className={`swatch-btn ${accent === sw.hex ? 'selected' : ''}`}
                    style={{ '--swatch': sw.hex } as React.CSSProperties}
                    onClick={() => setAccent(sw.hex)}
                  >
                    <span className="swatch-dot" />
                    <span>{sw.label}</span>
                  </button>
                ))}
              </div>
              <button type="submit" className="btn-primary">
                <Check size={15} />
                <span>Save Profile</span>
              </button>
            </form>
          )}

          {/* KPI Strip */}
          <div className="passport-kpis mono-num">
            <div className="kpi-box">
              <span>Badges Collected</span>
              <strong>{unlockedCount} / {totalModules}+</strong>
            </div>
            <div className="kpi-box">
              <span>City Landmarks Lit</span>
              <strong>{unlockedCount} / 4 Live</strong>
            </div>
            <div className="kpi-box">
              <span>Labs Verified</span>
              <strong>
                {EPISODE_ORDER.filter((id) => state.progress[id]?.practicalDone).length} / 4
              </strong>
            </div>
            <div className="kpi-box">
              <span>Next Rank At</span>
              <strong>{rank.nextAt} Badges</strong>
            </div>
          </div>

          {/* Badge Case Grid (Live 4 + Shadowed Coming Soon TAVI Pull) */}
          <div className="passport-scroll">
            <div className="case-section-head">
              <h3>Season 1 · Ground Floor Badges (Playable Now)</h3>
              <span className="mono-num">{unlockedCount} / 4 unlocked</span>
            </div>

            <div className="badge-case-grid">
              {EPISODE_ORDER.map((id) => {
                const ep = EPISODES[id];
                const badge = state.badges[id];
                return (
                  <div
                    key={id}
                    className={`badge-slot ${badge ? 'unlocked' : 'locked'}`}
                    style={{ '--ep-accent': ep.accentHex, '--ep-soft': ep.accentSoft } as React.CSSProperties}
                  >
                    <div className="badge-slot-top">
                      <span className="slot-orb">{badge ? ep.badgeGlyph : <Lock size={20} />}</span>
                      <span className="slot-status mono-num">
                        {badge ? `${badge.rarity.toUpperCase()} ✓` : `EP 0${ep.number}`}
                      </span>
                    </div>
                    <strong>{ep.badgeName}</strong>
                    <p>{badge ? `${badge.streetTitle} · ${badge.bestTimeSec.toFixed(1)}s` : `Beat ${ep.bossName}`}</p>
                    <div className="slot-actions">
                      {badge ? (
                        <button
                          type="button"
                          className="chip-btn active"
                          onClick={() => onOpenAchievement(id)}
                        >
                          <Share2 size={13} />
                          <span>Share Card</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="chip-btn"
                          onClick={() => onSelectEpisode(id)}
                        >
                          <span>Go to District →</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="case-section-head" style={{ marginTop: '22px' }}>
              <h3>Next Up &amp; Endless Horizon Slots (49+ More Dropping Forever)</h3>
              <span className="eyebrow">
                <Sparkles size={13} /> NEVER FINITE
              </span>
            </div>

            <div className="badge-case-grid future-grid">
              {nextUpModules.map((mod) => (
                <div key={mod.id} className="badge-slot ghost">
                  <div className="badge-slot-top">
                    <span className="slot-orb ghost-orb">
                      <Lock size={16} />
                    </span>
                    <span className="slot-status mono-num">NEXT UP</span>
                  </div>
                  <strong>{mod.title}</strong>
                  <p>Level {mod.level} · Dropping next in Token City</p>
                </div>
              ))}
              {futureHighlights.map((mod) =>
                mod ? (
                  <div key={mod.id} className="badge-slot ghost">
                    <div className="badge-slot-top">
                      <span className="slot-orb ghost-orb">
                        <Lock size={16} />
                      </span>
                      <span className="slot-status mono-num">LEVEL {mod.level}</span>
                    </div>
                    <strong>{mod.title}</strong>
                    <p>{mod.can}</p>
                  </div>
                ) : null
              )}
            </div>
          </div>

          {/* Footer Reset Control */}
          <div className="passport-footer">
            {!confirmReset ? (
              <button
                type="button"
                className="btn-ghost danger-text"
                onClick={() => setConfirmReset(true)}
              >
                <RotateCcw size={14} />
                <span>Reset Progress &amp; Start Fresh</span>
              </button>
            ) : (
              <div className="confirm-reset-row">
                <span>Clear all badges &amp; profile from this browser?</span>
                <button
                  type="button"
                  className="btn-danger"
                  onClick={() => {
                    onResetProgress();
                    setConfirmReset(false);
                  }}
                >
                  Yes, Reset Everything
                </button>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => setConfirmReset(false)}
                >
                  Cancel
                </button>
              </div>
            )}
            <button type="button" className="btn-primary" onClick={onClose}>
              Back to Token City
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
