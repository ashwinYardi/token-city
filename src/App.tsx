import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  BookMarked,
  Compass,
  Flame,
  Navigation,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AchievementModal } from './components/AchievementModal';
import { ArenaHud } from './components/ArenaHud';
import { CurriculumModal } from './components/CurriculumModal';
import { EpisodeModal } from './components/EpisodeModal';
import { OnboardingModal } from './components/OnboardingModal';
import { PassportModal } from './components/PassportModal';
import { EPISODES, EPISODE_ORDER } from './data/episodes';
import { CURRICULUM_DATA } from './data/generated';
import { TokenCityEngine } from './three/TokenCityEngine';
import type {
  ArenaCompletePayload,
  ArenaHudState,
  BadgeRarity,
  EpisodeId,
  GameSaveState,
  WorldPinProjection,
} from './types/game';
import { sfx } from './utils/sound';
import {
  getNextRecommendedEpisode,
  getPlayerRank,
  loadGameState,
  resetGameState,
  saveGameState,
} from './utils/storage';

const RARITY_RANK: Record<BadgeRarity, number> = {
  Bronze: 1,
  Silver: 2,
  Gold: 3,
  Prismatic: 4,
};

export const App: React.FC = () => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<TokenCityEngine | null>(null);

  const [save, setSave] = useState<GameSaveState>(() => loadGameState());
  const [pins, setPins] = useState<WorldPinProjection[]>([]);
  const [nearEpisode, setNearEpisode] = useState<EpisodeId | null>(null);
  const [arenaHud, setArenaHud] = useState<ArenaHudState | null>(null);

  // Active modals
  const [openEpisodeId, setOpenEpisodeId] = useState<EpisodeId | null>(null);
  const [openPassport, setOpenPassport] = useState(false);
  const [openCurriculum, setOpenCurriculum] = useState(false);
  const [achievementEpisodeId, setAchievementEpisodeId] = useState<EpisodeId | null>(null);

  const unlockedIds = useMemo(() => Object.keys(save.badges) as EpisodeId[], [save.badges]);
  const nextEpisodeId = useMemo(() => getNextRecommendedEpisode(save), [save]);
  const rank = useMemo(() => getPlayerRank(unlockedIds.length), [unlockedIds.length]);

  const anyModalOpen =
    !save.profile.onboarded ||
    Boolean(openEpisodeId) ||
    openPassport ||
    openCurriculum ||
    Boolean(achievementEpisodeId);

  // Persist save + sync mute
  useEffect(() => {
    saveGameState(save);
    sfx.muted = save.profile.muted;
  }, [save]);

  // Handle Arena Completion -> Mint / Upgrade Badge + Show Shareable Achievement Screen!
  const handleArenaComplete = useCallback((result: ArenaCompletePayload) => {
    setSave((prev) => {
      const ep = EPISODES[result.episodeId];
      const existing = prev.badges[result.episodeId];
      const bestRarity =
        existing && RARITY_RANK[existing.rarity] > RARITY_RANK[result.rarity]
          ? existing.rarity
          : result.rarity;
      const bestTime = existing ? Math.min(existing.bestTimeSec, result.timeSec) : result.timeSec;
      const bestMistakes = existing ? Math.min(existing.mistakes, result.mistakes) : result.mistakes;

      const updated: GameSaveState = {
        ...prev,
        progress: {
          ...prev.progress,
          [result.episodeId]: {
            ...prev.progress[result.episodeId],
            testDone: true,
          },
        },
        badges: {
          ...prev.badges,
          [result.episodeId]: {
            episodeId: result.episodeId,
            rarity: bestRarity,
            streetTitle: ep.streetTitles[bestRarity],
            unlockedAt: new Date().toISOString(),
            bestTimeSec: bestTime,
            mistakes: bestMistakes,
            score: Math.max(existing?.score || 0, result.score),
            labVerified: prev.progress[result.episodeId]?.practicalDone || false,
            proofSummary: ep.verifyProofLabel,
          },
        },
      };
      return updated;
    });

    engineRef.current?.exitArena();
    engineRef.current?.celebrateDistrict(result.episodeId);
    setAchievementEpisodeId(result.episodeId);
  }, []);

  // Initialize Three.js Engine once
  useEffect(() => {
    if (!mountRef.current) return;
    const engine = new TokenCityEngine(mountRef.current, {
      onPinsUpdate: setPins,
      onNearEpisodeChange: setNearEpisode,
      onArenaHudUpdate: setArenaHud,
      onArenaComplete: handleArenaComplete,
    });
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [handleArenaComplete]);

  // Sync save state into Three.js engine
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const counts: Record<EpisodeId, number> = {
      'l0-what-is-an-llm': 0,
      'l0-tokens': 0,
      'l0-embeddings': 0,
      'l0-context-window': 0,
    };
    EPISODE_ORDER.forEach((id) => {
      const p = save.progress[id];
      if (!p) return;
      counts[id] = (p.lessonDone ? 1 : 0) + (p.practicalDone ? 1 : 0) + (p.testDone ? 1 : 0);
    });
    engine.setAccentColor(save.profile.avatarAccent);
    engine.syncProgress(unlockedIds, counts, nextEpisodeId);
  }, [save, unlockedIds, nextEpisodeId]);

  // Lock 3D driving keyboard controls while a modal is open
  useEffect(() => {
    engineRef.current?.setInputLocked(anyModalOpen);
  }, [anyModalOpen]);

  // Press E to open nearest Boss mission in City mode
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (anyModalOpen || arenaHud) return;
      if (e.code === 'KeyE' && nearEpisode) {
        sfx.click();
        setOpenEpisodeId(nearEpisode);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [anyModalOpen, arenaHud, nearEpisode]);

  const handleOnboardingDone = (callsign: string, handle: string, accent: string) => {
    sfx.good();
    setSave((prev) => ({
      ...prev,
      profile: {
        ...prev.profile,
        callsign,
        handle,
        avatarAccent: accent,
        onboarded: true,
      },
    }));
  };

  const handleUpdateProfile = (callsign: string, handle: string, accent: string) => {
    setSave((prev) => ({
      ...prev,
      profile: { ...prev.profile, callsign, handle, avatarAccent: accent },
    }));
  };

  const handleToggleMute = () => {
    setSave((prev) => ({
      ...prev,
      profile: { ...prev.profile, muted: !prev.profile.muted },
    }));
  };

  const handleCompleteLesson = (id: EpisodeId) => {
    setSave((prev) => ({
      ...prev,
      progress: {
        ...prev.progress,
        [id]: { ...prev.progress[id], lessonDone: true },
      },
    }));
  };

  const handleCompletePractical = (id: EpisodeId) => {
    setSave((prev) => ({
      ...prev,
      progress: {
        ...prev.progress,
        [id]: { ...prev.progress[id], practicalDone: true },
      },
    }));
  };

  const handleToggleVote = (moduleId: string) => {
    sfx.click();
    setSave((prev) => {
      const exists = prev.votedModules.includes(moduleId);
      return {
        ...prev,
        votedModules: exists
          ? prev.votedModules.filter((m) => m !== moduleId)
          : [...prev.votedModules, moduleId],
      };
    });
  };

  const handleResetProgress = () => {
    const fresh = resetGameState();
    setSave(fresh);
    setOpenPassport(false);
    setOpenEpisodeId(null);
    setAchievementEpisodeId(null);
  };

  const handleStartArena = (id: EpisodeId) => {
    setOpenEpisodeId(null);
    engineRef.current?.startArena(id);
  };

  const activeEpisode = openEpisodeId ? EPISODES[openEpisodeId] : null;
  const achEpisode = achievementEpisodeId ? EPISODES[achievementEpisodeId] : null;
  const achBadge = achievementEpisodeId ? save.badges[achievementEpisodeId] : undefined;

  return (
    <div className="tc-root">
      {/* Full-Viewport 3D Three.js Canvas */}
      <div ref={mountRef} className="tc-canvas-mount" />

      {/* City World Projected 3D Pins (Hidden during Arena Mode) */}
      {!arenaHud && (
        <div className="world-pins-layer" aria-hidden={anyModalOpen}>
          {pins.map((pin) => {
            if (!pin.visible) return null;
            if (pin.kind === 'horizon') {
              return (
                <button
                  key={pin.id}
                  type="button"
                  className="world-pin horizon-pin"
                  style={{ transform: `translate(${pin.x}px, ${pin.y}px) translate(-50%, -100%)` }}
                  onClick={() => {
                    sfx.click();
                    setOpenCurriculum(true);
                  }}
                >
                  <span className="pin-title">{pin.label}</span>
                  <span className="pin-sub">{pin.sublabel}</span>
                </button>
              );
            }

            const epId = pin.id as EpisodeId;
            return (
              <button
                key={pin.id}
                type="button"
                className={`world-pin episode-pin ${pin.unlocked ? 'is-unlocked' : ''} ${pin.isNext ? 'is-next' : ''} ${pin.isNear ? 'is-near' : ''}`}
                style={{
                  transform: `translate(${pin.x}px, ${pin.y}px) translate(-50%, -100%)`,
                  '--ep-accent': EPISODES[epId].accentHex,
                } as React.CSSProperties}
                onClick={() => {
                  sfx.click();
                  engineRef.current?.travelToDistrict(epId);
                  setOpenEpisodeId(epId);
                }}
              >
                <span className="pin-dot">{pin.unlocked ? '★' : EPISODES[epId].number}</span>
                <span className="pin-copy">
                  <span className="pin-title">{pin.label}</span>
                  <span className="pin-sub mono-num">
                    {pin.unlocked ? 'Cleared · Revise / Share' : `${pin.sublabel} · ${pin.stepsDone}/3`}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Minimal Floating Architectural HUD (City Mode) */}
      {!arenaHud && save.profile.onboarded && (
        <>
          <header className="city-hud-top">
            <div className="hud-cluster">
              <div className="hud-pill brand-pill">
                <span className="brand-mark">TC</span>
                <div className="brand-copy">
                  <strong>Token City 3D</strong>
                  <span>Living Trophy City</span>
                </div>
              </div>

              <button
                type="button"
                className="hud-pill hud-btn"
                onClick={() => {
                  sfx.click();
                  setOpenPassport(true);
                }}
              >
                <span
                  className="mini-avatar"
                  style={{ background: save.profile.avatarAccent }}
                >
                  {(save.profile.callsign || 'R').slice(0, 1).toUpperCase()}
                </span>
                <span>{save.profile.callsign || 'City Rider'}</span>
                <span className="hud-divider">·</span>
                <span className="mono-num">
                  <Award size={14} className="inline-ico" /> {unlockedIds.length} / {CURRICULUM_DATA.modules.length}+
                </span>
                <span className="hud-divider">·</span>
                <span className="mono-num streak-tag">
                  <Flame size={14} className="inline-ico" /> {save.profile.streakDays}d
                </span>
              </button>
            </div>

            <div className="hud-cluster">
              <button
                type="button"
                className="hud-pill hud-btn"
                onClick={() => {
                  sfx.click();
                  setOpenCurriculum(true);
                }}
              >
                <BookMarked size={15} />
                <span>Curriculum ({CURRICULUM_DATA.modules.length}+)</span>
              </button>

              <button
                type="button"
                className="hud-pill hud-btn accent-pill"
                onClick={() => {
                  sfx.click();
                  setOpenPassport(true);
                }}
              >
                <Sparkles size={15} />
                <span>AI Passport &amp; Badges</span>
              </button>

              <button
                type="button"
                className="hud-pill hud-icon-btn"
                onClick={handleToggleMute}
                aria-label={save.profile.muted ? 'Unmute sound' : 'Mute sound'}
                title={save.profile.muted ? 'Unmute sound' : 'Mute sound'}
              >
                {save.profile.muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
              </button>
            </div>
          </header>

          {/* Bottom Navigation & Proximity Action Dock */}
          <footer className="city-hud-bottom">
            {nearEpisode ? (
              <div className="proximity-dock staged-enter">
                <div className="proximity-info">
                  <span className="eyebrow">EPISODE 0{EPISODES[nearEpisode].number}</span>
                  <strong>{EPISODES[nearEpisode].bossName}</strong>
                  <span>{EPISODES[nearEpisode].districtName}</span>
                </div>
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => {
                    sfx.click();
                    setOpenEpisodeId(nearEpisode);
                  }}
                >
                  <span>Open Missions [E]</span>
                </button>
              </div>
            ) : (
              <div className="next-mission-dock">
                <div className="next-dock-text">
                  <span className="eyebrow">
                    <Compass size={13} /> RANK: {rank.title.toUpperCase()}
                  </span>
                  <strong>
                    {unlockedIds.length < 4
                      ? `Next Boss: ${EPISODES[nextEpisodeId].bossName} (${EPISODES[nextEpisodeId].districtName})`
                      : 'Season 1 Cleared! Check Next Up & Coming Soon Districts →'}
                  </strong>
                </div>
                <div className="quick-jump-row">
                  {EPISODE_ORDER.map((id) => {
                    const ep = EPISODES[id];
                    const cleared = Boolean(save.badges[id]);
                    return (
                      <button
                        key={id}
                        type="button"
                        className={`quick-chip ${cleared ? 'cleared' : ''} ${id === nextEpisodeId && !cleared ? 'next' : ''}`}
                        onClick={() => {
                          engineRef.current?.travelToDistrict(id);
                          setOpenEpisodeId(id);
                        }}
                      >
                        <Navigation size={12} />
                        <span>
                          0{ep.number} · {ep.bossName.split(' ')[0]}
                        </span>
                        {cleared && <span className="mono-num">★</span>}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="controls-footnote">
              WASD / Arrows or Click ground to ride · Drag to orbit · Scroll to zoom · Space to hop
            </div>
          </footer>
        </>
      )}

      {/* Playable 3D Arena HUD */}
      {arenaHud && (
        <ArenaHud
          hud={arenaHud}
          onTempChange={(t) => engineRef.current?.setArenaTemperature(t)}
          onAction={() => engineRef.current?.triggerArenaAction()}
          onExit={() => {
            sfx.click();
            engineRef.current?.exitArena();
          }}
        />
      )}

      {/* Modals */}
      {!save.profile.onboarded && <OnboardingModal onComplete={handleOnboardingDone} />}

      {activeEpisode && (
        <EpisodeModal
          episode={activeEpisode}
          progress={save.progress[activeEpisode.id]}
          badge={save.badges[activeEpisode.id]}
          onClose={() => setOpenEpisodeId(null)}
          onCompleteLesson={() => handleCompleteLesson(activeEpisode.id)}
          onCompletePractical={() => handleCompletePractical(activeEpisode.id)}
          onLaunchArena={() => handleStartArena(activeEpisode.id)}
          onOpenAchievement={() => {
            setOpenEpisodeId(null);
            setAchievementEpisodeId(activeEpisode.id);
          }}
        />
      )}

      {achEpisode && achBadge && (
        <AchievementModal
          episode={achEpisode}
          badge={achBadge}
          state={save}
          onClose={() => setAchievementEpisodeId(null)}
          onOpenPassport={() => {
            setAchievementEpisodeId(null);
            setOpenPassport(true);
          }}
        />
      )}

      {openPassport && (
        <PassportModal
          state={save}
          onClose={() => setOpenPassport(false)}
          onUpdateProfile={handleUpdateProfile}
          onSelectEpisode={(id) => {
            setOpenPassport(false);
            engineRef.current?.travelToDistrict(id);
            setOpenEpisodeId(id);
          }}
          onOpenAchievement={(id) => {
            setOpenPassport(false);
            setAchievementEpisodeId(id);
          }}
          onResetProgress={handleResetProgress}
        />
      )}

      {openCurriculum && (
        <CurriculumModal
          state={save}
          onClose={() => setOpenCurriculum(false)}
          onSelectLiveEpisode={(id) => {
            setOpenCurriculum(false);
            engineRef.current?.travelToDistrict(id);
            setOpenEpisodeId(id);
          }}
          onToggleVote={handleToggleVote}
        />
      )}
    </div>
  );
};
