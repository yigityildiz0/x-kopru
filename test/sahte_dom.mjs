// sayfa.js'i Node'da sınamak için küçük sahte DOM. Yalnız sayfa.js'in kullandığı seçiciler:
// etiket, [a], [a="v"], [a^="v"], [a*="v"], virgül ve boşluk (torun).
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const parcala = (secici) => secici.split(',').map((s) => s.trim().match(/(?:\[[^\]]*\]|[^\s[]+)+/g));

function basitUyar(el, basit) {
  const etiket = basit.match(/^[a-z0-9]*/i)[0];
  if (etiket && el.tagName !== etiket.toUpperCase()) return false;
  const kalan = basit.slice(etiket.length);
  const kosullar = [...kalan.matchAll(/\[([\w-]+)(?:([\^*]?=)"([^"]*)")?\]/g)];
  if (kosullar.map((k) => k[0]).join('') !== kalan) throw new Error(`desteklenmeyen seçici: ${basit}`);
  return kosullar.every(([, ad, islec, deger]) => {
    const v = el.getAttribute(ad);
    if (v === null) return false;
    return !islec || (islec === '=' ? v === deger : islec === '^=' ? v.startsWith(deger) : v.includes(deger));
  });
}

function uyar(el, zincir) {
  let i = zincir.length - 1;
  if (!basitUyar(el, zincir[i])) return false;
  for (let e = el.parentElement, j = i - 1; j >= 0; e = e.parentElement) {
    if (!e) return false;
    if (basitUyar(e, zincir[j])) j--;
  }
  return true;
}

export class Oge {
  constructor(tag, ozellikler, cocuklar) {
    const { on = {}, ...attrs } = ozellikler;
    this.tagName = tag.toUpperCase();
    this.attrs = attrs;
    this.on = on;
    this.childNodes = [];
    this.parentElement = null;
    this.deger = attrs.value ?? '';
    this.checked = false;
    this.files = [];
    this.tiklandi = 0;
    this.append(...cocuklar);
  }
  append(...cocuklar) {
    for (const c of cocuklar.flat()) {
      if (c === null || c === undefined || c === false) continue;
      if (c instanceof Oge) {
        c.remove();
        c.parentElement = this;
      }
      this.childNodes.push(c);
    }
  }
  remove() {
    const p = this.parentElement;
    if (!p) return;
    p.childNodes.splice(p.childNodes.indexOf(this), 1);
    this.parentElement = null;
  }
  get children() {
    return this.childNodes.filter((c) => c instanceof Oge);
  }
  getAttribute(ad) {
    return ad in this.attrs ? String(this.attrs[ad]) : null;
  }
  setAttribute(ad, v) {
    this.attrs[ad] = v;
  }
  get innerText() {
    return this.childNodes.map((c) => (c instanceof Oge ? c.innerText : c)).filter(Boolean).join('\n');
  }
  get textContent() {
    return this.childNodes.map((c) => (c instanceof Oge ? c.textContent : c)).join('');
  }
  get disabled() {
    return 'disabled' in this.attrs;
  }
  get href() {
    return new URL(this.getAttribute('href'), 'https://x.com').href;
  }
  *torunlar() {
    for (const c of this.children) {
      yield c;
      yield* c.torunlar();
    }
  }
  matches(secici) {
    return parcala(secici).some((z) => uyar(this, z));
  }
  querySelectorAll(secici) {
    const zincirler = parcala(secici);
    return [...this.torunlar()].filter((e) => zincirler.some((z) => uyar(e, z)));
  }
  querySelector(secici) {
    return this.querySelectorAll(secici)[0] ?? null;
  }
  closest(secici) {
    for (let e = this; e; e = e.parentElement) if (e.matches(secici)) return e;
    return null;
  }
  contains(o) {
    for (let e = o; e; e = e.parentElement) if (e === this) return true;
    return false;
  }
  get kok() {
    let e = this;
    while (e.parentElement) e = e.parentElement;
    return e;
  }
  get isConnected() {
    return this.kok.tagName === 'HTML';
  }
  compareDocumentPosition(o) {
    const sira = [...this.kok.torunlar()];
    return sira.indexOf(o) < sira.indexOf(this) ? 2 : 4;
  }
  click() {
    this.tiklandi++;
    this.on.click?.(this);
  }
  focus() {}
  dispatchEvent(olay) {
    this.on[olay.type]?.(this, olay);
    return true;
  }
  checkVisibility() {
    return !('hidden' in this.attrs);
  }
}

export const h = (tag, ozellikler = {}, ...cocuklar) => new Oge(tag, ozellikler, cocuklar);

class Alan {
  get value() {
    return this.deger;
  }
  set value(v) {
    this.deger = v;
  }
}
// sayfa.js değeri prototipteki setter ile yazar (React böyle ister).
Object.defineProperty(Oge.prototype, 'value', Object.getOwnPropertyDescriptor(Alan.prototype, 'value'));

class Olay {
  constructor(type, ayrinti = {}) {
    this.type = type;
    Object.assign(this, ayrinti);
  }
}
class Aktarim {
  constructor() {
    this.files = [];
    this.items = { add: (f) => this.files.push(f) };
  }
}
class Dosya {
  constructor(veri, name, ayar) {
    Object.assign(this, { veri, name, type: ayar.type });
  }
}

const kaynak = readFileSync(new URL('../eklenti/sayfa.js', import.meta.url), 'utf8');

// `govde`: <body> içeriği. Zaman sahtedir: bekleme süreleri anında geçer.
export function sayfa(govde, { yol = '/home', arama = '', lang = 'tr', kaydir, escape } = {}) {
  const body = h('body', {}, h('nav', {}, h('a', { 'aria-label': 'Profil', href: '/deneme_x' })), ...[govde].flat());
  const html = h('html', { lang }, body);
  const document = {
    body,
    documentElement: { lang },
    title: 'Deneme başlığı / X',
    location: { pathname: yol, search: arama },
    activeElement: null,
    querySelector: (s) => html.querySelector(s),
    querySelectorAll: (s) => html.querySelectorAll(s),
    dispatchEvent: () => true,
  };
  if (escape) body.on.keydown = escape;
  let zaman = 0;
  const window = { innerHeight: 800, scrollBy: () => kaydir?.(body), scrollTo: () => {} };
  vm.runInNewContext(kaynak, {
    window,
    document,
    URL,
    atob,
    setTimeout: (f, ms) => setImmediate(() => { zaman += ms; f(); }),
    Date: class extends Date {
      static now() {
        return zaman;
      }
    },
    Event: Olay,
    KeyboardEvent: Olay,
    FocusEvent: Olay,
    HTMLTextAreaElement: Oge,
    HTMLInputElement: Oge,
    HTMLSelectElement: Oge,
    DataTransfer: Aktarim,
    File: Dosya,
  });
  // Sonuç başka "realm"den gelir; karşılaştırma için düz JSON'a çevrilir.
  const cagir = async (f, args = {}) => JSON.parse(JSON.stringify(await window.__xkopru.calistir(f, { account: 'deneme_x', ...args })));
  return { body, document, cagir };
}
