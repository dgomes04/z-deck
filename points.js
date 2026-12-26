// Saldo de pontos por canal: uma aba escondida visita cada canal (logada na sua conta) e lê o saldo.
// As lives abertas na grade atualizam o saldo a cada checagem.

const SALDO_VALE = 3 * 3600e3;         // com o canal ao vivo, o saldo lido vale por 3 h
const POINTS_WAIT = 20e3;             // tempo máximo esperando o saldo aparecer em cada canal
let saldoLendo = null; // canal que está sendo lido agora

// ---------- dentro da página do canal ----------
async function pageReadPoints(platform) {
  const num = (t) => { // "1.000", "1,000", "1,5 mil", "1.5K", "1,2 mi": o site muda o formato com o idioma
    const m = /^([\d.,]+)\s*(mil|mi|k|m)?$/i.exec(String(t || '').trim());
    if (!m) return null;
    const x = m[2] ? (/^(mi|m)$/i.test(m[2]) ? 1e6 : 1e3) : 1;
    const n = x > 1 ? parseFloat(m[1].replace(/,/g, '.')) : parseInt(m[1].replace(/[.,]/g, ''), 10);
    return isNaN(n) ? null : Math.round(n * x);
  };
  // deslogado o site mostra "0": não conta como saldo
  const visBtn = (re) => [...document.querySelectorAll('button, a')].some(b => b.offsetParent && re.test((b.innerText || '').trim()));
  if (platform === 'twitch') {
    if (!document.querySelector('[data-a-target="user-menu-toggle"]')) return null;
    const s = document.querySelector('[data-test-selector="community-points-summary"]');
    if (!s) return null;
    const bal = s.querySelector('[data-test-selector="copo-balance-string"]'); // pontos do canal (o outro é bits)
    if (bal) return num(bal.innerText);
    const ns = (s.innerText || '').split('\n').map(num).filter(n => n != null);
    return ns.length ? Math.max(...ns) : null;
  }
  // Kick: confirma o aviso de "conteúdo adulto" se aparecer
  const adulto = [...document.querySelectorAll('button')].filter(b => b.offsetParent).find(b => /tenho 18 anos|18 anos ou mais|i am 18|18 or older/i.test(b.innerText || ''));
  if (adulto) adulto.click();
  // Kick: embaixo do chat ficam dois botões numéricos lado a lado: saldo de pontos (esquerda) e KICKs (direita)
  if (!document.getElementById('chatroom-footer')) return null;
  if (visBtn(/^(Entrar|Log in|Cadastrar-se|Sign up)$/i)) return null; // deslogado
  const nums = [...document.querySelectorAll('button')]
    .filter(x => /^[\d.,]+\s*(mil|mi|k|m)?$/i.test((x.innerText || '').trim()) && x.getBoundingClientRect().width)
    .map(x => ({ x, r: x.getBoundingClientRect() }));
  if (!nums.length) return null;
  const bottom = Math.max(...nums.map(n => n.r.top));
  const row = nums.filter(n => Math.abs(n.r.top - bottom) < 10).sort((a, c) => a.r.left - c.r.left);
  const v = num(row[0].x.innerText);
  return v != null && v <= 50_000_000 ? v : null;
}

// ---------- lógica ----------
function pointsOf(c) { return cfg.points?.[key(c)] || null; }

function setPoints(c, balance) {
  if (!(balance >= 0 && balance <= 50_000_000)) return; // leitura errada: não estraga a prioridade nem o Resumo
  cfg.points ||= {};
  const antes = cfg.points[key(c)]?.balance, slot = slotDe(c);
  if (slot && antes != null && balance > antes) slot.ganhouEm = ultimoGanho[c.platform] = Date.now();
  cfg.points[key(c)] = { balance, at: Date.now() };
  if (window.statsPoints) statsPoints(c, balance);
}

// saldo das lives abertas (chamado a cada checagem)
async function pointsFromSlots() {
  let changed = false;
  for (const p of PLATFORMS) for (const s of slots[p]) {
    if (!s.wv || !s.channel) continue;
    const b = await runJa(s.wv, pageReadPoints, p, 8e3).catch(() => null);
    if (b != null) { setPoints(s.channel, b); changed = true; }
    const baus = p === 'twitch' ? await s.wv.executeJavaScript('(() => { const n = window.__plBaus || 0; window.__plBaus = 0; return n; })()').catch(() => 0) : 0;
    if (baus > 0) { statsBau(s.channel, baus); ativ('bau', `Baú em ${s.channel.name}`, 'Bônus de pontos resgatado.', 'ok'); }
  }
  if (changed) save();
}

function makeScanner(id = 'pointsScanner') {
  let box = document.getElementById(id);
  if (!box) {
    box = document.createElement('div');
    box.id = id;
    // fora da tela, mas com tamanho de verdade pra página montar o chat
    box.style.cssText = 'position:fixed;left:-3000px;top:0;width:1280px;height:800px;';
    document.body.appendChild(box);
  }
  box.innerHTML = '';
  const wv = document.createElement('webview');
  wv.setAttribute('partition', partition());
  wv.style.cssText = 'width:1280px;height:800px;';
  wv.addEventListener('dom-ready', () => {
    wv.setAudioMuted(true);
    wv.insertCSS('video{display:none!important}').catch(() => {}); // não precisa do vídeo pra ler o saldo
  });
  if (id === 'pointsScanner') wv.addEventListener('did-attach', () => { try { window.api.fundo(wv.getWebContentsId()); window.api.semVideo(wv.getWebContentsId()); } catch { /* fechou antes */ } });
  box.appendChild(wv);
  return wv;
}

// Lê sozinho, um canal por vez: quem está ao vivo com saldo velho primeiro, depois quem nunca foi lido. A aba escondida
// só existe durante a leitura. Canal offline já lido fica como está: sem live, o saldo não muda.
function proximoSaldo(agora = Date.now()) {
  const lista = cfg.channels.filter(c => !c.paused && !slotDe(c) && cfg.settings.farmar?.[c.platform] !== false && cfg.settings.tinhaLogin?.[c.platform] !== false && agora - (saldoTentei[key(c)] || 0) > 3600e3);
  const lido = (c) => cfg.points?.[key(c)]?.at || 0, vivo = (c) => !!status[key(c)]?.live;
  return lista.filter(c => vivo(c) && agora - lido(c) > SALDO_VALE).sort((a, b) => lido(a) - lido(b))[0] || lista.find(c => !lido(c)) || null;
}
const saldoTentei = {};
async function lerSaldos() {
  if (saldoLendo || window.__plPause || cfg.settings.varrer === false || rg) return;
  let c = proximoSaldo(); if (!c) return;
  saldoLendo = key(c); // já marca: a leitura não começa duas vezes
  const wv = makeScanner();
  try {
    await new Promise(r => { wv.addEventListener('dom-ready', r, { once: true }); wv.src = 'about:blank'; });
    for (let n = 0; c && n < 5 && !rg; n++, c = proximoSaldo()) { // poucos por vez, pra não ficar com a aba aberta
      saldoLendo = key(c); saldoTentei[saldoLendo] = Date.now(); renderList();
      await Promise.race([wv.loadURL(urlOf(c)).catch(() => { /* páginas que redirecionam dão erro mas carregam */ }), sleep(20e3)]); // um arquivo pendurado não para a leitura
      let b = null;
      for (const fim = Date.now() + POINTS_WAIT; Date.now() < fim && b == null;) { await sleep(1500); b = await runJa(wv, pageReadPoints, c.platform, 8e3).catch(() => null); }
      if (b != null) { setPoints(c, b); save(); await lerPrecos(wv, c); }
    }
  } finally {
    document.getElementById('pointsScanner')?.remove(); saldoLendo = null;
    renderList(); assign(); // reordena a fila com os saldos novos (prioridade "Mais pontos")
  }
}

(async function pointsInit() {
  while (!cfg) await sleep(200);
  setTimeout(lerSaldos, 45e3); setInterval(lerSaldos, 60e3);
})();
