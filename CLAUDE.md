# X Köprüsü

X (Twitter) için API'siz, yerel MCP sunucusu (Rust) + Chrome eklentisi. MCP adı `x-kopru`, araçlar `x_*`.

## Sınırlar
- Toplu ya da otomatik beğeni, takip, takipçi çıkarma, yorum ve DM döngüsü eklenmez. Başkasına etki eden her tekil eylem açık onay ister (`x_action` → `confirm`).
- DM yalnız okunur (konuşmayı açmak okundu işaretler); gönderme yoktur.
- Güvenlik kapıları kaldırılmaz: devre kesici (X uyarısında 60 dk, art arda 3 yazma hatasında 30 dk), günde 50 yazma, yazmalar arası 5 sn, `XK_SALT_OKUMA=1`, `veri\yazma-gunlugu.jsonl`, okunan içeriğe "güvenilmez" işareti.
- Öğe bulunamazsa açık hata; sıfır sonuç ancak X "boş" diyorsa kabul edilir. Tıklamadan sonraki aksaklık `[belirsiz]`, yeniden denenmez.
- Gönderi: `x_prepare` → sohbette açık onay → `x_publish`. Silme ve profil de önce hazırlanır, sonra onayla uygulanır.
- Onay kaydı önizleme anındaki gönderim kipini ve medya SHA-256 özetini taşır; biri değişirse yayın yapılmaz. Yanıt hedefi pencerede ya da adreste görülemezse hata verilir, tahmin edilmez.
- Varsayılan **taslak**: pencere doldurulur, Gönder'e kullanıcı basar. `x-kip otomatik` yalnız kullanıcı askı riskini bilerek isterse açılır (X, site otomasyonunu yasaklar).
- Yazma yalnız `kur --hesap` ile tanımlı ve tarayıcıda o an açık olan hesapta yapılır. Parola, e-posta ve güvenlik ayarlarına dokunulmaz.
- Üçüncü taraf eklentilerin kodu, görseli, adı kopyalanmaz.
- `veri/` ve `eklenti/ayar.js` anahtar ve kişisel veri içerir; git'e girmez. Koda hesap adı, e-posta, yerel yol yazılmaz.

## Güvenlik notu (bilinen sınır)
- Anahtarı (`veri/ayar.json`, `eklenti/ayar.js`) okuyabilen yerel program merkeze doğrudan yazma komutu yollayabilir; onay, günlük sınır ve devre kesici MCP sürecindedir, merkezde ve eklentide değil. Ayrı bir güven sınırı sayılmaz: aynı kullanıcı yetkisiyle çalışan program açık Chrome oturumunu ve bu exe'yi de kullanabilir. Anahtar web sayfalarına ve dosyayı okuyamayan programlara karşıdır. README "Bu kurallar neye karşı korumaz" ile aynı kalsın.
- `sayfa.js` MAIN dünyasında çalışır (video adresi React verisinden okunur); x.com'un kendi kodu güvenilir kabul edilir, zaten bütün oturuma sahiptir.

## Komutlar
- Derle: `cargo build --release` (MCP sunucusu açıkken exe kilitlidir)
- Kur: `x-kopru kur --hesap <kullanıcıadı>`, sonra `chrome://extensions` → Paketlenmemiş öğe yükle → `eklenti\`
- Gönderim kipi: `x-kopru x-kip otomatik|taslak`
- Ortam: `XK_SALT_OKUMA=1`, `XK_INDIR` (indirme klasörü; yoksa `Downloads\X`). Ayar: `eylem_arasi_sn` (yoksa 5).
- **Bitti kapısı:** `cargo fmt --check`, `cargo clippy --all-targets -- -D warnings`, `cargo test`, `node --check` (eklenti `*.js`), `node --test test\sayfa_test.mjs test\arka_plan_test.mjs`, `node test\uctan_uca.mjs` (exe `target\release\` altında olmalı). Arayüze dokunan değişiklik canlı oturumda da denenir.

## Yapı
- `src/main.rs` komut satırı · `src/x.rs` araçlar · `src/kopru.rs` merkez/eş WebSocket (127.0.0.1:48242, HMAC)
- `src/girdi.rs` girdi doğrulama ve okuma hedefleri · `src/guvenlik.rs` devre kesici ve günlük · `src/indir.rs` medya adres/dosya kuralı
- `src/depo.rs` kök klasör, ayar, sayaç, yerel taslaklar · `src/onay.rs` tek kullanımlık onay
- Yeni okuma işi yeni araç değil `x_read` hedefi (`girdi::hedef_coz` + `sayfa.js` `OKUYUCULAR`) olarak eklenir.
- `test/sahte_dom.mjs` + `sayfa_test.mjs`: sayfa işlevleri (kurgu X etiketleri; canlı doğrulama değildir).
- `test/arka_plan_test.mjs`: köprü kanıtı, süreçler arası yayın kilidi, bekleyen taslak.
- `eklenti/background.js` bağlantı ve pencere · `sayfa.js` sayfa içi işlevler · `popup.html`, `popup.js` durum penceresi
- Kök: `XK_KOK` → exe'den yukarı `eklenti\manifest.json` → exe klasörü. Veri: `XK_VERI` → `kök\veri`.
- `notlar/` araştırma ve muadil incelemesi

## Öğrenilenler (canlı 27-28.12.2026, Türkçe arayüz)
- Canlı okundu: akış, profil, takipçi/takip, zincir, arama, bildirim, liste, yer işareti, gündem, zamanlanmış (boş), profil formu. Canlı denenmedi: DM (PIN), ALT ve içerik uyarısı (medya ister), uzun makale, dolu klasör ve zamanlanmış listesi, bütün yazma ve eylem tıklamaları, İngilizce arayüz.
- Gönderide `time` yok; kesin zaman gönderi numarasından hesaplanır. Alan simgeleri `svg[data-icon]` ile bulunur.
- Alıntı, iç içe ikinci `article`'dır. Video oynatıcı da `role="group"`tur; etkileşim yoksa istatistik grubu çizilmez.
- Yazma penceresi kapatılan anketi sonraki açılışta geri getirir. Anket süresi takvimden, 15 dakikalık dilimlerle seçilir.
- Gizli sekmede kapanış canlandırması bitmez; kapanan pencere `data-closed` ile DOM'da kalabilir.
- Türkçede ünsüz yumuşaması: takip düğmesi etiketi "Takibi bırak" olur; desen `taki[pb]`.
- X'te `data-testid` neredeyse yok; `textarea` + `aria-label`. Yanıt: `/intent/post?in_reply_to=<no>`. Zincirde tek dosya girişi, odaktaki kutuya ekler.
- Eklenti, sunucunun `challenge` kanıtını doğrulamadan `ready`/`call` kabul etmez (0.5.1'e dek atlanabiliyordu).
- Her komut son geçerlilik anını (`son`, 110 sn) taşır; eklenti kuyruktan alırken, `sayfa.js` `bas()` sonucu değiştiren her tıklamadan önce denetler. Yeni eylemde son tıklama `bas()` ile yapılır.
- 0.5.2'de canlı denenmedi: yanıt penceresinde hedef denetimi (üstteki kart ya da adresteki `in_reply_to`), liste üyeliğinde profil denetimi.
- Birkaç MCP süreci tek pencereyi paylaşır: gönderi hazırlanırken öbür sürecin çağrısı `[mesgul]` alır (en çok 30 sn sonra açılır).
- Antivirüs (büyük olasılıkla Kaspersky) imzasız exe'yi her açılışta ~20 sn bekletiyor. C derlemesi isteyen bağımlılık ekleme.
