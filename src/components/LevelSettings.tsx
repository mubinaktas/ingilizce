import type { Level } from '../types';
import { actions, useApp } from '../lib/store';
import { LEVELS, LEVEL_NAMES, type LevelChoice, WORDS, WORDS_BY_LEVEL } from '../lib/words';
import { Icon } from './Icon';

/** Ayarlar: günlük yeni kelimelerin seviyesi (A1 → C2 ya da karışık). */
export function LevelPicker() {
  const app = useApp();
  const cur = app.settings.level;
  const learnedIn = (list: { id: string }[]) => list.reduce((n, w) => n + (app.progress[w.id] ? 1 : 0), 0);
  const options: Array<{ k: LevelChoice; t: string; s: string; n: number; l: number }> = [
    ...LEVELS.map((l: Level) => ({ k: l, t: l, s: LEVEL_NAMES[l], n: WORDS_BY_LEVEL[l].length, l: learnedIn(WORDS_BY_LEVEL[l]) })),
    { k: 'all', t: 'Karışık', s: 'Tüm seviyeler', n: WORDS.length, l: learnedIn(WORDS) },
  ];
  return (
    <div className="field">
      <div className="field-row">
        <span className="field-label" id="level-label">Seviye</span>
        <span className="field-value">{cur === 'all' ? 'Karışık' : `${cur} · ${LEVEL_NAMES[cur]}`}</span>
      </div>
      <div className="level-grid" role="radiogroup" aria-labelledby="level-label">
        {options.map((o) => (
          <button
            key={o.k}
            type="button"
            role="radio"
            aria-checked={cur === o.k}
            className={`level-opt ${cur === o.k ? 'is-on' : ''} ${o.k === 'all' ? 'is-wide' : ''}`}
            onClick={() => actions.updateSettings({ level: o.k })}
          >
            <span className="level-opt-t">{o.t}</span>
            <span className="level-opt-s">{o.s}</span>
            <span className="level-opt-n">{o.l > 0 ? `${o.l} / ${o.n}` : `${o.n} kelime`}</span>
          </button>
        ))}
      </div>
      <p className="help">
        Günlük yeni kelimeler bu seviyeden gelir: önce elle seçilmiş kelimeler, sonra en sık kullanılanlar.
        Seviyeyi değiştirince bugünün henüz çalışılmamış kelimeleri yenilenir; öğrendiklerin ve tekrarların korunur.
      </p>
    </div>
  );
}

const A = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <a href={href} target="_blank" rel="noopener noreferrer">
    {children} <Icon name="external" size={12} />
  </a>
);

/** Ayarlar: kaynaklar ve lisanslar (CC BY / CC BY-SA atıf gereği). */
export function SourcesSection() {
  return (
    <section className="group">
      <h2 className="group-title">Kaynaklar ve lisanslar</h2>
      <div className="sources pad">
        <p className="help">
          Kelime bankasındaki tüm veriler açık lisanslı kaynaklardan otomatik derlenmiştir; çeviri ya da cümle
          uydurulmamıştır. Bir kelimenin Türkçe karşılığı veya örnek cümlesi kaynaklarda yoksa boş bırakılır.
        </p>
        <ul className="source-list">
          <li>
            <strong>Seviyeler A1–B2:</strong> <A href="https://www.cefr-j.org/">CEFR-J Wordlist 1.5</A> — Yukio Tono,
            Tokyo Yabancı Diller Üniversitesi (Tono Laboratory). Atıf vererek ücretsiz kullanılabilir.
          </li>
          <li>
            <strong>Seviyeler C1–C2:</strong> <A href="https://github.com/openlanguageprofiles/olp-en-cefrj">Octanove Vocabulary Profile C1/C2 1.0</A> — Octanove Labs.
            Lisans: <A href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</A>.
          </li>
          <li>
            <strong>Türkçe anlamlar, İngilizce tanımlar, telaffuz (IPA), sıklık:</strong>{' '}
            <A href="https://en.wiktionary.org/">Wiktionary</A> katkıcıları (kaikki.org / wiktextract çıktısı;{' '}
            <A href="https://www.npmjs.com/package/@langle/en-tr">@langle/en-tr</A>, @langle/en, @langle/en-defs paketleri
            üzerinden). Lisans: <A href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</A>. Sıklık sırası
            ayrıca Leipzig Corpora Collection (CC BY 4.0) verisi içerir. Paketlerdeki yapay zekâ ile yazılmış anlamlar kullanılmamıştır.
          </li>
          <li>
            <strong>Yedek İngilizce tanımlar, eş/zıt anlamlılar, İngiliz telaffuzu:</strong>{' '}
            <A href="https://en-word.net/">Open English WordNet</A> — Open English WordNet ekibi ve Princeton WordNet
            (Princeton University). Lisans: <A href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</A> ve WordNet License.
          </li>
          <li>
            <strong>Örnek cümleler ve Türkçe çevirileri:</strong> <A href="https://tatoeba.org/">Tatoeba</A> katkıcıları.
            Lisans: <A href="https://creativecommons.org/licenses/by/2.0/fr/">CC BY 2.0 FR</A>. Her cümlenin altındaki bağlantı,
            yazarlarının listelendiği Tatoeba sayfasına gider.
          </li>
          <li>
            <strong>Elle seçilmiş ~200 kelimenin makale cümleleri:</strong> VOA Learning English ve diğer kaynak sitelerden kısa
            alıntılardır; her cümlede kaynağa bağlantı vardır, telifleri sahiplerine aittir.
          </li>
        </ul>
        <p className="help">
          Bu verilerden derlenen kelime bankası (<code>src/data/levels</code>), CC BY-SA "aynı lisansla paylaş" şartı gereği{' '}
          <A href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</A> lisansıyla paylaşılır. Veriler
          değiştirilmiştir: seçilmiş, kısaltılmış ve birleştirilmiştir.
        </p>
      </div>
    </section>
  );
}
