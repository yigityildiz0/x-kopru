//! Yazma güvenliği: devre kesici (soğuma) ve yazma günlüğü. İkisi de veri klasöründe durur;
//! sunucu yeniden başlatılınca sıfırlanmaz.

use anyhow::{Context, Result, ensure};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use std::{
    fs,
    io::Write,
    path::{Path, PathBuf},
};

use crate::depo;

/// Art arda bu kadar sayfa hatasından sonra yazma durur.
const HATA_SINIRI: u32 = 3;
const HATA_MOLASI: u64 = 30 * 60;
/// X sınır, doğrulama ya da kilit uyarısı gösterdiyse.
const ENGEL_MOLASI: u64 = 60 * 60;
const GUNLUK: &str = "yazma-gunlugu.jsonl";
const GUNLUK_BOYUTU: u64 = 1024 * 1024;

#[derive(Serialize, Deserialize, Default, PartialEq, Debug)]
pub struct Devre {
    hata: u32,
    /// Bu ana (unix saniyesi) kadar yazma yapılmaz.
    kapali: u64,
    sebep: String,
}

/// Köprü hatasının kodu: "[belirsiz] ..." → "belirsiz".
pub fn hata_kodu(mesaj: &str) -> &str {
    mesaj
        .strip_prefix('[')
        .and_then(|m| m.split_once(']'))
        .map_or("", |(kod, _)| kod)
}

/// `kod` None ise işlem başarılıdır. Kullanıcının düzeltebileceği hatalar sayılmaz.
fn guncelle(d: &mut Devre, kod: Option<&str>, simdi: u64) {
    match kod {
        None => d.hata = 0,
        Some("x_engeli") => {
            d.kapali = simdi + ENGEL_MOLASI;
            d.sebep = "X sınır ya da doğrulama uyarısı gösterdi".into();
        }
        Some("belirsiz" | "bulunamadi" | "sayfa_hatasi" | "yavas_sayfa" | "medya_hatasi") => {
            d.hata += 1;
            if d.hata >= HATA_SINIRI {
                d.hata = 0;
                d.kapali = simdi + HATA_MOLASI;
                d.sebep = format!("art arda {HATA_SINIRI} yazma hatası");
            }
        }
        Some(_) => {}
    }
}

/// Tek kilit, diskten ilk okumadan sayfa sonucunun kalıcı kaydına kadar tutulur.
#[derive(Debug)]
pub struct YazmaKilidi {
    _kilit: fs::File,
    veri: PathBuf,
    devre: Devre,
    sayac: depo::Sayac,
    pub son_yazmalar: Vec<Value>,
}

impl YazmaKilidi {
    pub async fn al(veri: &Path) -> Result<Self> {
        let veri = veri.to_owned();
        // İşletim sistemi kilidini beklerken Tokio'nun iletişim işçisini tutma.
        tokio::task::spawn_blocking(move || {
            let kilit = depo::kilitle(&veri, "yazma")?;
            Self::oku(kilit, veri)
        })
        .await?
    }

    /// Beklemeden: başka bir yazma sürüyorsa `None`.
    pub fn dene(veri: &Path) -> Result<Option<Self>> {
        depo::kilit_dene(veri, "yazma")?
            .map(|kilit| Self::oku(kilit, veri.to_owned()))
            .transpose()
    }

    fn oku(kilit: fs::File, veri: PathBuf) -> Result<Self> {
        Ok(Self {
            _kilit: kilit,
            devre: devre_oku(&veri)?,
            sayac: depo::Sayac::oku(&veri)?,
            son_yazmalar: son_yazmalar(&veri, 6)?,
            veri,
        })
    }

    pub fn devre_durumu(&self) -> Option<String> {
        let d = &self.devre;
        let kalan = d.kapali.saturating_sub(depo::simdi());
        (kalan > 0).then(|| format!("{}; {} dakika kaldı", d.sebep, kalan.div_ceil(60)))
    }

    pub fn devre_denetle(&self) -> Result<()> {
        if let Some(durum) = self.devre_durumu() {
            anyhow::bail!(
                "devre kesici açık, yazma yapılmaz: {durum}. Önce x.com'da hesabı elle kontrol edin."
            );
        }
        Ok(())
    }

    pub fn devre_isle(&mut self, kod: Option<&str>) -> Result<()> {
        devre_yaz(&self.veri, &mut self.devre, kod)
    }

    pub fn bugun_eylem(&self) -> u32 {
        self.sayac.eylem
    }

    pub fn son(&self) -> u64 {
        self.sayac.son
    }

    pub fn baslat(&mut self, islem: &str, hedef: &str) -> Result<()> {
        // Beklerken İstanbul'da gün değişmiş olabilir. Son işlem zamanı korunur.
        self.sayac.gunu_yenile();
        self.sayac.eylem += 1;
        self.sayac.son = depo::simdi();
        self.sayac.bekliyor = true;
        depo::dizine_yaz(&self.veri, "sayac.json", &self.sayac)?;
        gunluk_yaz(&self.veri, islem, hedef, "basladi", "")
    }

    pub fn bitir(mut self, islem: &str, hedef: &str, r: &Result<Value>) -> Result<()> {
        let hata = r.as_ref().err().map(ToString::to_string);
        let kod = hata.as_deref().map(hata_kodu);
        let durum = match kod {
            None => "tamam",
            Some("belirsiz") => "belirsiz",
            Some(_) => "hata",
        };
        // Bu üç kayıttan biri başarısız olursa bekliyor=true kalır.
        self.devre_isle(kod)?;
        gunluk_yaz(
            &self.veri,
            islem,
            hedef,
            durum,
            hata.as_deref().unwrap_or_default(),
        )?;
        self.sayac.son = depo::simdi();
        self.sayac.bekliyor = false;
        depo::dizine_yaz(&self.veri, "sayac.json", &self.sayac)
    }
}

fn devre_oku(veri: &Path) -> Result<Devre> {
    let devre: Devre = depo::kayit_oku(veri, "devre.json")?;
    ensure!(devre.hata < HATA_SINIRI, "veri/devre.json hatalı sayaç");
    Ok(devre)
}

fn devre_yaz(veri: &Path, d: &mut Devre, kod: Option<&str>) -> Result<()> {
    let once = (d.hata, d.kapali);
    guncelle(d, kod, depo::simdi());
    if (d.hata, d.kapali) != once {
        depo::dizine_yaz(veri, "devre.json", d).context("devre durumu yazılamadı")?;
    }
    Ok(())
}

/// Okumada görülen X uyarısı: sayaç ya da günlük okunamasa da devre açılır.
pub async fn engel_kaydet(veri: &Path) -> Result<()> {
    let veri = veri.to_owned();
    tokio::task::spawn_blocking(move || {
        let _kilit = depo::kilitle(&veri, "yazma")?;
        devre_yaz(&veri, &mut devre_oku(&veri)?, Some("x_engeli"))
    })
    .await?
}

/// Unix saniyesinden İstanbul saati (UTC+3).
fn zaman(simdi: u64) -> String {
    let s = simdi + 3 * 3600;
    let (gun, sn) = (s / 86_400, s % 86_400);
    // Howard Hinnant'ın gün → tarih dönüşümü.
    let z = gun + 719_468;
    let (cag, gc) = (z / 146_097, z % 146_097);
    let yc = (gc - gc / 1460 + gc / 36_524 - gc / 146_096) / 365;
    let gy = gc - (365 * yc + yc / 4 - yc / 100);
    let mp = (5 * gy + 2) / 153;
    let g = gy - (153 * mp + 2) / 5 + 1;
    let ay = if mp < 10 { mp + 3 } else { mp - 9 };
    let yil = yc + cag * 400 + u64::from(ay <= 2);
    format!(
        "{yil:04}-{ay:02}-{g:02}T{:02}:{:02}:{:02}+03:00",
        sn / 3600,
        sn % 3600 / 60,
        sn % 60
    )
}

fn kisalt(s: &str, n: usize) -> String {
    s.chars().take(n).collect()
}

/// Günlüğe bir satır ekler; anahtar yazılmaz, hedef (yayında metnin başı) kısaltılır.
fn gunluk_yaz(veri: &Path, islem: &str, hedef: &str, durum: &str, ayrinti: &str) -> Result<()> {
    fs::create_dir_all(veri)?;
    let yol = veri.join(GUNLUK);
    if fs::metadata(&yol).is_ok_and(|m| m.len() > GUNLUK_BOYUTU) {
        fs::rename(&yol, veri.join("yazma-gunlugu.eski.jsonl"))?;
    }
    let satir = json!({
        "zaman": zaman(depo::simdi()),
        "islem": islem,
        "hedef": kisalt(hedef, 120),
        "durum": durum,
        "ayrinti": kisalt(ayrinti, 200),
    });
    let mut dosya = fs::OpenOptions::new().create(true).append(true).open(yol)?;
    writeln!(dosya, "{satir}")?;
    Ok(())
}

fn son_yazmalar(veri: &Path, adet: usize) -> Result<Vec<Value>> {
    let metin = match fs::read_to_string(veri.join(GUNLUK)) {
        Ok(s) => s,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(vec![]),
        Err(e) => return Err(e).context("yazma günlüğü okunamadı"),
    };
    // Yarım satır: elle onarılana dek yazma durur.
    ensure!(
        metin.is_empty() || metin.ends_with('\n'),
        "veri/{GUNLUK} yarım kalmış; dosyanın adını değiştirin"
    );
    let mut son = std::collections::VecDeque::with_capacity(adet);
    for satir in metin.lines() {
        let v: Value = serde_json::from_str(satir)
            .context("veri/yazma-gunlugu.jsonl bozuk; dosyanın adını değiştirin")?;
        ensure!(
            ["zaman", "islem", "hedef", "durum", "ayrinti"]
                .iter()
                .all(|k| v[*k].is_string()),
            "yazma günlüğü bozuk"
        );
        if son.len() == adet {
            son.pop_front();
        }
        son.push_back(v);
    }
    Ok(son.into())
}

#[cfg(test)]
mod testler {
    use super::*;

    #[test]
    fn devre_engelde_hemen_hatada_ucuncude_acilir() {
        let mut d = Devre::default();
        guncelle(&mut d, Some("yanlis_hesap"), 100);
        guncelle(&mut d, Some("dolu_taslak"), 100);
        assert_eq!(d, Devre::default());
        guncelle(&mut d, Some("belirsiz"), 100);
        guncelle(&mut d, Some("bulunamadi"), 100);
        assert_eq!((d.hata, d.kapali), (2, 0));
        guncelle(&mut d, None, 100);
        assert_eq!(d.hata, 0, "başarı sayacı sıfırlamadı");
        for _ in 0..HATA_SINIRI {
            guncelle(&mut d, Some("sayfa_hatasi"), 100);
        }
        assert_eq!(d.kapali, 100 + HATA_MOLASI);
        guncelle(&mut d, Some("x_engeli"), 200);
        assert_eq!(d.kapali, 200 + ENGEL_MOLASI);
    }

    #[tokio::test]
    async fn devre_diskte_kalir_ve_gunluk_okunur() {
        let dizin = std::env::temp_dir().join(format!("xk-guv-{}", depo::rastgele_hex(6).unwrap()));
        let mut kilit = YazmaKilidi::al(&dizin).await.unwrap();
        assert!(kilit.devre_denetle().is_ok());
        kilit.devre_isle(Some("x_engeli")).unwrap();
        drop(kilit);
        let kilit = YazmaKilidi::al(&dizin).await.unwrap();
        let e = kilit.devre_denetle().unwrap_err().to_string();
        assert!(e.contains("devre kesici") && e.contains("60 dakika"), "{e}");

        for i in 0..4 {
            gunluk_yaz(
                &dizin,
                "x_action",
                &format!("hedef{i}"),
                "tamam",
                &"ş".repeat(400),
            )
            .unwrap();
        }
        let son = son_yazmalar(&dizin, 2).unwrap();
        assert_eq!(son.len(), 2);
        assert_eq!(
            (&son[0]["hedef"], &son[1]["hedef"]),
            (&json!("hedef2"), &json!("hedef3"))
        );
        assert_eq!(son[1]["ayrinti"].as_str().unwrap().chars().count(), 200);
        drop(kilit);
        fs::remove_dir_all(&dizin).unwrap();
    }

    #[test]
    fn zaman_ve_hata_kodu() {
        assert_eq!(zaman(0), "1970-01-01T03:00:00+03:00");
        // 2024-02-29 12:34:56 UTC
        assert_eq!(zaman(1_709_210_096), "2024-02-29T15:34:56+03:00");
        assert_eq!(zaman(1_798_761_599), "2027-01-01T02:59:59+03:00");
        assert_eq!(hata_kodu("[belirsiz] süre doldu"), "belirsiz");
        assert_eq!(hata_kodu("onay kimliği yok"), "");
    }
}
