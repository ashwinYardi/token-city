import React, { useState } from 'react';
import { Compass, Sparkles } from 'lucide-react';
import { AVATAR_ACCENTS } from '../data/episodes';

interface Props {
  onComplete: (callsign: string, handle: string, accent: string) => void;
}

export const OnboardingModal: React.FC<Props> = ({ onComplete }) => {
  const [callsign, setCallsign] = useState('');
  const [handle, setHandle] = useState('');
  const [accent, setAccent] = useState(AVATAR_ACCENTS[0].hex);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = callsign.trim() || 'City Rider';
    const cleanHandle = handle.trim().replace(/^@/, '');
    onComplete(cleanName, cleanHandle, accent);
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-shell onboarding-card staged-enter" role="dialog" aria-modal="true">
        <div className="modal-inner">
          <div className="onboarding-badge">
            <Compass size={16} />
            <span>WELCOME TO TOKEN CITY 3D</span>
          </div>

          <h1 className="onboarding-title">Your endless AI Passport starts here.</h1>
          <p className="onboarding-copy">
            Drive around a living 3D city, beat real AI bosses in 3 steps (<strong>Lesson → Agent Practical → 3D Game Test</strong>), unlock new city buildings, and collect shareable Badges as AI grows forever.
          </p>

          <form onSubmit={handleSubmit} className="onboarding-form">
            <div className="field-group">
              <label htmlFor="tc-callsign">Your name or callsign</label>
              <input
                id="tc-callsign"
                type="text"
                maxLength={28}
                placeholder="e.g. Ashwin, Nova, Dev01…"
                value={callsign}
                onChange={(e) => setCallsign(e.target.value)}
                autoFocus
              />
            </div>

            <div className="field-group">
              <label htmlFor="tc-handle">X / Instagram handle (optional — stamped on your Share Cards)</label>
              <input
                id="tc-handle"
                type="text"
                maxLength={28}
                placeholder="@yourhandle"
                value={handle}
                onChange={(e) => setHandle(e.target.value)}
              />
            </div>

            <div className="field-group">
              <label>Pick your scooter jacket color</label>
              <div className="accent-swatches">
                {AVATAR_ACCENTS.map((sw) => (
                  <button
                    key={sw.id}
                    type="button"
                    className={`swatch-btn ${accent === sw.hex ? 'selected' : ''}`}
                    style={{ '--swatch': sw.hex } as React.CSSProperties}
                    onClick={() => setAccent(sw.hex)}
                    title={sw.label}
                  >
                    <span className="swatch-dot" />
                    <span>{sw.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <button type="submit" className="btn-primary btn-lg full-width">
              <span>Enter Token City</span>
              <Sparkles size={18} />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
