import { EPISODES, EPISODE_ORDER } from '../data/episodes';
import type { EpisodeId, GameSaveState } from '../types/game';

const STORAGE_KEY = 'token_city_save_v2';

function todayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function dayDiff(a: string, b: string): number {
  const pa = Date.parse(a);
  const pb = Date.parse(b);
  if (Number.isNaN(pa) || Number.isNaN(pb)) return 0;
  return Math.round((pb - pa) / 86_400_000);
}

export function createDefaultState(): GameSaveState {
  const today = todayKey();
  return {
    profile: {
      callsign: '',
      handle: '',
      avatarAccent: '#e2542b',
      joinedAt: new Date().toISOString(),
      lastActiveDay: today,
      streakDays: 1,
      audio: {
        master: 0.78,
        music: 0.55,
        sfx: 0.85,
        muted: false,
      },
      onboarded: false,
    },
    progress: {
      'l0-what-is-an-llm': { lessonDone: false, practicalDone: false, testDone: false },
      'l0-tokens': { lessonDone: false, practicalDone: false, testDone: false },
      'l0-embeddings': { lessonDone: false, practicalDone: false, testDone: false },
      'l0-context-window': { lessonDone: false, practicalDone: false, testDone: false },
    },
    badges: {},
    votedModules: [],
  };
}

export function loadGameState(): GameSaveState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem('token_city_save_v1');
    if (!raw) return createDefaultState();
    const parsed = JSON.parse(raw) as Partial<GameSaveState>;
    const def = createDefaultState();
    const today = todayKey();

    const prevDay = parsed.profile?.lastActiveDay || today;
    const diff = dayDiff(prevDay, today);
    let streak = parsed.profile?.streakDays || 1;
    if (diff === 1) streak += 1;
    else if (diff > 1) streak = 1;

    return {
      profile: {
        ...def.profile,
        ...parsed.profile,
        audio: {
          ...def.profile.audio,
          ...(parsed.profile?.audio || {}),
        },
        lastActiveDay: today,
        streakDays: streak,
      },
      progress: {
        ...def.progress,
        ...(parsed.progress || {}),
      },
      badges: parsed.badges || {},
      votedModules: Array.isArray(parsed.votedModules) ? parsed.votedModules : [],
    };
  } catch {
    return createDefaultState();
  }
}

export function saveGameState(state: GameSaveState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function resetGameState(): GameSaveState {
  try {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem('token_city_save_v1');
  } catch {
    // ignore
  }
  return createDefaultState();
}

/** Strict sequential order: Episode N unlocks only after Episode N-1 Badge is earned! */
export function isEpisodePlayable(state: GameSaveState, id: EpisodeId): boolean {
  const idx = EPISODE_ORDER.indexOf(id);
  if (idx <= 0) return true;
  const prevId = EPISODE_ORDER[idx - 1];
  return Boolean(state.badges[prevId]);
}

export function getEpisodeLockReason(state: GameSaveState, id: EpisodeId): string | null {
  const idx = EPISODE_ORDER.indexOf(id);
  if (idx <= 0) return null;
  const prevId = EPISODE_ORDER[idx - 1];
  if (state.badges[prevId]) return null;
  const prevEp = EPISODES[prevId];
  return `Clear Episode 0${prevEp.number} (${prevEp.bossName} · ${prevEp.badgeName}) first to unlock ${EPISODES[id].districtName}!`;
}

export function getPlayerRank(badgeCount: number): { title: string; nextAt: number } {
  if (badgeCount === 0) return { title: 'Deckhand Rookie', nextAt: 1 };
  if (badgeCount === 1) return { title: 'Bridge Runner', nextAt: 2 };
  if (badgeCount === 2) return { title: 'Harbour Slicer', nextAt: 3 };
  if (badgeCount === 3) return { title: 'Skyway Navigator', nextAt: 4 };
  if (badgeCount === 4) return { title: 'Wind-Charted Captain', nextAt: 8 };
  if (badgeCount < 17) return { title: 'Transformer Architect', nextAt: 17 };
  if (badgeCount < 35) return { title: 'AI Systems Engineer', nextAt: 35 };
  return { title: 'Frontier LLM Builder', nextAt: 53 };
}

export function getNextRecommendedEpisode(state: GameSaveState): EpisodeId {
  for (const id of EPISODE_ORDER) {
    if (!state.badges[id]) return id;
  }
  return 'l0-what-is-an-llm';
}
