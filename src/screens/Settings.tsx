import { useRef, useState } from 'react';
import { Icon } from '../components/Icon';
import { LevelPicker, SourcesSection } from '../components/LevelSettings';
import { TutorSettings } from '../components/TutorSettings';
import { todayStr } from '../lib/date';
import {
  isPastReminder, notificationPermission, requestNotificationPermission, showLocalNotification,
} from '../lib/reminder';
import { navigate } from '../lib/router';
import { type Theme, exportJson, parseImport } from '../lib/storage';
import { actions, getState, useApp } from '../lib/store';
import { speak, ttsSupported, useVoices } from '../lib/tts';
import { restoreTutorFromBackup } from '../lib/tutor';
import { USING_SAMPLE, WORDS } from '../lib/words';

const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isStandalone = () =>
  window.matchMedia?.('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;

export function Settings() {
  const app = useApp();
  const s = app.settings;
  const voices = useVoices();
  const [perm, setPerm] = useState(notificationPermission());
  const [msg, setMsg] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const flash = (m: string) => {
    setMsg(m);
    window.setTimeout(() => setMsg(''), 3500);
  };

  const doExport = () => {
    const blob = new Blob([exportJson(getState())], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kelime-defteri-${todayStr()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 2000);
    flash('Yedek dosyası indirildi.');
  };

  const doImport = async (f: File | undefined) => {
    if (!f) return;
    try {
      const txt = await f.text();
      const next = parseImport(txt, todayStr());
      const n = Object.keys(next.progress).length;
      if (window.confirm(`Bu yedekte ${n} kelimelik ilerleme var. Mevcut verilerin yerine geçsin mi?`)) {
        actions.replaceAll(next);
        restoreTutorFromBackup(txt);
        flash('Yedek geri yüklendi.');
      }
    } catch (e) {
      flash((e as Error).message || 'Dosya okunamadı.');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const reset = () => {
    if (!window.confirm('Tüm ilerleme, cümleler, istatistikler ve ayarlar silinecek. Emin misin?')) return;
    if (!window.confirm('Bu işlem geri alınamaz. Önce yedek almak isteyebilirsin. Silinsin mi?')) return;
    actions.resetAll();
    flash('Tüm veriler sıfırlandı.');
  };

  const askPermission = async () => {
    const p = await requestNotificationPermission();
    setPerm(p);
    if (p === 'granted') {
      const ok = await showLocalNotification('Kelime Defteri', 'Bildirimler açık. Hatırlatma saatinden sonra uygulamayı açtığında haber vereceğim.');
      if (!ok) flash('İzin verildi ancak bu cihaz yerel bildirim göstermedi.');
    }
  };

  const sortedVoices = [...voices].sort((a, b) => a.lang.localeCompare(b.lang) || a.name.localeCompare(b.name));

  return (
    <div className="screen fade-in">
      <header className="page-head">
        <p className="eyebrow">Tercihler</p>
        <h1 className="display">Ayarlar</h1>
      </header>

      {msg && <div className="toast" role="status">{msg}</div>}

      <section className="group">
        <h2 className="group-title">Günlük çalışma</h2>
        <div className="field">
          <div className="field-row">
            <label htmlFor="daily">Günlük yeni kelime</label>
            <span className="field-value">{s.dailyCount}</span>
          </div>
          <input
            id="daily"
            type="range"
            min={3}
            max={20}
            step={1}
            value={s.dailyCount}
            onChange={(e) => actions.updateSettings({ dailyCount: Number(e.target.value) })}
          />
          <p className="help">Bugünün setinde henüz çalışılmamış kelimeler de bu sayıya göre güncellenir.</p>
        </div>
        <button type="button" className="field field-link" onClick={() => navigate('/words')}>
          <span>
            <span className="field-label">Kelime listesi</span>
            <span className="help">{WORDS.length} kelime{USING_SAMPLE ? ' (örnek veri)' : ''} · ara, seviyeye ya da konuya göre süz</span>
          </span>
          <Icon name="chevronRight" size={18} />
        </button>
        <LevelPicker />
      </section>

      <section className="group">
        <h2 className="group-title">Hatırlatma</h2>
        <div className="field">
          <div className="field-row">
            <label htmlFor="rem-on">Günlük hatırlatma</label>
            <input
              id="rem-on"
              type="checkbox"
              className="switch"
              checked={s.reminderEnabled}
              onChange={(e) => actions.updateSettings({ reminderEnabled: e.target.checked })}
            />
          </div>
        </div>
        {s.reminderEnabled && (
          <>
            <div className="field">
              <div className="field-row">
                <label htmlFor="rem-time">Saat</label>
                <input
                  id="rem-time"
                  type="time"
                  className="time-input"
                  value={s.reminderTime}
                  onChange={(e) => e.target.value && actions.updateSettings({ reminderTime: e.target.value })}
                />
              </div>
            </div>
            <div className="field">
              <div className="field-row">
                <span className="field-label">Bildirim izni</span>
                {perm === 'granted' ? (
                  <span className="field-value ok">Açık</span>
                ) : perm === 'denied' ? (
                  <span className="field-value">Reddedildi</span>
                ) : perm === 'unsupported' ? (
                  <span className="field-value">Desteklenmiyor</span>
                ) : (
                  <button type="button" className="btn btn-ghost btn-sm" onClick={askPermission}>İzin ver</button>
                )}
              </div>
              <p className="help">
                Bu uygulamanın sunucusu yok; bu yüzden telefon kapalıyken ya da uygulama açılmadan belirli bir saatte
                bildirim gönderemez. Bunun yerine: hatırlatma saatinden sonra uygulamayı açtığında, o gün henüz
                çalışmadıysan ana sayfada bir uyarı görürsün{perm === 'granted' ? ' ve bir bildirim alırsın' : ''}.
                {isIOS() && !isStandalone() && ' iPhone\'da bildirimler yalnızca ana ekrana eklenmiş uygulamada (iOS 16.4+) çalışır.'}
                {' '}Her gün düzenli hatırlatma için telefonunun Saat/Anımsatıcılar uygulamasında bir alarm kurman en güvenilir yol.
              </p>
              {isPastReminder(s) && <p className="help">Bugünün hatırlatma saati geçti.</p>}
            </div>
          </>
        )}
      </section>

      <TutorSettings />

      <section className="group">
        <h2 className="group-title">Ses</h2>
        {!ttsSupported ? (
          <p className="help pad">Bu tarayıcı sesli okumayı desteklemiyor.</p>
        ) : (
          <>
            <div className="field">
              <div className="field-row">
                <span className="field-label">Aksan</span>
                <div className="segmented small">
                  {(['en-GB', 'en-US'] as const).map((a) => (
                    <button key={a} type="button" className={s.accent === a ? 'is-on' : ''} aria-pressed={s.accent === a} onClick={() => actions.updateSettings({ accent: a, voiceURI: null })}>
                      {a === 'en-GB' ? 'İngiliz' : 'Amerikan'}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div className="field">
              <label htmlFor="voice" className="field-label">Ses</label>
              <select
                id="voice"
                className="select"
                value={s.voiceURI ?? ''}
                onChange={(e) => actions.updateSettings({ voiceURI: e.target.value || null })}
              >
                <option value="">Otomatik (en iyi {s.accent === 'en-GB' ? 'İngiliz' : 'Amerikan'} sesi)</option>
                {sortedVoices.map((v) => (
                  <option key={v.voiceURI} value={v.voiceURI}>
                    {v.name} ({v.lang})
                  </option>
                ))}
              </select>
              {voices.length === 0 && <p className="help">Sesler yükleniyor ya da cihazda İngilizce ses yok.</p>}
            </div>
            <div className="field">
              <div className="field-row">
                <span className="field-label">Okuma hızı</span>
                <div className="segmented small">
                  {[0.7, 0.85, 1].map((r) => (
                    <button key={r} type="button" className={s.rate === r ? 'is-on' : ''} aria-pressed={s.rate === r} onClick={() => actions.updateSettings({ rate: r })}>
                      {r === 1 ? 'Normal' : r === 0.85 ? 'Orta' : 'Yavaş'}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div className="field">
              <button
                type="button"
                className="btn btn-ghost btn-block"
                onClick={() => speak('Practice makes perfect. Learning a little every day really adds up.', { rate: s.rate, accent: s.accent, voiceURI: s.voiceURI, key: 'test' })}
              >
                <Icon name="speaker" size={18} /> Sesi dene
              </button>
            </div>
          </>
        )}
      </section>

      <section className="group">
        <h2 className="group-title">Görünüm</h2>
        <div className="field">
          <div className="field-row">
            <span className="field-label">Tema</span>
            <div className="segmented small">
              {([
                ['system', 'Sistem'],
                ['light', 'Açık'],
                ['dark', 'Koyu'],
              ] as Array<[Theme, string]>).map(([t, l]) => (
                <button key={t} type="button" className={s.theme === t ? 'is-on' : ''} aria-pressed={s.theme === t} onClick={() => actions.updateSettings({ theme: t })}>
                  {l}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="group">
        <h2 className="group-title">Veriler</h2>
        <p className="help pad">Tüm ilerlemen yalnızca bu cihazda, tarayıcının hafızasında saklanır. Telefon değiştirmeden ya da tarayıcı verilerini silmeden önce yedek al.</p>
        <div className="field">
          <button type="button" className="btn btn-ghost btn-block" onClick={doExport}>
            <Icon name="download" size={18} /> Yedeği dışa aktar (JSON)
          </button>
        </div>
        <div className="field">
          <button type="button" className="btn btn-ghost btn-block" onClick={() => fileRef.current?.click()}>
            <Icon name="upload" size={18} /> Yedekten geri yükle
          </button>
          <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => doImport(e.target.files?.[0])} />
        </div>
        <div className="field">
          <button type="button" className="btn btn-danger btn-block" onClick={reset}>
            <Icon name="trash" size={18} /> Tüm verileri sıfırla
          </button>
        </div>
      </section>

      <SourcesSection />

      <p className="colophon">
        Kelime Defteri · A1–C2 İngilizce · Çevrimdışı çalışır
        <br />
        Kelime verileri CC BY-SA 4.0; ayrıntılar için yukarıdaki "Kaynaklar ve lisanslar" bölümüne bak.
      </p>
    </div>
  );
}
