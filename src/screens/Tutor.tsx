import { useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '../components/Icon';
import { SpeakButton } from '../components/SpeakButton';
import { formatShortDate, todayStr, toDateStr } from '../lib/date';
import { micSupported, type Recording, useRecorder } from '../lib/recorder';
import { goBack, navigate } from '../lib/router';
import { actions, useApp } from '../lib/store';
import {
  type Correction, type FocusResult, type PronIssue, type TutorSession, type TutorTurn,
  SCENARIOS, SEVERITY_LABEL, TYPE_LABEL, TutorError,
  checkPronunciation, createSession, deleteSession, getAi, saveSession, scenarioById, sendTurn, summarize, uid, useAi, useSessions,
} from '../lib/tutor';
import { speak, stopSpeaking, useStopSpeakingOnUnmount } from '../lib/tts';
import { WORDS, getWord } from '../lib/words';

/* ======================= Yardımcılar ======================= */

const fmtSec = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')}`;

function findBankWord(text: string) {
  const t = text.toLowerCase().trim();
  if (!t) return undefined;
  return getWord(t.replace(/\s+/g, '-')) ?? WORDS.find((w) => w.word.toLowerCase() === t);
}

/* ======================= Giriş ekranı (/talk) ======================= */

export function TutorHome() {
  const ai = useAi();
  const app = useApp();
  const sessions = useSessions();
  const today = todayStr();
  const todayWords = useMemo(
    () => (app.daily?.date === today ? app.daily.wordIds : []).map(getWord).filter((w) => !!w).map((w) => w!.word),
    [app.daily, today],
  );
  const [scenario, setScenario] = useState('free');
  const [useWords, setUseWords] = useState(false);
  const hasKey = !!ai.apiKey.trim();

  const start = () => {
    const words = scenario === 'words' || useWords ? todayWords : [];
    const s = createSession(scenario, words);
    navigate(`/talk/s/${s.id}`);
  };

  return (
    <div className="screen fade-in">
      <header className="page-head">
        <p className="eyebrow">Yapay zeka konuşma partneri</p>
        <h1 className="display">Konuş</h1>
      </header>

      {!hasKey ? (
        <NoKey />
      ) : (
        <>
          <p className="muted">
            İngilizce konuş; partnerin sana cevap versin. Her cümlenden sonra dil bilgisi, kelime seçimi ve telaffuz
            hatalarını Türkçe açıklamalarla gösterir.
          </p>

          <section className="section">
            <h2 className="section-title">Bir senaryo seç</h2>
            <div className="scenario-grid" role="radiogroup" aria-label="Senaryo">
              {SCENARIOS.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  role="radio"
                  aria-checked={scenario === s.id}
                  className={`scenario ${scenario === s.id ? 'is-on' : ''}`}
                  onClick={() => setScenario(s.id)}
                  disabled={s.id === 'words' && todayWords.length === 0}
                >
                  <span className="scenario-t">{s.title}</span>
                  <span className="scenario-d">{s.desc}</span>
                </button>
              ))}
            </div>
          </section>

          {scenario !== 'words' && todayWords.length > 0 && (
            <label className="toggle-row">
              <span>
                <span className="field-label">Bugünün kelimelerini kullan</span>
                <span className="help">Partner, sohbeti bu kelimeleri kullanman için yönlendirir.</span>
              </span>
              <input type="checkbox" className="switch" checked={useWords} onChange={(e) => setUseWords(e.target.checked)} />
            </label>
          )}
          {(scenario === 'words' || useWords) && todayWords.length > 0 && (
            <div className="word-chips" lang="en">
              {todayWords.map((w) => (
                <span key={w} className="chip-static">{w}</span>
              ))}
            </div>
          )}

          <button type="button" className="btn btn-primary btn-lg btn-block" onClick={start}>
            <Icon name="mic" size={20} /> Konuşmaya başla
          </button>

          <p className="disclaimer">
            Model: {ai.model} · {ai.style === 'instant' ? 'Hatalar anında gösterilir' : 'Hatalar sohbet sonunda özetlenir'} ·{' '}
            <button type="button" className="link-btn" onClick={() => navigate('/settings')}>değiştir</button>
          </p>
        </>
      )}

      {sessions.length > 0 && (
        <section className="section">
          <div className="section-head">
            <h2 className="section-title">Geçmiş sohbetler</h2>
            <span className="muted small">son {sessions.length}</span>
          </div>
          <ul className="word-list">
            {sessions.map((s) => {
              const sum = summarize(s);
              const n = sum.corrections.length + sum.pronunciation.length;
              return (
                <li key={s.id}>
                  <button type="button" className="row-link" onClick={() => navigate(`/talk/s/${s.id}`)}>
                    <span className="row-main">
                      <span className="row-word">{scenarioById(s.scenarioId).title}</span>
                      <span className="row-sub">
                        {formatShortDate(toDateStr(new Date(s.startedAt)))} · {sum.userTurns} cevap
                        {n ? ` · ${n} not` : ''}
                        {!s.endedAt ? ' · devam ediyor' : ''}
                      </span>
                    </span>
                    <Icon name="chevronRight" size={18} className="row-chev" />
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}

function NoKey() {
  return (
    <div className="nokey">
      <div className="nokey-mark"><Icon name="chat" size={30} /></div>
      <h2 className="serif-lg">Seninle İngilizce konuşan bir partner</h2>
      <ul className="nokey-list">
        <li><Icon name="mic" size={18} /> Mikrofona konuşursun, o da sana İngilizce cevap verir ve soru sorar.</li>
        <li><Icon name="check" size={18} /> Dil bilgisi ve kelime hatalarını Türkçe açıklamasıyla gösterir.</li>
        <li><Icon name="ear" size={18} /> Yanlış telaffuz ettiğin kelimeleri işaretler, doğrusunu dinletir, tekrar denetir.</li>
        <li><Icon name="spark" size={18} /> İş görüşmesi, kafe, seyahat gibi senaryolar ve bugünün kelimeleri.</li>
      </ul>
      <div className="notice">
        <Icon name="key" size={18} />
        <span>
          Bunun için Google'ın <strong>ücretsiz</strong> Gemini API anahtarı gerekiyor. Kredi kartı istemez, 2 dakikada
          alınır. Anahtar yalnızca bu telefonda saklanır.
        </span>
      </div>
      <button type="button" className="btn btn-primary btn-block" onClick={() => navigate('/settings/ai')}>
        <Icon name="key" size={18} /> Ücretsiz anahtarı ekle
      </button>
    </div>
  );
}

/* ======================= Sohbet ekranı (/talk/s/:id) ======================= */

interface Pending {
  id: string;
  input: 'voice' | 'text';
  text?: string;
  rec?: Recording;
  error?: string;
  quota?: boolean;
}

export function TutorChat({ id }: { id: string }) {
  const sessions = useSessions();
  const session = sessions.find((s) => s.id === id);
  const ai = useAi();
  const app = useApp();
  const [pending, setPending] = useState<Pending | null>(null);
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<'voice' | 'text'>(micSupported() ? 'voice' : 'text');
  const [draft, setDraft] = useState('');
  const [micError, setMicError] = useState('');
  const [showChat, setShowChat] = useState(false);
  const [audioUrls, setAudioUrls] = useState<Record<string, string>>({});
  const abort = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  useStopSpeakingOnUnmount();

  useEffect(() => () => abort.current?.abort(), []);
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [session?.turns.length, pending, busy]);

  const say = (text: string, key: string) =>
    speak(text, { rate: app.settings.rate, accent: app.settings.accent, voiceURI: app.settings.voiceURI, key });

  const submit = async (p: Pending) => {
    if (!session) return;
    stopSpeaking();
    setPending({ ...p, error: undefined });
    setBusy(true);
    abort.current?.abort();
    const ctrl = new AbortController();
    abort.current = ctrl;
    try {
      const res = await sendTurn(
        session,
        p.rec ? { audio: { mimeType: p.rec.mimeType, base64: p.rec.base64 } } : { text: p.text },
        ctrl.signal,
      );
      const { reply, replyTr, ...analysis } = res;
      const userTurn: TutorTurn = {
        id: p.id,
        role: 'user',
        text: res.transcript || p.text || '',
        at: Date.now(),
        input: p.input,
        analysis,
      };
      const partnerTurn: TutorTurn = { id: uid(), role: 'partner', text: reply, tr: replyTr, at: Date.now() };
      if (p.rec) setAudioUrls((m) => ({ ...m, [p.id]: p.rec!.url }));
      saveSession({ ...session, model: getAi().model, turns: [...session.turns, userTurn, partnerTurn] });
      setPending(null);
      if (getAi().speakReplies) say(reply, `reply:${partnerTurn.id}`);
    } catch (e) {
      if ((e as DOMException)?.name === 'AbortError') return;
      const err = e instanceof TutorError ? e : new TutorError('other', 'Beklenmeyen bir hata oluştu.');
      setPending({ ...p, error: err.message, quota: err.code === 'quota' });
    } finally {
      setBusy(false);
    }
  };

  const rec = useRecorder(
    (r) => submit({ id: uid(), input: 'voice', rec: r }),
    (m) => setMicError(m),
  );

  if (!session) {
    return (
      <div className="chat">
        <ChatHead title="Sohbet" />
        <p className="muted pad">Bu sohbet bulunamadı (silinmiş olabilir).</p>
        <button type="button" className="btn btn-ghost" onClick={() => navigate('/talk', true)}>Konuş ekranına dön</button>
      </div>
    );
  }

  const ended = !!session.endedAt;
  const sc = scenarioById(session.scenarioId);
  const userCount = session.turns.filter((t) => t.role === 'user').length;

  const end = () => {
    abort.current?.abort();
    rec.cancel();
    stopSpeaking();
    setPending(null);
    saveSession({ ...session, endedAt: Date.now() });
    window.scrollTo(0, 0);
  };

  const sendText = () => {
    const t = draft.trim();
    if (!t || busy) return;
    setDraft('');
    submit({ id: uid(), input: 'text', text: t });
  };

  if (ended && !showChat) {
    return (
      <div className="chat">
        <ChatHead title={sc.title} sub="Sohbet özeti" />
        <SessionSummaryView session={session} onShowChat={() => setShowChat(true)} />
      </div>
    );
  }

  return (
    <div className="chat">
      <ChatHead
        title={sc.title}
        sub={ended ? 'Bitmiş sohbet' : `${userCount} cevap · ${ai.model}`}
        right={
          ended ? (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowChat(false)}>Özet</button>
          ) : (
            <button type="button" className="btn btn-ghost btn-sm" onClick={end} disabled={busy && userCount === 0}>Bitir</button>
          )
        }
      />

      {session.targetWords.length > 0 && (
        <div className="word-chips" lang="en">
          {session.targetWords.map((w) => {
            const used = session.turns.some((t) => t.analysis?.usedTargetWords.some((u) => u.toLowerCase() === w.toLowerCase()));
            return (
              <span key={w} className={`chip-static ${used ? 'is-used' : ''}`}>
                {used && <Icon name="check" size={13} />} {w}
              </span>
            );
          })}
        </div>
      )}

      <div className="messages" aria-live="polite">
        {session.turns.map((t) =>
          t.role === 'partner' ? (
            <PartnerBubble key={t.id} turn={t} showTr={ai.showTranslation} />
          ) : (
            <UserBubble key={t.id} turn={t} style={ai.style} audioUrl={audioUrls[t.id]} ended={ended} />
          ),
        )}

        {pending && (
          <div className="msg msg-user is-pending">
            <div className="bubble bubble-user">
              {pending.input === 'voice' ? (
                <span className="voice-line">
                  <Icon name="mic" size={16} /> Ses kaydı · {fmtSec(pending.rec?.durationMs ?? 0)}
                </span>
              ) : (
                <span lang="en">{pending.text}</span>
              )}
            </div>
            {pending.rec && <audio className="mini-audio" src={pending.rec.url} controls preload="none" />}
            {pending.error && (
              <div className="msg-error" role="alert">
                <p>{pending.error}</p>
                <div className="row-actions">
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => submit(pending)} disabled={busy}>
                    <Icon name="repeat" size={16} /> Tekrar gönder
                  </button>
                  {pending.quota && (
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => navigate('/settings/ai')}>Modeli değiştir</button>
                  )}
                  <button type="button" className="btn btn-text btn-sm" onClick={() => setPending(null)}>Vazgeç</button>
                </div>
              </div>
            )}
          </div>
        )}

        {busy && (
          <div className="msg msg-partner">
            <div className="bubble bubble-partner typing" aria-label="Partner düşünüyor">
              <span /><span /><span />
            </div>
            <span className="muted small">{pending?.input === 'voice' ? 'Sesini dinliyor ve değerlendiriyor…' : 'Değerlendiriyor…'}</span>
          </div>
        )}
        <div ref={endRef} className="chat-end" />
      </div>

      {!ended && (
        <div className="composer">
          {micError && <p className="error small center" role="alert">{micError}</p>}
          {mode === 'voice' ? (
            <div className="composer-voice">
              <button type="button" className="icon-btn" aria-label="Yazarak cevap ver" onClick={() => { rec.cancel(); setMode('text'); }}>
                <Icon name="keyboard" />
              </button>
              <MicButton
                recording={rec.recording}
                disabled={busy}
                onStart={() => {
                  setMicError('');
                  stopSpeaking();
                  rec.start();
                }}
                onStop={rec.stop}
              />
              <span className="composer-hint">
                {rec.recording ? (
                  <><span className="rec-dot" /> {fmtSec(rec.elapsed)} / {fmtSec(rec.maxMs)}</>
                ) : busy ? (
                  'Bekle…'
                ) : (
                  'Dokun, konuş, bitince tekrar dokun (ya da basılı tut)'
                )}
              </span>
            </div>
          ) : (
            <div className="composer-text">
              {micSupported() && (
                <button type="button" className="icon-btn" aria-label="Sesli cevap ver" onClick={() => setMode('voice')}>
                  <Icon name="mic" />
                </button>
              )}
              <textarea
                className="textarea composer-input"
                rows={1}
                lang="en"
                placeholder="İngilizce yaz…"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    sendText();
                  }
                }}
                autoCapitalize="sentences"
                spellCheck={false}
              />
              <button type="button" className="icon-btn send-btn" aria-label="Gönder" onClick={sendText} disabled={!draft.trim() || busy}>
                <Icon name="send" />
              </button>
            </div>
          )}
          {!micSupported() && <p className="help center">Bu tarayıcı ses kaydını desteklemiyor; yazarak devam edebilirsin (telaffuz değerlendirilemez).</p>}
        </div>
      )}
    </div>
  );
}

function ChatHead({ title, sub, right }: { title: string; sub?: string; right?: React.ReactNode }) {
  return (
    <header className="chat-head">
      <button type="button" className="icon-btn" onClick={() => goBack('/talk')} aria-label="Geri">
        <Icon name="chevronLeft" />
      </button>
      <div className="session-title">
        <span>{title}</span>
        {sub && <span className="session-count">{sub}</span>}
      </div>
      {right ?? <span className="icon-btn-spacer" />}
    </header>
  );
}

/** Dokun-başlat/dokun-bitir veya basılı tut-bırak. */
function MicButton({ recording, disabled, onStart, onStop }: { recording: boolean; disabled?: boolean; onStart: () => void; onStop: () => void }) {
  const downAt = useRef(0);
  const startedHere = useRef(false);
  return (
    <button
      type="button"
      className={`mic-btn ${recording ? 'is-listening' : ''}`}
      disabled={disabled}
      aria-label={recording ? 'Kaydı bitir ve gönder' : 'Konuşmaya başla'}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        downAt.current = Date.now();
        if (!recording) {
          startedHere.current = true;
          onStart();
        } else startedHere.current = false;
      }}
      onPointerUp={() => {
        const held = Date.now() - downAt.current;
        if (startedHere.current) {
          // Basılı tutup bıraktıysa gönder; kısa dokunuşta kayıt devam eder.
          if (held > 600) onStop();
        } else onStop();
        startedHere.current = false;
      }}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          if (recording) onStop();
          else onStart();
        }
      }}
    >
      <Icon name={recording ? 'send' : 'mic'} size={32} />
    </button>
  );
}

/* ---------- Baloncuklar ---------- */

function PartnerBubble({ turn, showTr }: { turn: TutorTurn; showTr: boolean }) {
  const [tr, setTr] = useState(showTr);
  return (
    <div className="msg msg-partner">
      <div className="bubble bubble-partner">
        <p lang="en">{turn.text}</p>
        {tr && turn.tr && <p className="bubble-tr">{turn.tr}</p>}
      </div>
      <div className="msg-tools">
        <SpeakButton text={turn.text} label="Cevabı dinle" />
        {turn.tr && (
          <button type="button" className="btn btn-text btn-sm" onClick={() => setTr((v) => !v)}>
            {tr ? 'Çeviriyi gizle' : 'Türkçesi'}
          </button>
        )}
      </div>
    </div>
  );
}

interface Span {
  start: number;
  end: number;
  kind: 'err' | 'pron';
}

function markSpans(text: string, corrections: Correction[], pron: PronIssue[]): Array<{ t: string; kind?: Span['kind'] }> {
  const lower = text.toLowerCase();
  const spans: Span[] = [];
  const overlaps = (a: number, b: number) => spans.some((s) => a < s.end && b > s.start);
  for (const c of corrections) {
    const o = c.original.toLowerCase().replace(/[.,!?]+$/, '');
    if (!o) continue;
    const i = lower.indexOf(o);
    if (i >= 0 && !overlaps(i, i + o.length)) spans.push({ start: i, end: i + o.length, kind: 'err' });
  }
  for (const p of pron) {
    const w = p.word.toLowerCase().replace(/[^\p{L}\p{N}'\s-]/gu, '').trim();
    if (!w) continue;
    const re = new RegExp(`(^|[^\\p{L}])(${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})(?=$|[^\\p{L}])`, 'u');
    const m = re.exec(lower);
    if (m) {
      const i = m.index + m[1].length;
      if (!overlaps(i, i + w.length)) spans.push({ start: i, end: i + w.length, kind: 'pron' });
    }
  }
  spans.sort((a, b) => a.start - b.start);
  const out: Array<{ t: string; kind?: Span['kind'] }> = [];
  let pos = 0;
  for (const s of spans) {
    if (s.start > pos) out.push({ t: text.slice(pos, s.start) });
    out.push({ t: text.slice(s.start, s.end), kind: s.kind });
    pos = s.end;
  }
  if (pos < text.length) out.push({ t: text.slice(pos) });
  return out;
}

function UserBubble({ turn, style, audioUrl, ended }: { turn: TutorTurn; style: 'instant' | 'summary'; audioUrl?: string; ended: boolean }) {
  const a = turn.analysis;
  const [reveal, setReveal] = useState(style === 'instant' || ended);
  const notes = a ? a.corrections.length + a.pronunciation.length : 0;
  const segs = useMemo(() => (a && reveal ? markSpans(turn.text, a.corrections, a.pronunciation) : [{ t: turn.text }]), [a, reveal, turn.text]);

  return (
    <div className="msg msg-user">
      <div className="bubble bubble-user">
        {turn.input === 'voice' && <span className="bubble-kicker"><Icon name="mic" size={13} /> Duyulan</span>}
        <p lang="en">
          {turn.text ? segs.map((s, i) => (s.kind ? <mark key={i} className={`m-${s.kind}`}>{s.t}</mark> : <span key={i}>{s.t}</span>)) : <em>(anlaşılamadı)</em>}
        </p>
      </div>
      {audioUrl && <audio className="mini-audio" src={audioUrl} controls preload="none" />}

      {a && !reveal && (
        <button type="button" className="note-pill" onClick={() => setReveal(true)}>
          {notes ? `${notes} not · sohbet sonunda` : 'Hata yok'} · şimdi göster
        </button>
      )}

      {a && reveal && (
        <div className="feedback">
          {notes === 0 ? (
            <p className="fb-ok"><Icon name="check" size={16} /> {a.feedbackTr || 'Harika, hata yok!'}</p>
          ) : (
            a.feedbackTr && <p className="fb-line">{a.feedbackTr}</p>
          )}
          {a.corrections.map((c, i) => <CorrectionCard key={i} c={c} />)}
          {a.pronunciation.map((p, i) => <PronCard key={i} p={p} />)}
          {a.betterVersion && a.betterVersion.trim().toLowerCase() !== turn.text.trim().toLowerCase() && (
            <div className="better">
              <span className="better-l">Doğal hali</span>
              <p lang="en">{a.betterVersion}</p>
              <SpeakButton text={a.betterVersion} label="Doğal halini dinle" />
            </div>
          )}
          <Scores s={a.scores} />
        </div>
      )}
    </div>
  );
}

function Scores({ s }: { s: { fluency: number; grammar: number; pronunciation: number } }) {
  const items: Array<[string, number]> = [['Akıcılık', s.fluency], ['Dil bilgisi', s.grammar]];
  if (s.pronunciation > 0) items.push(['Telaffuz', s.pronunciation]);
  return (
    <div className="scores">
      {items.map(([l, v]) => (
        <span key={l} className="score-chip" title={`${l}: ${v}/5`}>
          {l}
          <span className="dots" aria-label={`${v} / 5`}>
            {[1, 2, 3, 4, 5].map((n) => <i key={n} className={n <= Math.round(v) ? 'on' : ''} />)}
          </span>
        </span>
      ))}
    </div>
  );
}

function CorrectionCard({ c }: { c: Correction }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={`fcard fcard-${c.type} ${open ? 'is-open' : ''}`}>
      <button type="button" className="fcard-head" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <span className="fcard-type">{TYPE_LABEL[c.type]}</span>
        <span className="fcard-diff" lang="en">
          <s>{c.original}</s> <Icon name="chevronRight" size={14} /> <strong>{c.corrected}</strong>
        </span>
      </button>
      {open && (
        <div className="fcard-body">
          <p>{c.explanationTr}</p>
          <SpeakButton text={c.corrected} label="Doğrusunu dinle" variant="pill" />
        </div>
      )}
    </div>
  );
}

function PronCard({ p }: { p: PronIssue }) {
  const app = useApp();
  const [open, setOpen] = useState(p.severity === 'high');
  return (
    <div className={`fcard fcard-pron sev-${p.severity}`}>
      <button type="button" className="fcard-head" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <span className="fcard-type">Telaffuz · {SEVERITY_LABEL[p.severity]}</span>
        <span className="fcard-diff">
          <strong lang="en">{p.word}</strong>
          {p.ipa && <span className="ipa">/{p.ipa}/</span>}
        </span>
      </button>
      {open && (
        <div className="fcard-body">
          <p>{p.issueTr}</p>
          {p.tip && <p className="pron-tip"><span className="muted small">Nasıl söylenir:</span> {p.tip}</p>}
          <div className="row-actions">
            <button
              type="button"
              className="btn btn-ghost pill"
              onClick={() => speak(p.word, { rate: 0.75, accent: app.settings.accent, voiceURI: app.settings.voiceURI, key: `pron:${p.word}:slow` })}
            >
              <Icon name="speaker" size={18} /> Yavaş dinle
            </button>
            <SpeakButton text={p.word} label="Normal" variant="pill" />
          </div>
          <RetryWord target={p.word} />
        </div>
      )}
    </div>
  );
}

function RetryWord({ target }: { target: string }) {
  const [state, setState] = useState<'idle' | 'checking' | 'done'>('idle');
  const [res, setRes] = useState<FocusResult | null>(null);
  const [err, setErr] = useState('');
  const rec = useRecorder(
    async (r) => {
      setState('checking');
      try {
        setRes(await checkPronunciation(target, { mimeType: r.mimeType, base64: r.base64 }));
        setState('done');
      } catch (e) {
        setErr(e instanceof TutorError ? e.message : 'Kontrol edilemedi.');
        setState('idle');
      }
    },
    (m) => setErr(m),
  );
  if (!micSupported()) return null;
  return (
    <div className="retry">
      {rec.recording ? (
        <button type="button" className="btn btn-ghost is-rec btn-block" onClick={rec.stop}>
          <span className="rec-dot" /> Bitti, kontrol et
        </button>
      ) : (
        <button
          type="button"
          className="btn btn-primary btn-block"
          disabled={state === 'checking'}
          onClick={() => {
            setErr('');
            setRes(null);
            stopSpeaking();
            rec.start();
          }}
        >
          <Icon name="mic" size={18} /> {state === 'checking' ? 'Kontrol ediliyor…' : res ? 'Bir daha dene' : `Tekrar dene: “${target}”`}
        </button>
      )}
      {err && <p className="error small">{err}</p>}
      {res && (
        <div className={`retry-res ${res.correct ? 'good' : 'bad'}`}>
          <p>
            <strong>{res.correct ? 'Oldu!' : 'Henüz değil'}</strong> · {res.score}/5
            {res.heard && <span className="muted"> · duyulan: <span lang="en">“{res.heard}”</span></span>}
          </p>
          {res.feedbackTr && <p>{res.feedbackTr}</p>}
          {!res.correct && res.tip && <p className="pron-tip">{res.tip}</p>}
        </div>
      )}
    </div>
  );
}

/* ---------- Oturum özeti ---------- */

function SessionSummaryView({ session, onShowChat }: { session: TutorSession; onShowChat: () => void }) {
  const sum = useMemo(() => summarize(session), [session]);
  const app = useApp();
  const bankWords = useMemo(() => {
    const ids = new Set<string>();
    for (const w of sum.practiseWords) {
      const bw = findBankWord(w);
      if (bw) ids.add(bw.id);
    }
    // Hedef kelimelerden kullanılamayanlar da tekrar edilmeye değer.
    for (const w of session.targetWords) {
      if (!sum.usedTargetWords.includes(w.toLowerCase())) {
        const bw = findBankWord(w);
        if (bw) ids.add(bw.id);
      }
    }
    return [...ids].map((id) => getWord(id)!).filter(Boolean);
  }, [sum, session.targetWords]);
  const [picked, setPicked] = useState<Set<string>>(() => new Set(bankWords.map((w) => w.id)));
  const [added, setAdded] = useState(false);

  const addToReview = () => {
    picked.forEach((id) => actions.rate(id, 'again'));
    setAdded(true);
  };

  return (
    <div className="summary-tutor fade-in">
      <div className="summary-head">
        <p className="serif-lg">{sum.userTurns ? 'Güzel pratik!' : 'Sohbet bitti'}</p>
        <p className="muted">
          {sum.userTurns} cevap · {sum.corrections.length} düzeltme · {sum.pronunciation.length} telaffuz notu
        </p>
      </div>

      {sum.userTurns > 0 && (
        <div className="avg-grid">
          {([
            ['Akıcılık', sum.avg.fluency],
            ['Dil bilgisi', sum.avg.grammar],
            ['Telaffuz', sum.avg.pronunciation],
          ] as Array<[string, number]>).map(([l, v]) => (
            <div key={l} className="avg">
              <span className="avg-n">{v ? v.toLocaleString('tr') : '–'}</span>
              <span className="avg-l">{l}</span>
            </div>
          ))}
        </div>
      )}

      {session.targetWords.length > 0 && (
        <p className="small">
          Hedef kelimeler: <strong>{sum.usedTargetWords.length}/{session.targetWords.length}</strong> kullanıldı.
        </p>
      )}

      {sum.corrections.length > 0 && (
        <section className="section">
          <h2 className="section-title">Düzeltmeler</h2>
          {sum.corrections.map((c, i) => <CorrectionCard key={i} c={c} />)}
        </section>
      )}

      {sum.pronunciation.length > 0 && (
        <section className="section">
          <h2 className="section-title">Telaffuz çalış</h2>
          {sum.pronunciation.map((p, i) => <PronCard key={i} p={p} />)}
        </section>
      )}

      {bankWords.length > 0 && (
        <section className="section">
          <h2 className="section-title">Tekrar listesine ekle</h2>
          <p className="muted small">Bu kelimeler kelime bankanda var. Seçtiklerin bugün tekrar sırasına girer.</p>
          <ul className="pick-list">
            {bankWords.map((w) => (
              <li key={w.id}>
                <label className="toggle-row">
                  <span>
                    <span className="row-word" lang="en">{w.word}</span>
                    <span className="help">{w.definitionTr}{app.progress[w.id] ? '' : ' · yeni kelime'}</span>
                  </span>
                  <input
                    type="checkbox"
                    className="switch"
                    checked={picked.has(w.id)}
                    disabled={added}
                    onChange={(e) =>
                      setPicked((s) => {
                        const n = new Set(s);
                        if (e.target.checked) n.add(w.id);
                        else n.delete(w.id);
                        return n;
                      })
                    }
                  />
                </label>
              </li>
            ))}
          </ul>
          <button type="button" className="btn btn-primary btn-block" onClick={addToReview} disabled={added || picked.size === 0}>
            {added ? <><Icon name="check" size={18} /> Eklendi</> : `${picked.size} kelimeyi tekrar listesine ekle`}
          </button>
        </section>
      )}

      {sum.userTurns > 0 && sum.corrections.length === 0 && sum.pronunciation.length === 0 && (
        <p className="fb-ok"><Icon name="check" size={16} /> Bu sohbette belirgin bir hata bulunmadı. Harika!</p>
      )}

      <div className="stack">
        <button type="button" className="btn btn-primary btn-block" onClick={() => { const s = createSession(session.scenarioId, session.targetWords); navigate(`/talk/s/${s.id}`, true); }}>
          <Icon name="mic" size={18} /> Yeni sohbet ({scenarioById(session.scenarioId).title})
        </button>
        <button type="button" className="btn btn-ghost btn-block" onClick={onShowChat}>
          <Icon name="chat" size={18} /> Sohbeti göster
        </button>
        <button
          type="button"
          className="btn btn-text"
          onClick={() => {
            if (window.confirm('Bu sohbet silinsin mi?')) {
              deleteSession(session.id);
              navigate('/talk', true);
            }
          }}
        >
          <Icon name="trash" size={16} /> Sohbeti sil
        </button>
      </div>

      <p className="disclaimer">
        Telaffuz geri bildirimi yapay zekanın ses kaydından yaptığı bir tahmindir; bir öğretmen kadar kesin değildir.
        Bazen gerçek hataları kaçırabilir ya da doğru söylediğin bir kelimeyi işaretleyebilir.
      </p>
    </div>
  );
}
