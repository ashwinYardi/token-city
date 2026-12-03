import { EPISODES, EPISODE_ORDER } from '../data/episodes';
import type { BadgeRecord, EpisodeConfig, GameSaveState } from '../types/game';
import { getPlayerRank } from './storage';

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number
): number {
  const words = text.split(' ');
  let line = '';
  let curY = y;
  for (let i = 0; i < words.length; i++) {
    const test = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, curY);
      line = words[i];
      curY += lineHeight;
    } else {
      line = test;
    }
  }
  if (line) {
    ctx.fillText(line, x, curY);
    curY += lineHeight;
  }
  return curY;
}

const RARITY_STYLES: Record<string, { bg: string; fg: string; ring: string }> = {
  Bronze: { bg: '#fae5ce', fg: '#783c0c', ring: '#cc7a2b' },
  Silver: { bg: '#dff2fb', fg: '#144c6e', ring: '#2b88bd' },
  Gold: { bg: '#fff0b8', fg: '#784800', ring: '#e8a20c' },
  Prismatic: { bg: '#eee3ff', fg: '#4b1f8c', ring: '#7b47c7' },
};

function drawSeaBackground(ctx: CanvasRenderingContext2D, W: number, H: number) {
  // Vibrant Wind Waker Great Sea gradient
  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, '#1274b8');
  grad.addColorStop(0.55, '#1ca0db');
  grad.addColorStop(1, '#105c96');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Subtle nautical sea-chart grid & compass arcs
  ctx.strokeStyle = 'rgba(255, 252, 236, 0.14)';
  ctx.lineWidth = 2;
  const step = 64;
  for (let x = 0; x < W; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
    ctx.stroke();
  }
  for (let y = 0; y < H; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }
}

export function renderBadgeSharePng(
  episode: EpisodeConfig,
  badge: BadgeRecord,
  state: GameSaveState,
  format: 'x' | 'ig'
): string {
  const W = format === 'x' ? 1200 : 1080;
  const H = format === 'x' ? 630 : 1920;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  drawSeaBackground(ctx, W, H);

  // Main Sunlit Parchment Sea-Chart Card with bold comic ink border & offset drop shadow
  const pad = format === 'x' ? 40 : 54;
  const cardX = pad;
  const cardY = pad;
  const cardW = W - pad * 2;
  const cardH = H - pad * 2;

  // Hard comic ink shadow
  roundRect(ctx, cardX + 10, cardY + 10, cardW, cardH, 28);
  ctx.fillStyle = '#0d1e33';
  ctx.fill();

  roundRect(ctx, cardX, cardY, cardW, cardH, 28);
  ctx.fillStyle = '#fbf3dc';
  ctx.fill();
  ctx.strokeStyle = '#152538';
  ctx.lineWidth = 5;
  ctx.stroke();

  // Top vibrant sail stripe
  roundRect(ctx, cardX + 20, cardY + 20, cardW - 40, 14, 7);
  ctx.fillStyle = episode.accentHex;
  ctx.fill();

  const rStyle = RARITY_STYLES[badge.rarity] || RARITY_STYLES.Gold;
  const unlockedCount = Object.keys(state.badges).length;
  const playerLabel = state.profile.callsign || 'Island Captain';
  const handleText = state.profile.handle
    ? `@${state.profile.handle.replace(/^@/, '')}`
    : 'Token City Sea Chart';

  if (format === 'x') {
    ctx.fillStyle = '#2d4760';
    ctx.font = '700 18px "IBM Plex Mono", monospace';
    ctx.fillText(`TOKEN CITY 3D · EPISODE 0${episode.number} CLEARED`, cardX + 46, cardY + 78);

    // Rarity ribbon pill on top right
    roundRect(ctx, cardX + cardW - 252, cardY + 48, 206, 44, 22);
    ctx.fillStyle = rStyle.bg;
    ctx.fill();
    ctx.strokeStyle = '#152538';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = rStyle.fg;
    ctx.font = '700 17px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${badge.rarity.toUpperCase()} TIER`, cardX + cardW - 149, cardY + 76);
    ctx.textAlign = 'left';

    // Left sunlit medallion
    const cx = cardX + 186;
    const cy = cardY + 286;
    const rad = 116;

    ctx.beginPath();
    ctx.arc(cx + 6, cy + 6, rad + 12, 0, Math.PI * 2);
    ctx.fillStyle = '#152538';
    ctx.fill();

    const ringGrad = ctx.createLinearGradient(cx - rad, cy - rad, cx + rad, cy + rad);
    ringGrad.addColorStop(0, '#ffd24c');
    ringGrad.addColorStop(0.5, episode.accentHex);
    ringGrad.addColorStop(1, rStyle.ring);
    ctx.beginPath();
    ctx.arc(cx, cy, rad + 12, 0, Math.PI * 2);
    ctx.fillStyle = ringGrad;
    ctx.fill();
    ctx.strokeStyle = '#152538';
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, rad - 8, 0, Math.PI * 2);
    ctx.fillStyle = '#fff9eb';
    ctx.fill();
    ctx.strokeStyle = '#152538';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.font = '78px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(episode.badgeGlyph, cx, cy + 28);

    ctx.fillStyle = '#152538';
    ctx.font = '400 24px "Lilita One", sans-serif';
    ctx.fillText(episode.badgeName.toUpperCase(), cx, cy + 168);
    ctx.textAlign = 'left';

    // Right column content
    const rx = cardX + 356;
    const rw = cardW - 404;

    ctx.fillStyle = episode.accentHex;
    ctx.font = '700 20px "IBM Plex Mono", monospace';
    ctx.fillText(`STREET TITLE · ${badge.streetTitle.toUpperCase()}`, rx, cardY + 148);

    ctx.fillStyle = '#152538';
    ctx.font = '400 48px "Lilita One", sans-serif';
    ctx.fillText(episode.districtName, rx, cardY + 206);

    ctx.fillStyle = '#25394f';
    ctx.font = '700 22px "Nunito", sans-serif';
    wrapText(ctx, `“${episode.shareInsight}”`, rx, cardY + 252, rw, 31);

    const stats = [
      { k: '3D TRIAL TIME', v: `${badge.bestTimeSec.toFixed(1)}s` },
      { k: 'PYTHON PROOF', v: badge.labVerified ? 'VERIFIED ✓' : 'CLEARED' },
      { k: 'SEA CHART', v: `${unlockedCount} / 53+` },
    ];
    stats.forEach((st, idx) => {
      const sx = rx + idx * 238;
      const sy = cardY + 372;
      roundRect(ctx, sx, sy, 222, 82, 14);
      ctx.fillStyle = '#fff9eb';
      ctx.fill();
      ctx.strokeStyle = '#152538';
      ctx.lineWidth = 3;
      ctx.stroke();

      ctx.fillStyle = '#3c5670';
      ctx.font = '700 13px "IBM Plex Mono", monospace';
      ctx.fillText(st.k, sx + 16, sy + 28);

      ctx.fillStyle = '#152538';
      ctx.font = '400 26px "Lilita One", sans-serif';
      ctx.fillText(st.v, sx + 16, sy + 64);
    });

    ctx.fillStyle = '#2d4760';
    ctx.font = '700 18px "Nunito", sans-serif';
    ctx.fillText(
      `${playerLabel}  ·  ${handleText}  ·  ${episode.verifyProofLabel}`,
      cardX + 46,
      cardY + cardH - 32
    );
  } else {
    // 9:16 Instagram Story Layout
    ctx.textAlign = 'center';
    ctx.fillStyle = '#2d4760';
    ctx.font = '700 24px "IBM Plex Mono", monospace';
    ctx.fillText(`TOKEN CITY 3D · EPISODE 0${episode.number} UNLOCKED`, W / 2, cardY + 108);

    roundRect(ctx, W / 2 - 160, cardY + 144, 320, 58, 29);
    ctx.fillStyle = rStyle.bg;
    ctx.fill();
    ctx.strokeStyle = '#152538';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = rStyle.fg;
    ctx.font = '700 24px "IBM Plex Mono", monospace';
    ctx.fillText(`${badge.rarity.toUpperCase()} BADGE`, W / 2, cardY + 182);

    const cx = W / 2;
    const cy = cardY + 468;
    const rad = 186;

    ctx.beginPath();
    ctx.arc(cx + 8, cy + 8, rad + 18, 0, Math.PI * 2);
    ctx.fillStyle = '#152538';
    ctx.fill();

    const ringGrad = ctx.createLinearGradient(cx - rad, cy - rad, cx + rad, cy + rad);
    ringGrad.addColorStop(0, '#ffd24c');
    ringGrad.addColorStop(0.5, episode.accentHex);
    ringGrad.addColorStop(1, rStyle.ring);
    ctx.beginPath();
    ctx.arc(cx, cy, rad + 18, 0, Math.PI * 2);
    ctx.fillStyle = ringGrad;
    ctx.fill();
    ctx.strokeStyle = '#152538';
    ctx.lineWidth = 5;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, rad - 12, 0, Math.PI * 2);
    ctx.fillStyle = '#fff9eb';
    ctx.fill();
    ctx.strokeStyle = '#152538';
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.font = '128px sans-serif';
    ctx.fillText(episode.badgeGlyph, cx, cy + 44);

    ctx.fillStyle = episode.accentHex;
    ctx.font = '700 28px "IBM Plex Mono", monospace';
    ctx.fillText(badge.streetTitle.toUpperCase(), W / 2, cy + 266);

    ctx.fillStyle = '#152538';
    ctx.font = '400 68px "Lilita One", sans-serif';
    ctx.fillText(episode.badgeName, W / 2, cy + 344);

    ctx.fillStyle = '#2d4760';
    ctx.font = '800 28px "Nunito", sans-serif';
    ctx.fillText(`${episode.districtName} · Beat ${episode.bossName}`, W / 2, cy + 396);

    roundRect(ctx, cardX + 54, cy + 450, cardW - 108, 310, 24);
    ctx.fillStyle = '#fff9eb';
    ctx.fill();
    ctx.strokeStyle = '#152538';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#2d4760';
    ctx.font = '700 20px "IBM Plex Mono", monospace';
    ctx.fillText('WHAT I JUST MASTERED', cardX + 92, cy + 504);
    ctx.fillStyle = '#152538';
    ctx.font = '700 32px "Nunito", sans-serif';
    wrapText(ctx, `“${episode.shareInsight}”`, cardX + 92, cy + 560, cardW - 184, 46);

    const stats = [
      { k: '3D TRIAL TIME', v: `${badge.bestTimeSec.toFixed(1)}s` },
      { k: 'LAB PROOF', v: badge.labVerified ? 'PYTHON ✓' : 'CLEARED' },
      { k: 'SEA CHART', v: `${unlockedCount} / 53+` },
    ];
    stats.forEach((st, idx) => {
      const sw = (cardW - 108 - 36) / 3;
      const sx = cardX + 54 + idx * (sw + 18);
      const sy = cy + 796;
      roundRect(ctx, sx, sy, sw, 148, 20);
      ctx.fillStyle = '#fff9eb';
      ctx.fill();
      ctx.strokeStyle = '#152538';
      ctx.lineWidth = 4;
      ctx.stroke();

      ctx.fillStyle = '#2d4760';
      ctx.font = '700 18px "IBM Plex Mono", monospace';
      ctx.fillText(st.k, sx + 22, sy + 48);

      ctx.fillStyle = '#152538';
      ctx.font = '400 40px "Lilita One", sans-serif';
      ctx.fillText(st.v, sx + 22, sy + 112);
    });

    ctx.textAlign = 'center';
    ctx.fillStyle = '#152538';
    ctx.font = '400 32px "Lilita One", sans-serif';
    ctx.fillText(`${playerLabel}  ·  ${handleText}`, W / 2, cardY + cardH - 110);

    ctx.fillStyle = '#1274b8';
    ctx.font = '700 22px "IBM Plex Mono", monospace';
    ctx.fillText('ashwinyardi.github.io/token-city', W / 2, cardY + cardH - 62);
    ctx.textAlign = 'left';
  }

  return canvas.toDataURL('image/png');
}

export function renderPassportPng(state: GameSaveState): string {
  const W = 1200;
  const H = 630;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  drawSeaBackground(ctx, W, H);

  const pad = 38;
  roundRect(ctx, pad + 10, pad + 10, W - pad * 2, H - pad * 2, 26);
  ctx.fillStyle = '#0d1e33';
  ctx.fill();

  roundRect(ctx, pad, pad, W - pad * 2, H - pad * 2, 26);
  ctx.fillStyle = '#fbf3dc';
  ctx.fill();
  ctx.strokeStyle = '#152538';
  ctx.lineWidth = 5;
  ctx.stroke();

  const unlockedCount = Object.keys(state.badges).length;
  const rank = getPlayerRank(unlockedCount);
  const name = state.profile.callsign || 'Island Captain';
  const handle = state.profile.handle
    ? `@${state.profile.handle.replace(/^@/, '')}`
    : 'Endless AI Journey';

  ctx.fillStyle = '#2d4760';
  ctx.font = '700 17px "IBM Plex Mono", monospace';
  ctx.fillText('TOKEN CITY 3D · CAPTAIN SEA CHART & BADGE CASE', pad + 44, pad + 62);

  ctx.fillStyle = '#152538';
  ctx.font = '400 48px "Lilita One", sans-serif';
  ctx.fillText(name, pad + 44, pad + 118);

  ctx.fillStyle = '#e2542b';
  ctx.font = '700 20px "IBM Plex Mono", monospace';
  ctx.fillText(
    `${rank.title.toUpperCase()}  ·  ${handle}  ·  ${state.profile.streakDays}D STREAK`,
    pad + 44,
    pad + 154
  );

  // Badge count box top right
  roundRect(ctx, W - pad - 244, pad + 52, 200, 88, 18);
  ctx.fillStyle = '#152538';
  ctx.fill();
  ctx.fillStyle = '#ffd24c';
  ctx.font = '700 13px "IBM Plex Mono", monospace';
  ctx.fillText('BADGES EARNED', W - pad - 220, pad + 84);
  ctx.fillStyle = '#fff9eb';
  ctx.font = '400 38px "Lilita One", sans-serif';
  ctx.fillText(`${unlockedCount} / 53+`, W - pad - 220, pad + 126);

  const slots = [
    ...EPISODE_ORDER.map((id) => ({
      ep: EPISODES[id],
      badge: state.badges[id],
      comingSoon: false,
    })),
    { ep: null, badge: undefined, comingSoon: true, label: 'Level 1 · Attention Spire' },
    { ep: null, badge: undefined, comingSoon: true, label: 'Level 5 · Train an LLM' },
  ];

  slots.forEach((slot, i) => {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const sw = 336;
    const sh = 148;
    const sx = pad + 44 + col * (sw + 18);
    const sy = pad + 190 + row * (sh + 18);

    roundRect(ctx, sx, sy, sw, sh, 18);
    if (slot.badge && slot.ep) {
      ctx.fillStyle = slot.ep.accentSoft;
      ctx.fill();
      ctx.strokeStyle = '#152538';
      ctx.lineWidth = 3;
      ctx.stroke();

      ctx.font = '46px sans-serif';
      ctx.fillText(slot.ep.badgeGlyph, sx + 22, sy + 72);

      ctx.fillStyle = '#152538';
      ctx.font = '400 24px "Lilita One", sans-serif';
      ctx.fillText(slot.ep.badgeName, sx + 88, sy + 52);

      ctx.fillStyle = slot.ep.accentHex;
      ctx.font = '700 14px "IBM Plex Mono", monospace';
      ctx.fillText(`${slot.badge.rarity.toUpperCase()} · ${slot.badge.streetTitle}`, sx + 88, sy + 80);

      ctx.fillStyle = '#2d4760';
      ctx.font = '700 14px "Nunito", sans-serif';
      ctx.fillText(`${slot.ep.districtName} (${slot.badge.bestTimeSec.toFixed(1)}s)`, sx + 88, sy + 114);
    } else if (slot.ep) {
      ctx.fillStyle = '#f2e6c9';
      ctx.fill();
      ctx.strokeStyle = 'rgba(21, 37, 56, 0.35)';
      ctx.setLineDash([6, 6]);
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = '#4c6278';
      ctx.font = '700 14px "IBM Plex Mono", monospace';
      ctx.fillText(`EPISODE 0${slot.ep.number} · LOCKED`, sx + 22, sy + 44);
      ctx.fillStyle = '#152538';
      ctx.font = '400 24px "Lilita One", sans-serif';
      ctx.fillText(slot.ep.badgeName, sx + 22, sy + 80);
      ctx.fillStyle = '#4c6278';
      ctx.font = '700 15px "Nunito", sans-serif';
      ctx.fillText(`Beat ${slot.ep.bossName}`, sx + 22, sy + 114);
    } else {
      ctx.fillStyle = '#ebdec0';
      ctx.fill();
      ctx.strokeStyle = 'rgba(21, 37, 56, 0.25)';
      ctx.setLineDash([5, 5]);
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = '#4c6278';
      ctx.font = '700 13px "IBM Plex Mono", monospace';
      ctx.fillText('ENDLESS HORIZON · COMING SOON', sx + 22, sy + 46);
      ctx.fillStyle = '#152538';
      ctx.font = '400 22px "Lilita One", sans-serif';
      ctx.fillText((slot as { label: string }).label, sx + 22, sy + 82);
      ctx.fillStyle = '#4c6278';
      ctx.font = '700 14px "Nunito", sans-serif';
      ctx.fillText('New islands drop as AI evolves ∞', sx + 22, sy + 114);
    }
  });

  ctx.fillStyle = '#1274b8';
  ctx.font = '700 16px "IBM Plex Mono", monospace';
  ctx.fillText('Play & collect badges free → ashwinyardi.github.io/token-city', pad + 44, H - pad - 24);

  return canvas.toDataURL('image/png');
}

export function triggerDownload(dataUrl: string, filename: string): void {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export function openXShareIntent(text: string): void {
  const url = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
  window.open(url, '_blank', 'noopener,noreferrer');
}
