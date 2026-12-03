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
  Bronze: { bg: '#f4e8dc', fg: '#7c4514', ring: '#c07a3e' },
  Silver: { bg: '#e8eff2', fg: '#2b4754', ring: '#7b99a8' },
  Gold: { bg: '#fbf1d7', fg: '#855000', ring: '#d3951b' },
  Prismatic: { bg: '#eae6f9', fg: '#4c2685', ring: '#7c4dff' },
};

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

  // Sunlit architectural background
  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, '#eef4f0');
  grad.addColorStop(0.55, '#e2ece6');
  grad.addColorStop(1, '#d3e3dc');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Subtle architectural grid lines
  ctx.strokeStyle = 'rgba(17, 28, 22, 0.045)';
  ctx.lineWidth = 1;
  const step = 48;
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

  // Main concentric card
  const pad = format === 'x' ? 42 : 56;
  const cardX = pad;
  const cardY = pad;
  const cardW = W - pad * 2;
  const cardH = H - pad * 2;

  ctx.save();
  ctx.shadowColor = 'rgba(17, 28, 22, 0.12)';
  ctx.shadowBlur = 38;
  ctx.shadowOffsetY = 16;
  roundRect(ctx, cardX, cardY, cardW, cardH, 32);
  ctx.fillStyle = '#f8fbf9';
  ctx.fill();
  ctx.restore();

  roundRect(ctx, cardX, cardY, cardW, cardH, 32);
  ctx.strokeStyle = 'rgba(17, 28, 22, 0.12)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Accent bar at top of card
  ctx.save();
  roundRect(ctx, cardX + 20, cardY + 20, cardW - 40, 10, 5);
  ctx.fillStyle = episode.accentHex;
  ctx.fill();
  ctx.restore();

  const rStyle = RARITY_STYLES[badge.rarity] || RARITY_STYLES.Gold;
  const unlockedCount = Object.keys(state.badges).length;
  const playerLabel = state.profile.callsign || 'City Builder';
  const handleText = state.profile.handle ? `@${state.profile.handle.replace(/^@/, '')}` : 'Token City Passport';

  if (format === 'x') {
    // Top eyebrow
    ctx.fillStyle = '#475c50';
    ctx.font = '600 18px "IBM Plex Mono", monospace';
    ctx.fillText(`TOKEN CITY 3D · EPISODE 0${episode.number} CLEARED`, cardX + 48, cardY + 78);

    // Rarity pill on top right
    roundRect(ctx, cardX + cardW - 246, cardY + 50, 198, 42, 21);
    ctx.fillStyle = rStyle.bg;
    ctx.fill();
    ctx.strokeStyle = rStyle.ring;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = rStyle.fg;
    ctx.font = '700 17px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${badge.rarity.toUpperCase()} TIER`, cardX + cardW - 147, cardY + 77);
    ctx.textAlign = 'left';

    // Left metallic badge medallion
    const cx = cardX + 185;
    const cy = cardY + 286;
    const rad = 118;

    const ringGrad = ctx.createLinearGradient(cx - rad, cy - rad, cx + rad, cy + rad);
    ringGrad.addColorStop(0, episode.accentHex);
    ringGrad.addColorStop(0.5, rStyle.ring);
    ringGrad.addColorStop(1, '#111c16');
    ctx.beginPath();
    ctx.arc(cx, cy, rad + 10, 0, Math.PI * 2);
    ctx.fillStyle = ringGrad;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fillStyle = '#f8fbf9';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(cx, cy, rad - 14, 0, Math.PI * 2);
    ctx.fillStyle = episode.accentSoft;
    ctx.fill();

    ctx.font = '74px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(episode.badgeGlyph, cx, cy + 25);

    ctx.fillStyle = '#111c16';
    ctx.font = '700 18px "Bricolage Grotesque", sans-serif';
    ctx.fillText(episode.badgeName.toUpperCase(), cx, cy + 166);
    ctx.textAlign = 'left';

    // Right column content
    const rx = cardX + 356;
    const rw = cardW - 404;

    ctx.fillStyle = episode.accentHex;
    ctx.font = '700 20px "IBM Plex Mono", monospace';
    ctx.fillText(`STREET TITLE · ${badge.streetTitle.toUpperCase()}`, rx, cardY + 148);

    ctx.fillStyle = '#111c16';
    ctx.font = '800 44px "Bricolage Grotesque", sans-serif';
    ctx.fillText(episode.districtName, rx, cardY + 206);

    ctx.fillStyle = '#2d3f35';
    ctx.font = '400 22px "Atkinson Hyperlegible", sans-serif';
    wrapText(ctx, `“${episode.shareInsight}”`, rx, cardY + 254, rw, 32);

    // 3 stat pills
    const stats = [
      { k: '3D TEST TIME', v: `${badge.bestTimeSec.toFixed(1)}s` },
      { k: 'PYTHON PROOF', v: badge.labVerified ? 'VERIFIED' : 'SIMULATED' },
      { k: 'BADGE CASE', v: `${unlockedCount} / 53+` },
    ];
    stats.forEach((st, idx) => {
      const sx = rx + idx * 238;
      const sy = cardY + 372;
      roundRect(ctx, sx, sy, 222, 82, 16);
      ctx.fillStyle = '#edf3ef';
      ctx.fill();
      ctx.strokeStyle = 'rgba(17, 28, 22, 0.08)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = '#4c6155';
      ctx.font = '600 13px "IBM Plex Mono", monospace';
      ctx.fillText(st.k, sx + 16, sy + 28);

      ctx.fillStyle = '#111c16';
      ctx.font = '700 24px "Bricolage Grotesque", sans-serif';
      ctx.fillText(st.v, sx + 16, sy + 62);
    });

    // Footer bar
    ctx.fillStyle = '#475c50';
    ctx.font = '600 18px "Atkinson Hyperlegible", sans-serif';
    ctx.fillText(`${playerLabel}  ·  ${handleText}  ·  ${episode.verifyProofLabel}`, cardX + 48, cardY + cardH - 34);
  } else {
    // 9:16 Instagram Story Layout
    ctx.textAlign = 'center';
    ctx.fillStyle = '#475c50';
    ctx.font = '600 24px "IBM Plex Mono", monospace';
    ctx.fillText(`TOKEN CITY 3D · EPISODE 0${episode.number} UNLOCKED`, W / 2, cardY + 110);

    roundRect(ctx, W / 2 - 150, cardY + 146, 300, 56, 28);
    ctx.fillStyle = rStyle.bg;
    ctx.fill();
    ctx.strokeStyle = rStyle.ring;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = rStyle.fg;
    ctx.font = '700 24px "IBM Plex Mono", monospace';
    ctx.fillText(`${badge.rarity.toUpperCase()} BADGE`, W / 2, cardY + 183);

    // Big medallion
    const cx = W / 2;
    const cy = cardY + 470;
    const rad = 190;
    const ringGrad = ctx.createLinearGradient(cx - rad, cy - rad, cx + rad, cy + rad);
    ringGrad.addColorStop(0, episode.accentHex);
    ringGrad.addColorStop(0.5, rStyle.ring);
    ringGrad.addColorStop(1, '#111c16');
    ctx.beginPath();
    ctx.arc(cx, cy, rad + 16, 0, Math.PI * 2);
    ctx.fillStyle = ringGrad;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fillStyle = '#f8fbf9';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(cx, cy, rad - 22, 0, Math.PI * 2);
    ctx.fillStyle = episode.accentSoft;
    ctx.fill();

    ctx.font = '126px sans-serif';
    ctx.fillText(episode.badgeGlyph, cx, cy + 44);

    ctx.fillStyle = episode.accentHex;
    ctx.font = '700 28px "IBM Plex Mono", monospace';
    ctx.fillText(badge.streetTitle.toUpperCase(), W / 2, cy + 266);

    ctx.fillStyle = '#111c16';
    ctx.font = '800 62px "Bricolage Grotesque", sans-serif';
    ctx.fillText(episode.badgeName, W / 2, cy + 340);

    ctx.fillStyle = '#3d5146';
    ctx.font = '600 28px "Atkinson Hyperlegible", sans-serif';
    ctx.fillText(`${episode.districtName} · Beat ${episode.bossName}`, W / 2, cy + 392);

    // Insight box
    roundRect(ctx, cardX + 56, cy + 448, cardW - 112, 310, 26);
    ctx.fillStyle = '#edf3ef';
    ctx.fill();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#475c50';
    ctx.font = '700 20px "IBM Plex Mono", monospace';
    ctx.fillText('WHAT I JUST MASTERED', cardX + 94, cy + 502);
    ctx.fillStyle = '#111c16';
    ctx.font = '400 32px "Atkinson Hyperlegible", sans-serif';
    wrapText(ctx, `“${episode.shareInsight}”`, cardX + 94, cy + 558, cardW - 188, 46);

    // Stats row
    const stats = [
      { k: '3D ARENA TIME', v: `${badge.bestTimeSec.toFixed(1)}s` },
      { k: 'LAB PROOF', v: badge.labVerified ? 'PYTHON ✓' : 'VERIFIED' },
      { k: 'PASSPORT', v: `${unlockedCount} / 53+` },
    ];
    stats.forEach((st, idx) => {
      const sw = (cardW - 112 - 36) / 3;
      const sx = cardX + 56 + idx * (sw + 18);
      const sy = cy + 796;
      roundRect(ctx, sx, sy, sw, 148, 22);
      ctx.fillStyle = '#f2f7f4';
      ctx.fill();
      ctx.strokeStyle = 'rgba(17, 28, 22, 0.1)';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#475c50';
      ctx.font = '600 18px "IBM Plex Mono", monospace';
      ctx.fillText(st.k, sx + 22, sy + 48);

      ctx.fillStyle = '#111c16';
      ctx.font = '800 38px "Bricolage Grotesque", sans-serif';
      ctx.fillText(st.v, sx + 22, sy + 110);
    });

    // Footer
    ctx.textAlign = 'center';
    ctx.fillStyle = '#111c16';
    ctx.font = '700 28px "Bricolage Grotesque", sans-serif';
    ctx.fillText(`${playerLabel}  ·  ${handleText}`, W / 2, cardY + cardH - 112);

    ctx.fillStyle = '#475c50';
    ctx.font = '500 22px "IBM Plex Mono", monospace';
    ctx.fillText('ashwinyardi.github.io/token-city', W / 2, cardY + cardH - 64);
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

  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, '#eef4f0');
  grad.addColorStop(1, '#d4e4dc');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  const pad = 38;
  ctx.save();
  ctx.shadowColor = 'rgba(17, 28, 22, 0.12)';
  ctx.shadowBlur = 32;
  ctx.shadowOffsetY = 12;
  roundRect(ctx, pad, pad, W - pad * 2, H - pad * 2, 30);
  ctx.fillStyle = '#f8fbf9';
  ctx.fill();
  ctx.restore();

  roundRect(ctx, pad, pad, W - pad * 2, H - pad * 2, 30);
  ctx.strokeStyle = 'rgba(17, 28, 22, 0.12)';
  ctx.lineWidth = 2;
  ctx.stroke();

  const unlockedCount = Object.keys(state.badges).length;
  const rank = getPlayerRank(unlockedCount);
  const name = state.profile.callsign || 'City Builder';
  const handle = state.profile.handle ? `@${state.profile.handle.replace(/^@/, '')}` : 'Endless AI Journey';

  ctx.fillStyle = '#4c6155';
  ctx.font = '600 17px "IBM Plex Mono", monospace';
  ctx.fillText('TOKEN CITY 3D · OFFICIAL AI PASSPORT & BADGE CASE', pad + 44, pad + 62);

  ctx.fillStyle = '#111c16';
  ctx.font = '800 44px "Bricolage Grotesque", sans-serif';
  ctx.fillText(name, pad + 44, pad + 118);

  ctx.fillStyle = '#b33d1e';
  ctx.font = '700 20px "IBM Plex Mono", monospace';
  ctx.fillText(`${rank.title.toUpperCase()}  ·  ${handle}  ·  ${state.profile.streakDays}D STREAK`, pad + 44, pad + 154);

  // Badge count pill top right
  roundRect(ctx, W - pad - 240, pad + 56, 196, 86, 20);
  ctx.fillStyle = '#111c16';
  ctx.fill();
  ctx.fillStyle = '#d3e3dc';
  ctx.font = '600 13px "IBM Plex Mono", monospace';
  ctx.fillText('BADGES EARNED', W - pad - 216, pad + 88);
  ctx.fillStyle = '#f8fbf9';
  ctx.font = '800 34px "Bricolage Grotesque", sans-serif';
  ctx.fillText(`${unlockedCount} / 53+`, W - pad - 216, pad + 126);

  // 4 live badge slots + 2 endless coming-soon slots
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

    roundRect(ctx, sx, sy, sw, sh, 20);
    if (slot.badge && slot.ep) {
      ctx.fillStyle = slot.ep.accentSoft;
      ctx.fill();
      ctx.strokeStyle = slot.ep.accentHex;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.font = '46px sans-serif';
      ctx.fillText(slot.ep.badgeGlyph, sx + 22, sy + 72);

      ctx.fillStyle = '#111c16';
      ctx.font = '800 22px "Bricolage Grotesque", sans-serif';
      ctx.fillText(slot.ep.badgeName, sx + 88, sy + 52);

      ctx.fillStyle = slot.ep.accentHex;
      ctx.font = '700 14px "IBM Plex Mono", monospace';
      ctx.fillText(`${slot.badge.rarity.toUpperCase()} · ${slot.badge.streetTitle}`, sx + 88, sy + 80);

      ctx.fillStyle = '#33463c';
      ctx.font = '500 14px "Atkinson Hyperlegible", sans-serif';
      ctx.fillText(`${slot.ep.districtName} (${slot.badge.bestTimeSec.toFixed(1)}s)`, sx + 88, sy + 114);
    } else if (slot.ep) {
      ctx.fillStyle = '#edf3ef';
      ctx.fill();
      ctx.strokeStyle = 'rgba(17, 28, 22, 0.12)';
      ctx.setLineDash([6, 6]);
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = '#5c7064';
      ctx.font = '700 14px "IBM Plex Mono", monospace';
      ctx.fillText(`EPISODE 0${slot.ep.number} · LOCKED`, sx + 22, sy + 44);
      ctx.fillStyle = '#25362d';
      ctx.font = '700 22px "Bricolage Grotesque", sans-serif';
      ctx.fillText(slot.ep.badgeName, sx + 22, sy + 80);
      ctx.fillStyle = '#5c7064';
      ctx.font = '400 15px "Atkinson Hyperlegible", sans-serif';
      ctx.fillText(`Beat ${slot.ep.bossName}`, sx + 22, sy + 114);
    } else {
      ctx.fillStyle = '#e7efea';
      ctx.fill();
      ctx.strokeStyle = 'rgba(17, 28, 22, 0.1)';
      ctx.setLineDash([5, 5]);
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = '#5c7064';
      ctx.font = '700 13px "IBM Plex Mono", monospace';
      ctx.fillText('ENDLESS HORIZON · COMING SOON', sx + 22, sy + 46);
      ctx.fillStyle = '#25362d';
      ctx.font = '700 21px "Bricolage Grotesque", sans-serif';
      ctx.fillText((slot as { label: string }).label, sx + 22, sy + 82);
      ctx.fillStyle = '#5c7064';
      ctx.font = '400 14px "Atkinson Hyperlegible", sans-serif';
      ctx.fillText('New districts drop as AI evolves ∞', sx + 22, sy + 114);
    }
  });

  ctx.fillStyle = '#475c50';
  ctx.font = '600 16px "IBM Plex Mono", monospace';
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
