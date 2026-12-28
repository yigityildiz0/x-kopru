// x.com sayfasının içinde (MAIN world) çalışan işlevler. X'in arayüzünde data-testid neredeyse
// kalmadığı için role, textarea ve aria-label metinlerine (Türkçe ve İngilizce) güvenilir.
// Kural: aranan öğe bulunamazsa açık hata; yanlış öğeye tıklanmaz.
(() => {
  if (window.__xkopru) return;

  const uyu = (ms) => new Promise((r) => setTimeout(r, ms));

  class Hata extends Error {
    constructor(code, mesaj) {
      super(mesaj);
      this.code = code;
    }
  }

  async function bekle(kosul, ne, ms = 15000, code = 'bulunamadi') {
    const son = Date.now() + ms;
    for (;;) {
      const v = kosul();
      if (v) return v;
      if (Date.now() > son) throw new Hata(code, `${ne}: süre doldu (X arayüzü değişmiş olabilir)`);
      await uyu(250);
    }
  }

  const ad = (e) => (e?.getAttribute('aria-label') || e?.innerText || '').replace(/\s+/g, ' ').trim();
  const hepsi = (kok, secici) => [...(kok?.querySelectorAll(secici) || [])];
  const satirlar = (e) => (e?.innerText || '').split('\n').map((s) => s.trim()).filter(Boolean);
  const dugmeler = (kok) => hepsi(kok, 'button,[role="button"],[role="menuitem"]');
  const dugme = (kok, desen) => dugmeler(kok).find((b) => desen.test(ad(b)));
  const tikla = async (kok, desen, ne, ms) => (await bekle(() => dugme(kok(), desen), ne, ms)).click();
  // Sonucu değiştiren tıklama: çağıranın bekleme süresi dolduysa yapılmaz.
  let sonAn = null;
  function bas(e) {
    if (sonAn && Date.now() > sonAn) throw new Hata('sure_doldu', 'komutun süresi doldu; tıklanmadı');
    e.click();
  }
  const isaretli = (k) => !!k && (k.checked === true || k.getAttribute('aria-checked') === 'true');

  const ANA = /^(Gönderi|Tümünü paylaş|Yanıtla|Planla|Post|Post all|Reply|Schedule)$/;
  const EKLE = /^(Başka bir gönderi ekle|Add post|Add another post)$/;
  const KALDIR = /adlı dosyayı kaldır$|^Remove media$/;

  // Kapanış canlandırması süren pencere (data-closed) kapanmış sayılır.
  const diyaloglar = () => hepsi(document, '[role="dialog"]').filter((d) => d.getAttribute('data-closed') === null);
  const sonDiyalog = () => diyaloglar().at(-1);
  const kutular = () => hepsi(document, '[role="alertdialog"],[role="dialog"]');
  const yazma = () => diyaloglar().find((d) => d.querySelector('textarea'));
  const secici = () => diyaloglar().filter((d) => !d.querySelector('textarea') && d.querySelector('input')).at(-1);
  const alanlar = () => hepsi(yazma(), 'textarea');
  const dosyaSayisi = () => dugmeler(yazma()).filter((b) => KALDIR.test(ad(b))).length;
  const duzMetin = (s) => s.replace(/\r\n/g, '\n');

  function degerYaz(el, v) {
    const P = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement : el.tagName === 'SELECT' ? HTMLSelectElement : HTMLInputElement;
    Object.getOwnPropertyDescriptor(P.prototype, 'value').set.call(el, v);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }

  const oturum = () => document.querySelector('a[aria-label="Profil"],a[aria-label="Profile"]')?.getAttribute('href')?.slice(1);

  // Yalnız okuyan işlevler; beklenen hesap tanımsızken çalışabilir.
  const OKUMA = ['oku', 'medya'];
  async function hesapDenetle(beklenen, islev) {
    if (!beklenen && !OKUMA.includes(islev)) throw new Hata('hesap_tanimsiz', 'beklenen hesap tanımlı değil; `x-kopru kur --hesap <kullanıcıadı>` çalıştırın');
    const u = await bekle(oturum, "X oturumu bulunamadı; bu Chrome profilinde x.com'da giriş yapın", 20000, 'oturum_yok');
    if (beklenen && u.toLowerCase() !== beklenen.toLowerCase()) throw new Hata('yanlis_hesap', `X'te @${u} açık, @${beklenen} bekleniyordu`);
  }

  // X'in sınır, kilit ya da robot doğrulaması uyarısı. Yalnız uyarı kutularına bakılır; gönderi metnine değil.
  const ENGEL = /rate limit|limit exceeded|daily limit|günlük .{0,30}(sınır|limit)|sınır(ı|ın)a ulaştın|temporarily (limited|restricted|locked)|geçici olarak (kısıtlan|kilitlen)|account (has been |is )?locked|hesabın kilitlendi|are you a robot|robot olmadığını|unusual activity|olağandışı etkinlik/i;
  function engel() {
    if (document.location?.pathname.startsWith('/account/access')) return 'hesap doğrulaması isteniyor';
    const uyari = hepsi(document, '[role="alert"],[role="alertdialog"]').map((e) => e.innerText).find((t) => ENGEL.test(t));
    return uyari ? uyari.slice(0, 200) : null;
  }

  // Tıklamadan sonraki her aksaklık "belirsiz"dir: işlem yapılmış olabilir, yeniden denenmez.
  async function sonrasi(is) {
    try {
      return await is();
    } catch (e) {
      throw new Hata('belirsiz', String(e.message || e));
    }
  }

  // ================= Okuma =================
  const sutun = () => document.querySelector('main') || document.body;
  const govdeMetni = () => (sonDiyalog() || sutun())?.innerText || '';
  const SAYFA_HATASI = /Bir şeyler ters gitti|Something went wrong/i;
  const BOS = /sonuç (yok|bulunamadı)|No results|henüz .{0,60}(yok|paylaşmadı|kaydetmedin|yapmadı)|hasn[’']t (posted|Tweeted)|doesn[’']t have any|Nothing to see here|Burada henüz|Save posts for later|Daha sonrası için|Join the conversation|You don[’']t have any|gönderin yok|isn[’']t following anyone|Hiç Liste oluşturmadın|haven[’']t created|Looking for followers|posts are protected|gönderileri? korunuyor/i;
  const YOK = /Böyle bir (hesap|sayfa) yok|Bu hesap mevcut değil|This account doesn[’']t exist|Hesap askıya alındı|Account suspended|Gönderi mevcut değil|This Post is unavailable|this page doesn[’']t exist|Bu sayfa mevcut değil/i;

  function yokDenetle() {
    const m = YOK.exec(govdeMetni());
    if (m) throw new Hata('yok', `X: "${m[0]}"`);
  }

  // "1.234", "12,5 B" (bin), "1.2K", "3 Mn" → sayı. İngilizce arayüzde "B" milyardır.
  function sayi(s) {
    const m = String(s ?? '').match(/(\d+(?:[.,]\d+)*)(?:\s*(Mr|Mn|B|K|M)(?![a-zçğıöşü]))?/i);
    if (!m) return null;
    const bin = document.documentElement?.lang?.startsWith('tr') ? 1e3 : 1e9;
    const carpan = { b: bin, k: 1e3, m: 1e6, mn: 1e6, mr: 1e9 }[m[2]?.toLowerCase()];
    if (carpan) return Math.round(parseFloat(m[1].replace(',', '.')) * carpan);
    return Number(m[1].replace(/[.,]/g, ''));
  }

  const ETIKET = [
    ['yanit', /^(yanıt|repl)/i],
    ['yeniden', /^(yeniden|repost)/i],
    ['begeni', /^(beğen|like)/i],
    ['yer_isareti', /^(yer işareti|bookmark)/i],
    ['goruntulenme', /^(görüntüle|view)/i],
  ];
  // X sıfır olanları etikete yazmaz; etiket hiç tanınmazsa null (sayı uydurulmaz).
  // Görüntülenme yalnız gönderinin kendi sayfasında yazar; yoksa sıfır değil null.
  function istatistik(etiket) {
    const r = { yanit: 0, yeniden: 0, begeni: 0, yer_isareti: 0, goruntulenme: null };
    let tanindi = false;
    for (const m of String(etiket || '').matchAll(/(\d+(?:[.,]\d+)*(?:\s?(?:Mr|Mn|B|K|M)(?![a-zçğıöşü]))?)\s+([^\d,.]+)/gi)) {
      const k = ETIKET.find(([, d]) => d.test(m[2].trim()));
      if (k) {
        r[k[0]] = sayi(m[1]);
        tanindi = true;
      }
    }
    return tanindi ? r : null;
  }

  // Kaydırarak [anahtar, öğe] toplar. `after`: önceki yanıttaki son anahtar.
  async function topla(cikar, { limit, after }) {
    const gorulen = new Set();
    const secilen = [];
    let gecildi = !after;
    let bos = 0;
    for (let tur = 0; tur < 60; tur++) {
      let yeni = 0;
      for (const [k, v] of cikar()) {
        if (gorulen.has(k)) continue;
        gorulen.add(k);
        yeni++;
        if (!gecildi) gecildi = k === after;
        else if (secilen.length < limit) secilen.push([k, v]);
      }
      bos = yeni ? 0 : bos + 1;
      if (secilen.length >= limit || bos >= 4) break;
      window.scrollBy(0, window.innerHeight * 0.9);
      await uyu(900);
    }
    if (!gecildi) throw new Hata('imlec_yok', 'devam imleci listede bulunamadı (akış değişmiş olabilir); after vermeden yeniden okuyun');
    const devam = bos < 4 && secilen.length > 0;
    return { count: secilen.length, next: devam ? secilen.at(-1)[0] : null, items: secilen.map(([, v]) => v) };
  }

  // topla + boş/bulunamadı ayrımı: sıfır sonuç ancak X "boş" diyorsa kabul edilir.
  async function liste(cikar, args, ne, anahtar) {
    await bekle(() => cikar().length || BOS.test(govdeMetni()) || YOK.test(govdeMetni()), ne, 20000).catch(() => null);
    const { items, ...r } = await topla(cikar, args);
    const sonuc = { ...r, [anahtar]: items };
    if (r.count || args.after) return sonuc;
    yokDenetle();
    if (SAYFA_HATASI.test(govdeMetni())) throw new Hata('sayfa_hatasi', 'X "bir şeyler ters gitti" gösteriyor; biraz sonra yeniden deneyin');
    if (BOS.test(govdeMetni())) return { ...sonuc, bos: true };
    throw new Hata('bulunamadi', `${ne} bulunamadı (boş olabilir ya da X arayüzü değişmiş)`);
  }

  // Gönderinin kendi kalıcı bağlantısı: article içindeki ilk /kullanıcı/status/no.
  function kalici(a) {
    for (const l of hepsi(a, 'a[href*="/status/"]')) {
      const m = l.getAttribute('href').split('?')[0].match(/^\/([^/]+)\/status\/(\d+)$/);
      if (m) return { link: l, user: m[1], id: m[2] };
    }
    return null;
  }
  // Alıntılanan gönderi, alıntılayanın içinde ikinci bir article'dır; ayrı gönderi sayılmaz.
  const makaleler = () => hepsi(document, 'article').filter((a) => !a.parentElement?.closest('article'));
  const makale = (id) => makaleler().find((a) => kalici(a)?.id === id);
  // Çevrilen ve yalnız bağlantıdan oluşan metinde "lang" yoktur; ad ve kart başlıkları bağlantı içindedir.
  const govde = (a) =>
    hepsi(a, '[lang],div[dir="auto"]')
      .filter((e) => !e.closest('button') && (e.getAttribute('lang') !== null || !(e.closest('a,[role="group"],[role="link"]') || a.contains(e.closest('[lang]')) || e.querySelector('[lang]'))))
      .map((e) => e.innerText.trim())
      .filter(Boolean)
      .join('\n');
  // Video oynatıcı da "group"tur; hiç etkileşim yoksa grup hiç çizilmez, sayılar düğme etiketinde kalır.
  const istatistikler = (a) =>
    hepsi(a, '[role="group"]').map((g) => istatistik(g.getAttribute('aria-label'))).find(Boolean) ??
    istatistik(dugmeler(a).map(ad).filter((t) => /^\d/.test(t)).join(', '));
  // Sayfada yalnız "3s", "17 Ara" yazar; kesin zaman gönderi numarasının içindedir (Kasım 2010 sonrası).
  const tarih = (a, k) =>
    a.querySelector('time')?.getAttribute('datetime') || (k.id.length > 14 ? new Date(Number((BigInt(k.id) >> 22n) + 1288834974657n)).toISOString() : ad(k.link));
  const gorseller = (a) => hepsi(a, 'img[src*="pbs.twimg.com/media"]');

  function gonderiOku(a, tam) {
    const k = kalici(a);
    if (!k) return null;
    const metin = govde(a);
    const alt = gorseller(a).map((i) => i.getAttribute('alt')).filter((t) => t && !/^(Image|Resim|Görsel)$/i.test(t));
    const g = {
      url: `https://x.com/${k.user}/status/${k.id}`,
      user: k.user,
      date: tarih(a, k),
      text: tam ? metin : metin.slice(0, 1200),
      stats: istatistikler(a),
      media: a.querySelector('video') ? 'video' : gorseller(a).length,
    };
    if (alt.length) g.alt = alt;
    if (g.text.length < metin.length || dugme(a, /^(Daha fazla göster|Show more)$/)) g.kisaltilmis = true;
    return g;
  }

  const gonderiler = (tam) => () =>
    makaleler().map((a) => [kalici(a)?.id, gonderiOku(a, tam)]).filter(([, g]) => g);

  // Gönderi sayfada belirene kadar bekler. Başka gönderi varken "mevcut değil" karosu
  // (silinmiş üst gönderi) istenen gönderinin yokluğu sayılmaz.
  async function gonderiBekle(id) {
    await bekle(() => makale(id) || (!document.querySelector('article') && YOK.test(govdeMetni())), 'gönderi', 20000).catch((e) => {
      yokDenetle();
      throw e;
    });
    if (!makale(id)) yokDenetle();
    await uyu(800);
  }

  async function zincir({ id, limit, after, full }) {
    window.scrollTo(0, 0);
    await gonderiBekle(id);
    // "Daha fazlasını keşfet" başlığının altı konuşmaya ait değildir.
    const kesen = () => hepsi(document, 'h2,[role="heading"]').find((h) => /^(Daha fazla(sını)? keşfet|Discover more)/i.test(h.innerText.trim()));
    const cikar = () => {
      const k = kesen();
      return makaleler()
        .filter((a) => !k || k.compareDocumentPosition(a) & 2)
        .map((a) => [kalici(a)?.id, gonderiOku(a, full || kalici(a)?.id === id)])
        .filter(([, g]) => g);
    };
    if (after) {
      const r = await topla(cikar, { limit, after });
      return { count: r.count, next: r.next, yanitlar: r.items };
    }
    const r = await topla(cikar, { limit: limit + 10 });
    const i = r.items.findIndex((g) => g.url.endsWith(`/status/${id}`));
    if (i < 0) throw new Hata('bulunamadi', 'konuşmada istenen gönderi bulunamadı');
    const tumu = r.items.slice(i + 1);
    const yanitlar = tumu.slice(0, limit);
    const devam = yanitlar.length && (r.next || tumu.length > limit);
    return { ust: r.items.slice(0, i), post: r.items[i], count: yanitlar.length, next: devam ? yanitlar.at(-1).url.split('/').at(-1) : null, yanitlar };
  }

  const TAKIPTE = /takip ediliyor|takibi bırak|(^|\s)following|unfollow/i;
  const takipDugmeleri = (kok) => dugmeler(kok).filter((b) => /@\w{1,15}/.test(ad(b)) && /taki[pb]|follow/i.test(ad(b)));
  const SENI = /Seni takip ediyor|Follows you/i;

  // Kullanıcı hücreleri takip düğmesinden bulunur (düğme etiketi @adı taşır).
  function kisiler() {
    const sonuc = [];
    for (const b of takipDugmeleri(document.querySelector('main'))) {
      if (b.closest('aside,[role="complementary"]')) continue;
      const user = ad(b).match(/@(\w{1,15})/)[1];
      const baglanti = `a[href="/${user}"]`;
      let h = b;
      for (let i = 0; i < 6 && h.parentElement && !h.querySelector(baglanti); i++) h = h.parentElement;
      if (!h.querySelector(baglanti)) continue;
      for (let i = 0; i < 3 && h.parentElement && !h.parentElement.matches('main,section,[role="region"]') && takipDugmeleri(h.parentElement).length === 1; i++) h = h.parentElement;
      const s = satirlar(h);
      sonuc.push([user.toLowerCase(), { user, name: s[0], text: s.join(' | ').slice(0, 300), i_follow: TAKIPTE.test(ad(b)), follows_you: SENI.test(h.innerText) }]);
    }
    return sonuc;
  }

  async function kullanicilar(args) {
    const r = await liste(kisiler, args, 'kullanıcı', 'users');
    if (/\/followers$|\/following$/.test(args.url || '')) r.not = 'X bu listeyi eksik gösterebilir; tam liste sayma.';
    return r;
  }

  // Profil sayfasının arama motoru verisi (varsa en güvenilir alanlar).
  function jsonProfil(k) {
    for (const s of hepsi(document, 'script[type="application/ld+json"]')) {
      try {
        const v = JSON.parse(s.textContent);
        const m = v.mainEntity || v.author;
        if (m?.additionalName?.toLowerCase() === k) return { ...m, dateCreated: v.dateCreated };
      } catch {
        // bozuk ya da ilgisiz veri
      }
    }
    return null;
  }

  async function profilKarti(user) {
    const k = user.toLowerCase();
    const bag = (...sonlar) => hepsi(document, 'main a[href]').find((l) => sonlar.some((s) => l.getAttribute('href').toLowerCase() === `/${k}/${s}`));
    await bekle(() => bag('following') || YOK.test(govdeMetni()), 'profil başlığı', 20000);
    if (!bag('following')) yokDenetle();
    const takip = bag('following');
    const takipci = bag('verified_followers', 'followers');
    let bas = takip;
    for (let i = 0; i < 12 && bas?.parentElement && !(bas.innerText || '').toLowerCase().includes(`@${k}`); i++) bas = bas.parentElement;
    if (!bas || !bas.innerText.toLowerCase().includes(`@${k}`)) throw new Hata('bulunamadi', 'profil başlığı bulunamadı (X arayüzü değişmiş olabilir)');
    const s = satirlar(bas);
    const i = s.findIndex((x) => x.toLowerCase() === `@${k}`);
    // X alanları simgeyle ayırır; açıklamada da bağlantı olabildiğinden site simgesinden bulunur.
    const simge = (isim) => bas.querySelector(`svg[data-icon="${isim}"]`)?.parentElement?.innerText.trim() || null;
    const bio = bas.querySelector('[lang]') || hepsi(bas, 'div[dir="auto"]').find((e) => !e.closest('a,button,h1') && e.innerText.trim());
    const sayac = hepsi(document, 'main div,main span').find((e) => !e.children.length && !e.closest('article,aside') && /^\d[\d.,]*\s*(Mn|B|K|M)?\s*(gönderi|posts?)$/i.test(e.innerText.trim()));
    const j = jsonProfil(k);
    const istat = (isim) => j?.interactionStatistic?.find((x) => x.name === isim)?.userInteractionCount ?? null;
    const dugmesi = takipDugmeleri(document.querySelector('main')).find((b) => new RegExp(`@${k}(?!\\w)`, 'i').test(ad(b)) && !b.closest('aside'));
    return {
      user,
      name: j?.givenName || (i > 0 ? s[i - 1] : null),
      bio: j?.description ?? bio?.innerText.trim() ?? null,
      followers: sayi(takipci?.innerText) ?? istat('Follows'),
      following: sayi(takip.innerText) ?? istat('Friends'),
      post_count: istat('Tweets') ?? sayi(sayac?.innerText),
      location: j?.homeLocation?.name || simge('icon-location-pin'),
      website: simge('icon-link') || hepsi(bas, 'a[href^="https://t.co/"]').find((l) => !bio?.contains(l))?.innerText || null,
      joined: s.find((x) => /tarihinde katıldı|^Joined /i.test(x)) || null,
      follows_you: SENI.test(bas.innerText),
      i_follow: dugmesi ? TAKIPTE.test(ad(dugmesi)) : null,
      baslik: s.join(' | ').slice(0, 800),
    };
  }

  async function profil(args) {
    let kart;
    let kartHatasi;
    if (!args.after) {
      try {
        kart = await profilKarti(args.user);
      } catch (e) {
        if (e.code === 'yok') throw e;
        kartHatasi = e.message;
      }
    }
    const r = await liste(gonderiler(args.full), args, 'gönderi', 'posts');
    return { kart, kart_hatasi: kartHatasi, ...r };
  }

  const baglantilar = (desen) => () =>
    hepsi(document, 'main a[href]')
      .filter((l) => !l.closest('aside'))
      .map((l) => {
        const m = l.getAttribute('href').split('?')[0].match(desen);
        return m && [m[1], { id: m[1], url: `https://x.com${m[0]}`, text: satirlar(l.innerText.trim() ? l : l.closest('[role="link"]')).join(' | ').slice(0, 300) }];
      })
      .filter(Boolean);
  const LISTE_BAGLANTISI = baglantilar(/^\/i\/lists\/(\d+)$/);
  // Aynı sayfada önce X'in önerdiği listeler durur; kullanıcınınkiler "Listelerin" başlığının altındadır.
  function LISTE() {
    const bas = hepsi(document, 'main span,main div,main h2').find((e) => !e.children.length && /^(Listelerin|Your Lists)$/i.test(e.innerText.trim()));
    const oneri = new Set(
      hepsi(document, 'main a[href^="/i/lists/"]')
        .filter((l) => (bas && bas.compareDocumentPosition(l) & 2) || dugme(l.closest('[role="link"]'), /^(Listeyi takip et|Follow list)/i))
        .map((l) => l.getAttribute('href').split('/').at(-1)),
    );
    return LISTE_BAGLANTISI().filter(([id]) => !oneri.has(id));
  }
  const KLASOR = baglantilar(/^\/i\/bookmarks\/(\d+)$/);
  const KONUSMA = baglantilar(/^\/(?:messages|i\/chat)\/([\w-]*\d[\w-]*)$/);

  // Klasörler "Yer İşaretleri" sekmesinin menüsündedir; menü bağlantı vermez, yalnız ad okunur.
  async function klasorler(args) {
    const sekme = () => hepsi(document, 'main [role="tab"][aria-haspopup="menu"]').find((b) => /Yer İşaretleri|Bookmarks/i.test(ad(b)));
    await bekle(() => KLASOR().length || sekme(), 'yer işareti sayfası', 20000).catch(() => null);
    if (KLASOR().length || !sekme()) return liste(KLASOR, args, 'yer işareti klasörü (Premium gerekebilir)', 'folders');
    sekme().click();
    const secenekler = () => hepsi(document, '[role="menu"] [role="menuitemradio"]');
    await bekle(() => secenekler().length, 'klasör menüsü', 6000);
    const adlar = secenekler().map(ad).filter((t) => !/^(Tüm Yer İşaretleri|All Bookmarks)$/i.test(t));
    await menuKapat();
    const folders = adlar.slice(0, args.limit).map((text) => ({ id: null, url: null, text }));
    return { count: folders.length, next: null, folders, ...(adlar.length ? { not: 'X klasör bağlantısını menüde vermiyor; klasörü okumak için adresindeki numara gerekir.' } : { bos: true }) };
  }

  const pinSayfasi = () => !!document.location?.pathname.startsWith('/i/chat/pin');
  function pinDenetle() {
    if (pinSayfasi() || document.querySelector('input[type="password"]') || /\bPIN\b|passcode/i.test(govdeMetni())) {
      throw new Hata('pin_gerekli', 'X mesajlar için PIN istiyor; Chrome penceresinde bir kez elle girin');
    }
  }

  async function dmKutusu(args) {
    await bekle(() => pinSayfasi() || KONUSMA().length || BOS.test(govdeMetni()), 'konuşma', 20000).catch(() => null);
    if (pinSayfasi()) pinDenetle();
    try {
      return await liste(KONUSMA, args, 'konuşma', 'conversations');
    } catch (e) {
      pinDenetle();
      throw e;
    }
  }

  async function dm({ limit, full }) {
    const bul = () => {
      const m = hepsi(document, 'main [data-testid="messageEntry"],main [role="listitem"],main [role="row"]').filter(
        (e) => !e.closest('a,aside') && !e.querySelector('a[href^="/messages/"],a[href^="/i/chat/"]') && e.innerText.trim(),
      );
      return m.filter((e) => !m.some((o) => o !== e && o.contains(e)));
    };
    await bekle(() => pinSayfasi() || bul().length, 'mesaj', 20000).catch(() => null);
    await uyu(800);
    const m = bul();
    if (!m.length) {
      pinDenetle();
      throw new Hata('bulunamadi', 'mesaj bulunamadı (X arayüzü değişmiş olabilir)');
    }
    const messages = m.slice(-limit).map((e) => satirlar(e).join(' | ').slice(0, full ? 4000 : 600));
    return { count: messages.length, not: 'Yalnız ekrana yüklenen son mesajlar.', messages };
  }

  const bildirimOgeleri = (tam) => () =>
    makaleler()
      .filter((a) => a.closest('main'))
      .map((a) => {
        const metin = a.innerText.replace(/\s+/g, ' ').trim();
        if (!metin) return null;
        // Bildirimin bağlantısı kartın kardeşidir; ikisini saran satırdan okunur.
        const k = kalici(a) || kalici(a.closest('[role="link"]'));
        if (kalici(a) && istatistikler(a)) return [k.id, { tur: 'gonderi', ...gonderiOku(a, tam) }];
        const url = k ? `https://x.com/${k.user}/status/${k.id}` : null;
        return [metin.slice(0, 160), { tur: 'bildirim', text: tam ? metin : metin.slice(0, 400), url }];
      })
      .filter(Boolean);

  const gundemOgeleri = () =>
    hepsi(document, 'main [data-testid="trend"],main [role="link"]')
      .filter((e) => !e.closest('aside,article'))
      .map((e) => satirlar(e))
      .filter((s) => s.length >= 2 && s.some((x) => /gündem|trend|gönderi|posts|·/i.test(x)))
      .map((s) => [s.join('|'), s.join(' | ')]);

  const ZAMANLI = /Will send on|gönderilecek|Scheduled for|zamanlandı/i;
  function zamanliHucreleri() {
    const aday = hepsi(sonDiyalog() || sutun(), '[role="button"],[role="link"],[role="checkbox"],label,li,[data-testid="unsentTweet"]').filter((e) => ZAMANLI.test(e.innerText));
    return aday.filter((e) => !aday.some((o) => o !== e && e.contains(o)));
  }
  function zamanliOku(e) {
    const s = satirlar(e);
    const time = s.find((x) => ZAMANLI.test(x));
    return { time, text: s.filter((x) => x !== time).join('\n') };
  }
  const zamanliOgeleri = () => zamanliHucreleri().map(zamanliOku).map((z) => [`${z.time}\n${z.text}`, z]);

  async function makaleOku({ after }) {
    const SECICI = 'h1,h2,h3,blockquote,li,pre,p,[data-block="true"]';
    const bloklar = () =>
      hepsi(document.querySelector('main article') || sutun(), SECICI).filter(
        (e) => !e.parentElement?.closest(SECICI) && !e.closest('aside,nav,[role="group"]') && e.innerText.trim(),
      );
    await bekle(() => bloklar().length > 1 || YOK.test(govdeMetni()), 'makale', 20000).catch(() => null);
    await uyu(800);
    const b = bloklar();
    if (b.length < 2) {
      yokDenetle();
      throw new Hata('bulunamadi', 'makale metni bulunamadı (X arayüzü değişmiş olabilir)');
    }
    const ON = { H1: '# ', H2: '## ', H3: '### ', LI: '- ', BLOCKQUOTE: '> ' };
    const metin = b.map((e) => (ON[e.tagName] || '') + e.innerText.trim()).join('\n\n');
    const bas = Number(after) || 0;
    const PARCA = 20000;
    return {
      baslik: document.title.replace(/ \/ X$/, ''),
      uzunluk: metin.length,
      next: bas + PARCA < metin.length ? String(bas + PARCA) : null,
      text: metin.slice(bas, bas + PARCA),
    };
  }

  const OKUYUCULAR = {
    gonderiler: (a) => liste(gonderiler(a.full), a, 'gönderi', 'posts'),
    zincir,
    profil,
    kullanicilar,
    listeler: (a) => liste(LISTE, a, 'liste', 'lists'),
    klasorler,
    bildirimler: (a) => liste(bildirimOgeleri(a.full), a, 'bildirim', 'notifications'),
    gundem: (a) => liste(gundemOgeleri, a, 'gündem başlığı', 'trends'),
    zamanlanmis: (a) => liste(zamanliOgeleri, a, 'zamanlanmış gönderi', 'scheduled'),
    dm_kutusu: dmKutusu,
    dm,
    makale: makaleOku,
  };

  async function oku(args) {
    const f = OKUYUCULAR[args.kind || 'gonderiler'];
    if (!f) throw new Hata('bilinmeyen_komut', `okuma türü: ${args.kind}`);
    return f({ limit: 10, ...args });
  }

  // --- Medya adresleri (indirmeyi eklenti yapar) ---
  const mp4Mu = (u) => u.startsWith('https://video.twimg.com/') && u.includes('.mp4');
  function varyantAra(o, gorulen, derin) {
    if (!o || typeof o !== 'object' || derin > 8 || o.nodeType || gorulen.has(o) || gorulen.size > 5000) return null;
    gorulen.add(o);
    if (typeof o.progressiveSrc === 'string' && mp4Mu(o.progressiveSrc)) return o.progressiveSrc;
    const mp4 = o.video_info?.variants?.filter((v) => v.content_type === 'video/mp4').sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0))[0];
    if (mp4) return mp4.url;
    for (const [k, v] of Object.entries(o)) {
      if (k === 'children' || k[0] === '_') continue;
      const r = varyantAra(v, gorulen, derin + 1);
      if (r) return r;
    }
    return null;
  }
  // Video öğesi "blob:" oynatır; dosya adresi onu çizen bileşenin verisindedir.
  function videoAdresi(v) {
    const src = v.getAttribute('src') || v.querySelector('source')?.getAttribute('src') || '';
    if (mp4Mu(src)) return src;
    // Oynatıcı <video>'yu React dışında oluşturuyor; bağ en yakın üst öğededir.
    const bag = (e) => Object.keys(e).find((k) => k.startsWith('__reactFiber$'));
    let e = v;
    while (e && !bag(e) && e.tagName !== 'ARTICLE') e = e.parentElement;
    let f = e?.[bag(e)];
    for (let i = 0; f && i < 30; f = f.return, i++) {
      const url = varyantAra(f.memoizedProps, new Set(), 0);
      if (url) return url;
    }
    throw new Hata('video_adresi_yok', 'videonun indirilebilir adresi bulunamadı (X arayüzü değişmiş olabilir)');
  }

  async function medya({ id }) {
    await gonderiBekle(id);
    const a = await bekle(() => makale(id), 'gönderi');
    const media = gorseller(a).map((i) => {
      const u = new URL(i.getAttribute('src'));
      u.searchParams.set('name', 'orig');
      return { type: 'photo', url: u.href };
    });
    for (const v of hepsi(a, 'video')) media.push({ type: 'video', url: videoAdresi(v) });
    if (!media.length) throw new Hata('medya_yok', 'gönderide indirilebilir medya yok');
    return { user: kalici(a).user, media };
  }

  // ================= Yazma =================
  const parcalar = {};

  const yanitKutusu = () => /Yanıtını gönder|Post your reply/i.test(ad(alanlar()[0]));
  // Yanıtlanan gönderi, yazı kutusunun üstündeki son karttır; alttaki kart ve iç içe kart alıntıdır.
  function gorunenHedef() {
    const kutu = alanlar()[0];
    const kart = hepsi(yazma(), 'article').filter((a) => !a.parentElement?.closest('article') && kutu.compareDocumentPosition(a) & 2).at(-1);
    const bag = hepsi(kart, 'a[href*="/status/"]').find((l) => l.closest('article') === kart && !l.closest('[role="group"]'));
    return bag?.getAttribute('href').match(/\/status\/(\d+)/)?.[1];
  }
  const adrestekiHedef = () => /[?&]in_reply_to=(\d+)/.exec(document.location?.search || '')?.[1];

  // Penceredeki kart ve adres onaylanan hedefle çelişmemeli; yanıtta en az biri hedefi göstermeli.
  function hedefDenetle(reply_id) {
    const gorulen = [gorunenHedef(), adrestekiHedef()].filter(Boolean);
    if (!reply_id) {
      if (yanitKutusu() || adrestekiHedef()) throw new Hata('hedef_uyusmuyor', 'pencere bir gönderiye yanıt yazıyor, onaylanan bağımsız gönderi; gönderilmedi');
      return;
    }
    if (!gorulen.length) throw new Hata('hedef_dogrulanamadi', 'yanıtlanan gönderi pencerede doğrulanamadı; gönderilmedi');
    if (gorulen.some((id) => id !== reply_id)) throw new Hata('hedef_uyusmuyor', 'penceredeki yanıt hedefi onaylanandan farklı; gönderilmedi');
  }

  async function ac({ reply_id }) {
    await bekle(yazma, 'yazma penceresi');
    await uyu(800);
    // X kapatılan pencerenin anketini sonraki açılışta geri getirir.
    if (alanlar().some((t) => t.value) || dosyaSayisi() || anketKutulari().length) {
      throw new Hata('dolu_taslak', 'yazma penceresinde yarım taslak var; önce onu gönderin ya da silin');
    }
    if (reply_id) {
      if (!yanitKutusu()) throw new Hata('sayfa_hatasi', 'yanıt penceresi açılmadı');
      await bekle(() => gorunenHedef() || adrestekiHedef(), 'yanıtlanan gönderi', 8000).catch(() => null);
    }
    hedefDenetle(reply_id);
    return { open: true };
  }

  function parca({ id, name, mime, index, data }) {
    const d = (parcalar[id] ??= { name, mime, veri: [] });
    d.veri[index] = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
    return { ok: true };
  }

  const ALT = /^\+?\s*ALT$|Açıklama ekle|Açıklamayı düzenle|Add description|Edit description|Alternatif metin/i;

  // `sira`: penceredeki kaçıncı medya; `toplam`: o an penceredeki medya sayısı.
  async function altYaz(sira, toplam, metin) {
    const altDugmeleri = () => hepsi(yazma(), 'a,button,[role="button"]').filter((b) => ALT.test(ad(b)));
    await bekle(() => altDugmeleri().length >= toplam, 'alt metin düğmesi', 8000);
    if (altDugmeleri().length !== toplam) throw new Hata('sayfa_hatasi', 'alt metin düğmeleri medya sayısıyla eşleşmiyor');
    altDugmeleri()[sira].click();
    const kutu = () => hepsi(document, '[role="dialog"] textarea').find((t) => /açıklama|description|alternatif/i.test(ad(t)));
    const k = await bekle(kutu, 'alt metin kutusu', 8000);
    degerYaz(k, metin);
    if (duzMetin(k.value) !== metin) throw new Hata('yazi_uyusmadi', 'alt metin kutusuna yazılan değer istenenle aynı değil');
    await tikla(() => k.closest('[role="dialog"]'), /^(Kaydet|Bitti|Tamam|Save|Done)$/, 'alt metni kaydetme düğmesi', 6000);
    await bekle(() => !kutu(), 'alt metin kaydı', 8000);
  }

  const HASSAS = { adult: /Çıplaklık|Yetişkin|Nudity|Adult/i, violence: /Şiddet|Violence/i, other: /Hassas|Diğer|Sensitive|Other/i };
  const BAYRAK = /İçerik uyarısı|Content warning/i;

  async function hassasIsaretle(turler) {
    if (!dugme(sonDiyalog(), BAYRAK)) await tikla(yazma, /^(Medyayı düzenle|Düzenle|Edit media|Edit)$/i, 'medya düzenleme düğmesi', 8000);
    await tikla(sonDiyalog, BAYRAK, '"İçerik uyarısı" sekmesi', 8000);
    for (const t of turler) {
      const kutu = () => hepsi(sonDiyalog(), '[role="checkbox"],input[type="checkbox"]').find((k) => HASSAS[t].test(ad(k) || ad(k.closest('label') || k.parentElement)));
      const k = await bekle(kutu, `içerik uyarısı kutusu (${t})`, 6000);
      if (!isaretli(k)) k.click();
      await bekle(() => isaretli(kutu()), `içerik uyarısı işareti (${t})`, 4000);
    }
    await tikla(sonDiyalog, /^(Kaydet|Bitti|Save|Done)$/, 'medya düzenlemeyi kaydetme düğmesi', 6000);
    await bekle(() => !dugme(sonDiyalog(), BAYRAK), 'medya düzenleyicinin kapanması', 8000);
  }

  const anketKutulari = () =>
    hepsi(yazma(), 'input').filter((i) => i.getAttribute('type') !== 'file').filter((i) => /^Choice\d$/.test(i.getAttribute('name') || '') || /^(Seçenek|Choice) ?\d|^\d\. ?seçenek/i.test(ad(i) || ad(i.closest('label'))));
  // "24 sa. içinde sona erecek": araç çubuğundaki pencere açan düğmelerin tersine aria-label'ı yoktur.
  const sureDugmesi = () => hepsi(yazma(), 'button[aria-haspopup="dialog"]').find((b) => b.getAttribute('aria-label') === null && /\d/.test(b.innerText));
  const surePenceresi = () => diyaloglar().find((d) => !d.querySelector('textarea') && d.querySelector('[role="listbox"]'));
  function anketDakikasi() {
    const s = satirlar(sureDugmesi()).at(-1) || '';
    const n = (desen) => Number(s.match(desen)?.[1] || 0);
    return n(/(\d+)\s*(?:gün|day|d\b)/i) * 1440 + n(/(\d+)\s*(?:sa|h)/i) * 60 + n(/(\d+)\s*(?:dk|dak|m)/i);
  }
  // X bitişi 15 dakikalık dilimlerle alır; bir günü aşan sürede etiket dakikayı yazmayabilir.
  function sureUyar({ days, hours, minutes }) {
    const istenen = days * 1440 + hours * 60 + minutes;
    const fark = anketDakikasi() - istenen;
    return fark <= 15 && fark >= (istenen >= 1440 ? -75 : -15);
  }

  async function anketSuresi(poll) {
    const dakika = poll.days * 1440 + poll.hours * 60 + poll.minutes;
    (await bekle(sureDugmesi, 'anket süresi düğmesi', 6000)).click();
    await bekle(surePenceresi, 'anket süresi penceresi', 6000);
    const DILIM = 15 * 60000;
    const simdi = Date.now();
    let bitis = Math.ceil((simdi + dakika * 60000) / DILIM) * DILIM;
    if (bitis > simdi + 7 * 86400000) bitis -= DILIM; // X'in üst sınırı 7 gün
    const t = new Date(bitis);
    await gunSec(surePenceresi, t.getFullYear(), t.getMonth() + 1, t.getDate());
    const saat = `${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`;
    const secenek = hepsi(surePenceresi(), '[role="option"]').find((e) => saatOku(e.innerText) === saat);
    if (!secenek || secenek.disabled) throw new Hata('gecersiz_tarih', 'anket bitiş saati seçilemiyor');
    secenek.click();
    await uyu(300);
    await tikla(surePenceresi, /^(Bitti|Done)$/, 'anket süresini onaylama düğmesi', 6000);
    await bekle(() => !surePenceresi(), 'anket süresi penceresinin kapanması', 8000);
    await bekle(() => sureUyar(poll), 'anket süresinin uygulanması', 6000);
  }

  async function anketYaz(poll) {
    const { options } = poll;
    await tikla(yazma, /^(Anket ekle|Add poll|Anket|Poll)$/i, 'anket düğmesi', 8000);
    await bekle(() => anketKutulari().length >= 2, 'anket kutuları', 8000);
    while (anketKutulari().length < options.length) {
      const once = anketKutulari().length;
      await tikla(yazma, /^(Seçenek ekle|Add (a )?choice|Add option)$/i, 'seçenek ekleme düğmesi', 6000);
      await bekle(() => anketKutulari().length > once, 'yeni seçenek kutusu', 6000);
    }
    anketKutulari().forEach((k, i) => degerYaz(k, options[i] ?? ''));
    // Yeni ankette 1 gün seçilidir; istenen süre buysa dokunulmaz.
    await bekle(sureDugmesi, 'anket süresi düğmesi', 6000);
    if (anketDakikasi() !== poll.days * 1440 + poll.hours * 60 + poll.minutes) await anketSuresi(poll);
    await uyu(400);
    anketDenetle(poll);
  }

  function anketDenetle(poll) {
    const yazili = anketKutulari().map((k) => k.value);
    if (JSON.stringify(yazili) !== JSON.stringify(poll?.options ?? []) || (poll && !sureUyar(poll))) throw new Hata('anket_uyusmuyor', 'penceredeki anket onaylanandan farklı; gönderilmedi');
  }

  const YANIT = {
    everyone: [/^(Herkes|Everyone)$/i, /Herkes|Everyone/i],
    following: [/Takip ettiğin|Accounts you follow|People you follow/i, /takip ettiğin|you follow/i],
    verified: [/Onaylanmış|Verified/i, /onaylanmış|verified/i],
    mentioned: [/bahset|andığın|mention/i, /bahset|andığın|mention/i],
  };
  const yanitDugmesi = () => dugmeler(yazma()).find((b) => /yanıtlayabilir|can reply/i.test(ad(b)));

  async function yanitKimi(kip) {
    (await bekle(yanitDugmesi, '"kim yanıtlayabilir" düğmesi', 8000)).click();
    const secenek = () => hepsi(document, '[role="menuitem"],[role="menuitemradio"],[role="option"]').find((m) => YANIT[kip][0].test(ad(m)));
    (await bekle(secenek, 'yanıt seçeneği', 6000)).click();
    await bekle(() => YANIT[kip][1].test(ad(yanitDugmesi())), 'yanıt seçiminin uygulanması', 6000);
  }

  async function yaz({ reply_id, posts, poll, reply_control, sensitive }) {
    hedefDenetle(reply_id);
    for (const [i, p] of posts.entries()) {
      if (i > 0) {
        await tikla(yazma, EKLE, 'zincire ekleme düğmesi');
        await bekle(() => alanlar().length > i, 'zincirde yeni kutu');
      }
      const alan = alanlar()[i];
      alan.focus();
      alan.click();
      degerYaz(alan, p.text);
      if (p.files?.length) {
        const once = dosyaSayisi();
        const veri = new DataTransfer();
        for (const id of p.files) {
          const d = parcalar[id];
          if (!d) throw new Hata('sayfa_hatasi', 'medya parçaları sayfada yok; yeniden hazırlayın');
          veri.items.add(new File(d.veri, d.name, { type: d.mime }));
          delete parcalar[id];
        }
        const giris = yazma().querySelector('input[type="file"]');
        if (!giris) throw new Hata('bulunamadi', 'dosya girişi bulunamadı');
        giris.files = veri.files;
        giris.dispatchEvent(new Event('change', { bubbles: true }));
        await bekle(() => dosyaSayisi() >= once + p.files.length, 'medya ekleme', 30000);
        for (const [j, metin] of (p.alt || []).entries()) {
          if (metin) await altYaz(once + j, once + p.files.length, metin);
        }
      }
      await uyu(500);
    }
    if (sensitive?.length) await hassasIsaretle(sensitive);
    if (poll) await anketYaz(poll);
    if (reply_control) await yanitKimi(reply_control);
    return { written: posts.length };
  }

  // "10:30", "2:30 PM", "02:30 ÖS" → "HH:MM"
  function saatOku(s) {
    const m = /(\d{1,2})[:.](\d{2})\s*(AM|PM|ÖÖ|ÖS)?/i.exec(s);
    if (!m) return null;
    const ek = { AM: 0, 'ÖÖ': 0, PM: 12, 'ÖS': 12 }[m[3]?.toUpperCase()];
    const saat = ek === undefined ? Number(m[1]) : (m[1] % 12) + ek;
    return `${String(saat).padStart(2, '0')}:${m[2]}`;
  }

  // Açık takvimde (`pencere`) günü seçer; zamanlama ve anket süresi aynı takvimi kullanır.
  async function gunSec(pencere, yil, ay, gun) {
    const TR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'][ay - 1];
    const EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][ay - 1];
    const ayBasligi = () => dugme(pencere(), new RegExp(`^(${TR}|${EN}) ${yil}$`));
    // Takvim ileri bir ayda açılabilir: önce en başa dönülür.
    for (let i = 0; i < 24 && !ayBasligi(); i++) {
      const geri = dugme(pencere(), /^(Önceki ay|Previous month)$/);
      if (!geri || geri.disabled || geri.getAttribute('aria-disabled') === 'true') break;
      geri.click();
      await uyu(300);
    }
    for (let i = 0; i < 24 && !ayBasligi(); i++) {
      dugme(pencere(), /^(Gelecek ay|Next month)$/)?.click();
      await uyu(300);
    }
    const gunDugmesi = dugmeler(pencere()).find((b) => ad(b).startsWith(`${gun} ${TR} ${yil}`) || ad(b).includes(`${EN} ${gun}, ${yil}`));
    if (!gunDugmesi || gunDugmesi.disabled) throw new Hata('gecersiz_tarih', 'bu tarih seçilemiyor');
    gunDugmesi.click();
    await uyu(300);
  }

  async function zamanla({ date, time }) {
    const [yil, ay, gun] = date.split('-').map(Number);
    await tikla(yazma, /^(Gönderiyi zamanla|Schedule post)$/, 'zamanla düğmesi');
    await bekle(secici, 'zamanlama penceresi');
    await gunSec(secici, yil, ay, gun);
    const saat = secici().querySelector('input');
    degerYaz(saat, time);
    saat.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    await uyu(500);
    const onay = dugme(secici(), /^(Planla|Confirm|Schedule)$/);
    if (!onay || onay.disabled) throw new Hata('gecersiz_tarih', 'saat kabul edilmedi');
    // X geçersiz saati sessizce eski değere döndürebilir; yanlış saate zamanlanmasın.
    const yazilan = secici().querySelector('input').value;
    if (saatOku(yazilan) !== time) throw new Hata('gecersiz_tarih', `X saati "${yazilan}" yaptı, ${time} isteniyordu; zamanlanmadı`);
    onay.click();
    await bekle(() => !secici(), 'zamanlama penceresinin kapanması', 8000);
    await bekle(() => dugme(yazma(), /^(Planla|Schedule)$/), 'zamanlamanın uygulanması', 8000);
    return { scheduled: `${date} ${time}` };
  }

  function hazir() {
    const d = yazma();
    if (!d) throw new Hata('sayfa_hatasi', 'yazma penceresi kapandı');
    const yeniden = dugmeler(d).find((b) => /^(Tekrar dene|Retry)/.test(ad(b)) && b.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }));
    if (yeniden) throw new Hata('medya_hatasi', 'X medyayı yükleyemedi');
    const ana = dugme(d, ANA);
    return { ready: !!ana && !ana.disabled && ana.getAttribute('aria-disabled') !== 'true' };
  }

  async function gonder({ reply_id, texts, files, scheduled, poll, reply_control }) {
    // Tıklamadan önce penceredeki içerik onaylananla birebir karşılaştırılır.
    const yazili = alanlar().map((a) => duzMetin(a.value));
    if (JSON.stringify(yazili) !== JSON.stringify(texts.map(duzMetin))) throw new Hata('metin_uyusmuyor', 'penceredeki metin onaylanandan farklı; gönderilmedi');
    if (dosyaSayisi() !== files) throw new Hata('medya_uyusmuyor', 'medya sayısı farklı; gönderilmedi');
    anketDenetle(poll);
    hedefDenetle(reply_id);
    if (reply_control && !YANIT[reply_control][1].test(ad(yanitDugmesi()))) throw new Hata('yanit_kipi_uyusmuyor', 'yanıt ayarı onaylanandan farklı; gönderilmedi');
    const ana = dugme(yazma(), ANA);
    if (!ana || ana.disabled) throw new Hata('sayfa_hatasi', 'gönder düğmesi hazır değil');
    if (!!scheduled !== /^(Planla|Schedule)$/.test(ad(ana))) throw new Hata('sayfa_hatasi', 'zamanlama durumu onaylanandan farklı; gönderilmedi');
    bas(ana);
    return sonrasi(async () => {
      // Yalnız medyalı gönderide kutu zaten boştur; medyanın da gitmiş olması aranır.
      await bekle(() => !yazma() || (alanlar().every((a) => !a.value) && !dosyaSayisi()), 'gönderim onayı', 45000);
      await uyu(1500);
      const bag = hepsi(document, 'a[href*="/status/"]').find((a) => /^(Görüntüle|View)$/.test(a.innerText.trim()));
      return { sent: true, scheduled, url: bag ? bag.href : null };
    });
  }

  // --- Zamanlanmış gönderiyi silme ---
  async function zamanliBul({ text }) {
    await bekle(() => zamanliHucreleri().length || BOS.test(govdeMetni()), 'zamanlanmış gönderiler', 20000);
    await uyu(800);
    const uyan = zamanliHucreleri().map(zamanliOku).filter((z) => z.text.includes(text));
    if (!uyan.length) throw new Hata('yok', 'bu metni içeren zamanlanmış gönderi yok');
    if (uyan.length > 1) throw new Hata('belirsiz_secim', `${uyan.length} zamanlanmış gönderi bu metni içeriyor; daha ayırt edici bir parça verin`);
    return uyan[0];
  }

  async function zamanliSil({ text, time }) {
    const ayni = (e) => {
      const z = zamanliOku(e);
      return z.text === text && z.time === time;
    };
    const hedef = () => zamanliHucreleri().filter(ayni);
    await bekle(() => hedef().length, 'zamanlanmış gönderi (önizlemeden sonra değişmiş olabilir)', 20000);
    await tikla(sonDiyalog, /^(Düzenle|Edit)$/, '"Düzenle" düğmesi', 8000);
    await uyu(600);
    const secili = () => hepsi(sonDiyalog(), '[role="checkbox"],input[type="checkbox"]').filter(isaretli);
    if (hedef().length !== 1) throw new Hata('belirsiz_secim', 'aynı metin ve tarihte birden çok gönderi var; silinmedi');
    if (secili().length) throw new Hata('sayfa_hatasi', 'listede önceden seçili öğe var; silinmedi');
    hedef()[0].click();
    await bekle(() => secili().length === 1, 'seçim işareti', 6000);
    let hucre = secili()[0];
    while (hucre && !ZAMANLI.test(hucre.innerText)) hucre = hucre.parentElement;
    if (!hucre || !ayni(hucre)) throw new Hata('sayfa_hatasi', 'seçilen öğe istenen gönderi değil; silinmedi');
    const once = new Set(kutular());
    await tikla(sonDiyalog, /^(Sil|Delete)$/, '"Sil" düğmesi', 6000);
    const onay = () => kutular().filter((k) => !once.has(k)).flatMap(dugmeler).find((b) => /^(Sil|Delete)$/.test(ad(b)));
    bas(await bekle(onay, 'silme onayı', 6000));
    return sonrasi(async () => {
      await bekle(() => !hedef().length, 'silme doğrulaması', 15000);
      return { deleted: true };
    });
  }

  // --- Kendi gönderisini silme ---
  async function kendiGonderisi(id, hesap) {
    await bekle(() => makale(id), 'gönderi', 20000);
    await uyu(800);
    const a = await bekle(() => makale(id), 'gönderi');
    const yazar = kalici(a).user;
    if (yazar.toLowerCase() !== hesap.toLowerCase()) throw new Hata('baskasinin_gonderisi', `gönderinin yazarı @${yazar}; bu işlem yalnız @${hesap} gönderilerinde yapılır`);
    return a;
  }

  async function gonderi({ id, account }) {
    const a = await kendiGonderisi(id, account);
    return {
      text: govde(a),
      date: tarih(a, kalici(a)),
      media: a.querySelector('video') ? 'video' : gorseller(a).length,
    };
  }

  const DAHA = 'button[aria-label="Daha fazla"],button[aria-label="More"]';

  async function sil({ id, text, account }) {
    const a = await kendiGonderisi(id, account);
    if (govde(a) !== text) throw new Hata('metin_uyusmuyor', 'gönderi metni önizlemedekinden farklı; silinmedi');
    const fazla = a.querySelector(DAHA);
    if (!fazla) throw new Hata('bulunamadi', 'gönderi menüsü bulunamadı; silinmedi');
    fazla.click();
    const SIL = /^(Sil|Delete)$/;
    const oge = await bekle(() => menuOgeleri().find((m) => SIL.test(m.innerText.trim())), 'menüde "Sil"', 6000);
    oge.click();
    const onayDugmesi = () => dugmeler(kutular().at(-1)).find((b) => b.getAttribute('role') !== 'menuitem' && SIL.test(ad(b)));
    const onay = await bekle(onayDugmesi, 'silme onayı', 6000);
    bas(onay);
    return sonrasi(async () => {
      await bekle(() => !onay.isConnected && !makale(id), 'silme doğrulaması', 15000);
      // X gönderiyi hemen kaldırıp sunucu reddederse geri getirebilir.
      await uyu(2500);
      if (makale(id)) throw new Hata('belirsiz', 'gönderi yeniden göründü');
      return { deleted: true };
    });
  }

  // --- Profil (yalnız bu dört alan) ---
  const PROFIL = {
    name: 'input[name="name"]',
    bio: 'textarea[name="description"]',
    location: 'input[name="location"]',
    website: 'input[name="url"]',
  };

  async function profilAlanlari() {
    const bul = () => Object.fromEntries(Object.entries(PROFIL).map(([k, s]) => [k, document.querySelector(s)]));
    // Ad boş olamaz; doluysa form sunucudan gelmiştir.
    await bekle(() => Object.values(bul()).every(Boolean) && bul().name.value, 'profil formu', 20000);
    await uyu(1000);
    return bul();
  }

  const degerler = (alan) => Object.fromEntries(Object.entries(alan).map(([k, e]) => [k, duzMetin(e.value)]));

  async function profilOku() {
    return degerler(await profilAlanlari());
  }

  async function profilYaz({ eski, yeni }) {
    const alan = await profilAlanlari();
    if (Object.entries(degerler(alan)).some(([k, v]) => eski[k] !== v)) throw new Hata('profil_degismis', 'profil önizlemeden sonra değişmiş; kaydedilmedi');
    for (const [k, v] of Object.entries(yeni)) {
      if (!PROFIL[k]) throw new Hata('gecersiz_alan', `${k} düzenlenemez`);
      degerYaz(alan[k], v);
    }
    await uyu(600);
    if (Object.entries(yeni).some(([k, v]) => duzMetin(alan[k].value) !== v)) throw new Hata('yazi_uyusmadi', 'alana yazılan değer istenenle aynı değil; kaydedilmedi');
    const kaydet = dugme(alan.name.closest('[role="dialog"]') || document, /^(Kaydet|Save)$/);
    if (!kaydet || kaydet.disabled || kaydet.getAttribute('aria-disabled') === 'true') throw new Hata('bulunamadi', 'Kaydet düğmesi hazır değil; kaydedilmedi');
    bas(kaydet);
    return sonrasi(async () => {
      await bekle(() => !document.querySelector(PROFIL.name), 'profil kaydı', 20000);
      await uyu(2000);
      return { saved: true };
    });
  }

  // ================= Tekil eylemler =================
  const menuOgeleri = () => hepsi(document, '[role="menu"] [role="menuitem"]');

  async function menuKapat() {
    (document.activeElement || document.body).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, bubbles: true }));
    await uyu(300);
  }

  // Menüden tek işlem. Açılışta yalnız tersi duruyorsa zaten yapılmıştır; tıklamadan sonra
  // menü yeniden açılıp tersinin göründüğü doğrulanır. `yap` ve `ters` etikete bakan işlevlerdir.
  async function menudenYap(menuDugmesi, { yap, ters, onay }, ne) {
    const ac = async () => {
      (await bekle(menuDugmesi, `${ne}: menü düğmesi`, 20000)).click();
      await bekle(() => menuOgeleri().length, `${ne}: menü`, 6000);
    };
    const oge = (uyar) => menuOgeleri().find((m) => uyar(ad(m)));
    await ac();
    await bekle(() => oge(yap) || oge(ters), `${ne}: menü öğesi`, 4000);
    if (!oge(yap)) {
      await menuKapat();
      return { done: true, already: true };
    }
    const once = new Set(kutular());
    bas(oge(yap));
    return sonrasi(async () => {
      if (onay) {
        // Onay penceresi her sürümde çıkmıyor; çıkarsa basılır, sonuç aşağıda doğrulanır.
        const dugmesi = () => kutular().filter((k) => !once.has(k)).flatMap(dugmeler).find((b) => onay.test(ad(b)));
        const d = await bekle(dugmesi, 'onay', 3000).catch(() => null);
        if (d) bas(d);
      }
      await uyu(1500);
      await ac();
      await bekle(() => oge(ters), `${ne}: doğrulama`, 6000);
      await menuKapat();
      return { done: true };
    });
  }

  const profilMenusu = () =>
    hepsi(document, 'main button[aria-label],main [role="button"][aria-label]').find(
      (b) => /^(Daha fazla|More|Kullanıcı eylemleri|User actions)$/i.test(ad(b)) && !b.closest('article,aside,nav'),
    );
  const gonderiMenusu = (id) => () => makale(id)?.querySelector(DAHA);

  function kisiEylemi(action, user) {
    const kim = new RegExp(`@${user}(?!\\w)`, 'i');
    const p = (desen) => (s) => kim.test(s) && desen.test(s);
    const sessize = p(/sessize al(?!ma)|(^|\s)mute\s/i);
    const sesiAc = p(/sesini aç|sessizden çıkar|sessize almayı kaldır|unmute/i);
    const engelle = p(/engelle(?!n)|(^|\s)block\s/i);
    const kaldir = p(/engeli(ni)? ?kaldır|unblock/i);
    return {
      mute: { yap: sessize, ters: sesiAc },
      unmute: { yap: sesiAc, ters: sessize },
      block: { yap: engelle, ters: kaldir, onay: /^(Engelle|Block)$/ },
      unblock: { yap: kaldir, ters: engelle, onay: /^(Engeli kaldır|Engelini kaldır|Unblock)$/ },
    }[action];
  }

  const gizle = (s) => /^(Yanıtı gizle|Hide reply)$/i.test(s);
  const goster = (s) => /gizlemeyi kaldır|yanıtı göster|unhide reply/i.test(s);
  const sabitle = (s) => /sabitle(?!mey|meden)|^pin to/i.test(s);
  const sabitiKaldir = (s) => /sabitlemeyi kaldır|sabitlemeden kaldır|profilden ayır|^unpin/i.test(s);
  const GONDERI_MENUSU = {
    hide_reply: { yap: gizle, ters: goster, onay: /^(Yanıtı gizle|Gizle|Hide reply|Hide)$/i },
    unhide_reply: { yap: goster, ters: gizle },
    pin: { yap: sabitle, ters: sabitiKaldir, onay: /^(Sabitle|Pin)$/ },
    unpin: { yap: sabitiKaldir, ters: sabitle, onay: /^(Kaldır|Sabitlemeyi kaldır|Unpin)$/ },
  };

  // Liste menüsünün etiketi kişiyi yazmayabilir; açık profil adresten ve başlıktaki @addan doğrulanır.
  const acikProfil = () => (document.location?.pathname || '').split('/')[1]?.toLowerCase();
  const profilBasligi = (user) =>
    hepsi(document, 'main span,main div').some((e) => !e.children.length && !e.closest('article,aside') && e.innerText.trim().toLowerCase() === `@${user.toLowerCase()}`);

  async function listeUyeligi({ action, user, list }) {
    const baska = () => new Hata('hedef_uyusmuyor', `açık profil @${user} değil; liste değiştirilmedi`);
    if (acikProfil() !== user.toLowerCase()) throw baska();
    await bekle(() => profilBasligi(user), `@${user} profil başlığı`, 20000);
    (await bekle(profilMenusu, 'profil menüsü', 20000)).click();
    const oge = () => menuOgeleri().find((m) => /(add|remove).*list|list.*(ekle|çıkar)/i.test(ad(m)));
    const listelere = await bekle(oge, '"Listelere ekle/çıkar"', 6000);
    const etiketteki = ad(listelere).match(/@(\w+)/)?.[1];
    if (etiketteki && etiketteki.toLowerCase() !== user.toLowerCase()) throw baska();
    listelere.click();
    const secenekler = () => hepsi(sonDiyalog(), '[role="checkbox"]');
    await bekle(() => secenekler().length, 'liste seçimi penceresi', 10000);
    // Seçim penceresi kendi adresini açar (/i/lists/add_member?user_id=NO): Kaydet'ten önce birebir aynısı aranır.
    const adresOku = () => document.location.pathname + (document.location.search || '');
    const adres = adresOku();
    if (acikProfil() !== user.toLowerCase() && !adres.startsWith('/i/lists')) throw baska();
    await uyu(600);
    const isim = (k) => (satirlar(k)[0] || k.getAttribute('aria-label') || '').toLocaleLowerCase('tr');
    const uyan = secenekler().filter((k) => isim(k) === list.toLocaleLowerCase('tr'));
    if (!uyan.length) throw new Hata('yok', `"${list}" adlı liste yok. Görünenler: ${secenekler().map((k) => satirlar(k)[0] || ad(k)).join(', ')}`);
    if (uyan.length > 1) throw new Hata('belirsiz_secim', `"${list}" adında birden çok liste var`);
    const istenen = action === 'list_add';
    if (isaretli(uyan[0]) === istenen) {
      dugme(sonDiyalog(), /^(Kapat|Close)$/)?.click();
      return { done: true, already: true, user, list };
    }
    uyan[0].click();
    await bekle(() => isaretli(uyan[0]) === istenen, 'liste işareti', 4000);
    const kaydet = await bekle(() => dugme(sonDiyalog(), /^(Kaydet|Save|Bitti|Done)$/), 'liste kaydetme düğmesi', 6000);
    if (adresOku() !== adres) throw baska();
    bas(kaydet);
    return sonrasi(async () => {
      await bekle(() => !secenekler().length, 'liste kaydı', 10000);
      return { done: true, user, list };
    });
  }

  const EYLEM = {
    like: { bos: /Beğen$|Like$/, dolu: /Beğenildi|Liked/ },
    repost: { bos: /Yeniden gönder$|Repost$/, dolu: /Yeniden gönderildi|Reposted/, koy: /^(Yeniden gönder|Repost)$/, al: /geri al|Undo/i },
    // Akışta "Yer işareti" / "Yer işaretini kaldır"; gönderi sayfasında "5 Yer işareti. Yer işareti ekle" / "... eklendi".
    bookmark: { bos: /^Yer işareti$|Yer işareti ekle$|(^|\. )Bookmark$/, dolu: /^(Yer işaretini kaldır|Remove Bookmark)$|Yer işareti eklendi$|(^|\. )Bookmarked$/ },
  };

  async function takip(action, user) {
    // "(?!\w)": @ali aranırken @alice'in düğmesine basılmasın.
    const kim = new RegExp(`@${user}(?!\\w)`, 'i');
    const bul = (desen) => () => dugmeler(document.querySelector('main')).find((b) => kim.test(ad(b)) && desen.test(ad(b)) && !b.closest('aside'));
    const takipEt = bul(/(^|\s)(takip et|follow)(\s|$)/i);
    const takipte = bul(TAKIPTE);
    // Korumalı hesapta takip, karşı taraf onaylayana dek istek olarak bekler.
    const istek = bul(/Beklemede|Pending/i);
    await bekle(() => takipEt() || takipte() || istek(), 'takip düğmesi');
    if (action === 'follow') {
      if (takipte() || istek()) return { done: true, already: true, istek_beklemede: !!istek() };
      bas(takipEt());
      await bekle(() => takipte() || istek(), 'takip onayı', 8000, 'belirsiz');
      if (istek()) return { done: true, istek_beklemede: true };
    } else {
      if (takipEt()) return { done: true, already: true };
      if (!takipte()) throw new Hata('istek_beklemede', 'takip isteği onay bekliyor; geri çekmek için X\'te elle iptal edin');
      takipte().click();
      bas(await bekle(() => dugme(document, /^(Takibi bırak|Unfollow)$/), 'takibi bırakma onayı', 6000));
      await bekle(takipEt, 'takibi bırakma', 8000, 'belirsiz');
    }
    return { done: true };
  }

  async function eylem(args) {
    const { action, id, user, account } = args;
    if (user) {
      if (action === 'follow' || action === 'unfollow') return takip(action, user);
      if (action === 'list_add' || action === 'list_remove') return listeUyeligi(args);
      const is = kisiEylemi(action, user);
      if (!is) throw new Hata('bilinmeyen_komut', action);
      return menudenYap(profilMenusu, is, action);
    }
    if (GONDERI_MENUSU[action]) {
      if (action === 'pin' || action === 'unpin') await kendiGonderisi(id, account);
      return menudenYap(gonderiMenusu(id), GONDERI_MENUSU[action], action);
    }
    const koy = !action.startsWith('un');
    const t = EYLEM[action.replace(/^un/, '')];
    if (!t) throw new Hata('bilinmeyen_komut', action);
    const bos = () => dugme(makale(id), t.bos);
    const dolu = () => dugme(makale(id), t.dolu);
    await bekle(() => bos() || dolu(), 'eylem düğmesi', 20000);
    if (koy === !!dolu()) return { done: true, already: true };
    bas(koy ? bos() : dolu());
    if (t.koy) {
      const desen = koy ? t.koy : t.al;
      bas(await bekle(() => dugmeler(document).find((b) => b.getAttribute('role') === 'menuitem' && desen.test(ad(b))), 'menü', 6000));
    }
    await bekle(koy ? dolu : bos, 'işlem onayı', 8000, 'belirsiz');
    return { done: true };
  }

  const islevler = { ac, parca, yaz, zamanla, hazir, gonder, oku, medya, eylem, gonderi, sil, zamanliBul, zamanliSil, profilOku, profilYaz };

  window.__xkopru = {
    async calistir(f, args) {
      sonAn = args.son ?? null;
      try {
        if (f !== 'parca') await hesapDenetle(args.account, f);
        const data = await islevler[f](args);
        // Yazma "oldu" görünse de X sınır uyarısı veriyorsa işlem geri alınmış olabilir.
        if (!OKUMA.includes(f) && engel()) throw new Hata('x_engeli', engel());
        return { ok: true, data };
      } catch (e) {
        const uyari = engel();
        if (uyari) return { ok: false, code: 'x_engeli', error: `X uyarı gösteriyor: ${uyari}` };
        return { ok: false, code: e.code || 'sayfa_hatasi', error: String(e.message || e) };
      }
    },
  };
})();
