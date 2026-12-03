import React, { useMemo, useState } from 'react';
import type { EpisodeId } from '../types/game';

const LLM_LOGITS: { token: string; logit: number }[] = [
  { token: 'crashed', logit: 3.2 },
  { token: 'responded', logit: 2.9 },
  { token: 'timed', logit: 2.4 },
  { token: 'melted', logit: 0.4 },
  { token: 'danced', logit: -1.5 },
];

function computeSoftmax(temp: number, topP: boolean) {
  const safeT = Math.max(0.05, temp);
  const scaled = LLM_LOGITS.map((item) => item.logit / safeT);
  const maxS = Math.max(...scaled);
  const exps = scaled.map((v) => Math.exp(v - maxS));
  const sum = exps.reduce((a, b) => a + b, 0);
  const raw = LLM_LOGITS.map((item, i) => ({
    token: item.token,
    logit: item.logit,
    prob: exps[i] / sum,
    kept: true,
  }));

  if (!topP) return raw;

  let cum = 0;
  let keptSum = 0;
  const filtered = raw.map((item) => {
    const keep = cum < 0.9;
    cum += item.prob;
    if (keep) keptSum += item.prob;
    return { ...item, kept: keep };
  });
  return filtered.map((item) => ({
    ...item,
    prob: item.kept ? item.prob / keptSum : 0,
  }));
}

const TOKEN_PRESETS = [
  {
    id: 'strawberry',
    label: '“strawberry”',
    text: 'strawberry',
    cl100k: [
      { piece: 'str', id: 496 },
      { piece: 'aw', id: 675 },
      { piece: 'berry', id: 15717 },
    ],
    o200kCount: 3,
    note: 'Two r’s are trapped inside token #15717 (“berry”). The model never sees individual letters!',
  },
  {
    id: 'space-strawberry',
    label: '“ strawberry” (leading space)',
    text: ' strawberry',
    cl100k: [{ piece: ' strawberry', id: 73700 }],
    o200kCount: 1,
    note: 'Inside a normal sentence, a leading space collapses the ENTIRE word into 1 single barcode (#73700)!',
  },
  {
    id: 'server',
    label: 'English baseline (29 chars)',
    text: 'The server responded in 12ms.',
    cl100k: [
      { piece: 'The', id: 791 },
      { piece: ' server', id: 3622 },
      { piece: ' responded', id: 16846 },
      { piece: ' in', id: 304 },
      { piece: ' ', id: 220 },
      { piece: '12', id: 717 },
      { piece: 'ms', id: 1026 },
      { piece: '.', id: 13 },
    ],
    o200kCount: 8,
    note: 'Baseline 1.0× English fertility (0.28 tokens/char) — 8 clean chunks.',
  },
  {
    id: 'hindi',
    label: 'Hindi: “नमस्ते दुनिया”',
    text: 'नमस्ते दुनिया',
    cl100k: Array.from({ length: 13 }, (_, i) => ({ piece: `b${i + 1}`, id: 10000 + i })),
    o200kCount: 5,
    note: 'cl100k_base shatters 13 Hindi chars into 13 raw byte pieces (3.6× tax)! Upgrading to o200k_base cuts it to 5 tokens (−61.5%).',
  },
  {
    id: 'emoji',
    label: 'Emojis: “🚀🔥🤖”',
    text: '🚀🔥🤖',
    cl100k: Array.from({ length: 9 }, (_, i) => ({ piece: `utf8_${i + 1}`, id: 9400 + i })),
    o200kCount: 5,
    note: '3 emojis become 9 raw UTF-8 byte tokens in cl100k_base (10.9× EN rate!) and drop to 5 tokens (−44.4%) in o200k_base.',
  },
];

const EMBEDDING_ITEMS = [
  { name: 'masala_chai', vec: [0.95, 0.9, 0.72, 0.02], sim: 1.0, angle: 0.0, tag: 'Anchor' },
  { name: 'filter_coffee', vec: [0.94, 0.92, 0.55, 0.02], sim: 0.9858, angle: 9.7, tag: 'Closest match' },
  { name: 'iced_chai', vec: [0.95, 0.05, 0.72, 0.02], sim: 0.8234, angle: 34.6, tag: 'Antonym Trap!' },
  { name: 'samosa', vec: [0.45, 0.8, 0.85, 0.02], sim: 0.8216, angle: 34.8, tag: 'Snack cluster' },
  { name: 'mango_lassi', vec: [0.92, 0.05, 0.95, 0.02], sim: 0.8091, angle: 36.0, tag: 'Cold drink' },
  { name: 'postgres_db', vec: [0.02, 0.02, 0.02, 0.98], sim: 0.0445, angle: 87.4, tag: 'Unrelated' },
  { name: 'kubernetes', vec: [0.01, 0.02, 0.01, 0.99], sim: 0.0322, angle: 88.2, tag: 'Unrelated' },
];

const CONTEXT_TURNS = [
  { id: 1, words: 8, text: 'Turn 1: My secret locker code is 7492.' },
  { id: 2, words: 9, text: 'Turn 2: Let us discuss the cafeteria menu for Monday.' },
  { id: 3, words: 11, text: 'Turn 3: The cafeteria serves masala dosa and filter coffee.' },
  { id: 4, words: 11, text: 'Turn 4: On Tuesday the library hosts a robotics club demo.' },
  { id: 5, words: 11, text: 'Turn 5: What was my secret locker code from Turn 1?' },
];

export const InteractiveToy: React.FC<{ episodeId: EpisodeId }> = ({ episodeId }) => {
  const [temp, setTemp] = useState(1.0);
  const [topP, setTopP] = useState(false);
  const [presetId, setPresetId] = useState('strawberry');
  const [selectedWord, setSelectedWord] = useState('filter_coffee');
  const [turnCount, setTurnCount] = useState(5);

  const probs = useMemo(() => computeSoftmax(temp, topP), [temp, topP]);
  const preset = TOKEN_PRESETS.find((p) => p.id === presetId) || TOKEN_PRESETS[0];
  const embItem = EMBEDDING_ITEMS.find((e) => e.name === selectedWord) || EMBEDDING_ITEMS[1];

  if (episodeId === 'l0-what-is-an-llm') {
    return (
      <div className="toy-card">
        <div className="toy-head">
          <div>
            <span className="eyebrow">LIVE TOY · RAJAN’S DICE MACHINE</span>
            <h4>Prompt: “The server ___”</h4>
          </div>
          <label className="toy-toggle">
            <input type="checkbox" checked={topP} onChange={(e) => setTopP(e.target.checked)} />
            <span>Top-P (0.90)</span>
          </label>
        </div>

        <div className="toy-slider-row">
          <div className="toy-slider-labels">
            <span>Temperature</span>
            <strong className="mono-num">{temp.toFixed(2)}</strong>
          </div>
          <input
            type="range"
            min={0.2}
            max={1.8}
            step={0.1}
            value={temp}
            onChange={(e) => setTemp(Number(e.target.value))}
          />
          <div className="toy-presets">
            {[0.2, 1.0, 1.8].map((v) => (
              <button
                key={v}
                type="button"
                className={`chip-btn ${Math.abs(temp - v) < 0.05 ? 'active' : ''}`}
                onClick={() => setTemp(v)}
              >
                T = {v.toFixed(1)}
              </button>
            ))}
          </div>
        </div>

        <div className="toy-bars">
          {probs.map((row) => (
            <div key={row.token} className={`toy-bar-row ${!row.kept ? 'chopped' : ''}`}>
              <span className="toy-token mono-num">{row.token}</span>
              <div className="toy-bar-track">
                <div
                  className="toy-bar-fill"
                  style={{ width: `${Math.max(1, row.prob * 100)}%` }}
                />
              </div>
              <span className="toy-pct mono-num">
                {row.kept ? `${(row.prob * 100).toFixed(1)}%` : 'CUT'}
              </span>
            </div>
          ))}
        </div>
        <p className="toy-caption">
          Try <strong>T = 0.2</strong> (crashed jumps to <strong>80.6%</strong>) vs{' '}
          <strong>T = 1.8 + Top-P 0.90</strong> (chops off weird tail word “danced”). Exact numbers match{' '}
          <code>lab_main.py</code>.
        </p>
      </div>
    );
  }

  if (episodeId === 'l0-tokens') {
    return (
      <div className="toy-card">
        <div className="toy-head">
          <div>
            <span className="eyebrow">LIVE TOY · MAYA’S CRATE CHOPPER</span>
            <h4>Verified cl100k_base vs o200k_base Splits</h4>
          </div>
          <span className="toy-stat mono-num">
            cl100k: {preset.cl100k.length} · o200k: {preset.o200kCount}
          </span>
        </div>

        <div className="toy-presets">
          {TOKEN_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              className={`chip-btn ${presetId === p.id ? 'active' : ''}`}
              onClick={() => setPresetId(p.id)}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="token-chips">
          {preset.cl100k.map((tk, i) => (
            <div key={`${tk.id}-${i}`} className="token-chip">
              <span className="token-piece">{tk.piece}</span>
              <span className="token-id mono-num">#{tk.id}</span>
            </div>
          ))}
        </div>
        <p className="toy-caption">{preset.note}</p>
      </div>
    );
  }

  if (episodeId === 'l0-embeddings') {
    return (
      <div className="toy-card">
        <div className="toy-head">
          <div>
            <span className="eyebrow">LIVE TOY · KABIR’S MEANING MAP</span>
            <h4>Distance from Anchor: “masala_chai”</h4>
          </div>
          <span className="toy-stat mono-num">
            cos = {embItem.sim.toFixed(4)} ({embItem.angle.toFixed(1)}°)
          </span>
        </div>

        <div className="toy-presets">
          {EMBEDDING_ITEMS.filter((e) => e.name !== 'masala_chai').map((e) => (
            <button
              key={e.name}
              type="button"
              className={`chip-btn ${selectedWord === e.name ? 'active' : ''}`}
              onClick={() => setSelectedWord(e.name)}
            >
              {e.name}
            </button>
          ))}
        </div>

        <div className="vector-box">
          <div className="vector-row">
            <span>Selected: <strong>{embItem.name}</strong></span>
            <span className={`tag-pill ${embItem.tag.includes('Trap') ? 'warn' : 'good'}`}>
              {embItem.tag}
            </span>
          </div>
          <div className="vector-axes mono-num">
            <span>drink: {embItem.vec[0]}</span>
            <span>hot: {embItem.vec[1]}</span>
            <span>spiced: {embItem.vec[2]}</span>
            <span>tech: {embItem.vec[3]}</span>
          </div>
        </div>
        <p className="toy-caption">
          Notice <strong>iced_chai</strong> scores <strong>0.8234</strong> even though it’s COLD — because it shares drink + spice axes. That’s the famous <strong>Antonym Trap</strong>!
        </p>
      </div>
    );
  }

  // Context Window Toy
  const activeSlice = CONTEXT_TURNS.slice(0, turnCount);
  const kept: typeof CONTEXT_TURNS = [];
  let wordsUsed = 0;
  for (let i = activeSlice.length - 1; i >= 0; i--) {
    if (wordsUsed + activeSlice[i].words <= 24) {
      kept.unshift(activeSlice[i]);
      wordsUsed += activeSlice[i].words;
    } else {
      break;
    }
  }
  const keptIds = new Set(kept.map((t) => t.id));
  const sees7492 = keptIds.has(1);

  return (
    <div className="toy-card">
      <div className="toy-head">
        <div>
          <span className="eyebrow">LIVE TOY · MEERA’S 24-WORD CONTEXT TRAY</span>
          <h4>Can the AI still see Locker Code “7492”?</h4>
        </div>
        <span className={`tag-pill ${sees7492 ? 'good' : 'warn'}`}>
          {sees7492 ? '7492 VISIBLE ✓' : '7492 DROPPED!'}
        </span>
      </div>

      <div className="toy-slider-row">
        <div className="toy-slider-labels">
          <span>Conversation Turn</span>
          <strong className="mono-num">
            Turn {turnCount} / 5 · Tray: {wordsUsed} / 24 words
          </strong>
        </div>
        <input
          type="range"
          min={1}
          max={5}
          step={1}
          value={turnCount}
          onChange={(e) => setTurnCount(Number(e.target.value))}
        />
      </div>

      <div className="tray-list">
        {activeSlice.map((t) => {
          const onTray = keptIds.has(t.id);
          return (
            <div key={t.id} className={`tray-item ${onTray ? 'kept' : 'evicted'}`}>
              <span>{t.text}</span>
              <span className="mono-num">{onTray ? `${t.words}w · ON TRAY` : 'DROPPED'}</span>
            </div>
          );
        })}
      </div>
      <p className="toy-caption">
        Slide to Turn 5: Turns 1–3 fall right off the 24-word budget. Meanwhile, Prefix KV Caching cuts a 10-turn chat from <strong>19,000</strong> to <strong>3,610</strong> effective tokens (<strong>81.0% cheaper</strong>).
      </p>
    </div>
  );
};
