import { useEffect, useMemo, useRef, useState } from 'react';
import type { Word } from '../types';
import { Highlight } from '../components/Highlight';
import { Icon } from '../components/Icon';
import { SpeakButton } from '../components/SpeakButton';
import { VoiceRecorder } from '../components/VoiceRecorder';
import { formatShortDate, todayStr } from '../lib/date';
import { goBack, navigate } from '../lib/router';
import {
  type CompareResult, type SpeechRecognitionLike, compareSentence, getRecognitionCtor, recognitionErrorText,
} from '../lib/speech';
import type { Accent } from '../lib/storage';
import { actions, useApp } from '../lib/store';
import { accentsAvailable, speak, stopSpeaking, ttsSupported, useSpeakingKey, useStopSpeakingOnUnmount, useVoices } from '../lib/tts';
import { WORDS, containsWord, getWord, posLabel } from '../lib/words';

const foldTr = (s: string) => s.toLocaleLowerCase('tr').normalize('NFD').replace(/\p{M}/gu, '');

/* ---------------- Kelime seçici ---------------- */

export function PracticePicker() {
  const app = useApp();
  const today = todayStr();
  const todayIds = useMemo(() => (app.daily?.date === today ? app.daily.wordIds : []), [app.daily, today]);
  const learnedIds = useMemo(() => Object.keys(app.progress).filter((id) => getWord(id)), [app.progress]);
  const [tab, setTab] = useState<'today' | 'learned' | 'all'>(todayIds.length ? 'today' : learnedIds.length ? 'learned' : 'all');
  const [q, setQ] = useState('');

  const list: Word[] = useMemo(() => {
    let ids: string[];
    if (tab === 'today') ids = todayIds;
    else if (tab === 'learned') ids = [...learnedIds].sort((a, b) => (app.progress[b].lastReviewed ?? '').localeCompare(app.progress[a].lastReviewed ?? ''));
    else ids = WORDS.map((w) => w.id);
    const f = foldTr(q.trim());
    return ids
      .map(getWord)
      .filter((w): w is Word => !!w)
      .filter((w) => !f || foldTr(w.word).includes(f) || foldTr(w.definitionTr).includes(f));
  }, [tab, q, todayIds, learnedIds, app.progress]);

  return (
    <div className="screen fade-in">
      <header className="page-head">
        <p className="eyebrow">Dinle · Tekrarla · Cümle kur</p>
        <h1 className="display">Konuşma pratiği</h1>
      </header>

      <button type="button" className="talk-card" onClick={() => navigate('/talk')}>
        <span className="talk-card-icon"><Icon name="chat" size={24} /></span>
        <span className="talk-card-main">
          <span className="talk-card-t">Yapay zekayla sohbet et</span>
          <span className="talk-card-s">Gerçek bir konuşma; hata ve telaffuz geri bildirimiyle.</span>
        </span>
        <Icon name="chevronRight" size={18} className="row-chev" />
      </button>

      <div className="search">
        <Icon name="search" size={18} />
        <input
          type="search"
          placeholder="Kelime ya da Türkçe anlam ara"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          enterKeyHint="search"
        />
      </div>
      <div className="segmented" role="tablist">
        {([
          ['today', `Bugün (${todayIds.length})`],
          ['learned', `Öğrendiklerim (${learnedIds.length})`],
          ['all', 'Tümü'],
        ] as const).map(([k, label]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? 'is-on' : ''} onClick={() => setTab(k)}>
            {label}
          </button>
        ))}
      </div>

      {list.length === 0 ? (
        <p className="muted pad">{tab === 'learned' && !learnedIds.length ? 'Henüz öğrenilmiş kelime yok. Önce bugünün kelimelerine bak.' : 'Sonuç yok.'}</p>
      ) : (
        <ul className="word-list">
          {list.slice(0, 200).map((w) => {
            const best = app.speechBest[w.id];
            const n = app.sentences[w.id]?.length ?? 0;
            return (
              <li key={w.id}>
                <button type="button" className="row-link" onClick={() => navigate(`/practice/${encodeURIComponent(w.id)}`)}>
                  <span className="row-main">
                    <span className="row-word" lang="en">{w.word}</span>
                    <span className="row-sub">{w.definitionTr}</span>
                  </span>
                  <span className="row-badges">
                    {best !== undefined && <span className="badge" title="En iyi sesli okuma skoru">%{best}</span>}
                    {n > 0 && <span className="badge" title="Kaydedilen cümle">{n} cümle</span>}
                  </span>
                  <Icon name="chevronRight" size={18} className="row-chev" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/* ---------------- Tek kelime pratiği ---------------- */

type Mode = 'listen' | 'repeat' | 'write';

export function PracticeWord({ id, mode: initialMode }: { id: string; mode?: string }) {
  const word = getWord(id);
  const mode: Mode = initialMode === 'repeat' || initialMode === 'write' ? initialMode : 'listen';
  useStopSpeakingOnUnmount();
  if (!word) {
    return (
      <div className="screen">
        <p className="muted">Kelime bulunamadı.</p>
        <button type="button" className="btn btn-ghost" onClick={() => navigate('/practice')}>Geri</button>
      </div>
    );
  }
  // Örnek cümlesi olmayan kelimelerde dinle/tekrarla kelimenin kendisiyle çalışır
  const practiceText: Word = word.exampleSentence ? word : { ...word, exampleSentence: word.word };
  const setMode = (m: Mode) => {
    stopSpeaking();
    navigate(`/practice/${encodeURIComponent(id)}/${m}`, true);
  };
  return (
    <div className="screen fade-in">
      <header className="sub-head">
        <button type="button" className="icon-btn" onClick={() => goBack('/practice')} aria-label="Geri">
          <Icon name="chevronLeft" />
        </button>
        <div className="sub-title">
          <span className="sub-word" lang="en">{word.word}</span>
          <span className="muted small">{posLabel(word.partOfSpeech)}{word.definitionTr ? ` · ${word.definitionTr}` : ''}</span>
        </div>
        <SpeakButton text={word.word} label="Kelimeyi dinle" />
      </header>

      <div className="segmented modes" role="tablist">
        {([
          ['listen', 'Dinle', 'ear'],
          ['repeat', 'Tekrarla', 'mic'],
          ['write', 'Cümle kur', 'pen'],
        ] as const).map(([k, label, icon]) => (
          <button key={k} type="button" role="tab" aria-selected={mode === k} className={mode === k ? 'is-on' : ''} onClick={() => setMode(k)}>
            <Icon name={icon} size={17} /> {label}
          </button>
        ))}
      </div>

      <div key={mode} className="fade-in">
        {mode === 'listen' && <ListenMode word={practiceText} />}
        {mode === 'repeat' && <RepeatMode word={practiceText} />}
        {mode === 'write' && <WriteMode word={word} />}
      </div>
    </div>
  );
}

/* ---- Dinle ---- */

function ListenMode({ word }: { word: Word }) {
  const app = useApp();
  useVoices(); // sesler yüklenince yeniden çiz
  const [rate, setRate] = useState<number>(app.settings.rate >= 0.95 ? 1 : 0.7);
  const speakingKey = useSpeakingKey();
  const accents = accentsAvailable();
  const sentKey = `listen:${rate}`;
  const playing = speakingKey === sentKey;
  const tokens = word.exampleSentence.split(/(\s+)/);

  if (!ttsSupported) {
    return <p className="notice">Bu tarayıcı sesli okumayı (konuşma sentezi) desteklemiyor.</p>;
  }

  const play = () =>
    speak(word.exampleSentence, { rate, accent: app.settings.accent, voiceURI: app.settings.voiceURI, key: sentKey });

  return (
    <div className="practice-block">
      <figure className="example large">
        <blockquote lang="en">
          {tokens.map((t, i) =>
            /^\s+$/.test(t) ? (
              t
            ) : (
              <button
                key={i}
                type="button"
                className="tok"
                onClick={() => speak(t.replace(/[^\p{L}'’-]/gu, ''), { rate: 0.8, accent: app.settings.accent, voiceURI: app.settings.voiceURI, key: `tok:${i}` })}
              >
                <Highlight text={t} word={word.word} />
              </button>
            ),
          )}
        </blockquote>
        <figcaption>
          {word.sourceUrl && word.exampleSentence !== word.word ? (
            <a href={word.sourceUrl} target="_blank" rel="noopener noreferrer">
              {word.sourceName || 'Kaynak'}{word.sourceLicense ? ` · ${word.sourceLicense}` : ''} <Icon name="external" size={13} />
            </a>
          ) : (
            <span className="muted small">Bu kelime için örnek cümle yok; kelimenin kendisiyle çalış.</span>
          )}
        </figcaption>
      </figure>
      <p className="muted small">İpucu: Tek bir kelimeyi duymak için üzerine dokun.</p>

      <button type="button" className={`play-btn ${playing ? 'is-active' : ''}`} onClick={play} aria-label={playing ? 'Durdur' : 'Cümleyi dinle'}>
        <Icon name={playing ? 'stop' : 'speaker'} size={30} />
      </button>

      <div className="controls">
        <div className="control">
          <span className="control-label">Hız</span>
          <div className="segmented small">
            {[0.7, 1].map((r) => (
              <button key={r} type="button" className={rate === r ? 'is-on' : ''} aria-pressed={rate === r} onClick={() => setRate(r)}>
                {r === 1 ? 'Normal' : 'Yavaş'}
              </button>
            ))}
          </div>
        </div>
        {accents.length > 1 && (
          <div className="control">
            <span className="control-label">Aksan</span>
            <div className="segmented small">
              {(['en-GB', 'en-US'] as Accent[]).map((a) => (
                <button
                  key={a}
                  type="button"
                  className={app.settings.accent === a ? 'is-on' : ''}
                  aria-pressed={app.settings.accent === a}
                  onClick={() => actions.updateSettings({ accent: a, voiceURI: null })}
                >
                  {a === 'en-GB' ? 'İngiliz' : 'Amerikan'}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="tip">
        <strong>Gölge okuma (shadowing):</strong> Önce yavaş hızda dinle, sonra normal hızda cümleyi konuşmacıyla
        aynı anda, onun ritmini taklit ederek sesli oku. 3–4 tekrar yeterli.
      </div>
    </div>
  );
}

/* ---- Tekrarla (konuşma tanıma) ---- */

function RepeatMode({ word }: { word: Word }) {
  const app = useApp();
  const Ctor = getRecognitionCtor();
  const [status, setStatus] = useState<'idle' | 'listening' | 'done'>('idle');
  const [interim, setInterim] = useState('');
  const [result, setResult] = useState<CompareResult | null>(null);
  const [heard, setHeard] = useState('');
  const [error, setError] = useState('');
  const recRef = useRef<SpeechRecognitionLike | null>(null);
  const timer = useRef<number | undefined>(undefined);

  useEffect(
    () => () => {
      window.clearTimeout(timer.current);
      try {
        recRef.current?.abort();
      } catch {
        /* yok say */
      }
    },
    [],
  );

  const start = () => {
    if (!Ctor) return;
    stopSpeaking();
    setError('');
    setResult(null);
    setHeard('');
    setInterim('');
    let rec: SpeechRecognitionLike;
    try {
      rec = new Ctor();
    } catch {
      setError('Konuşma tanıma başlatılamadı.');
      return;
    }
    recRef.current = rec;
    rec.lang = app.settings.accent;
    rec.continuous = false;
    rec.interimResults = true;
    rec.maxAlternatives = 3;
    let candidates: string[] = [];
    let finalText = '';
    rec.onresult = (e) => {
      let fin = '';
      let inter = '';
      const alts: string[] = [];
      for (let i = 0; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) {
          fin += r[0].transcript + ' ';
          if (e.results.length === 1) for (let k = 0; k < r.length; k++) alts.push(r[k].transcript);
        } else inter += r[0].transcript;
      }
      finalText = fin.trim();
      candidates = alts.length ? alts : finalText ? [finalText] : [];
      setInterim((fin + inter).trim());
    };
    rec.onerror = (e) => {
      const msg = recognitionErrorText(e.error);
      if (msg) setError(msg);
    };
    rec.onend = () => {
      window.clearTimeout(timer.current);
      recRef.current = null;
      if (!candidates.length && finalText) candidates = [finalText];
      if (!candidates.length) {
        setStatus('idle');
        return;
      }
      let best: CompareResult | null = null;
      let bestText = '';
      for (const c of candidates) {
        const r = compareSentence(word.exampleSentence, c);
        if (!best || r.percent > best.percent) {
          best = r;
          bestText = c;
        }
      }
      setResult(best);
      setHeard(bestText);
      setStatus('done');
      if (best) actions.recordSpeech(word.id, best.percent);
    };
    try {
      rec.start();
      setStatus('listening');
      timer.current = window.setTimeout(() => rec.stop(), 20000);
    } catch {
      setError('Konuşma tanıma başlatılamadı. Biraz bekleyip tekrar dene.');
    }
  };

  const stop = () => recRef.current?.stop();

  return (
    <div className="practice-block">
      <figure className="example large">
        <blockquote lang="en">
          {result ? (
            result.tokens.map((t, i) => (
              <span key={i} className={t.matched ? 'w-ok' : 'w-miss'}>
                {t.display}{' '}
              </span>
            ))
          ) : (
            <Highlight text={word.exampleSentence} word={word.word} />
          )}
        </blockquote>
        <figcaption>
          <span className="muted small">Önce dinle, sonra sesli oku.</span>
          <SpeakButton text={word.exampleSentence} label="Dinle" variant="pill" />
        </figcaption>
      </figure>

      {!Ctor ? (
        <div className="notice">
          <Icon name="info" size={18} />
          <span>
            Bu tarayıcı konuşma tanımayı desteklemiyor. Android'de Chrome, iPhone'da güncel Safari ile deneyebilirsin
            (ana ekrana eklenmiş uygulamada çalışmayabilir). Aşağıdan sesini kaydedip dinleyerek de pratik yapabilirsin.
          </span>
        </div>
      ) : (
        <>
          <button
            type="button"
            className={`mic-btn ${status === 'listening' ? 'is-listening' : ''}`}
            onClick={status === 'listening' ? stop : start}
            aria-label={status === 'listening' ? 'Dinlemeyi bitir' : 'Konuşmaya başla'}
          >
            <Icon name={status === 'listening' ? 'stop' : 'mic'} size={32} />
          </button>
          <p className="center muted small mic-caption">
            {status === 'listening' ? 'Dinliyorum… cümleyi oku, bitince dokun.' : status === 'done' ? 'Tekrar denemek için dokun.' : 'Dokun ve cümleyi sesli oku.'}
          </p>
          {status === 'listening' && interim && <p className="interim" lang="en">{interim}</p>}
        </>
      )}

      {error && <p className="error" role="alert">{error}</p>}

      {result && (
        <div className="result fade-in" aria-live="polite">
          <div className="result-score">
            <span className={`score ${result.percent >= 85 ? 'good' : result.percent >= 60 ? 'mid' : 'low'}`}>%{result.percent}</span>
            <span className="muted small">
              {result.matched}/{result.total} kelime eşleşti
              {app.speechBest[word.id] !== undefined && ` · en iyi: %${app.speechBest[word.id]}`}
            </span>
          </div>
          <p className="small"><span className="legend ok" /> eşleşen <span className="legend miss" /> duyulmayan / farklı duyulan</p>
          <p className="heard"><span className="muted small">Duyulan:</span> <span lang="en">“{heard}”</span></p>
        </div>
      )}

      <p className="disclaimer">
        Bu bir pratik aracıdır: karşılaştırma tarayıcının konuşma tanımasına dayanır ve telaffuzunu kesin olarak
        değerlendiremez. Bazı tarayıcılar sesi tanıma için kendi sunucularına gönderebilir.
      </p>

      <section className="section">
        <h2 className="section-title">Kendi sesini dinle</h2>
        <p className="muted small">Kaydını dinleyip örnek sesle karşılaştır. Kayıt yalnızca bu ekranda kalır, saklanmaz.</p>
        <VoiceRecorder />
      </section>
    </div>
  );
}

/* ---- Cümle kur ---- */

function WriteMode({ word }: { word: Word }) {
  const app = useApp();
  const [text, setText] = useState('');
  const [confirmAnyway, setConfirmAnyway] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const [saved, setSaved] = useState(false);
  const list = app.sentences[word.id] ?? [];
  const trimmed = text.trim();
  const has = trimmed ? containsWord(trimmed, word.word) : false;
  const words = trimmed ? trimmed.split(/\s+/).length : 0;

  const save = () => {
    if (!trimmed) return;
    if (!has && !confirmAnyway) {
      setConfirmAnyway(true);
      return;
    }
    actions.addSentence(word.id, trimmed);
    setText('');
    setConfirmAnyway(false);
    setSaved(true);
    window.setTimeout(() => setSaved(false), 1800);
  };

  return (
    <div className="practice-block">
      <p className="prompt">
        <strong lang="en">{word.word}</strong> kelimesini kullanarak kendi hayatından bir cümle yaz.
      </p>
      {word.exampleSentence && (
        <details className="model">
          <summary>Örnek cümleyi göster</summary>
          <p lang="en"><Highlight text={word.exampleSentence} word={word.word} /></p>
          {word.exampleTr && <p className="example-tr">{word.exampleTr}</p>}
        </details>
      )}
      <textarea
        className="textarea"
        rows={4}
        lang="en"
        placeholder={`Örn. "I want to ${word.partOfSpeech === 'verb' ? word.word : 'use this word'} …"`}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setConfirmAnyway(false);
        }}
        autoCapitalize="sentences"
        spellCheck
      />
      <div className="write-status">
        {trimmed ? (
          has ? (
            <span className="ok"><Icon name="check" size={16} /> “{word.word}” cümlede var</span>
          ) : (
            <span className="warn">“{word.word}” (veya çekimli hali) bulunamadı</span>
          )
        ) : (
          <span className="muted">Kelimenin çekimli halleri de kabul edilir.</span>
        )}
        <span className="muted">{words} kelime</span>
      </div>
      {confirmAnyway && <p className="warn small">Kelime bulunamadı (düzensiz çekim olabilir). Yine de kaydetmek için tekrar dokun.</p>}
      <button type="button" className="btn btn-primary btn-block" onClick={save} disabled={!trimmed}>
        {saved ? 'Kaydedildi' : confirmAnyway ? 'Yine de kaydet' : 'Cümleyi kaydet'}
      </button>

      <section className="section">
        <h2 className="section-title">Kaydettiğin cümleler</h2>
        {list.length === 0 ? (
          <p className="muted small">Henüz cümle yok. Yazdıkların burada tarihleriyle saklanır.</p>
        ) : (
          <ul className="sentences">
            {list.map((s) => (
              <li key={s.id}>
                {editing === s.id ? (
                  <>
                    <textarea className="textarea" rows={3} lang="en" value={editText} onChange={(e) => setEditText(e.target.value)} />
                    <div className="row-actions">
                      <button
                        type="button"
                        className="btn btn-primary"
                        disabled={!editText.trim()}
                        onClick={() => {
                          actions.editSentence(word.id, s.id, editText.trim());
                          setEditing(null);
                        }}
                      >
                        Kaydet
                      </button>
                      <button type="button" className="btn btn-ghost" onClick={() => setEditing(null)}>Vazgeç</button>
                    </div>
                  </>
                ) : (
                  <>
                    <p className="sentence" lang="en"><Highlight text={s.text} word={word.word} /></p>
                    <div className="sentence-foot">
                      <span className="muted small">{formatShortDate(s.date)}{s.updated ? ' · düzenlendi' : ''}</span>
                      <span className="sentence-actions">
                        <SpeakButton text={s.text} label="Cümlemi dinle" />
                        <button type="button" className="icon-btn" aria-label="Düzenle" onClick={() => { setEditing(s.id); setEditText(s.text); }}>
                          <Icon name="edit" size={19} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn danger"
                          aria-label="Sil"
                          onClick={() => {
                            if (window.confirm('Bu cümle silinsin mi?')) actions.deleteSentence(word.id, s.id);
                          }}
                        >
                          <Icon name="trash" size={19} />
                        </button>
                      </span>
                    </div>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
