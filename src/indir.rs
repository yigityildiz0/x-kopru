//! İndirilen medyanın adresi ve dosya adı. Baytları eklenti getirir (çerez gönderilmez).

use anyhow::{Context, Result, ensure};
use serde_json::Value;
use std::path::{Path, PathBuf};

pub const EN_BUYUK: u64 = 512 * 1024 * 1024;

/// Yalnız X'in medya dağıtım sunucuları.
pub fn adres_uygun(url: &str) -> bool {
    ["https://pbs.twimg.com/", "https://video.twimg.com/"]
        .iter()
        .any(|on| url.starts_with(on))
}

pub fn klasor() -> Result<PathBuf> {
    if let Some(y) = std::env::var_os("XK_INDIR").filter(|y| !y.is_empty()) {
        return Ok(PathBuf::from(y));
    }
    let ev = std::env::var_os("USERPROFILE")
        .or_else(|| std::env::var_os("HOME"))
        .context("ev klasörü bulunamadı")?;
    Ok(PathBuf::from(ev).join("Downloads").join("X"))
}

/// Sürece özgü geçici ad: aynı medyayı indiren iki MCP süreci birbirinin dosyasını bozmaz.
/// (Bir süreç içindeki indirmeler zaten sırayla yapılır.)
pub fn gecici(yol: &Path) -> PathBuf {
    yol.with_extension(format!("{}.indiriliyor", std::process::id()))
}

/// İndirilecek (adres, hedef dosya) çiftleri. Hiçbir şey indirilmeden hepsi doğrulanır.
/// `yazar` ve `no` çağıran tarafta doğrulanmıştır (yol ayracı içeremez).
pub fn plan(kok: &Path, yazar: &str, no: &str, medya: &[Value]) -> Result<Vec<(String, PathBuf)>> {
    ensure!(!medya.is_empty(), "indirilecek medya yok");
    let dizin = kok.join(yazar);
    medya
        .iter()
        .enumerate()
        .map(|(i, m)| {
            let url = m["url"].as_str().unwrap_or_default();
            ensure!(
                adres_uygun(url),
                "medya adresi beklenen sunucuda değil; indirilmedi"
            );
            let uzanti = if m["type"] != "photo" {
                "mp4"
            } else if url.contains("format=png") || url.split('?').next().unwrap().ends_with(".png")
            {
                "png"
            } else {
                "jpg"
            };
            Ok((
                url.to_string(),
                dizin.join(format!("{no}_{}.{uzanti}", i + 1)),
            ))
        })
        .collect()
}

#[cfg(test)]
mod testler {
    use super::*;
    use serde_json::json;

    #[test]
    fn yalniz_x_medya_sunucusu() {
        assert!(adres_uygun(
            "https://pbs.twimg.com/media/a?format=jpg&name=orig"
        ));
        assert!(adres_uygun("https://video.twimg.com/a.mp4"));
        for kotu in [
            "http://pbs.twimg.com/a.jpg",
            "https://pbs.twimg.com.kotu.example/a.jpg",
            "https://pbs.twimg.com@kotu.example/a.jpg",
            "https://kotu.example/https://pbs.twimg.com/",
            "blob:https://x.com/abc",
            "file:///c:/a",
        ] {
            assert!(!adres_uygun(kotu), "{kotu} kabul edildi");
        }
    }

    #[test]
    fn dosya_adlari_ve_toptan_ret() {
        let medya = [
            json!({ "type": "photo", "url": "https://pbs.twimg.com/media/a?format=png&name=orig" }),
            json!({ "type": "photo", "url": "https://pbs.twimg.com/media/b?format=jpg&name=orig" }),
            json!({ "type": "video", "url": "https://video.twimg.com/c.mp4?tag=1" }),
        ];
        let p = plan(Path::new("kok"), "biri", "42", &medya).unwrap();
        let adlar: Vec<_> = p
            .iter()
            .map(|(_, y)| y.file_name().unwrap().to_str().unwrap())
            .collect();
        assert_eq!(adlar, ["42_1.png", "42_2.jpg", "42_3.mp4"]);
        assert!(p[0].1.starts_with(Path::new("kok").join("biri")));
        assert!(plan(Path::new("kok"), "biri", "42", &[]).is_err());
        let karisik = [
            medya[0].clone(),
            json!({ "type": "photo", "url": "https://kotu.example/a" }),
        ];
        assert!(plan(Path::new("kok"), "biri", "42", &karisik).is_err());
    }
}
