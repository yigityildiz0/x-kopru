// Chrome "kaldığınız yerden devam edin" ayarındayken köprünün penceresi kullanıcının sekmelerine karışmaz.
// Gerçek eklenti ve geçici profille gerçek Chrome; dış ağ kapalı, X sahte. Çalıştır: node test/onceki_oturum.mjs
// PENCERELI=1: gerçek pencereli Chrome; kullanıcının Chrome'u ayrı süreçten açması da sınanır (ekranda pencereler görünür).
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer as createHttp } from 'node:http';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

const chromeYolu = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium'].find((y) => y && existsSync(y));
if (!chromeYolu) {
  console.log('ÖNCEKİ OTURUM TESTİ ATLANDI: Chrome bulunamadı (CHROME=<yol> verin)');
  process.exit(2);
}
const SITE = 'https://x.com/';
const proje = fileURLToPath(new URL('..', import.meta.url));
const exe = process.env.XK_EXE || join(proje, 'target', 'release', process.platform === 'win32' ? 'x-kopru.exe' : 'x-kopru');
const kok = mkdtempSync(join(tmpdir(), 'xk-oturum-'));
const profil = join(kok, 'chrome');
const eklenti = join(kok, 'eklenti');
const env = { ...process.env, XK_KOK: kok, XK_VERI: join(kok, 'veri'), XK_INDIR: join(kok, 'indir'), XK_SALT_OKUMA: '' };
cpSync(join(proje, 'eklenti'), eklenti, { recursive: true, filter: (y) => !y.endsWith('ayar.js') });
if (process.env.XK_ARKA_PLAN) cpSync(process.env.XK_ARKA_PLAN, join(eklenti, 'background.js'));
const kur = () => assert.equal(spawnSync(exe, ['kur', '--hesap', 'deneme_x'], { env, encoding: 'utf8', timeout: 120000 }).status, 0);
kur();
const port = await new Promise((coz) => {
  const s = createServer().listen(0, '127.0.0.1', () => {
    const p = s.address().port;
    s.close(() => coz(p));
  });
});
const ayarYolu = join(kok, 'veri', 'ayar.json');
writeFileSync(ayarYolu, JSON.stringify({ ...JSON.parse(readFileSync(ayarYolu, 'utf8')), port, chrome: { baslat: false } }));
kur(); // yeni port eklentiye de yazılsın

const GONDERI = (n) => `<article><a href="/biri/status/${1000 + n}">3s</a><div lang="tr">gönderi ${n}</div></article>`;
const yanitla = () => ({ durum: 200, tur: 'text/html; charset=utf-8', govde: `<!doctype html><body><a aria-label="Profil" href="/deneme_x">Profil</a><main>${[0, 1, 2].map(GONDERI).join('')}</main>` });
const ekHazirlik = async () => {};
let mcp;
async function calistir() {
  mcp = spawn(exe, [], { env, stdio: ['pipe', 'pipe', 'inherit'] });
  const yanitlar = new Map();
  createInterface({ input: mcp.stdout }).on('line', (s) => { const m = JSON.parse(s); yanitlar.get(m.id)?.(m); });
  let no = 0;
  const yaz = (m) => mcp.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', ...m })}\n`);
  const istek = (method, params) => new Promise((coz) => { const id = ++no; yanitlar.set(id, coz); yaz({ id, method, params }); });
  const arac = async (name, args = {}) => {
    const { result: r, error } = await istek('tools/call', { name, arguments: args });
    assert.ok(!error && !r.isError, error?.message ?? r?.content[0].text);
    return JSON.parse(r.content[0].text);
  };
  await istek('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } });
  yaz({ method: 'notifications/initialized' });
  for (let i = 0; (await arac('x_status')).bagli_tarayici !== 1; i++) {
    assert.ok(i < 100, 'eklenti bağlanamadı');
    await uyu(200);
  }
  assert.equal((await arac('x_read', { target: 'list:1', limit: 3 })).count, 3);
}
const sunucuyuKapat = async () => mcp?.kill();
const sil = async () => rmSync(kok, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });

const uyu = (ms) => new Promise((r) => setTimeout(r, ms));
const yerel = createHttp((q, r) => { r.setHeader('content-type', 'text/html'); r.end(`<title>${q.url}</title>`); });
await new Promise((r) => yerel.listen(0, '127.0.0.1', r));
const YEREL = `http://127.0.0.1:${yerel.address().port}`;
const BAYRAK = [...(process.env.PENCERELI ? [] : ['--headless=new']), `--user-data-dir=${profil}`, '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1', '--no-first-run', '--no-default-browser-check', '--disable-background-networking', '--disable-component-update', '--disable-sync'];

let acik = null;
async function chromeAc(...ek) {
  // Eklenti yalnız boru (pipe) bağlantısında yüklenebilir.
  const surec = spawn(chromeYolu, ['--remote-debugging-pipe', '--enable-unsafe-extension-debugging', ...BAYRAK, ...ek], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
  const kapandi = new Promise((r) => surec.once('exit', r));
  for (const b of [3, 4]) surec.stdio[b].on('error', () => {});
  const bekleyen = new Map();
  let sira = 0;
  let artik = Buffer.alloc(0);
  kapandi.then((k) => { for (const [, hata] of bekleyen.values()) hata(new Error(`Chrome kapandı (${k})`)); });
  const cdp = (method, params = {}, sessionId) => new Promise((coz, hata) => {
    bekleyen.set(++sira, [coz, hata]);
    surec.stdio[3].write(`${JSON.stringify({ id: sira, method, params, sessionId })}\0`);
  });
  // Site sekmeleri ilk isteğinden önce durdurulur ve sahte siteye bağlanır.
  const olayGeldi = async ({ method, params, sessionId }) => {
    if (method === 'Target.attachedToTarget') {
      if (params.targetInfo.type === 'page') await cdp('Fetch.enable', { patterns: [{ urlPattern: 'https://*' }] }, params.sessionId).catch(() => {});
      await cdp('Runtime.runIfWaitingForDebugger', {}, params.sessionId).catch(() => {});
    } else if (method === 'Fetch.requestPaused') {
      const y = yanitla(params.request);
      await cdp('Fetch.fulfillRequest', { requestId: params.requestId, responseCode: y.durum, responseHeaders: [{ name: 'content-type', value: y.tur }], body: Buffer.from(y.govde).toString('base64') }, sessionId).catch(() => {});
    }
  };
  surec.stdio[4].on('data', (p) => {
    artik = Buffer.concat([artik, p]);
    for (let i; (i = artik.indexOf(0)) >= 0; artik = artik.subarray(i + 1)) {
      const m = JSON.parse(artik.subarray(0, i).toString());
      if (!m.id) { olayGeldi(m); continue; }
      const [coz, hata] = bekleyen.get(m.id);
      bekleyen.delete(m.id);
      m.error ? hata(new Error(m.error.message)) : coz(m.result);
    }
  });
  const sayfalar = async () => (await cdp('Target.getTargets')).targetInfos.filter((t) => t.type === 'page').map((t) => ({ ...t, url: t.url.replace(YEREL, '') }));
  const kapat = async () => {
    acik = null;
    cdp('Browser.close').catch(() => {});
    await Promise.race([kapandi, uyu(8000)]);
    if (surec.exitCode === null) surec.kill();
    await kapandi;
  };
  acik = { cdp, sayfalar, kapat };
  await cdp('Target.getTargets');
  return acik;
}
const eskiler = async (c) => (await c.sayfalar()).map((t) => t.url).filter((u) => u === '/A' || u === '/B').sort();
const bekleSonuc = async (al, beklenen, ne, sn = 10) => {
  const son = Date.now() + sn * 1000;
  for (;;) {
    const v = await al();
    if (JSON.stringify(v) === JSON.stringify(beklenen)) return;
    assert.ok(Date.now() < son, `${ne}: ${JSON.stringify(v)}`);
    await uyu(200);
  }
};

try {
  // Kullanıcının oturumu: iki sekme, açılışta "kaldığınız yerden devam edin".
  let c = await chromeAc(`${YEREL}/A`);
  await c.cdp('Target.createTarget', { url: `${YEREL}/B` });
  const { targetId } = await c.cdp('Target.createTarget', { url: 'chrome://settings' });
  const { sessionId } = await c.cdp('Target.attachToTarget', { targetId, flatten: true });
  await bekleSonuc(async () => (await c.cdp('Runtime.evaluate', { expression: `typeof chrome.settingsPrivate === 'object' && new Promise((r) => chrome.settingsPrivate.setPref('session.restore_on_startup', 1, '', r))`, awaitPromise: true, returnByValue: true }, sessionId)).result.value, true, 'ayar değiştirilemedi');
  await c.cdp('Target.closeTarget', { targetId });
  await uyu(1500);
  await c.kapat();

  // Köprünün açtığı gibi: yalnız boş uygulama penceresi.
  c = await chromeAc('--app=data:text/html,<title>Kopru</title>');
  await c.cdp('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: true, flatten: true });
  await ekHazirlik(c.cdp);
  await c.cdp('Extensions.loadUnpacked', { path: eklenti });
  await calistir();
  const isPenceresi = async () => (await c.sayfalar()).filter((t) => t.url.startsWith(SITE)).length;
  assert.equal(await isPenceresi(), 1);
  assert.deepEqual(await eskiler(c), [], 'önceki sekmeler iş penceresine yüklendi');
  console.log('  geçti: iş penceresi önceki sekmeleri yüklemez');

  // Kullanıcı bu sırada Chrome'u açar. Başsız Chrome ikinci süreçten pencere almaz: orada yeni pencere açılır.
  if (process.env.PENCERELI) spawn(chromeYolu, BAYRAK, { stdio: 'ignore' });
  else await c.cdp('Target.createTarget', { url: 'about:blank', newWindow: true });
  await bekleSonuc(() => eskiler(c), ['/A', '/B'], 'kullanıcının sekmeleri gelmedi');
  assert.equal(await isPenceresi(), 1);
  console.log('  geçti: kullanıcı Chrome\'u açınca sekmeleri kendi penceresine gelir');

  await sunucuyuKapat();
  await bekleSonuc(isPenceresi, 0, 'sunucu kapandıktan sonra iş penceresi kaldı', 75);
  assert.deepEqual(await eskiler(c), ['/A', '/B']);
  console.log('  geçti: sunucu gidince iş penceresi kapanır, kullanıcınınki kalır');
  await c.kapat();

  c = await chromeAc();
  await bekleSonuc(() => eskiler(c), ['/A', '/B'], 'sonraki açılışta sekmeler gelmedi');
  assert.equal((await c.sayfalar()).filter((t) => t.url.startsWith(SITE)).length, 0, 'iş penceresi kullanıcının oturumuna karıştı');
  console.log('  geçti: sonraki açılışta yalnız kullanıcının sekmeleri gelir');
  console.log('ÖNCEKİ OTURUM: GEÇTİ');
} finally {
  await acik?.kapat();
  yerel.close();
  await sunucuyuKapat();
  await uyu(300);
  await sil();
}
process.exit(0);
