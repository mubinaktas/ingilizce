import type { Rating } from '../types';
import { RATINGS, RATING_LABELS, formatInterval } from '../lib/srs';

interface Props {
  intervals: Record<Rating, number>;
  onRate: (r: Rating) => void;
  disabled?: boolean;
}

export function RatingBar({ intervals, onRate, disabled }: Props) {
  return (
    <div className="rating-bar" role="group" aria-label="Kelimeyi ne kadar iyi hatırladın?">
      {RATINGS.map((r, i) => (
        <button key={r} type="button" className={`rate rate-${r}`} onClick={() => onRate(r)} disabled={disabled}>
          <span className="rate-label">{RATING_LABELS[r]}</span>
          <span className="rate-int">{formatInterval(intervals[r])}</span>
          <kbd className="rate-key" aria-hidden="true">{i + 1}</kbd>
        </button>
      ))}
    </div>
  );
}
