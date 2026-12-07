import { useEffect } from 'react';
import { TabBar } from './components/TabBar';
import { todayStr } from './lib/date';
import { isPastReminder, showLocalNotification } from './lib/reminder';
import { useRoute } from './lib/router';
import { isDue } from './lib/srs';
import { studiedOn } from './lib/stats';
import { actions, getState, refreshDay, useApp } from './lib/store';
import { Home } from './screens/Home';
import { Learn } from './screens/Learn';
import { PracticePicker, PracticeWord } from './screens/Practice';
import { Review, ReviewSession } from './screens/Review';
import { Settings } from './screens/Settings';
import { Stats } from './screens/Stats';
import { TutorChat, TutorHome } from './screens/Tutor';
import { WordDetail, WordList } from './screens/WordList';

/** Tema: sistem / açık / koyu — <html data-theme> ve theme-color meta etiketi. */
function useTheme(theme: string) {
  useEffect(() => {
    const root = document.documentElement;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'system' && mq.matches);
      root.dataset.theme = dark ? 'dark' : 'light';
      root.style.colorScheme = dark ? 'dark' : 'light';
      document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', dark ? '#161513' : '#f6f3ec'));
    };
    apply();
    mq.addEventListener?.('change', apply);
    return () => mq.removeEventListener?.('change', apply);
  }, [theme]);
}

/** Uygulama açıldığında / öne geldiğinde: günü yenile, gerekirse hatırlatma bildirimi göster. */
function useForegroundChecks() {
  useEffect(() => {
    const check = () => {
      if (document.visibilityState !== 'visible') return;
      refreshDay();
      const s = getState();
      const today = todayStr();
      if (isPastReminder(s.settings) && !studiedOn(s.activity, today) && s.lastNotified !== today) {
        const due = Object.values(s.progress).filter((p) => isDue(p, today)).length;
        const fresh = (s.daily?.wordIds ?? []).filter((id) => !s.progress[id]).length;
        showLocalNotification(
          'Bugün henüz çalışmadın',
          `${fresh} yeni kelime${due ? ` ve ${due} tekrar` : ''} seni bekliyor.`,
        ).then((ok) => ok && actions.markNotified());
      }
    };
    check();
    document.addEventListener('visibilitychange', check);
    const t = window.setInterval(check, 60_000);
    return () => {
      document.removeEventListener('visibilitychange', check);
      window.clearInterval(t);
    };
  }, []);
}

export default function App() {
  const app = useApp();
  const { parts, path } = useRoute();
  useTheme(app.settings.theme);
  useForegroundChecks();

  const section = parts[0] ?? '';
  const today = todayStr();
  const due = Object.values(app.progress).filter((p) => isDue(p, today)).length;
  const fullscreen = section === 'learn' || (section === 'review' && parts[1] === 'session') || (section === 'talk' && parts[1] === 's');

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [path]);

  let screen: React.ReactNode;
  switch (section) {
    case 'learn':
      screen = <Learn />;
      break;
    case 'review':
      screen = parts[1] === 'session' ? <ReviewSession /> : <Review />;
      break;
    case 'practice':
      screen = parts[1] ? <PracticeWord key={parts[1]} id={parts[1]} mode={parts[2]} /> : <PracticePicker />;
      break;
    case 'talk':
      screen = parts[1] === 's' && parts[2] ? <TutorChat key={parts[2]} id={parts[2]} /> : <TutorHome />;
      break;
    case 'stats':
      screen = <Stats />;
      break;
    case 'settings':
      screen = <Settings />;
      break;
    case 'words':
      screen = <WordList />;
      break;
    case 'word':
      screen = <WordDetail key={parts[1]} id={parts[1] ?? ''} />;
      break;
    default:
      screen = <Home />;
  }

  return (
    <div className={`app ${fullscreen ? 'is-fullscreen' : ''}`}>
      <main className="main">{screen}</main>
      {!fullscreen && <TabBar section={section} badge={due} />}
    </div>
  );
}
