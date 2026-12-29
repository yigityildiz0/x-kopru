// eklenti/sayfa.js birim testleri (sahte DOM). Çalıştır: node --test test/sayfa_test.mjs
// Sayfa kurguları X'in bilinen etiketlerini taklit eder; canlı x.com'u doğrulamaz.
import assert from 'node:assert/strict';
import test from 'node:test';
import { h, sayfa } from './sahte_dom.mjs';

const ETIKET = '2 yanıt, 5 yeniden gönderi, 1.234 beğenme, 3 yer işareti, 10000 görüntülenme';
const tweet = (user, id, metin, { etiket = ETIKET, ek = [] } = {}) =>
  h('article', {},
    h('a', { href: `/${user}` }, `@${user}`),
    h('a', { href: `/${user}/status/${id}` }, h('time', { datetime: '2026-12-01T10:00:00.000Z' }, '1 sa')),
    h('div', { lang: 'tr' }, metin),
    ...ek,
    h('div', { role: 'group', 'aria-label': etiket }));
const main = (...c) => h('main', {}, ...c);
const dugme = (ad, click, attrs = {}) => h('button', { 'aria-label': ad, on: { click }, ...attrs });
const veri = async (s, args, islev = 'oku') => {
  const r = await s.cagir(islev, args);
  assert.ok(r.ok, `${r.code}: ${r.error}`);
  return r.data;
};
const hata = async (s, args, kod, islev = 'oku') => {
  const r = await s.cagir(islev, args);
  assert.equal(r.ok, false, `hata bekleniyordu: ${JSON.stringify(r.data)}`);
  assert.equal(r.code, kod, r.error);
  return r.error;
};

test('gönderiler: sayısal istatistik, alt metin, kısaltma ve devam imleci', async () => {
  const uzun = 'a'.repeat(1500);
  let sira = 3;
  const sutun = main(
    tweet('bir', 1, uzun, { ek: [h('img', { src: 'https://pbs.twimg.com/media/x?format=jpg', alt: 'kedi' })] }),
    tweet('iki', 2, 'ikinci'),
    tweet('uc', 3, 'üçüncü', { etiket: '1 reply, 2 reposts, 1.2K likes, 1 bookmark, 3M views' }),
  );
  const s = sayfa(sutun, { kaydir: () => { if (sira < 5) sutun.append(tweet('x', ++sira, `no ${sira}`)); } });

  const ilk = await veri(s, { limit: 2 });
  assert.deepEqual(ilk.posts.map((p) => p.url), ['https://x.com/bir/status/1', 'https://x.com/iki/status/2']);
  assert.equal(ilk.next, '2');
  assert.deepEqual(ilk.posts[0].stats, { yanit: 2, yeniden: 5, begeni: 1234, yer_isareti: 3, goruntulenme: 10000 });
  assert.equal(ilk.posts[0].text.length, 480);
  assert.equal(ilk.posts[0].kisaltilmis, true);
  assert.deepEqual([ilk.posts[0].media, ilk.posts[0].alt], [1, ['kedi']]);
  assert.equal(ilk.posts[0].date, '2026-12-01T10:00:00.000Z');

  const devam = await veri(s, { limit: 10, after: '2', full: true });
  assert.deepEqual(devam.posts.map((p) => p.user), ['uc', 'x', 'x']);
  assert.equal(devam.next, null, 'sona gelindi');
  assert.deepEqual(devam.posts[0].stats, { yanit: 1, yeniden: 2, begeni: 1200, yer_isareti: 1, goruntulenme: 3000000 });
  assert.equal((await veri(s, { limit: 1, full: true })).posts[0].text.length, 1500);
  assert.equal(devam.uyari, undefined);
  await hata(s, { after: '999' }, 'imlec_yok');

  // Çizilmeyen pencerede liste uzamaz: yarım liste "son" diye sunulmaz.
  s.document.hidden = true;
  assert.match((await veri(s, { limit: 10 })).uyari, /öne getirsin/);
  assert.equal((await veri(s, { limit: 2 })).uyari, undefined, 'istenen sayı dolmuşken uyarı verildi');
  assert.match((await veri(s, { kind: 'zincir', id: '1', limit: 10 })).uyari, /öne getirsin/);
  assert.match(await hata(s, { after: '999' }, 'imlec_yok'), /öne getirsin/);
});

// Aşağıdaki kurgular 28.12.2026'da canlı x.com'da görülen yapıyı taklit eder; içerik uydurmadır.
// "time" yoktur, yazar adı dir="auto", etkileşim yoksa istatistik grubu hiç çizilmez.
const canli = (user, id, icerik, { etiket, dugmeler = [] } = {}) =>
  h('article', { role: 'none' },
    h('a', { href: `/${user}` }, h('div', { dir: 'auto' }, 'Uydurma Ad'), h('span', { role: 'button', 'aria-label': 'Onaylanmış hesap' })),
    h('a', { href: `/${user}/status/${id}` }, '3s'),
    ...icerik,
    etiket && h('div', { role: 'group', 'aria-label': etiket }),
    ...(etiket ? [] : [dugme('0 Yanıt. Yanıt'), dugme('0 yeniden gönderi. Yeniden gönder'), dugme('0 Beğeni. Beğen')]),
    ...dugmeler);

test('canlı yapı: kesin tarih, video grubu, sıfır etkileşim, çeviri ve bağlantı metni', async () => {
  const ID = String((BigInt(Date.UTC(2026, 11, 1, 10)) - 1288834974657n) << 22n);
  const no = (i) => String(BigInt(ID) + BigInt(i));
  const alinti = h('div', { role: 'link' }, h('article', {}, h('div', { dir: 'auto' }, 'Alıntılanan'), h('div', { lang: 'en', dir: 'auto' }, 'quoted'),
    h('div', { role: 'group', 'aria-label': 'Video' }, h('a', { href: '/kaynak/status/77' }, h('div', { dir: 'auto' }, 'Kaynak')))));
  const s = sayfa(main(
    canli('a', no(1), [
      h('button', {}, 'Orijinali göster'),
      h('div', { dir: 'auto' }, h('span', {}, 'çevrilmiş metin')),
      h('div', { role: 'group', 'aria-label': 'Video' }, h('a', { href: '/kaynak/status/78' }, h('div', { dir: 'auto' }, 'Kaynak'))),
    ], { etiket: '96 yanıt, 521 yeniden paylaşım, 5838 beğeni, 1529 yer işareti' }),
    canli('b', no(2), [h('div', { dir: 'auto' }, h('a', { href: 'https://t.co/x' }, 'ornek.com/sayfa'))]),
    canli('c', no(3), [h('div', { lang: 'tr', dir: 'auto' }, 'uzun', h('button', { lang: 'tr' }, 'Daha fazla göster')), alinti], { etiket: '1 yanıt, 25 görüntüleme' }),
  ));
  const { posts } = await veri(s, {});
  assert.deepEqual(posts.map((p) => p.user), ['a', 'b', 'c'], 'alıntılanan gönderi ayrı sayılmaz');
  assert.ok(posts.every((p) => p.date === '2026-12-01T10:00:00.000Z'));
  assert.deepEqual(posts.map((p) => p.stats), [
    { yanit: 96, yeniden: 521, begeni: 5838, yer_isareti: 1529, goruntulenme: null },
    { yanit: 0, yeniden: 0, begeni: 0, yer_isareti: 0, goruntulenme: null },
    { yanit: 1, yeniden: 0, begeni: 0, yer_isareti: 0, goruntulenme: 25 },
  ]);
  assert.equal(posts[0].text, 'çevrilmiş metin');
  assert.equal(posts[1].text, 'ornek.com/sayfa');
  assert.match(posts[2].text, /^uzun[^]*quoted$/);
  assert.equal(posts[2].kisaltilmis, true);

  const z = sayfa(main(canli('a', no(1), []), canli('b', no(2), []), h('h2', {}, 'Daha fazlasını keşfet'), canli('c', no(3), [])));
  assert.deepEqual((await veri(z, { kind: 'zincir', id: no(1) })).yanitlar.map((p) => p.user), ['b']);
});

test('canlı yapı: profil kartında açıklama, konum, site ve gönderi sayısı', async () => {
  const alan = (simge, ...c) => h('div', {}, h('svg', { 'data-icon': simge }), ...c);
  const s = sayfa(main(
    h('div', {}, h('h2', {}, 'Ali Veli'), h('div', {}, '1.249 gönderi')),
    h('div', {},
      h('h1', { dir: 'auto' }, 'Ali Veli'), h('span', { dir: 'ltr' }, '@ali'),
      h('div', { dir: 'auto' }, h('span', {}, 'açıklama metni'), h('a', { href: 'https://t.co/bio' }, 'aciklamadaki.com')),
      alan('icon-location-pin', h('div', {}, 'Ankara')), alan('icon-link', h('a', { href: 'https://t.co/site' }, 'site.com')),
      alan('icon-calendar', h('a', { href: '/ali/about' }, 'Ocak 2020 tarihinde katıldı')),
      h('a', { href: '/ali/following' }, '5 Takip ediliyor'), h('a', { href: '/ali/verified_followers' }, '7 Takipçi')),
    tweet('ali', 7, 'gönderi')));
  const { kart } = await veri(s, { kind: 'profil', user: 'ali' });
  assert.deepEqual([kart.bio, kart.location, kart.website, kart.post_count], ['açıklama metni\naciklamadaki.com', 'Ankara', 'site.com', 1249]);
});

test('canlı yapı: önerilen listeler ayıklanır, klasörler menüden, bildirim adresi satırdan', async () => {
  const satir = (no, ad, ...ek) => h('div', { role: 'link' }, h('a', { href: `/i/lists/${no}` }), h('div', {}, ad), h('div', {}, '3 üye'), ...ek);
  const oneri = satir(1, 'Öneri', dugme('Listeyi takip et'));
  const dolu = sayfa(main(oneri, h('span', {}, 'Listelerin'), satir(2, 'Fizyo')));
  assert.deepEqual((await veri(dolu, { kind: 'listeler' })).lists, [{ id: '2', url: 'https://x.com/i/lists/2', text: 'Fizyo | 3 üye' }]);
  const bos = sayfa(main(oneri, h('span', {}, 'Listelerin'), h('p', {}, 'Hiç Liste oluşturmadın veya takip etmedin.')));
  assert.equal((await veri(bos, { kind: 'listeler' })).bos, true);

  const klasorSayfasi = (...adlar) => {
    const s = sayfa(main(h('button', { role: 'tab', 'aria-haspopup': 'menu', on: { click: () => s.body.append(h('div', { role: 'menu' }, ...adlar.map((x) => h('div', { role: 'menuitemradio' }, x)), h('div', { role: 'menuitem' }, 'Klasör Oluştur'))) } }, 'Yer İşaretleri')),
      { escape: () => s.document.querySelector('[role="menu"]')?.remove() });
    return s;
  };
  const k = klasorSayfasi('Tüm Yer İşaretleri', 'Makaleler');
  assert.deepEqual((await veri(k, { kind: 'klasorler' })).folders.map((x) => x.text), ['Makaleler']);
  assert.equal(k.document.querySelector('[role="menu"]'), null, 'menü açık bırakıldı');
  assert.equal((await veri(klasorSayfasi('Tüm Yer İşaretleri'), { kind: 'klasorler' })).bos, true);

  const b = sayfa(main(h('div', { role: 'link' }, h('a', { href: '/biri/status/5' }), h('article', {}, h('div', { dir: 'auto' }, 'Biri adlı kullanıcının en son gönderisi')))));
  assert.equal((await veri(b, { kind: 'bildirimler' })).notifications[0].url, 'https://x.com/biri/status/5');
});

test('canlı yapı: gönderi sayfasında yer işareti ve menüde "Profilden ayır"', async () => {
  const yer = dugme('5 Yer işareti. Yer işareti ekle', (el) => el.setAttribute('aria-label', '6 Yer işareti. Yer işareti eklendi'));
  const s = sayfa(main(canli('a', 5, [], { dugmeler: [yer] })));
  assert.deepEqual(await veri(s, { action: 'bookmark', id: '5' }, 'eylem'), { done: true });
  assert.equal((await veri(s, { action: 'bookmark', id: '5' }, 'eylem')).already, true);
  assert.equal(yer.tiklandi, 1);

  let sabit = true;
  const m = menuSayfasi((ac) => [tweet('deneme_x', 5, 'x', { ek: [dugme('Daha fazla', ac)] })], () => ['Sil', sabit ? 'Profilden ayır' : 'Profiline sabitle', "Öne Çıkanlar'a ekle/kaldır"], { tikla: () => { sabit = !sabit; } });
  await veri(m.s, { action: 'unpin', id: '5' }, 'eylem');
  assert.deepEqual(m.tiklanan, ['Profilden ayır']);
});

test('sıfır sonuç: yalnız X "boş" diyorsa kabul edilir', async () => {
  const bos = await veri(sayfa(main(h('span', {}, '"zzz" için sonuç yok'))), {});
  assert.deepEqual([bos.count, bos.bos], [0, true]);
  await hata(sayfa(main(h('div', {}, 'bambaşka bir sayfa'))), {}, 'bulunamadi');
  await hata(sayfa(main(h('div', {}, 'Bu hesap mevcut değil'))), {}, 'yok');
  // Canlıdaki güncel Türkçe metinler.
  assert.equal((await veri(sayfa(main(h('span', {}, '"zzz" için sonuç bulunamadı'))), {})).bos, true);
  await hata(sayfa(main(h('div', {}, 'Böyle bir hesap yok'))), { kind: 'profil', user: 'yok' }, 'yok');
  await hata(sayfa(main(h('div', {}, 'Hmm... böyle bir sayfa yok.'))), { kind: 'zincir', id: '9' }, 'yok');
  await hata(sayfa(main(h('div', {}, 'Something went wrong. Try reloading.'))), {}, 'sayfa_hatasi');
  await hata(sayfa(main()), { kind: 'olmayan' }, 'bilinmeyen_komut');
});

test('uyarı kutusu X engelidir; gönderi metni değildir', async () => {
  const s = sayfa(main(tweet('a', 1, 'API rate limit konusunda yazı')));
  assert.equal((await veri(s, {})).count, 1);
  const engelli = sayfa([main(), h('div', { role: 'alert' }, 'Rate limit exceeded')]);
  await hata(engelli, {}, 'x_engeli');
  await hata(sayfa(main(), { yol: '/account/access' }), {}, 'x_engeli');

  // Yazma "oldu" görünse bile uyarı çıktıysa başarı bildirilmez.
  let y;
  const takipEt = dugme('Follow @ali', (el) => {
    el.setAttribute('aria-label', 'Unfollow @ali');
    y.body.append(h('div', { role: 'alert' }, 'You have reached your daily limit'));
  });
  y = sayfa(main(takipEt));
  await hata(y, { action: 'follow', user: 'ali' }, 'x_engeli', 'eylem');
});

test('zincir: üst gönderiler, odak, yanıtlar; "Daha fazla keşfet" alınmaz', async () => {
  const s = sayfa(main(
    tweet('kok', 1, 'kök'),
    tweet('a', 2, 'b'.repeat(1300)),
    tweet('c', 3, 'yanıt bir'),
    tweet('d', 4, 'yanıt iki'),
    h('h2', {}, 'Daha fazla keşfet'),
    tweet('e', 5, 'ilgisiz'),
  ));
  const z = await veri(s, { kind: 'zincir', id: '2', limit: 10 });
  assert.deepEqual(z.ust.map((p) => p.user), ['kok']);
  assert.equal(z.post.text.length, 1300, 'odak gönderi kısaltılmaz');
  assert.deepEqual(z.yanitlar.map((p) => p.user), ['c', 'd']);
  assert.equal(z.next, null);
  const bir = await veri(s, { kind: 'zincir', id: '2', limit: 1 });
  assert.deepEqual([bir.count, bir.next], [1, '3']);
  const sonraki = await veri(s, { kind: 'zincir', id: '2', limit: 5, after: '3' });
  assert.deepEqual(sonraki.yanitlar.map((p) => p.user), ['d']);
  await hata(sayfa(main(h('div', {}, 'This Post is unavailable'))), { kind: 'zincir', id: '9' }, 'yok');
  await hata(sayfa(main(tweet('a', 1, 'x'))), { kind: 'zincir', id: '9' }, 'bulunamadi');
  const silikUst = sayfa(main(h('div', {}, 'This Post is unavailable'), tweet('a', 2, 'odak')));
  assert.equal((await veri(silikUst, { kind: 'zincir', id: '2' })).post.text, 'odak');
});

test('profil: kart alanları ve gönderiler; olmayan hesap', async () => {
  const bas = h('div', {},
    h('div', {}, 'Ali Veli'),
    h('div', {}, '@ali'),
    h('button', { 'aria-label': 'Takibi bırak @ali' }, 'Takip ediliyor'),
    h('span', {}, 'Seni takip ediyor'),
    h('div', { lang: 'tr' }, 'biyografi metni'),
    h('a', { href: 'https://t.co/abc' }, 'ornek.com'),
    h('div', {}, 'Ocak 2020 tarihinde katıldı'),
    h('a', { href: '/ali/following' }, h('span', {}, '321 Takip edilen')),
    h('a', { href: '/ali/verified_followers' }, h('span', {}, '12,5 B Takipçi')));
  const s = sayfa(main(bas, tweet('ali', 7, 'gönderi')));
  const p = await veri(s, { kind: 'profil', user: 'Ali', limit: 5 });
  assert.equal(p.kart_hatasi, undefined);
  const { baslik, ...kart } = p.kart;
  assert.deepEqual(kart, {
    user: 'Ali', name: 'Ali Veli', bio: 'biyografi metni', followers: 12500, following: 321,
    post_count: null, location: null, website: 'ornek.com', joined: 'Ocak 2020 tarihinde katıldı',
    follows_you: true, i_follow: true,
  });
  assert.match(baslik, /@ali/);
  assert.equal(p.posts.length, 1);

  const jsonlu = sayfa(main(
    h('script', { type: 'application/ld+json' }, JSON.stringify({ dateCreated: '2020', mainEntity: { additionalName: 'ali', givenName: 'JSON Ad', description: 'json bio', interactionStatistic: [{ name: 'Tweets', userInteractionCount: 42 }] } })),
    bas, tweet('ali', 7, 'gönderi')));
  const j = (await veri(jsonlu, { kind: 'profil', user: 'ali' })).kart;
  assert.deepEqual([j.name, j.bio, j.post_count], ['JSON Ad', 'json bio', 42]);

  await hata(sayfa(main(h('div', {}, 'This account doesn’t exist'))), { kind: 'profil', user: 'yok' }, 'yok');
  const kartsiz = await veri(sayfa(main(tweet('ali', 7, 'g'))), { kind: 'profil', user: 'ali' });
  assert.match(kartsiz.kart_hatasi, /profil başlığı/, 'kart okunamadıysa söylenir');
  assert.equal(kartsiz.posts.length, 1);
});

test('kullanıcı listesi: takip düğmesinden hücre; kenar sütunu sayılmaz', async () => {
  const hucre = (u, ad, dugmeAdi, ek = []) =>
    h('div', { role: 'listitem' },
      h('div', {}, h('a', { href: `/${u}` }, ad), h('a', { href: `/${u}` }, `@${u}`), h('button', { 'aria-label': `${dugmeAdi} @${u}` }, dugmeAdi)),
      ...ek);
  const s = sayfa(main(
    h('section', {}, hucre('ayse', 'Ayşe', 'Takip et', [h('div', {}, 'fizyoterapist')]), hucre('can', 'Can', 'Following', [h('span', {}, 'Follows you')])),
    h('aside', {}, hucre('oneri', 'Öneri', 'Follow')),
  ));
  const r = await veri(s, { kind: 'kullanicilar', url: 'https://x.com/a/followers' });
  assert.deepEqual(r.users.map((u) => [u.user, u.name, u.i_follow, u.follows_you]), [['ayse', 'Ayşe', false, false], ['can', 'Can', true, true]]);
  assert.match(r.users[0].text, /fizyoterapist/);
  assert.match(r.not, /eksik/);
  await hata(sayfa(main()), { kind: 'kullanicilar' }, 'bulunamadi');
});

test('liste, klasör, gündem, bildirim ve zamanlanmış okuma', async () => {
  const listeler = sayfa(main(h('a', { href: '/i/lists/11' }, h('span', {}, 'Fizyo'), h('span', {}, '3 üye')), h('a', { href: '/i/lists/create' }, 'yeni')));
  assert.deepEqual((await veri(listeler, { kind: 'listeler' })).lists, [{ id: '11', url: 'https://x.com/i/lists/11', text: 'Fizyo | 3 üye' }]);
  const klasor = sayfa(main(h('a', { href: '/i/bookmarks/22' }, 'Makaleler')));
  assert.equal((await veri(klasor, { kind: 'klasorler' })).folders[0].id, '22');

  const gundem = sayfa(main(
    h('div', { role: 'link' }, h('span', {}, '1 · Gündemde'), h('span', {}, '#Deneme'), h('span', {}, '1.234 gönderi')),
    h('div', { role: 'link' }, 'tek satır'),
    h('aside', {}, h('div', { role: 'link' }, h('span', {}, '2 · Gündemde'), h('span', {}, 'kenar')))));
  assert.deepEqual((await veri(gundem, { kind: 'gundem' })).trends, ['1 · Gündemde | #Deneme | 1.234 gönderi']);

  const bildirim = sayfa(main(
    h('article', {}, h('span', {}, 'Ali gönderini beğendi'), h('a', { href: '/deneme_x/status/5' }, 'gör')),
    tweet('b', 6, '@deneme_x selam')));
  const b = (await veri(bildirim, { kind: 'bildirimler' })).notifications;
  assert.deepEqual(b.map((x) => x.tur), ['bildirim', 'gonderi']);
  assert.equal(b[0].url, 'https://x.com/deneme_x/status/5');

  const zamanli = sayfa(h('div', { role: 'dialog' }, h('div', { role: 'button' }, h('span', {}, '5 Ocak 2027 10:30 tarihinde gönderilecek'), h('span', {}, 'yılın ilk yazısı'))));
  assert.deepEqual((await veri(zamanli, { kind: 'zamanlanmis' })).scheduled, [{ time: '5 Ocak 2027 10:30 tarihinde gönderilecek', text: 'yılın ilk yazısı' }]);
  const yok = sayfa(h('div', { role: 'dialog' }, 'Zamanlanmış gönderin yok'));
  assert.equal((await veri(yok, { kind: 'zamanlanmis' })).bos, true);
});

test('uzun makale: markdown ve devam imleci', async () => {
  const s = sayfa(main(h('article', {},
    h('h1', {}, 'Başlık'),
    h('div', { 'data-block': 'true' }, 'paragraf'),
    h('ul', {}, h('li', { 'data-block': 'true' }, 'madde')),
    h('blockquote', {}, h('p', {}, 'alıntı')),
    h('div', { 'data-block': 'true' }, 'z'.repeat(25000)),
    h('div', { role: 'group' }, h('p', {}, 'düğme çubuğu')))));
  const m = await veri(s, { kind: 'makale' });
  assert.ok(m.text.startsWith('# Başlık\n\nparagraf\n\n- madde\n\n> alıntı\n\n'), m.text.slice(0, 60));
  assert.ok(!m.text.includes('düğme'));
  assert.equal(m.baslik, 'Deneme başlığı');
  assert.equal(m.next, '4000');
  assert.ok(m.kisaltilmis);
  const d = await veri(s, { kind: 'makale', after: m.next, full: true });
  assert.equal(d.next, '24000');
  const e = await veri(s, { kind: 'makale', after: d.next });
  assert.equal(e.next, null);
  assert.equal(e.kisaltilmis, undefined);
  assert.equal(m.text.length + d.text.length + e.text.length, m.uzunluk);
  await hata(sayfa(main(h('p', {}, 'tek'))), { kind: 'makale' }, 'bulunamadi');
});

test('DM: kutu, konuşma ve PIN', async () => {
  const kutu = sayfa(main(h('a', { href: '/messages/11-22' }, h('span', {}, 'Ayşe'), h('span', {}, 'görüşürüz')), h('a', { href: '/messages/compose' }, 'yeni')));
  assert.deepEqual((await veri(kutu, { kind: 'dm_kutusu' })).conversations, [{ id: '11-22', url: 'https://x.com/messages/11-22', text: 'Ayşe | görüşürüz' }]);
  const konusma = sayfa(main(
    h('div', { role: 'listitem' }, h('a', { href: '/messages/11-22' }, 'kutu öğesi')),
    h('div', { role: 'listitem' }, 'ilk'),
    h('div', { role: 'row' }, h('div', { 'data-testid': 'messageEntry' }, 'ikinci')),
    h('div', { role: 'listitem' }, 'üçüncü')));
  assert.deepEqual((await veri(konusma, { kind: 'dm', limit: 2 })).messages, ['ikinci', 'üçüncü']);
  for (const kind of ['dm', 'dm_kutusu']) {
    await hata(sayfa(main(h('div', {}, 'Enter your passcode'))), { kind }, 'pin_gerekli');
  }
  await hata(sayfa(main()), { kind: 'dm' }, 'bulunamadi');
  // Canlıda PIN sayfasının metni okunamıyor; adresinden tanınır.
  for (const kind of ['dm', 'dm_kutusu']) await hata(sayfa(main(), { yol: '/i/chat/pin/recovery' }), { kind }, 'pin_gerekli');
  await hata(sayfa(main(h('div', {}, 'pinned'))), { kind: 'dm_kutusu' }, 'bulunamadi');
});

test('medya adresleri: özgün görsel, bileşen verisinden video', async () => {
  const video = h('video', { src: 'blob:https://x.com/abc' });
  video.__reactFiber$x = { memoizedProps: {}, return: { memoizedProps: { oynatici: { video_info: { variants: [
    { content_type: 'application/x-mpegURL', url: 'https://video.twimg.com/a.m3u8' },
    { content_type: 'video/mp4', bitrate: 1, url: 'https://video.twimg.com/dusuk.mp4' },
    { content_type: 'video/mp4', bitrate: 9, url: 'https://video.twimg.com/yuksek.mp4' },
  ] } } } } };
  const s = sayfa(main(tweet('m', 8, 'medyalı', { ek: [h('img', { src: 'https://pbs.twimg.com/media/x?format=jpg&name=small' }), video] })));
  assert.deepEqual(await veri(s, { id: '8', account: '' }, 'medya'), {
    user: 'm',
    media: [
      { type: 'photo', url: 'https://pbs.twimg.com/media/x?format=jpg&name=orig' },
      { type: 'video', url: 'https://video.twimg.com/yuksek.mp4' },
    ],
  });
  // Canlı yapı: <video> React dışında, veri üst öğenin bileşeninde ve adres progressiveSrc'de.
  const kap = h('div', {}, h('div', {}, h('video', { src: 'blob:https://x.com/abc' })));
  kap.__reactFiber$y = { memoizedProps: {}, return: { memoizedProps: { src: 'https://video.twimg.com/a.m3u8', progressiveSrc: 'https://video.twimg.com/b.mp4' } } };
  const canliVideo = await veri(sayfa(main(tweet('m', 8, 'v', { ek: [kap] }))), { id: '8' }, 'medya');
  assert.deepEqual(canliVideo.media, [{ type: 'video', url: 'https://video.twimg.com/b.mp4' }]);
  await hata(sayfa(main(tweet('m', 8, 'düz'))), { id: '8' }, 'medya_yok', 'medya');
  await hata(sayfa(main(tweet('m', 8, 'v', { ek: [h('video', { src: 'blob:x' })] }))), { id: '8' }, 'video_adresi_yok', 'medya');
});

// --- Yazma penceresi ---
function yazmaPenceresi() {
  const durum = { alt: [], hassas: [], gonderildi: 0 };
  const metin = h('textarea', { 'aria-label': 'Gönderi metni' });
  const dosyalar = h('div', {});
  const ek = h('div', {});
  const giris = h('input', {
    type: 'file',
    on: {
      change: (el) => {
        for (const f of el.files) {
          const sira = dosyalar.children.length;
          dosyalar.append(h('div', {}, dugme(`${f.name} adlı dosyayı kaldır`), dugme('Açıklama ekle', () => altPenceresi(sira)), dugme('Medyayı düzenle', duzenleyici)));
        }
      },
    },
  });
  const altPenceresi = (sira) => {
    const kutu = h('textarea', { 'aria-label': 'Açıklama' });
    const d = h('div', { role: 'dialog' }, kutu, dugme('Kaydet', () => { durum.alt[sira] = kutu.value; d.remove(); }));
    body().append(d);
  };
  const duzenleyici = () => {
    const kutu = (etiket) => h('div', { role: 'checkbox', 'aria-label': etiket, 'aria-checked': 'false', on: { click: (el) => el.setAttribute('aria-checked', 'true') } });
    const kutular = h('div', {});
    const d = h('div', { role: 'dialog' },
      dugme('İçerik uyarısı', () => kutular.append(kutu('Çıplaklık'), kutu('Şiddet'), kutu('Hassas'))),
      kutular,
      dugme('Kaydet', () => { durum.hassas = kutular.children.filter((k) => k.getAttribute('aria-checked') === 'true').map((k) => k.getAttribute('aria-label')); d.remove(); }));
    body().append(d);
  };
  const anket = () => {
    const secenek = (n) => h('div', {}, h('input', { type: 'file', 'aria-label': `${n}. seçeneğe resim ekle` }), h('input', { type: 'text', 'aria-label': `Seçenek ${n}` }));
    const kutular = h('div', {}, secenek(1), secenek(2));
    ek.append(kutular, dugme('Seçenek ekle', () => kutular.append(secenek(kutular.children.length + 1))), sure);
  };
  // Süre: bitiş günü ve 15 dakikalık saat seçilen takvim penceresi. Sahte saat 1 Ocak 1970'te başlar.
  const sure = h('button', { 'aria-haspopup': 'dialog', on: { click: () => sureSec() } }, h('span', {}, '24 sa. içinde sona erecek'));
  const sureSec = () => {
    let gun = 2;
    let saat = '0:00';
    const gunler = Array.from({ length: 12 }, (_, i) => dugme(`${i + 1} Ocak 1970 Perşembe`, () => { gun = i + 1; }));
    const saatler = Array.from({ length: 96 }, (_, i) => `${Math.floor(i / 4)}:${String((i % 4) * 15).padStart(2, '0')}`);
    // Takvim ileri bir ayda açılabilir.
    const ay = dugme('Şubat 1970');
    const d = h('div', { role: 'dialog' }, dugme('Önceki ay', (el) => { ay.setAttribute('aria-label', 'Ocak 1970'); el.setAttribute('aria-disabled', 'true'); }), ay, ...gunler,
      h('div', { role: 'listbox' }, ...saatler.map((x) => h('button', { role: 'option', on: { click: () => { saat = x; } } }, x))),
      dugme('Bitti', () => {
        const [sa, dk] = saat.split(':').map(Number);
        durum.bitis = new Date(1970, 0, gun, sa, dk).getTime();
        const top = Math.floor(durum.bitis / 60000);
        const [g, s2, m] = [Math.floor(top / 1440), Math.floor(top / 60) % 24, top % 60];
        const parca = [g && `${g} gün`, s2 && `${s2} sa.`, !(g && s2) && m && `${m} dk.`].filter(Boolean).join(' ');
        sure.childNodes = [`${parca} içinde sona erecek`];
        // Kapanış canlandırması gizli pencerede bitmez; öğe data-closed ile kalır.
        d.setAttribute('data-closed', '');
      }));
    body().append(d);
  };
  const yanit = h('button', { on: { click: () => body().append(h('div', { role: 'menu' }, ...['Herkes', 'Takip ettiğin hesaplar', 'Onaylanmış hesaplar'].map((s) =>
    h('div', { role: 'menuitem', on: { click: (el) => { yanit.childNodes = [`${s} yanıtlayabilir`]; el.closest('[role="menu"]').remove(); } } }, s)))) } }, 'Herkes yanıtlayabilir');
  const pencere = h('div', { role: 'dialog' }, metin, giris, dosyalar, ek, yanit, dugme('Anket ekle', anket),
    dugme('Gönderi', () => { durum.gonderildi++; pencere.remove(); }));
  const s = sayfa(pencere, { yol: '/compose/post' });
  const body = () => s.body;
  return { s, durum, metin };
}

test('yazma: alt metin, hassas içerik, anket, yanıt ayarı ve gönderim denetimi', async () => {
  const { s, durum, metin } = yazmaPenceresi();
  await veri(s, { id: 'd0_0', name: 'a.png', mime: 'image/png', index: 0, data: btoa('x') }, 'parca');
  await veri(s, { posts: [{ text: 'merhaba', files: ['d0_0'], alt: ['bir kedi'] }], sensitive: ['adult', 'other'], reply_control: 'following' }, 'yaz');
  assert.equal(metin.value, 'merhaba');
  assert.deepEqual(durum.alt, ['bir kedi']);
  assert.deepEqual(durum.hassas, ['Çıplaklık', 'Hassas']);
  const beklenen = { texts: ['merhaba'], files: 1, scheduled: false, reply_control: 'following' };
  await hata(s, { ...beklenen, texts: ['başka'] }, 'metin_uyusmuyor', 'gonder');
  await hata(s, { ...beklenen, reply_control: 'verified' }, 'yanit_kipi_uyusmuyor', 'gonder');
  await hata(s, { ...beklenen, poll: { options: ['a', 'b'], days: 1, hours: 0, minutes: 0 } }, 'anket_uyusmuyor', 'gonder');
  assert.equal(durum.gonderildi, 0);
  assert.equal((await veri(s, beklenen, 'gonder')).sent, true);
  assert.equal(durum.gonderildi, 1);
});

test('yazma: anket kurulur ve gönderimden önce karşılaştırılır', async () => {
  const { s, durum } = yazmaPenceresi();
  const poll = { options: ['bir', 'iki', 'üç'], days: 2, hours: 3, minutes: 0 };
  await veri(s, { posts: [{ text: 'hangisi' }], poll }, 'yaz');
  const beklenen = { texts: ['hangisi'], files: 0, scheduled: false, poll };
  await hata(s, { ...beklenen, poll: { ...poll, days: 1 } }, 'anket_uyusmuyor', 'gonder');
  await hata(s, { ...beklenen, poll: null }, 'anket_uyusmuyor', 'gonder');
  const istenen = (2 * 24 + 3) * 3600000;
  assert.ok(durum.bitis >= istenen && durum.bitis <= istenen + 15 * 60000, `bitiş: ${durum.bitis}`);
  assert.equal((await veri(s, beklenen, 'gonder')).sent, true);
  assert.equal(durum.gonderildi, 1);

  const gunluk = yazmaPenceresi();
  await veri(gunluk.s, { posts: [{ text: 'hangisi' }], poll: { options: ['a', 'b'], days: 1, hours: 0, minutes: 0 } }, 'yaz');
  assert.equal(gunluk.durum.bitis, undefined, 'bir gün zaten seçilidir, süreye dokunulmaz');
  await hata(gunluk.s, {}, 'dolu_taslak', 'ac');
  const enUzun = yazmaPenceresi();
  await veri(enUzun.s, { posts: [{ text: 'hangisi' }], poll: { options: ['a', 'b'], days: 7, hours: 0, minutes: 0 } }, 'yaz');
  assert.ok(enUzun.durum.bitis <= 7 * 86400000 + 60000, 'yedi gün aşılmaz');
});

test('yazma: istenen denetim sayfada yoksa açık hata, gönderilmez', async () => {
  const sade = () => sayfa(h('div', { role: 'dialog' }, h('textarea', {}), h('input', { type: 'file' })));
  const post = { posts: [{ text: 'x' }] };
  assert.match(await hata(sade(), { ...post, poll: { options: ['a', 'b'] } }, 'bulunamadi', 'yaz'), /anket düğmesi/);
  assert.match(await hata(sade(), { ...post, reply_control: 'verified' }, 'bulunamadi', 'yaz'), /yanıtlayabilir/);
  assert.match(await hata(sade(), { ...post, sensitive: ['adult'] }, 'bulunamadi', 'yaz'), /medya düzenleme/);
});

// `ust`: yazı kutusunun üstündeki, `alt`: altındaki kartlar.
function yanitPenceresi({ ust = [], alt = [], arama = '', etiket = 'Yanıtını gönder' } = {}) {
  const gonder = dugme('Yanıtla', () => pencere.remove());
  const pencere = h('div', { role: 'dialog' }, ...ust, h('textarea', { 'aria-label': etiket }), ...alt, gonder);
  const s = sayfa([main(tweet('akis', 99, 'arkadaki akış')), pencere], { yol: '/intent/post', arama });
  return { s, gonder };
}

test('yanıt: penceredeki hedef onaylanan gönderi değilse yazılmaz, gönderilmez', async () => {
  const arama = '?in_reply_to=5';
  const linksiz = h('article', {}, h('div', { lang: 'tr' }, 'üst gönderi'), h('article', {}, h('a', { href: '/c/status/7' }, 'alıntı')),
    h('div', { role: 'group' }, h('a', { href: '/kaynak/status/8' }, 'video kaynağı')));
  const post = { posts: [{ text: 'yanıt' }] };
  const son = { texts: ['yanıt'], files: 0, scheduled: false };
  // Kart ya da adres hedefi gösterir; yanıtın altındaki alıntı kartı hedef sayılmaz.
  for (const kurgu of [
    { ust: [tweet('a', 4, 'önceki'), tweet('b', 5, 'hedef')], alt: [tweet('c', 6, 'alıntı')], arama },
    { ust: [tweet('b', 5, 'hedef')] },
    { ust: [linksiz], arama },
  ]) {
    const { s, gonder } = yanitPenceresi(kurgu);
    await veri(s, { reply_id: '5' }, 'ac');
    await veri(s, { reply_id: '5', ...post }, 'yaz');
    assert.equal((await veri(s, { reply_id: '5', ...son }, 'gonder')).sent, true);
    assert.equal(gonder.tiklandi, 1);
  }
  for (const [kurgu, kod] of [
    [{ ust: [tweet('x', 6, 'başka')], arama }, 'hedef_uyusmuyor'],
    [{ ust: [tweet('b', 5, 'hedef')], arama: '?in_reply_to=6' }, 'hedef_uyusmuyor'],
    [{ ust: [linksiz] }, 'hedef_dogrulanamadi'],
    [{}, 'hedef_dogrulanamadi'],
  ]) {
    const { s, gonder } = yanitPenceresi(kurgu);
    await hata(s, { reply_id: '5' }, kod, 'ac');
    await hata(s, { reply_id: '5', ...post }, kod, 'yaz');
    s.document.querySelector('textarea').value = 'yanıt';
    await hata(s, { reply_id: '5', ...son }, kod, 'gonder');
    assert.equal(gonder.tiklandi, 0);
  }
  // Bağımsız gönderi onaylandıysa yanıt penceresine yazılmaz.
  for (const kurgu of [{}, { etiket: 'Gönderi metni', arama }]) {
    const { s } = yanitPenceresi(kurgu);
    for (const [f, a] of [['ac', {}], ['yaz', post]]) await hata(s, a, 'hedef_uyusmuyor', f);
  }
});

test('süresi dolan komut sonucu değiştiren düğmeye basmaz', async () => {
  const { s, durum } = yazmaPenceresi();
  await veri(s, { posts: [{ text: 'geç' }] }, 'yaz');
  const son = { texts: ['geç'], files: 0, scheduled: false };
  await hata(s, { ...son, son: -1 }, 'sure_doldu', 'gonder');
  assert.equal(durum.gonderildi, 0);
  assert.equal((await veri(s, { ...son, son: 1e9 }, 'gonder')).sent, true);

  const takipEt = dugme('Takip et @ali');
  await hata(sayfa(main(takipEt)), { action: 'follow', user: 'ali', son: -1 }, 'sure_doldu', 'eylem');
  assert.equal(takipEt.tiklandi, 0);
});

// --- Menü eylemleri ---
// Tıklanınca `ogeler()` ile menü açan düğme; Escape menüyü kapatır.
function menuSayfasi(sutunIci, ogeler, ek = {}) {
  const tiklanan = [];
  let s;
  const kapat = () => s.document.querySelector('[role="menu"]')?.remove();
  const ac = () => {
    kapat();
    s.body.append(h('div', { role: 'menu' }, ...ogeler().map((ad) =>
      h('div', { role: 'menuitem', on: { click: () => { tiklanan.push(ad); kapat(); ek.tikla?.(ad, s); } } }, ad))));
  };
  s = sayfa(main(...sutunIci(ac)), { escape: kapat, yol: ek.yol });
  return { s, tiklanan };
}
const profilIci = (ac) => [h('span', { dir: 'ltr' }, '@ali'), dugme('Daha fazla', ac)];

test('sessize alma ve engelleme: doğru kişi, zaten yapılmışsa dokunma', async () => {
  let sessiz = false;
  const m = menuSayfasi(profilIci, () => [sessiz ? '@ali adlı kişinin sesini aç' : '@ali adlı kişiyi sessize al'], { tikla: () => { sessiz = !sessiz; } });
  assert.deepEqual(await veri(m.s, { action: 'mute', user: 'ali' }, 'eylem'), { done: true });
  assert.deepEqual(await veri(m.s, { action: 'mute', user: 'ali' }, 'eylem'), { done: true, already: true });
  assert.equal(m.tiklanan.length, 1);
  assert.equal(m.s.document.querySelector('[role="menu"]'), null, 'menü açık bırakıldı');
  await veri(m.s, { action: 'unmute', user: 'ali' }, 'eylem');
  assert.equal(sessiz, false);

  let engelli = false;
  let onaylandi = 0;
  const e = menuSayfasi(profilIci, () => [engelli ? 'Unblock @ali' : 'Block @ali'], {
    tikla: (ad, s) => {
      const d = h('div', { role: 'alertdialog' }, dugme('Block', () => { engelli = true; onaylandi++; d.remove(); }));
      s.body.append(d);
    },
  });
  await veri(e.s, { action: 'block', user: 'ali' }, 'eylem');
  assert.deepEqual([engelli, onaylandi], [true, 1]);

  const baskasi = menuSayfasi(profilIci, () => ['Block @alican']);
  await hata(baskasi.s, { action: 'block', user: 'ali' }, 'bulunamadi', 'eylem');
  assert.equal(baskasi.tiklanan.length, 0, 'yanlış kişiye basıldı');

  const degismeyen = menuSayfasi(profilIci, () => ['Mute @ali']);
  await hata(degismeyen.s, { action: 'mute', user: 'ali' }, 'belirsiz', 'eylem');
});

test('yanıt gizleme ve sabitleme', async () => {
  const gonderiIci = (yazar) => (ac) => [tweet(yazar, 5, 'yanıt', { ek: [dugme('Daha fazla', ac)] })];
  let gizli = false;
  const g = menuSayfasi(gonderiIci('baskasi'), () => [gizli ? 'Yanıtı gizlemeyi kaldır' : 'Yanıtı gizle'], { tikla: () => { gizli = !gizli; } });
  await veri(g.s, { action: 'hide_reply', id: '5' }, 'eylem');
  assert.equal(gizli, true);
  await veri(g.s, { action: 'unhide_reply', id: '5' }, 'eylem');
  assert.equal(gizli, false);

  let sabit = false;
  const menu = () => [sabit ? 'Profilinden sabitlemeyi kaldır' : 'Profilinde sabitle', 'Sil'];
  const p = menuSayfasi(gonderiIci('deneme_x'), menu, { tikla: () => { sabit = !sabit; } });
  await veri(p.s, { action: 'pin', id: '5' }, 'eylem');
  assert.equal(sabit, true);
  await veri(p.s, { action: 'unpin', id: '5' }, 'eylem');
  assert.equal(sabit, false);
  const yabanci = menuSayfasi(gonderiIci('baskasi'), menu);
  await hata(yabanci.s, { action: 'pin', id: '5' }, 'baskasinin_gonderisi', 'eylem');
  assert.equal(yabanci.tiklanan.length, 0);
});

test('listeye ekleme ve çıkarma: adı birebir eşleşen liste', async () => {
  let kayitli = false;
  let secilince = () => {};
  const pencere = (ad, s) => {
    const kutu = (isim, secili) => h('div', { role: 'checkbox', 'aria-checked': String(secili), on: { click: (el) => { el.setAttribute('aria-checked', el.getAttribute('aria-checked') === 'true' ? 'false' : 'true'); secilince(s); } } }, h('span', {}, isim), h('span', {}, '3 üye'));
    const fizyo = kutu('Fizyo', kayitli);
    const d = h('div', { role: 'dialog' }, fizyo, kutu('Fizyo 2', false),
      dugme('Kapat', () => d.remove()),
      dugme('Kaydet', () => { kayitli = fizyo.getAttribute('aria-checked') === 'true'; d.remove(); }));
    s.body.append(d);
  };
  const m = menuSayfasi(profilIci, () => ['Listeleri görüntüle', 'Add/remove @ali from Lists'], { tikla: pencere, yol: '/Ali' });
  const arg = { user: 'ali', list: 'fizyo' };
  assert.equal((await veri(m.s, { ...arg, action: 'list_add' }, 'eylem')).done, true);
  assert.equal(kayitli, true);
  assert.equal((await veri(m.s, { ...arg, action: 'list_add' }, 'eylem')).already, true);
  await veri(m.s, { ...arg, action: 'list_remove' }, 'eylem');
  assert.equal(kayitli, false);
  assert.match(await hata(m.s, { ...arg, list: 'Olmayan', action: 'list_add' }, 'yok', 'eylem'), /Fizyo, Fizyo 2/);
  assert.ok(m.tiklanan.every((t) => t.startsWith('Add/remove')));

  // Başka profil açıksa menüye, menüden sonra başka profile geçildiyse Kaydet'e basılmaz.
  const LISTELER = () => ['Listelere ekle/çıkar'];
  for (const [ic, menu, yol] of [
    [profilIci, LISTELER, '/veli'],
    [(ac) => [h('span', {}, '@alican'), dugme('Daha fazla', ac)], LISTELER, '/ali'],
    [profilIci, () => ['Add/remove @veli from Lists'], '/ali'],
  ]) {
    const y = menuSayfasi(ic, menu, { tikla: pencere, yol });
    assert.equal((await y.s.cagir('eylem', { ...arg, action: 'list_add' })).ok, false);
    assert.deepEqual([y.tiklanan, kayitli], [[], false]);
  }
  const gecen = (yeni) => menuSayfasi(profilIci, LISTELER, { tikla: (ad, s) => { pencere(ad, s); s.document.location.pathname = yeni; }, yol: '/ali' });
  await hata(gecen('/veli').s, { ...arg, action: 'list_add' }, 'hedef_uyusmuyor', 'eylem');
  assert.equal(kayitli, false);
  assert.equal((await veri(gecen('/i/lists/add_member').s, { ...arg, action: 'list_add' }, 'eylem')).done, true);
  assert.equal(kayitli, true);

  // Pencere açıldıktan sonra adres değişirse (başka kişinin penceresi, başka liste sayfası) kaydedilmez.
  for (const [yeniYol, arama] of [['/i/lists/add_member', '?user_id=22'], ['/i/lists/77', '?user_id=11']]) {
    kayitli = false;
    const y = gecen('/i/lists/add_member');
    y.s.document.location.search = '?user_id=11';
    secilince = (s) => Object.assign(s.document.location, { pathname: yeniYol, search: arama });
    await hata(y.s, { ...arg, action: 'list_add' }, 'hedef_uyusmuyor', 'eylem');
    assert.equal(kayitli, false, `${yeniYol}${arama}: başka adreste kaydedildi`);
  }
});

test('takip: benzer adlı hesaba basılmaz; kenar önerisi sayılmaz', async () => {
  const takipEt = dugme('Takip et @ali', (el) => el.setAttribute('aria-label', 'Takibi bırak @ali'));
  const benzer = dugme('Takip et @alican');
  const oneri = dugme('Takip et @ali');
  const s = sayfa(main(benzer, h('aside', {}, oneri), takipEt));
  await veri(s, { action: 'follow', user: 'ali' }, 'eylem');
  assert.deepEqual([takipEt.tiklandi, benzer.tiklandi, oneri.tiklandi], [1, 0, 0]);
  await hata(sayfa(main(dugme('Takip et @alican'))), { action: 'follow', user: 'ali' }, 'bulunamadi', 'eylem');
});

test('takip: korumalı hesapta istek beklemede kalır', async () => {
  const dgm = dugme('Follow @ali', (el) => el.setAttribute('aria-label', 'Pending @ali'));
  const s = sayfa(main(dgm));
  assert.deepEqual(await veri(s, { action: 'follow', user: 'ali' }, 'eylem'), { done: true, istek_beklemede: true });
  assert.equal((await veri(s, { action: 'follow', user: 'ali' }, 'eylem')).already, true);
  await hata(s, { action: 'unfollow', user: 'ali' }, 'istek_beklemede', 'eylem');
  assert.equal(dgm.tiklandi, 1);
});

test('zamanlama: X saati değiştirirse zamanlanmaz', async () => {
  for (const [xYazar, olur] of [['14:30', true], ['2:30 PM', true], ['02:30 ÖS', true], ['12:05', false], ['2:30 AM', false], ['', false]]) {
    const ana = dugme('Gönder');
    let secici;
    const planla = dugme('Planla', () => { secici.remove(); ana.setAttribute('aria-label', 'Planla'); });
    const saat = h('input', { on: { focusout: (el) => { el.value = xYazar; } } });
    const ac = dugme('Gönderiyi zamanla', () => {
      secici = h('div', { role: 'dialog' }, dugme('Ocak 2027'), dugme('5 Ocak 2027 Salı'), saat, planla);
      s.body.append(secici);
    });
    const s = sayfa(h('div', { role: 'dialog' }, h('textarea'), ana, ac));
    const args = { date: '2027-01-05', time: '14:30' };
    if (olur) assert.equal((await veri(s, args, 'zamanla')).scheduled, '2027-01-05 14:30', xYazar);
    else await hata(s, args, 'gecersiz_tarih', 'zamanla');
    assert.equal(planla.tiklandi, olur ? 1 : 0, xYazar);
  }
});

test('zamanlanmış gönderi: tek eşleşme bulunur ve yalnız o silinir', async () => {
  const liste = h('div', {});
  const secili = new Set();
  const oge = (zaman, metin) => {
    const kutu = h('input', { type: 'checkbox' });
    const hucre = h('label', { on: { click: () => { kutu.checked = true; secili.add(hucre); } } }, h('span', {}, `${zaman} tarihinde gönderilecek`), h('span', {}, metin));
    hucre.append(kutu);
    liste.append(hucre);
    return hucre;
  };
  const birinci = oge('5 Ocak 2027', 'ortak metin bir');
  oge('6 Ocak 2027', 'ortak metin iki');
  let s;
  const onayla = () => {
    const d = h('div', { role: 'alertdialog' }, dugme('Sil', () => { secili.forEach((x) => x.remove()); d.remove(); }));
    s.body.append(d);
  };
  s = sayfa(h('div', { role: 'dialog' }, dugme('Düzenle'), liste, dugme('Sil', onayla)));

  await hata(s, { text: 'ortak' }, 'belirsiz_secim', 'zamanliBul');
  await hata(s, { text: 'yok böyle' }, 'yok', 'zamanliBul');
  const bulunan = await veri(s, { text: 'metin iki' }, 'zamanliBul');
  assert.deepEqual(bulunan, { time: '6 Ocak 2027 tarihinde gönderilecek', text: 'ortak metin iki' });
  assert.deepEqual(await veri(s, bulunan, 'zamanliSil'), { deleted: true });
  assert.deepEqual(liste.children, [birinci]);
});

test('hesap kapısı: yazma işlevleri beklenen hesabı ister', async () => {
  const s = sayfa(main(tweet('a', 1, 'x')));
  assert.equal((await s.cagir('oku', { account: '' })).ok, true);
  for (const f of ['ac', 'yaz', 'gonder', 'eylem', 'gonderi', 'sil', 'zamanliBul', 'zamanliSil', 'profilOku', 'profilYaz']) {
    assert.equal((await s.cagir(f, { account: '' })).code, 'hesap_tanimsiz', f);
    assert.equal((await s.cagir(f, { account: 'baskasi' })).code, 'yanlis_hesap', f);
  }
  assert.equal((await s.cagir('oku', { account: 'baskasi' })).code, 'yanlis_hesap');
});

// Menü açıkken hesap, kaynak kart veya onay penceresi değişirse ikinci tıklama yok.
test('silme yalnız özgün kart ve yeni tek onay penceresinde', async () => {
  for (const senaryo of ['hesap', 'hedef', 'metin', 'pencere', 'adres', 'normal']) {
    const onay = dugme('Sil', () => { kart.remove(); kutu.remove(); });
    const kutu = h('div', { role: 'alertdialog' }, onay);
    const sec = h('div', { role: 'menuitem', on: { click: () => {
      menu.remove();
      s.body.append(kutu);
      if (senaryo === 'hesap') s.document.querySelector('nav a').setAttribute('href', '/baska');
      if (senaryo === 'hedef') kart.querySelector('a[href*="/status/"]').setAttribute('href', '/baska/status/9');
      if (senaryo === 'metin') kart.querySelector('[lang]').append('değişti');
      if (senaryo === 'pencere') s.body.append(h('div', { role: 'dialog' }, dugme('Sil')));
      if (senaryo === 'adres') s.document.location.pathname = '/home';
    } } }, 'Sil');
    const menu = h('div', { role: 'menu' }, sec);
    const kart = tweet('deneme_x', 9, 'benim', { ek: [dugme('Daha fazla', () => s.body.append(menu))] });
    const s = sayfa(main(kart), { yol: '/deneme_x/status/9' });
    const r = await s.cagir('sil', { id: '9', text: 'benim', url: 'https://x.com/deneme_x/status/9' });
    assert.equal(sec.tiklandi, 1, JSON.stringify(r));
    assert.equal(r.ok, senaryo === 'normal', senaryo + JSON.stringify(r));
    assert.equal(onay.tiklandi, Number(r.ok));
  }
});

test('profil kaydı hesap, diğer alan ve pencereyi yeniden okur', async () => {
  for (const durum of ['hesap', 'alan', 'pencere', 'normal']) {
    const ad = h('input', { name: 'name', value: 'Ali' });
    const bio = h('textarea', { name: 'description', on: { change: () => {
      if (durum === 'hesap') s.document.querySelector('nav a').remove();
      if (durum === 'alan') ad.value = 'Veli';
      if (durum === 'pencere') s.body.append(h('div', { role: 'dialog' }, dugme('Kaydet')));
    } } });
    const kaydet = dugme('Kaydet', () => d.remove());
    const d = h('div', { role: 'dialog' }, ad, bio, h('input', { name: 'url' }), h('input', { name: 'location' }), kaydet);
    const s = sayfa(d, { yol: '/settings/profile' });
    const r = await s.cagir('profilYaz', { eski: { name: 'Ali', bio: '', website: '', location: '' }, yeni: { bio: 'bio' } });
    assert.equal(r.ok, durum === 'normal', JSON.stringify(r));
    assert.equal(kaydet.tiklandi, Number(r.ok));
  }
});

test('takibi bırakırken değişen hesap, düğme ve başka kişiye ait onay reddedilir', async () => {
  for (const durum of ['hesap', 'hedef', 'kişi', 'normal']) {
    const son = dugme('Unfollow', () => takip.setAttribute('aria-label', 'Follow @ali'));
    const takip = dugme('Following @ali', () => {
      s.body.append(h('div', { role: 'alertdialog' }, durum === 'kişi' ? '@veli' : '@ali', son));
      if (durum === 'hesap') s.document.querySelector('nav a').setAttribute('href', '/baska');
      if (durum === 'hedef') takip.setAttribute('aria-label', 'Following @veli');
    });
    const s = sayfa(main(takip), { yol: '/ali' });
    const r = await s.cagir('eylem', { action: 'unfollow', user: 'ali', url: 'https://x.com/ali' });
    assert.equal(r.ok, durum === 'normal', JSON.stringify(r));
    assert.equal(son.tiklandi, Number(r.ok));
  }
});

test('aynı metinli başka yazma penceresine gönderilmez', async () => {
  const kutu = () => h('div', { role: 'dialog' }, h('textarea', { value: 'bir' }), dugme('Gönderi'));
  const ilk = kutu();
  const s = sayfa(ilk);
  await veri(s, { posts: [{ text: 'bir' }] }, 'yaz');
  ilk.remove();
  const ikinci = kutu();
  s.body.append(ikinci);
  await hata(s, { texts: ['bir'], files: 0, scheduled: false }, 'hedef_uyusmuyor', 'gonder');
  assert.equal(ikinci.querySelector('button').tiklandi, 0);
});

test('son Planla tıklaması öncesi tarih, saat, UTC farkı ve okunabilir özet zorunlu', async () => {
  const dk = -new Date('2027-01-05T14:30').getTimezoneOffset();
  const iki = (n) => String(n).padStart(2, '0');
  const timezone = (dk < 0 ? '-' : '+') + iki(Math.floor(Math.abs(dk) / 60)) + ':' + iki(Math.abs(dk) % 60);
  const schedule = { date: '2027-01-05', time: '14:30', timezone };
  const saat = '2027-01-05T14:30:00' + timezone;
  for (const durum of ['gün', 'saat', 'dilim', 'eksik', 'bozuk', 'eski komut', 'çelişki', 'normal', 'etiket']) {
    const son = dugme('Planla', () => d.remove());
    const ozet = h('time', { datetime: saat });
    const d = h('div', { role: 'dialog' }, h('textarea'), ozet, son);
    const s = sayfa(d);
    await veri(s, { posts: [{ text: 'bir' }] }, 'yaz');
    assert.equal((await veri(s, {}, 'hazir')).ready, true);
    if (durum === 'gün') ozet.setAttribute('datetime', saat.replace('-05T', '-06T'));
    if (durum === 'saat') ozet.setAttribute('datetime', saat.replace('14:30', '14:31'));
    if (durum === 'bozuk') ozet.setAttribute('datetime', '??');
    if (['eksik', 'etiket'].includes(durum)) ozet.remove();
    if (durum === 'etiket') d.append(h('span', {}, '5 Ocak 2027 14:30 tarihinde gönderilecek'));
    if (durum === 'çelişki') d.append(h('span', {}, '5 Ocak 2027 14:31 tarihinde gönderilecek'));
    const plan = durum === 'dilim' ? { ...schedule, timezone: '+12:45' } : schedule;
    const r = await s.cagir('gonder', { texts: ['bir'], files: 0, scheduled: true, schedule: durum === 'eski komut' ? undefined : plan });
    assert.equal(r.ok, ['normal', 'etiket'].includes(durum), durum + JSON.stringify(r));
    if (!r.ok) assert.equal(r.code, 'zaman_uyusmuyor');
    assert.equal(son.tiklandi, Number(r.ok));
  }
});

test('yazma alt adımı: adres değişse ve alttaki pencere aria-hidden olsa da aynı pencerede sürer', async () => {
  const ana = dugme('Gönder');
  let secici;
  const planla = dugme('Planla', () => { secici.remove(); s.document.location.pathname = '/compose/post'; ana.setAttribute('aria-label', 'Planla'); });
  const ac = dugme('Gönderiyi zamanla', () => {
    s.document.location.pathname = '/compose/post/schedule';
    pencere.setAttribute('aria-hidden', 'true');
    secici = h('div', { role: 'dialog' }, dugme('Ocak 2027'), dugme('5 Ocak 2027 Salı'), h('input'), planla);
    s.body.append(secici);
  });
  const pencere = h('div', { role: 'dialog' }, h('textarea'), ana, ac);
  const s = sayfa(pencere, { yol: '/compose/post' });
  assert.equal((await veri(s, { date: '2027-01-05', time: '14:30' }, 'zamanla')).scheduled, '2027-01-05 14:30');
  assert.equal(planla.tiklandi, 1);
});

test('zamanlama özeti: gün adı ve kısa ay kabul edilir; farklı tarih ya da saat gönderilmez', async () => {
  const dk = -new Date('2027-01-05T14:30').getTimezoneOffset();
  const iki = (n) => String(n).padStart(2, '0');
  const timezone = (dk < 0 ? '-' : '+') + iki(Math.floor(Math.abs(dk) / 60)) + ':' + iki(Math.abs(dk) % 60);
  const schedule = { date: '2027-01-05', time: '14:30', timezone };
  for (const [ozet, olur] of [
    ['Will send on Tue, Jan 5, 2027 at 2:30 PM', true],
    ["5 Oca 2027 Sal tarihinde, saat 14:30'da gönderilecek", true],
    ['5 Ocak 2027 Salı, ÖS 2:30 tarihinde gönderilecek', true],
    ['Will send on Tue, Jan 5, 2027 at 2:30 AM', false],
    ['Will send on Wed, Jan 6, 2027 at 2:30 PM', false],
    ['Will send on Tue, Jan 15, 2027 at 2:30 PM', false],
    ["5 Oca 2028 tarihinde, saat 14:30'da gönderilecek", false],
    ["5 Oca 2027 14:30 ve 6 Oca tarihinde gönderilecek", false],
  ]) {
    const son = dugme('Planla', () => d.remove());
    const d = h('div', { role: 'dialog' }, h('textarea'), h('button', {}, h('span', {}, ozet)), son);
    const s = sayfa(d);
    await veri(s, { posts: [{ text: 'bir' }] }, 'yaz');
    const r = await s.cagir('gonder', { texts: ['bir'], files: 0, scheduled: true, schedule });
    assert.equal(r.ok, olur, ozet + JSON.stringify(r));
    assert.equal(son.tiklandi, Number(olur), ozet);
  }
});
