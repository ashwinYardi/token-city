import React, { useState } from 'react';
import { Compass, Sparkles } from 'lucide-react';
import { AVATAR_ACCENTS } from '../data/episodes';
import { sfx } from '../utils/sound';

interface Props {
  onComplete: (callsign: string, handle: string, accent: string) => void;
}

export const OnboardingModal: React.FC<Props> = ({ onComplete }) => {
  const [callsign, setCallsign] = useState('');
  const [handle, setHandle] = useState('');
  const [accent, setAccent] = useState(AVATAR_ACCENTS[0].hex);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sfx.unlock();
    const cleanName = callsign.trim() || 'Island Captain';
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

          <h1 className="onboarding-title">Set sail on your endless AI adventure.</h1>
          <p className="onboarding-copy">
            Ride across a sunlit 3D island, beat AI bosses in order (<strong>Lesson → Real Python Lab → 3D Game Test</strong>), unlock new island landmarks, and collect shareable Badges as AI grows forever.
          </p>

          <form onSubmit={handleSubmit} className="onboarding-form">
            <div className="field-group">
              <label htmlFor="tc-callsign">Your captain name</label>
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
              <label htmlFor="tc-handle">X / Instagram handle (optional — stamped on Share Cards)</label>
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
              <label>Pick your adventure tunic color</label>
              <div className="accent-swatches">
                {AVATAR_ACCENTS.map((sw) => (
                  <button
                    key={sw.id}
                    type="button"
                    className={`swatch-btn ${accent === sw.hex ? 'selected' : ''}`}
                    style={{ '--swatch': sw.hex } as React.CSSProperties}
                    onClick={() => {
                      sfx.unlock();
                      sfx.click();
                      setAccent(sw.hex);
                    }}
                    title={sw.label}
                  >
                    <span className="swatch-dot" />
                    <span>{sw.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <button type="submit" className="btn-primary btn-lg full-width">
              <span>Set Sail for Token City</span>
              <Sparkles size={18} />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
