//! Chrome kapalıysa onu görünmeden başlatır, boşta kalınca kapatır. Köprüden bağımsızdır:
//! dosya olduğu gibi başka bir köprüye kopyalanabilir (gereken: `serde`, `serde_json`, Windows'ta `windows-sys`).
//!
//! - Chrome bu veri klasörüyle zaten açıksa hiçbir şey başlatılmaz.
//! - Aynı veri klasörünü kullanan köprülerden aynı anda yalnız biri başlatır (adlandırılmış mutex).
//! - Yalnız başlatılan sürecin ilk penceresi ve onun balonları gizlenir. Kullanıcı sonradan
//!   Chrome'u açarsa penceresi aynı süreçte doğar ama ona dokunulmaz.
//! - Gizli pencere, son kullanım anını ve son kullanan köprüyü taşıyan pencere özellikleriyle
//!   işaretlenir. Süresi dolunca ya da son kullanan köprü kapanınca pencereye `WM_CLOSE` gider,
//!   süreç öldürülmez.
//! - Chrome son seferde çökmüşse başlatılmaz: gizli açılış, kullanıcıya sunulacak "sekmeleri geri
//!   yükle" seçeneğini harcar.
//!
//! Gizleme yalnız ekranı meşgul etmemek içindir; Chrome'un sitelere gösterdiği hiçbir şey değişmez.

use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};

/// `veri/ayar.json` içindeki `chrome` nesnesi.
#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(default)]
pub struct Ayar {
    /// `false`: Chrome hiçbir zaman kendiliğinden başlatılmaz.
    pub baslat: bool,
    /// chrome.exe; boşsa bilinen kurulum yerlerine bakılır.
    pub yol: Option<PathBuf>,
    /// Eklentinin yüklü olduğu profilin klasör adı (`chrome://version` → "Profil Yolu"nun sonu).
    pub profil: String,
    /// Kullanıcı verisi klasörü; boşsa Chrome'un varsayılanı.
    pub veri: Option<PathBuf>,
    /// Bu kadar saniye kullanılmayan gizli pencere kapatılır; 0: kapatılmaz.
    pub bosta_sn: u64,
    /// Ek komut satırı bayrakları (testler için).
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub ek: Vec<String>,
}

impl Default for Ayar {
    fn default() -> Self {
        Self {
            // Birim testleri kullanıcının Chrome'unu açmaz.
            baslat: !cfg!(test),
            yol: None,
            profil: "Default".into(),
            veri: None,
            bosta_sn: 600,
            ek: Vec::new(),
        }
    }
}

#[derive(Debug, PartialEq, Eq, Clone)]
pub enum Durum {
    /// Bu çağrı Chrome'u gizli başlattı.
    Baslatildi,
    /// Şu an başka bir çağrı ya da köprü başlatıyor.
    Baslatiliyor,
    /// Daha önce köprülerden birinin başlattığı gizli Chrome açık.
    GizliAcik,
    /// Chrome'u kullanıcı açmış.
    Acik,
    /// Chrome son seferde düzgün kapanmamış; sekmeler kaybolmasın diye başlatılmadı.
    Cokmus,
    /// Ayardan kapatılmış.
    Kapali,
    Hata(String),
}

impl Durum {
    /// Chrome o an açık (ya da kapanmakta) olduğu için başlatılmadı: birazdan yeniden bakmaya değer.
    pub fn yeniden_bakilir(&self) -> bool {
        matches!(self, Durum::Acik | Durum::GizliAcik | Durum::Baslatiliyor)
    }

    /// Eklenti bağlanmadığında kullanıcıya gösterilecek açıklama.
    pub fn aciklama(&self, a: &Ayar, eklenti: &str) -> String {
        let denetle = format!(
            "chrome://extensions sayfasında '{eklenti}' yüklü ve açık mı, eklenti simgesinde OFF yazıyor mu? Köprünün beklediği profil: \"{}\" (veri/ayar.json → chrome.profil; doğru ad chrome://version sayfasındaki Profil Yolu'nun son parçası)",
            a.profil
        );
        match self {
            Durum::Baslatildi | Durum::Baslatiliyor | Durum::GizliAcik => format!(
                "Chrome kapalıydı; arka planda başlatıldı ama eklenti bağlanmadı. Chrome yavaş açılıyorsa bir kez daha deneyin. Olmazsa Chrome'u açın: {denetle}"
            ),
            Durum::Acik => format!(
                "Chrome açık ama eklenti bağlı değil; yeni bir Chrome başlatılmadı. {denetle}. Eklentinin olduğu profilin penceresi de açık olmalı."
            ),
            Durum::Cokmus => "Chrome kapalı ve son seferde düzgün kapanmamış. Arka planda başlatılsaydı açık kalmış sekmelerinizi geri yükleme seçeneği kaybolabilirdi; bu yüzden başlatılmadı. Chrome'u kendiniz açın, sekmelerinizi geri yükleyin ve isteği yineleyin.".into(),
            Durum::Kapali => format!(
                "Chrome eklentisi bağlı değil ve kendiliğinden başlatma kapalı (veri/ayar.json → chrome.baslat). Chrome'u açın; {denetle}"
            ),
            Durum::Hata(e) => {
                format!("Chrome eklentisi bağlı değil, Chrome da başlatılamadı: {e}. {denetle}")
            }
        }
    }
}

fn veri_klasoru(a: &Ayar) -> Option<PathBuf> {
    a.veri.clone().or_else(|| {
        // Birim testleri kullanıcının profilini okumaz.
        if cfg!(test) {
            return None;
        }
        let yerel = std::env::var_os("LOCALAPPDATA").filter(|v| !v.is_empty())?;
        Some(PathBuf::from(yerel).join(r"Google\Chrome\User Data"))
    })
}

/// Profilin tercih dosyası; yoksa ya da okunamıyorsa `None`. Yalnız okunur.
fn tercih(profil: &Path, dosya: &str) -> Option<serde_json::Value> {
    serde_json::from_slice(&std::fs::read(profil.join(dosya)).ok()?).ok()
}

/// Chrome açıkken çıkış türü "Crashed" durur, düzgün kapanınca değişir. İlk oturumunda çöken
/// profilde alan hiç yoktur.
#[cfg_attr(not(windows), allow(dead_code))]
fn cokmus_mu(profil: &Path) -> bool {
    tercih(profil, "Preferences")
        .is_some_and(|t| matches!(t["profile"]["exit_type"].as_str(), None | Some("Crashed")))
}

/// "Kaldığınız yerden devam edin" seçili mi? Seçiliyse Chrome, başka normal pencere yokken açılan
/// ilk normal pencereye (köprününki de olsa) önceki sekmeleri yükler.
#[allow(dead_code)] // yalnız iş penceresi normal türde açılan köprü kullanır
pub fn geri_yukler(a: &Ayar) -> bool {
    veri_klasoru(a).is_some_and(|k| {
        // Windows'ta ayar korumalı dosyada durur.
        ["Secure Preferences", "Preferences"].iter().any(|d| {
            tercih(&k.join(&a.profil), d)
                .is_some_and(|t| t["session"]["restore_on_startup"].as_i64() == Some(1))
        })
    })
}

#[cfg(windows)]
pub use pencere::{baslat, bosta_kapat, cikarken_kapat, kullanildi};

#[cfg(not(windows))]
mod yok {
    use super::{Ayar, Durum};
    pub fn baslat(a: &Ayar) -> Durum {
        if !a.baslat {
            return Durum::Kapali;
        }
        Durum::Hata("kendiliğinden başlatma yalnız Windows'ta var".into())
    }
    pub fn kullanildi(_: &Ayar) {}
    pub fn bosta_kapat(_: &Ayar) -> bool {
        false
    }
    pub fn cikarken_kapat(_: &Ayar) {}
}
#[cfg(not(windows))]
pub use yok::{baslat, bosta_kapat, cikarken_kapat, kullanildi};

#[cfg(windows)]
mod pencere {
    use super::{Ayar, Durum, cokmus_mu, veri_klasoru};
    use std::{
        cell::{Cell, RefCell},
        os::windows::ffi::OsStrExt,
        path::{Path, PathBuf},
        ptr::{null, null_mut},
        sync::{
            atomic::{AtomicUsize, Ordering},
            mpsc,
        },
        time::{Duration, Instant},
    };
    use windows_sys::Win32::{
        Foundation::{
            CloseHandle, GetLastError, HANDLE, HWND, LPARAM, WAIT_ABANDONED, WAIT_OBJECT_0,
            WAIT_TIMEOUT,
        },
        System::{
            SystemInformation::GetTickCount64,
            Threading::{
                AttachThreadInput, CREATE_BREAKAWAY_FROM_JOB, CreateMutexW, CreateProcessW,
                DETACHED_PROCESS, GetCurrentThreadId, OpenProcess, PROCESS_INFORMATION,
                PROCESS_SYNCHRONIZE, ReleaseMutex, STARTUPINFOW, WaitForSingleObject,
            },
        },
        UI::{
            Accessibility::{HWINEVENTHOOK, SetWinEventHook, UnhookWinEvent},
            WindowsAndMessaging::*,
        },
    };

    /// İlk pencere gizlendikten sonra (geri yükleme balonu gibi) geç çıkanlar için beklenen süre.
    const KANCA_SURESI: Duration = Duration::from_secs(15);
    /// Hiç pencere çıkmazsa kanca bu sürede kaldırılır.
    const PENCERE_SINIRI: Duration = Duration::from_secs(45);
    /// Başlatılan süreç işi başka sürece bırakıp çıkarsa pencere en çok bu kadar aranır.
    const DEVIR_SURESI: Duration = Duration::from_secs(20);
    /// Boş ve yerel sayfa. Adres ya da about:blank verilirse Chrome kullanıcının önceki
    /// sekmelerini bu gizli pencereye geri yükler; `--app` penceresine yüklemez. Eklentinin sonra
    /// açtığı ilk *normal* pencereye ise yükler: bk. `geri_yukler`.
    pub(super) const SAYFA: &str = "--app=data:text/html,<title>Kopru</title>";
    const BASLIK: &str = "Kopru";

    /// Süren başlatma sayısı.
    static SUREN: AtomicUsize = AtomicUsize::new(0);

    thread_local! {
        static PID: Cell<u32> = const { Cell::new(0) };
        static ANA: Cell<HWND> = const { Cell::new(null_mut()) };
        static ONCEKI: Cell<HWND> = const { Cell::new(null_mut()) };
        static ISARET: RefCell<Option<Isaret>> = const { RefCell::new(None) };
    }

    fn genis(s: impl AsRef<std::ffi::OsStr>) -> Vec<u16> {
        s.as_ref().encode_wide().chain([0]).collect()
    }

    fn son_hata() -> u32 {
        // SAFETY: bağımsız değişkeni yoktur.
        unsafe { GetLastError() }
    }

    fn ortam(ad: &str) -> Option<PathBuf> {
        std::env::var_os(ad)
            .filter(|v| !v.is_empty())
            .map(PathBuf::from)
    }

    fn chrome_yolu(a: &Ayar) -> Option<PathBuf> {
        if let Some(y) = &a.yol {
            return y.is_file().then(|| y.clone());
        }
        ["ProgramFiles", "ProgramFiles(x86)", "LOCALAPPDATA"]
            .into_iter()
            .filter_map(|k| Some(ortam(k)?.join(r"Google\Chrome\Application\chrome.exe")))
            .find(|y| y.is_file())
    }

    /// Veri klasörünün, köprüden köprüye değişmeyen kısa kimliği (FNV-1a).
    pub(super) fn kimlik(klasor: &Path) -> String {
        let s = klasor.to_string_lossy().replace('/', "\\").to_lowercase();
        let h = s
            .trim_end_matches('\\')
            .bytes()
            .fold(0xcbf2_9ce4_8422_2325_u64, |h, b| {
                (h ^ u64::from(b)).wrapping_mul(0x0100_0000_01b3)
            });
        format!("{h:016x}")
    }

    /// Gizli pencereye konan özelliklerin adları: son kullanım anı ve son kullanan süreç.
    struct Isaret {
        an: Vec<u16>,
        surec: Vec<u16>,
    }

    impl Isaret {
        fn yeni(klasor: &Path) -> Self {
            let k = kimlik(klasor);
            Self {
                an: genis(format!("SosyalKopru.SonKullanim.{k}")),
                surec: genis(format!("SosyalKopru.SonSurec.{k}")),
            }
        }

        fn koy(&self, h: HWND) {
            // SAFETY: adlar sıfırla biter; pencere kapandıysa çağrılar başarısız olur.
            unsafe {
                SetPropW(
                    h,
                    self.surec.as_ptr(),
                    std::process::id() as usize as HANDLE,
                );
                SetPropW(h, self.an.as_ptr(), an() as HANDLE);
            }
        }
    }

    /// Chrome'un tek örnek denetimi: her veri klasörü için başlığı o klasör olan gizli pencere.
    fn tek_ornek(klasor: &Path) -> HWND {
        let yol = klasor.to_string_lossy().replace('/', "\\");
        let (sinif, ad) = (
            genis("Chrome_MessageWindow"),
            genis(yol.trim_end_matches('\\')),
        );
        // SAFETY: iki metin de sıfırla biter ve çağrı boyunca yaşar.
        unsafe { FindWindowExW(HWND_MESSAGE, null_mut(), sinif.as_ptr(), ad.as_ptr()) }
    }

    pub(super) fn acik_mi(klasor: &Path) -> bool {
        !tek_ornek(klasor).is_null()
    }

    fn chrome_penceresi(h: HWND) -> bool {
        let mut b = [0u16; 64];
        // SAFETY: tampon ve uzunluğu birlikte verilir.
        let n = unsafe { GetClassNameW(h, b.as_mut_ptr(), b.len() as i32) };
        String::from_utf16_lossy(&b[..n.max(0) as usize]).starts_with("Chrome_WidgetWin_")
    }

    /// Şimdiki an, pencere özelliğinde saklanabilen biçimde (açılıştan beri saniye, hiç 0 olmaz).
    fn an() -> usize {
        // SAFETY: bağımsız değişkeni yoktur.
        unsafe { GetTickCount64() / 1000 + 1 }
            .try_into()
            .unwrap_or(1)
    }

    /// İşaretli ve hâlâ gizli pencere. Görünür hâle gelmişse artık kullanıcınındır.
    fn gizli_pencere(isaret: &Isaret) -> Option<(HWND, usize)> {
        struct Arama<'a>(&'a [u16], Option<(HWND, usize)>);
        unsafe extern "system" fn bak(h: HWND, p: LPARAM) -> i32 {
            // SAFETY: `p`, EnumWindows sürerken yaşayan `Arama`yı gösterir.
            unsafe {
                let ara = &mut *(p as *mut Arama);
                let son = GetPropW(h, ara.0.as_ptr()) as usize;
                if son != 0 && IsWindowVisible(h) == 0 && chrome_penceresi(h) {
                    ara.1 = Some((h, son));
                    return 0;
                }
            }
            1
        }
        let mut a = Arama(&isaret.an, None);
        // SAFETY: geri çağrı yalnız bu çağrı sürerken çalışır.
        unsafe { EnumWindows(Some(bak), &raw mut a as LPARAM) };
        a.1
    }

    fn baslikli(h: HWND) -> bool {
        // SAFETY: pencere yok olduysa çağrılar sıfır döner.
        unsafe {
            GetWindowLongW(h, GWL_STYLE) as u32 & WS_CAPTION == WS_CAPTION
                && GetWindow(h, GW_OWNER).is_null()
        }
    }

    /// Süreç işi bu veri klasörünü tutan Chrome'a bıraktıysa bizim pencere orada açılır. O süreçte
    /// kullanıcının pencereleri de olabilir: yalnız başlığı birebir bizimki olan aranır.
    fn devredilen(klasor: &Path) -> Option<(HWND, u32)> {
        struct Arama(u32, HWND);
        unsafe extern "system" fn bak(h: HWND, p: LPARAM) -> i32 {
            // SAFETY: `p`, EnumWindows sürerken yaşayan `Arama`yı gösterir.
            unsafe {
                let ara = &mut *(p as *mut Arama);
                let mut pid = 0;
                GetWindowThreadProcessId(h, &mut pid);
                if pid != ara.0 || IsWindowVisible(h) == 0 || !chrome_penceresi(h) || !baslikli(h) {
                    return 1;
                }
                let mut b = [0u16; 32];
                let n = GetWindowTextW(h, b.as_mut_ptr(), b.len() as i32).max(0) as usize;
                if String::from_utf16_lossy(&b[..n]) != BASLIK {
                    return 1;
                }
                ara.1 = h;
            }
            0
        }
        let mut a = Arama(0, null_mut());
        // SAFETY: tek örnek penceresi yoksa pid 0 kalır; geri çağrı yalnız bu çağrıda çalışır.
        unsafe {
            GetWindowThreadProcessId(tek_ornek(klasor), &mut a.0);
            if a.0 == 0 {
                return None;
            }
            EnumWindows(Some(bak), &raw mut a as LPARAM);
        }
        (!a.1.is_null()).then_some((a.1, a.0))
    }

    /// Pencereyi gizler ve köprünün diye işaretler.
    fn sahiplen(h: HWND) {
        // SAFETY: pencere yok olduysa etkisizdir.
        unsafe { ShowWindow(h, SW_HIDE) };
        ISARET.with_borrow(|i| {
            if let Some(i) = i {
                i.koy(h);
            }
        });
        ANA.set(h);
    }

    /// Yalnız başlattığımız sürecin ilk sahipsiz penceresi ve sahibi o olan balonlar gizlenir.
    unsafe extern "system" fn gosterildi(
        _: HWINEVENTHOOK,
        _: u32,
        h: HWND,
        nesne: i32,
        cocuk: i32,
        _: u32,
        _: u32,
    ) {
        if h.is_null() || nesne != OBJID_WINDOW || cocuk != 0 {
            return;
        }
        // SAFETY: pencere bu arada yok olduysa çağrılar sıfır döner, başka etkileri olmaz.
        unsafe {
            let mut pid = 0;
            GetWindowThreadProcessId(h, &mut pid);
            if pid != PID.get() || GetAncestor(h, GA_ROOT) != h || !chrome_penceresi(h) {
                return;
            }
            let ana = ANA.get();
            if ana.is_null() {
                if baslikli(h) {
                    sahiplen(h);
                }
            } else if h == ana || GetAncestor(h, GA_ROOTOWNER) == ana {
                ShowWindow(h, SW_HIDE);
            }
        }
    }

    /// Chrome gizli pencereyi etkinleştirdiyse klavye kullanıcının önceki penceresine döner.
    fn odagi_geri_ver() {
        let (ana, onceki) = (ANA.get(), ONCEKI.get());
        // SAFETY: pencereler yok olduysa çağrılar etkisizdir; bağlanan girdi kuyruğu hemen ayrılır.
        unsafe {
            if ana.is_null() || onceki.is_null() || GetForegroundWindow() != ana {
                return;
            }
            if SetForegroundWindow(onceki) != 0 && GetForegroundWindow() != ana {
                return;
            }
            // Arka plandaki süreç ön planı ancak etkin pencerenin kuyruğuna bağlanınca değiştirebilir.
            let (ben, onun) = (
                GetCurrentThreadId(),
                GetWindowThreadProcessId(ana, null_mut()),
            );
            if AttachThreadInput(ben, onun, 1) != 0 {
                SetForegroundWindow(onceki);
                AttachThreadInput(ben, onun, 0);
            }
            // Son çare: küçültülen pencerenin etkinliğini Windows sıradaki pencereye verir.
            if GetForegroundWindow() == ana {
                ShowWindow(ana, SW_MINIMIZE);
                ShowWindow(ana, SW_HIDE);
            }
        }
    }

    struct Tutamac(HANDLE);
    impl Drop for Tutamac {
        fn drop(&mut self) {
            // SAFETY: tutamaç bizimdir ve bir kez kapatılır.
            unsafe { CloseHandle(self.0) };
        }
    }

    struct Kanca(HWINEVENTHOOK);
    impl Drop for Kanca {
        fn drop(&mut self) {
            // SAFETY: kanca, kurulduğu iş parçacığında kaldırılır.
            unsafe { UnhookWinEvent(self.0) };
        }
    }

    /// Bağımsız değişkenlerde tırnak yoktur (`baslat` denetler); sondaki `\` tırnağı bozmasın.
    pub(super) fn komut_satiri(exe: &Path, args: &[String]) -> String {
        let mut s = format!("\"{}\"", exe.display());
        for a in args {
            let ters = a.len() - a.trim_end_matches('\\').len();
            s += &format!(" \"{a}{}\"", "\\".repeat(ters));
        }
        s
    }

    /// Tutamaçlar devredilmez: Chrome, MCP istemcisinin borularını açık tutmasın.
    fn surec_ac(exe: &Path, satir: &str) -> Result<(Tutamac, u32), String> {
        let exe_w = genis(exe);
        // Çalışma klasörü Chrome'unki olur; köprünün klasörü kilitli kalmaz.
        let klasor = genis(exe.parent().unwrap_or(Path::new(r"C:\")));
        // Önce istemcinin iş nesnesinden ayrılır: istemci kapanınca Chrome zorla öldürülmesin.
        for bayrak in [
            DETACHED_PROCESS | CREATE_BREAKAWAY_FROM_JOB,
            DETACHED_PROCESS,
        ] {
            let mut satir = genis(satir);
            let si = STARTUPINFOW {
                cb: size_of::<STARTUPINFOW>() as u32,
                // Gösterme biçimi (wShowWindow) bilerek verilmez: Chrome onu kullanıcının
                // sonradan açtığı pencereye de uygular, pencere küçültülmüş açılır.
                ..Default::default()
            };
            let mut pi = PROCESS_INFORMATION::default();
            // SAFETY: bütün göstericiler çağrı boyunca yaşar; komut satırı yazılabilir tampondur.
            let oldu = unsafe {
                CreateProcessW(
                    exe_w.as_ptr(),
                    satir.as_mut_ptr(),
                    null(),
                    null(),
                    0,
                    bayrak,
                    null(),
                    klasor.as_ptr(),
                    &si,
                    &mut pi,
                )
            };
            if oldu != 0 {
                drop(Tutamac(pi.hThread));
                return Ok((Tutamac(pi.hProcess), pi.dwProcessId));
            }
        }
        Err(format!("Windows hatası {}", son_hata()))
    }

    /// Chrome kapalıysa gizli başlatır. Süreç açılınca döner; bağlantıyı çağıran bekler.
    pub fn baslat(a: &Ayar) -> Durum {
        if !a.baslat {
            return Durum::Kapali;
        }
        let Some(klasor) = veri_klasoru(a) else {
            return Durum::Hata("Chrome'un veri klasörü bulunamadı".into());
        };
        if acik_mi(&klasor) {
            return acik_durumu(&klasor);
        }
        let Some(exe) = chrome_yolu(a) else {
            return Durum::Hata("chrome.exe bulunamadı (veri/ayar.json → chrome.yol)".into());
        };
        // Olmayan profil adı verilirse Chrome yeni ve boş bir profil açar.
        let ad_gecerli = !a.profil.is_empty() && !a.profil.contains(['/', '\\', '"', ':']);
        if !ad_gecerli || a.profil.starts_with('.') || !klasor.join(&a.profil).is_dir() {
            return Durum::Hata(format!("\"{}\" adında Chrome profili yok", a.profil));
        }
        // Kapanmakta olan Chrome tercihlerini son anda yazar: hemen karar verilmez.
        let son = Instant::now() + Duration::from_secs(1);
        while cokmus_mu(&klasor.join(&a.profil)) {
            if acik_mi(&klasor) {
                return acik_durumu(&klasor);
            }
            if Instant::now() >= son {
                return Durum::Cokmus;
            }
            std::thread::sleep(Duration::from_millis(100));
        }
        let mut args = vec![format!("--profile-directory={}", a.profil)];
        if let Some(v) = &a.veri {
            args.push(format!("--user-data-dir={}", v.display()));
        }
        args.extend(a.ek.iter().cloned());
        args.push(SAYFA.into());
        if args.iter().any(|x| x.contains('"')) {
            return Durum::Hata("Chrome ayarında tırnak işareti kullanılamaz".into());
        }

        // Kanca ve mutex iş parçacığına bağlıdır; ikisi de gizleme bitene kadar orada yaşar.
        let (gonder, al) = mpsc::channel();
        SUREN.fetch_add(1, Ordering::SeqCst);
        std::thread::spawn(move || {
            baslat_ve_gizle(&klasor, &exe, &komut_satiri(&exe, &args), &gonder);
            SUREN.fetch_sub(1, Ordering::SeqCst);
        });
        al.recv()
            .unwrap_or_else(|_| Durum::Hata("başlatma yarıda kaldı".into()))
    }

    fn acik_durumu(klasor: &Path) -> Durum {
        if gizli_pencere(&Isaret::yeni(klasor)).is_some() {
            Durum::GizliAcik
        } else {
            Durum::Acik
        }
    }

    pub(super) fn baslat_ve_gizle(
        klasor: &Path,
        exe: &Path,
        satir: &str,
        bildir: &mpsc::Sender<Durum>,
    ) {
        let ad = genis(format!(
            r"Local\SosyalKopru.ChromeBaslat.{}",
            kimlik(klasor)
        ));
        // SAFETY: ad sıfırla biter.
        let mutex = unsafe { CreateMutexW(null(), 0, ad.as_ptr()) };
        if mutex.is_null() {
            let _ = bildir.send(Durum::Hata(format!("mutex açılamadı ({})", son_hata())));
            return;
        }
        let mutex = Tutamac(mutex);
        // SAFETY: tutamaç geçerlidir; süre 0 olduğu için beklemez.
        let alindi = unsafe { WaitForSingleObject(mutex.0, 0) };
        if alindi != WAIT_OBJECT_0 && alindi != WAIT_ABANDONED {
            let _ = bildir.send(Durum::Baslatiliyor);
            return;
        }
        gizle(klasor, exe, satir, bildir, || {
            // SAFETY: mutex bu iş parçacığındadır; `gizle` bunu bir kez çağırır.
            unsafe { ReleaseMutex(mutex.0) };
        });
    }

    /// `birak`, Chrome'un açıldığı kesinleşince (ya da vazgeçilince) çağrılır.
    fn gizle(
        klasor: &Path,
        exe: &Path,
        satir: &str,
        bildir: &mpsc::Sender<Durum>,
        birak: impl FnOnce(),
    ) {
        let mut birak = Some(birak);
        let mut birak = || {
            if let Some(b) = birak.take() {
                b()
            }
        };
        // Mutex alınana kadar başka bir köprü başlatmış olabilir.
        if acik_mi(klasor) {
            birak();
            let _ = bildir.send(acik_durumu(klasor));
            return;
        }
        ISARET.set(Some(Isaret::yeni(klasor)));
        // SAFETY: kanca bu iş parçacığının ileti döngüsünde çalışır ve burada kaldırılır.
        let kanca = unsafe {
            SetWinEventHook(
                EVENT_OBJECT_SHOW,
                EVENT_OBJECT_SHOW,
                null_mut(),
                Some(gosterildi),
                0,
                0,
                WINEVENT_OUTOFCONTEXT | WINEVENT_SKIPOWNPROCESS,
            )
        };
        if kanca.is_null() {
            birak();
            let _ = bildir.send(Durum::Hata("pencere izlenemedi".into()));
            return;
        }
        let _kanca = Kanca(kanca);
        // SAFETY: bağımsız değişkeni yoktur.
        ONCEKI.set(unsafe { GetForegroundWindow() });
        // Olaylar ancak aşağıdaki döngüde işlenir: PID o zamana kadar bilinir.
        let surec = match surec_ac(exe, satir) {
            Ok((s, pid)) => {
                PID.set(pid);
                s
            }
            Err(e) => {
                birak();
                let _ = bildir.send(Durum::Hata(e));
                return;
            }
        };
        let _ = bildir.send(Durum::Baslatildi);

        let mut son = Instant::now() + PENCERE_SINIRI;
        let (mut gizlendi, mut devretti) = (false, false);
        while Instant::now() < son {
            // SAFETY: `msg` yereldir; süreç tutamacı döngü boyunca açıktır.
            unsafe {
                // Biten sürecin tutamacı hep "hazır"dır, onunla beklenmez.
                MsgWaitForMultipleObjects(u32::from(!devretti), &surec.0, 0, 20, QS_ALLINPUT);
                let mut msg = MSG::default();
                while PeekMessageW(&mut msg, null_mut(), 0, 0, PM_REMOVE) != 0 {
                    DispatchMessageW(&msg);
                }
                if !devretti && WaitForSingleObject(surec.0, 0) == WAIT_OBJECT_0 {
                    if !ANA.get().is_null() {
                        break;
                    }
                    // Bekleyen güncellemeyi kurup kendini yeniden başlattı ya da kullanıcı aynı anda
                    // Chrome'u açtı: pencere başka süreçte çıkar.
                    devretti = true;
                    PID.set(0);
                    son = Instant::now() + DEVIR_SURESI;
                }
            }
            if devretti
                && ANA.get().is_null()
                && let Some((h, pid)) = devredilen(klasor)
            {
                sahiplen(h);
                PID.set(pid);
            }
            odagi_geri_ver();
            if !gizlendi && !ANA.get().is_null() {
                gizlendi = true;
                son = Instant::now() + KANCA_SURESI;
                birak();
            }
        }
        birak();
    }

    /// Gizli pencerenin boşta kalma süresini baştan başlatır.
    pub fn kullanildi(a: &Ayar) {
        if !a.baslat {
            return;
        }
        let Some(k) = veri_klasoru(a) else { return };
        let isaret = Isaret::yeni(&k);
        if let Some((h, _)) = gizli_pencere(&isaret) {
            isaret.koy(h);
        }
    }

    #[cfg(test)]
    pub(super) fn son_kullanan_yaz(klasor: &Path, pid: u32) {
        let i = Isaret::yeni(klasor);
        let (h, _) = gizli_pencere(&i).unwrap();
        // SAFETY: ad sıfırla biter.
        unsafe { SetPropW(h, i.surec.as_ptr(), pid as usize as HANDLE) };
    }

    fn kapat(h: HWND) {
        // SAFETY: ileti gönderilir, süreç öldürülmez.
        unsafe { PostMessageW(h, WM_CLOSE, 0, 0) };
    }

    /// Süresi dolan gizli pencereyi kapatır; ara ara çağrılır. Önceki köprü sürecinden kalanı da
    /// kapsar. Kullanıcının penceresi varsa Chrome onunla açık kalır.
    pub fn bosta_kapat(a: &Ayar) -> bool {
        if !a.baslat || a.bosta_sn == 0 {
            return false;
        }
        let Some(k) = veri_klasoru(a) else {
            return false;
        };
        match gizli_pencere(&Isaret::yeni(&k)) {
            Some((h, son)) if an().saturating_sub(son) as u64 >= a.bosta_sn => {
                kapat(h);
                true
            }
            _ => false,
        }
    }

    fn yasiyor(pid: u32) -> bool {
        // SAFETY: tutamaç yalnız burada kullanılır ve kapatılır.
        unsafe {
            let h = OpenProcess(PROCESS_SYNCHRONIZE, 0, pid);
            !h.is_null() && WaitForSingleObject(Tutamac(h).0, 0) == WAIT_TIMEOUT
        }
    }

    /// Köprü kapanırken: gizli Chrome'u en son bu süreç kullandıysa kapatır. Sonradan başka bir
    /// köprü kullandıysa ona bırakılır; o da kapanırken aynısını yapar. Başlatma sürüyorsa pencere
    /// görünür kalmasın diye kısa süre beklenir.
    pub fn cikarken_kapat(a: &Ayar) {
        if !a.baslat {
            return;
        }
        let Some(k) = veri_klasoru(a) else { return };
        let isaret = Isaret::yeni(&k);
        let son = Instant::now() + Duration::from_secs(8);
        loop {
            // İşaret aranır, pencere numarası saklanmaz: numara başka uygulamaya geçmiş olabilir.
            if let Some((h, _)) = gizli_pencere(&isaret) {
                // SAFETY: ad sıfırla biter; özellik yoksa 0 döner.
                let sahip = unsafe { GetPropW(h, isaret.surec.as_ptr()) } as usize as u32;
                if sahip == std::process::id() || !yasiyor(sahip) {
                    kapat(h);
                }
                return;
            }
            if SUREN.load(Ordering::SeqCst) == 0 || Instant::now() >= son {
                return;
            }
            std::thread::sleep(Duration::from_millis(50));
        }
    }
}

#[cfg(all(test, windows))]
pub(crate) mod testler {
    use super::{pencere::*, *};
    use std::{
        path::Path,
        process::Command,
        sync::{
            Arc,
            atomic::{AtomicBool, Ordering},
        },
        time::{Duration, Instant},
    };
    use windows_sys::Win32::{
        Foundation::{HWND, LPARAM},
        Graphics::Dwm::{DWMWA_CLOAKED, DwmGetWindowAttribute},
        UI::WindowsAndMessaging::*,
    };

    #[test]
    fn varsayilan_ayar_ve_eksik_alanlar() {
        let a: Ayar = serde_json::from_str(r#"{ "profil": "Profile 2" }"#).unwrap();
        assert_eq!((a.profil.as_str(), a.bosta_sn), ("Profile 2", 600));
        assert!(!a.baslat, "birim testi kullanıcının Chrome'unu açabilir");
        assert_eq!(baslat(&a), Durum::Kapali);
    }

    #[test]
    fn olmayan_profil_ve_chrome_baslatilmaz() {
        let klasor = std::env::temp_dir().join(format!("kopru-chrome-yok-{}", std::process::id()));
        std::fs::create_dir_all(klasor.join("Default")).unwrap();
        let exe = std::env::current_exe().unwrap();
        let ayar = |profil: &str, yol: &Path| Ayar {
            baslat: true,
            yol: Some(yol.into()),
            veri: Some(klasor.clone()),
            profil: profil.into(),
            ..Default::default()
        };
        for p in ["Profile 9", "", "..", ".", r"..\Default", "a\"b"] {
            assert!(matches!(baslat(&ayar(p, &exe)), Durum::Hata(_)), "{p}");
        }
        let e = baslat(&ayar("Default", &klasor.join("yok.exe")));
        assert!(matches!(e, Durum::Hata(e) if e.contains("chrome.exe")));
        let _ = std::fs::remove_dir_all(klasor);
    }

    #[test]
    fn ortak_ad_yazimdan_etkilenmez_ve_satir_tirnaklanir() {
        let k = kimlik(Path::new(r"C:\Kisiler\Ali Veli\User Data"));
        assert_eq!(k, kimlik(Path::new("c:/kisiler/ali veli/user data/")));
        assert_ne!(k, kimlik(Path::new(r"C:\baska")));
        assert_eq!(
            komut_satiri(
                Path::new(r"C:\a b\c.exe"),
                &["--x=1 2".into(), r"d\".into()]
            ),
            r#""C:\a b\c.exe" "--x=1 2" "d\\""#
        );
    }

    #[test]
    fn cokmus_profil_baslatilmaz_ve_geri_yukleme_ayari_okunur() {
        let klasor = std::env::temp_dir().join(format!("kopru-chrome-cok-{}", std::process::id()));
        let profil = klasor.join("Default");
        std::fs::create_dir_all(&profil).unwrap();
        let yaz = |ad: &str, s: &str| std::fs::write(profil.join(ad), s).unwrap();
        let a = Ayar {
            baslat: true,
            yol: Some(std::env::current_exe().unwrap()),
            veri: Some(klasor.clone()),
            ..Default::default()
        };
        assert!(!cokmus_mu(&profil), "hiç açılmamış profil çökmüş sayıldı");
        for (s, cokmus) in [
            (r#"{"profile":{"exit_type":"Normal"}}"#, false),
            (r#"{"profile":{"exit_type":"SessionEnded"}}"#, false),
            ("bozuk", false),
            (r#"{"profile":{}}"#, true),
            (r#"{"profile":{"exit_type":"Crashed"}}"#, true),
        ] {
            yaz("Preferences", s);
            assert_eq!(cokmus_mu(&profil), cokmus, "{s}");
        }
        assert_eq!(baslat(&a), Durum::Cokmus);

        assert!(!geri_yukler(&a));
        yaz(
            "Secure Preferences",
            r#"{"session":{"restore_on_startup":5}}"#,
        );
        assert!(!geri_yukler(&a));
        yaz(
            "Secure Preferences",
            r#"{"session":{"restore_on_startup":1}}"#,
        );
        assert!(geri_yukler(&a));
        let _ = std::fs::remove_dir_all(klasor);
    }

    // --- Gerçek Chrome, geçici profil: `cargo test -- --ignored` ---

    /// Verilen sürecin ekranda görünen Chrome pencereleri.
    fn gorunenler(pid: u32) -> Vec<isize> {
        struct A(u32, Vec<isize>);
        unsafe extern "system" fn bak(h: HWND, p: LPARAM) -> i32 {
            // SAFETY: `p` EnumWindows sürerken yaşar.
            unsafe {
                let a = &mut *(p as *mut A);
                let (mut pid, mut s) = (0, [0u16; 64]);
                GetWindowThreadProcessId(h, &mut pid);
                let n = GetClassNameW(h, s.as_mut_ptr(), 64).max(0) as usize;
                // DWM'nin örttüğü (cloaked) pencere görünür sayılsa da ekranda çizilmez.
                let mut ortulu = 0u32;
                DwmGetWindowAttribute(h, DWMWA_CLOAKED as u32, (&raw mut ortulu).cast(), 4);
                if pid == a.0
                    && IsWindowVisible(h) != 0
                    && ortulu == 0
                    && IsIconic(h) == 0
                    && String::from_utf16_lossy(&s[..n]).starts_with("Chrome_WidgetWin_")
                {
                    a.1.push(h as isize);
                }
            }
            1
        }
        let mut a = A(pid, vec![]);
        // SAFETY: yukarıdaki gibi.
        unsafe { EnumWindows(Some(bak), &raw mut a as LPARAM) };
        a.1
    }

    /// Klavyeyi alan pencerenin süreci.
    fn on_plan() -> u32 {
        let mut pid = 0;
        // SAFETY: pencere yoksa pid 0 kalır.
        unsafe { GetWindowThreadProcessId(GetForegroundWindow(), &mut pid) };
        pid
    }

    pub(crate) fn chrome_pid(klasor: &Path) -> Option<u32> {
        let w = |s: &str| s.encode_utf16().chain([0]).collect::<Vec<u16>>();
        let (sinif, ad) = (w("Chrome_MessageWindow"), w(&klasor.to_string_lossy()));
        let mut pid = 0;
        // SAFETY: metinler sıfırla biter.
        unsafe {
            let h = FindWindowExW(
                HWND_MESSAGE,
                std::ptr::null_mut(),
                sinif.as_ptr(),
                ad.as_ptr(),
            );
            GetWindowThreadProcessId(h, &mut pid);
        }
        (pid != 0).then_some(pid)
    }

    pub(crate) fn bekle(ne: &str, sn: u64, mut kosul: impl FnMut() -> bool) {
        let son = Instant::now() + Duration::from_secs(sn);
        while !kosul() {
            assert!(Instant::now() < son, "beklenen olmadı: {ne}");
            std::thread::sleep(Duration::from_millis(20));
        }
    }

    pub(crate) fn gecici(ad: &str) -> Ayar {
        let k = std::env::temp_dir().join(format!("kopru-chrome-{ad}-{}", std::process::id()));
        std::fs::create_dir_all(k.join("Default")).unwrap();
        Ayar {
            baslat: true,
            veri: Some(k),
            ek: [
                "--no-first-run",
                "--no-default-browser-check",
                "--disable-sync",
                "--disable-background-networking",
                "--disable-component-update",
                "--host-resolver-rules=MAP * ~NOTFOUND",
            ]
            .map(String::from)
            .into(),
            ..Default::default()
        }
    }

    fn chrome_exe() -> PathBuf {
        [r"C:\Program Files", r"C:\Program Files (x86)"]
            .map(|d| Path::new(d).join(r"Google\Chrome\Application\chrome.exe"))
            .into_iter()
            .find(|y| y.is_file())
            .unwrap()
    }

    /// Kullanıcının Chrome'u kendisi açması; penceresi ekran dışındadır.
    fn kullanici_acar(a: &Ayar) -> std::process::Child {
        Command::new(chrome_exe())
            .arg(format!(
                "--user-data-dir={}",
                a.veri.as_ref().unwrap().display()
            ))
            .args(&a.ek)
            .args(["--window-position=-3000,0", "--window-size=500,400"])
            .stdout(std::process::Stdio::null())
            .stderr(std::process::Stdio::null())
            .spawn()
            .unwrap()
    }

    /// Chrome'u `bekle_sn` sonra başlatıp hemen çıkan bir aracıyla açar: başlatılan süreç, işi
    /// başka sürece bırakmış olur.
    fn araciyla_baslat(a: &Ayar, bekle_sn: u32) {
        let k = a.veri.clone().unwrap();
        let dosya = k.join("araci.cmd");
        let mut args = vec![format!("--user-data-dir={}", k.display())];
        args.extend(a.ek.iter().cloned());
        args.push(SAYFA.into());
        std::fs::write(
            &dosya,
            format!(
                "@ping -n {} 127.0.0.1 >nul\r\n@start \"\" {}\r\n",
                bekle_sn + 1,
                komut_satiri(&chrome_exe(), &args)
            ),
        )
        .unwrap();
        let cmd = PathBuf::from(std::env::var_os("ComSpec").unwrap());
        let satir = format!("cmd.exe /d /c \"{}\"", dosya.display());
        let (gonder, al) = std::sync::mpsc::channel();
        std::thread::spawn(move || baslat_ve_gizle(&k, &cmd, &satir, &gonder));
        assert_eq!(al.recv().unwrap(), Durum::Baslatildi);
    }

    pub(crate) fn temizle(a: &Ayar) {
        let k = a.veri.as_ref().unwrap();
        bekle("Chrome kapandı", 20, || chrome_pid(k).is_none());
        let son = Instant::now() + Duration::from_secs(10);
        while std::fs::remove_dir_all(k).is_err() && Instant::now() < son {
            std::thread::sleep(Duration::from_millis(200));
        }
    }

    /// Gizli açılış; kancanın süresi içinde kullanıcı Chrome'u açarsa penceresi yerinde kalır;
    /// boşta kapatma yalnız gizli pencereyi kapatır.
    #[test]
    #[ignore = "gerçek Chrome açar"]
    fn gizli_acilis_kullanici_penceresi_ve_bosta_kapatma() {
        let mut a = gecici("gizli");
        let k = a.veri.clone().unwrap();
        // Açılış boyunca sık örnekle: köprünün penceresi ekranda ne kadar kaldı?
        let dur = Arc::new(AtomicBool::new(false));
        let ornek = std::thread::spawn({
            let (k, dur) = (k.clone(), dur.clone());
            move || {
                let (mut gorunen, mut onde) = (Duration::ZERO, Duration::ZERO);
                let mut once = Instant::now();
                while !dur.load(Ordering::SeqCst) {
                    if let Some(p) = chrome_pid(&k) {
                        if !gorunenler(p).is_empty() {
                            gorunen += once.elapsed();
                        }
                        if on_plan() == p {
                            onde += once.elapsed();
                        }
                    }
                    once = Instant::now();
                    std::thread::sleep(Duration::from_millis(2));
                }
                (gorunen, onde)
            }
        });
        let once_on = on_plan();
        let t = Instant::now();
        assert_eq!(baslat(&a), Durum::Baslatildi);
        bekle("gizli pencere", 30, || baslat(&a) == Durum::GizliAcik);
        println!("gizli pencere hazır: {} ms", t.elapsed().as_millis());
        std::thread::sleep(Duration::from_secs(2));
        dur.store(true, Ordering::SeqCst);
        let (gorunen, onde) = ornek.join().unwrap();
        println!(
            "ekranda {} ms, ön planda {} ms; ön plan sürece göre {} -> {}",
            gorunen.as_millis(),
            onde.as_millis(),
            once_on,
            on_plan()
        );
        assert!(gorunen < Duration::from_millis(60), "{gorunen:?}");
        assert!(onde < Duration::from_millis(150), "odak alındı: {onde:?}");

        // Kullanıcı Chrome'u açar: aynı süreçte yeni pencere.
        let pid = chrome_pid(&k).unwrap();
        kullanici_acar(&a).wait().unwrap();
        bekle("kullanıcının penceresi", 10, || {
            gorunenler(pid).len() == 1
        });
        std::thread::sleep(Duration::from_secs(3));
        let onun = gorunenler(pid);
        assert_eq!(onun.len(), 1, "kullanıcının penceresi gizlendi");

        assert!(!bosta_kapat(&a), "süre dolmadan kapandı");
        a.bosta_sn = 2;
        std::thread::sleep(Duration::from_secs(3));
        kullanildi(&a);
        assert!(!bosta_kapat(&a), "kullanım süreyi yenilemedi");
        std::thread::sleep(Duration::from_secs(3));
        assert!(bosta_kapat(&a));
        bekle("gizli pencere kapandı", 10, || baslat(&a) == Durum::Acik);
        assert!(
            gorunenler(pid).contains(&onun[0]),
            "kullanıcının penceresi etkilendi"
        );
        // SAFETY: pencere bu testin geçici profilindedir.
        unsafe { PostMessageW(onun[0] as HWND, WM_CLOSE, 0, 0) };
        temizle(&a);
    }

    /// Aynı anda isteyen sekiz çağrıdan yalnız biri başlatır; kapanınca süreç kalmaz.
    #[test]
    #[ignore = "gerçek Chrome açar"]
    fn ayni_anda_yalniz_biri_baslatir() {
        let mut a = gecici("yaris");
        let l: Vec<_> = (0..8)
            .map(|_| {
                let a = a.clone();
                std::thread::spawn(move || baslat(&a))
            })
            .collect();
        let l: Vec<_> = l.into_iter().map(|t| t.join().unwrap()).collect();
        assert_eq!(l.iter().filter(|d| **d == Durum::Baslatildi).count(), 1);
        assert!(!l.iter().any(|d| matches!(d, Durum::Hata(_))), "{l:?}");
        bekle("gizli pencere", 30, || baslat(&a) == Durum::GizliAcik);
        a.bosta_sn = 1;
        std::thread::sleep(Duration::from_secs(2));
        assert!(bosta_kapat(&a));
        temizle(&a);
    }

    /// Güncelleme sonrası yeniden başlayan Chrome: ilk süreç çıkar, pencere başka süreçte açılır.
    /// Son kullanan köprü kapanırken onu da bulup kapatır.
    #[test]
    #[ignore = "gerçek Chrome açar"]
    fn baska_surece_devredilen_pencere_de_gizlenir() {
        let a = gecici("devir");
        araciyla_baslat(&a, 0);
        bekle("gizli pencere", 30, || baslat(&a) == Durum::GizliAcik);
        std::thread::sleep(Duration::from_secs(2));
        let pid = chrome_pid(a.veri.as_ref().unwrap()).unwrap();
        assert!(gorunenler(pid).is_empty(), "pencere ekranda kaldı");
        cikarken_kapat(&a);
        temizle(&a);
    }

    /// Denetimle başlatma arasında kullanıcı Chrome'u açarsa yalnız köprünün penceresi gizlenir.
    #[test]
    #[ignore = "gerçek Chrome açar"]
    fn ayni_anda_acan_kullanicinin_penceresi_kalir() {
        let a = gecici("kullanici");
        araciyla_baslat(&a, 5);
        let mut onun = kullanici_acar(&a);
        bekle("kullanıcının penceresi", 20, || {
            gorunenler(onun.id()).len() == 1
        });
        let h = gorunenler(onun.id())[0];
        bekle("gizli pencere", 30, || baslat(&a) == Durum::GizliAcik);
        std::thread::sleep(Duration::from_secs(2));
        assert_eq!(gorunenler(onun.id()), [h]);
        cikarken_kapat(&a);
        bekle("gizli pencere kapandı", 10, || baslat(&a) == Durum::Acik);
        assert_eq!(
            gorunenler(onun.id()),
            [h],
            "kullanıcının penceresi etkilendi"
        );
        // SAFETY: pencere bu testin geçici profilindedir.
        unsafe { PostMessageW(h as HWND, WM_CLOSE, 0, 0) };
        onun.wait().unwrap();
        temizle(&a);
    }

    /// Gizli Chrome'u en son yaşayan başka bir köprü kullandıysa çıkışta ona bırakılır.
    #[test]
    #[ignore = "gerçek Chrome açar"]
    fn baska_koprunun_kullandigi_chrome_cikarken_kapatilmaz() {
        let a = gecici("ortak");
        let k = a.veri.clone().unwrap();
        assert_eq!(baslat(&a), Durum::Baslatildi);
        bekle("gizli pencere", 30, || baslat(&a) == Durum::GizliAcik);
        let mut baska = Command::new("ping")
            .args(["-n", "60", "127.0.0.1"])
            .stdout(std::process::Stdio::null())
            .spawn()
            .unwrap();
        son_kullanan_yaz(&k, baska.id());
        cikarken_kapat(&a);
        std::thread::sleep(Duration::from_secs(3));
        assert_eq!(
            baslat(&a),
            Durum::GizliAcik,
            "başka köprünün Chrome'u kapandı"
        );
        // Öteki köprü kapanmadan öldüyse Chrome sahipsiz kalmaz.
        baska.kill().unwrap();
        baska.wait().unwrap();
        cikarken_kapat(&a);
        temizle(&a);
    }
}
