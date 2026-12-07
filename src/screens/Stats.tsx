import type { Rating } from '../types';
import { addDays, formatShortDate, mondayIndex, SHORT_DAYS, todayStr } from '../lib/date';
import { RATINGS, RATING_LABELS, isDue, isMastered } from '../lib/srs';
import { activityTotal, currentStreak, longestStreak } from '../lib/stats';
import { useApp } from '../lib/store';
import { LEVELS, LEVEL_NAMES, TOPICS, WORDS, WORDS_BY_LEVEL, getWord, topicLabel } from '../lib/words';

export function Stats() {
  const app = useApp();
  const today = todayStr();
  const tomorrow = addDays(today, 1);
  const prog = Object.values(app.progress).filter((p) => getWord(p.wordId));
  const learned = prog.length;
  const mastered = prog.filter(isMastered).length;
  const inReview = learned - mastered;
  const dueToday = prog.filter((p) => isDue(p, today)).length;
  const dueTomorrow = prog.filter((p) => p.nextReviewDate === tomorrow).length;
  const streak = currentStreak(app.activity, today);
  const longest = longestStreak(app.activity);
  const sentenceCount = Object.values(app.sentences).reduce((n, l) => n + l.length, 0);

  /* Isı haritası: 12 hafta, sütun = hafta (Pzt–Paz) */
  const weeks = 12;
  const endCol = addDays(today, 6 - mondayIndex(today)); // bu haftanın pazarı
  const startDay = addDays(endCol, -(weeks * 7 - 1));
  const cells = Array.from({ length: weeks * 7 }, (_, i) => {
    const d = addDays(startDay, i);
    return { d, n: activityTotal(app.activity[d]), future: d > today };
  });
  const maxCell = Math.max(1, ...cells.map((c) => c.n));
  const level = (n: number) => (n === 0 ? 0 : Math.min(4, Math.ceil((n / maxCell) * 4)));
  const activeDays = cells.filter((c) => c.n > 0).length;

  /* Son 14 gün: değerlendirme sayısı */
  const days14 = Array.from({ length: 14 }, (_, i) => {
    const d = addDays(today, i - 13);
    const a = app.activity[d];
    return { d, learned: a?.learned ?? 0, reviews: a?.reviews ?? 0 };
  });
  const max14 = Math.max(1, ...days14.map((x) => x.learned + x.reviews));

  /* Değerlendirme dağılımı */
  const ratingTotals: Record<Rating, number> = { again: 0, hard: 0, medium: 0, easy: 0 };
  for (const a of Object.values(app.activity)) for (const r of RATINGS) ratingTotals[r] += a.ratings[r];
  const ratingSum = RATINGS.reduce((n, r) => n + ratingTotals[r], 0);
  const recall = ratingSum ? Math.round(((ratingSum - ratingTotals.again) / ratingSum) * 100) : 0;

  /* Seviyelere göre */
  const levels = LEVELS.map((l) => {
    const all = WORDS_BY_LEVEL[l];
    let lr = 0;
    let ms = 0;
    for (const w of all) {
      const p = app.progress[w.id];
      if (!p) continue;
      lr++;
      if (isMastered(p)) ms++;
    }
    return { l, total: all.length, learned: lr, mastered: ms };
  });

  /* Konulara göre (elle seçilmiş kelimelerin konuları) */
  const topics = TOPICS.filter((t) => t !== 'general').map((t) => {
    const all = WORDS.filter((w) => w.topic === t);
    const l = all.filter((w) => app.progress[w.id]).length;
    return { t, total: all.length, learned: l };
  }).sort((a, b) => b.learned / Math.max(1, b.total) - a.learned / Math.max(1, a.total) || b.total - a.total);

  // SVG çubuk grafik ölçüleri
  const W = 340;
  const H = 120;
  const gap = 4;
  const bw = (W - gap * 13) / 14;

  return (
    <div className="screen fade-in">
      <header className="page-head">
        <p className="eyebrow">İlerleme</p>
        <h1 className="display">İstatistikler</h1>
      </header>

      <section className="kpis">
        <Kpi n={learned} l="öğrenilen kelime" sub={`${WORDS.length} kelimelik bankadan`} />
        <Kpi n={inReview} l="tekrar sürecinde" />
        <Kpi n={mastered} l="kalıcı" sub="aralık ≥ 21 gün" />
        <Kpi n={dueToday} l="bugün tekrar" sub={`yarın: ${dueTomorrow}`} />
        <Kpi n={streak} l="günlük seri" sub={`en uzun: ${longest}`} />
        <Kpi n={sentenceCount} l="yazdığın cümle" />
      </section>

      <section className="section">
        <div className="section-head">
          <h2 className="section-title">Son 12 hafta</h2>
          <span className="muted small">{activeDays} aktif gün</span>
        </div>
        <div className="heatmap-wrap">
          <div className="heat-days" aria-hidden="true">
            {SHORT_DAYS.map((d, i) => <span key={d}>{i % 2 === 0 ? d : ''}</span>)}
          </div>
          <div className="heatmap" role="img" aria-label={`Son 12 haftada ${activeDays} gün çalışıldı`}>
            {cells.map((c) => (
              <span
                key={c.d}
                className={`hm l${level(c.n)} ${c.future ? 'future' : ''} ${c.d === today ? 'today' : ''}`}
                title={`${formatShortDate(c.d)}: ${c.n} etkinlik`}
              />
            ))}
          </div>
        </div>
        <div className="hm-legend muted small">
          Az <span className="hm l1" /><span className="hm l2" /><span className="hm l3" /><span className="hm l4" /> Çok
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <h2 className="section-title">Son 14 gün</h2>
          <span className="muted small legend-inline"><span className="legend learned" />yeni <span className="legend reviews" />tekrar</span>
        </div>
        <svg className="bars" viewBox={`0 0 ${W} ${H + 22}`} role="img" aria-label="Son 14 günde günlük yeni kelime ve tekrar sayıları">
          <line x1="0" x2={W} y1={H} y2={H} className="axis" />
          {days14.map((x, i) => {
            const total = x.learned + x.reviews;
            const hT = (total / max14) * (H - 14);
            const hL = (x.learned / max14) * (H - 14);
            const xPos = i * (bw + gap);
            return (
              <g key={x.d}>
                <title>{`${formatShortDate(x.d)}: ${x.learned} yeni, ${x.reviews} tekrar`}</title>
                {total > 0 && <rect x={xPos} y={H - hT} width={bw} height={hT - hL} rx={2} className="bar-reviews" />}
                {x.learned > 0 && <rect x={xPos} y={H - hL} width={bw} height={hL} rx={2} className="bar-learned" />}
                {total > 0 && (
                  <text x={xPos + bw / 2} y={H - hT - 4} textAnchor="middle" className="bar-val">{total}</text>
                )}
                {(i % 2 === 1 || i === 13) && (
                  <text x={xPos + bw / 2} y={H + 16} textAnchor="middle" className="bar-lbl">
                    {x.d === today ? 'bugün' : formatShortDate(x.d).split(' ')[0]}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </section>

      <section className="section">
        <div className="section-head">
          <h2 className="section-title">Değerlendirmeler</h2>
          <span className="muted small">hatırlama oranı %{recall}</span>
        </div>
        {ratingSum === 0 ? (
          <p className="muted small">Henüz değerlendirme yok.</p>
        ) : (
          <>
            <div className="stack-bar" role="img" aria-label="Değerlendirme dağılımı">
              {RATINGS.map((r) =>
                ratingTotals[r] ? <span key={r} className={`sb sb-${r}`} style={{ flexGrow: ratingTotals[r] }} /> : null,
              )}
            </div>
            <ul className="rating-legend">
              {RATINGS.map((r) => (
                <li key={r}>
                  <span className={`legend sb-${r}`} />
                  <span>{RATING_LABELS[r]}</span>
                  <span className="muted">{ratingTotals[r]} · %{Math.round((ratingTotals[r] / ratingSum) * 100)}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <section className="section">
        <div className="section-head">
          <h2 className="section-title">Seviyelere göre</h2>
          <span className="muted small legend-inline"><span className="legend learned" />öğrenilen <span className="legend mastered" />kalıcı</span>
        </div>
        <ul className="topic-bars">
          {levels.map((x) => (
            <li key={x.l}>
              <div className="tb-head">
                <span><span className={`lvl lvl-${x.l}`}>{x.l}</span> {LEVEL_NAMES[x.l]}</span>
                <span className="muted small">{x.learned}/{x.total}{x.mastered ? ` · ${x.mastered} kalıcı` : ''}</span>
              </div>
              <div className="tb-track">
                <div className="tb-fill" style={{ width: `${(x.learned / Math.max(1, x.total)) * 100}%` }} />
                <div className="tb-fill tb-fill-mastered" style={{ width: `${(x.mastered / Math.max(1, x.total)) * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
      </section>

      {topics.length > 0 && <section className="section">
        <h2 className="section-title">Konulara göre <span className="muted small">(seçilmiş kelimeler)</span></h2>
        <ul className="topic-bars">
          {topics.map((x) => (
            <li key={x.t}>
              <div className="tb-head">
                <span>{topicLabel(x.t)}</span>
                <span className="muted small">{x.learned}/{x.total}</span>
              </div>
              <div className="tb-track"><div className="tb-fill" style={{ width: `${(x.learned / Math.max(1, x.total)) * 100}%` }} /></div>
            </li>
          ))}
        </ul>
      </section>}
    </div>
  );
}

function Kpi({ n, l, sub }: { n: number; l: string; sub?: string }) {
  return (
    <div className="kpi">
      <span className="kpi-n">{n}</span>
      <span className="kpi-l">{l}</span>
      {sub && <span className="kpi-s">{sub}</span>}
    </div>
  );
}
