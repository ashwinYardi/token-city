import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookMarked,
  Compass,
  Flame,
  Lock,
  Navigation,
  Sliders,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AchievementModal } from './components/AchievementModal';
import { ArenaHud } from './components/ArenaHud';
import { AudioMixer } from './components/AudioMixer';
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
  AudioSettings,
  BadgeRarity,
  EpisodeId,
  GameSaveState,
  WorldPinProjection,
} from './types/game';
import { sfx } from './utils/sound';
import {
  getEpisodeLockReason,
  getNextRecommendedEpisode,
  getPlayerRank,
  isEpisodePlayable,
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
  const toastTimerRef = useRef<number | null>(null);

  const [save, setSave] = useState<GameSaveState>(() => loadGameState());
  const [pins, setPins] = useState<WorldPinProjection[]>([]);
  const [nearEpisode, setNearEpisode] = useState<EpisodeId | null>(null);
  const [arenaHud, setArenaHud] = useState<ArenaHudState | null>(null);

  // Active modals & popovers
  const [openEpisodeId, setOpenEpisodeId] = useState<EpisodeId | null>(null);
  const [openPassport, setOpenPassport] = useState(false);
  const [openCurriculum, setOpenCurriculum] = useState(false);
  const [openAudioMixer, setOpenAudioMixer] = useState(false);
  const [achievementEpisodeId, setAchievementEpisodeId] = useState<EpisodeId | null>(null);
  const [lockToast, setLockToast] = useState<string | null>(null);

  const unlockedIds = useMemo(() => Object.keys(save.badges) as EpisodeId[], [save.badges]);
  const playableIds = useMemo(
    () => EPISODE_ORDER.filter((id) => isEpisodePlayable(save, id)),
    [save]
  );
  const nextEpisodeId = useMemo(() => getNextRecommendedEpisode(save), [save]);
  const rank = useMemo(() => getPlayerRank(unlockedIds.length), [unlockedIds.length]);

  const anyModalOpen =
    !save.profile.onboarded ||
    Boolean(openEpisodeId) ||
    openPassport ||
    openCurriculum ||
    Boolean(achievementEpisodeId);

  const showLockedToast = useCallback((msg: string) => {
    sfx.locked();
    setLockToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setLockToast(null), 3600);
  }, []);

  const tryOpenEpisode = useCallback(
    (id: EpisodeId, travel = false) => {
      sfx.unlock();
      if (!isEpisodePlayable(save, id)) {
        const reason =
          getEpisodeLockReason(save, id) || 'Clear the previous district boss first to unlock this gate!';
        showLockedToast(reason);
        return;
      }
      sfx.whoosh();
      if (travel) engineRef.current?.travelToDistrict(id);
      setOpenAudioMixer(false);
      setOpenEpisodeId(id);
    },
    [save, showLockedToast]
  );

  // Persist save & apply audio mixer settings
  useEffect(() => {
    saveGameState(save);
    sfx.applySettings(save.profile.audio);
  }, [save]);

  // Smoothly duck background music when modals are open
  useEffect(() => {
    sfx.setDucked(anyModalOpen);
  }, [anyModalOpen]);

  // Adaptive music switching: sunlit coastal theme in City vs heroic trial theme in 3D Arena
  useEffect(() => {
    if (save.profile.onboarded) {
      sfx.setMusicMode(arenaHud ? 'arena' : 'city');
    }
  }, [arenaHud, save.profile.onboarded]);

  // Unlock Web Audio gracefully on first user interaction anywhere
  useEffect(() => {
    const unlockOnce = () => {
      sfx.unlock();
    };
    window.addEventListener('pointerdown', unlockOnce, { once: true });
    window.addEventListener('keydown', unlockOnce, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlockOnce);
      window.removeEventListener('keydown', unlockOnce);
    };
  }, []);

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

      return {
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
    });

    engineRef.current?.exitArena();
    engineRef.current?.celebrateDistrict(result.episodeId);
    setAchievementEpisodeId(result.episodeId);
  }, []);

  // Initialize Three.js Wind Waker Engine once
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

  // Sync save state + strict sequential playable gates into Three.js engine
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
    engine.syncProgress(unlockedIds, playableIds, counts, nextEpisodeId);
  }, [save, unlockedIds, playableIds, nextEpisodeId]);

  // Lock 3D driving keyboard controls while a modal is open
  useEffect(() => {
    engineRef.current?.setInputLocked(anyModalOpen);
  }, [anyModalOpen]);

  // Press E to open nearest Boss mission in City mode (enforcing sequential gate!)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (anyModalOpen || arenaHud) return;
      if (e.code === 'KeyE' && nearEpisode) {
        tryOpenEpisode(nearEpisode, false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [anyModalOpen, arenaHud, nearEpisode, tryOpenEpisode]);

  const handleOnboardingDone = (callsign: string, handle: string, accent: string) => {
    sfx.unlock();
    sfx.badgeFanfare();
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
    sfx.good();
    setSave((prev) => ({
      ...prev,
      profile: { ...prev.profile, callsign, handle, avatarAccent: accent },
    }));
  };

  const handleAudioChange = (audio: AudioSettings) => {
    sfx.unlock();
    setSave((prev) => ({
      ...prev,
      profile: { ...prev.profile, audio },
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
    if (!isEpisodePlayable(save, id)) {
      const reason = getEpisodeLockReason(save, id) || 'Locked!';
      showLockedToast(reason);
      return;
    }
    setOpenEpisodeId(null);
    setOpenAudioMixer(false);
    engineRef.current?.startArena(id);
  };

  const activeEpisode = openEpisodeId ? EPISODES[openEpisodeId] : null;
  const achEpisode = achievementEpisodeId ? EPISODES[achievementEpisodeId] : null;
  const achBadge = achievementEpisodeId ? save.badges[achievementEpisodeId] : undefined;
  const nearIsPlayable = nearEpisode ? isEpisodePlayable(save, nearEpisode) : false;

  return (
    <div className="tc-root">
      {/* Full-Viewport Wind Waker 3D Canvas */}
      <div ref={mountRef} className="tc-canvas-mount" />

      {/* Locked Gate Toast Notification */}
      {lockToast && (
        <div className="lock-toast staged-enter" role="alert">
          <Lock size={17} />
          <span>{lockToast}</span>
        </div>
      )}

      {/* World-Projected 3D Island & Boss Signposts (Hidden during Arena Mode) */}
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
                    sfx.whoosh();
                    setOpenCurriculum(true);
                  }}
                >
                  <span className="pin-title">{pin.label}</span>
                  <span className="pin-sub">{pin.sublabel}</span>
                </button>
              );
            }

            const epId = pin.id as EpisodeId;
            const locked = !pin.playable;
            return (
              <button
                key={pin.id}
                type="button"
                className={`world-pin episode-pin ${pin.unlocked ? 'is-unlocked' : ''} ${pin.isNext ? 'is-next' : ''} ${pin.isNear ? 'is-near' : ''} ${locked ? 'is-locked' : ''}`}
                style={
                  {
                    transform: `translate(${pin.x}px, ${pin.y}px) translate(-50%, -100%)`,
                    '--ep-accent': EPISODES[epId].accentHex,
                  } as React.CSSProperties
                }
                onClick={() => tryOpenEpisode(epId, true)}
              >
                <span className="pin-dot">
                  {pin.unlocked ? '★' : locked ? <Lock size={13} /> : EPISODES[epId].number}
                </span>
                <span className="pin-copy">
                  <span className="pin-title">{pin.label}</span>
                  <span className="pin-sub mono-num">
                    {pin.unlocked
                      ? 'Cleared · Replay / Share'
                      : locked
                        ? `Locked · Clear Ep 0${EPISODES[epId].number - 1}`
                        : `${pin.sublabel} · ${pin.stepsDone}/3`}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Wind Waker Adventure HUD (City Mode) */}
      {!arenaHud && save.profile.onboarded && (
        <>
          <header className="city-hud-top">
            <div className="hud-cluster">
              {/* Captain Emblem + 4 Physical Badge Slots */}
              <button
                type="button"
                className="captain-card"
                onClick={() => {
                  sfx.whoosh();
                  setOpenPassport(true);
                }}
              >
                <span
                  className="captain-avatar"
                  style={{ background: save.profile.avatarAccent }}
                >
                  {(save.profile.callsign || 'C').slice(0, 1).toUpperCase()}
                </span>
                <div className="captain-meta">
                  <div className="captain-top-row">
                    <strong>{save.profile.callsign || 'Island Captain'}</strong>
                    <span className="streak-badge mono-num">
                      <Flame size={12} /> {save.profile.streakDays}d
                    </span>
                  </div>
                  <div className="badge-slots-strip" aria-label="Season 1 Badge Slots">
                    {EPISODE_ORDER.map((id) => {
                      const ep = EPISODES[id];
                      const won = Boolean(save.badges[id]);
                      return (
                        <span
                          key={id}
                          className={`hud-badge-slot ${won ? 'filled' : ''}`}
                          title={won ? `${ep.badgeName} Unlocked!` : `${ep.badgeName} (Locked)`}
                        >
                          {won ? ep.badgeGlyph : '·'}
                        </span>
                      );
                    })}
                    <span className="hud-badge-count mono-num">
                      {unlockedIds.length}/{CURRICULUM_DATA.modules.length}+
                    </span>
                  </div>
                </div>
              </button>
            </div>

            <div className="hud-cluster hud-right-anchor">
              <button
                type="button"
                className="sea-btn"
                onClick={() => {
                  sfx.whoosh();
                  setOpenCurriculum(true);
                }}
              >
                <BookMarked size={15} />
                <span>Sea Chart ({CURRICULUM_DATA.modules.length}+)</span>
              </button>

              <button
                type="button"
                className="sea-btn sea-btn-gold"
                onClick={() => {
                  sfx.whoosh();
                  setOpenPassport(true);
                }}
              >
                <Sparkles size={15} />
                <span>AI Passport</span>
              </button>

              <div className="audio-btn-wrap">
                <button
                  type="button"
                  className={`sea-btn sea-btn-icon ${openAudioMixer ? 'is-open' : ''}`}
                  onClick={() => {
                    sfx.unlock();
                    sfx.click();
                    setOpenAudioMixer((v) => !v);
                  }}
                  aria-label="Open Sound Mixer"
                  title="Sound Mixer (Master / Music / SFX)"
                >
                  {save.profile.audio.muted ? (
                    <VolumeX size={16} />
                  ) : (
                    <Volume2 size={16} />
                  )}
                  <Sliders size={13} />
                </button>

                {openAudioMixer && (
                  <AudioMixer
                    audio={save.profile.audio}
                    onChange={handleAudioChange}
                    onClose={() => {
                      sfx.click();
                      setOpenAudioMixer(false);
                    }}
                  />
                )}
              </div>
            </div>
          </header>

          {/* Bottom Compass Navigation & Proximity Action Dock */}
          <footer className="city-hud-bottom">
            {nearEpisode ? (
              <div className={`proximity-dock staged-enter ${!nearIsPlayable ? 'is-locked-dock' : ''}`}>
                <div className="proximity-info">
                  <span className="eyebrow">
                    EPISODE 0{EPISODES[nearEpisode].number}
                    {!nearIsPlayable && ' · GATE LOCKED'}
                  </span>
                  <strong>{EPISODES[nearEpisode].bossName}</strong>
                  <span>{EPISODES[nearEpisode].districtName}</span>
                </div>
                <button
                  type="button"
                  className={nearIsPlayable ? 'btn-primary' : 'btn-locked'}
                  onClick={() => tryOpenEpisode(nearEpisode, false)}
                >
                  {nearIsPlayable ? (
                    <span>Open Missions [E]</span>
                  ) : (
                    <>
                      <Lock size={15} />
                      <span>Clear Ep 0{EPISODES[nearEpisode].number - 1} First</span>
                    </>
                  )}
                </button>
              </div>
            ) : (
              <div className="next-mission-dock">
                <div className="next-dock-text">
                  <span className="eyebrow">
                    <Compass size={13} /> {rank.title.toUpperCase()}
                  </span>
                  <strong>
                    {unlockedIds.length < 4
                      ? `Next Boss: ${EPISODES[nextEpisodeId].bossName} (${EPISODES[nextEpisodeId].districtName})`
                      : 'All 4 Island Bosses Cleared! Explore the Endless Sea Chart →'}
                  </strong>
                </div>
                <div className="quick-jump-row">
                  {EPISODE_ORDER.map((id) => {
                    const ep = EPISODES[id];
                    const cleared = Boolean(save.badges[id]);
                    const playable = isEpisodePlayable(save, id);
                    return (
                      <button
                        key={id}
                        type="button"
                        className={`quick-chip ${cleared ? 'cleared' : ''} ${id === nextEpisodeId && !cleared ? 'next' : ''} ${!playable ? 'locked' : ''}`}
                        onClick={() => tryOpenEpisode(id, true)}
                      >
                        {!playable ? <Lock size={12} /> : <Navigation size={12} />}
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
              WASD / Arrows or Click island to ride · Drag to spin camera · Scroll to zoom · Space to hop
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
          onClose={() => {
            sfx.click();
            setOpenEpisodeId(null);
          }}
          onCompleteLesson={() => handleCompleteLesson(activeEpisode.id)}
          onCompletePractical={() => handleCompletePractical(activeEpisode.id)}
          onLaunchArena={() => handleStartArena(activeEpisode.id)}
          onOpenAchievement={() => {
            sfx.whoosh();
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
          onClose={() => {
            sfx.click();
            setAchievementEpisodeId(null);
          }}
          onOpenPassport={() => {
            sfx.whoosh();
            setAchievementEpisodeId(null);
            setOpenPassport(true);
          }}
        />
      )}

      {openPassport && (
        <PassportModal
          state={save}
          onClose={() => {
            sfx.click();
            setOpenPassport(false);
          }}
          onUpdateProfile={handleUpdateProfile}
          onSelectEpisode={(id) => {
            if (!isEpisodePlayable(save, id)) {
              const reason = getEpisodeLockReason(save, id) || 'Locked!';
              showLockedToast(reason);
              return;
            }
            setOpenPassport(false);
            tryOpenEpisode(id, true);
          }}
          onOpenAchievement={(id) => {
            sfx.whoosh();
            setOpenPassport(false);
            setAchievementEpisodeId(id);
          }}
          onResetProgress={handleResetProgress}
        />
      )}

      {openCurriculum && (
        <CurriculumModal
          state={save}
          onClose={() => {
            sfx.click();
            setOpenCurriculum(false);
          }}
          onSelectLiveEpisode={(id) => {
            if (!isEpisodePlayable(save, id)) {
              const reason = getEpisodeLockReason(save, id) || 'Locked!';
              showLockedToast(reason);
              return;
            }
            setOpenCurriculum(false);
            tryOpenEpisode(id, true);
          }}
          onToggleVote={handleToggleVote}
        />
      )}
    </div>
  );
};
