import React, { useState } from 'react';
import { Check, Copy, Download, Share2, Sparkles, Trophy, X } from 'lucide-react';
import type { BadgeRecord, EpisodeConfig, GameSaveState } from '../types/game';
import { openXShareIntent, renderBadgeSharePng, triggerDownload } from '../utils/shareCard';

interface Props {
  episode: EpisodeConfig;
  badge: BadgeRecord;
  state: GameSaveState;
  onClose: () => void;
  onOpenPassport: () => void;
}

export const AchievementModal: React.FC<Props> = ({
  episode,
  badge,
  state,
  onClose,
  onOpenPassport,
}) => {
  const [copied, setCopied] = useState(false);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });
  const totalUnlocked = Object.keys(state.badges).length;

  const shareText = `Just unlocked the ${badge.rarity} “${episode.badgeName}” badge (${badge.streetTitle}) in Token City 3D! ${episode.badgeGlyph}\n\n${episode.shareInsight}\n\nCleared ${episode.testTitle} in ${badge.bestTimeSec.toFixed(1)}s · Passport: ${totalUnlocked}/53+ badges.\nPlay free: https://ashwinyardi.github.io/token-city/`;

  const handleDownload = (format: 'x' | 'ig') => {
    const png = renderBadgeSharePng(episode, badge, state, format);
    triggerDownload(png, `token-city-ep${episode.number}-${badge.rarity.toLowerCase()}-${format}.png`);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleCardMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ rx: -ny * 16, ry: nx * 18 });
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-shell achievement-modal staged-enter" role="dialog" aria-modal="true">
        <div className="modal-inner">
          <div className="modal-header-row">
            <span className="eyebrow">
              <Sparkles size={14} /> BADGE UNLOCKED · LIVING CITY UPGRADED
            </span>
            <button type="button" className="icon-close-btn" onClick={onClose} aria-label="Close">
              <X size={18} />
            </button>
          </div>

          <div className="achievement-hero">
            {/* Interactive 3D-tilt Metallic Medallion */}
            <div
              className={`badge-medallion rarity-${badge.rarity.toLowerCase()}`}
              style={{
                '--ep-accent': episode.accentHex,
                transform: `perspective(600px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
              } as React.CSSProperties}
              onMouseMove={handleCardMove}
              onMouseLeave={() => setTilt({ rx: 0, ry: 0 })}
            >
              <div className="medallion-ring">
                <div className="medallion-face">
                  <span className="medallion-glyph">{episode.badgeGlyph}</span>
                </div>
              </div>
              <span className="medallion-rarity mono-num">{badge.rarity.toUpperCase()} TIER</span>
            </div>

            <div className="achievement-details">
              <div className="street-title-chip mono-num">STREET TITLE · {badge.streetTitle}</div>
              <h2>{episode.badgeName}</h2>
              <p className="achievement-landmark">{episode.landmarkUnlockedText}</p>

              <div className="achievement-stats mono-num">
                <div className="mini-stat">
                  <span>3D Test Time</span>
                  <strong>{badge.bestTimeSec.toFixed(1)}s</strong>
                </div>
                <div className="mini-stat">
                  <span>Mistakes</span>
                  <strong>{badge.mistakes}</strong>
                </div>
                <div className="mini-stat">
                  <span>Badge Case</span>
                  <strong>{totalUnlocked} / 53+</strong>
                </div>
              </div>

              <div className="insight-quote">
                <strong>What you now truly know:</strong> {episode.shareInsight}
              </div>
            </div>
          </div>

          {/* Share Studio Strip */}
          <div className="share-studio-box">
            <div className="share-studio-label">
              <Share2 size={15} />
              <span>Share your achievement on X or Instagram</span>
            </div>
            <div className="share-actions-row">
              <button type="button" className="btn-primary" onClick={() => openXShareIntent(shareText)}>
                <Share2 size={15} />
                <span>Post to X</span>
              </button>
              <button type="button" className="btn-secondary" onClick={() => handleDownload('x')}>
                <Download size={15} />
                <span>X Card (PNG)</span>
              </button>
              <button type="button" className="btn-secondary" onClick={() => handleDownload('ig')}>
                <Download size={15} />
                <span>IG Story (9:16 PNG)</span>
              </button>
              <button type="button" className="btn-ghost" onClick={handleCopy}>
                {copied ? <Check size={15} /> : <Copy size={15} />}
                <span>{copied ? 'Copied!' : 'Copy Caption'}</span>
              </button>
            </div>
          </div>

          <div className="achievement-footer">
            <button type="button" className="btn-secondary" onClick={onOpenPassport}>
              <Trophy size={16} />
              <span>View My Badge Case</span>
            </button>
            <button type="button" className="btn-primary" onClick={onClose}>
              <span>See Upgraded City</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
