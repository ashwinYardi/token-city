export type EpisodeId =
  | 'l0-what-is-an-llm'
  | 'l0-tokens'
  | 'l0-embeddings'
  | 'l0-context-window';

export type BadgeRarity = 'Bronze' | 'Silver' | 'Gold' | 'Prismatic';

export type MissionStep = 1 | 2 | 3;

export interface AudioSettings {
  master: number; // 0..1
  music: number; // 0..1
  sfx: number; // 0..1
  muted: boolean;
}

export interface BadgeRecord {
  episodeId: EpisodeId;
  rarity: BadgeRarity;
  streetTitle: string;
  unlockedAt: string;
  bestTimeSec: number;
  mistakes: number;
  score: number;
  labVerified: boolean;
  proofSummary: string;
}

export interface EpisodeProgress {
  lessonDone: boolean;
  practicalDone: boolean;
  testDone: boolean;
}

export interface PlayerProfile {
  callsign: string;
  handle: string;
  avatarAccent: string;
  joinedAt: string;
  lastActiveDay: string;
  streakDays: number;
  audio: AudioSettings;
  onboarded: boolean;
}

export interface GameSaveState {
  profile: PlayerProfile;
  progress: Record<EpisodeId, EpisodeProgress>;
  badges: Partial<Record<EpisodeId, BadgeRecord>>;
  votedModules: string[];
}

export interface EpisodeConfig {
  id: EpisodeId;
  number: number;
  districtName: string;
  landmarkName: string;
  landmarkUnlockedText: string;
  bossName: string;
  bossRole: string;
  accentHex: string;
  accentSoft: string;
  worldPos: [number, number, number];
  storyHook: string;
  lessonTitle: string;
  lessonStory: string;
  practicalTitle: string;
  practicalStory: string;
  agentPrompt: string;
  verifyQuestion: string;
  verifyHint: string;
  verifyPlaceholder: string;
  verifyAccepted: string[];
  verifyProofLabel: string;
  toolName: string;
  toolDesc: string;
  testTitle: string;
  testControls: string;
  testGoal: string;
  badgeName: string;
  badgeGlyph: string;
  streetTitles: Record<BadgeRarity, string>;
  shareInsight: string;
}

export interface WorldPinProjection {
  id: string;
  label: string;
  sublabel: string;
  x: number;
  y: number;
  visible: boolean;
  unlocked: boolean; // cleared / badge won
  playable: boolean; // unlocked by sequential order
  isNext: boolean;
  isNear: boolean;
  kind: 'episode' | 'horizon';
  stepsDone?: number;
  behind?: boolean;
  distance?: number;
}

export interface ArenaHudState {
  episodeId: EpisodeId;
  title: string;
  subtitle: string;
  progressCurrent: number;
  progressTotal: number;
  progressLabel: string;
  timeSec: number;
  mistakes: number;
  statusBanner: string;
  statusTone: 'neutral' | 'good' | 'warn';
  temperature?: number;
  promptText?: string;
  radarHint?: string;
  contextBudget?: number;
  hasKeyCode?: boolean;
  cacheSavedPct?: number;
  bossHp?: number;
  bossMaxHp?: number;
}

export interface ArenaCompletePayload {
  episodeId: EpisodeId;
  timeSec: number;
  mistakes: number;
  score: number;
  rarity: BadgeRarity;
}
