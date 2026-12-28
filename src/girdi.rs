//! Araç girdileri ve doğrulama: bağlantı, okuma hedefi, arama süzgeci, gönderi taslağı, profil.
//! Buradaki hiçbir işlev tarayıcıya dokunmaz.

use anyhow::{Context, Result, bail, ensure};
use rmcp::schemars;
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value, json};
use sha2::{Digest, Sha256};
use std::{io::Read, path::PathBuf};

/// Düzenlenebilen profil alanları ve X'in karakter sınırları. Hesap ve güvenlik ayarı yoktur.
const PROFIL_ALANLARI: [(&str, usize); 4] = [
    ("name", 50),
    ("bio", 160),
    ("location", 30),
    ("website", 100),
];
const ALT_SINIRI: usize = 1000;
const SECENEK_SINIRI: usize = 25;
const YANIT_KIPLERI: [&str; 4] = ["everyone", "following", "verified", "mentioned"];
const HASSAS: [&str; 3] = ["adult", "violence", "other"];

#[derive(Serialize, Deserialize, schemars::JsonSchema, Clone, Default)]
pub struct Parca {
    /// Gönderi metni, birebir
    pub text: String,
    /// Yerel dosya yolları: en çok 4 görsel ya da tek GIF/video
    #[serde(default)]
    pub media: Vec<String>,
    /// Görsellerin alt metni, `media` ile aynı sırada ("" alt metinsiz); video için verilmez
    #[serde(default)]
    pub alt: Vec<String>,
}

#[derive(Serialize, Deserialize, schemars::JsonSchema, Clone)]
pub struct Anket {
    /// 2-4 seçenek, her biri en çok 25 karakter
    pub options: Vec<String>,
    /// Süre: gün (0-7). Toplam süre 5 dakika ile 7 gün arasında; hiçbiri verilmezse 1 gün
    #[serde(default)]
    pub days: u32,
    #[serde(default)]
    pub hours: u32,
    #[serde(default)]
    pub minutes: u32,
}

#[derive(Serialize, Deserialize, schemars::JsonSchema, Clone, Default)]
pub struct HazirlaArg {
    /// Tek eleman tek gönderi, birden çok eleman zincir (thread)
    #[serde(default)]
    pub posts: Vec<Parca>,
    /// Yanıtlanacak gönderinin bağlantısı
    pub reply_to: Option<String>,
    /// Alıntılanacak gönderinin bağlantısı
    pub quote: Option<String>,
    /// İleri tarih, yerel saat: "2026-12-30T10:30" (yalnız tek, yanıt ve anket olmayan gönderi)
    pub schedule_at: Option<String>,
    /// Anket (yalnız tek, medyasız gönderi)
    pub poll: Option<Anket>,
    /// Kim yanıtlayabilir: everyone, following, verified, mentioned
    pub reply_control: Option<String>,
    /// Hassas içerik işareti: adult, violence, other (yalnız tek gönderi, tek medya)
    #[serde(default)]
    pub sensitive: Vec<String>,
    /// x_draft ile kaydedilmiş yerel taslak; verilirse başka alan verilmez
    pub draft_id: Option<String>,
}

#[derive(Deserialize, schemars::JsonSchema, Default)]
pub struct OkuArg {
    /// "home", "@kullanici" (kart + gönderiler), gönderi bağlantısı (zincir + yanıtlar),
    /// "search:kelime", "followers:@k", "following:@k", "notifications[:mentions|:verified]",
    /// "bookmarks", "bookmarks:folders", "bookmarks:<klasör no>", "lists", "list:<no>",
    /// "list:<no>:members", "dm", "dm:<konuşma bağlantısı>", "trends", "scheduled",
    /// uzun makale bağlantısı (.../article/<no>)
    pub target: String,
    /// Kaç öğe (varsayılan 10, en çok 50)
    pub limit: Option<u32>,
    /// Devam imleci: önceki yanıttaki `next`
    pub after: Option<String>,
    /// true: gönderi metinleri kısaltılmaz
    #[serde(default)]
    pub full: bool,
    /// Arama: top, latest, people, media. Profil: posts, replies, media, likes
    pub tab: Option<String>,
    /// Arama: bu kullanıcıdan
    pub from: Option<String>,
    /// Arama: bu kullanıcıya yanıt
    pub to: Option<String>,
    /// Arama: bu tarihten beri (2026-01-31)
    pub since: Option<String>,
    /// Arama: bu tarihten önce
    pub until: Option<String>,
    /// Arama: dil kodu (tr, en)
    pub lang: Option<String>,
    /// Arama: yalnız bunları içeren (media, images, videos, links, replies)
    #[serde(default)]
    pub filter: Vec<String>,
    /// Arama: dışarıda bırak (media, images, videos, links, replies, reposts)
    #[serde(default)]
    pub exclude: Vec<String>,
    /// Arama: en az beğeni
    pub min_likes: Option<u32>,
    /// Arama: en az yeniden gönderi
    pub min_reposts: Option<u32>,
    /// Arama: en az yanıt
    pub min_replies: Option<u32>,
}

#[derive(Deserialize, schemars::JsonSchema)]
pub struct ProfilArg {
    /// Görünen ad (en çok 50 karakter, boş olamaz)
    pub name: Option<String>,
    /// Biyografi (en çok 160 karakter); "" alanı boşaltır
    pub bio: Option<String>,
    /// Konum (en çok 30 karakter); "" alanı boşaltır
    pub location: Option<String>,
    /// Web sitesi (en çok 100 karakter); "" alanı boşaltır
    pub website: Option<String>,
}

#[derive(Debug)]
pub struct Dosya {
    pub yol: PathBuf,
    pub ad: String,
    pub mime: &'static str,
    pub boyut: u64,
    /// Önizleme anındaki içeriğin SHA-256 özeti; yayında gönderilecek baytlarla karşılaştırılır.
    pub ozet: String,
}

#[derive(Debug)]
pub struct Gonderi {
    pub metin: String,
    pub dosyalar: Vec<Dosya>,
    pub alt: Vec<String>,
}

pub struct Taslak {
    pub gonderiler: Vec<Gonderi>,
    pub yanit: Option<String>,
    pub zaman: Option<(String, String)>,
    /// Sayfaya giden biçim: {options, days, hours, minutes}
    pub anket: Option<Value>,
    pub yanit_kipi: Option<String>,
    pub hassas: Vec<String>,
}

/// Sayfaya gidecek argümanlar (okunacak adres `url` alanında).
#[derive(Debug)]
pub struct Hedef {
    pub args: Value,
    /// Kişisel alan (mesajlar, zamanlanmışlar, listelerim): beklenen hesap tanımlı olmalı.
    pub hesap_gerekli: bool,
}

pub fn gonderi_no(url: &str) -> Result<String> {
    let url = url.trim();
    let yol = url
        .strip_prefix("https://x.com/")
        .or_else(|| url.strip_prefix("https://twitter.com/"))
        .context("x.com gönderi bağlantısı gerekli")?;
    let mut p = yol.split(['?', '#']).next().unwrap_or_default().split('/');
    let (_, durum, no) = (p.next(), p.next(), p.next().unwrap_or_default());
    ensure!(
        durum == Some("status") && rakam(no),
        "gönderi bağlantısı tanınmadı: {url}"
    );
    Ok(no.to_string())
}

fn rakam(s: &str) -> bool {
    (1..=20).contains(&s.len()) && s.bytes().all(|b| b.is_ascii_digit())
}

pub fn kullanici(s: &str) -> Result<String> {
    let u = s.trim().trim_start_matches('@');
    ensure!(
        (1..=15).contains(&u.len()) && u.chars().all(|c| c.is_ascii_alphanumeric() || c == '_'),
        "geçersiz X kullanıcı adı: {s}"
    );
    Ok(u.to_string())
}

/// Silme ve sabitleme yalnız ayardaki hesabın gönderisinde: (numara, kanonik adres).
pub fn kendi_gonderisi(url: &str, hesap: &str) -> Result<(String, String)> {
    let no = gonderi_no(url)?;
    let yazar = url.trim().split('/').nth(3).unwrap_or_default();
    ensure!(
        yazar.eq_ignore_ascii_case(hesap),
        "bu işlem yalnız @{hesap} hesabının gönderisinde yapılır; bağlantıdaki ad: {yazar}"
    );
    let adres = format!("https://x.com/{hesap}/status/{no}");
    Ok((no, adres))
}

/// Verilen alanları doğrular; verilmeyene dokunulmaz.
pub fn profil_istegi(a: ProfilArg) -> Result<Map<String, Value>> {
    let mut istek = Map::new();
    let gelen = [a.name, a.bio, a.location, a.website];
    for ((alan, sinir), deger) in PROFIL_ALANLARI.into_iter().zip(gelen) {
        let Some(deger) = deger else { continue };
        let deger = deger.replace("\r\n", "\n").trim().to_string();
        // HTML maxlength gibi UTF-16 birimi sayılır.
        let uzun = deger.encode_utf16().count();
        ensure!(uzun <= sinir, "{alan} {uzun} karakter; sınır {sinir}");
        ensure!(
            alan == "bio" || !deger.contains('\n'),
            "{alan} tek satır olmalı"
        );
        ensure!(alan != "name" || !deger.is_empty(), "name boş olamaz");
        istek.insert(alan.to_string(), json!(deger));
    }
    ensure!(
        !istek.is_empty(),
        "en az bir alan ver: name, bio, location, website"
    );
    Ok(istek)
}

/// X web adresine protokol ya da sondaki "/" ekleyebilir; öbür alanlar birebir aranır.
pub fn ayni_deger(alan: &str, istenen: &str, okunan: &str) -> bool {
    if alan != "website" {
        return istenen == okunan.trim();
    }
    let sade = |s: &str| {
        let s = s.trim().to_lowercase();
        let s = s
            .strip_prefix("https://")
            .or_else(|| s.strip_prefix("http://"))
            .unwrap_or(&s);
        s.trim_end_matches('/').to_string()
    };
    sade(istenen) == sade(okunan)
}

fn yuzde_kodla(s: &str) -> String {
    s.bytes()
        .map(|b| match b {
            b'a'..=b'z' | b'A'..=b'Z' | b'0'..=b'9' | b'-' | b'_' | b'.' => (b as char).to_string(),
            _ => format!("%{b:02X}"),
        })
        .collect()
}

fn tarih(s: &str) -> Result<&str> {
    let s = s.trim();
    let bicim = s.len() == 10
        && s.bytes().enumerate().all(|(i, c)| match i {
            4 | 7 => c == b'-',
            _ => c.is_ascii_digit(),
        });
    ensure!(bicim, "tarih biçimi 2026-01-31 olmalı: {s}");
    Ok(s)
}

/// Arama süzgeçlerini X'in arama işleçlerine çevirir.
fn arama_sorgusu(a: &OkuArg, q: &str) -> Result<String> {
    let mut s = vec![q.trim().to_string()];
    for (islec, ad) in [("from", &a.from), ("to", &a.to)] {
        if let Some(ad) = ad {
            s.push(format!("{islec}:{}", kullanici(ad)?));
        }
    }
    for (islec, g) in [("since", &a.since), ("until", &a.until)] {
        if let Some(g) = g {
            s.push(format!("{islec}:{}", tarih(g)?));
        }
    }
    if let Some(l) = &a.lang {
        ensure!(
            (2..=3).contains(&l.len()) && l.bytes().all(|b| b.is_ascii_lowercase()),
            "lang: tr, en gibi bir dil kodu olmalı"
        );
        s.push(format!("lang:{l}"));
    }
    for (liste, on) in [(&a.filter, ""), (&a.exclude, "-")] {
        for f in liste {
            s.push(match f.as_str() {
                "media" | "images" | "videos" | "links" | "replies" => format!("{on}filter:{f}"),
                "reposts" if on == "-" => "-filter:nativeretweets".into(),
                _ => bail!("tanınmayan arama süzgeci: {f}"),
            });
        }
    }
    for (islec, n) in [
        ("min_faves", a.min_likes),
        ("min_retweets", a.min_reposts),
        ("min_replies", a.min_replies),
    ] {
        if let Some(n) = n {
            s.push(format!("{islec}:{n}"));
        }
    }
    s.retain(|p| !p.is_empty());
    ensure!(!s.is_empty(), "boş arama");
    Ok(s.join(" "))
}

fn suzgec_var(a: &OkuArg) -> bool {
    a.from.is_some()
        || a.to.is_some()
        || a.since.is_some()
        || a.until.is_some()
        || a.lang.is_some()
        || a.min_likes.is_some()
        || a.min_reposts.is_some()
        || a.min_replies.is_some()
        || !a.filter.is_empty()
        || !a.exclude.is_empty()
}

fn liste_no(s: &str) -> Result<String> {
    let s = s.trim().trim_end_matches('/');
    let no = s.strip_prefix("https://x.com/i/lists/").unwrap_or(s);
    ensure!(rakam(no), "liste numarası ya da bağlantısı gerekli: {s}");
    Ok(no.to_string())
}

fn konusma_adresi(s: &str) -> Result<String> {
    let s = s.trim().trim_end_matches('/');
    let (on, no) = if let Some(k) = s.strip_prefix("https://x.com/i/chat/") {
        ("i/chat", k)
    } else {
        (
            "messages",
            s.strip_prefix("https://x.com/messages/").unwrap_or(s),
        )
    };
    ensure!(
        (1..=60).contains(&no.len())
            && no.bytes().any(|b| b.is_ascii_digit())
            && no
                .bytes()
                .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_'),
        "konuşma bağlantısı tanınmadı: {s} (x_read \"dm\" yanıtındaki url'yi ver)"
    );
    Ok(format!("https://x.com/{on}/{no}"))
}

/// `https://x.com/<ad>/article/<no>` ya da `/i/article/<no>`.
fn makale_adresi(s: &str) -> Result<String> {
    let yol = s
        .trim()
        .strip_prefix("https://x.com/")
        .context("x.com makale bağlantısı gerekli")?;
    let p: Vec<&str> = yol
        .split(['?', '#'])
        .next()
        .unwrap_or_default()
        .trim_end_matches('/')
        .split('/')
        .collect();
    ensure!(
        p.len() == 3 && p[1] == "article" && rakam(p[2]) && kullanici(p[0]).is_ok(),
        "makale bağlantısı tanınmadı: {s}"
    );
    Ok(format!("https://x.com/{}/article/{}", p[0], p[2]))
}

/// Hedef metnini adrese ve sayfa okuyucusuna çevirir. İlgisiz süzgeç sessizce yok sayılmaz.
pub fn hedef_coz(a: &OkuArg, hesap: &str) -> Result<Hedef> {
    let h = a.target.trim();
    let tab = a.tab.as_deref().map(str::trim);
    let arama = h.strip_prefix("search:");
    ensure!(
        arama.is_some() || !suzgec_var(a),
        "from, since, filter gibi süzgeçler yalnız \"search:\" hedefinde kullanılır"
    );
    let mut hesap_gerekli = false;
    let mut ek = json!({});
    let x = |yol: &str| format!("https://x.com/{yol}");
    let (url, tur) = if let Some(q) = arama {
        let sorgu = arama_sorgusu(a, q)?;
        let (f, tur) = match tab {
            None | Some("top") => ("", "gonderiler"),
            Some("latest") => ("&f=live", "gonderiler"),
            Some("media") => ("&f=media", "gonderiler"),
            Some("people") => ("&f=user", "kullanicilar"),
            Some(t) => bail!("arama sekmesi: top, latest, people, media ({t} değil)"),
        };
        let url = x(&format!(
            "search?q={}&src=typed_query{f}",
            yuzde_kodla(&sorgu)
        ));
        (url, tur)
    } else if h == "home" {
        (x("home"), "gonderiler")
    } else if h == "bookmarks" {
        (x("i/bookmarks"), "gonderiler")
    } else if h == "bookmarks:folders" {
        (x("i/bookmarks"), "klasorler")
    } else if let Some(no) = h.strip_prefix("bookmarks:") {
        ensure!(rakam(no), "yer işareti klasör numarası gerekli");
        (x(&format!("i/bookmarks/{no}")), "gonderiler")
    } else if h == "notifications" {
        (x("notifications"), "bildirimler")
    } else if let Some(s) = h.strip_prefix("notifications:") {
        ensure!(
            ["mentions", "verified"].contains(&s),
            "bildirim sekmesi: mentions, verified"
        );
        (x(&format!("notifications/{s}")), "bildirimler")
    } else if h == "trends" {
        (x("explore/tabs/trending"), "gundem")
    } else if h == "lists" {
        ensure!(!hesap.is_empty(), "listelerim için beklenen hesap gerekli");
        hesap_gerekli = true;
        (x(&format!("{hesap}/lists")), "listeler")
    } else if let Some(l) = h.strip_prefix("list:") {
        match l.strip_suffix(":members") {
            Some(l) => (
                x(&format!("i/lists/{}/members", liste_no(l)?)),
                "kullanicilar",
            ),
            None => (x(&format!("i/lists/{}", liste_no(l)?)), "gonderiler"),
        }
    } else if let Some(k) = h.strip_prefix("followers:") {
        (x(&format!("{}/followers", kullanici(k)?)), "kullanicilar")
    } else if let Some(k) = h.strip_prefix("following:") {
        (x(&format!("{}/following", kullanici(k)?)), "kullanicilar")
    } else if h == "dm" {
        hesap_gerekli = true;
        (x("messages"), "dm_kutusu")
    } else if let Some(k) = h.strip_prefix("dm:") {
        ensure!(a.after.is_none(), "mesaj okumada after kullanılmaz");
        hesap_gerekli = true;
        (konusma_adresi(k)?, "dm")
    } else if h == "scheduled" {
        hesap_gerekli = true;
        (x("compose/post/unsent/scheduled"), "zamanlanmis")
    } else if h.contains("/article/") {
        (
            makale_adresi(h.strip_prefix("article:").unwrap_or(h))?,
            "makale",
        )
    } else if h.contains("/status/") {
        let no = gonderi_no(h)?;
        ek["id"] = json!(no);
        (x(&format!("i/status/{no}")), "zincir")
    } else {
        let ad = h.strip_prefix("https://x.com/").unwrap_or(h);
        let ad = kullanici(ad.trim_end_matches('/'))?;
        ek["user"] = json!(ad);
        let son = match tab {
            None | Some("posts") => "",
            Some("replies") => "/with_replies",
            Some("media") => "/media",
            Some("likes") => "/likes",
            Some(t) => bail!("profil sekmesi: posts, replies, media, likes ({t} değil)"),
        };
        (x(&format!("{ad}{son}")), "profil")
    };
    ensure!(
        tab.is_none() || arama.is_some() || tur == "profil",
        "tab yalnız arama ve profil hedefinde kullanılır"
    );
    ek["url"] = json!(url);
    ek["kind"] = json!(tur);
    ek["limit"] = json!(a.limit.unwrap_or(10).clamp(1, 50));
    ek["full"] = json!(a.full);
    if let Some(s) = &a.after {
        ek["after"] = json!(s);
    }
    Ok(Hedef {
        args: ek,
        hesap_gerekli,
    })
}

/// X'in ağırlıklı sayımı: bağlantı 23, çoğu Latin harfi 1, emoji ve CJK 2.
pub fn uzunluk(s: &str) -> usize {
    s.split_inclusive(char::is_whitespace)
        .map(|k| {
            let t = k.trim_end();
            let (govde, kuyruk) = if t.starts_with("http://") || t.starts_with("https://") {
                (23, &k[t.len()..])
            } else {
                (0, k)
            };
            govde
                + kuyruk
                    .chars()
                    .map(|c| match c as u32 {
                        0..=4351 | 8192..=8205 | 8208..=8223 | 8242..=8247 => 1,
                        _ => 2,
                    })
                    .sum::<usize>()
        })
        .sum()
}

/// İçeriğin SHA-256 özeti. Büyük video belleğe alınmadan okunur.
pub fn ozet(mut kaynak: impl Read) -> std::io::Result<String> {
    let mut ozet = Sha256::new();
    let mut tampon = vec![0u8; 64 * 1024];
    loop {
        let n = kaynak.read(&mut tampon)?;
        if n == 0 {
            return Ok(hex::encode(ozet.finalize()));
        }
        ozet.update(&tampon[..n]);
    }
}

fn dosya_coz(girdi: &str) -> Result<Dosya> {
    let yol = PathBuf::from(girdi.trim().trim_matches('"'));
    let uzanti = yol
        .extension()
        .and_then(|u| u.to_str())
        .unwrap_or_default()
        .to_lowercase();
    let (mime, sinir_mb) = match uzanti.as_str() {
        "jpg" | "jpeg" => ("image/jpeg", 5),
        "png" => ("image/png", 5),
        "webp" => ("image/webp", 5),
        "gif" => ("image/gif", 15),
        "mp4" => ("video/mp4", 512),
        "mov" => ("video/quicktime", 512),
        _ => bail!("desteklenmeyen medya türü: {girdi}"),
    };
    let bilgi = std::fs::metadata(&yol).with_context(|| format!("dosya okunamadı: {girdi}"))?;
    ensure!(
        bilgi.is_file() && bilgi.len() > 0,
        "boş ya da dosya değil: {girdi}"
    );
    ensure!(
        bilgi.len() <= sinir_mb * 1024 * 1024,
        "dosya {sinir_mb} MB sınırını aşıyor: {girdi}"
    );
    let ad = yol
        .file_name()
        .and_then(|a| a.to_str())
        .context("dosya adı okunamadı")?
        .to_string();
    let ozet = std::fs::File::open(&yol)
        .and_then(ozet)
        .with_context(|| format!("dosya okunamadı: {girdi}"))?;
    Ok(Dosya {
        yol,
        ad,
        mime,
        boyut: bilgi.len(),
        ozet,
    })
}

fn zaman_coz(s: &str) -> Result<(String, String)> {
    let b = s.trim().as_bytes();
    let bicim = b.len() == 16
        && b.iter().enumerate().all(|(i, c)| match i {
            4 | 7 => *c == b'-',
            10 => *c == b'T' || *c == b' ',
            13 => *c == b':',
            _ => c.is_ascii_digit(),
        });
    ensure!(bicim, "schedule_at biçimi: 2026-12-30T10:30");
    let s = s.trim();
    let sayi = |a: usize, z: usize| s[a..z].parse::<u32>().unwrap_or(99);
    ensure!(
        (1..=12).contains(&sayi(5, 7))
            && (1..=31).contains(&sayi(8, 10))
            && sayi(11, 13) < 24
            && sayi(14, 16) < 60,
        "geçersiz tarih ya da saat: {s}"
    );
    Ok((s[..10].to_string(), s[11..].to_string()))
}

fn anket_coz(a: Anket) -> Result<Value> {
    ensure!((2..=4).contains(&a.options.len()), "ankette 2-4 seçenek");
    let secenekler: Vec<String> = a.options.iter().map(|s| s.trim().to_string()).collect();
    for (i, s) in secenekler.iter().enumerate() {
        ensure!(
            !s.is_empty() && !s.contains('\n') && uzunluk(s) <= SECENEK_SINIRI,
            "anket seçeneği boş, çok satırlı ya da {SECENEK_SINIRI} karakterden uzun: {s:?}"
        );
        ensure!(!secenekler[..i].contains(s), "anket seçenekleri aynı: {s}");
    }
    let (g, s, d) = if a.days + a.hours + a.minutes == 0 {
        (1, 0, 0)
    } else {
        (a.days, a.hours, a.minutes)
    };
    ensure!(
        g <= 7 && s <= 23 && d <= 59,
        "anket süresi: days 0-7, hours 0-23, minutes 0-59"
    );
    let toplam = g * 1440 + s * 60 + d;
    ensure!(
        (5..=7 * 1440).contains(&toplam),
        "anket süresi 5 dakika ile 7 gün arasında olmalı"
    );
    Ok(json!({ "options": secenekler, "days": g, "hours": s, "minutes": d }))
}

pub fn taslak_kur(a: HazirlaArg) -> Result<Taslak> {
    ensure!((1..=25).contains(&a.posts.len()), "1 ile 25 arası gönderi");
    let yanit = a.reply_to.as_deref().map(gonderi_no).transpose()?;
    let zaman = a.schedule_at.as_deref().map(zaman_coz).transpose()?;
    ensure!(
        zaman.is_none() || (a.posts.len() == 1 && yanit.is_none() && a.poll.is_none()),
        "X zincir, yanıt ve anketi zamanlayamaz"
    );
    let yanit_kipi = a.reply_control.map(|k| k.trim().to_lowercase());
    if let Some(k) = &yanit_kipi {
        ensure!(
            YANIT_KIPLERI.contains(&k.as_str()),
            "reply_control: {}",
            YANIT_KIPLERI.join(", ")
        );
        ensure!(yanit.is_none(), "yanıtta reply_control seçilemez");
    }
    let mut gonderiler = Vec::new();
    for p in a.posts {
        let dosyalar: Vec<Dosya> = p
            .media
            .iter()
            .map(|m| dosya_coz(m))
            .collect::<Result<_>>()?;
        let tekli = dosyalar
            .iter()
            .any(|d| d.mime.starts_with("video") || d.mime == "image/gif");
        ensure!(
            dosyalar.len() <= if tekli { 1 } else { 4 },
            "gönderi başına en çok 4 görsel ya da tek GIF/video"
        );
        ensure!(
            !p.text.trim().is_empty() || !dosyalar.is_empty(),
            "boş gönderi"
        );
        ensure!(
            p.alt.len() <= dosyalar.len(),
            "alt metin sayısı medya sayısından çok"
        );
        let alt: Vec<String> = p
            .alt
            .iter()
            .map(|s| s.replace("\r\n", "\n").trim().to_string())
            .collect();
        for (metin, d) in alt.iter().zip(&dosyalar) {
            ensure!(
                metin.chars().count() <= ALT_SINIRI,
                "alt metin {ALT_SINIRI} karakteri aşıyor: {}",
                d.ad
            );
            ensure!(
                metin.is_empty() || !d.mime.starts_with("video"),
                "videoya alt metin verilemez: {}",
                d.ad
            );
        }
        gonderiler.push(Gonderi {
            metin: p.text.replace("\r\n", "\n"),
            dosyalar,
            alt,
        });
    }
    if let Some(q) = a.quote.as_deref() {
        let no = gonderi_no(q)?;
        let ilk = &mut gonderiler[0].metin;
        if !ilk.is_empty() {
            ilk.push('\n');
        }
        ilk.push_str(&format!("https://x.com/i/status/{no}"));
    }
    for g in &gonderiler {
        ensure!(uzunluk(&g.metin) <= 25_000, "metin çok uzun");
    }
    let anket = match a.poll {
        Some(p) => {
            ensure!(
                gonderiler.len() == 1 && gonderiler[0].dosyalar.is_empty() && a.quote.is_none(),
                "anket yalnız tek, medyasız ve alıntısız gönderide olur"
            );
            Some(anket_coz(p)?)
        }
        None => None,
    };
    let mut hassas = Vec::new();
    for h in a.sensitive {
        let h = h.trim().to_lowercase();
        ensure!(
            HASSAS.contains(&h.as_str()),
            "sensitive: {}",
            HASSAS.join(", ")
        );
        if !hassas.contains(&h) {
            hassas.push(h);
        }
    }
    ensure!(
        hassas.is_empty() || (gonderiler.len() == 1 && gonderiler[0].dosyalar.len() == 1),
        "hassas içerik işareti yalnız tek gönderide ve tek medyada uygulanır"
    );
    Ok(Taslak {
        gonderiler,
        yanit,
        zaman,
        anket,
        yanit_kipi,
        hassas,
    })
}

#[cfg(test)]
mod testler {
    use super::*;

    fn oku(target: &str) -> OkuArg {
        OkuArg {
            target: target.into(),
            ..Default::default()
        }
    }

    fn coz(target: &str) -> (String, String, bool) {
        let h = hedef_coz(&oku(target), "deneme_x").unwrap();
        (
            h.args["url"]
                .as_str()
                .unwrap()
                .replace("https://x.com/", ""),
            h.args["kind"].as_str().unwrap().into(),
            h.hesap_gerekli,
        )
    }

    #[test]
    fn hedefler() {
        for (hedef, url, tur, hesap) in [
            ("home", "home", "gonderiler", false),
            ("@jack", "jack", "profil", false),
            ("https://x.com/jack/", "jack", "profil", false),
            (
                "https://x.com/a/status/12?s=1",
                "i/status/12",
                "zincir",
                false,
            ),
            ("followers:@a", "a/followers", "kullanicilar", false),
            ("following:a", "a/following", "kullanicilar", false),
            ("notifications", "notifications", "bildirimler", false),
            (
                "notifications:mentions",
                "notifications/mentions",
                "bildirimler",
                false,
            ),
            ("bookmarks", "i/bookmarks", "gonderiler", false),
            ("bookmarks:folders", "i/bookmarks", "klasorler", false),
            ("bookmarks:55", "i/bookmarks/55", "gonderiler", false),
            ("trends", "explore/tabs/trending", "gundem", false),
            ("lists", "deneme_x/lists", "listeler", true),
            ("list:7", "i/lists/7", "gonderiler", false),
            (
                "list:https://x.com/i/lists/7:members",
                "i/lists/7/members",
                "kullanicilar",
                false,
            ),
            ("dm", "messages", "dm_kutusu", true),
            ("dm:12-34", "messages/12-34", "dm", true),
            ("dm:https://x.com/i/chat/12-34", "i/chat/12-34", "dm", true),
            (
                "scheduled",
                "compose/post/unsent/scheduled",
                "zamanlanmis",
                true,
            ),
            (
                "https://x.com/a/article/99",
                "a/article/99",
                "makale",
                false,
            ),
            (
                "article:https://x.com/i/article/99",
                "i/article/99",
                "makale",
                false,
            ),
        ] {
            assert_eq!(coz(hedef), (url.into(), tur.into(), hesap), "{hedef}");
        }
        for kotu in [
            "https://kotu.example/a",
            "https://kotu.example/a/status/1",
            "https://kotu.example/a/article/1",
            "../settings",
            "a/b",
            "",
            "list:abc",
            "bookmarks:../1",
            "dm:settings",
            "dm:../../1",
            "notifications:x",
            "followers:a/b",
            "search:",
        ] {
            assert!(
                hedef_coz(&oku(kotu), "deneme_x").is_err(),
                "{kotu:?} kabul edildi"
            );
        }
        assert!(hedef_coz(&oku("lists"), "").is_err());
        let h = hedef_coz(&oku("https://x.com/a/status/12"), "").unwrap();
        assert_eq!(
            (h.args["id"].as_str(), h.args["limit"].as_u64()),
            (Some("12"), Some(10))
        );
    }

    #[test]
    fn arama_suzgecleri_islece_donusur() {
        let a = OkuArg {
            target: "search:diz & kalça".into(),
            tab: Some("latest".into()),
            from: Some("@Biri".into()),
            since: Some("2026-01-01".into()),
            lang: Some("tr".into()),
            filter: vec!["images".into()],
            exclude: vec!["reposts".into(), "replies".into()],
            min_likes: Some(5),
            limit: Some(999),
            after: Some("42".into()),
            full: true,
            ..Default::default()
        };
        let h = hedef_coz(&a, "").unwrap();
        assert_eq!(
            h.args["url"],
            "https://x.com/search?q=diz%20%26%20kal%C3%A7a%20from%3ABiri%20since%3A2026-01-01%20lang%3Atr%20filter%3Aimages%20-filter%3Anativeretweets%20-filter%3Areplies%20min_faves%3A5&src=typed_query&f=live"
        );
        assert_eq!(h.args["limit"], 50);
        assert_eq!(h.args["after"], "42");
        assert_eq!(h.args["full"], true);
        let kisi = OkuArg {
            tab: Some("people".into()),
            ..oku("search:fizyo")
        };
        assert_eq!(hedef_coz(&kisi, "").unwrap().args["kind"], "kullanicilar");

        for kotu in [
            OkuArg {
                since: Some("1.1.2026".into()),
                ..oku("search:a")
            },
            OkuArg {
                lang: Some("Türkçe".into()),
                ..oku("search:a")
            },
            OkuArg {
                filter: vec!["reposts".into()],
                ..oku("search:a")
            },
            OkuArg {
                tab: Some("x".into()),
                ..oku("search:a")
            },
            OkuArg {
                from: Some("a".into()),
                ..oku("home")
            },
            OkuArg {
                tab: Some("latest".into()),
                ..oku("home")
            },
            OkuArg {
                tab: Some("live".into()),
                ..oku("@a")
            },
        ] {
            assert!(hedef_coz(&kotu, "").is_err(), "{}", kotu.target);
        }
        let medya = OkuArg {
            tab: Some("media".into()),
            ..oku("@a")
        };
        assert_eq!(
            hedef_coz(&medya, "").unwrap().args["url"],
            "https://x.com/a/media"
        );
    }

    #[test]
    fn agirlikli_uzunluk() {
        assert_eq!(uzunluk("şişli ğü"), 8);
        assert_eq!(uzunluk("a 🎉"), 4);
        assert_eq!(uzunluk("bak https://example.com/cok/uzun/bir/yol son"), 31);
    }

    fn tek(metin: &str) -> HazirlaArg {
        HazirlaArg {
            posts: vec![Parca {
                text: metin.into(),
                ..Default::default()
            }],
            ..Default::default()
        }
    }

    #[test]
    fn taslak_kurallari() {
        let kur = |schedule: Option<&str>, reply: Option<&str>| {
            taslak_kur(HazirlaArg {
                reply_to: reply.map(Into::into),
                quote: Some("https://x.com/a/status/99".into()),
                schedule_at: schedule.map(Into::into),
                ..tek("selam")
            })
        };
        let t = kur(Some("2026-12-30T10:30"), None).unwrap();
        assert_eq!(t.gonderiler[0].metin, "selam\nhttps://x.com/i/status/99");
        assert_eq!(
            t.zaman,
            Some(("2026-12-30".to_string(), "10:30".to_string()))
        );
        assert!(kur(Some("2026-13-01T10:30"), None).is_err());
        assert!(kur(Some("2026-12-30T10:30"), Some("https://x.com/a/status/1")).is_err());
        let mut ini = tek("selam");
        ini.posts[0].media = vec!["C:\\Windows\\win.ini".into()];
        assert!(taslak_kur(ini).is_err());
    }

    #[test]
    fn anket_yanit_kipi_ve_hassas_kurallari() {
        let anket = |secenek: &[&str], days, minutes| {
            taslak_kur(HazirlaArg {
                poll: Some(Anket {
                    options: secenek.iter().map(|s| s.to_string()).collect(),
                    days,
                    hours: 0,
                    minutes,
                }),
                ..tek("hangisi")
            })
        };
        let v = anket(&[" a ", "b"], 0, 0).unwrap().anket.unwrap();
        assert_eq!(
            v,
            json!({ "options": ["a", "b"], "days": 1, "hours": 0, "minutes": 0 })
        );
        assert!(anket(&["a", "b", "c", "d"], 7, 0).is_ok());
        assert!(anket(&["a"], 1, 0).is_err());
        assert!(anket(&["a", "b", "c", "d", "e"], 1, 0).is_err());
        assert!(anket(&["a", "a"], 1, 0).is_err());
        assert!(anket(&["a", &"b".repeat(26)], 1, 0).is_err());
        assert!(anket(&["a", "b"], 7, 1).is_err());
        assert!(anket(&["a", "b"], 0, 4).is_err());
        let zamanli = HazirlaArg {
            poll: Some(Anket {
                options: vec!["a".into(), "b".into()],
                days: 1,
                hours: 0,
                minutes: 0,
            }),
            schedule_at: Some("2027-01-01T10:00".into()),
            ..tek("x")
        };
        assert!(taslak_kur(zamanli).is_err());

        let kip = |k: &str, yanit: Option<&str>| {
            taslak_kur(HazirlaArg {
                reply_control: Some(k.into()),
                reply_to: yanit.map(Into::into),
                ..tek("x")
            })
        };
        assert_eq!(
            kip("Following", None).unwrap().yanit_kipi.as_deref(),
            Some("following")
        );
        assert!(kip("herkes", None).is_err());
        assert!(kip("verified", Some("https://x.com/a/status/1")).is_err());

        let dizin = std::env::temp_dir().join(format!("xk-girdi-{}", std::process::id()));
        std::fs::create_dir_all(&dizin).unwrap();
        let (png, mp4) = (dizin.join("a.png"), dizin.join("v.mp4"));
        std::fs::write(&png, b"1").unwrap();
        std::fs::write(&mp4, b"1").unwrap();
        let medyali = |yollar: &[&PathBuf], alt: &[&str], hassas: &[&str]| {
            taslak_kur(HazirlaArg {
                posts: vec![Parca {
                    text: "x".into(),
                    media: yollar.iter().map(|y| y.display().to_string()).collect(),
                    alt: alt.iter().map(|s| s.to_string()).collect(),
                }],
                sensitive: hassas.iter().map(|s| s.to_string()).collect(),
                ..Default::default()
            })
        };
        let t = medyali(&[&png], &[" kedi "], &["adult", "Adult"]).unwrap();
        assert_eq!(
            (t.gonderiler[0].alt[0].as_str(), t.hassas.len()),
            ("kedi", 1)
        );
        assert!(medyali(&[&png], &["a", "b"], &[]).is_err());
        assert!(medyali(&[&png], &[&"a".repeat(1001)], &[]).is_err());
        assert!(medyali(&[&mp4], &["video"], &[]).is_err());
        assert!(medyali(&[&mp4], &[""], &["violence"]).is_ok());
        assert!(medyali(&[&png], &[], &["gizli"]).is_err());
        assert!(medyali(&[&png, &png], &[], &["other"]).is_err());
        assert!(medyali(&[], &[], &["other"]).is_err());
        std::fs::remove_dir_all(&dizin).unwrap();
    }

    #[test]
    fn silme_yalniz_kendi_gonderisinde() {
        let (no, url) =
            kendi_gonderisi("https://twitter.com/Deneme_X/status/77?s=1", "deneme_x").unwrap();
        assert_eq!(
            (no.as_str(), url.as_str()),
            ("77", "https://x.com/deneme_x/status/77")
        );
        for kotu in [
            "https://x.com/baskasi/status/77",
            "https://x.com/i/status/77",
            "https://x.com/deneme_x",
            "https://kotu.example/deneme_x/status/77",
        ] {
            assert!(
                kendi_gonderisi(kotu, "deneme_x").is_err(),
                "{kotu:?} kabul edildi"
            );
        }
    }

    #[test]
    fn profil_alanlari_dogrulanir() {
        let kur = |name: Option<String>, bio: Option<String>, website: Option<String>| {
            profil_istegi(ProfilArg {
                name,
                bio,
                location: None,
                website,
            })
        };
        let v = kur(None, Some(" bir\r\niki ".into()), Some(String::new())).unwrap();
        assert_eq!(v["bio"], "bir\niki");
        assert_eq!(v["website"], "");
        assert!(!v.contains_key("name") && !v.contains_key("location"));
        assert!(kur(None, None, None).is_err());
        assert!(kur(Some(" ".into()), None, None).is_err());
        assert!(kur(Some("a\nb".into()), None, None).is_err());
        assert!(kur(Some("ş".repeat(50)), None, None).is_ok());
        assert!(kur(Some("a".repeat(51)), None, None).is_err());
        assert!(kur(None, Some("a".repeat(161)), None).is_err());
        assert!(kur(None, None, Some("a".repeat(101))).is_err());
        assert!(ayni_deger("website", "Ornek.com", "https://ornek.com/"));
        assert!(!ayni_deger("website", "ornek.com", "baska.com"));
        assert!(!ayni_deger("bio", "a", "A"));
    }
}
