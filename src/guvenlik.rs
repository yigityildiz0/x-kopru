//! Yazma güvenliği: devre kesici (soğuma) ve yazma günlüğü. İkisi de veri klasöründe durur;
//! sunucu yeniden başlatılınca sıfırlanmaz.

use anyhow::{Result, ensure};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use std::{fs, io::Write, path::Path};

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

fn oku(veri: &Path) -> Devre {
    fs::read_to_string(veri.join("devre.json"))
        .ok()
        .and_then(|m| serde_json::from_str(&m).ok())
        .unwrap_or_default()
}

/// Açıksa (yazma durdurulmuşsa) neden ve kalan süre.
pub fn devre_durumu(veri: &Path) -> Option<String> {
    let d = oku(veri);
    let kalan = d.kapali.saturating_sub(depo::simdi());
    (kalan > 0).then(|| format!("{}; {} dakika kaldı", d.sebep, kalan.div_ceil(60)))
}

pub fn devre_denetle(veri: &Path) -> Result<()> {
    let durum = devre_durumu(veri);
    ensure!(
        durum.is_none(),
        "devre kesici açık, yazma yapılmaz: {}. Önce x.com'da hesabı elle kontrol edin.",
        durum.unwrap_or_default()
    );
    Ok(())
}

pub fn devre_isle(veri: &Path, kod: Option<&str>) {
    let mut d = oku(veri);
    let once = (d.hata, d.kapali);
    guncelle(&mut d, kod, depo::simdi());
    if (d.hata, d.kapali) != once
        && let Err(e) = depo::dizine_yaz(veri, "devre.json", &d)
    {
        eprintln!("devre durumu yazılamadı: {e}");
    }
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
pub fn gunluk_yaz(veri: &Path, islem: &str, hedef: &str, durum: &str, ayrinti: &str) -> Result<()> {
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

pub fn son_yazmalar(veri: &Path, adet: usize) -> Vec<Value> {
    let metin = fs::read_to_string(veri.join(GUNLUK)).unwrap_or_default();
    let mut son: Vec<Value> = metin
        .lines()
        .rev()
        .filter_map(|s| serde_json::from_str(s).ok())
        .take(adet)
        .collect();
    son.reverse();
    son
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

    #[test]
    fn devre_diskte_kalir_ve_gunluk_okunur() {
        let dizin = std::env::temp_dir().join(format!("xk-guv-{}", depo::rastgele_hex(6).unwrap()));
        assert!(devre_denetle(&dizin).is_ok());
        devre_isle(&dizin, Some("x_engeli"));
        let e = devre_denetle(&dizin).unwrap_err().to_string();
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
        let son = son_yazmalar(&dizin, 2);
        assert_eq!(son.len(), 2);
        assert_eq!(
            (&son[0]["hedef"], &son[1]["hedef"]),
            (&json!("hedef2"), &json!("hedef3"))
        );
        assert_eq!(son[1]["ayrinti"].as_str().unwrap().chars().count(), 200);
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
