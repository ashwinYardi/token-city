import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Compass,
  ExternalLink,
  Flame,
  Infinity as InfinityIcon,
  Lock,
  Play,
  ThumbsUp,
  X,
} from 'lucide-react';
import { EPISODES, EPISODE_ORDER, NEXT_UP_IDS } from '../data/episodes';
import { CURRICULUM_DATA } from '../data/generated';
import type { EpisodeId, GameSaveState } from '../types/game';
import { isEpisodePlayable } from '../utils/storage';

interface Props {
  state: GameSaveState;
  onClose: () => void;
  onSelectLiveEpisode: (id: EpisodeId) => void;
  onToggleVote: (moduleId: string) => void;
}

type FilterKey = 'all' | 'live' | 'next' | 'soon';

export const CurriculumModal: React.FC<Props> = ({
  state,
  onClose,
  onSelectLiveEpisode,
  onToggleVote,
}) => {
  const [filter, setFilter] = useState<FilterKey>('all');
  const [selectedModId, setSelectedModId] = useState<string | null>(null);

  const liveSet = useMemo(() => new Set<string>(EPISODE_ORDER), []);
  const nextSet = useMemo(() => new Set<string>(NEXT_UP_IDS), []);

  const getStatus = (id: string): 'live' | 'next' | 'soon' => {
    if (liveSet.has(id)) return 'live';
    if (nextSet.has(id)) return 'next';
    return 'soon';
  };

  const filteredByLevel = useMemo(() => {
    return CURRICULUM_DATA.levels
      .map((lvl) => {
        const mods = CURRICULUM_DATA.modules.filter((m) => {
          if (m.level !== lvl.level) return false;
          if (filter === 'all') return true;
          return getStatus(m.id) === filter;
        });
        return { ...lvl, mods };
      })
      .filter((g) => g.mods.length > 0);
  }, [filter]);

  const selectedMod = useMemo(
    () => CURRICULUM_DATA.modules.find((m) => m.id === selectedModId) || null,
    [selectedModId]
  );

  return (
    <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal-shell curriculum-modal staged-enter" role="dialog" aria-modal="true">
        <div className="modal-inner">
          <div className="modal-header-row">
            <div>
              <span className="sheet-kicker">
                <span>Sea chart</span>
                <span aria-hidden="true">·</span>
                <span className="mono-num">{CURRICULUM_DATA.modules.length} islands so far</span>
              </span>
              <h2 className="sheet-title">From zero to training your own LLM</h2>
            </div>
            <button type="button" className="icon-close-btn" onClick={onClose} aria-label="Close">
              <X size={18} />
            </button>
          </div>

          <p className="curriculum-lead">
            Every island has a story lesson, a real Python lab you build with your agent, and a 3D test. The route follows Stanford CS336, Karpathy’s Zero to Hero, Raschka’s <em>LLMs from Scratch</em>, Chip Huyen and the Hugging Face Ultra-Scale Playbook.
          </p>

          <div className="filter-bar">
            <button
              type="button"
              className={`chip-btn ${filter === 'all' ? 'active' : ''}`}
              onClick={() => setFilter('all')}
            >
              Everything
            </button>
            <button
              type="button"
              className={`chip-btn ${filter === 'live' ? 'active' : ''}`}
              onClick={() => setFilter('live')}
            >
              Season 1
            </button>
            <button
              type="button"
              className={`chip-btn ${filter === 'next' ? 'active' : ''}`}
              onClick={() => setFilter('next')}
            >
              Next up
            </button>
            <button
              type="button"
              className={`chip-btn ${filter === 'soon' ? 'active' : ''}`}
              onClick={() => setFilter('soon')}
            >
              Coming later
            </button>
          </div>

          <div className="curriculum-layout">
            <div className="curriculum-scroll">
              {filteredByLevel.map((grp) => (
                <section key={grp.level} className="level-group">
                  <div className="level-group-head">
                    <div>
                      <span className="eyebrow mono-num">
                        Level {grp.level} · {grp.name}
                      </span>
                      <h3>{grp.after}</h3>
                    </div>
                    <span className="mono-num level-count">{grp.mods.length} islands</span>
                  </div>

                  <div className="module-grid">
                    {grp.mods.map((mod) => {
                      const status = getStatus(mod.id);
                      const isLive = status === 'live';
                      const cleared = isLive && Boolean(state.badges[mod.id as EpisodeId]);
                      const playable = isLive && isEpisodePlayable(state, mod.id as EpisodeId);
                      const voted = state.votedModules.includes(mod.id);
                      const active = selectedModId === mod.id;

                      return (
                        <button
                          key={mod.id}
                          type="button"
                          className={`module-card status-${status} ${cleared ? 'cleared' : ''} ${active ? 'selected' : ''}`}
                          onClick={() => setSelectedModId(mod.id)}
                        >
                          <div className="module-card-top">
                            <span className={`status-tag tag-${status} ${isLive && !playable && !cleared ? 'is-locked' : ''}`}>
                              {cleared
                                ? 'Badge won'
                                : isLive
                                  ? playable
                                    ? 'Open now'
                                    : 'Locked'
                                  : status === 'next'
                                    ? 'Next up'
                                    : 'Later'}
                            </span>
                            {voted && <span className="voted-dot mono-num">★ voted</span>}
                          </div>
                          <strong>{mod.title}</strong>
                          <p>{mod.question}</p>
                        </button>
                      );
                    })}
                  </div>
                </section>
              ))}

              <div className="frontier-banner">
                <div className="frontier-icon">
                  <InfinityIcon size={24} />
                </div>
                <div>
                  <span className="eyebrow mono-num">Level ∞</span>
                  <h3>Token City never ends</h3>
                  <p>
                    Each time something big ships in AI, a new island rises on the horizon, with its own boss, Python lab, 3D test and badge.
                  </p>
                </div>
              </div>
            </div>

            <aside className="curriculum-inspector">
              {selectedMod ? (
                (() => {
                  const status = getStatus(selectedMod.id);
                  const isLive = status === 'live';
                  const voted = state.votedModules.includes(selectedMod.id);
                  const ep = isLive ? EPISODES[selectedMod.id as EpisodeId] : null;
                  const playable = isLive && isEpisodePlayable(state, selectedMod.id as EpisodeId);
                  return (
                    <div className="inspector-body">
                      <span className={`status-tag tag-${status} ${isLive && !playable ? 'is-locked' : ''}`}>
                        {isLive
                          ? playable
                            ? 'Open now'
                            : 'Locked · play in order'
                          : status === 'next'
                            ? 'Next up'
                            : `Level ${selectedMod.level} · later`}
                      </span>
                      <h3>{selectedMod.title}</h3>
                      <p className="inspector-q">{selectedMod.question}</p>

                      <div className="inspector-box">
                        <span className="eyebrow">After this island you can</span>
                        <p>{selectedMod.can}</p>
                      </div>

                      <div className="inspector-box">
                        <span className="eyebrow">What you build</span>
                        <p>{selectedMod.exercise}</p>
                      </div>

                      <div className="inspector-box">
                        <span className="eyebrow">Words you’ll own</span>
                        <div className="jargon-pills">
                          {selectedMod.jargon.map((j) => (
                            <span key={j} className="jargon-pill mono-num">
                              {j}
                            </span>
                          ))}
                        </div>
                      </div>

                      <div className="inspector-box">
                        <span className="eyebrow">Sources</span>
                        <ul className="source-links">
                          {selectedMod.sources.map((s) => (
                            <li key={s.name}>
                              <a href={s.url} target="_blank" rel="noopener noreferrer">
                                <span>{s.name}</span>
                                <ExternalLink size={12} />
                              </a>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="inspector-cta">
                        {isLive && ep ? (
                          <button
                            type="button"
                            className={`${playable ? 'btn-primary' : 'btn-locked'} full-width`}
                            onClick={() => onSelectLiveEpisode(ep.id)}
                          >
                            {playable ? <Play size={15} /> : <Lock size={15} />}
                            <span>
                              {playable
                                ? `Go to ${ep.bossName.split(' ')[0]}`
                                : `Beat episode ${ep.number - 1} first`}
                            </span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            className={`btn-secondary full-width ${voted ? 'voted' : ''}`}
                            onClick={() => onToggleVote(selectedMod.id)}
                          >
                            {voted ? <CheckCircle2 size={15} /> : <ThumbsUp size={15} />}
                            <span>{voted ? 'You voted for this' : 'Vote to build this next'}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })()
              ) : (
                <div className="inspector-empty">
                  <Flame size={28} />
                  <h4>Pick any island</h4>
                  <p>
                    See what you’ll build there, the words you’ll learn, and the sources. Vote for the one you want next.
                  </p>
                  <div className="inspector-proof-note">
                    <Lock size={14} />
                    <span>The route ends with you training a small GPT from scratch.</span>
                  </div>
                </div>
              )}
            </aside>
          </div>
        </div>
      </div>
    </div>
  );
};
