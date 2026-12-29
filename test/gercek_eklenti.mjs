// Eklenti gerçekten Chrome'a yüklenir: bildirim (manifest), izinler, Origin ve pencere taklit değildir.
// Chrome geçici profille açılır, dış ağ kapalıdır; X sahtedir (geçmesi canlı arayüzle uyumu kanıtlamaz).
// Çalıştır: node test/gercek_eklenti.mjs   (exe başka yerdeyse XK_EXE=<yol>)
// PENCERELI=1: başsız değil, gerçek pencereli Chrome; iş penceresi ekranda görünebilir. Pencere başka
// pencerenin altında kalırsa Chrome sayfayı çizmez: o zaman yarım listenin uyarıyla döndüğü sınanır.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

const chromeYolu = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium'].find((y) => y && existsSync(y));
if (!chromeYolu) {
  console.log('GERÇEK EKLENTİ TESTİ ATLANDI: Chrome bulunamadı (CHROME=<yol> verin)');
  process.exit(2);
}
const pencereli = !!process.env.PENCERELI;
const proje = fileURLToPath(new URL('..', import.meta.url));
const exe = process.env.XK_EXE || join(proje, 'target', 'release', process.platform === 'win32' ? 'x-kopru.exe' : 'x-kopru');
const uyu = (ms) => new Promise((r) => setTimeout(r, ms));
const kok = mkdtempSync(join(tmpdir(), 'xk-gercek-'));
const eklenti = join(kok, 'eklenti');
const env = { ...process.env, XK_KOK: kok, XK_VERI: join(kok, 'veri'), XK_INDIR: join(kok, 'indir'), XK_SALT_OKUMA: '' };

// Sahte X: kaydırdıkça uzayan akış. Yol, yeni gönderilerin nasıl yüklendiğini seçer.
const SAYFA = `<!doctype html><html lang="tr"><body style="margin:0"><a aria-label="Profil" href="/deneme_x">Profil</a><main></main><script>
const main = document.querySelector('main');
const yol = location.pathname;
let n = 0;
const ekle = (k) => { for (let i = 0; i < k; i++, n++) main.insertAdjacentHTML('beforeend', '<article style="height:300px"><a href="/biri/status/' + (1000 + n) + '">3s</a><div lang="tr">gönderi ' + n + '</div><div role="group" aria-label="2 beğeni"></div><button aria-label="Beğen">b</button></article>'); };
main.onclick = (e) => { const b = e.target.closest('button'); if (b) b.setAttribute('aria-label', '1 beğeni. Beğenildi'); };
const yakin = () => innerHeight + scrollY > document.body.scrollHeight - 600;
let bekliyor = false;
const yukle = () => { if (bekliyor || n >= 60) return; bekliyor = true; setTimeout(() => { ekle(6); bekliyor = false; }, 80); };
ekle(6);
if (yol.includes('/i/lists/1')) addEventListener('scroll', () => yakin() && yukle());
if (yol.includes('/i/lists/2')) addEventListener('scroll', () => requestAnimationFrame(() => yakin() && yukle()));
if (yol.includes('/i/lists/3')) { const s = document.createElement('div'); s.style.height = '1px'; document.body.append(s); new IntersectionObserver((l) => l.some((x) => x.isIntersecting) && yukle(), { rootMargin: '600px' }).observe(s); }
if (yol.includes('/i/lists/4')) { let son = 0; const f = () => { if (scrollY !== son) { son = scrollY; if (yakin()) yukle(); } requestAnimationFrame(f); }; f(); }
</script></body></html>`;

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
writeFileSync(ayarYolu, JSON.stringify({ ...JSON.parse(readFileSync(ayarYolu, 'utf8')), port, eylem_arasi_sn: 0, chrome: { baslat: false } }));
kur(); // yeni port eklentiye de yazılsın

// Eklenti yalnız boru (pipe) bağlantısında yüklenebilir.
const surec = spawn(chromeYolu, [...(pencereli ? [] : ['--headless=new']), '--remote-debugging-pipe', '--enable-unsafe-extension-debugging', `--user-data-dir=${join(kok, 'chrome')}`, '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1', '--no-first-run', '--no-default-browser-check', '--disable-background-networking', '--disable-component-update', '--disable-sync', '--app=data:text/html,<title>Kopru</title>'], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
if (process.env.OLC) console.log(`PID ${surec.pid}`);
const kapandi = new Promise((r) => surec.once('exit', r));
const bekleyen = new Map();
let sira = 0;
let artik = Buffer.alloc(0);
const cdp = (method, params = {}, sessionId) => new Promise((coz, hata) => {
  bekleyen.set(++sira, [coz, hata]);
  surec.stdio[3].write(`${JSON.stringify({ id: sira, method, params, sessionId })}\0`);
});
const sayfalar = new Map(); // targetId -> oturum
// Her yeni sekme ilk isteğinden önce durdurulur ve sahte siteye bağlanır.
async function olay({ method, params, sessionId }) {
  if (method === 'Target.attachedToTarget') {
    const s = params.sessionId;
    if (params.targetInfo.type === 'page') {
      sayfalar.set(params.targetInfo.targetId, s);
      await cdp('Fetch.enable', { patterns: [{ urlPattern: 'https://*' }] }, s).catch(() => {});
    }
    await cdp('Runtime.runIfWaitingForDebugger', {}, s).catch(() => {});
  } else if (method === 'Fetch.requestPaused') {
    await cdp('Fetch.fulfillRequest', { requestId: params.requestId, responseCode: 200, responseHeaders: [{ name: 'content-type', value: 'text/html; charset=utf-8' }], body: Buffer.from(SAYFA).toString('base64') }, sessionId).catch(() => {});
  }
}
surec.stdio[4].on('data', (p) => {
  artik = Buffer.concat([artik, p]);
  for (let i; (i = artik.indexOf(0)) >= 0; artik = artik.subarray(i + 1)) {
    const m = JSON.parse(artik.subarray(0, i).toString());
    if (!m.id) { olay(m); continue; }
    const [coz, hata] = bekleyen.get(m.id);
    bekleyen.delete(m.id);
    m.error ? hata(new Error(m.error.message)) : coz(m.result);
  }
});

const mcp = spawn(exe, [], { env, stdio: ['pipe', 'pipe', 'inherit'] });
const yanitlar = new Map();
createInterface({ input: mcp.stdout }).on('line', (s) => { const m = JSON.parse(s); yanitlar.get(m.id)?.(m); });
let no = 0;
const yaz = (m) => mcp.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', ...m })}\n`);
const istek = (method, params) => new Promise((coz) => { const id = ++no; yanitlar.set(id, coz); yaz({ id, method, params }); });
async function arac(name, args = {}) {
  const { result: r, error } = await istek('tools/call', { name, arguments: args });
  assert.ok(!error && !r.isError, error?.message ?? r?.content[0].text);
  return JSON.parse(r.content[0].text);
}

try {
  await cdp('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: true, flatten: true });
  await istek('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } });
  yaz({ method: 'notifications/initialized' });
  await cdp('Extensions.loadUnpacked', { path: eklenti });
  for (let i = 0; (await arac('x_status')).bagli_tarayici !== 1; i++) {
    assert.ok(i < 100, 'eklenti bağlanamadı');
    await uyu(200);
  }
  console.log('  geçti: eklenti yüklenir ve bağlanır');

  const DURUM = `new Promise((r) => { let k = 0; const f = () => { k++; requestAnimationFrame(f); }; requestAnimationFrame(f); setTimeout(() => r({ boy: innerWidth + 'x' + innerHeight, gorunum: document.visibilityState, kare: k }), 1000); })`;
  for (const [liste, ad] of [[1, 'scroll olayı'], [2, 'scroll + çizim karesi'], [3, 'IntersectionObserver'], [4, 'çizim döngüsü']]) {
    const t = Date.now();
    const r = await arac('x_read', { target: `list:${liste}`, limit: 25 });
    assert.equal(new Set(r.posts.map((g) => g.url)).size, r.count);
    assert.equal(r.posts.at(-1).text, `gönderi ${r.count - 1}`);
    if (r.uyari) assert.ok(pencereli && r.count >= 6 && r.count < 25, JSON.stringify([r.count, r.uyari]));
    else assert.equal(r.count, 25);
    console.log(`  geçti: kaydırarak okuma, ${ad} (${r.count} gönderi${r.uyari ? ', pencere örtülü, uyarı verildi' : ''}; ${Date.now() - t} ms)`);
    if (process.env.OLC) {
      const { targetInfos } = await cdp('Target.getTargets');
      const is = targetInfos.find((x) => x.type === 'page' && x.url.startsWith('https://x.com/'));
      const { bounds } = await cdp('Browser.getWindowForTarget', { targetId: is.targetId });
      const d = await cdp('Runtime.evaluate', { expression: DURUM, awaitPromise: true, returnByValue: true }, sayfalar.get(is.targetId));
      console.log('    ', JSON.stringify(d.result.value), JSON.stringify(bounds));
    }
  }
  const eylem = await arac('x_action', { target: 'https://x.com/biri/status/1001', action: 'like', confirm: true });
  assert.equal(eylem.done, true, JSON.stringify(eylem));
  console.log('  geçti: beğeni');
  console.log('GERÇEK EKLENTİ: GEÇTİ');
} finally {
  mcp.kill();
  await cdp('Browser.close').catch(() => {});
  await Promise.race([kapandi, uyu(5000)]);
  if (surec.exitCode === null) surec.kill();
  await uyu(300);
  rmSync(kok, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
}
process.exit(0);
