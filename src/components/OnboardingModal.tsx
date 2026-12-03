import React, { useState } from 'react';
import { AVATAR_ACCENTS } from '../data/episodes';
import { sfx } from '../utils/sound';

interface Props {
  onComplete: (callsign: string, handle: string, accent: string) => void;
}

/**
 * Title screen. Sits on top of the live 3D island while the camera orbits it.
 * The logo is split into the two real o200k_base (GPT-4o) tokens of "Token City":
 * "Token" = 4421 and " City" = 5686 (verified with js-tiktoken) — a tiny teaser for Episode 02.
 */
export const OnboardingModal: React.FC<Props> = ({ onComplete }) => {
  const [callsign, setCallsign] = useState('');
  const [handle, setHandle] = useState('');
  const [accent, setAccent] = useState(AVATAR_ACCENTS[0].hex);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sfx.unlock();
    const cleanName = callsign.trim() || 'Captain';
    const cleanHandle = handle.trim().replace(/^@/, '');
    onComplete(cleanName, cleanHandle, accent);
  };

  return (
    <div className="title-screen" role="dialog" aria-modal="true" aria-labelledby="tc-title">
      <div className="title-scrim" aria-hidden="true" />

      <div className="title-column">
        <p className="title-kicker enter-1">Season 1 · An AI adventure that never ends</p>

        <h1 id="tc-title" className="title-logo enter-1" aria-label="Token City">
          <span className="logo-token" aria-hidden="true">
            <span className="logo-word">Token</span>
            <span className="logo-id mono-num">4421</span>
          </span>
          <span className="logo-token is-second" aria-hidden="true">
            <span className="logo-word">
              <span className="logo-space">␣</span>City
            </span>
            <span className="logo-id mono-num">5686</span>
          </span>
        </h1>

        <p className="title-lede enter-2">
          This is how GPT-4o reads our name: two tokens, and the space rides with “City”. By the end of
          the season you’ll know exactly why — and you’ll have built the proof yourself.
        </p>

        <form onSubmit={handleSubmit} className="title-form enter-3">
          <label className="title-field">
            <span className="title-field-label">What should the harbour call you?</span>
            <input
              id="tc-callsign"
              type="text"
              maxLength={28}
              placeholder="Your name"
              value={callsign}
              onChange={(e) => setCallsign(e.target.value)}
              autoFocus
              autoComplete="nickname"
            />
          </label>

          <label className="title-field is-quiet">
            <span className="title-field-label">
              X or Instagram handle <em>optional, printed on your share cards</em>
            </span>
            <input
              id="tc-handle"
              type="text"
              maxLength={28}
              placeholder="@handle"
              value={handle}
              onChange={(e) => setHandle(e.target.value)}
              autoComplete="off"
            />
          </label>

          <fieldset className="tunic-pick">
            <legend className="title-field-label">Tunic colour</legend>
            <div className="tunic-row" role="radiogroup">
              {AVATAR_ACCENTS.map((sw) => (
                <button
                  key={sw.id}
                  type="button"
                  role="radio"
                  aria-checked={accent === sw.hex}
                  aria-label={sw.label}
                  className={`tunic-dot ${accent === sw.hex ? 'selected' : ''}`}
                  style={{ '--swatch': sw.hex } as React.CSSProperties}
                  onClick={() => {
                    sfx.unlock();
                    sfx.click();
                    setAccent(sw.hex);
                  }}
                />
              ))}
              <span className="tunic-name">
                {AVATAR_ACCENTS.find((a) => a.hex === accent)?.label}
              </span>
            </div>
          </fieldset>

          <button type="submit" className="btn-sail">
            <span>Set sail</span>
            <kbd aria-hidden="true">↵</kbd>
          </button>
        </form>
      </div>

      <p className="title-foot enter-4">Sound on is better · Every lab is real Python · Free, forever growing</p>
    </div>
  );
};
