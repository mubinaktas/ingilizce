import { useState } from 'react';
import { StudySession } from '../components/StudySession';
import { Icon } from '../components/Icon';
import { addDays, diffDays, formatShortDate, todayStr } from '../lib/date';
import { navigate } from '../lib/router';
import { isDue, sortDue } from '../lib/srs';
import { getState, useApp } from '../lib/store';
import { getWord } from '../lib/words';

export function ReviewSession() {
  const [ids] = useState(() => {
    const s = getState();
    const today = todayStr();
    return sortDue(Object.values(s.progress).filter((p) => isDue(p, today) && getWord(p.wordId)), today).map((p) => p.wordId);
  });
  return <StudySession ids={ids} mode="review" title="Tekrar" />;
}

export function Review() {
  const app = useApp();
  const today = todayStr();
  const all = Object.values(app.progress).filter((p) => getWord(p.wordId));
  const due = sortDue(all.filter((p) => isDue(p, today)), today);

  // Önümüzdeki 7 gün
  const upcoming = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(today, i + 1);
    return { d, n: all.filter((p) => p.nextReviewDate === d).length };
  });
  const maxUp = Math.max(1, ...upcoming.map((u) => u.n));

  return (
    <div className="screen fade-in">
      <header className="page-head">
        <p className="eyebrow">Aralıklı tekrar</p>
        <h1 className="display">Tekrar</h1>
      </header>

      {due.length === 0 ? (
        <div className="empty">
          <div className="empty-mark"><Icon name="check" size={28} /></div>
          <h2>Bugün tekrar edilecek kelime yok</h2>
          <p>
            {all.length === 0
              ? 'Önce birkaç yeni kelime öğren; tekrar zamanı gelince burada görünecekler.'
              : 'Hafızan güncel. Yeni tekrarlar zamanı gelince burada olacak.'}
          </p>
          {all.length === 0 && (
            <button type="button" className="btn btn-primary" onClick={() => navigate('/learn')}>Yeni kelimelere başla</button>
          )}
        </div>
      ) : (
        <>
          <div className="hero-count">
            <span className="hero-n">{due.length}</span>
            <span className="hero-l">kelime bugün tekrar bekliyor</span>
          </div>
          <button type="button" className="btn btn-primary btn-block btn-lg" onClick={() => navigate('/review/session')}>
            Tekrara başla
          </button>
          <section className="section">
            <h2 className="section-title">Sıradakiler</h2>
            <ul className="word-list">
              {due.slice(0, 30).map((p) => {
                const w = getWord(p.wordId)!;
                const late = diffDays(p.nextReviewDate, today);
                return (
                  <li key={p.wordId}>
                    <button type="button" className="row-link" onClick={() => navigate(`/word/${encodeURIComponent(p.wordId)}`)}>
                      <span className="row-main">
                        <span className="row-word" lang="en">{w.word}</span>
                        <span className="row-sub">{w.definitionTr}</span>
                      </span>
                      <span className={`row-side ${late > 0 ? 'is-late' : ''}`}>{late > 0 ? `${late} gün gecikti` : 'bugün'}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
            {due.length > 30 && <p className="muted small">ve {due.length - 30} kelime daha…</p>}
          </section>
        </>
      )}

      {all.length > 0 && (
        <section className="section">
          <h2 className="section-title">Önümüzdeki 7 gün</h2>
          <div className="upcoming">
            {upcoming.map((u) => (
              <div key={u.d} className="up-col" title={`${formatShortDate(u.d)}: ${u.n}`}>
                <span className="up-n">{u.n || ''}</span>
                <div className="up-bar" style={{ height: `${(u.n / maxUp) * 100}%` }} />
                <span className="up-d">{formatShortDate(u.d).split(' ')[0]}</span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
