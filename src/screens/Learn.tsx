import { useState } from 'react';
import { StudySession } from '../components/StudySession';
import { todayStr } from '../lib/date';
import { getState, useApp } from '../lib/store';

export function Learn() {
  const app = useApp();
  const key = `${app.daily?.date}:${app.daily?.extra}`;
  return <LearnInner key={key} />;
}

function LearnInner() {
  // Oturum listesi bir kez, açılışta belirlenir.
  const [ids] = useState(() => {
    const s = getState();
    const today = todayStr();
    return s.daily?.date === today ? s.daily.wordIds.filter((id) => !s.progress[id]) : [];
  });
  return <StudySession ids={ids} mode="learn" title="Yeni kelimeler" />;
}
