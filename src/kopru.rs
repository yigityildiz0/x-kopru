//! Yerel köprü: 127.0.0.1 üzerinde WebSocket.
//!
//! Portu ilk alan MCP süreci "merkez" olur; eklenti ona bağlanır. Sonradan açılan
//! süreçler (Codex, Antigravity, ikinci sohbet) merkeze "eş" olarak bağlanır.
//! İki yön de aynı anahtarla HMAC sınamasından geçer: eklenti, anahtarı bilmeyen
//! bir programdan komut almaz.

use anyhow::{Result, anyhow, bail};
use futures_util::{SinkExt, StreamExt};
use hmac::{Hmac, KeyInit, Mac};
use serde_json::{Value, json};
use sha2::Sha256;
use std::{
    collections::HashMap,
    sync::{
        Arc,
        atomic::{AtomicBool, AtomicU64, Ordering},
    },
    time::{Duration, SystemTime, UNIX_EPOCH},
};
use tokio::{
    net::{TcpListener, TcpStream},
    sync::{Mutex, Notify, mpsc, oneshot},
    time::{Instant, timeout},
};
use tokio_tungstenite::{
    WebSocketStream, accept_hdr_async, connect_async,
    tungstenite::{
        Message,
        handshake::server::{ErrorResponse, Request, Response},
        http::StatusCode,
    },
};

use crate::{
    chrome,
    depo::{Ayar, rastgele_hex},
};

const EKLENTI_ADI: &str = "X Köprüsü (yerel)";
/// Santral ile sonradan açılan süreçler aynı sürüm olmalı.
const SURUM: &str = env!("CARGO_PKG_VERSION");
const EKLENTI_BEKLEME: Duration = Duration::from_secs(35);
const CAGRI_SINIRI: Duration = Duration::from_secs(110);
/// Chrome o an açık ya da kapanmakta olduğu için başlatılmadıysa bu arayla yeniden bakılır.
const YENIDEN_BAKMA: Duration = Duration::from_secs(1);
const SINAMA_SINIRI: Duration = Duration::from_secs(8);

fn mac(anahtar: &str, veri: &str) -> Result<Hmac<Sha256>> {
    let mut m = Hmac::<Sha256>::new_from_slice(anahtar.as_bytes())
        .map_err(|_| anyhow!("anahtar kullanılamıyor"))?;
    m.update(veri.as_bytes());
    Ok(m)
}

pub fn kanit(anahtar: &str, veri: &str) -> Result<String> {
    Ok(hex::encode(mac(anahtar, veri)?.finalize().into_bytes()))
}

fn kanit_dogru(anahtar: &str, veri: &str, gelen: &str) -> bool {
    match (mac(anahtar, veri), hex::decode(gelen)) {
        (Ok(m), Ok(b)) => m.verify_slice(&b).is_ok(),
        _ => false,
    }
}

async fn json_al<S>(akis: &mut S) -> Result<Value>
where
    S: StreamExt<Item = Result<Message, tokio_tungstenite::tungstenite::Error>> + Unpin,
{
    loop {
        let m = timeout(SINAMA_SINIRI, akis.next())
            .await
            .map_err(|_| anyhow!("sınama zaman aşımı"))?
            .ok_or_else(|| anyhow!("bağlantı kapandı"))??;
        if m.is_text() {
            return Ok(serde_json::from_str(m.to_text()?)?);
        }
    }
}

/// Karşı taraf sürüm bildirmiyorsa sürüm alışverişinden önceki eski sürümdür.
fn surum_uyusmazligi(santral: Option<&str>, oturum: Option<&str>) -> Option<String> {
    if santral == Some(SURUM) && oturum == Some(SURUM) {
        return None;
    }
    let sayilar = |s: Option<&str>| {
        s.map(|s| {
            s.split('.')
                .map(|p| p.parse().unwrap_or(0))
                .collect::<Vec<u32>>()
        })
    };
    let ad = |s: Option<&str>| s.unwrap_or("bildirmiyor").to_string();
    let kim = if sayilar(santral) < sayilar(oturum) {
        "eski sürüm santral çalışıyor"
    } else {
        "bu oturum eski sürümde kalmış"
    };
    Some(format!(
        "{kim} (santral: {}, bu oturum: {}), Claude'u yeniden başlatın (açıksa Codex ve Antigravity'yi de)",
        ad(santral),
        ad(oturum)
    ))
}

fn metin(v: &Value) -> Message {
    Message::text(v.to_string())
}

struct Eklenti {
    tx: mpsc::UnboundedSender<Message>,
    hesap: Option<String>,
}

type Bekleyenler = HashMap<u64, (u64, oneshot::Sender<Value>)>;

#[derive(Default)]
pub struct Merkez {
    chrome: chrome::Ayar,
    eklentiler: Mutex<HashMap<u64, Eklenti>>,
    bekleyen: Mutex<Bekleyenler>,
    sayac: AtomicU64,
    katildi: Notify,
}

impl Merkez {
    async fn dinle(self: Arc<Self>, dinleyici: TcpListener, anahtar: String) {
        loop {
            match dinleyici.accept().await {
                Ok((akis, _)) => {
                    let m = self.clone();
                    let a = anahtar.clone();
                    tokio::spawn(async move {
                        if let Err(e) = m.baglanti(akis, a).await {
                            eprintln!("köprü bağlantısı kapandı: {e}");
                        }
                    });
                }
                Err(e) => {
                    eprintln!("köprü kabul hatası: {e}");
                    tokio::time::sleep(Duration::from_secs(1)).await;
                }
            }
        }
    }

    async fn baglanti(self: Arc<Self>, akis: TcpStream, anahtar: String) -> Result<()> {
        let mut es = false;
        // Web sayfaları Origin taşır ve taklit edemez: yalnız eklenti (/ext) ve
        // Origin'siz yerel süreç (/peer) kabul edilir.
        #[allow(clippy::result_large_err)]
        let denetim = |istek: &Request, yanit: Response| -> Result<Response, ErrorResponse> {
            let origin = istek.headers().get("origin").and_then(|v| v.to_str().ok());
            match (istek.uri().path(), origin) {
                ("/ext", Some(o)) if o.starts_with("chrome-extension://") => Ok(yanit),
                ("/peer", None) => {
                    es = true;
                    Ok(yanit)
                }
                _ => {
                    let mut ret = ErrorResponse::new(None);
                    *ret.status_mut() = StatusCode::FORBIDDEN;
                    Err(ret)
                }
            }
        };
        let mut ws = timeout(SINAMA_SINIRI, accept_hdr_async(akis, denetim)).await??;

        let selam = json_al(&mut ws).await?;
        let n1 = selam["nonce"].as_str().unwrap_or_default().to_string();
        if n1.len() < 16 {
            bail!("geçersiz selam");
        }
        let n2 = rastgele_hex(16)?;
        ws.send(metin(&json!({
            "t": "challenge",
            "proof": kanit(&anahtar, &format!("hub:{n1}"))?,
            "nonce": n2,
            "surum": SURUM,
        })))
        .await?;
        let giris = json_al(&mut ws).await?;
        if !kanit_dogru(
            &anahtar,
            &format!("client:{n2}"),
            giris["proof"].as_str().unwrap_or_default(),
        ) {
            bail!("anahtar uyuşmuyor");
        }
        ws.send(metin(&json!({ "t": "ready" }))).await?;

        if es {
            let uyusmazlik = surum_uyusmazligi(Some(SURUM), selam["surum"].as_str());
            self.es_dongusu(ws, uyusmazlik).await
        } else {
            self.eklenti_dongusu(ws).await
        }
    }

    async fn eklenti_dongusu(self: Arc<Self>, ws: WebSocketStream<TcpStream>) -> Result<()> {
        let (mut yaz, mut oku) = ws.split();
        let (tx, mut rx) = mpsc::unbounded_channel::<Message>();
        let kimlik = self.sayac.fetch_add(1, Ordering::Relaxed);
        self.eklentiler.lock().await.insert(
            kimlik,
            Eklenti {
                tx: tx.clone(),
                hesap: None,
            },
        );
        self.katildi.notify_waiters();

        let yazici = tokio::spawn(async move {
            // MV3 servis çalışanını canlı tutmak için 30 saniyeden sık yokla.
            let mut yokla = tokio::time::interval(Duration::from_secs(20));
            loop {
                let m = tokio::select! {
                    m = rx.recv() => match m { Some(m) => m, None => break },
                    _ = yokla.tick() => metin(&json!({ "t": "ping" })),
                };
                if yaz.send(m).await.is_err() {
                    break;
                }
            }
        });

        while let Some(Ok(m)) = oku.next().await {
            if !m.is_text() {
                continue;
            }
            let Ok(v) = serde_json::from_str::<Value>(m.to_text()?) else {
                continue;
            };
            if let Some(h) = v["account"].as_str()
                && let Some(e) = self.eklentiler.lock().await.get_mut(&kimlik)
            {
                e.hesap = Some(h.to_string());
            }
            if v["t"] == "result"
                && let Some(id) = v["id"].as_u64()
                && let Some((_, kanal)) = self.bekleyen.lock().await.remove(&id)
            {
                let _ = kanal.send(v);
            }
        }

        yazici.abort();
        self.eklentiler.lock().await.remove(&kimlik);
        // Kopan eklentinin bekleyen çağrıları beklemeden düşsün.
        self.bekleyen.lock().await.retain(|_, (e, _)| *e != kimlik);
        Ok(())
    }

    async fn es_dongusu(
        self: Arc<Self>,
        ws: WebSocketStream<TcpStream>,
        uyusmazlik: Option<String>,
    ) -> Result<()> {
        let (mut yaz, mut oku) = ws.split();
        let (tx, mut rx) = mpsc::unbounded_channel::<Message>();
        let yazici = tokio::spawn(async move {
            while let Some(m) = rx.recv().await {
                if yaz.send(m).await.is_err() {
                    break;
                }
            }
        });
        while let Some(Ok(m)) = oku.next().await {
            if !m.is_text() {
                continue;
            }
            let Ok(v) = serde_json::from_str::<Value>(m.to_text()?) else {
                continue;
            };
            if v["t"] != "call" {
                continue;
            }
            // Sürümü tutmayan sürecin hiçbir komutu çalıştırılmaz; nedenini yanıtta görür.
            if let Some(neden) = &uyusmazlik {
                let mut yanit = hata("eski_surum", neden);
                yanit["t"] = json!("result");
                yanit["id"] = v["id"].clone();
                let _ = tx.send(metin(&yanit));
                continue;
            }
            let merkez = self.clone();
            let tx = tx.clone();
            tokio::spawn(async move {
                let cmd = v["cmd"].as_str().unwrap_or_default().to_string();
                let mut yanit = merkez.cagir(&cmd, v["args"].clone()).await;
                yanit["t"] = json!("result");
                yanit["id"] = v["id"].clone();
                let _ = tx.send(metin(&yanit));
            });
        }
        yazici.abort();
        Ok(())
    }

    async fn adaylar(&self, hesap: Option<&str>) -> Vec<u64> {
        let e = self.eklentiler.lock().await;
        let mut ids: Vec<u64> = e.keys().copied().collect();
        ids.sort_by_key(|id| (e[id].hesap.as_deref() != hesap, *id));
        ids
    }

    /// Yanıt her zaman `{ok, data}` ya da `{ok:false, code, error}` biçimindedir.
    pub async fn cagir(&self, cmd: &str, args: Value) -> Value {
        if cmd == "__durum" {
            let e = self.eklentiler.lock().await;
            let hesaplar: Vec<_> = e.values().map(|e| e.hesap.clone()).collect();
            return json!({ "ok": true, "data": { "bagli_tarayici": e.len(), "hesaplar": hesaplar } });
        }

        // Uzun komut sürerken de damga yenilenir; `bosta_sn` kısaysa Chrome işin ortasında kapanmaz.
        let bosta = self.chrome.bosta_sn.saturating_mul(1000);
        let mut nabiz =
            tokio::time::interval(Duration::from_millis((bosta / 3).clamp(300, 20_000)));
        let is = self.bagli_cagir(cmd, args);
        tokio::pin!(is);
        let y = loop {
            tokio::select! {
                y = &mut is => break y,
                _ = nabiz.tick() => self.chrome_kullanildi(),
            }
        };
        self.chrome_kullanildi();
        y
    }

    /// Köprünün gizli Chrome'u, iş sürdükçe boşta sayılmaz.
    fn chrome_kullanildi(&self) {
        let a = self.chrome.clone();
        tokio::task::spawn_blocking(move || chrome::kullanildi(&a));
    }

    async fn bagli_cagir(&self, cmd: &str, args: Value) -> Value {
        let son = Instant::now() + EKLENTI_BEKLEME;
        let mut baslatma: Option<chrome::Durum> = None;
        let hesap = args["account"].as_str().map(str::to_string);
        let adaylar = loop {
            // Denetimden önce kurulur: arada bağlanan eklentinin haberi kaçmaz.
            let katildi = self.katildi.notified();
            let adaylar = self.adaylar(hesap.as_deref()).await;
            if !adaylar.is_empty() {
                break adaylar;
            }
            // Chrome kapalıysa bir kez başlatılır. Açıksa eklenti kendisi yeniden bağlanabilir; o
            // sırada kapanıyorsa kapandıktan sonra başlatılır.
            let mut bakilir = baslatma.as_ref().is_none_or(|d| d.yeniden_bakilir());
            if bakilir {
                let a = self.chrome.clone();
                let d = tokio::task::spawn_blocking(move || chrome::baslat(&a)).await;
                let d = d.unwrap_or_else(|e| chrome::Durum::Hata(e.to_string()));
                bakilir = d.yeniden_bakilir();
                baslatma = Some(d);
            }
            let bitis = if bakilir {
                son.min(Instant::now() + YENIDEN_BAKMA)
            } else {
                son
            };
            let cokmus = baslatma == Some(chrome::Durum::Cokmus);
            if cokmus || (tokio::time::timeout_at(bitis, katildi).await.is_err() && bitis == son) {
                let d = baslatma.unwrap_or(chrome::Durum::Kapali);
                return hata("eklenti_yok", &d.aciklama(&self.chrome, EKLENTI_ADI));
            }
        };

        let mut yanit = hata("eklenti_yok", "eklenti bağlantısı koptu");
        for eklenti in adaylar {
            yanit = self.tek_cagri(eklenti, cmd, &args).await;
            // Yanlış hesap yanıtı hiçbir işlem yapılmadan döner; sıradaki tarayıcı denenebilir.
            if yanit["code"] != "yanlis_hesap" {
                break;
            }
            // Eski hesap bilgisi kalırsa medya parçaları bu tarayıcıya gider.
            if let Some(e) = self.eklentiler.lock().await.get_mut(&eklenti) {
                e.hesap = None;
            }
        }
        yanit
    }

    async fn tek_cagri(&self, eklenti: u64, cmd: &str, args: &Value) -> Value {
        let Some(tx) = self
            .eklentiler
            .lock()
            .await
            .get(&eklenti)
            .map(|e| e.tx.clone())
        else {
            return hata("eklenti_yok", "eklenti bağlantısı koptu");
        };
        let id = self.sayac.fetch_add(1, Ordering::Relaxed);
        let (gonder, al) = oneshot::channel();
        self.bekleyen.lock().await.insert(id, (eklenti, gonder));
        // Çağıran bu andan sonra vazgeçer; eklenti süresi geçmiş komutu çalıştırmaz.
        let son = (SystemTime::now() + CAGRI_SINIRI)
            .duration_since(UNIX_EPOCH)
            .map_or(0, |d| d.as_millis() as u64);
        if tx
            .send(metin(
                &json!({ "t": "call", "id": id, "cmd": cmd, "args": args, "son": son }),
            ))
            .is_err()
        {
            return hata("eklenti_yok", "eklentiye yazılamadı");
        }
        let sonuc = timeout(CAGRI_SINIRI, al).await;
        self.bekleyen.lock().await.remove(&id);
        match sonuc {
            Ok(Ok(v)) => v,
            Ok(Err(_)) => hata(
                "belirsiz",
                "eklenti yanıt vermeden koptu; işlem yapılmış olabilir",
            ),
            Err(_) => hata("belirsiz", "süre doldu; işlem yapılmış olabilir"),
        }
    }
}

/// Köprünün başlattığı gizli Chrome boşta kalınca kapatılır.
async fn bosta_izle(a: chrome::Ayar) {
    if !a.baslat || a.bosta_sn == 0 {
        return;
    }
    let ara = Duration::from_secs((a.bosta_sn / 4).clamp(1, 30));
    loop {
        tokio::time::sleep(ara).await;
        let a = a.clone();
        let _ = tokio::task::spawn_blocking(move || chrome::bosta_kapat(&a)).await;
    }
}

fn hata(code: &str, mesaj: &str) -> Value {
    json!({ "ok": false, "code": code, "error": mesaj })
}

/// Başka bir süreç merkezken kullanılan istemci.
pub struct Es {
    tx: mpsc::UnboundedSender<Message>,
    bekleyen: Arc<Mutex<HashMap<u64, oneshot::Sender<Value>>>>,
    sayac: AtomicU64,
    canli: Arc<AtomicBool>,
}

impl Es {
    async fn baglan(port: u16, anahtar: &str) -> Result<Arc<Self>> {
        // Portu WebSocket konuşmayan bir program tutuyorsa sonsuza dek beklenmez.
        let (mut ws, _) = timeout(
            SINAMA_SINIRI,
            connect_async(format!("ws://127.0.0.1:{port}/peer")),
        )
        .await
        .map_err(|_| anyhow!("{port} portunu başka bir program kullanıyor ve yanıt vermiyor"))??;
        let n1 = rastgele_hex(16)?;
        ws.send(metin(&json!({ "t": "hello", "nonce": n1, "surum": SURUM })))
            .await?;
        let sinama = json_al(&mut ws).await?;
        if !kanit_dogru(
            anahtar,
            &format!("hub:{n1}"),
            sinama["proof"].as_str().unwrap_or_default(),
        ) {
            bail!("portu kullanan program anahtarı bilmiyor; bağlanılmadı");
        }
        // Kanıttan sonra: bu gerçekten bizim santral. Saklanmaz; santral kapanınca yeniden denenir.
        if let Some(neden) = surum_uyusmazligi(sinama["surum"].as_str(), Some(SURUM)) {
            bail!("[eski_surum] {neden}");
        }
        let n2 = sinama["nonce"].as_str().unwrap_or_default();
        ws.send(metin(
            &json!({ "t": "auth", "proof": kanit(anahtar, &format!("client:{n2}"))? }),
        ))
        .await?;
        if json_al(&mut ws).await?["t"] != "ready" {
            bail!("merkez bağlantıyı kabul etmedi");
        }

        let (mut yaz, mut oku) = ws.split();
        let (tx, mut rx) = mpsc::unbounded_channel::<Message>();
        let bekleyen: Arc<Mutex<HashMap<u64, oneshot::Sender<Value>>>> = Arc::default();
        let canli = Arc::new(AtomicBool::new(true));
        tokio::spawn(async move {
            while let Some(m) = rx.recv().await {
                if yaz.send(m).await.is_err() {
                    break;
                }
            }
        });
        let (b, c) = (bekleyen.clone(), canli.clone());
        tokio::spawn(async move {
            while let Some(Ok(m)) = oku.next().await {
                let Ok(metin) = m.to_text() else { continue };
                let Ok(v) = serde_json::from_str::<Value>(metin) else {
                    continue;
                };
                if let Some(id) = v["id"].as_u64()
                    && let Some(k) = b.lock().await.remove(&id)
                {
                    let _ = k.send(v);
                }
            }
            c.store(false, Ordering::SeqCst);
            b.lock().await.clear();
        });
        Ok(Arc::new(Es {
            tx,
            bekleyen,
            sayac: AtomicU64::new(1),
            canli,
        }))
    }

    async fn cagir(&self, cmd: &str, args: Value) -> Value {
        let id = self.sayac.fetch_add(1, Ordering::Relaxed);
        let (gonder, al) = oneshot::channel();
        self.bekleyen.lock().await.insert(id, gonder);
        if self
            .tx
            .send(metin(
                &json!({ "t": "call", "id": id, "cmd": cmd, "args": args }),
            ))
            .is_err()
        {
            return hata("eklenti_yok", "merkeze yazılamadı");
        }
        match timeout(CAGRI_SINIRI + EKLENTI_BEKLEME, al).await {
            Ok(Ok(v)) => v,
            _ => hata("belirsiz", "merkez yanıt vermedi; işlem yapılmış olabilir"),
        }
    }
}

#[derive(Clone)]
enum Rol {
    Merkez(Arc<Merkez>),
    Es(Arc<Es>),
}

pub struct Kopru {
    ayar: Ayar,
    rol: Mutex<Option<Rol>>,
}

impl Kopru {
    pub fn yeni(ayar: Ayar) -> Self {
        Self {
            ayar,
            rol: Mutex::new(None),
        }
    }

    pub fn chrome_baslatir(&self) -> bool {
        self.ayar.chrome.baslat
    }

    /// Portu alabiliyorsa merkez, alamıyorsa eş olur. Merkez kapanınca eş yükselir.
    pub async fn hazirla(&self) -> Result<()> {
        self.rol().await.map(|_| ())
    }

    async fn rol(&self) -> Result<Rol> {
        let mut rol = self.rol.lock().await;
        match rol.as_ref() {
            Some(Rol::Merkez(m)) => return Ok(Rol::Merkez(m.clone())),
            Some(Rol::Es(e)) if e.canli.load(Ordering::SeqCst) => return Ok(Rol::Es(e.clone())),
            _ => {}
        }
        let yeni = match TcpListener::bind(("127.0.0.1", self.ayar.port)).await {
            Ok(dinleyici) => {
                let m = Arc::new(Merkez {
                    chrome: self.ayar.chrome.clone(),
                    ..Default::default()
                });
                tokio::spawn(bosta_izle(self.ayar.chrome.clone()));
                tokio::spawn(m.clone().dinle(dinleyici, self.ayar.anahtar.clone()));
                Rol::Merkez(m)
            }
            Err(_) => Rol::Es(Es::baglan(self.ayar.port, &self.ayar.anahtar).await?),
        };
        *rol = Some(yeni.clone());
        Ok(yeni)
    }

    /// Başarılı yanıtta `data`, aksi halde açıklamalı hata döner.
    pub async fn cagir(&self, cmd: &str, args: Value) -> Result<Value> {
        let yanit = match self.rol().await? {
            Rol::Merkez(m) => m.cagir(cmd, args).await,
            Rol::Es(e) => e.cagir(cmd, args).await,
        };
        if yanit["ok"] == true {
            Ok(yanit["data"].clone())
        } else {
            bail!(
                "[{}] {}",
                yanit["code"].as_str().unwrap_or("hata"),
                yanit["error"].as_str().unwrap_or("bilinmeyen hata")
            )
        }
    }
}

#[cfg(test)]
mod testler {
    use super::*;
    use tokio_tungstenite::tungstenite::client::IntoClientRequest;

    fn ayar(port: u16) -> Ayar {
        Ayar {
            anahtar: "deneme-anahtari".into(),
            port,
            ..Default::default()
        }
    }

    async fn bos_port() -> u16 {
        TcpListener::bind(("127.0.0.1", 0))
            .await
            .unwrap()
            .local_addr()
            .unwrap()
            .port()
    }

    type Istemci = WebSocketStream<tokio_tungstenite::MaybeTlsStream<TcpStream>>;

    async fn baglan(port: u16, origin: Option<&str>) -> Result<Istemci> {
        let mut istek = format!("ws://127.0.0.1:{port}/ext").into_client_request()?;
        if let Some(o) = origin {
            istek.headers_mut().insert("origin", o.parse()?);
        }
        Ok(connect_async(istek).await?.0)
    }

    /// Eklentiyi taklit eder; `hesap` dışındaki istekleri reddeder.
    async fn sahte_eklenti(port: u16, anahtar: &str, hesap: &'static str) -> Result<()> {
        let mut ws = baglan(port, Some("chrome-extension://deneme")).await?;
        let n1 = "0123456789abcdef0123";
        ws.send(metin(&json!({ "t": "hello", "nonce": n1 })))
            .await?;
        let s = json_al(&mut ws).await?;
        assert!(kanit_dogru(
            "deneme-anahtari",
            &format!("hub:{n1}"),
            s["proof"].as_str().unwrap()
        ));
        let n2 = s["nonce"].as_str().unwrap();
        ws.send(metin(
            &json!({ "t": "auth", "proof": kanit(anahtar, &format!("client:{n2}"))? }),
        ))
        .await?;
        if json_al(&mut ws).await?["t"] != "ready" {
            bail!("reddedildi");
        }
        tokio::spawn(async move {
            while let Some(Ok(m)) = ws.next().await {
                let v: Value =
                    serde_json::from_str(m.to_text().unwrap_or("{}")).unwrap_or_default();
                if v["t"] != "call" {
                    continue;
                }
                let istenen = v["args"]["account"].as_str().unwrap_or(hesap);
                let y = if istenen == hesap {
                    json!({ "t": "result", "id": v["id"], "ok": true, "account": hesap,
                            "data": { "cmd": v["cmd"], "hesap": hesap, "son": v["son"] } })
                } else {
                    json!({ "t": "result", "id": v["id"], "ok": false, "account": hesap,
                            "code": "yanlis_hesap", "error": "başka hesap açık" })
                };
                if ws.send(metin(&y)).await.is_err() {
                    break;
                }
            }
        });
        Ok(())
    }

    #[tokio::test]
    async fn iki_tarayici_ve_es_surec_dogru_hesaba_gider() {
        let port = bos_port().await;
        let merkez = Kopru::yeni(ayar(port));
        merkez.hazirla().await.unwrap();
        sahte_eklenti(port, "deneme-anahtari", "bir").await.unwrap();
        sahte_eklenti(port, "deneme-anahtari", "iki").await.unwrap();
        tokio::time::sleep(Duration::from_millis(100)).await;

        let v = merkez
            .cagir("x", json!({ "account": "iki" }))
            .await
            .unwrap();
        assert_eq!(v["hesap"], "iki");

        let es = Kopru::yeni(ayar(port));
        let v = es.cagir("y", json!({ "account": "bir" })).await.unwrap();
        assert_eq!(v["hesap"], "bir");
        assert_eq!(v["cmd"], "y");
        // Her komut son geçerlilik anını taşır.
        let simdi = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_millis() as u64;
        let kalan = v["son"].as_u64().unwrap().saturating_sub(simdi);
        assert!(kalan > 100_000 && kalan <= 110_000, "{kalan}");

        let e = es.cagir("y", json!({ "account": "uc" })).await.unwrap_err();
        assert!(e.to_string().contains("yanlis_hesap"));
    }

    #[tokio::test]
    async fn suskun_program_portu_tutarsa_acik_hata() {
        let suskun = TcpListener::bind(("127.0.0.1", 0)).await.unwrap();
        let k = Kopru::yeni(ayar(suskun.local_addr().unwrap().port()));
        let e = timeout(SINAMA_SINIRI * 2, k.hazirla()).await.unwrap();
        assert!(e.unwrap_err().to_string().contains("yanıt vermiyor"));
    }

    #[tokio::test]
    async fn web_sayfasi_ve_yanlis_anahtar_reddedilir() {
        let port = bos_port().await;
        let merkez = Kopru::yeni(ayar(port));
        merkez.hazirla().await.unwrap();
        assert!(baglan(port, Some("https://kotu.example")).await.is_err());
        assert!(baglan(port, None).await.is_err());
        assert!(sahte_eklenti(port, "yanlis", "bir").await.is_err());
        let v = merkez.cagir("__durum", json!({})).await.unwrap();
        assert_eq!(v["bagli_tarayici"], 0);
    }

    /// Sürüm bildirmeyen (ya da farklı bildiren) santral: araçlar "0 tarayıcı" demez, nedeni söyler.
    #[tokio::test]
    async fn eski_santral_acik_hata_verir() {
        for (surum, beklenen) in [
            (None, "eski sürüm santral çalışıyor"),
            (Some("0.0.1"), "eski sürüm santral çalışıyor"),
            (Some("999.0.0"), "bu oturum eski sürümde kalmış"),
        ] {
            let dinleyici = TcpListener::bind(("127.0.0.1", 0)).await.unwrap();
            let port = dinleyici.local_addr().unwrap().port();
            let santral = tokio::spawn(async move {
                let (akis, _) = dinleyici.accept().await.unwrap();
                let mut ws = tokio_tungstenite::accept_async(akis).await.unwrap();
                let selam = json_al(&mut ws).await.unwrap();
                assert_eq!(selam["surum"], SURUM);
                let n1 = selam["nonce"].as_str().unwrap();
                let mut sinama = json!({ "t": "challenge", "nonce": "0123456789abcdef",
                    "proof": kanit("deneme-anahtari", &format!("hub:{n1}")).unwrap() });
                if let Some(s) = surum {
                    sinama["surum"] = json!(s);
                }
                ws.send(metin(&sinama)).await.unwrap();
                let _ = ws.next().await;
            });
            let e = Kopru::yeni(ayar(port))
                .cagir("__durum", json!({}))
                .await
                .unwrap_err()
                .to_string();
            assert!(
                e.contains(beklenen) && e.contains("yeniden başlatın"),
                "{e}"
            );
            santral.await.unwrap();
        }
    }

    /// Güncellenmemiş oturum yeni santrale bağlanırsa komutu çalıştırılmaz, nedeni döner.
    #[tokio::test]
    async fn eski_oturum_yeni_santralde_acik_hata_alir() {
        let port = bos_port().await;
        let santral = Kopru::yeni(ayar(port));
        santral.hazirla().await.unwrap();
        let mut ws = connect_async(format!("ws://127.0.0.1:{port}/peer"))
            .await
            .unwrap()
            .0;
        ws.send(metin(&json!({ "t": "hello", "nonce": "0123456789abcdef" })))
            .await
            .unwrap();
        let s = json_al(&mut ws).await.unwrap();
        assert_eq!(s["surum"], SURUM);
        let n2 = s["nonce"].as_str().unwrap();
        let proof = kanit("deneme-anahtari", &format!("client:{n2}")).unwrap();
        ws.send(metin(&json!({ "t": "auth", "proof": proof })))
            .await
            .unwrap();
        assert_eq!(json_al(&mut ws).await.unwrap()["t"], "ready");
        ws.send(metin(&json!({ "t": "call", "id": 7, "cmd": "__durum" })))
            .await
            .unwrap();
        let y = json_al(&mut ws).await.unwrap();
        assert_eq!((&y["id"], &y["code"]), (&json!(7), &json!("eski_surum")));
        assert!(y["error"].as_str().unwrap().contains("yeniden başlatın"));
    }

    /// Chrome tam kapanırken gelen istek hata vermez: kapanınca yeniden başlatılır.
    #[cfg(windows)]
    #[tokio::test(flavor = "multi_thread")]
    #[ignore = "gerçek Chrome açar"]
    async fn kapanmakta_olan_chrome_yeniden_baslatilir() {
        use chrome::testler::{bekle, chrome_pid, gecici, temizle};
        let c = gecici("kapanan");
        let k = c.veri.clone().unwrap();
        assert_eq!(chrome::baslat(&c), chrome::Durum::Baslatildi);
        bekle("gizli pencere", 30, || {
            chrome::baslat(&c) == chrome::Durum::GizliAcik
        });
        let ilk = chrome_pid(&k);
        let mut a = ayar(0);
        a.chrome = c.clone();
        let m = Arc::new(Merkez {
            chrome: a.chrome,
            ..Default::default()
        });
        let is = tokio::spawn(async move { m.cagir("x", json!({})).await });
        tokio::time::sleep(Duration::from_millis(500)).await;
        chrome::cikarken_kapat(&c);
        bekle("yeni Chrome", 20, || {
            chrome_pid(&k).is_some_and(|p| Some(p) != ilk)
        });
        bekle("gizli pencere", 30, || {
            chrome::baslat(&c) == chrome::Durum::GizliAcik
        });
        is.abort();
        chrome::cikarken_kapat(&c);
        temizle(&c);
    }

    #[tokio::test]
    async fn cokmus_chrome_beklemeden_bildirilir() {
        let k = std::env::temp_dir().join(format!("kopru-cokmus-{}", std::process::id()));
        std::fs::create_dir_all(k.join("Default")).unwrap();
        std::fs::write(
            k.join("Default").join("Preferences"),
            r#"{"profile":{"exit_type":"Crashed"}}"#,
        )
        .unwrap();
        let mut a = ayar(0);
        a.chrome.baslat = true;
        a.chrome.yol = Some(std::env::current_exe().unwrap());
        a.chrome.veri = Some(k.clone());
        let t = Instant::now();
        let m = Merkez {
            chrome: a.chrome,
            ..Default::default()
        };
        let y = m.cagir("x", json!({})).await;
        assert_eq!(y["code"], "eklenti_yok");
        if cfg!(windows) {
            assert!(
                y["error"].as_str().unwrap().contains("düzgün kapanmamış"),
                "{y}"
            );
            assert!(t.elapsed() < Duration::from_secs(10));
        }
        let _ = std::fs::remove_dir_all(k);
    }
}
