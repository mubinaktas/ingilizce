import { useMemo, useState } from 'react';
import type { Word } from '../types';
import { Icon } from '../components/Icon';
import { WordBack } from '../components/WordCard';
import { SpeakButton } from '../components/SpeakButton';
import { formatShortDate, relativeDay, todayStr } from '../lib/date';
import { goBack, navigate } from '../lib/router';
import { type WordStatus, formatInterval, isDue, wordStatus } from '../lib/srs';
import { useApp } from '../lib/store';
import { LEVELS, LEVEL_NAMES, type LevelChoice, TOPICS, WORDS, getWord, posLabel, topicLabel } from '../lib/words';

const foldTr = (s: string) => s.toLocaleLowerCase('tr').normalize('NFD').replace(/\p{M}/gu, '');

const STATUS_LABEL: Record<WordStatus, string> = { new: 'Yeni', learning: 'Öğreniliyor', mastered: 'Kalıcı' };

export function WordList() {
  const app = useApp();
  const [q, setQ] = useState('');
  const [topic, setTopic] = useState<string>('all');
  const [level, setLevel] = useState<LevelChoice>(app.settings.level);
  const [status, setStatus] = useState<WordStatus | 'all' | 'due'>('all');
  const today = todayStr();

  const list = useMemo(() => {
    const f = foldTr(q.trim());
    return WORDS.filter((w) => {
      if (level !== 'all' && w.level !== level) return false;
      if (topic !== 'all' && w.topic !== topic) return false;
      const p = app.progress[w.id];
      if (status === 'due') {
        if (!p || !isDue(p, today)) return false;
      } else if (status !== 'all' && wordStatus(p) !== status) return false;
      if (!f) return true;
      return foldTr(w.word).includes(f) || foldTr(w.definitionTr).includes(f) || foldTr(w.definitionEn).includes(f)
        || !!w.variants?.some((v) => foldTr(v).includes(f));
    }).sort((a, b) => {
      if (f) {
        // Arama: önce kelimenin kendisi (ya da yazım varyantı) eşleşenler
        const score = (w: Word) => {
          const forms = [w.word, ...(w.variants ?? [])].map(foldTr);
          if (forms.includes(f)) return 0;
          if (forms.some((x) => x.startsWith(f))) return 1;
          if (forms.some((x) => x.includes(f))) return 2;
          return foldTr(w.definitionTr).includes(f) ? 3 : 4;
        };
        const d = score(a) - score(b);
        if (d) return d;
      }
      return a.word.localeCompare(b.word, 'en');
    });
  }, [q, topic, level, status, app.progress, today]);
  const topicsHere = useMemo(
    () => TOPICS.filter((t) => WORDS.some((w) => w.topic === t && (level === 'all' || w.level === level))),
    [level],
  );

  return (
    <div className="screen fade-in">
      <header className="sub-head">
        <button type="button" className="icon-btn" onClick={() => goBack('/settings')} aria-label="Geri">
          <Icon name="chevronLeft" />
        </button>
        <div className="sub-title">
          <span className="sub-word">Kelime listesi</span>
          <span className="muted small">{list.length} / {WORDS.length} kelime</span>
        </div>
        <span className="icon-btn-spacer" />
      </header>

      <div className="search">
        <Icon name="search" size={18} />
        <input
          type="search"
          placeholder="İngilizce ya da Türkçe ara"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
        />
      </div>

      <div className="chips" role="group" aria-label="Seviye">
        {(['all', ...LEVELS] as LevelChoice[]).map((l) => (
          <button
            key={l}
            type="button"
            className={`chip ${level === l ? 'is-on' : ''}`}
            aria-pressed={level === l}
            title={l === 'all' ? 'Tüm seviyeler' : LEVEL_NAMES[l]}
            onClick={() => {
              setLevel(l);
              setTopic('all');
            }}
          >
            {l === 'all' ? 'Tüm seviyeler' : l}
          </button>
        ))}
      </div>
      <div className="chips" role="group" aria-label="Durum">
        {([
          ['all', 'Hepsi'],
          ['new', 'Yeni'],
          ['learning', 'Öğreniliyor'],
          ['mastered', 'Kalıcı'],
          ['due', 'Bugün tekrar'],
        ] as const).map(([k, l]) => (
          <button key={k} type="button" className={`chip ${status === k ? 'is-on' : ''}`} aria-pressed={status === k} onClick={() => setStatus(k)}>
            {l}
          </button>
        ))}
      </div>
      {topicsHere.length > 1 && <div className="chips" role="group" aria-label="Konu">
        <button type="button" className={`chip ${topic === 'all' ? 'is-on' : ''}`} aria-pressed={topic === 'all'} onClick={() => setTopic('all')}>
          Tüm konular
        </button>
        {topicsHere.map((t) => (
          <button key={t} type="button" className={`chip ${topic === t ? 'is-on' : ''}`} aria-pressed={topic === t} onClick={() => setTopic(t)}>
            {topicLabel(t)}
          </button>
        ))}
      </div>}

      {list.length === 0 ? (
        <p className="muted pad">Sonuç yok.</p>
      ) : (
        <ul className="word-list">
          {list.slice(0, 300).map((w) => (
            <WordRow key={w.id} w={w} status={wordStatus(app.progress[w.id])} />
          ))}
        </ul>
      )}
      {list.length > 300 && <p className="muted small pad">İlk 300 sonuç gösteriliyor; aramayı daralt.</p>}
    </div>
  );
}

function WordRow({ w, status }: { w: Word; status: WordStatus }) {
  return (
    <li>
      <button type="button" className="row-link" onClick={() => navigate(`/word/${encodeURIComponent(w.id)}`)}>
        <span className="row-main">
          <span className="row-word" lang="en">{w.word} <span className="row-pos">{posLabel(w.partOfSpeech)}</span></span>
          <span className="row-sub">{w.definitionTr || <span lang="en">{w.definitionEn}</span>}</span>
        </span>
        <span className="row-badges">
          <span className={`lvl lvl-${w.level}`}>{w.level}</span>
          <span className={`status status-${status}`}>{STATUS_LABEL[status]}</span>
        </span>
      </button>
    </li>
  );
}

export function WordDetail({ id }: { id: string }) {
  const app = useApp();
  const w = getWord(id);
  const today = todayStr();
  if (!w) {
    return (
      <div className="screen">
        <p className="muted">Kelime bulunamadı.</p>
        <button type="button" className="btn btn-ghost" onClick={() => navigate('/')}>Ana sayfa</button>
      </div>
    );
  }
  const p = app.progress[w.id];
  const st = wordStatus(p);
  const sentences = app.sentences[w.id] ?? [];
  const isTodayNew = !p && app.daily?.date === today && app.daily.wordIds.includes(w.id);

  return (
    <div className="screen fade-in">
      <header className="sub-head">
        <button type="button" className="icon-btn" onClick={() => goBack('/')} aria-label="Geri">
          <Icon name="chevronLeft" />
        </button>
        <span className="sub-title" />
        <span className={`status status-${st}`}>{STATUS_LABEL[st]}</span>
      </header>

      <article className="detail">
        <p className="card-kicker"><span className={`lvl lvl-${w.level}`}>{w.level}</span> {w.topic !== 'general' && topicLabel(w.topic)}</p>
        <div className="detail-head">
          <h1 className="detail-word" lang="en">{w.word}</h1>
          <SpeakButton text={w.word} label="Kelimeyi dinle" className="speak-lg" />
        </div>
        <div className="card-meta">
          <span className="pos">{(w.posList ?? [w.partOfSpeech]).map(posLabel).join(' · ')}</span>
          {w.ipa && <span className="ipa" lang="en">/{w.ipa}/</span>}
        </div>
        {w.variants && w.variants.length > 0 && <p className="muted small" lang="en">Diğer yazım: {w.variants.join(', ')}</p>}
        <div className="detail-body">
          <WordBack word={w} compact />
        </div>
      </article>

      {p && (
        <section className="group">
          <h2 className="group-title">Tekrar bilgisi</h2>
          <dl className="facts">
            <div><dt>Sonraki tekrar</dt><dd>{relativeDay(p.nextReviewDate, today)} ({formatShortDate(p.nextReviewDate)})</dd></div>
            <div><dt>Aralık</dt><dd>{formatInterval(p.intervalDays)}</dd></div>
            <div><dt>Kolaylık katsayısı</dt><dd>{p.easeFactor.toFixed(2).replace('.', ',')}</dd></div>
            <div><dt>Değerlendirme</dt><dd>{p.timesReviewed} kez</dd></div>
            <div><dt>İlk görülme</dt><dd>{formatShortDate(p.firstSeen)}</dd></div>
            {app.speechBest[w.id] !== undefined && <div><dt>En iyi sesli okuma</dt><dd>%{app.speechBest[w.id]}</dd></div>}
          </dl>
        </section>
      )}

      {sentences.length > 0 && (
        <section className="section">
          <h2 className="section-title">Senin cümlelerin</h2>
          <ul className="sentences">
            {sentences.map((s) => (
              <li key={s.id}>
                <p className="sentence" lang="en">{s.text}</p>
                <span className="muted small">{formatShortDate(s.date)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="stack detail-actions">
        {isTodayNew && (
          <button type="button" className="btn btn-primary btn-block" onClick={() => navigate('/learn')}>
            Bugünün kelimelerini öğren
          </button>
        )}
        <button type="button" className={`btn btn-block ${isTodayNew ? 'btn-ghost' : 'btn-primary'}`} onClick={() => navigate(`/practice/${encodeURIComponent(w.id)}`)}>
          <Icon name="mic" size={18} /> Bu kelimeyle pratik yap
        </button>
      </div>
    </div>
  );
}
