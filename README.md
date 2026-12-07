# Kelime Defteri

A1'den C2'ye her seviyedeki İngilizce öğrencisi için hazırlanmış (varsayılan B1), telefonda çalışan sade bir kelime ve konuşma uygulaması (PWA).

- **Her gün yeni kelimeler** (varsayılan 8, ayarlardan 3–20): Türkçe anlam, İngilizce tanım, IPA, gerçek bir makaleden kısa örnek cümle ve kaynak bağlantısı, eş/zıt anlamlılar.
- **Aralıklı tekrar** (SM-2 benzeri): Tekrar / Zor / Orta / Kolay; her butonun altında bir sonraki tekrar aralığı görünür.
- **Konuşma pratiği**: cümleyi dinle (yavaş/normal, İngiliz/Amerikan ses), sesli oku ve tarayıcının konuşma tanımasıyla kelime kelime karşılaştır, kendi cümleni yaz ve sakla.
- **İstatistikler**: seri, 12 haftalık etkinlik haritası, son 14 gün, değerlendirme dağılımı, konulara göre ilerleme.
- Sunucu yok: tüm veriler telefonda (localStorage) saklanır, internet olmadan da çalışır. Ayarlar'dan JSON yedek alınabilir.

Adres: https://mubinaktas.github.io/ingilizce/

## Telefona kurulum

**iPhone (Safari):** Adresi Safari'de aç → alttaki **Paylaş** düğmesi → **Ana Ekrana Ekle** → **Ekle**. Uygulamayı artık ana ekrandaki "Kelime" simgesinden aç.

**Android (Chrome):** Adresi Chrome'da aç → sağ üstteki **⋮** menüsü → **Uygulamayı yükle** (veya **Ana ekrana ekle**) → **Yükle**.

> Not: Konuşma tanıma (Tekrarla) en iyi Android'de Chrome'da çalışır. iPhone'da Safari'de çalışabilir, ancak ana ekrana eklenmiş uygulamada desteklenmeyebilir; bu durumda "Sesini kaydet" ile kendi sesini dinleyerek pratik yapabilirsin. Hatırlatma bildirimleri sunucu olmadığı için yalnızca uygulama açıldığında gösterilir.

## Yerelde çalıştırma

Node.js 22 gerekir.

```bash
npm install
npm run dev       # geliştirme sunucusu: http://localhost:5173/ingilizce/
npm run build     # üretim derlemesi (dist/)
npm run preview   # derlemeyi önizle
```

Aynı Wi-Fi'deki telefondan denemek için: `npm run dev -- --host` ve telefonda bilgisayarın IP adresi ile `/ingilizce/` yolunu aç.

## Kelime bankası

~8 650 kelime, CEFR seviyelerine göre: A1 1062 · A2 1241 · B1 2146 · B2 2416 · C1 913 · C2 873.
Seviye Ayarlar'dan seçilir (varsayılan B1; "Karışık" tüm seviyelerden dönüşümlü getirir). Bir seviye içinde
önce elle seçilmiş kelimeler, sonra en sık kullanılanlar gelir.

- `src/data/levels/<SEVİYE>.json` — `scripts/build-wordbank.mjs` ile üretilir; her seviye ayrı bir parça olarak
  dinamik `import()` ile yüklenir ve service worker ile çevrimdışı önbelleğe alınır. Alan adları kısadır
  (`w` kelime, `tr` Türkçe, `en`/`en2` İngilizce tanım, `ex`/`et`/`ei` Tatoeba cümlesi, çevirisi ve kimliği,
  `f` elle seçilmiş, `r` sıklık sırası…); `src/lib/words.ts` bunları `Word` tipine çevirir.
- `src/data/words-*.json` — elle seçilmiş ~217 kelime (gerçek makale cümleleriyle). Derleyici bunları birleştirir;
  çakışmada bunlar kazanır, seviyeleri listeden alınır.
- Yeniden üretmek için: `node scripts/build-wordbank.mjs` (indirmeler `/tmp/wordbank-cache` altına; repoya girmez).

### Veri kaynakları ve lisanslar

Hiçbir çeviri ya da cümle elle yazılmamıştır; kaynaklarda olmayan alan boş bırakılır.

| Ne | Kaynak | Lisans |
|---|---|---|
| A1–B2 seviyeleri | [CEFR-J Wordlist 1.5](https://www.cefr-j.org/) — Yukio Tono, Tokyo University of Foreign Studies ([Open Language Profiles](https://github.com/openlanguageprofiles/olp-en-cefrj) üzerinden) | Atıfla araştırma ve ticari kullanım serbest |
| C1–C2 seviyeleri | [Octanove Vocabulary Profile C1/C2 1.0](https://github.com/openlanguageprofiles/olp-en-cefrj) — Octanove Labs | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| Türkçe anlamlar, İngilizce tanımlar, ABD IPA'sı, sıklık sırası, çekimler | [Wiktionary](https://en.wiktionary.org/) katkıcıları; kaikki.org/wiktextract çıktısı, npm'deki [@langle/en-tr](https://www.npmjs.com/package/@langle/en-tr) 2026.1206.1, [@langle/en](https://www.npmjs.com/package/@langle/en) 2026.1205.0, [@langle/en-defs](https://www.npmjs.com/package/@langle/en-defs) 2026.1206.3 paketleri üzerinden (paketlerdeki yapay zekâ ile yazılmış anlamlar **atlanır**). Sıklık listesi Leipzig Corpora Collection (CC BY 4.0) verisi de içerir. | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| Yedek İngilizce tanımlar, eş/zıt anlamlılar, İngiliz IPA'sı | [Open English WordNet](https://github.com/globalwordnet/english-wordnet) (Princeton WordNet'ten türetilmiş) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) + WordNet License |
| Örnek cümleler ve Türkçe çevirileri | [Tatoeba](https://tatoeba.org/) katkıcıları (her cümle kendi sayfasına bağlanır) | [CC BY 2.0 FR](https://creativecommons.org/licenses/by/2.0/fr/) |
| Elle seçilmiş kelimelerin makale cümleleri | VOA Learning English vb. kısa alıntılar | Telif sahiplerine ait |

**Veri lisansı:** `src/data/levels/` altındaki derlenmiş kelime bankası, CC BY-SA kaynaklarının "aynı lisansla
paylaş" şartı gereği [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) lisanslıdır (Tatoeba
cümleleri CC BY 2.0 FR koşullarıyla). Veriler seçilmiş, kısaltılmış ve birleştirilmiştir. Uygulama içinde
Ayarlar → "Kaynaklar ve lisanslar" bölümünde de atıflar yer alır.

## Yapı

```
src/
  lib/        srs.ts (aralıklı tekrar), store.ts, storage.ts (sürümlü kayıt + göç),
              daily.ts (günün seti), tts.ts, speech.ts (tanıma + LCS karşılaştırma), ...
  screens/    Home, Learn, Review, Practice, Stats, Settings, WordList
  components/ WordCard (3B çevrilen kart), StudySession, RatingBar, TabBar, ...
scripts/      icon.svg + generate-icons.mjs (PNG ikonlar)
```
