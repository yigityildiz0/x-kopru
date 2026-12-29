<a id="english"></a>

**English** · [Türkçe](#turkce) · [Back to README](README.md)

# Installing X Köprüsü

Pick the part you need: [for AI assistants](#ai) · [by hand on Windows](#windows) · [starting Chrome automatically](#auto-start) · [build from source](#build) · [macOS and Linux](#other) · [move or remove](#move)

> X does not allow scripting its website, and an account can be suspended for it. Read [this short warning](README.md#risk) before you begin.

<a id="ai"></a>

## For AI assistants

Follow this when a user asks you to install the project. Everything you need is here.

**Rules**

- Tell the user about the suspension risk and get a clear yes before installing.
- Never ask for a password, code or cookie. You need only the X username.
- Download only from `https://github.com/yigityildiz0/x-kopru`.
- Leave the sending mode on `taslak`. Never run `x-kip otomatik` unless the user asks for it knowing the risk.
- Never post, like, follow or delete as a test. `x_status` is the test.
- Do not print or copy `veri\ayar.json` or `eklenti\ayar.js`; they contain a secret key.
- Do not turn off the antivirus or SmartScreen. If either blocks the program, tell the user and offer to [build from source](#build).

**Steps**

1. Check the system: Windows, Chrome installed, `x-kopru` not already configured. If it is, use [UPDATE.md](UPDATE.md).
2. Read `https://api.github.com/repos/yigityildiz0/x-kopru/releases/latest`. Download the zip asset and compare its SHA-256 with the asset's `digest`. Stop if they differ.
3. Unpack it to a permanent folder chosen with the user. Expected layout:

   ```text
   x-kopru\
   ├── x-kopru.exe
   └── eklenti\
       └── manifest.json
   ```
4. In that folder run `.\x-kopru.exe kur --hesap <username>`. Success looks like this:

   ```text
   Eklenti anahtarı yazıldı: ...\x-kopru\eklenti\ayar.js
   Beklenen hesap: @<username> (çalışan MCP sunucusu yeniden başlatılınca geçerli olur)
   ```
5. Register the MCP server under the name `x-kopru`: stdio, command = full path of the exe, no arguments. Back up the settings file first and keep the other servers. See [step 4](#connect) for each client.
6. Ask the user to do [step 3](#extension) in Chrome, one click at a time. Give the full path of the `eklenti` folder.
7. Ask the user to restart the client fully, then call `x_status`. Check these fields:

   | Field | Expected |
   |---|---|
   | `bagli_tarayici` | 1 or more |
   | `x_hesabi` | `@<username>` |
   | `gonderim_kipi` | `taslak` |
   | `salt_okuma` | `false`, unless the user wanted read-only |
8. Report in a few lines: where it is installed, which account, which mode, and how to switch it off (extension icon → **Kapat**).

<a id="windows"></a>

## By hand on Windows

### 1. Download and unpack

1. Open the [latest release](https://github.com/yigityildiz0/x-kopru/releases/latest). Under **Assets**, click the zip.
2. In your `Downloads` folder, right-click the zip → **Extract All**.
3. Choose a folder you will keep, for example `Documents`, and click **Extract**.
4. **Did it work?** Open the `x-kopru` folder. You should see `x-kopru.exe` and `eklenti`.

**Optional check that the file is intact:** open PowerShell in the folder with the zip and run the line below. The result must match the `sha256` value GitHub shows next to the file.

```powershell
Get-FileHash .\<zip-name>.zip
```

### 2. Tell it your account

1. In File Explorer, open the `x-kopru` folder, click the address bar, type `powershell`, press Enter.
2. Run this with your X username, without the @ sign:

   ```powershell
   .\x-kopru.exe kur --hesap your_username
   ```
3. **Did it work?** You see `Eklenti anahtarı yazıldı` and `Beklenen hesap: @your_username`. There is now a `veri` folder next to the exe.

**If Windows stops it**

- *"Windows protected your PC"*: the program has no paid code signature. If you downloaded it from this repository, click **More info → Run anyway**.
- *Nothing happens for a while*: the antivirus may be checking the unsigned program. Wait half a minute before trying again. The wait can repeat each time the program starts.
- *The antivirus deletes it*: do not turn protection off. [Build from source](#build) instead.

If you skip `--hesap`, posts, profiles and search can still be read with the session open in Chrome, but nothing can be written.

<a id="extension"></a>

### 3. Load the extension

1. In Chrome, use the profile where you are signed in to X. Type `chrome://extensions` in the address bar.
2. Turn on **Developer mode**, top right.
3. Click **Load unpacked**, top left.
4. Choose the `eklenti` folder itself, not the folder above it.
5. **Did it work?** A card named **X Köprüsü (yerel)** appears without a red **Errors** button.
6. To keep the icon in view, click the puzzle piece and pin X Köprüsü.

Chrome may remind you now and then that developer-mode extensions are on. That is expected for an extension that is not from the store. The extension asks for access to `x.com` and X's two media servers, nothing else.

<a id="connect"></a>

### 4. Connect your assistant

Stay in the PowerShell window from step 2. `$PWD` below stands for the folder you are in, so you can paste the lines as they are.

| Client | What to do |
|---|---|
| **Claude Code** | `claude mcp add --scope user x-kopru -- "$PWD\x-kopru.exe"` |
| **Codex** | `codex mcp add x-kopru -- "$PWD\x-kopru.exe"`, then add the two time limits below |
| **Claude Desktop** | **Settings → Developer → Edit Config**, JSON below |
| **Cursor** | `.cursor\mcp.json` in your user folder, JSON below |

**JSON** (print your own path with `"$PWD\x-kopru.exe" | ConvertTo-Json`):

```json
{
  "mcpServers": {
    "x-kopru": {
      "command": "C:\\path\\to\\x-kopru\\x-kopru.exe"
    }
  }
}
```

**Codex `config.toml`:**

```toml
[mcp_servers.x-kopru]
command = 'C:\path\to\x-kopru\x-kopru.exe'
startup_timeout_sec = 60
tool_timeout_sec = 400
```

For read-only use, add the variable `XK_SALT_OKUMA=1`; see [how](README.md#safety).

### 5. Restart and check

1. Quit the assistant completely, also from the notification area, and open it again. Open Chrome for this check; later the bridge can [start it by itself](#auto-start).
2. Click the extension icon. It should say **● Bağlı** (*connected*).

   <img src="gorseller/ekran/popup-bagli.png" width="328" alt="Status window of the extension saying Bağlı, connected">
3. Ask: *"Check the X bridge status."*
4. For a first try, ask it to read: *"Read three posts from @ornek_hesap"*, with a real account name. A separate X window opens and the result appears in the chat.

Something else on screen? See [Troubleshooting](README.md#troubleshooting).

<a id="auto-start"></a>

## Starting Chrome automatically

On Windows, if the extension is not connected and Chrome is closed, the bridge starts Chrome once, hides that window and waits up to 35 seconds for the extension. In our measurements with a fake X page the first answer came in about 2 seconds. If Chrome is already open, nothing is started; if the extension does not connect, you get an error that says what to check.

- The hidden window is empty. Your previous tabs are never restored into it. It is closed politely (never killed) after `bosta_sn` idle seconds or when the last assistant using it closes the server. The separate X window closes after 10 idle minutes, or about 30 seconds after the server stops; it stays open if a draft is waiting in it. Your own tabs are never loaded into it.
- If Chrome did not shut down properly last time (crash, forced close), the bridge does not start it: a hidden start could use up the chance to restore your tabs. You get an error that asks you to open Chrome yourself.
- If you open Chrome while it runs hidden, your own window opens normally.
- Several assistants, or Instagram Köprüsü next to this one, never start Chrome twice.

To change it, add this to `veri\ayar.json` and restart the assistant. Every line is optional:

```json
"chrome": {
  "baslat": true,
  "yol": "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "profil": "Default",
  "bosta_sn": 600
}
```

| Field | Meaning | Default |
|---|---|---|
| `baslat` | `false` turns the feature off | `true` |
| `yol` | Path of `chrome.exe` | the usual install folders |
| `profil` | Folder name of the profile that has the extension: open `chrome://version` in that profile and take the last part of **Profile Path** (for example `Profile 1`) | `Default` |
| `bosta_sn` | Idle seconds before the hidden window is closed; `0` keeps it open until the assistant quits | 600 |
| `veri` | Chrome user data folder, only if you moved it | Chrome's own |

<a id="build"></a>

## Build from source

For those who prefer to compile the program themselves.

1. Install [Rust](https://rustup.rs) (current stable). On Windows the installer also asks for the Visual Studio C++ build tools; accept.
2. Install [Git](https://git-scm.com), then run:

   ```powershell
   git clone https://github.com/yigityildiz0/x-kopru.git
   cd x-kopru
   cargo build --release
   .\target\release\x-kopru.exe kur --hesap your_username
   ```
3. Continue from [step 3](#extension). The extension is in the `eklenti` folder of the clone. In step 4 use `"$PWD\target\release\x-kopru.exe"` as the path.

The program finds the project folder by itself, so leave the exe where it was built.

<a id="other"></a>

## macOS and Linux

There is no ready-made package, and these systems **have not been tested**. Starting Chrome automatically works only on Windows; the rest has no Windows-only library, so you can try building from source with the same commands and forward slashes: `./target/release/x-kopru kur --hesap your_username`. Reports are welcome.

<a id="move"></a>

## Move or remove

**Move the folder:** close the assistant, move `x-kopru`, remove the old extension card and load `eklenti` from the new place, then correct the path in your assistant's settings.

**Change the account:** run `.\x-kopru.exe kur --hesap other_username` and restart the assistant.

**Remove:**

1. `claude mcp remove x-kopru`, `codex mcp remove x-kopru`, or delete the entry from the JSON file.
2. `chrome://extensions` → X Köprüsü → **Remove**.
3. Close the assistant and delete the `x-kopru` folder. Downloaded media stays in `Downloads\X`.

---

<a id="turkce"></a>

[English](#english) · **Türkçe** · [README'ye dön](README.md#turkce)

# X Köprüsü'nü kurma

Sana gereken bölümü seç: [yapay zekâ asistanı için](#yz) · [Windows'ta elle](#windows-tr) · [Chrome'un kendiliğinden başlatılması](#kendiliginden) · [kaynaktan derleme](#derleme) · [macOS ve Linux](#diger) · [taşıma ve kaldırma](#tasima)

> X, sitesinin betikle kullanılmasına izin vermez, bu yüzden hesap askıya alınabilir. Başlamadan [kısa uyarıyı](README.md#risk-tr) oku.

<a id="yz"></a>

## Yapay zekâ asistanı için

Kullanıcı senden bu projeyi kurmanı istediğinde bu bölümü izle. Gereken her bilgi burada.

**Kurallar**

- Askıya alınma riskini kullanıcıya anlat, açık bir "evet" almadan kurma.
- Parola, kod ya da çerez isteme. Sana yalnız X kullanıcı adı gerekir.
- Yalnız `https://github.com/yigityildiz0/x-kopru` adresinden indir.
- Gönderim kipini `taslak`ta bırak. Kullanıcı riskini bilerek istemedikçe `x-kip otomatik` çalıştırma.
- Deneme için gönderi atma, beğenme, takip etme, silme. Deneme `x_status` ile yapılır.
- `veri\ayar.json` ve `eklenti\ayar.js` dosyalarını ekrana yazma, kopyalama; içlerinde gizli anahtar var.
- Antivirüsü ya da SmartScreen'i kapatma. Biri programı engellerse kullanıcıya söyle, [kaynaktan derlemeyi](#derleme) öner.

**Adımlar**

1. Sistemi denetle: Windows mu, Chrome kurulu mu, `x-kopru` zaten tanımlı mı? Tanımlıysa [UPDATE.md](UPDATE.md#guncelleme) dosyasına geç.
2. `https://api.github.com/repos/yigityildiz0/x-kopru/releases/latest` adresini oku. Zip dosyasını indir, SHA-256 özetini `digest` değeriyle karşılaştır. Tutmuyorsa dur.
3. Kullanıcıyla seçtiğin kalıcı bir klasöre aç. Beklenen düzen:

   ```text
   x-kopru\
   ├── x-kopru.exe
   └── eklenti\
       └── manifest.json
   ```
4. O klasörde `.\x-kopru.exe kur --hesap <kullanıcıadı>` çalıştır. Başarılı çıktı şöyledir:

   ```text
   Eklenti anahtarı yazıldı: ...\x-kopru\eklenti\ayar.js
   Beklenen hesap: @<kullanıcıadı> (çalışan MCP sunucusu yeniden başlatılınca geçerli olur)
   ```
5. MCP sunucusunu `x-kopru` adıyla kaydet: stdio, komut exe'nin tam yolu, bağımsız değişken yok. Önce ayar dosyasını yedekle, öbür sunucuları koru. Her istemcinin yolu [4. adımda](#bagla).
6. Kullanıcıdan Chrome'da [3. adımı](#eklenti-yukle) yapmasını iste, tıklamaları tek tek söyle. `eklenti` klasörünün tam yolunu ver.
7. İstemciyi tümüyle kapatıp açmasını iste, sonra `x_status` çağır. Şu alanlara bak:

   | Alan | Beklenen |
   |---|---|
   | `bagli_tarayici` | 1 ya da daha çok |
   | `x_hesabi` | `@<kullanıcıadı>` |
   | `gonderim_kipi` | `taslak` |
   | `salt_okuma` | Kullanıcı salt okuma istemediyse `false` |
8. Birkaç satırda bildir: nereye kuruldu, hangi hesap, hangi kip, nasıl kapatılır (eklenti simgesi → **Kapat**).

<a id="windows-tr"></a>

## Windows'ta elle

### 1. İndir ve aç

1. [Son sürüm](https://github.com/yigityildiz0/x-kopru/releases/latest) sayfasını aç. **Assets** başlığının altındaki zip'e tıkla.
2. `İndirilenler` klasöründe zip'e sağ tıkla → **Tümünü ayıkla**.
3. `Belgeler` gibi silmeyeceğin bir klasör seç, **Ayıkla** düğmesine bas.
4. **Oldu mu?** `x-kopru` klasörünü aç. İçinde `x-kopru.exe` ile `eklenti` görünmeli.

**İsteğe bağlı, dosyanın sağlam olduğunu denetlemek için:** Zip'in bulunduğu klasörde PowerShell aç, aşağıdaki satırı çalıştır. Sonuç, GitHub'ın dosyanın yanında gösterdiği `sha256` değeriyle aynı olmalı.

```powershell
Get-FileHash .\<zip-adi>.zip
```

### 2. Hesabını tanıt

1. Dosya Gezgini'nde `x-kopru` klasörünü aç, adres çubuğuna tıkla, `powershell` yaz, Enter'a bas.
2. X kullanıcı adını @ işareti olmadan yazarak şunu çalıştır:

   ```powershell
   .\x-kopru.exe kur --hesap kullanici_adin
   ```
3. **Oldu mu?** `Eklenti anahtarı yazıldı` ve `Beklenen hesap: @kullanici_adin` satırlarını görürsün. Exe'nin yanında `veri` klasörü oluşur.

**Windows durdurursa**

- *"Windows kişisel bilgisayarınızı korudu"*: Programın ücretli kod imzası yok. Bu depodan indirdiysen **Ek bilgi → Yine de çalıştır** seçeneğine bas.
- *Bir süre hiçbir şey olmuyor*: Antivirüs imzasız programı inceliyor olabilir. Yeniden denemeden önce yarım dakika bekle. Bu bekleme her açılışta yinelenebilir.
- *Antivirüs dosyayı siliyor*: Korumayı kapatma, onun yerine [kaynaktan derle](#derleme).

`--hesap` vermezsen gönderiler, profiller ve arama Chrome'daki açık oturumla yine okunur ama hiçbir şey yazılamaz.

<a id="eklenti-yukle"></a>

### 3. Eklentiyi yükle

1. Chrome'da X oturumunun açık olduğu profili kullan. Adres çubuğuna `chrome://extensions` yaz.
2. Sağ üstteki **Geliştirici modu** anahtarını aç.
3. Sol üstteki **Paketlenmemiş öğe yükle** düğmesine bas.
4. Bir üstteki klasörü değil, `eklenti` klasörünün kendisini seç.
5. **Oldu mu?** **X Köprüsü (yerel)** adlı kart belirir, üzerinde kırmızı **Hatalar** düğmesi olmaz.
6. Simge göz önünde dursun istersen yapboz simgesine tıklayıp X Köprüsü'nü sabitle.

Chrome arada bir geliştirici modundaki eklentileri hatırlatabilir. Mağazadan gelmeyen eklentide bu olağandır. Eklenti yalnız `x.com` ile X'in iki medya sunucusuna erişim ister.

<a id="bagla"></a>

### 4. Asistanını bağla

2\. adımdaki PowerShell penceresinde kal. Aşağıdaki `$PWD`, içinde bulunduğun klasörün yerine geçer, bu yüzden satırları olduğu gibi yapıştırabilirsin.

| İstemci | Yapılacak |
|---|---|
| **Claude Code** | `claude mcp add --scope user x-kopru -- "$PWD\x-kopru.exe"` |
| **Codex** | `codex mcp add x-kopru -- "$PWD\x-kopru.exe"`, sonra aşağıdaki iki süre sınırı |
| **Claude Desktop** | **Settings → Developer → Edit Config**, aşağıdaki JSON |
| **Cursor** | Kullanıcı klasöründeki `.cursor\mcp.json`, aşağıdaki JSON |

**JSON** (kendi yolunu `"$PWD\x-kopru.exe" | ConvertTo-Json` ile yazdır):

```json
{
  "mcpServers": {
    "x-kopru": {
      "command": "C:\\klasor\\yolu\\x-kopru\\x-kopru.exe"
    }
  }
}
```

**Codex `config.toml`:**

```toml
[mcp_servers.x-kopru]
command = 'C:\klasor\yolu\x-kopru\x-kopru.exe'
startup_timeout_sec = 60
tool_timeout_sec = 400
```

Yalnız okuma için `XK_SALT_OKUMA=1` değişkenini ekle; [nasıl yapıldığı](README.md#guvenlik) README'de.

### 5. Yeniden başlat ve denetle

1. Asistanı bildirim alanından da çıkarak tümüyle kapat, yeniden aç. Chrome açık kalsın.
2. Eklenti simgesine tıkla. **● Bağlı** yazmalı.

   <img src="gorseller/ekran/popup-bagli.png" width="328" alt="Eklentinin durum penceresinde Bağlı yazısı">
3. *"X köprüsünün durumuna bak"* de.
4. İlk denemede yalnız okut: *"@ornek_hesap hesabından üç gönderi oku"* cümlesini gerçek bir hesap adıyla söyle. Ayrı bir X penceresi açılır, sonuç sohbete gelir.

Ekranda başka bir şey mi var? [Sorun giderme](README.md#sorun-giderme) tablosuna bak.

<a id="kendiliginden"></a>

## Chrome'un kendiliğinden başlatılması

Windows'ta eklenti bağlı değilse ve Chrome kapalıysa köprü Chrome'u bir kez başlatır, o pencereyi gizler ve eklentiyi en çok 35 saniye bekler. Sahte X sayfasıyla yaptığımız ölçümlerde ilk yanıt yaklaşık 2 saniyede geldi. Chrome zaten açıksa hiçbir şey başlatılmaz; eklenti bağlanmazsa neye bakacağını yazan bir hata döner.

- Gizli pencere boştur, önceki sekmelerin oraya yüklenmez. `bosta_sn` saniye kullanılmayınca ya da onu en son kullanan asistan sunucuyu kapatınca düzgünce kapatılır, süreç zorla öldürülmez. Ayrı X penceresi 10 dakika kullanılmayınca, sunucu kapanırsa yaklaşık 30 saniye sonra kapanır; içinde bekleyen taslak varsa açık kalır. Kendi sekmelerin ona yüklenmez.
- Chrome son seferde düzgün kapanmadıysa (çökme, zorla kapatma) köprü onu başlatmaz: gizli açılış, sekmelerini geri yükleme seçeneğini harcayabilir. Chrome'u kendin açmanı isteyen bir hata alırsın.
- Chrome gizli çalışırken sen açarsan kendi pencerenin açılışı değişmez.
- Birden çok asistan ya da yanında kurulu Instagram Köprüsü, Chrome'u iki kez başlatmaz.

Değiştirmek için `veri\ayar.json` dosyasına şunu ekle, asistanı yeniden başlat. Her satır isteğe bağlıdır:

```json
"chrome": {
  "baslat": true,
  "yol": "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "profil": "Default",
  "bosta_sn": 600
}
```

| Alan | Anlamı | Varsayılan |
|---|---|---|
| `baslat` | `false` özelliği kapatır | `true` |
| `yol` | `chrome.exe` dosyasının yolu | bilinen kurulum klasörleri |
| `profil` | Eklentinin yüklü olduğu profilin klasör adı: o profilde `chrome://version` sayfasını aç, **Profil Yolu**'nun son parçasını al (örneğin `Profile 1`) | `Default` |
| `bosta_sn` | Gizli pencere kapanmadan önce boşta geçecek saniye; `0` asistan kapanana kadar açık bırakır | 600 |
| `veri` | Chrome'un kullanıcı verisi klasörü; yalnız taşıdıysan | Chrome'unki |

<a id="derleme"></a>

## Kaynaktan derleme

Programı kendisi derlemek isteyenler için.

1. [Rust](https://rustup.rs) kur (güncel kararlı sürüm). Windows'ta kurulum, Visual Studio C++ derleme araçlarını da ister; kabul et.
2. [Git](https://git-scm.com) kur, sonra şunları çalıştır:

   ```powershell
   git clone https://github.com/yigityildiz0/x-kopru.git
   cd x-kopru
   cargo build --release
   .\target\release\x-kopru.exe kur --hesap kullanici_adin
   ```
3. [3. adımdan](#eklenti-yukle) sürdür. Eklenti, indirdiğin deponun `eklenti` klasöründedir. 4. adımda yol olarak `"$PWD\target\release\x-kopru.exe"` yaz.

Program proje klasörünü kendisi bulur, o yüzden exe'yi derlendiği yerde bırak.

<a id="diger"></a>

## macOS ve Linux

Hazır paket yok, bu sistemlerde **denenmedi**. Chrome'un kendiliğinden başlatılması yalnız Windows'ta çalışır; geri kalanında Windows'a bağlı bir kitaplık bulunmadığından aynı komutlarla, eğik çizgileri çevirerek derlemeyi deneyebilirsin: `./target/release/x-kopru kur --hesap kullanici_adin`. Sonucu yazarsan sevinirim.

<a id="tasima"></a>

## Taşıma ve kaldırma

**Klasörü taşımak:** Asistanı kapat, `x-kopru` klasörünü taşı, eski eklenti kartını kaldırıp `eklenti` klasörünü yeni yerinden yükle, asistanının ayarındaki yolu düzelt.

**Hesabı değiştirmek:** `.\x-kopru.exe kur --hesap oteki_kullanici` çalıştır, asistanı yeniden başlat.

**Kaldırmak:**

1. `claude mcp remove x-kopru`, `codex mcp remove x-kopru` ya da JSON dosyasındaki bölümü sil.
2. `chrome://extensions` → X Köprüsü → **Kaldır**.
3. Asistanı kapat, `x-kopru` klasörünü sil. İndirdiğin medya `Downloads\X` klasöründe kalır.
