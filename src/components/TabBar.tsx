import { navigate } from '../lib/router';
import { Icon, type IconName } from './Icon';

const TABS: Array<{ path: string; label: string; icon: IconName; match: string[] }> = [
  { path: '/', label: 'Bugün', icon: 'home', match: ['', 'learn', 'word', 'stats'] },
  { path: '/review', label: 'Tekrar', icon: 'repeat', match: ['review'] },
  { path: '/talk', label: 'Konuş', icon: 'chat', match: ['talk'] },
  { path: '/practice', label: 'Pratik', icon: 'mic', match: ['practice'] },
  { path: '/settings', label: 'Ayarlar', icon: 'settings', match: ['settings', 'words'] },
];

export function TabBar({ section, badge }: { section: string; badge: number }) {
  return (
    <nav className="tabbar" aria-label="Ana menü">
      {TABS.map((t) => {
        const on = t.match.includes(section);
        return (
          <button
            key={t.path}
            type="button"
            className={`tab ${on ? 'is-on' : ''}`}
            aria-current={on ? 'page' : undefined}
            onClick={() => {
              if (on && section === t.match[0]) window.scrollTo({ top: 0, behavior: 'smooth' });
              else navigate(t.path);
            }}
          >
            <span className="tab-icon">
              <Icon name={t.icon} size={23} />
              {t.path === '/review' && badge > 0 && <span className="tab-badge">{badge > 99 ? '99+' : badge}</span>}
            </span>
            <span className="tab-label">{t.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
