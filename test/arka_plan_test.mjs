// eklenti/background.js birim testleri (sahte soket ve Chrome). Çalıştır: node --test test/arka_plan_test.mjs
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import { h, sayfa } from './sahte_dom.mjs';

const ANAHTAR = 'deneme-anahtari';
const kaynak = readFileSync(process.env.XK_ARKA_PLAN || new URL('../eklenti/background.js', import.meta.url), 'utf8');
const kanit = (v) => createHmac('sha256', ANAHTAR).update(v).digest('hex');
const uyu = (ms) => new Promise((r) => setTimeout(r, ms));

const alan = (o) => ({
  get: async (k) => Object.fromEntries([k].flat().filter((x) => x in o).map((x) => [x, o[x]])),
  set: async (v) => void Object.assign(o, v),
  remove: async (k) => [k].flat().forEach((x) => delete o[x]),
});

// `yanitla(islev, args)`: sayfa işlevinin sonucu. `belge`: taslak denetiminin göreceği sayfa.
async function arkaPlan({ yanitla = () => ({}), belge } = {}) {
  let soket;
  const cagrilar = [];
  const oturum = {};
  class Soket {
    static OPEN = 1;
    constructor() {
      this.readyState = 1;
      this.giden = [];
      soket = this;
    }
    send(m) { this.giden.push(JSON.parse(m)); }
    close() { this.readyState = 3; }
    al(m) { return this.onmessage({ data: JSON.stringify(m) }); }
  }
  const olay = { addListener() {} };
  const sekme = { url: '', status: 'complete' };
  const chrome = {
    storage: { local: alan({}), session: alan(oturum) },
    alarms: { create() {}, onAlarm: olay },
    runtime: { onStartup: olay, onInstalled: olay, onMessage: olay },
    action: { setBadgeText: async () => {} },
    windows: { create: async ({ url }) => { sekme.url = url; return { id: 1, tabs: [{ id: 1 }] }; }, update: async () => {} },
    tabs: { get: async () => sekme, update: async (_, { url }) => { sekme.url = url; } },
    scripting: {
      executeScript: async ({ files, args, func }) => {
        if (files) return [{}];
        if (!args) return [{ result: vm.runInNewContext(`(${func})()`, { document: belge }) }];
        cagrilar.push(args[0]);
        return [{ result: { ok: true, data: await yanitla(...args) } }];
      },
    },
  };
  const baglam = vm.createContext({ chrome, WebSocket: Soket, crypto, TextEncoder, console, Date, setTimeout: (f, ms) => setTimeout(f, ms > 1000 ? ms : 0).unref?.() });
  baglam.self = baglam;
  baglam.importScripts = () => { baglam.AYAR = { anahtar: ANAHTAR, port: 1 }; };
  vm.runInContext(kaynak, baglam);
  while (!soket?.onopen) await uyu(1);
  soket.onopen();
  const dogrula = async () => {
    await soket.al({ t: 'challenge', proof: kanit(`hub:${soket.giden[0].nonce}`), nonce: 'n2' });
    assert.equal(soket.giden.at(-1).proof, kanit('client:n2'));
    await soket.al({ t: 'ready' });
  };
  let sira = 0;
  const cagir = async (cmd, args, son) => {
    const id = ++sira;
    await soket.al({ t: 'call', id, cmd, args, son });
    for (let i = 0; i < 500; i++) {
      const y = soket.giden.find((m) => m.t === 'result' && m.id === id);
      if (y) return y;
      await uyu(2);
    }
    assert.fail(`yanıt yok: ${cmd}`);
  };
  return { soket, cagrilar, oturum, dogrula, cagir };
}

const OKU = { url: 'https://x.com/home', surec: 1 };

test('anahtarı bilmeyen program komut çalıştıramaz', async () => {
  // Kanıt adımını atlayıp doğrudan "ready" ve "call" gönderen program.
  const a = await arkaPlan();
  await a.soket.al({ t: 'ready' });
  await a.soket.al({ t: 'call', id: 1, cmd: 'x_oku', args: OKU });
  await uyu(60);
  assert.deepEqual(a.cagrilar, []);
  assert.equal(a.soket.readyState, 3, 'bağlantı kesilmedi');

  const b = await arkaPlan();
  await b.soket.al({ t: 'challenge', proof: 'yanlis', nonce: 'n' });
  assert.equal(b.soket.readyState, 3);
  assert.equal(b.soket.giden.length, 1, 'yanlış kanıta yanıt verildi');

  const c = await arkaPlan();
  await c.dogrula();
  assert.equal((await c.cagir('x_oku', OKU)).ok, true);
});

test('bir sürecin yarım gönderisini başka süreç bozmaz', async () => {
  const a = await arkaPlan();
  await a.dogrula();
  assert.equal((await a.cagir('x_ac', { surec: 1 })).ok, true);
  assert.equal((await a.cagir('x_oku', { ...OKU, surec: 2 })).code, 'mesgul');
  assert.equal((await a.cagir('x_yaz', { surec: 1 })).ok, true);
  assert.equal((await a.cagir('x_ac', { surec: 2 })).code, 'mesgul');
  assert.equal((await a.cagir('x_gonder', { surec: 1 })).ok, true);
  assert.equal((await a.cagir('x_oku', { ...OKU, surec: 2 })).ok, true);
  assert.deepEqual(a.cagrilar, ['ac', 'yaz', 'gonder', 'oku']);
});

test('sıradayken bağlantısı kopan komut çalışmaz', async () => {
  let bitir;
  const a = await arkaPlan({ yanitla: () => new Promise((r) => { bitir = r; }) });
  await a.dogrula();
  a.soket.al({ t: 'call', id: 1, cmd: 'x_oku', args: OKU });
  a.soket.al({ t: 'call', id: 2, cmd: 'x_eylem', args: OKU });
  while (!bitir) await uyu(2);
  a.soket.close();
  bitir({});
  await uyu(60);
  assert.deepEqual(a.cagrilar, ['oku']);
});

test('sırada beklerken süresi dolan komut çalışmaz; süre sayfaya da gider', async () => {
  const gelen = [];
  const a = await arkaPlan({ yanitla: (f, args) => { gelen.push(args.son); return {}; } });
  await a.dogrula();
  assert.equal((await a.cagir('x_eylem', OKU, Date.now() - 1)).code, 'sure_doldu');
  assert.deepEqual(a.cagrilar, []);
  const son = Date.now() + 60000;
  assert.equal((await a.cagir('x_eylem', OKU, son)).ok, true);
  assert.deepEqual([a.cagrilar, gelen], [['eylem'], [son]]);
});

test('kullanıcıya bırakılan taslak, yalnız medya içerse de korunur', async () => {
  const pencere = (metin, ...ek) => sayfa(h('div', { role: 'dialog' }, h('textarea', { value: metin }), ...ek)).document;
  const medya = () => h('button', { 'aria-label': 'a.png adlı dosyayı kaldır' });
  for (const [belge, dolu] of [
    [pencere('yarım'), true],
    [pencere('', medya()), true],
    [pencere(''), false],
    [sayfa(h('main', {}, medya())).document, false],
  ]) {
    const a = await arkaPlan({ belge });
    await a.dogrula();
    await a.cagir('x_oku', OKU); // pencere açılsın
    a.oturum.taslak = true;
    const y = await a.cagir('x_oku', OKU);
    assert.equal(y.code, dolu ? 'dolu_taslak' : undefined);
    assert.equal(!!a.oturum.taslak, dolu);
  }
});
