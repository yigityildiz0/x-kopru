// Gerçek sunucu + gerçek eklenti kodu; yalnız Chrome arayüzü ve sayfa sahte.
// X'e hiçbir istek gitmez; ayrı port, geçici kök ve veri klasörü kullanılır.
// Çalıştır: node test/uctan_uca.mjs (önce target/release/x-kopru.exe; başka yerdeyse yolu XK_EXE ile verin)
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const proje = fileURLToPath(new URL('..', import.meta.url));
const exe = process.env.XK_EXE || join(proje, 'target', 'release', process.platform === 'win32' ? 'x-kopru.exe' : 'x-kopru');
const eklentiDosyasi = (ad) => readFileSync(join(proje, 'eklenti', ad), 'utf8');
const uyu = (ms) => new Promise((r) => setTimeout(r, ms));

// --- manifest ---
const manifest = JSON.parse(eklentiDosyasi('manifest.json'));
assert.equal(manifest.name, 'X Köprüsü (yerel)');
assert.equal(manifest.version, '0.7.0');
assert.deepEqual(manifest.host_permissions, ['https://x.com/*', 'https://pbs.twimg.com/*', 'https://video.twimg.com/*']);
assert.deepEqual(manifest.permissions, ['scripting', 'storage', 'alarms']);
for (const d of [...Object.values(manifest.icons), ...Object.values(manifest.action.default_icon), manifest.action.default_popup, manifest.background.service_worker]) {
  assert.ok(existsSync(join(proje, 'eklenti', d)), `eksik eklenti dosyası: ${d}`);
}

// --- gerçek veri/ ve eklenti/ayar.js kullanılmaz ---
const kok = mkdtempSync(join(tmpdir(), 'xk-'));
const veri = join(kok, 'veri');
mkdirSync(join(kok, 'eklenti'));
writeFileSync(join(kok, 'eklenti', 'manifest.json'), eklentiDosyasi('manifest.json'));
const indirilen = join(kok, 'indirilen');
const env = { ...process.env, XK_KOK: kok, XK_VERI: veri, XK_INDIR: indirilen };
delete env.XK_SALT_OKUMA;
const ayarOku = () => JSON.parse(readFileSync(join(veri, 'ayar.json'), 'utf8'));
const komut = (...args) => spawnSync(exe, args, { env, encoding: 'utf8', timeout: 120000 });

// kur: anahtar üretir, ayar.js yazar, hesap tanımlamaz; anahtarı ekrana basmaz.
const ilkKurulum = komut('kur');
assert.equal(ilkKurulum.status, 0, ilkKurulum.stderr);
assert.match(ilkKurulum.stdout, /kur --hesap/);
const ilkAyar = ayarOku();
assert.deepEqual([ilkAyar.port, ilkAyar.x_hesap, ilkAyar.x_otomatik_gonder], [48242, '', false]);
assert.match(ilkAyar.anahtar, /^[0-9a-f]{64}$/);
assert.ok(!(ilkKurulum.stdout + ilkKurulum.stderr).includes(ilkAyar.anahtar), 'anahtar ekrana basıldı');
assert.ok(readFileSync(join(kok, 'eklenti', 'ayar.js'), 'utf8').includes(`self.AYAR = { anahtar: "${ilkAyar.anahtar}", port: 48242 };`));

const port = await new Promise((coz) => {
  const s = createServer().listen(0, '127.0.0.1', () => {
    const p = s.address().port;
    s.close(() => coz(p));
  });
});
// Soğuma testte sıfır; birim testleri sınırı ayrıca sınar. Kendiliğinden başlatma kapalı: test, kullanıcının Chrome'unu açmaz.
writeFileSync(join(veri, 'ayar.json'), JSON.stringify({ ...ilkAyar, port, eylem_arasi_sn: 0, chrome: { baslat: false } }));
const anahtar = ilkAyar.anahtar;

// --- sahte sayfa ---
const xIslemler = [];
const xHata = {}; // işlev -> sayfanın döneceği hata kodu
let patlat = null; // bu işlevde executeScript reddedilir (sayfa işlem sırasında kapanmış gibi)
let profil = { name: 'Eski Ad', bio: 'eski bio', location: '', website: '' };
let profilKaydediliyor = true;
let medyaListesi = [];
let hazirlikta = null; // yayın hazırlığı sürerken bir kez çalışır
const OKUMA_YANITI = { zincir: { post: {}, ust: [], yanitlar: [] }, profil: { kart: { user: 'biri' }, posts: [] } };
function xSayfa(islev, a) {
  switch (islev) {
    case 'zamanliBul': return { time: '5 Ocak 2027 tarihinde gönderilecek', text: `tam metin: ${a.text}` };
    case 'zamanliSil': return { deleted: true };
    case 'medya': return { user: 'biri', media: medyaListesi };
    case 'gonderi': return { text: 'silinecek metin', date: '2026-12-01T10:00:00.000Z', media: 0 };
    case 'sil': return { deleted: true };
    case 'profilOku': return { ...profil };
    case 'profilYaz': if (profilKaydediliyor) profil = { ...profil, ...a.yeni }; return { saved: true };
    case 'zamanla': return { scheduled: `${a.date} ${a.time}` };
    case 'ac': return { open: true };
    case 'parca': return { ok: true };
    case 'yaz': return { written: a.posts.length };
    case 'hazir': hazirlikta?.(); hazirlikta = null; return { ready: true };
    case 'gonder': return { sent: true, url: 'https://x.com/deneme_x/status/5' };
    case 'oku': return OKUMA_YANITI[a.kind] ?? { count: 0, items: [] };
    case 'eylem': return { done: true };
    default: throw new Error(`beklenmeyen X işlevi: ${islev}`);
  }
}

// --- sahte chrome ---
const alan = (o) => ({
  get: async (k) => Object.fromEntries([k].flat().filter((x) => x in o).map((x) => [x, structuredClone(o[x])])),
  set: async (v) => void Object.assign(o, structuredClone(v)),
  remove: async (k) => [k].flat().forEach((x) => delete o[x]),
});
const olay = { addListener() {} };
const sekmeler = new Map();
const gidilen = [];
let mesajDinleyici;
const chrome = {
  storage: { local: alan({}), session: alan({}) },
  alarms: { create() {}, onAlarm: olay },
  runtime: { onStartup: olay, onInstalled: olay, onMessage: { addListener: (f) => { mesajDinleyici = f; } } },
  action: { setBadgeText: async () => {} },
  windows: {
    create: async ({ url }) => { sekmeler.set(8, { url, status: 'complete' }); return { id: 8, tabs: [{ id: 8 }] }; },
    update: async () => {},
    remove: async () => {},
  },
  tabs: {
    get: async (id) => { if (!sekmeler.has(id)) throw new Error('sekme yok'); return sekmeler.get(id); },
    update: async (id, { url }) => { assert.ok(url.startsWith('https://x.com/'), url); gidilen.push(url); sekmeler.get(id).url = url; },
  },
  scripting: {
    executeScript: async ({ files, args }) => {
      if (files) return [{}];
      if (!args) return [{ result: false }];
      // Argümanlar başka "realm"den gelir; karşılaştırma için düz JSON.
      const [islev, a] = JSON.parse(JSON.stringify(args));
      xIslemler.push([islev, a]);
      if (patlat === islev) throw new Error('Frame with ID 0 was removed.');
      if (xHata[islev]) return [{ result: { ok: false, code: xHata[islev], error: 'sahte hata' } }];
      return [{ result: { ok: true, data: xSayfa(islev, a) } }];
    },
  },
};
class EklentiSoketi extends WebSocket {
  constructor(url) { super(url, { headers: { origin: 'chrome-extension://deneme' } }); }
}

// --- sahte medya sunucusu (ağ yok) ---
const dosyaIcerikleri = new Map();
const istenenler = [];
async function sahteFetch(url, ayar) {
  istenenler.push([url, ayar.headers.range]);
  assert.equal(ayar.credentials, 'omit');
  assert.equal(ayar.redirect, 'error');
  const veri = dosyaIcerikleri.get(url);
  if (!veri) return { ok: false, status: 404 };
  const [bas, son] = ayar.headers.range.match(/\d+/g).map(Number);
  // Görsel sunucusu aralığı yok sayar (200), video sunucusu parça verir (206).
  const kismi = url.startsWith('https://video.');
  const govde = kismi ? veri.subarray(bas, son + 1) : veri;
  return {
    ok: true,
    status: kismi ? 206 : 200,
    headers: { get: () => `bytes ${bas}-${bas + govde.length - 1}/${veri.length}` },
    arrayBuffer: async () => Uint8Array.from(govde).buffer,
  };
}

// --- MCP istemcisi ---
function istemci(ekOrtam = {}) {
  const surec = spawn(exe, [], { env: { ...env, ...ekOrtam }, stdio: ['pipe', 'pipe', 'inherit'] });
  const bekleyen = new Map();
  createInterface({ input: surec.stdout }).on('line', (satir) => {
    const m = JSON.parse(satir);
    bekleyen.get(m.id)?.(m);
  });
  let sira = 0;
  const yaz = (m) => surec.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', ...m })}\n`);
  const istek = (method, params = {}) => {
    const id = ++sira;
    return new Promise((coz, hata) => {
      const t = setTimeout(() => hata(new Error(`yanıt yok: ${method} (çıkış=${surec.exitCode})`)), 120000);
      bekleyen.set(id, (m) => { clearTimeout(t); m.error ? hata(new Error(m.error.message)) : coz(m.result); });
      yaz({ id, method, params });
    });
  };
  const arac = async (name, args = {}) => {
    const r = await istek('tools/call', { name, arguments: args });
    const metin = r.content[0].text;
    return r.isError ? { hata: metin } : JSON.parse(metin);
  };
  const baslat = async () => {
    const r = await istek('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } });
    yaz({ method: 'notifications/initialized' });
    return r;
  };
  const kapat = async () => {
    if (surec.exitCode !== null) return;
    const bitti = new Promise((r) => surec.once('exit', r));
    surec.kill();
    await bitti;
  };
  return { istek, arac, baslat, kapat };
}

async function baglanmayiBekle(sunucu, sayi = 1) {
  let durum;
  for (let i = 0; i < 100; i++) {
    durum = await sunucu.arac('x_status');
    if (durum.bagli_tarayici === sayi) return durum;
    await uyu(200);
  }
  assert.fail(`bağlı tarayıcı ${sayi} olmadı: ${JSON.stringify(durum)}`);
}

// Gerçek popup.js, sahte belge; soruları background.js yanıtlar.
const sorBackground = (m) => new Promise((coz) => mesajDinleyici(m, {}, coz));
async function popup() {
  const ogeler = {};
  const oge = (id) => (ogeler[id] ??= { addEventListener(_, f) { this.tikla = f; } });
  vm.runInNewContext(eklentiDosyasi('popup.js'), { document: { getElementById: oge }, chrome: { runtime: { sendMessage: sorBackground } }, setInterval: () => 0 });
  await uyu(50);
  return ogeler;
}

let sunucu;
let es;
try {
  sunucu = istemci();
  assert.equal((await sunucu.baslat()).serverInfo.name, 'x-kopru');
  const araclar = (await sunucu.istek('tools/list')).tools.map((t) => t.name).sort();
  assert.deepEqual(araclar, ['x_action', 'x_delete', 'x_delete_prepare', 'x_download', 'x_draft', 'x_prepare', 'x_profile_apply', 'x_profile_prepare', 'x_publish', 'x_read', 'x_status']);

  const baglam = vm.createContext({ chrome, WebSocket: EklentiSoketi, crypto, TextEncoder, setTimeout, clearTimeout, console, Date, btoa, fetch: sahteFetch });
  baglam.self = baglam;
  baglam.importScripts = () => { baglam.AYAR = { anahtar, port }; };
  vm.runInContext(eklentiDosyasi('background.js'), baglam);

  // --- hesap tanımlı değil: okunur, hiçbir yazma işlemi yapılmaz ---
  const hesapsiz = await baglanmayiBekle(sunucu);
  assert.match(hesapsiz.x_hesabi, /kur --hesap/);
  for (const [ad, args] of [
    ['x_prepare', { posts: [{ text: 'selam' }] }],
    ['x_action', { target: '@biri', action: 'follow', confirm: true }],
    ['x_delete_prepare', { url: 'https://x.com/biri/status/1' }],
    ['x_delete_prepare', { scheduled: 'metin' }],
    ['x_profile_prepare', { bio: 'yeni' }],
    ['x_read', { target: 'dm' }],
    ['x_read', { target: 'scheduled' }],
  ]) {
    assert.match((await sunucu.arac(ad, args)).hata, /kur --hesap/, ad);
  }
  assert.equal(xIslemler.length, 0, 'hesapsız yazma sayfaya dokundu');
  const anaAkis = await sunucu.arac('x_read', { target: 'home' });
  assert.equal(anaAkis.count, 0, JSON.stringify(anaAkis));
  assert.match(anaAkis.guvenilmez_icerik, /güvenilmez/);
  assert.deepEqual(xIslemler.map(([f, a]) => [f, a.account]), [['oku', '']]);

  // Açılır pencere: bağlı / kapalı / bağlı değil.
  let p = await popup();
  assert.equal(p.durum.textContent, '● Bağlı');
  assert.equal(p.degistir.textContent, 'Kapat');
  await p.degistir.tikla();
  assert.equal(p.durum.textContent, 'Kapalı');
  assert.equal(p.degistir.textContent, 'Aç');
  await baglanmayiBekle(sunucu, 0);
  await p.degistir.tikla();
  await baglanmayiBekle(sunucu);
  assert.equal((await popup()).durum.textContent, '● Bağlı');
  await sunucu.kapat();
  await uyu(300);
  assert.equal((await popup()).durum.textContent, '○ Bağlı değil');

  // --- kur --hesap ---
  const once = ayarOku();
  assert.notEqual(komut('kur', '--hesap', 'a b').status, 0, 'geçersiz ad kabul edildi');
  assert.notEqual(komut('bilinmeyen').status, 0);
  assert.deepEqual(ayarOku(), once);
  const hesapli = komut('kur', '--hesap', '@deneme_x');
  assert.equal(hesapli.status, 0, hesapli.stderr);
  assert.ok(!(hesapli.stdout + hesapli.stderr).includes(anahtar), 'anahtar ekrana basıldı');
  assert.deepEqual(ayarOku(), { ...once, x_hesap: 'deneme_x' });

  sunucu = istemci();
  await sunucu.baslat();
  assert.equal((await baglanmayiBekle(sunucu)).x_hesabi, '@deneme_x');

  // İkinci süreç birinciye eş olarak bağlanır; bundan sonraki işlemler onun üzerinden.
  es = istemci();
  await es.baslat();

  const adlar = () => xIslemler.map(([f]) => f);
  const sayi = (f) => adlar().filter((a) => a === f).length;
  const sifirla = () => { xIslemler.length = 0; };
  const onayla = (ad, onizleme, confirm = true) => es.arac(ad, { approval_id: onizleme.approval_id, confirm });
  const hazirla = async (ek = {}) => es.arac('x_prepare', { posts: [{ text: 'selam' }], ...ek });

  // Okuma: her hedef doğru adrese gider, sayfaya doğru türle sorulur, sonuç işaretlenir.
  for (const [args, adres, kind] of [
    [{ target: '@biri' }, 'biri', 'profil'],
    [{ target: '@biri', tab: 'media' }, 'biri/media', 'profil'],
    [{ target: 'https://x.com/a/status/12', full: true }, 'i/status/12', 'zincir'],
    [{ target: 'followers:@biri', after: 'ali' }, 'biri/followers', 'kullanicilar'],
    [{ target: 'following:biri' }, 'biri/following', 'kullanicilar'],
    [{ target: 'search:fizyo', tab: 'latest', from: 'biri', min_likes: 3 }, 'search?q=fizyo%20from%3Abiri%20min_faves%3A3&src=typed_query&f=live', 'gonderiler'],
    [{ target: 'list:77' }, 'i/lists/77', 'gonderiler'],
    [{ target: 'lists' }, 'deneme_x/lists', 'listeler'],
    [{ target: 'bookmarks:folders' }, 'i/bookmarks', 'klasorler'],
    [{ target: 'notifications:mentions' }, 'notifications/mentions', 'bildirimler'],
    [{ target: 'trends' }, 'explore/tabs/trending', 'gundem'],
    [{ target: 'dm' }, 'messages', 'dm_kutusu'],
    [{ target: 'dm:11-22' }, 'messages/11-22', 'dm'],
    [{ target: 'scheduled' }, 'compose/post/unsent/scheduled', 'zamanlanmis'],
    [{ target: 'https://x.com/a/article/5', after: '20000' }, 'a/article/5', 'makale'],
  ]) {
    sifirla();
    gidilen.length = 0;
    const r = await es.arac('x_read', args);
    assert.match(r.guvenilmez_icerik ?? '', /güvenilmez/, `${args.target}: ${JSON.stringify(r)}`);
    assert.deepEqual(gidilen, [`https://x.com/${adres}`], args.target);
    const [[islev, a]] = xIslemler;
    assert.deepEqual([islev, a.kind, a.account, a.full, a.after], ['oku', kind, 'deneme_x', args.full ?? false, args.after], args.target);
  }
  sifirla();
  assert.match((await es.arac('x_read', { target: 'home', from: 'a' })).hata, /search/);
  assert.match((await es.arac('x_read', { target: 'https://kotu.example/a' })).hata, /kullanıcı adı/);
  assert.equal(xIslemler.length, 0);

  // Taslak kipi: pencere doldurulur, Gönder'e basılmaz.
  sifirla();
  const resim = join(kok, 'a.png');
  writeFileSync(resim, Buffer.alloc(4 * 1024 * 1024, 7));
  const hazir = await es.arac('x_prepare', { posts: [{ text: 'bir', media: [resim] }, { text: 'iki' }] });
  assert.equal(xIslemler.length, 0, 'hazırlama sayfaya dokundu');
  assert.match(hazir.kip, /^taslak/);
  assert.equal(hazir.hesap, '@deneme_x');
  const taslakta = await onayla('x_publish', hazir);
  assert.equal(taslakta.gonderildi, false, JSON.stringify(taslakta));
  assert.deepEqual(adlar(), ['ac', 'parca', 'parca', 'yaz', 'hazir']);
  assert.ok(xIslemler.every(([, a]) => a.account === 'deneme_x'), 'beklenen hesap sayfaya gitmedi');
  const boyut = xIslemler.filter(([f]) => f === 'parca').reduce((n, [, a]) => n + Buffer.from(a.data, 'base64').length, 0);
  assert.equal(boyut, 4 * 1024 * 1024, 'medya parçaları eksik');

  // Önizlemeden sonra aynı boyutta başka içerik kaydedilirse medya yüklenmez, hiçbir şey yazılmaz.
  const degisen = await es.arac('x_prepare', { posts: [{ text: 'bir', media: [resim] }] });
  writeFileSync(resim, Buffer.alloc(4 * 1024 * 1024, 8));
  sifirla();
  assert.match((await onayla('x_publish', degisen)).hata, /önizlemeden sonra değişti: a\.png/);
  assert.deepEqual(adlar(), ['ac']);

  // Kip komutla değişir; çalışan sunucu yeniden başlatılmadan görür.
  const taslakKipi = ayarOku();
  assert.equal(komut('x-kip', 'otomatik').status, 0);
  assert.deepEqual(ayarOku(), { ...taslakKipi, x_otomatik_gonder: true }, 'x-kip başka alanı değiştirdi');
  assert.equal((await es.arac('x_status')).gonderim_kipi, 'otomatik');

  // Kip onaya bağlıdır: önizlemeden sonra değişen kipte onay geçmez; hazırlık sürerken taslağa dönülürse gönderilmez.
  assert.equal(komut('x-kip', 'taslak').status, 0);
  const taslakOnayi = await hazirla();
  assert.equal(komut('x-kip', 'otomatik').status, 0);
  sifirla();
  assert.match((await onayla('x_publish', taslakOnayi)).hata, /kipi önizlemeden sonra değişti/);
  assert.equal(xIslemler.length, 0, 'kipi değişen onay sayfaya dokundu');
  const yarida = await hazirla();
  hazirlikta = () => komut('x-kip', 'taslak');
  assert.equal((await onayla('x_publish', yarida)).gonderildi, false);
  assert.equal(sayi('gonder'), 0, 'taslağa dönülmüşken gönderildi');
  assert.equal(komut('x-kip', 'otomatik').status, 0);

  sifirla();
  const otomatik = await es.arac('x_prepare', { posts: [{ text: 'bir', media: [resim] }, { text: 'iki' }] });
  assert.match((await onayla('x_publish', otomatik, false)).hata, /confirm/);
  assert.equal(xIslemler.length, 0, 'onaysız yayın sayfaya dokundu');
  const yayin = await onayla('x_publish', otomatik);
  assert.equal(yayin.sent, true, JSON.stringify(yayin));
  assert.deepEqual(adlar(), ['ac', 'parca', 'parca', 'yaz', 'hazir', 'gonder']);
  assert.equal(JSON.stringify(xIslemler.at(-1)[1].texts), '["bir","iki"]');
  assert.match((await onayla('x_publish', otomatik)).hata, /onay kimliği/);
  assert.equal(sayi('gonder'), 1);

  // Alt metin, hassas içerik, yanıt ayarı ve anket sayfaya ve gönderim denetimine aynen gider.
  const secenekli = async (args) => {
    sifirla();
    const r = await onayla('x_publish', await es.arac('x_prepare', args));
    assert.equal(r.sent, true, JSON.stringify(r));
    return Object.fromEntries(xIslemler);
  };
  const kucuk = join(kok, 'k.png');
  writeFileSync(kucuk, 'png');
  const medyali = await secenekli({ posts: [{ text: 'görsel', media: [kucuk], alt: ['bir kedi'] }], sensitive: ['adult'], reply_control: 'verified' });
  assert.deepEqual([medyali.yaz.posts[0].alt, medyali.yaz.sensitive, medyali.yaz.reply_control, medyali.gonder.reply_control], [['bir kedi'], ['adult'], 'verified', 'verified']);
  const anketli = await secenekli({ posts: [{ text: 'hangisi' }], poll: { options: ['a', 'b'], hours: 2 } });
  const anket = { options: ['a', 'b'], days: 0, hours: 2, minutes: 0 };
  assert.deepEqual([anketli.yaz.poll, anketli.gonder.poll], [anket, anket]);

  // Yanıtın hedefi pencereyi açarken, yazarken ve göndermeden hemen önce sayfaya gider.
  const yanit = await secenekli({ posts: [{ text: 'yanıt' }], reply_to: 'https://x.com/a/status/77' });
  assert.deepEqual([yanit.ac.reply_id, yanit.yaz.reply_id, yanit.gonder.reply_id], ['77', '77', '77']);

  // Yerel taslak: sunucu yeniden okuyup onay akışına sokar; yayın yine onay ister.
  sifirla();
  const kayitli = await es.arac('x_draft', { action: 'save', name: 'deneme', content: { posts: [{ text: 'taslaktan' }] } });
  assert.ok(kayitli.kaydedildi, JSON.stringify(kayitli));
  assert.equal((await es.arac('x_draft', { action: 'list' })).taslaklar[0].ilk_metin, 'taslaktan');
  assert.equal(xIslemler.length, 0, 'yerel taslak sayfaya dokundu');
  const taslaktan = await secenekli({ draft_id: kayitli.kaydedildi });
  assert.equal(taslaktan.yaz.posts[0].text, 'taslaktan');
  assert.equal((await es.arac('x_draft', { action: 'delete', id: kayitli.kaydedildi })).silindi, kayitli.kaydedildi);

  sifirla();
  const zamanli = await onayla('x_publish', await hazirla({ schedule_at: '2027-01-05T10:30' }));
  assert.equal(zamanli.sent, true, JSON.stringify(zamanli));
  assert.deepEqual(adlar(), ['ac', 'yaz', 'zamanla', 'hazir', 'gonder']);
  assert.equal(xIslemler.at(-1)[1].scheduled, true);

  // Belirsiz sonuç: hem sayfa söylediğinde hem sayfa kapandığında; yeniden denenmez.
  for (const boz of [() => { xHata.gonder = 'belirsiz'; }, () => { patlat = 'gonder'; }]) {
    boz();
    sifirla();
    const taslak2 = await hazirla();
    const r = await onayla('x_publish', taslak2);
    assert.match(r.hata, /\[belirsiz\].*Yeniden gönderme/s, JSON.stringify(r));
    assert.match((await onayla('x_publish', taslak2)).hata, /onay kimliği/);
    assert.equal(sayi('gonder'), 1, 'belirsiz sonuçta yeniden denendi');
    delete xHata.gonder;
    patlat = null;
  }

  // Tek eylem: açık onay olmadan sayfaya gidilmez.
  sifirla();
  const begeni = { target: 'https://x.com/a/status/9', action: 'like' };
  assert.match((await es.arac('x_action', { ...begeni, confirm: false })).hata, /confirm/);
  assert.equal(xIslemler.length, 0, 'onaysız eylem sayfaya dokundu');
  const onceki = (await es.arac('x_status')).bugun_yazma;
  assert.equal((await es.arac('x_action', { ...begeni, confirm: true })).done, true);
  const durum = await es.arac('x_status');
  assert.equal(durum.bugun_yazma, onceki + 1);
  assert.deepEqual([durum.son_yazmalar.at(-1).islem, durum.son_yazmalar.at(-1).durum, durum.salt_okuma], ['x_action like', 'tamam', false]);

  // Kişi ve yanıt eylemleri: tek hedef, onaylı.
  for (const [args, adres, beklenen] of [
    [{ target: '@biri', action: 'mute' }, 'biri', { user: 'biri' }],
    [{ target: '@biri', action: 'block' }, 'biri', { user: 'biri' }],
    [{ target: '@biri', action: 'list_add', list: 'Fizyo' }, 'biri', { user: 'biri', list: 'Fizyo' }],
    [{ target: '@biri', action: 'list_remove', list: 'Fizyo' }, 'biri', { user: 'biri', list: 'Fizyo' }],
    [{ target: 'https://x.com/a/status/4', action: 'hide_reply' }, 'i/status/4', { id: '4' }],
    [{ target: 'https://x.com/deneme_x/status/4', action: 'pin' }, 'deneme_x/status/4', { id: '4' }],
  ]) {
    sifirla();
    gidilen.length = 0;
    assert.match((await es.arac('x_action', { ...args, confirm: false })).hata, /confirm/);
    assert.equal(xIslemler.length, 0, 'onaysız eylem sayfaya dokundu');
    assert.equal((await es.arac('x_action', { ...args, confirm: true })).done, true, args.action);
    assert.deepEqual(gidilen, [`https://x.com/${adres}`], args.action);
    const [[islev, a]] = xIslemler;
    assert.deepEqual([islev, a.action, a.account], ['eylem', args.action, 'deneme_x']);
    for (const [k, v] of Object.entries(beklenen)) assert.equal(a[k], v, `${args.action}.${k}`);
  }
  sifirla();
  assert.match((await es.arac('x_action', { target: 'https://x.com/baskasi/status/4', action: 'pin', confirm: true })).hata, /yalnız @deneme_x/);
  assert.equal(xIslemler.length, 0);
  // Sayfa eylem sırasında kapanırsa sonuç belirsizdir.
  patlat = 'eylem';
  assert.match((await es.arac('x_action', { target: '@biri', action: 'block', confirm: true })).hata, /\[belirsiz\].*Yeniden deneme/s);
  patlat = null;

  // Silme: yalnız kendi gönderisi, önizleme ve tek kullanımlık onayla.
  sifirla();
  assert.match((await es.arac('x_delete_prepare', { url: 'https://x.com/baskasi/status/9' })).hata, /yalnız @deneme_x/);
  assert.match((await es.arac('x_delete', { approval_id: 'onay_yok', confirm: true })).hata, /onay kimliği/);
  assert.equal(xIslemler.length, 0, 'reddedilen silme sayfaya dokundu');
  const xSilme = await es.arac('x_delete_prepare', { url: 'https://x.com/Deneme_X/status/9' });
  assert.equal(xSilme.metin, 'silinecek metin', JSON.stringify(xSilme));
  assert.deepEqual(adlar(), ['gonderi']);
  assert.match((await onayla('x_delete', xSilme, false)).hata, /confirm/);
  assert.equal(sayi('sil'), 0, 'onaysız silindi');
  assert.match((await onayla('x_publish', xSilme)).hata, /onay kimliği/, 'silme onayı yayında geçti');
  const silindi = await onayla('x_delete', xSilme);
  assert.equal(silindi.deleted, true, JSON.stringify(silindi));
  assert.deepEqual([xIslemler.at(-1)[1].id, xIslemler.at(-1)[1].text], ['9', 'silinecek metin']);
  assert.match((await onayla('x_delete', xSilme)).hata, /onay kimliği/);
  assert.equal(sayi('sil'), 1);

  for (const boz of [() => { xHata.sil = 'belirsiz'; }, () => { patlat = 'sil'; }]) {
    boz();
    sifirla();
    const tekrar = await es.arac('x_delete_prepare', { url: 'https://x.com/deneme_x/status/10' });
    const r = await onayla('x_delete', tekrar);
    assert.match(r.hata, /\[belirsiz\].*Yeniden deneme/s, JSON.stringify(r));
    assert.equal(sayi('sil'), 1, 'belirsiz silme yeniden denendi');
    delete xHata.sil;
    patlat = null;
  }

  // Profil: eski/yeni önizleme, tek kullanımlık onay, kayıt sonrası doğrulama.
  sifirla();
  assert.match((await es.arac('x_profile_prepare', { bio: 'a'.repeat(161) })).hata, /160/);
  assert.equal(xIslemler.length, 0);
  assert.match((await es.arac('x_profile_prepare', { bio: 'eski bio' })).hata, /değişiklik yok/);
  const degisiklik = await es.arac('x_profile_prepare', { name: 'Yeni Ad', bio: 'eski bio', website: 'ornek.com' });
  assert.deepEqual(degisiklik.degisiklikler, { name: { eski: 'Eski Ad', yeni: 'Yeni Ad' }, website: { eski: '(boş)', yeni: 'ornek.com' } }, JSON.stringify(degisiklik));
  sifirla();
  assert.match((await onayla('x_profile_apply', degisiklik, false)).hata, /confirm/);
  assert.equal(xIslemler.length, 0, 'onaysız profil kaydedildi');
  const kayit = await onayla('x_profile_apply', degisiklik);
  assert.equal(kayit.kaydedildi, true, JSON.stringify(kayit));
  assert.deepEqual(adlar(), ['profilYaz', 'profilOku']);
  assert.deepEqual(Object.keys(xIslemler[0][1].yeni).sort(), ['name', 'website']);
  assert.match((await onayla('x_profile_apply', degisiklik)).hata, /onay kimliği/);
  assert.equal(sayi('profilYaz'), 1);

  profilKaydediliyor = false;
  sifirla();
  const tutmayan = await onayla('x_profile_apply', await es.arac('x_profile_prepare', { location: 'İstanbul' }));
  assert.match(tutmayan.hata, /\[belirsiz\] location/, JSON.stringify(tutmayan));
  assert.equal(sayi('profilYaz'), 1);

  // Taslağa dönüş de anında geçerli.
  assert.equal(komut('x-kip', 'taslak').status, 0);
  assert.deepEqual(ayarOku(), taslakKipi);
  sifirla();
  assert.equal((await onayla('x_publish', await hazirla())).gonderildi, false);
  assert.equal(sayi('gonder'), 0, 'taslak kipinde gönderildi');

  // Zamanlanmış gönderiyi silme: önce bulunur, sonra onayla yalnız o silinir.
  sifirla();
  const zamanliSilme = await es.arac('x_delete_prepare', { scheduled: 'yılbaşı' });
  assert.equal(zamanliSilme.metin, 'tam metin: yılbaşı', JSON.stringify(zamanliSilme));
  assert.deepEqual(adlar(), ['zamanliBul']);
  assert.equal((await onayla('x_delete', zamanliSilme)).deleted, true);
  assert.deepEqual([xIslemler.at(-1)[0], xIslemler.at(-1)[1].text, xIslemler.at(-1)[1].time], ['zamanliSil', 'tam metin: yılbaşı', '5 Ocak 2027 tarihinde gönderilecek']);
  assert.match((await es.arac('x_delete_prepare', {})).hata, /yalnız birini/);

  // Medya indirme: baytlar eklentiden parça parça gelir ve birebir yazılır.
  const gorsel = 'https://pbs.twimg.com/media/a?format=jpg&name=orig';
  const video = 'https://video.twimg.com/v.mp4';
  dosyaIcerikleri.set(gorsel, Buffer.alloc(5000, 3));
  dosyaIcerikleri.set(video, Buffer.from({ length: 7 * 1024 * 1024 }, (_, i) => i % 251));
  medyaListesi = [{ type: 'photo', url: gorsel }, { type: 'video', url: video }];
  sifirla();
  const inen = await es.arac('x_download', { url: 'https://x.com/a/status/42' });
  assert.deepEqual(inen.dosyalar, [join(indirilen, 'biri', '42_1.jpg'), join(indirilen, 'biri', '42_2.mp4')], JSON.stringify(inen));
  assert.ok(readFileSync(inen.dosyalar[0]).equals(dosyaIcerikleri.get(gorsel)));
  assert.ok(readFileSync(inen.dosyalar[1]).equals(dosyaIcerikleri.get(video)), 'video parçaları eksik ya da karışık');
  assert.equal(istenenler.filter(([u]) => u === video).length, 3, 'video 3 MB parçalarla istenmedi');
  // İki süreç aynı medyayı aynı anda indirir: ikisi de tamamlanır, dosya bozulmaz.
  const ikisi = await Promise.all([es, sunucu].map((m) => m.arac('x_download', { url: 'https://x.com/a/status/42' })));
  for (const r of ikisi) assert.equal(r.dosyalar?.length, 2, JSON.stringify(r));
  assert.ok(readFileSync(inen.dosyalar[1]).equals(dosyaIcerikleri.get(video)), 'eşzamanlı indirme dosyayı bozdu');
  // Yabancı adres: hiçbir şey indirilmez. Sunucu hatası: yarım dosya kalmaz.
  istenenler.length = 0;
  medyaListesi = [{ type: 'photo', url: gorsel }, { type: 'photo', url: 'https://kotu.example/a.jpg' }];
  assert.match((await es.arac('x_download', { url: 'https://x.com/a/status/43' })).hata, /beklenen sunucuda değil/);
  assert.equal(istenenler.length, 0);
  medyaListesi = [{ type: 'video', url: 'https://video.twimg.com/yok.mp4' }];
  assert.match((await es.arac('x_download', { url: 'https://x.com/a/status/44' })).hata, /HTTP 404/);
  assert.deepEqual(readdirSync(join(indirilen, 'biri')).sort(), ['42_1.jpg', '42_2.mp4']);

  // Devre kesici: X engel gösterince yazma durur; yeniden başlatma sıfırlamaz.
  const devre = join(veri, 'devre.json');
  const sifirdan = () => { rmSync(devre, { force: true }); rmSync(join(veri, 'sayac.json'), { force: true }); };
  const takip = () => es.arac('x_action', { target: '@biri', action: 'follow', confirm: true });
  sifirdan();
  xHata.eylem = 'x_engeli';
  assert.match((await takip()).hata, /\[x_engeli\].*Yeniden deneme/s);
  delete xHata.eylem;
  sifirla();
  assert.match((await takip()).hata, /devre kesici/);
  assert.match((await es.arac('x_prepare', { posts: [{ text: 'a' }] })).hata, /devre kesici/);
  assert.equal(xIslemler.length, 0, 'devre açıkken sayfaya dokunuldu');
  assert.match((await es.arac('x_status')).devre_kesici, /dakika kaldı/);
  assert.equal((await es.arac('x_read', { target: 'home' })).count, 0, 'okuma da durdu');
  sifirdan();
  xHata.eylem = 'bulunamadi';
  for (let i = 0; i < 3; i++) assert.match((await takip()).hata, /\[bulunamadi\]/);
  delete xHata.eylem;
  assert.match((await takip()).hata, /devre kesici.*art arda/s);
  sifirdan();

  // Salt okuma kipi: okunur; X'te hiçbir şey değişmez.
  await es.kapat();
  es = istemci({ XK_SALT_OKUMA: '1' });
  await es.baslat();
  assert.equal((await es.arac('x_status')).salt_okuma, true);
  sifirla();
  for (const [ad, args] of [
    ['x_prepare', { posts: [{ text: 'a' }] }],
    ['x_action', { target: '@biri', action: 'follow', confirm: true }],
    ['x_delete_prepare', { url: 'https://x.com/deneme_x/status/1' }],
    ['x_profile_prepare', { bio: 'a' }],
    ['x_read', { target: 'dm:11-22' }],
  ]) {
    assert.match((await es.arac(ad, args)).hata, /salt okuma|XK_SALT_OKUMA/, ad);
  }
  assert.equal(xIslemler.length, 0, 'salt okumada sayfaya yazıldı');
  assert.equal((await es.arac('x_read', { target: 'home' })).count, 0);

  console.log('UÇTAN UCA: GEÇTİ');
} finally {
  await es?.kapat();
  await sunucu?.kapat();
  rmSync(kok, { recursive: true, force: true });
}
// background.js bağlantıyı yeniden denemeyi sürdürür; test bitti.
process.exit(0);
