# Countershift — iPhone, iPad ve Mac

Hiçbir yere gönderilmedi.

## Bu klasörde
| Dosya | Ne |
|---|---|
| `Countershift.xcodeproj` | iPhone, iPad ve Mac için tek Xcode projesi |
| `Countershift/` | Uygulama kodu, oyunun dosyaları, ikonlar, gizlilik bildirimi |
| `Mac-deneme/Countershift.app` | Mac'te çift tıklayıp deneyebileceğin sürüm (mağazaya bu gitmez) |
| `screenshots/` | Mağaza ekran görüntüleri |
| `store-listing.md` | App Store Connect'e yapıştırılacak metinler ve cevaplar |
| `privacy.html` | Gizlilik ve destek sayfası (destek için GitHub sayfasına bağlanıyor, e-posta yazmıyor) |

## Neler denendi, neler denenmedi
- **iPhone 17 Pro Max simülatörü (iOS 26.5):** derlendi ve çalıştı. 3D sahne, İngilizce açılış, hamle,
  kazanma kartı, uygulamayı yeniden açınca kaydın korunması, dik ve yan ekran.
- **iPad Pro 13" simülatörü:** açıldı, dik ekranda tam genişlik.
- **Mac:** Xcode ile derlendi, korumalı alanda (sandbox) açılıp kapanmadan çalıştı.
- **Denenmedi:** gerçek iPhone'da uygulama, titreşim, ses; yan ekranda iPad. Telefondaki iOS 27'yi
  Xcode 26.6 desteklemediği için doğrudan kurulamadı (daha yeni Xcode ya da TestFlight gerekir).
- iPhone ve iPad ekran görüntüleri simülatörde çalışan gerçek uygulamadan alındı; Mac'inkiler aynı oyun
  kodundan Mac'te çizildi.
- **Gönderim türü arşiv** (iOS, imzasız) hatasız oluştu. İmzalı arşiv ve yükleme ücretli üyelik ister.

## Senin yapacakların
1. **Apple Developer Program** üyeliği (yıllık ücretli).
2. `Countershift.xcodeproj` → *Signing & Capabilities* → ücretli üyeliğin **Team**'ini seç.
3. Gönderilecek paket: hedef *Any iOS Device* → **Product → Archive** → *Distribute App*.
   Aynısını *Any Mac* hedefiyle Mac için yap.
4. App Store Connect'te uygulama kaydını aç, `store-listing.md` içindekileri doldur.
5. Göndermeden önce **TestFlight** ile kendi telefonunda dene.

Son gönderim düğmesine birlikte bakalım.

## Bilmen gereken riskler
- Apple, "yalnızca web sayfası saran" uygulamaları reddedebiliyor (kural 4.2). Oyunumuz tamamen
  çevrimdışı ve uygulamanın içinde olduğu için şansı iyi, ama garanti yok.
- "Countershift" adı mağazada alınmış olabilir; kayıt açarken görürsün.

## Oyunu güncelleyince
`~/Countershift` içinde `node tools/build-apple.js` projeyi yeni oyun dosyalarıyla yeniden kurar.
