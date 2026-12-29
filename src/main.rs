//! X Köprüsü: X (Twitter) için API'siz, yerel MCP sunucusu. Toplu otomasyon bilerek yoktur.

mod chrome;
mod cikti;
mod depo;
mod girdi;
mod guvenlik;
mod indir;
mod kopru;
mod onay;
mod x;

use anyhow::{Result, bail};
use rmcp::{ServiceExt, transport::stdio};

const KULLANIM: &str = "kullanım:
  x-kopru                              MCP sunucusu (stdio)
  x-kopru kur [--hesap <kullanıcıadı>]  anahtarı ve eklenti/ayar.js dosyasını yazar
  x-kopru x-kip otomatik|taslak        gönderim kipi
ortam: XK_SALT_OKUMA=1 (hiçbir yazma yapılmaz), XK_INDIR (medya indirme klasörü)";

#[tokio::main]
async fn main() -> Result<()> {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let args: Vec<&str> = args.iter().map(String::as_str).collect();
    match args[..] {
        [] => {
            let ayar = depo::ayar()?;
            let chrome_ayari = ayar.chrome.clone();
            let sunucu = x::Mcp::yeni(ayar);
            // Eklenti erken bağlanabilsin diye köprü ilk araç çağrısını beklemez;
            // köprü gecikirse MCP el sıkışması da beklemez.
            let kopru = sunucu.clone();
            tokio::spawn(async move {
                if let Err(e) = kopru.hazirla_kopru().await {
                    eprintln!("köprü henüz kurulamadı: {e}");
                }
            });
            let sonuc = sunucu.serve(stdio()).await?.waiting().await;
            // Köprünün gizli başlattığı Chrome, sunucu kapanınca açık kalmasın.
            tokio::task::spawn_blocking(move || chrome::cikarken_kapat(&chrome_ayari)).await?;
            sonuc?;
        }
        ["kur"] => kur(None)?,
        ["kur", "--hesap", ad] => kur(Some(ad))?,
        ["x-kip", kip @ ("otomatik" | "taslak")] => {
            depo::ayar()?;
            depo::alan_yaz("x_otomatik_gonder", (kip == "otomatik").into())?;
            println!("X gönderim kipi: {kip}");
        }
        _ => bail!("{KULLANIM}"),
    }
    Ok(())
}

fn kur(hesap: Option<&str>) -> Result<()> {
    // Geçersiz ad hiçbir dosya yazılmadan reddedilir.
    let hesap = hesap.map(girdi::kullanici).transpose()?;
    let ayar = depo::ayar()?;
    let yol = depo::eklenti_ayari_yaz(&ayar)?;
    println!("Eklenti anahtarı yazıldı: {}", yol.display());
    match hesap {
        Some(h) => {
            depo::alan_yaz("x_hesap", h.clone().into())?;
            println!(
                "Beklenen hesap: @{h} (çalışan MCP sunucusu yeniden başlatılınca geçerli olur)"
            );
        }
        None if ayar.x_hesap.is_empty() => println!(
            "Hesap tanımlı değil; yazma işlemleri için: x-kopru kur --hesap <kullanıcıadı>"
        ),
        None => println!("Beklenen hesap: @{}", ayar.x_hesap),
    }
    Ok(())
}
