import { formatLongDate, todayStr } from '../lib/date';
import { isPastReminder } from '../lib/reminder';
import { navigate } from '../lib/router';
import { isDue } from '../lib/srs';
import { currentStreak, studiedOn } from '../lib/stats';
import { actions, useApp } from '../lib/store';
import { USING_SAMPLE, WORDS, getWord, posLabel } from '../lib/words';
import { Icon } from '../components/Icon';

function greeting(d = new Date()): string {
  const h = d.getHours();
  if (h < 5) return 'İyi geceler';
  if (h < 12) return 'Günaydın';
  if (h < 18) return 'İyi günler';
  return 'İyi akşamlar';
}

export function Home() {
  const app = useApp();
  const today = todayStr();
  const daily = app.daily?.date === today ? app.daily.wordIds : [];
  const todayWords = daily.map(getWord).filter((w) => !!w);
  const pendingNew = todayWords.filter((w) => !app.progress[w.id]);
  const learnedToday = todayWords.length - pendingNew.length;
  const due = Object.values(app.progress).filter((p) => isDue(p, today) && getWord(p.wordId)).length;
  const streak = currentStreak(app.activity, today);
  const studied = studiedOn(app.activity, today);
  const unseenLeft = WORDS.filter((w) => !app.progress[w.id] && !daily.includes(w.id)).length;
  const showReminder = !studied && isPastReminder(app.settings);
  const allDone = pendingNew.length === 0 && due === 0;

  return (
    <div className="screen home fade-in">
      <header className="home-head">
        <p className="eyebrow">{formatLongDate(today)}</p>
        <h1 className="display">{greeting()}.</h1>
        <div className="streak-line">
          <span className={`streak ${studied ? 'is-on' : ''}`}>
            <Icon name="flame" size={18} />
            {streak > 0 ? `${streak} günlük seri` : 'Seriyi bugün başlat'}
          </span>
          {!studied && streak > 0 && <span className="muted small">Bugün çalışırsan seri devam eder.</span>}
        </div>
      </header>

      {USING_SAMPLE && (
        <div className="notice">
          <Icon name="info" size={18} />
          <span>Kelime bankası henüz eklenmedi; şimdilik birkaç örnek kelime gösteriliyor.</span>
        </div>
      )}

      {showReminder && (
        <div className="notice notice-accent" role="status">
          <Icon name="bell" size={18} />
          <span>Bugün henüz çalışmadın. Birkaç dakika ayırman yeterli.</span>
        </div>
      )}

      <section className="today-grid">
        <button
          type="button"
          className={`big-action ${pendingNew.length ? 'primary' : ''}`}
          onClick={() => navigate('/learn')}
          disabled={pendingNew.length === 0 && unseenLeft === 0}
        >
          <span className="ba-n">{pendingNew.length}</span>
          <span className="ba-l">yeni kelime</span>
          <span className="ba-cta">
            {pendingNew.length ? (learnedToday ? 'Devam et' : 'Başla') : 'Bugünlük tamam'}
            <Icon name="chevronRight" size={18} />
          </span>
        </button>
        <button
          type="button"
          className={`big-action ${!pendingNew.length && due ? 'primary' : ''}`}
          onClick={() => navigate(due ? '/review/session' : '/review')}
        >
          <span className="ba-n">{due}</span>
          <span className="ba-l">tekrar bekliyor</span>
          <span className="ba-cta">
            {due ? 'Tekrar et' : 'Hepsi güncel'}
            <Icon name="chevronRight" size={18} />
          </span>
        </button>
      </section>

      {allDone && todayWords.length > 0 && (
        <div className="done-card">
          <p className="serif-lg">Bugünün işi tamam.</p>
          <p className="muted">
            {learnedToday} yeni kelime öğrendin. Kelimeleri pekiştirmek için sesli okuma ya da kendi cümleni kurma
            alıştırması yapabilirsin.
          </p>
          <div className="row-actions">
            <button type="button" className="btn btn-primary" onClick={() => navigate('/practice')}>
              <Icon name="mic" size={18} /> Pratik yap
            </button>
            {unseenLeft > 0 && (
              <button type="button" className="btn btn-ghost" onClick={() => actions.moreToday(5)}>
                <Icon name="plus" size={18} /> Biraz daha
              </button>
            )}
          </div>
        </div>
      )}

      <section className="section">
        <div className="section-head">
          <h2 className="section-title">Bugünün kelimeleri</h2>
          <span className="muted small">{learnedToday}/{todayWords.length}</span>
        </div>
        {todayWords.length === 0 ? (
          <p className="muted">Tüm kelimeleri gördün. Artık sadece tekrarlarla devam edeceksin.</p>
        ) : (
          <ul className="word-list">
            {todayWords.map((w) => {
              const learned = !!app.progress[w.id];
              return (
                <li key={w.id}>
                  <button type="button" className="row-link" onClick={() => navigate(`/word/${encodeURIComponent(w.id)}`)}>
                    <span className={`dot ${learned ? 'is-done' : ''}`} aria-label={learned ? 'öğrenildi' : 'yeni'} />
                    <span className="row-main">
                      <span className="row-word" lang="en">{w.word}</span>
                      <span className="row-sub">
                        {learned ? w.definitionTr : <em>{posLabel(w.partOfSpeech)}</em>}
                      </span>
                    </span>
                    <Icon name="chevronRight" size={18} className="row-chev" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {unseenLeft > 0 && !allDone && (
          <button type="button" className="btn btn-text" onClick={() => actions.moreToday(5)}>
            <Icon name="plus" size={18} /> Bugün biraz daha (+5)
          </button>
        )}
      </section>
    </div>
  );
}
