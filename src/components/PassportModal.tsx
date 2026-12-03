import React, { useState } from 'react';
import {
  Check,
  Download,
  Flame,
  Lock,
  Pencil,
  RotateCcw,
  Share2,
  X,
} from 'lucide-react';
import { AVATAR_ACCENTS, EPISODES, EPISODE_ORDER, NEXT_UP_IDS } from '../data/episodes';
import { CURRICULUM_DATA } from '../data/generated';
import type { EpisodeId, GameSaveState } from '../types/game';
import { openXShareIntent, renderPassportPng, triggerDownload } from '../utils/shareCard';
import { getPlayerRank, isEpisodePlayable } from '../utils/storage';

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
    onUpdateProfile(name.trim() || 'Island Captain', handle.trim().replace(/^@/, ''), accent);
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
            <span className="sheet-kicker">Passport</span>
            <button type="button" className="icon-close-btn" onClick={onClose} aria-label="Close">
              <X size={18} />
            </button>
          </div>

          <div className="passport-profile-card">
            <div className="passport-id-left">
              <div className="passport-avatar" style={{ background: state.profile.avatarAccent }}>
                {(state.profile.callsign || 'C').slice(0, 1).toUpperCase()}
              </div>
              <div>
                <div className="passport-name-row">
                  <h2>{state.profile.callsign || 'Island Captain'}</h2>
                  <button
                    type="button"
                    className="chip-btn"
                    onClick={() => setEditing((v) => !v)}
                  >
                    <Pencil size={13} />
                    <span>{editing ? 'Cancel' : 'Edit'}</span>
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
                <span>Share passport</span>
              </button>
              <button type="button" className="btn-secondary" onClick={handleDownloadPassport}>
                <Download size={15} />
                <span>Save image</span>
              </button>
            </div>
          </div>

          {editing && (
            <form className="profile-edit-box" onSubmit={handleSaveProfile}>
              <div className="edit-grid">
                <div className="field-group">
                  <label htmlFor="ed-name">Name</label>
                  <input
                    id="ed-name"
                    type="text"
                    maxLength={28}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>
                <div className="field-group">
                  <label htmlFor="ed-handle">X or Instagram handle</label>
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
                <span>Save</span>
              </button>
            </form>
          )}

          <div className="passport-kpis mono-num">
            <div className="kpi-box">
              <span>Badges</span>
              <strong>
                {unlockedCount} / {totalModules}+
              </strong>
            </div>
            <div className="kpi-box">
              <span>Landmarks lit</span>
              <strong>{unlockedCount} / 4</strong>
            </div>
            <div className="kpi-box">
              <span>Labs passed</span>
              <strong>
                {EPISODE_ORDER.filter((id) => state.progress[id]?.practicalDone).length} / 4
              </strong>
            </div>
            <div className="kpi-box">
              <span>Next rank at</span>
              <strong>{rank.nextAt} {rank.nextAt === 1 ? 'badge' : 'badges'}</strong>
            </div>
          </div>

          <div className="passport-scroll">
            <div className="case-section-head">
              <h3>Season 1 badges</h3>
              <span className="mono-num">{unlockedCount} / 4 unlocked</span>
            </div>

            <div className="badge-case-grid">
              {EPISODE_ORDER.map((id) => {
                const ep = EPISODES[id];
                const badge = state.badges[id];
                const playable = isEpisodePlayable(state, id);
                return (
                  <div
                    key={id}
                    className={`badge-slot ${badge ? 'unlocked' : playable ? 'open-next' : 'locked'}`}
                    style={{ '--ep-accent': ep.accentHex, '--ep-soft': ep.accentSoft } as React.CSSProperties}
                  >
                    <div className="badge-slot-top">
                      <span className="slot-orb">{badge ? ep.badgeGlyph : <Lock size={20} />}</span>
                      <span className="slot-status mono-num">
                        {badge
                          ? badge.rarity
                          : playable
                            ? `Episode ${ep.number} · open`
                            : 'Locked'}
                      </span>
                    </div>
                    <strong>{ep.badgeName}</strong>
                    <p>
                      {badge
                        ? `${badge.streetTitle} · ${badge.bestTimeSec.toFixed(1)}s`
                        : playable
                          ? `Beat ${ep.bossName}`
                          : `Beat episode ${ep.number - 1} first`}
                    </p>
                    <div className="slot-actions">
                      {badge ? (
                        <button
                          type="button"
                          className="chip-btn active"
                          onClick={() => onOpenAchievement(id)}
                        >
                          <Share2 size={13} />
                          <span>Share</span>
                        </button>
                      ) : playable ? (
                        <button
                          type="button"
                          className="chip-btn"
                          onClick={() => onSelectEpisode(id)}
                        >
                          <span>Go there</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="chip-btn locked-chip"
                          onClick={() => onSelectEpisode(id)}
                        >
                          <Lock size={12} />
                          <span>Locked</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="case-section-head" style={{ marginTop: '22px' }}>
              <h3>On the horizon</h3>
              <span className="mono-num case-count">new islands keep arriving</span>
            </div>

            <div className="badge-case-grid future-grid">
              {nextUpModules.map((mod) => (
                <div key={mod.id} className="badge-slot ghost">
                  <div className="badge-slot-top">
                    <span className="slot-orb ghost-orb">
                      <Lock size={16} />
                    </span>
                    <span className="slot-status">Next up</span>
                  </div>
                  <strong>{mod.title}</strong>
                  <p>Level {mod.level} · next to arrive</p>
                </div>
              ))}
              {futureHighlights.map((mod) =>
                mod ? (
                  <div key={mod.id} className="badge-slot ghost">
                    <div className="badge-slot-top">
                      <span className="slot-orb ghost-orb">
                        <Lock size={16} />
                      </span>
                      <span className="slot-status mono-num">Level {mod.level}</span>
                    </div>
                    <strong>{mod.title}</strong>
                    <p>{mod.can}</p>
                  </div>
                ) : null
              )}
            </div>
          </div>

          <div className="passport-footer">
            {!confirmReset ? (
              <button
                type="button"
                className="btn-ghost danger-text"
                onClick={() => setConfirmReset(true)}
              >
                <RotateCcw size={14} />
                <span>Reset and start over</span>
              </button>
            ) : (
              <div className="confirm-reset-row">
                <span>Delete all badges and your name from this browser?</span>
                <button
                  type="button"
                  className="btn-danger"
                  onClick={() => {
                    onResetProgress();
                    setConfirmReset(false);
                  }}
                >
                  Yes, reset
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
              Back to the island
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
