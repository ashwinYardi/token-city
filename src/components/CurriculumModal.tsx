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
              <span className="eyebrow">
                <Compass size={14} /> ENDLESS ZERO-TO-HERO SEA CHART · {CURRICULUM_DATA.modules.length}+ MODULES
              </span>
              <h2>From Zero to Training an LLM from Scratch — and Beyond</h2>
            </div>
            <button type="button" className="icon-close-btn" onClick={onClose} aria-label="Close">
              <X size={18} />
            </button>
          </div>

          <p className="curriculum-lead">
            Built from Stanford CS336, Karpathy’s Zero to Hero / nanoGPT, Raschka’s LLMs from Scratch, Chip Huyen, Hugging Face Ultra-Scale Playbook &amp; Anthropic Engineering. Every island ships with a <strong>Story Lesson + Agent Python Lab + 3D Skill Test</strong>.
          </p>

          <div className="filter-bar">
            <button
              type="button"
              className={`chip-btn ${filter === 'all' ? 'active' : ''}`}
              onClick={() => setFilter('all')}
            >
              All Sea Chart ({CURRICULUM_DATA.modules.length}+)
            </button>
            <button
              type="button"
              className={`chip-btn ${filter === 'live' ? 'active' : ''}`}
              onClick={() => setFilter('live')}
            >
              Season 1 Islands (4)
            </button>
            <button
              type="button"
              className={`chip-btn ${filter === 'next' ? 'active' : ''}`}
              onClick={() => setFilter('next')}
            >
              Next Up (4)
            </button>
            <button
              type="button"
              className={`chip-btn ${filter === 'soon' ? 'active' : ''}`}
              onClick={() => setFilter('soon')}
            >
              Coming Soon (45+)
            </button>
          </div>

          <div className="curriculum-layout">
            <div className="curriculum-scroll">
              {filteredByLevel.map((grp) => (
                <section key={grp.level} className="level-group">
                  <div className="level-group-head">
                    <div>
                      <span className="eyebrow">
                        LEVEL {grp.level} · {grp.name.toUpperCase()}
                      </span>
                      <h3>{grp.after}</h3>
                    </div>
                    <span className="mono-num level-count">{grp.mods.length} modules</span>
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
                            <span className={`status-tag tag-${status} mono-num`}>
                              {cleared
                                ? 'BADGE ✓'
                                : isLive
                                  ? playable
                                    ? 'OPEN NOW'
                                    : 'LOCKED GATE'
                                  : status === 'next'
                                    ? 'NEXT UP'
                                    : 'COMING SOON'}
                            </span>
                            {voted && <span className="voted-dot mono-num">★ Queued</span>}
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
                  <span className="eyebrow">LEVEL ∞ · ENDLESS FRONTIER DROPS</span>
                  <h3>Token City Never Ends</h3>
                  <p>
                    Whenever a major AI breakthrough ships — new reasoning tricks, agent harnesses, multimodal models, or training tools — a new island drops on the Token City horizon with its own Boss, Python Lab, 3D Test, and Badge.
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
                      <span className={`status-tag tag-${status} mono-num`}>
                        {isLive
                          ? playable
                            ? 'OPEN DISTRICT'
                            : 'LOCKED · PLAY IN ORDER'
                          : status === 'next'
                            ? 'NEXT UP IN PIPELINE'
                            : `LEVEL ${selectedMod.level} · COMING SOON`}
                      </span>
                      <h3>{selectedMod.title}</h3>
                      <p className="inspector-q">{selectedMod.question}</p>

                      <div className="inspector-box">
                        <span className="eyebrow">AFTER THIS MISSION YOU CAN</span>
                        <p>{selectedMod.can}</p>
                      </div>

                      <div className="inspector-box">
                        <span className="eyebrow">HANDS-ON AGENT PRACTICAL</span>
                        <p>{selectedMod.exercise}</p>
                      </div>

                      <div className="inspector-box">
                        <span className="eyebrow">KEY CONCEPTS COVERED</span>
                        <div className="jargon-pills">
                          {selectedMod.jargon.map((j) => (
                            <span key={j} className="jargon-pill mono-num">
                              {j}
                            </span>
                          ))}
                        </div>
                      </div>

                      <div className="inspector-box">
                        <span className="eyebrow">TRUSTED SOURCES</span>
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
                                ? `Play District: ${ep.bossName}`
                                : `Clear Ep 0${ep.number - 1} First`}
                            </span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            className={`btn-secondary full-width ${voted ? 'voted' : ''}`}
                            onClick={() => onToggleVote(selectedMod.id)}
                          >
                            {voted ? <CheckCircle2 size={15} /> : <ThumbsUp size={15} />}
                            <span>{voted ? 'Queued for Next Drop ✓' : 'Vote: Build This Next!'}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })()
              ) : (
                <div className="inspector-empty">
                  <Flame size={28} />
                  <h4>Inspect any of the 53+ missions</h4>
                  <p>
                    Click any island on the left to see its hands-on Python lab, core ideas, and trusted sources — or vote on which island drops next!
                  </p>
                  <div className="inspector-proof-note">
                    <Lock size={14} />
                    <span>Includes full Level 5 training stability &amp; build-a-GPT-from-scratch capstone.</span>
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
