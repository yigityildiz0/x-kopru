// Yerel MCP sunucusuna bağlanır, komutları kendi X penceresinde çalıştırır.
try {
  importScripts('ayar.js'); // `x-kopru kur` üretir
} catch {
  // kurulum yapılmamış; açılır pencere söyler
}

const X = 'https://x.com';
// Bu işlevlerden yanıt gelmezse işlem yapılmış olabilir: "belirsiz", yeniden denenmez.
const DEGISTIREN = ['gonder', 'sil', 'zamanliSil', 'profilYaz', 'eylem'];
// Adresi sunucudan gelen komutlar ve sayfada çalışan işlevleri.
const SAYFA_KOMUTLARI = { x_oku: 'oku', x_medya: 'medya', x_eylem: 'eylem', x_gonderi: 'gonderi', x_sil: 'sil', x_zamanli_bul: 'zamanliBul', x_zamanli_sil: 'zamanliSil' };
const MEDYA = /^https:\/\/(pbs|video)\.twimg\.com\//;
const PARCA = 3 * 1024 * 1024;
// Gönderi birkaç çağrıda hazırlanır; arada başka MCP sürecinin çağrısı pencereyi başka yere götürmesin.
const YAYIN_ADIMLARI = ['x_ac', 'x_parca', 'x_yaz', 'x_zamanla', 'x_hazir'];
const YAYIN_BEKLEME = 30000;
let yayin = null; // { surec, son }
const enc = new TextEncoder();
let ws = null;
let hazir = false;
let calisiyor = false;
let kuyruk = Promise.resolve();

const uyu = (ms) => new Promise((r) => setTimeout(r, ms));
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');

class Hata extends Error {
  constructor(code, mesaj) {
    super(mesaj);
    this.code = code;
  }
}

async function kanit(veri) {
  const k = await crypto.subtle.importKey('raw', enc.encode(self.AYAR.anahtar), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', k, enc.encode(veri)));
}

async function kapali() {
  return !!(await chrome.storage.local.get('kapali')).kapali;
}

// İş penceresi `dakika` sonra kapanır. Sunucu gidince kısaltılır: köprünün gizli açtığı Chrome,
// iş penceresi yüzünden açık kalmasın.
async function kapanisKur(dakika) {
  const { pencereId } = await chrome.storage.session.get('pencereId');
  if (pencereId) chrome.alarms.create('pencereyi-kapat', { delayInMinutes: dakika });
}

async function baglan() {
  if (!self.AYAR || (await kapali())) return;
  if (ws && ws.readyState <= WebSocket.OPEN) return;
  const s = new WebSocket(`ws://127.0.0.1:${self.AYAR.port}/ext`);
  ws = s;
  hazir = false;
  let dogrulandi = false;
  let bagliydi = false;
  const nonce = hex(crypto.getRandomValues(new Uint8Array(16)));
  s.onopen = () => s.send(JSON.stringify({ t: 'hello', nonce }));
  s.onmessage = async (olay) => {
    const m = JSON.parse(olay.data);
    if (m.t === 'challenge') {
      // Karşıdaki anahtarı bilmiyorsa (portu kapmış yabancı program) kes.
      if (m.proof !== (await kanit(`hub:${nonce}`))) return s.close();
      dogrulandi = true;
      s.send(JSON.stringify({ t: 'auth', proof: await kanit(`client:${m.nonce}`) }));
    } else if (!dogrulandi) {
      // Kanıt sunmadan "ready" ya da "call" gönderen program anahtarı bilmiyordur.
      return s.close();
    } else if (m.t === 'ready') {
      hazir = true;
      bagliydi = true;
      await kapanisKur(10);
    } else if (m.t === 'ping') {
      s.send('{"t":"pong"}');
    } else if (m.t === 'call' && hazir) {
      // Tek pencere var: komutlar sırayla çalışır.
      kuyruk = kuyruk.then(async () => {
        // Sırada beklerken bağlantı koptuysa çağıran vazgeçmiştir; sonradan işlem yapılmaz.
        if (s.readyState !== WebSocket.OPEN) return;
        calisiyor = true;
        const yanit = await calistir(m);
        calisiyor = false;
        s.send(JSON.stringify(yanit));
      });
    }
  };
  s.onclose = () => {
    if (ws !== s) return;
    if (bagliydi) kapanisKur(0.5);
    ws = null;
    hazir = false;
    setTimeout(baglan, 5000);
  };
}

async function calistir({ id, cmd, args, son }) {
  const yanit = { t: 'result', id };
  try {
    // Sırada beklerken süresi dolduysa çağıran "belirsiz" yanıtını almıştır; sonradan işlem yapılmaz.
    if (son && Date.now() > son) throw new Hata('sure_doldu', 'komutun süresi doldu; çalıştırılmadı');
    if (await kapali()) throw new Hata('kapali', 'eklenti kapatılmış');
    chrome.alarms.create('pencereyi-kapat', { delayInMinutes: 10 });
    // Pencere gerektirmez.
    if (cmd === 'x_medya_parca') yanit.data = await medyaParca(args);
    else {
      if (yayin && yayin.surec !== args.surec && Date.now() < yayin.son) throw new Hata('mesgul', 'başka bir oturum X penceresinde gönderi hazırlıyor; biraz sonra yeniden deneyin');
      yayin = null;
      yanit.data = await komut(cmd, son ? { ...args, son } : args);
      if (YAYIN_ADIMLARI.includes(cmd)) yayin = { surec: args.surec, son: Date.now() + YAYIN_BEKLEME };
    }
    yanit.ok = true;
    // Sayfa hesabı doğruladı: merkez sonraki çağrıları (medya parçaları dahil) bu tarayıcıya yollar.
    if (args.account && !['x_parca', 'x_birak', 'x_medya_parca'].includes(cmd)) yanit.account = args.account;
  } catch (e) {
    yanit.ok = false;
    yanit.code = e.code || 'sayfa_hatasi';
    yanit.error = String(e.message || e);
  }
  return yanit;
}

// Medya baytları parça parça getirilir; çerez gönderilmez, yalnız X'in medya sunucuları.
async function medyaParca({ url, offset }) {
  if (!MEDYA.test(url)) throw new Hata('gecersiz_hedef', 'medya adresi beklenen sunucuda değil');
  const r = await fetch(url, { headers: { range: `bytes=${offset}-${offset + PARCA - 1}` }, credentials: 'omit', redirect: 'error' });
  if (!r.ok) throw new Hata('indirme_hatasi', `medya indirilemedi (HTTP ${r.status})`);
  const b = new Uint8Array(await r.arrayBuffer());
  // 206: istenen aralık geldi. 200: sunucu dosyanın tamamını verdi.
  const kismi = r.status === 206;
  const total = kismi ? Number(r.headers.get('content-range')?.split('/')[1]) : b.length;
  if (!total) throw new Hata('indirme_hatasi', 'medya boyutu okunamadı');
  const parca = kismi ? b : b.subarray(offset, offset + PARCA);
  let ikili = '';
  for (let i = 0; i < parca.length; i += 0x8000) ikili += String.fromCharCode(...parca.subarray(i, i + 0x8000));
  return { total, data: btoa(ikili) };
}

// Sayfada çalışır: yazma penceresinde metin ya da yalnız medya duruyor mu?
function bekleyenTaslak() {
  return [...document.querySelectorAll('[role="dialog"]')].some((d) => {
    const alanlar = [...d.querySelectorAll('textarea')];
    const medya = [...d.querySelectorAll('button,[role="button"]')].some((b) => /adlı dosyayı kaldır$|^Remove media$/.test(b.getAttribute('aria-label') || ''));
    return alanlar.some((t) => t.value) || (alanlar.length > 0 && medya);
  });
}

async function komut(cmd, args) {
  const tabId = await sekme();
  const x = (islev) => sayfada(tabId, islev, args);
  // Kullanıcıya bırakılan taslak varken pencere başka yere götürülmez.
  if (cmd in SAYFA_KOMUTLARI || ['x_ac', 'x_profil_oku', 'x_profil_yaz'].includes(cmd)) {
    const { taslak } = await chrome.storage.session.get('taslak');
    if (taslak) {
      const [r] = await chrome.scripting.executeScript({
        target: { tabId },
        func: bekleyenTaslak,
      });
      if (r?.result) throw new Hata('dolu_taslak', 'X penceresinde bekleyen taslak var; önce gönderin ya da silin');
      await chrome.storage.session.remove('taslak');
    }
  }
  switch (cmd) {
    case 'x_ac':
      await git(tabId, args.reply_id ? `${X}/intent/post?in_reply_to=${encodeURIComponent(args.reply_id)}` : `${X}/compose/post`);
      return x('ac');
    case 'x_parca':
      return x('parca');
    case 'x_yaz':
      return x('yaz');
    case 'x_zamanla':
      return x('zamanla');
    case 'x_hazir':
      return x('hazir');
    case 'x_gonder':
      return x('gonder');
    case 'x_birak': {
      const { pencereId } = await chrome.storage.session.get('pencereId');
      await chrome.windows.update(pencereId, { focused: true, drawAttention: true });
      await chrome.storage.session.set({ taslak: true });
      return { left: true };
    }
    case 'x_profil_oku':
    case 'x_profil_yaz':
      // Adres sabit: başka bir ayar sayfasına gidilemez.
      await git(tabId, `${X}/settings/profile`);
      return x(cmd === 'x_profil_oku' ? 'profilOku' : 'profilYaz');
    default:
      if (!(cmd in SAYFA_KOMUTLARI)) throw new Hata('bilinmeyen_komut', cmd);
      if (!args.url.startsWith(`${X}/`)) throw new Hata('gecersiz_hedef', args.url);
      await git(tabId, args.url);
      return x(SAYFA_KOMUTLARI[cmd]);
  }
}

// Eklentinin kendi X penceresi; kullanıcının sekmelerine dokunulmaz. Türü "popup"tır: Chrome,
// "kaldığınız yerden devam edin" ayarında ilk normal pencereye önceki sekmeleri yükler ve kullanıcının
// oturumunu ona bağlar; popup oturum kaydına girmez.
async function sekme() {
  const { sekmeId } = await chrome.storage.session.get('sekmeId');
  if (sekmeId) {
    try {
      const t = await chrome.tabs.get(sekmeId);
      if ((t.url || t.pendingUrl || '').startsWith(`${X}/`)) return sekmeId;
    } catch {
      // pencere kapatılmış
    }
  }
  const p = await chrome.windows.create({ url: `${X}/home`, type: 'popup', focused: false, width: 1300, height: 900 });
  const yeni = p.tabs[0].id;
  await chrome.storage.session.set({ sekmeId: yeni, pencereId: p.id });
  await chrome.storage.session.remove('taslak');
  await yuklenmeyiBekle(yeni);
  return yeni;
}

async function yuklenmeyiBekle(tabId) {
  const son = Date.now() + 30000;
  await uyu(400);
  while (Date.now() < son) {
    if ((await chrome.tabs.get(tabId)).status === 'complete') return;
    await uyu(300);
  }
  throw new Hata('yavas_sayfa', 'sayfa 30 saniyede yüklenmedi');
}

async function git(tabId, url) {
  await chrome.tabs.update(tabId, { url });
  await yuklenmeyiBekle(tabId);
}

async function sayfada(tabId, islev, args) {
  const hedef = { tabId };
  await chrome.scripting.executeScript({ target: hedef, world: 'MAIN', files: ['sayfa.js'] });
  const degistirir = DEGISTIREN.includes(islev);
  let r;
  try {
    [r] = await chrome.scripting.executeScript({
      target: hedef,
      world: 'MAIN',
      func: (f, a) => window.__xkopru.calistir(f, a),
      args: [islev, args ?? {}],
    });
  } catch (e) {
    if (degistirir) throw new Hata('belirsiz', `sayfa işlem sırasında kapandı: ${e.message || e}`);
    throw e;
  }
  const s = r?.result;
  // Sonuç gelmediyse sayfa işlem sırasında değişmiştir; değiştiren işlemde durum bilinemez.
  if (!s) throw new Hata(degistirir ? 'belirsiz' : 'sayfa_hatasi', 'sayfa yanıt vermedi');
  if (!s.ok) throw new Hata(s.code, s.error);
  return s.data;
}

async function rozet() {
  await chrome.action.setBadgeText({ text: (await kapali()) ? 'OFF' : '' });
}

// Açılır pencerenin soruları: durum ve aç/kapat.
chrome.runtime.onMessage.addListener((m, _gonderen, yanitla) => {
  (async () => {
    if (m?.t === 'degistir') {
      const k = !(await kapali());
      await chrome.storage.local.set({ kapali: k });
      await rozet();
      if (k) {
        hazir = false;
        ws?.close();
      } else await baglan();
    }
    yanitla({ kurulu: !!self.AYAR, kapali: await kapali(), bagli: hazir });
  })();
  return true; // yanıt sonradan gelecek
});

chrome.alarms.onAlarm.addListener(async (a) => {
  if (a.name === 'baglan') return baglan();
  if (a.name === 'pencereyi-kapat') {
    if (calisiyor) return kapanisKur(0.5);
    // Kullanıcıya bırakılan taslak varsa pencere açık kalır.
    const { taslak, pencereId } = await chrome.storage.session.get(['taslak', 'pencereId']);
    if (taslak) return;
    if (pencereId) await chrome.windows.remove(pencereId).catch(() => {});
    await chrome.storage.session.remove(['sekmeId', 'pencereId']);
  }
});

chrome.alarms.create('baglan', { periodInMinutes: 0.5 });
chrome.runtime.onStartup.addListener(baglan);
chrome.runtime.onInstalled.addListener(baglan);
rozet();
baglan();
