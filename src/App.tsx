import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookUser, Flame, Lock, Map as MapIcon, Star, Volume2, VolumeX } from 'lucide-react';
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
  const [chapterCard, setChapterCard] = useState<EpisodeId | null>(null);
  const [hasMoved, setHasMoved] = useState(false);
  const [no3d, setNo3d] = useState(false);
  const [viewport, setViewport] = useState({ w: window.innerWidth, h: window.innerHeight });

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

  // Escape closes the top-most panel; M / P open the chart and passport
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (document.activeElement?.tagName || '').toLowerCase();
      const typing = tag === 'input' || tag === 'textarea';
      if (e.key === 'Escape') {
        if (openAudioMixer) setOpenAudioMixer(false);
        else if (achievementEpisodeId) setAchievementEpisodeId(null);
        else if (openEpisodeId) setOpenEpisodeId(null);
        else if (openPassport) setOpenPassport(false);
        else if (openCurriculum) setOpenCurriculum(false);
        else return;
        sfx.click();
        return;
      }
      if (typing || anyModalOpen || arenaHud || !save.profile.onboarded) return;
      if (e.code === 'KeyM') {
        sfx.whoosh();
        setOpenCurriculum(true);
      } else if (e.code === 'KeyP') {
        sfx.whoosh();
        setOpenPassport(true);
      } else if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        setHasMoved(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [openAudioMixer, achievementEpisodeId, openEpisodeId, openPassport, openCurriculum, anyModalOpen, arenaHud, save.profile.onboarded]);

  useEffect(() => {
    const onResize = () => setViewport({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Hide the controls hint after a while even if the player only uses the mouse
  useEffect(() => {
    if (!save.profile.onboarded || hasMoved) return;
    const id = window.setTimeout(() => setHasMoved(true), 14000);
    return () => window.clearTimeout(id);
  }, [save.profile.onboarded, hasMoved]);

  // Chapter card auto-dismiss
  useEffect(() => {
    if (!chapterCard) return;
    const id = window.setTimeout(() => setChapterCard(null), 3400);
    return () => window.clearTimeout(id);
  }, [chapterCard]);

  // Camera: title orbit until onboarded, then the boss close-up while a mission sheet is open
  useEffect(() => {
    engineRef.current?.setPresentation(save.profile.onboarded ? 'play' : 'title');
  }, [save.profile.onboarded]);
  useEffect(() => {
    engineRef.current?.focusEpisode(openEpisodeId);
  }, [openEpisodeId]);

  // Objective tracker + off-screen edge arrow, both derived from the projected boss positions
  const nextPin = pins.find((p) => p.id === nextEpisodeId && p.kind === 'episode');
  const allCleared = unlockedIds.length >= EPISODE_ORDER.length;
  const pinAngle = (() => {
    if (!nextPin) return 0;
    let dx = nextPin.x - viewport.w / 2;
    let dy = nextPin.y - viewport.h / 2;
    if (nextPin.behind) {
      dx = -dx;
      dy = Math.abs(dy) + viewport.h;
    }
    return Math.atan2(dy, dx);
  })();
  const objective = allCleared
    ? { kicker: 'Season 1 complete', text: 'New islands are on the sea chart', angle: -Math.PI / 2, distance: undefined }
    : {
        kicker: `Next · Episode ${String(EPISODES[nextEpisodeId].number).padStart(2, '0')}`,
        text: `Find ${EPISODES[nextEpisodeId].bossName.split(' ')[0]} at ${EPISODES[nextEpisodeId].districtName}`,
        angle: pinAngle,
        distance: nextPin?.distance,
      };
  const edgeArrow = (() => {
    if (allCleared || !nextPin || nextPin.visible || nearEpisode === nextEpisodeId) return null;
    const inset = 64;
    const cx = viewport.w / 2;
    const cy = viewport.h / 2;
    const ang = pinAngle;
    const dx = Math.cos(ang);
    const dy = Math.sin(ang);
    const sx = (cx - inset) / Math.max(0.0001, Math.abs(dx));
    const sy = (cy - inset) / Math.max(0.0001, Math.abs(dy));
    const k = Math.min(sx, sy);
    return { x: cx + dx * k, y: cy + dy * k, angle: ang };
  })();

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
    let engine: TokenCityEngine;
    try {
      engine = new TokenCityEngine(mountRef.current, {
        onPinsUpdate: setPins,
        onNearEpisodeChange: setNearEpisode,
        onArenaHudUpdate: setArenaHud,
        onArenaComplete: handleArenaComplete,
      });
    } catch (err) {
      console.warn('Token City: 3D unavailable', err);
      setNo3d(true);
      return;
    }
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
    window.setTimeout(() => setChapterCard(getNextRecommendedEpisode(save)), 1600);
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
      {no3d && (
        <div className="no3d-note" role="status">
          <strong>The 3D island needs WebGL.</strong>
          <span>Turn on hardware acceleration in your browser settings, or open the sea chart (M) to read every lesson.</span>
        </div>
      )}

      {/* Locked Gate Toast Notification */}
      {lockToast && (
        <div className="lock-toast staged-enter" role="alert">
          <Lock size={17} />
          <span>{lockToast}</span>
        </div>
      )}

      {/* Chapter card: a short cinematic beat when a new episode becomes the goal */}
      {chapterCard && !anyModalOpen && !arenaHud && (
        <div className="chapter-card" key={chapterCard} aria-live="polite">
          <span className="chapter-num mono-num">Episode {String(EPISODES[chapterCard].number).padStart(2, '0')}</span>
          <strong className="chapter-title">{EPISODES[chapterCard].districtName}</strong>
          <span className="chapter-sub">{EPISODES[chapterCard].bossName} is waiting.</span>
        </div>
      )}

      {/* Boss nameplates projected from the 3D world */}
      {!arenaHud && save.profile.onboarded && !anyModalOpen && (
        <div className="world-pins-layer">
          {pins.map((pin) => {
            if (!pin.visible) return null;
            // keep labels clear of the top HUD bar, and let the talk prompt replace the plate up close
            if (pin.y < 112 || pin.y > viewport.h - 40) return null;
            if (pin.kind === 'episode' && pin.id === nearEpisode) return null;
            if (pin.kind === 'horizon') {
              return (
                <button
                  key={pin.id}
                  type="button"
                  className="horizon-tag"
                  style={{ transform: `translate(${pin.x}px, ${pin.y}px) translate(-50%, -100%)` }}
                  onClick={() => {
                    sfx.whoosh();
                    setOpenCurriculum(true);
                  }}
                >
                  <span className="horizon-name">{pin.label}</span>
                  <span className="horizon-sub">{pin.sublabel}</span>
                </button>
              );
            }

            const epId = pin.id as EpisodeId;
            const ep = EPISODES[epId];
            const locked = !pin.playable;
            return (
              <button
                key={pin.id}
                type="button"
                className={`nameplate ${pin.unlocked ? 'is-cleared' : ''} ${pin.isNext ? 'is-next' : ''} ${pin.isNear ? 'is-near' : ''} ${locked ? 'is-locked' : ''}`}
                style={
                  {
                    transform: `translate(${pin.x}px, ${pin.y}px) translate(-50%, -100%)`,
                    '--ep-accent': ep.accentHex,
                  } as React.CSSProperties
                }
                onClick={() => tryOpenEpisode(epId, true)}
                aria-label={`${ep.bossName}, ${ep.districtName}${locked ? ', locked' : ''}`}
              >
                {pin.isNext && <span className="np-chevron" aria-hidden="true" />}
                <span className="np-row">
                  <span className="np-disc mono-num">
                    {pin.unlocked ? <Star size={12} fill="currentColor" /> : locked ? <Lock size={11} /> : ep.number}
                  </span>
                  <span className="np-name">{ep.bossName.split(' ')[0]}</span>
                </span>
                <span className="np-sub">
                  {pin.unlocked ? 'Cleared' : locked ? 'Gate closed' : `${pin.stepsDone ?? 0} of 3 done`}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Off-screen arrow that always points at the next boss */}
      {!arenaHud && save.profile.onboarded && !anyModalOpen && edgeArrow && (
        <div
          className="edge-arrow"
          style={
            {
              transform: `translate(${edgeArrow.x}px, ${edgeArrow.y}px) translate(-50%, -50%)`,
              '--ep-accent': EPISODES[nextEpisodeId].accentHex,
            } as React.CSSProperties
          }
          aria-hidden="true"
        >
          <span className="edge-arrow-tip" style={{ transform: `rotate(${edgeArrow.angle}rad)` }} />
          <span className="edge-arrow-num mono-num">{EPISODES[nextEpisodeId].number}</span>
        </div>
      )}

      {/* City HUD */}
      {!arenaHud && save.profile.onboarded && !anyModalOpen && (
        <>
          <header className="hud-top">
            <button
              type="button"
              className="hud-id"
              onClick={() => {
                sfx.whoosh();
                setOpenPassport(true);
              }}
              aria-label="Open your passport"
            >
              <span className="hud-flag" style={{ '--accent': save.profile.avatarAccent } as React.CSSProperties}>
                {(save.profile.callsign || 'C').slice(0, 1).toUpperCase()}
              </span>
              <span className="hud-id-text">
                <strong>{save.profile.callsign || 'Captain'}</strong>
                <small>
                  {rank.title}
                  <span className="hud-dot" aria-hidden="true" />
                  <Flame size={12} aria-hidden="true" />
                  <span className="mono-num">{save.profile.streakDays}d</span>
                </small>
              </span>
              <span className="hud-medals" aria-label={`${unlockedIds.length} of 4 season badges`}>
                {EPISODE_ORDER.map((id) => {
                  const ep = EPISODES[id];
                  const won = Boolean(save.badges[id]);
                  return (
                    <span
                      key={id}
                      className={`hud-medal ${won ? 'won' : ''}`}
                      style={{ '--ep-accent': ep.accentHex } as React.CSSProperties}
                      title={won ? ep.badgeName : `${ep.badgeName} — not yet won`}
                    >
                      {won ? ep.badgeGlyph : ''}
                    </span>
                  );
                })}
              </span>
            </button>

            {objective && (
              <div className="objective" aria-live="polite">
                <span
                  className="objective-needle"
                  style={{ transform: `rotate(${objective.angle + Math.PI / 2}rad)` }}
                  aria-hidden="true"
                />
                <span className="objective-text">
                  <small>{objective.kicker}</small>
                  <strong>{objective.text}</strong>
                </span>
                {typeof objective.distance === 'number' && (
                  <span className="objective-dist mono-num">{objective.distance}m</span>
                )}
              </div>
            )}

            <nav className="hud-actions" aria-label="Menus">
              <button
                type="button"
                className="hud-icon"
                data-tip="Sea chart"
                onClick={() => {
                  sfx.whoosh();
                  setOpenCurriculum(true);
                }}
                aria-label="Open sea chart (M)"
              >
                <MapIcon size={18} />
                <kbd>M</kbd>
              </button>
              <button
                type="button"
                className="hud-icon"
                data-tip="Passport & badges"
                onClick={() => {
                  sfx.whoosh();
                  setOpenPassport(true);
                }}
                aria-label="Open passport (P)"
              >
                <BookUser size={18} />
                <kbd>P</kbd>
              </button>
              <div className="audio-btn-wrap">
                <button
                  type="button"
                  className={`hud-icon ${openAudioMixer ? 'is-open' : ''}`}
                  data-tip="Sound"
                  onClick={() => {
                    sfx.unlock();
                    sfx.click();
                    setOpenAudioMixer((v) => !v);
                  }}
                  aria-label="Open sound mixer"
                  aria-expanded={openAudioMixer}
                >
                  {save.profile.audio.muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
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
            </nav>
          </header>

          {nearEpisode && (
            <button
              type="button"
              className={`interact-prompt ${!nearIsPlayable ? 'is-locked' : ''}`}
              key={nearEpisode}
              onClick={() => tryOpenEpisode(nearEpisode, false)}
              style={{ '--ep-accent': EPISODES[nearEpisode].accentHex } as React.CSSProperties}
            >
              {nearIsPlayable ? <kbd>E</kbd> : <span className="interact-lock"><Lock size={15} /></span>}
              <span className="interact-text">
                {nearIsPlayable ? (
                  <>
                    Talk to <strong>{EPISODES[nearEpisode].bossName}</strong>
                  </>
                ) : (
                  <>
                    Gate closed. Beat <strong>{EPISODES[EPISODE_ORDER[EPISODES[nearEpisode].number - 2]].bossName.split(' ')[0]}</strong> first
                  </>
                )}
              </span>
            </button>
          )}

          <div className={`controls-hint ${hasMoved ? 'is-faded' : ''}`} aria-hidden={hasMoved}>
            <span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> ride</span>
            <span><kbd>Space</kbd> hop</span>
            <span>drag to look · scroll to zoom</span>
          </div>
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
            if (unlockedIds.length < EPISODE_ORDER.length) setChapterCard(nextEpisodeId);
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
