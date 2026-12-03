import React, { useState } from 'react';
import {
  BookOpen,
  Bot,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Code2,
  Copy,
  Download,
  Gamepad2,
  Lock,
  Play,
  Share2,
  ArrowRight,
  Terminal,
  X,
} from 'lucide-react';
import { LESSONS_DATA } from '../data/generated';
import type { BadgeRecord, EpisodeConfig, EpisodeProgress, MissionStep } from '../types/game';
import { sfx } from '../utils/sound';
import { InteractiveToy } from './InteractiveToys';

interface Props {
  episode: EpisodeConfig;
  progress: EpisodeProgress;
  badge?: BadgeRecord;
  onClose: () => void;
  onCompleteLesson: () => void;
  onCompletePractical: () => void;
  onLaunchArena: () => void;
  onOpenAchievement: () => void;
}

function renderSimpleMarkdown(md: string): React.ReactNode {
  const blocks = md.trim().split(/\n\s*\n/);
  return blocks.map((block, idx) => {
    const trimmed = block.trim();
    if (trimmed.startsWith('### ')) {
      return <h5 key={idx}>{trimmed.slice(4)}</h5>;
    }
    if (trimmed.startsWith('## ')) {
      return <h4 key={idx}>{trimmed.slice(3)}</h4>;
    }
    const lines = trimmed.split('\n');
    if (lines.every((l) => l.trim().startsWith('- '))) {
      return (
        <ul key={idx}>
          {lines.map((l, li) => (
            <li key={li}>{formatInline(l.trim().slice(2))}</li>
          ))}
        </ul>
      );
    }
    return <p key={idx}>{formatInline(lines.join(' '))}</p>;
  });
}

function formatInline(text: string): React.ReactNode {
  const parts = text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
  return parts.map((p, i) => {
    if (p.startsWith('`') && p.endsWith('`')) {
      return <code key={i}>{p.slice(1, -1)}</code>;
    }
    if (p.startsWith('**') && p.endsWith('**')) {
      return <strong key={i}>{p.slice(2, -2)}</strong>;
    }
    return <React.Fragment key={i}>{p}</React.Fragment>;
  });
}

export const EpisodeModal: React.FC<Props> = ({
  episode,
  progress,
  badge,
  onClose,
  onCompleteLesson,
  onCompletePractical,
  onLaunchArena,
  onOpenAchievement,
}) => {
  // Strict sequential unlock inside an episode (if badge already won, all 3 stay open for replay)
  const step2Unlocked = progress.lessonDone || Boolean(badge);
  const step3Unlocked = (progress.lessonDone && progress.practicalDone) || Boolean(badge);

  const initialTab: MissionStep = !step2Unlocked ? 1 : !step3Unlocked ? 2 : 3;

  const [tab, setTab] = useState<MissionStep>(initialTab);
  const [stepHint, setStepHint] = useState<string | null>(null);
  const [deepOpen, setDeepOpen] = useState(false);
  const [codeWalkOpen, setCodeWalkOpen] = useState(false);
  const [jargonOpen, setJargonOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [verifyInput, setVerifyInput] = useState('');
  const [verifyError, setVerifyError] = useState('');
  const [showRefOutput, setShowRefOutput] = useState(false);
  const [showFullCode, setShowFullCode] = useState(false);

  const lesson = LESSONS_DATA[episode.id];

  const handleSelectTab = (target: MissionStep) => {
    if (target === 2 && !step2Unlocked) {
      sfx.locked();
      setStepHint('Finish Mission 1 (click “Got the Trick — Unlock Mission 2” below) first!');
      return;
    }
    if (target === 3 && !step3Unlocked) {
      sfx.locked();
      setStepHint('Run & verify the Python Lab in Mission 2 first to forge your tool and unlock the 3D Test!');
      return;
    }
    setStepHint(null);
    sfx.click();
    setTab(target);
  };

  const copyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      sfx.click();
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore
    }
  };

  const handleVerifySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = verifyInput.trim().toLowerCase().replace(/\s+/g, '');
    const ok = episode.verifyAccepted.some(
      (ans) => ans.toLowerCase().replace(/\s+/g, '') === cleaned
    );
    if (ok) {
      setVerifyError('');
      setStepHint(null);
      sfx.good();
      onCompletePractical();
      setTab(3);
    } else {
      sfx.warn();
      setVerifyError(`Not quite! ${episode.verifyHint}`);
    }
  };

  return (
    <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div
        className="modal-shell episode-modal staged-enter"
        style={{ '--ep-accent': episode.accentHex, '--ep-soft': episode.accentSoft } as React.CSSProperties}
        role="dialog"
        aria-modal="true"
      >
        <div className="modal-inner episode-inner">
          {/* Header */}
          <div className="episode-header">
            <div>
              <div className="sheet-kicker">
                <span className="mono-num">Episode {String(episode.number).padStart(2, '0')}</span>
                <span aria-hidden="true">·</span>
                <span>{episode.districtName}</span>
              </div>
              <h2 className="sheet-title">{episode.bossName}</h2>
              <p className="boss-role-sub">{episode.bossRole}</p>
              <p className="episode-hook">{episode.storyHook}</p>
            </div>
            <button type="button" className="icon-close-btn" onClick={onClose} aria-label="Close">
              <X size={18} />
            </button>
          </div>

          {/* 3-Mission Sequential Stepper Bar */}
          <div className="mission-stepper" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 1}
              className={`step-tab ${tab === 1 ? 'active' : ''} ${progress.lessonDone ? 'done' : ''}`}
              onClick={() => handleSelectTab(1)}
            >
              <span className="step-num mono-num">{progress.lessonDone ? '✓' : '1'}</span>
              <span className="step-meta">
                <strong>Lesson</strong>
                <small>Learn the idea</small>
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={tab === 2}
              className={`step-tab ${tab === 2 ? 'active' : ''} ${progress.practicalDone ? 'done' : ''} ${!step2Unlocked ? 'locked-step' : ''}`}
              onClick={() => handleSelectTab(2)}
            >
              <span className="step-num mono-num">
                {progress.practicalDone ? '✓' : !step2Unlocked ? <Lock size={13} /> : '2'}
              </span>
              <span className="step-meta">
                <strong>Practical</strong>
                <small>{step2Unlocked ? 'Build it with your agent' : 'Finish the lesson first'}</small>
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={tab === 3}
              className={`step-tab ${tab === 3 ? 'active' : ''} ${progress.testDone ? 'done' : ''} ${!step3Unlocked ? 'locked-step' : ''}`}
              onClick={() => handleSelectTab(3)}
            >
              <span className="step-num mono-num">
                {progress.testDone ? '★' : !step3Unlocked ? <Lock size={13} /> : '3'}
              </span>
              <span className="step-meta">
                <strong>3D test</strong>
                <small>{step3Unlocked ? `Win ${episode.badgeName}` : 'Finish the practical first'}</small>
              </span>
            </button>
          </div>

          {stepHint && (
            <div className="step-lock-banner" role="alert">
              <Lock size={15} />
              <span>{stepHint}</span>
            </div>
          )}

          {/* Body Content */}
          <div className="episode-body">
            {/* ===== MISSION 1: LESSON ===== */}
            {tab === 1 && (
              <div className="mission-pane">
                <div className="story-callout">
                  <div className="story-callout-top">
                    <BookOpen size={16} />
                    <strong>Mission 1 · {episode.lessonTitle}</strong>
                  </div>
                  <p>{episode.lessonStory}</p>
                </div>

                <div className="one-line-rule">
                  <span className="eyebrow">The whole idea in one line</span>
                  <p>{lesson.one_line}</p>
                </div>

                <InteractiveToy episodeId={episode.id} />

                <div className="depth-stack">
                  <div className="depth-card">
                    <button
                      type="button"
                      className="depth-toggle"
                      onClick={() => setDeepOpen((v) => !v)}
                    >
                      <span>
                        <strong>Deep field guide</strong> <small>{lesson.sections.length} chapters · how it really works, and the traps</small>
                      </span>
                      {deepOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                    </button>
                    {deepOpen && (
                      <div className="depth-content">
                        {lesson.hero_url && (
                          <figure className="lesson-hero-fig">
                            <img src={lesson.hero_url} alt={lesson.title} />
                            {lesson.hero_caption && <figcaption>{lesson.hero_caption}</figcaption>}
                          </figure>
                        )}
                        {lesson.sections.map((sec: any, idx: number) => (
                          <article key={idx} className="guide-section">
                            <span className="eyebrow">{sec.badge || `Part ${idx + 1}`}</span>
                            <h4>{sec.heading}</h4>
                            <div className="guide-prose">{renderSimpleMarkdown(sec.body_md)}</div>
                            {sec.expert_note && (
                              <div className="note-box expert">
                                <strong>Under the hood:</strong> {sec.expert_note}
                              </div>
                            )}
                            {sec.trap_note && (
                              <div className="note-box trap">
                                <strong>Real-world trap:</strong> {sec.trap_note}
                              </div>
                            )}
                          </article>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="depth-card">
                    <button
                      type="button"
                      className="depth-toggle"
                      onClick={() => setCodeWalkOpen((v) => !v)}
                    >
                      <span>
                        <strong>Code walkthrough</strong> <small>why each line exists</small>
                      </span>
                      {codeWalkOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                    </button>
                    {codeWalkOpen && (
                      <div className="depth-content">
                        {(lesson.code_walkthrough || []).map((cw: any, i: number) => (
                          <div key={i} className="walk-block">
                            <div className="walk-head">
                              <strong>
                                Step {cw.step}: {cw.title}
                              </strong>
                              <span className="mono-num">Lines {cw.lines}</span>
                            </div>
                            <pre className="code-pre">{cw.code_snippet}</pre>
                            <p>
                              <strong>Why it matters:</strong> {cw.why_it_matters}
                            </p>
                            <p className="muted-line">
                              <strong>If removed:</strong> {cw.what_if_removed}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="depth-card">
                    <button
                      type="button"
                      className="depth-toggle"
                      onClick={() => setJargonOpen((v) => !v)}
                    >
                      <span>
                        <strong>Word guide</strong> <small>{lesson.jargon_decoder?.length || 0} terms in simple English</small>
                      </span>
                      {jargonOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                    </button>
                    {jargonOpen && (
                      <div className="depth-content">
                        <div className="jargon-grid">
                          {(lesson.jargon_decoder || []).map((j: any, i: number) => (
                            <div key={i} className="jargon-item">
                              <strong>{j.term}</strong>
                              <p>{j.plain_words}</p>
                              <small>{j.why_you_care}</small>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                <div className="pane-footer">
                  <button
                    type="button"
                    className="btn-primary btn-lg"
                    onClick={() => {
                      sfx.good();
                      setStepHint(null);
                      onCompleteLesson();
                      setTab(2);
                    }}
                  >
                    <span>
                      {progress.lessonDone
                        ? 'Continue to the practical'
                        : 'I get it — on to the practical'}
                    </span>
                    <ArrowRight size={16} />
                  </button>
                </div>
              </div>
            )}

            {/* ===== MISSION 2: PRACTICAL WITH YOUR AGENT ===== */}
            {tab === 2 && (
              <div className="mission-pane">
                <div className="story-callout">
                  <div className="story-callout-top">
                    <Bot size={16} />
                    <strong>Mission 2 · {episode.practicalTitle}</strong>
                  </div>
                  <p>{episode.practicalStory}</p>
                </div>

                <div className="practical-block">
                  <div className="block-head">
                    <div>
                      <span className="eyebrow">Step A · Give this to your AI agent</span>
                      <h4>Agent prompt <span className="h-quiet">works in Claude Code, Cursor, Antigravity or OpenMausBot</span></h4>
                    </div>
                    <button
                      type="button"
                      className="btn-primary"
                      onClick={() => copyText('agent-prompt', episode.agentPrompt)}
                    >
                      {copiedId === 'agent-prompt' ? <Check size={15} /> : <Copy size={15} />}
                      <span>{copiedId === 'agent-prompt' ? 'Copied' : 'Copy prompt'}</span>
                    </button>
                  </div>
                  <pre className="prompt-pre">{episode.agentPrompt}</pre>
                </div>

                <div className="practical-block">
                  <div className="block-head">
                    <div>
                      <span className="eyebrow">Step B · Run the real Python lab (nothing to install)</span>
                      <h4>{lesson.lab.title}</h4>
                    </div>
                    <div className="btn-row">
                      <a
                        className="btn-secondary"
                        href={lesson.lab_download_url}
                        download={`${episode.id}-lab_main.py`}
                      >
                        <Download size={15} />
                        <span>Download lab_main.py</span>
                      </a>
                      <button
                        type="button"
                        className="btn-ghost"
                        onClick={() => copyText('lab-code', lesson.lab_code)}
                      >
                        {copiedId === 'lab-code' ? <Check size={15} /> : <Code2 size={15} />}
                        <span>{copiedId === 'lab-code' ? 'Copied' : 'Copy code'}</span>
                      </button>
                    </div>
                  </div>
                  <p className="muted-line">{lesson.lab.goal}</p>

                  <div className="btn-row" style={{ marginTop: '10px' }}>
                    <button
                      type="button"
                      className="chip-btn"
                      onClick={() => setShowFullCode((v) => !v)}
                    >
                      {showFullCode ? 'Hide the code' : 'Read the code'}
                    </button>
                    <button
                      type="button"
                      className="chip-btn"
                      onClick={() => setShowRefOutput((v) => !v)}
                    >
                      <Terminal size={13} />
                      <span>
                        {showRefOutput ? 'Hide expected output' : 'Show expected output'}
                      </span>
                    </button>
                  </div>

                  {showFullCode && <pre className="code-pre tall">{lesson.lab_code}</pre>}
                  {showRefOutput && <pre className="code-pre output-pre">{lesson.lab.real_output}</pre>}
                </div>

                <form className="verify-box" onSubmit={handleVerifySubmit}>
                  <span className="eyebrow">Step C · Type your result to unlock the 3D test</span>
                  <h4>{episode.verifyQuestion}</h4>
                  <div className="verify-input-row">
                    <input
                      type="text"
                      value={verifyInput}
                      onChange={(e) => setVerifyInput(e.target.value)}
                      placeholder={episode.verifyPlaceholder}
                    />
                    <button type="submit" className="btn-primary">
                      <CheckCircle2 size={16} />
                      <span>Check my answer</span>
                    </button>
                  </div>
                  {verifyError && <p className="verify-err">{verifyError}</p>}
                  {progress.practicalDone && (
                    <p className="verify-ok">
                      ✓ Correct. You forged <strong>{episode.toolName}</strong> ({episode.verifyProofLabel}).
                    </p>
                  )}
                </form>

                {Array.isArray(lesson.deep_assignments) && lesson.deep_assignments.length > 0 && (
                  <div className="practical-block">
                    <span className="eyebrow">Optional hard mode</span>
                    <h4>Go further with your agent</h4>
                    <div className="assign-grid">
                      {lesson.deep_assignments.map((asg: any, i: number) => (
                        <div key={i} className="assign-card">
                          <div className="assign-top">
                            <span className="tag-pill">{asg.level}</span>
                            <button
                              type="button"
                              className="chip-btn"
                              onClick={() => copyText(`asg-${i}`, asg.agent_prompt)}
                            >
                              {copiedId === `asg-${i}` ? 'Copied' : 'Copy prompt'}
                            </button>
                          </div>
                          <strong>{asg.title}</strong>
                          <p>{asg.goal}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ===== MISSION 3: PLAYABLE 3D TEST ===== */}
            {tab === 3 && (
              <div className="mission-pane">
                <div className="arena-brief-card">
                  <div className="arena-brief-top">
                    <span className="badge-preview-orb">{episode.badgeGlyph}</span>
                    <div>
                      <span className="eyebrow">Mission 3 · Playable 3D test</span>
                      <h3>{episode.testTitle}</h3>
                      <p className="muted-line">
                        Reward: {episode.badgeName}, and a new landmark lights up on the island
                      </p>
                    </div>
                  </div>

                  <p className="arena-goal-text">{episode.testGoal}</p>

                  <div className="tool-equip-bar">
                    <div className="tool-equip-item">
                      <span>Your tool</span>
                      <strong>{episode.toolName}</strong>
                      <small>{episode.toolDesc}</small>
                    </div>
                    <div className="tool-equip-item">
                      <span>Controls</span>
                      <strong className="mono-num">{episode.testControls}</strong>
                      <small>No mistakes and a fast run earn the Prismatic badge</small>
                    </div>
                  </div>

                  {badge && (
                    <div className="cleared-banner">
                      <div>
                        <strong>
                          Cleared · {badge.rarity} ({badge.streetTitle})
                        </strong>
                        <span className="mono-num">
                          Best time {badge.bestTimeSec.toFixed(1)}s · mistakes {badge.mistakes}
                        </span>
                      </div>
                      <button type="button" className="btn-secondary" onClick={onOpenAchievement}>
                        <Share2 size={15} />
                        <span>See and share badge</span>
                      </button>
                    </div>
                  )}

                  <div className="pane-footer">
                    <button
                      type="button"
                      className="btn-primary btn-lg"
                      onClick={() => {
                        sfx.click();
                        onLaunchArena();
                      }}
                    >
                      <Gamepad2 size={18} />
                      <span>
                        {badge ? 'Play again' : 'Start the 3D test'}
                      </span>
                      <Play size={15} className="play-tri" />
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
