import React from 'react';
import { Music, Sliders, Volume2, VolumeX, Waves } from 'lucide-react';
import type { AudioSettings } from '../types/game';
import { sfx } from '../utils/sound';

interface Props {
  audio: AudioSettings;
  onChange: (next: AudioSettings) => void;
  onClose: () => void;
}

export const AudioMixer: React.FC<Props> = ({ audio, onChange, onClose }) => {
  const update = (patch: Partial<AudioSettings>) => {
    const next = { ...audio, ...patch };
    onChange(next);
  };

  return (
    <div className="audio-popover staged-enter" role="dialog" aria-label="Audio Volume Mixer">
      <div className="audio-pop-head">
        <span className="audio-pop-title">
          <Sliders size={15} /> SOUND MIXER
        </span>
        <button
          type="button"
          className={`mute-toggle-btn ${audio.muted ? 'is-muted' : ''}`}
          onClick={() => {
            update({ muted: !audio.muted });
          }}
        >
          {audio.muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
          <span>{audio.muted ? 'Muted' : 'Sound On'}</span>
        </button>
      </div>

      <div className="mixer-row">
        <div className="mixer-label">
          <Volume2 size={14} />
          <span>Master Volume</span>
          <strong className="mono-num">{Math.round(audio.master * 100)}%</strong>
        </div>
        <input
          type="range"
          min={0}
          max={1}
          step={0.02}
          value={audio.master}
          onChange={(e) => update({ master: Number(e.target.value), muted: false })}
        />
      </div>

      <div className="mixer-row">
        <div className="mixer-label">
          <Music size={14} />
          <span>Island Music &amp; Waves</span>
          <strong className="mono-num">{Math.round(audio.music * 100)}%</strong>
        </div>
        <input
          type="range"
          min={0}
          max={1}
          step={0.02}
          value={audio.music}
          onChange={(e) => update({ music: Number(e.target.value), muted: false })}
        />
      </div>

      <div className="mixer-row">
        <div className="mixer-label">
          <Waves size={14} />
          <span>Game SFX &amp; Chimes</span>
          <strong className="mono-num">{Math.round(audio.sfx * 100)}%</strong>
        </div>
        <input
          type="range"
          min={0}
          max={1}
          step={0.02}
          value={audio.sfx}
          onChange={(e) => update({ sfx: Number(e.target.value), muted: false })}
          onMouseUp={() => sfx.good()}
          onTouchEnd={() => sfx.good()}
        />
      </div>

      <div className="audio-pop-foot">
        <button
          type="button"
          className="chip-btn"
          onClick={() => {
            sfx.unlock();
            sfx.badgeFanfare();
          }}
        >
          Test Fanfare
        </button>
        <button type="button" className="chip-btn active" onClick={onClose}>
          Done
        </button>
      </div>
    </div>
  );
};
