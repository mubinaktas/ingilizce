# Kelime Defteri

B1 seviyesindeki bir İngilizce öğrencisi için hazırlanmış, telefonda çalışan sade bir kelime ve konuşma uygulaması (PWA).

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

Kelimeler `src/data/words-*.json` dosyalarından derleme sırasında okunur, birleştirilir ve `id`'ye göre tekilleştirilir. Yeni kelime eklemek için bu kalıba uyan yeni bir dosya eklemek yeterli (biçim: `src/types.ts` içindeki `Word`). Hiç dosya yoksa geliştirme için `src/data/dev-sample.json` kullanılır.

## Yapı

```
src/
  lib/        srs.ts (aralıklı tekrar), store.ts, storage.ts (sürümlü kayıt + göç),
              daily.ts (günün seti), tts.ts, speech.ts (tanıma + LCS karşılaştırma), ...
  screens/    Home, Learn, Review, Practice, Stats, Settings, WordList
  components/ WordCard (3B çevrilen kart), StudySession, RatingBar, TabBar, ...
scripts/      icon.svg + generate-icons.mjs (PNG ikonlar)
```
