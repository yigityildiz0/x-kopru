//! Yerel durum: proje kökü, ayar, eklenti anahtarı, günlük yazma sayacı, yerel taslaklar.

use anyhow::{Context, Result, ensure};
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};
use std::{
    fs,
    path::{Path, PathBuf},
    time::{SystemTime, UNIX_EPOCH},
};

use crate::chrome;

/// Diğer yerel köprülerle aynı anda çalışabilsin diye kendine özgü port.
pub const PORT: u16 = 48242;

#[derive(Serialize, Deserialize, Clone, Default)]
pub struct Ayar {
    pub anahtar: String,
    pub port: u16,
    /// Yazma işlemlerinde beklenen X hesabı; boşsa yazma işlemi yapılmaz.
    #[serde(default)]
    pub x_hesap: String,
    /// false: pencere doldurulur, Gönder'e kullanıcı basar.
    #[serde(default)]
    pub x_otomatik_gonder: bool,
    /// Yazmalar arasında en az bu kadar saniye (yoksa 5).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub eylem_arasi_sn: Option<u64>,
    /// Chrome kapalıyken kendiliğinden başlatma
    #[serde(default)]
    pub chrome: chrome::Ayar,
}

/// Proje kökü: `XK_KOK`, yoksa exe'den yukarı doğru ilk X Köprüsü eklentisi, o da yoksa exe klasörü.
pub fn kok() -> PathBuf {
    let exe = std::env::current_exe().unwrap_or_default();
    kok_bul(std::env::var_os("XK_KOK").map(PathBuf::from), &exe)
}

fn kok_bul(ortam: Option<PathBuf>, exe: &Path) -> PathBuf {
    if let Some(k) = ortam.filter(|k| !k.as_os_str().is_empty()) {
        return k;
    }
    let klasor = exe.parent().unwrap_or(Path::new("."));
    klasor
        .ancestors()
        .find(|k| bizim_eklenti(k))
        .unwrap_or(klasor)
        .to_path_buf()
}

/// Ad da denetlenir: başka bir projenin `eklenti` klasörüne anahtar yazılmasın.
fn bizim_eklenti(kok: &Path) -> bool {
    fs::read_to_string(kok.join("eklenti").join("manifest.json"))
        .is_ok_and(|m| m.contains("X Köprüsü"))
}

pub fn veri() -> PathBuf {
    std::env::var_os("XK_VERI")
        .filter(|v| !v.is_empty())
        .map(PathBuf::from)
        .unwrap_or_else(|| kok().join("veri"))
}

pub fn simdi() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

pub fn rastgele_hex(uzunluk: usize) -> Result<String> {
    let mut b = vec![0u8; uzunluk];
    getrandom::fill(&mut b).map_err(|e| anyhow::anyhow!("rastgele sayı üretilemedi: {e}"))?;
    Ok(hex::encode(b))
}

pub fn dizine_yaz<T: Serialize>(dizin: &Path, ad: &str, deger: &T) -> Result<()> {
    fs::create_dir_all(dizin)?;
    // Aynı anda yazan iki MCP süreci birbirinin geçici dosyasını bozmasın.
    let gecici = dizin.join(format!("{ad}.{}.tmp", std::process::id()));
    fs::write(&gecici, serde_json::to_string_pretty(deger)?)?;
    fs::rename(&gecici, dizin.join(ad))?;
    Ok(())
}

fn ayar_oku(dizin: &Path) -> Result<Ayar> {
    let metin = fs::read_to_string(dizin.join("ayar.json")).context("veri/ayar.json okunamadı")?;
    // serde hatası dosya içeriğini alıntılayabilir; anahtar çıktıya düşmesin diye eklenmez.
    serde_json::from_str(&metin)
        .ok()
        .context("veri/ayar.json bozuk; düzeltin ya da silip `x-kopru kur` komutunu çalıştırın")
}

/// Ayarı okur; yoksa yeni anahtarla oluşturur.
pub fn ayar() -> Result<Ayar> {
    ayar_hazirla(&veri())
}

fn ayar_hazirla(dizin: &Path) -> Result<Ayar> {
    if dizin.join("ayar.json").exists() {
        return ayar_oku(dizin);
    }
    let a = Ayar {
        anahtar: rastgele_hex(32)?,
        port: PORT,
        ..Default::default()
    };
    dizine_yaz(dizin, "ayar.json", &a)?;
    Ok(a)
}

/// X gönderim kipi her seferinde diskten okunur; okunamazsa güvenli yan: taslak.
pub fn x_otomatik(dizin: &Path) -> bool {
    ayar_oku(dizin).is_ok_and(|a| a.x_otomatik_gonder)
}

/// Yalnız verilen alanı değiştirir; anahtar dahil diğer alanlar aynen kalır.
pub fn alan_yaz(ad: &str, deger: Value) -> Result<()> {
    dizinde_alan_yaz(&veri(), ad, deger)
}

fn dizinde_alan_yaz(dizin: &Path, ad: &str, deger: Value) -> Result<()> {
    let metin = fs::read_to_string(dizin.join("ayar.json")).context("veri/ayar.json okunamadı")?;
    let mut alanlar: Map<String, Value> = serde_json::from_str(&metin)
        .ok()
        .context("veri/ayar.json bozuk; değiştirilmedi")?;
    alanlar.insert(ad.into(), deger);
    dizine_yaz(dizin, "ayar.json", &alanlar)
}

/// Eklentinin okuyacağı anahtar dosyasını yazar.
pub fn eklenti_ayari_yaz(a: &Ayar) -> Result<PathBuf> {
    let klasor = kok().join("eklenti");
    ensure!(
        klasor.join("manifest.json").is_file(),
        "eklenti klasörü bulunamadı: {}. Exe'yi proje klasörünün içinden çalıştırın ya da XK_KOK ile klasörü gösterin.",
        klasor.display()
    );
    let yol = klasor.join("ayar.js");
    let icerik = format!(
        "// `x-kopru kur` üretir; git'e girmez, paylaşılmaz.\nself.AYAR = {{ anahtar: \"{}\", port: {} }};\n",
        a.anahtar, a.port
    );
    fs::write(&yol, icerik).with_context(|| format!("yazılamadı: {}", yol.display()))?;
    Ok(yol)
}

/// İstanbul takvimine göre gün numarası (UTC+3).
fn gun() -> u64 {
    (simdi() + 3 * 3600) / 86_400
}

const YARIM_MOLASI: u64 = 30 * 60;

#[derive(Debug, Serialize, Deserialize, Default)]
pub struct Sayac {
    gun: u64,
    pub eylem: u32,
    // Eski sayaçlarda son işlem ve yarım kalmış yazma alanları yok.
    #[serde(default)]
    pub son: u64,
    #[serde(default)]
    pub bekliyor: bool,
}

/// Yalnız ilk kurulumda bulunmayan kayıt boş kabul edilir.
pub fn kayit_oku<T: serde::de::DeserializeOwned + Default>(dizin: &Path, ad: &str) -> Result<T> {
    match fs::read(dizin.join(ad)) {
        Ok(b) => serde_json::from_slice(&b).with_context(|| format!("veri/{ad} bozuk")),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(T::default()),
        Err(e) => Err(e).with_context(|| format!("veri/{ad} okunamadı")),
    }
}

impl Sayac {
    pub fn oku(dizin: &Path) -> Result<Self> {
        let mut s: Self = kayit_oku(dizin, "sayac.json")?;
        // Süreç işlem ortasında kapandıysa sonuç bilinmez: bir süre yazılmaz, sonra kendiliğinden açılır.
        let kalan = (s.son + YARIM_MOLASI).saturating_sub(simdi());
        ensure!(
            !s.bekliyor || kalan == 0,
            "önceki yazmanın sonucu kaydedilmemiş; {} dakika yazma yapılmaz, x.com'da son işlemi kontrol edin",
            kalan.div_ceil(60)
        );
        // Saat düzeltmesi kadar fark hoş görülür.
        ensure!(
            s.gun <= gun() && s.son <= simdi() + 300,
            "veri/sayac.json gelecekte bir tarih içeriyor; bilgisayarın saatini kontrol edin"
        );
        s.gunu_yenile();
        Ok(s)
    }

    pub fn gunu_yenile(&mut self) {
        let bugun = gun();
        if self.gun != bugun {
            self.gun = bugun;
            self.eylem = 0;
        }
    }
}

fn kilit_dosyasi(dizin: &Path, ad: &str) -> Result<fs::File> {
    fs::create_dir_all(dizin)?;
    Ok(fs::OpenOptions::new()
        .create(true)
        .write(true)
        .truncate(false)
        .open(dizin.join(format!("{ad}.kilit")))?)
}

/// Beklemeden kilitler; başka süreç tutuyorsa `None`.
pub fn kilit_dene(dizin: &Path, ad: &str) -> Result<Option<fs::File>> {
    let dosya = kilit_dosyasi(dizin, ad)?;
    match dosya.try_lock() {
        Ok(()) => Ok(Some(dosya)),
        Err(fs::TryLockError::WouldBlock) => Ok(None),
        Err(fs::TryLockError::Error(e)) => {
            Err(e).with_context(|| format!("veri/{ad}.kilit kilitlenemedi"))
        }
    }
}

/// Süreçler arası kilit; dönen dosya kapanınca (süreç çökse de) bırakılır.
pub fn kilitle(dizin: &Path, ad: &str) -> Result<fs::File> {
    let dosya = kilit_dosyasi(dizin, ad)?;
    dosya
        .lock()
        .with_context(|| format!("veri/{ad}.kilit kilitlenemedi"))?;
    Ok(dosya)
}

/// Yerel gönderi taslakları. Dosya yoksa boş; bozuksa üstüne yazılmasın diye hata.
pub fn taslaklar(dizin: &Path) -> Result<Vec<Value>> {
    match fs::read_to_string(dizin.join("taslaklar.json")) {
        Ok(m) => serde_json::from_str(&m).context("veri/taslaklar.json bozuk"),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(Vec::new()),
        Err(e) => Err(e).context("veri/taslaklar.json okunamadı"),
    }
}

pub fn taslaklari_yaz(dizin: &Path, liste: &[Value]) -> Result<()> {
    dizine_yaz(dizin, "taslaklar.json", &liste)
}

#[cfg(test)]
mod testler {
    use super::*;

    fn gecici() -> PathBuf {
        std::env::temp_dir().join(format!("xk-test-{}", rastgele_hex(6).unwrap()))
    }

    #[test]
    fn kok_ortamdan_sonra_eklentiden_sonra_exe_klasorunden() {
        let dizin = gecici();
        let exe = dizin.join("target").join("release").join("x-kopru.exe");
        let manifest = dizin.join("eklenti").join("manifest.json");
        fs::create_dir_all(exe.parent().unwrap()).unwrap();
        fs::create_dir_all(manifest.parent().unwrap()).unwrap();

        // Başka bir eklenti kök sayılmaz.
        fs::write(&manifest, r#"{ "name": "Başka Köprü (yerel)" }"#).unwrap();
        assert_eq!(kok_bul(None, &exe), exe.parent().unwrap());

        fs::write(&manifest, r#"{ "name": "X Köprüsü (yerel)" }"#).unwrap();
        assert_eq!(kok_bul(None, &exe), dizin);
        assert_eq!(kok_bul(Some(PathBuf::new()), &exe), dizin);
        assert_eq!(kok_bul(Some("baska".into()), &exe), Path::new("baska"));
        fs::remove_dir_all(&dizin).unwrap();
    }

    #[test]
    fn yeni_ayar_hesapsiz_ve_kendi_portunda() {
        let dizin = gecici();
        let a = ayar_hazirla(&dizin).unwrap();
        assert_eq!(
            (a.port, a.x_hesap.as_str(), a.x_otomatik_gonder),
            (PORT, "", false)
        );
        assert_eq!(a.anahtar.len(), 64);
        assert_eq!(ayar_hazirla(&dizin).unwrap().anahtar, a.anahtar);
        fs::remove_dir_all(&dizin).unwrap();
    }

    #[test]
    fn sayac_ve_taslaklar_klasorde_kalir() {
        let dizin = gecici();
        assert_eq!(Sayac::oku(&dizin).unwrap().eylem, 0);
        let eski = serde_json::json!({ "gun": gun(), "eylem": 2 });
        dizine_yaz(&dizin, "sayac.json", &eski).unwrap();
        assert_eq!(Sayac::oku(&dizin).unwrap().eylem, 2);
        assert!(taslaklar(&dizin).unwrap().is_empty());
        taslaklari_yaz(&dizin, &[serde_json::json!({ "id": "t_1" })]).unwrap();
        assert_eq!(taslaklar(&dizin).unwrap()[0]["id"], "t_1");
        fs::write(dizin.join("taslaklar.json"), "bozuk").unwrap();
        assert!(taslaklar(&dizin).is_err());
        fs::remove_dir_all(&dizin).unwrap();
    }

    #[test]
    fn alan_yazmak_diger_alanlari_korur() {
        let dizin = gecici();
        let once = serde_json::json!({
            "anahtar": "gizli", "port": 1, "x_hesap": "b", "x_otomatik_gonder": false, "ek": [1],
        });
        dizine_yaz(&dizin, "ayar.json", &once).unwrap();
        for (ad, deger) in [
            ("x_otomatik_gonder", Value::from(true)),
            ("x_hesap", Value::from("c")),
        ] {
            let mut beklenen: Value =
                serde_json::from_str(&fs::read_to_string(dizin.join("ayar.json")).unwrap())
                    .unwrap();
            beklenen[ad] = deger.clone();
            dizinde_alan_yaz(&dizin, ad, deger).unwrap();
            let sonra: Value =
                serde_json::from_str(&fs::read_to_string(dizin.join("ayar.json")).unwrap())
                    .unwrap();
            assert_eq!(sonra, beklenen);
        }
        fs::write(dizin.join("ayar.json"), "bozuk").unwrap();
        assert!(dizinde_alan_yaz(&dizin, "x_hesap", "d".into()).is_err());
        assert!(ayar_hazirla(&dizin).is_err(), "bozuk ayarın üstüne yazıldı");
        assert_eq!(
            fs::read_to_string(dizin.join("ayar.json")).unwrap(),
            "bozuk"
        );
        fs::remove_dir_all(&dizin).unwrap();
    }
}
