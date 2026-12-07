import { useEffect, useRef, useState } from 'react';
import { MODEL_OPTIONS, TutorError, cleanKey, testKey, updateAi, useAi } from '../lib/tutor';
import { Icon } from './Icon';

/** Ayarlar > "Yapay zeka konuşma partneri" bölümü. */
export function TutorSettings() {
  const ai = useAi();
  const [show, setShow] = useState(false);
  const [keyDraft, setKeyDraft] = useState(ai.apiKey);
  const [test, setTest] = useState<{ state: 'idle' | 'busy' | 'ok' | 'err'; msg?: string }>({ state: 'idle' });
  const ref = useRef<HTMLElement>(null);
  const known = MODEL_OPTIONS.some((m) => m.id === ai.model);
  const [custom, setCustom] = useState(!known);

  useEffect(() => {
    if (window.location.hash.startsWith('#/settings/ai')) {
      window.setTimeout(() => ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
    }
  }, []);

  const saveKey = (v: string) => {
    setKeyDraft(v);
    updateAi({ apiKey: cleanKey(v) });
    setTest({ state: 'idle' });
  };

  const runTest = async () => {
    setTest({ state: 'busy' });
    try {
      await testKey();
      setTest({ state: 'ok', msg: `Anahtar çalışıyor (${ai.model}).` });
    } catch (e) {
      setTest({ state: 'err', msg: e instanceof TutorError ? e.message : 'Test başarısız.' });
    }
  };

  return (
    <section className="group" id="ai" ref={ref}>
      <h2 className="group-title">Yapay zeka konuşma partneri</h2>
      <p className="help pad">
        “Konuş” ekranındaki partner, Google'ın Gemini modelini kullanır. Ücretsiz bir API anahtarıyla çalışır; ücret
        ödemezsin, kredi kartı gerekmez.
      </p>

      <div className="field">
        <label htmlFor="ai-key" className="field-label">Gemini API anahtarı</label>
        <div className="key-row">
          <input
            id="ai-key"
            className="text-input"
            type={show ? 'text' : 'password'}
            placeholder="AQ.… veya AIza…"
            value={keyDraft}
            onChange={(e) => saveKey(e.target.value)}
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
          />
          <button type="button" className="icon-btn" onClick={() => setShow((s) => !s)} aria-label={show ? 'Anahtarı gizle' : 'Anahtarı göster'}>
            <Icon name={show ? 'eyeOff' : 'eye'} size={20} />
          </button>
        </div>
        <div className="row-actions">
          <button type="button" className="btn btn-ghost btn-sm" onClick={runTest} disabled={!ai.apiKey || test.state === 'busy'}>
            {test.state === 'busy' ? 'Deneniyor…' : 'Anahtarı dene'}
          </button>
          {ai.apiKey && (
            <button
              type="button"
              className="btn btn-text btn-sm"
              onClick={() => {
                if (window.confirm('Anahtar bu cihazdan silinsin mi?')) saveKey('');
              }}
            >
              Sil
            </button>
          )}
        </div>
        {ai.apiKey && (
          <p className="small muted">
            Kayıtlı anahtar: <code>{ai.apiKey.slice(0, 4)}…{ai.apiKey.slice(-3)}</code> · {ai.apiKey.length} karakter
          </p>
        )}
        {test.state === 'ok' && <p className="ok small"><Icon name="check" size={15} /> {test.msg}</p>}
        {test.state === 'err' && <p className="error small" role="alert">{test.msg}</p>}
      </div>

      <details className="field howto" open={!ai.apiKey}>
        <summary className="field-label">Ücretsiz anahtar nasıl alınır? (2 dakika)</summary>
        <ol className="steps">
          <li>
            Telefonun tarayıcısında{' '}
            <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer">
              aistudio.google.com/apikey <Icon name="external" size={13} />
            </a>{' '}
            adresini aç.
          </li>
          <li>Google hesabınla giriş yap. İlk girişte kullanım şartlarını onayla (18 yaş üstü olmalısın).</li>
          <li><strong>“Create API key”</strong> (API anahtarı oluştur) düğmesine dokun. Proje sorarsa varsayılanı seç.</li>
          <li>Oluşan, <code>AQ.</code> (veya eski tip <code>AIza</code>) ile başlayan anahtarı <strong>kopyala</strong>.</li>
          <li>Buraya, yukarıdaki kutuya yapıştır ve <strong>“Anahtarı dene”</strong>ye dokun.</li>
        </ol>
        <p className="help">
          Faturalandırma (billing) açmana gerek yok; açmadığın sürece hiçbir ücret çıkmaz. Ücretsiz katmanda günlük ve
          dakikalık istek sınırı vardır; dolarsa ertesi gün yenilenir ya da aşağıdan başka bir modele geçebilirsin.
        </p>
      </details>

      <div className="field">
        <label htmlFor="ai-model" className="field-label">Model</label>
        <select
          id="ai-model"
          className="select"
          value={custom ? '__custom' : ai.model}
          onChange={(e) => {
            if (e.target.value === '__custom') setCustom(true);
            else {
              setCustom(false);
              updateAi({ model: e.target.value });
              setTest({ state: 'idle' });
            }
          }}
        >
          {MODEL_OPTIONS.map((m) => (
            <option key={m.id} value={m.id}>{m.label}</option>
          ))}
          <option value="__custom">Diğer (model adını yaz)</option>
        </select>
        {custom ? (
          <input
            className="text-input"
            placeholder="ör. gemini-3.5-flash-lite"
            defaultValue={known ? '' : ai.model}
            onBlur={(e) => e.target.value.trim() && updateAi({ model: e.target.value.trim() })}
            autoCapitalize="none"
            spellCheck={false}
          />
        ) : (
          <p className="help">{MODEL_OPTIONS.find((m) => m.id === ai.model)?.note}</p>
        )}
      </div>

      <div className="field">
        <span className="field-label">Hataları ne zaman göstersin?</span>
        <div className="segmented small">
          {([
            ['instant', 'Anında düzelt'],
            ['summary', 'Konuşma sonunda özet'],
          ] as const).map(([k, l]) => (
            <button key={k} type="button" className={ai.style === k ? 'is-on' : ''} aria-pressed={ai.style === k} onClick={() => updateAi({ style: k })}>
              {l}
            </button>
          ))}
        </div>
        <p className="help">
          {ai.style === 'instant'
            ? 'Her cevabının altında hatalar ve telaffuz notları hemen görünür.'
            : 'Sohbet akışı bölünmez; notlar sohbeti bitirince toplu gösterilir (istersen tek tek açabilirsin).'}
        </p>
      </div>

      <div className="field">
        <div className="field-row">
          <label htmlFor="ai-speak">Cevapları sesli oku</label>
          <input id="ai-speak" type="checkbox" className="switch" checked={ai.speakReplies} onChange={(e) => updateAi({ speakReplies: e.target.checked })} />
        </div>
      </div>
      <div className="field">
        <div className="field-row">
          <label htmlFor="ai-tr">Türkçe çeviriyi hep göster</label>
          <input id="ai-tr" type="checkbox" className="switch" checked={ai.showTranslation} onChange={(e) => updateAi({ showTranslation: e.target.checked })} />
        </div>
      </div>

      <div className="field">
        <p className="help">
          <strong>Gizlilik:</strong> Anahtarın yalnızca bu cihazda saklanır ve yedek dosyasına eklenmez. Konuşurken ses
          kaydın ve yazdıkların doğrudan Google'a gönderilir (bu uygulamanın bir sunucusu yoktur). Google, ücretsiz
          katmanda gönderilen verileri ürünlerini geliştirmek için kullanabilir ve insanlar tarafından incelenebilir; bu
          yüzden kişisel ya da gizli bilgi paylaşma. Telaffuz geri bildirimi yapay zekanın tahminidir.
        </p>
      </div>
    </section>
  );
}
