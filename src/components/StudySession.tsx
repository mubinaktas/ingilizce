import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Rating } from '../types';
import { relativeDay, todayStr } from '../lib/date';
import { navigate } from '../lib/router';
import { RATINGS, RATING_LABELS, previewIntervals } from '../lib/srs';
import { actions, useApp } from '../lib/store';
import { stopSpeaking, useStopSpeakingOnUnmount } from '../lib/tts';
import { getWord } from '../lib/words';
import { Icon } from './Icon';
import { RatingBar } from './RatingBar';
import { WordCard } from './WordCard';

interface Props {
  ids: string[];
  mode: 'learn' | 'review';
  title: string;
}

const REQUEUE_GAP = 3;
const SWIPE = 80;

export function StudySession({ ids, mode, title }: Props) {
  const app = useApp();
  const [queue, setQueue] = useState<string[]>(() => ids.filter((id) => getWord(id)));
  const [total] = useState(() => new Set(ids.filter((id) => getWord(id))).size);
  const [finished, setFinished] = useState<Set<string>>(() => new Set());
  const [log, setLog] = useState<Array<{ id: string; rating: Rating }>>([]);
  const [flipped, setFlipped] = useState(false);
  const [leaving, setLeaving] = useState<null | 'left' | 'right' | 'up'>(null);
  const [drag, setDrag] = useState(0);
  const start = useRef<{ x: number; y: number; active: boolean } | null>(null);
  const moved = useRef(false);
  useStopSpeakingOnUnmount();

  const currentId = queue[0];
  const word = currentId ? getWord(currentId) : undefined;
  const intervals = useMemo(() => previewIntervals(currentId ? app.progress[currentId] : undefined), [app.progress, currentId]);

  const rate = useCallback(
    (r: Rating) => {
      if (!currentId || leaving) return;
      stopSpeaking();
      actions.rate(currentId, r);
      setLog((l) => [...l, { id: currentId, rating: r }]);
      setLeaving(r === 'again' ? 'left' : r === 'easy' || r === 'medium' ? 'right' : 'up');
      window.setTimeout(() => {
        setQueue((q) => {
          const [head, ...rest] = q;
          if (r === 'again') {
            const at = Math.min(REQUEUE_GAP, rest.length);
            return [...rest.slice(0, at), head, ...rest.slice(at)];
          }
          return rest;
        });
        if (r !== 'again') setFinished((f) => new Set(f).add(currentId));
        setFlipped(false);
        setLeaving(null);
        setDrag(0);
      }, 220);
    },
    [currentId, leaving],
  );

  const flip = useCallback(() => {
    if (moved.current) return;
    setFlipped((f) => !f);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest('input, textarea')) return;
      if (e.key === ' ') {
        e.preventDefault();
        setFlipped((f) => !f);
      } else if (flipped && ['1', '2', '3', '4'].includes(e.key)) {
        rate(RATINGS[Number(e.key) - 1]);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [flipped, rate]);

  /* --- kaydırma (swipe) --- */
  const onPointerDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('button, a')) return;
    start.current = { x: e.clientX, y: e.clientY, active: false };
    moved.current = false;
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const s = start.current;
    if (!s) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (!s.active) {
      if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.3) {
        s.active = true;
        moved.current = true;
        (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
      } else if (Math.abs(dy) > 12) {
        start.current = null;
        return;
      } else return;
    }
    setDrag(dx);
  };
  const onPointerUp = () => {
    const s = start.current;
    start.current = null;
    if (s?.active) {
      if (!flipped && Math.abs(drag) > SWIPE) setFlipped(true);
      else if (flipped && drag > SWIPE) rate('medium');
      else if (flipped && drag < -SWIPE) rate('again');
      if (!(flipped && Math.abs(drag) > SWIPE)) setDrag(0);
      window.setTimeout(() => (moved.current = false), 50);
    }
  };

  if (!word) {
    return <Summary log={log} mode={mode} total={total} />;
  }

  const done = finished.size;
  const dragHint = flipped && Math.abs(drag) > 24 ? (drag > 0 ? 'medium' : 'again') : null;
  const style: React.CSSProperties = leaving
    ? {}
    : drag
      ? { transform: `translateX(${drag}px) rotate(${drag / 30}deg)`, transition: 'none' }
      : {};

  return (
    <div className="session">
      <header className="session-head">
        <button type="button" className="icon-btn" onClick={() => navigate('/')} aria-label="Oturumu kapat">
          <Icon name="close" />
        </button>
        <div className="session-title">
          <span>{title}</span>
          <span className="session-count">{Math.min(done + 1, total)} / {total}</span>
        </div>
        <span className="icon-btn-spacer" />
      </header>
      <div className="progress" aria-hidden="true">
        <div className="progress-fill" style={{ width: `${(done / Math.max(1, total)) * 100}%` }} />
      </div>

      <div className="session-stage">
        <div
          key={currentId + ':' + log.length}
          className={`card-slot ${leaving ? `leave-${leaving}` : 'enter'}`}
          style={style}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          {dragHint && <div className={`swipe-badge swipe-${dragHint}`}>{RATING_LABELS[dragHint]}</div>}
          <WordCard word={word} flipped={flipped} onFlip={flip} />
        </div>
      </div>

      <footer className="session-foot">
        {flipped ? (
          <>
            <RatingBar intervals={intervals} onRate={rate} disabled={!!leaving} />
            <p className="foot-hint">Sağa kaydır: Orta · Sola kaydır: Tekrar</p>
          </>
        ) : (
          <button type="button" className="btn btn-primary btn-block" onClick={() => setFlipped(true)}>
            Anlamını göster
          </button>
        )}
      </footer>
    </div>
  );
}

function Summary({ log, mode, total }: { log: Array<{ id: string; rating: Rating }>; mode: 'learn' | 'review'; total: number }) {
  const app = useApp();
  const today = todayStr();
  const counts: Record<Rating, number> = { again: 0, hard: 0, medium: 0, easy: 0 };
  const finalRating = new Map<string, Rating>();
  for (const l of log) {
    counts[l.rating]++;
    finalRating.set(l.id, l.rating);
  }
  const dueLeft = Object.values(app.progress).filter((p) => p.nextReviewDate <= today).length;
  const firstTry = log.length ? Math.round(((log.length - counts.again) / log.length) * 100) : 0;

  if (total === 0) {
    return (
      <div className="session session-empty">
        <div className="empty">
          <div className="empty-mark"><Icon name="check" size={28} /></div>
          <h2>{mode === 'learn' ? 'Bugünün yeni kelimeleri bitti' : 'Tekrar edilecek kelime yok'}</h2>
          <p>{mode === 'learn' ? 'İstersen birkaç kelime daha ekleyebilirsin.' : 'Yarın yeni tekrarlar gelecek.'}</p>
          <div className="stack">
            {mode === 'learn' && (
              <button type="button" className="btn btn-primary btn-block" onClick={() => { actions.moreToday(5); navigate('/learn', true); }}>
                Bugün biraz daha (+5)
              </button>
            )}
            <button type="button" className="btn btn-ghost btn-block" onClick={() => navigate('/')}>Ana sayfaya dön</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="session summary fade-in">
      <header className="summary-head">
        <p className="eyebrow">{mode === 'learn' ? 'Öğrenme oturumu' : 'Tekrar oturumu'} tamamlandı</p>
        <h1 className="display">{total} kelime</h1>
        <p className="muted">{log.length} değerlendirme · ilk denemede hatırlama oranı %{firstTry}</p>
      </header>

      <div className="summary-ratings">
        {RATINGS.map((r) => (
          <div key={r} className={`sr sr-${r}`}>
            <span className="sr-n">{counts[r]}</span>
            <span className="sr-l">{RATING_LABELS[r]}</span>
          </div>
        ))}
      </div>

      <ul className="summary-list">
        {[...finalRating.keys()].map((id) => {
          const w = getWord(id)!;
          const p = app.progress[id];
          return (
            <li key={id}>
              <button type="button" className="row-link" onClick={() => navigate(`/word/${encodeURIComponent(id)}`)}>
                <span className="row-main">
                  <span className="row-word" lang="en">{w.word}</span>
                  <span className="row-sub">{w.definitionTr}</span>
                </span>
                <span className="row-side">{p ? relativeDay(p.nextReviewDate, today) : ''}</span>
              </button>
            </li>
          );
        })}
      </ul>

      <div className="stack summary-actions">
        {mode === 'learn' && dueLeft > 0 && (
          <button type="button" className="btn btn-primary btn-block" onClick={() => navigate('/review/session', true)}>
            Tekrarlara geç ({dueLeft})
          </button>
        )}
        <button type="button" className={`btn btn-block ${mode === 'learn' && dueLeft > 0 ? 'btn-ghost' : 'btn-primary'}`} onClick={() => navigate('/practice')}>
          <Icon name="mic" size={18} /> Konuşma pratiğine geç
        </button>
        <button type="button" className="btn btn-ghost btn-block" onClick={() => navigate('/')}>Ana sayfaya dön</button>
      </div>
    </div>
  );
}
