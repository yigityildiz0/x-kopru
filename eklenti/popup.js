// Simgeye tıklayınca açılan pencere: bağlı / bağlı değil, aç / kapat.
const oge = (id) => document.getElementById(id);

function goster({ kurulu, kapali, bagli }) {
  const [durum, aciklama] = !kurulu
    ? ['Kurulum yapılmamış', 'Proje klasöründe "x-kopru kur" komutunu çalıştırın, sonra eklentiyi yenileyin.']
    : kapali
      ? ['Kapalı', 'Eklenti hiçbir komut almaz.']
      : bagli
        ? ['● Bağlı', 'Bu bilgisayardaki MCP sunucusu X penceresinde istenen işlemleri yapabilir.']
        : ['○ Bağlı değil', 'MCP sunucusu çalışmıyor ya da anahtar uyuşmuyor. Kendiliğinden yeniden dener.'];
  oge('durum').textContent = durum;
  oge('durum').className = bagli && !kapali && kurulu ? 'bagli' : '';
  oge('aciklama').textContent = aciklama;
  oge('degistir').textContent = kapali ? 'Aç' : 'Kapat';
  oge('degistir').hidden = !kurulu;
}

const sor = async (t) => goster(await chrome.runtime.sendMessage({ t }));

oge('degistir').addEventListener('click', () => sor('degistir'));
sor('durum');
setInterval(() => sor('durum'), 1000);
