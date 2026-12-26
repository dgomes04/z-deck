const PLATFORMS = ['twitch', 'kick'];
let cfg, status = {}, timer = null, checking = false;
const slots = { twitch: [], kick: [] }; // cada slot: { el, wv, channel }

const $ = (id) => document.getElementById(id);
const key = (c) => c.platform + ':' + c.name.toLowerCase();
const urlOf = (c) => c.platform === 'twitch' ? 'https://www.twitch.tv/' + c.name.toLowerCase() : 'https://kick.com/' + c.name.toLowerCase();
const partition = () => cfg.settings.secondary ? 'persist:alt' : 'persist:main';
// cópia de teste nunca grava a configuração (não pode estragar a do app de verdade)
const save = () => location.search.includes('test=1') ? Promise.resolve(false) : window.api.saveConfig(cfg);
const fmt = (n) => n == null ? '' : n.toLocaleString('pt-BR');

// ---------- vigia das lives: vídeo parado por muito tempo = recarrega ----------
// Travou 3 vezes seguidas: o canal descansa e outro ao vivo entra no lugar. O descanso dobra a cada nova falha.
// Isso fica só na Atividade: aviso no PC e no Discord, só se a plataforma inteira parar de dar pontos (vigiarPontos).
const STUCK_RELOAD = 90e3, TRAVA_MAX = 3, DESCANSO = 30 * 60e3, DESCANSO_MAX = 4 * 3600e3, TRAVA_CURA = 10 * 60e3;
const travas = {}; // canal -> { n, vezes, ate, bemDesde }
const descansando = (c) => Date.now() < (travas[key(c)]?.ate || 0);
// soma de todos os vídeos: a Kick tem sempre um segundo vídeo parado, e a Twitch cria outro durante anúncio
function pageVideo() {
  const v = [...document.querySelectorAll('video')];
  return v.length ? v.reduce((t, x) => t + (x.currentTime || 0), 0) : -1;
}
function travou(s) {
  const c = s.channel, t = (travas[key(c)] ||= { n: 0, vezes: 0, ate: 0 });
  t.n++; t.bemDesde = null; s.stuckSince = null; s.lastT = null; s.loadedAt = Date.now();
  if (t.n >= TRAVA_MAX) {
    const espera = Math.min(DESCANSO_MAX, DESCANSO * 2 ** t.vezes);
    if (!t.vezes) ativ('sistema', `${c.name} não está tocando`, `O vídeo da ${platName(c.platform)} travou ${t.n} vezes. Vou tentar de novo mais tarde.`, 'err');
    t.vezes++; t.ate = Date.now() + espera; t.n = TRAVA_MAX - 1; // na volta, uma falha já basta para descansar de novo
  }
  s.wv.reload();
}
async function watchdogLives() {
  let trocar = false;
  await Promise.all(PLATFORMS.flatMap(p => slots[p].map(async (s) => {
    const c = s.channel, wv = s.wv;
    if (!wv || !c || Date.now() - (s.loadedAt || 0) < 120e3) return; // dá tempo de carregar
    const v = await runJa(wv, pageVideo, null, 8e3).catch(() => null);
    if (s.wv !== wv || s.channel !== c) return; // trocou enquanto lia
    const moved = v != null && v >= 0 && s.lastT != null && Math.abs(v - s.lastT) > 0.5, t = travas[key(c)];
    if (moved) {
      (stats().assistido ||= {})[p] = (stats().assistido[p] || 0) + Math.min(180, (Date.now() - (s.vistoEm || Date.now())) / 1e3); // segundos de vídeo rodando
      if (t) { t.ate = 0; t.bemDesde ||= Date.now(); if (Date.now() - t.bemDesde > TRAVA_CURA) delete travas[key(c)]; }
    }
    s.vistoEm = Date.now();
    if (v == null || v < 0 || (s.lastT != null && !moved)) s.stuckSince ||= Date.now(); else s.stuckSince = null;
    s.lastT = v;
    if (s.stuckSince && Date.now() - s.stuckSince > STUCK_RELOAD && !descansando(c)) { travou(s); trocar ||= descansando(c); }
  })));
  if (trocar) assign();
}

// ---------- script injetado em cada live ----------
// Kick: com o baú do dia pronto (depois das 21:00), o site abre sozinho uma gaveta por cima da live, e com ela aberta não dá
// para resgatar nada. Fecha do jeito que o site espera (Esc): ele anota que foi fechada e não abre de novo para o mesmo baú.
// limpar = false: só essa gaveta, e nunca se você mexeu na página há pouco (pode ter aberto de propósito).
// limpar = true, antes de um resgate: qualquer janela por cima, menos a dos pontos do canal e as que pedem para digitar algo.
async function pageFecharBau(limpar) {
  const NOMES = /^(pontos do canal|channel points|puntos del canal)$/im;
  const PRONTO = /pronto para resgatar|resgate antes de|ready to claim|claim before|listo para (reclamar|canjear)|reclama antes de/i;
  const abertas = () => [...document.querySelectorAll('[role="dialog"][data-state="open"], [data-vaul-drawer][data-state="open"]')].filter((d) => {
    if (d.querySelector('input:not([type=hidden]), textarea, [contenteditable="true"]')) return false;
    const t = d.innerText || '';
    if (NOMES.test(t)) return false;
    return limpar || !!d.querySelector('[src*="/rewards/daily-rewards/"], [src*="/rewards/reward-available"], [src*="/rewards/background"]') || PRONTO.test(t) || (/di[áa]ri[oa]|daily/i.test(t) && /semanal|weekly/i.test(t));
  });
  if (!limpar && Date.now() - (window.__plMexeu || 0) < 120e3) return { ficou: false };
  let fechou = 0;
  for (let i = 0; i < (limpar ? 4 : 1); i++) {
    const n = abertas().length;
    if (!n) break;
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, bubbles: true, cancelable: true }));
    await new Promise((r) => setTimeout(r, 700)); // a gaveta desce em meio segundo
    if (abertas().length < n) fechou++;
  }
  return { fechou, ficou: abertas().length > 0 };
}
// prepara o resgate na página da live; na Kick, tira antes o que estiver por cima
async function prepararResgate(wv, p, arg, prazo) {
  if (p === 'kick') {
    const r = await runJa(wv, pageFecharBau, true, 10e3).catch(() => null);
    if (r?.ficou) return { error: 'a Kick abriu uma janela por cima da live. Feche essa janela na live e tente de novo' };
  }
  return prazo ? runJa(wv, p === 'twitch' ? pageTwitchPrepare : pageKickPrepare, arg, prazo) : runJa(wv, p === 'twitch' ? pageTwitchPrepare : pageKickPrepare, arg);
}

function injectScript(platform) {
  const s = cfg.settings;
  return `(() => {
    const platform = ${JSON.stringify(platform)};
    const autoBonus = ${!!s.autoBonus};
    try {
      if (platform === 'twitch') {
        const cur = localStorage.getItem('video-quality');
        localStorage.setItem('video-quality', JSON.stringify({ default: '160p30' }));
        if ((!cur || !cur.includes('160p30')) && !sessionStorage.getItem('pl-reloaded')) {
          sessionStorage.setItem('pl-reloaded', '1'); location.reload(); return;
        }
      } else {
        const cur = sessionStorage.getItem('stream_quality'); // é daqui que o player da Kick lê
        localStorage.setItem('stream_quality', '160'); sessionStorage.setItem('stream_quality', '160');
        if (cur !== '160' && !sessionStorage.getItem('pl-reloaded')) {
          sessionStorage.setItem('pl-reloaded', '1'); location.reload(); return;
        }
      }
    } catch (e) {}
    if (platform === 'kick' && !window.__plMexeuLigado) {
      window.__plMexeuLigado = true; // só o seu clique conta: os do app não são "isTrusted"
      for (const t of ['pointerdown', 'touchstart']) window.addEventListener(t, (e) => { if (e.isTrusted) window.__plMexeu = Date.now(); }, { capture: true, passive: true });
    }
    const fecharBau = ${platform === 'kick' ? pageFecharBau.toString() : 'null'};
    if (window.__plTimer) clearInterval(window.__plTimer);
    window.__plTimer = setInterval(() => {
      // mantém o vídeo rodando
      const v = document.querySelector('video');
      if (v && v.paused && v.readyState > 1) v.play().catch(() => {});
      // Kick: confirma o aviso de "conteúdo adulto" (senão a live e o saldo não aparecem)
      if (platform === 'kick') {
        const adulto = [...document.querySelectorAll('button')].filter(b => b.offsetParent).find(b => /tenho 18 anos|18 anos ou mais|i am 18|18 or older/i.test(b.innerText || ''));
        if (adulto) adulto.click();
        fecharBau(false).catch(() => {});
      }
      // Twitch: chat recolhido esconde o saldo de pontos e o baú; reabre
      if (platform === 'twitch') {
        const t = document.querySelector('[data-a-target="right-column__toggle-collapse-btn"]');
        if (t && /expand|expandir|mostrar|show/i.test(t.getAttribute('aria-label') || '') && (!window.__plExp || Date.now() - window.__plExp > 60000)) {
          window.__plExp = Date.now(); t.click();
        }
      }
      if (!autoBonus) return;
      // baú de bônus da Twitch
      const icon = document.querySelector('.claimable-bonus__icon');
      const btn = icon ? icon.closest('button') :
        [...document.querySelectorAll('button[aria-label]')].find(b => /claim bonus|resgatar b[ôo]nus|coletar b[ôo]nus/i.test(b.getAttribute('aria-label')));
      if (btn) { btn.click(); if (!window.__plBauEm || Date.now() - window.__plBauEm > 60000) { window.__plBauEm = Date.now(); window.__plBaus = (window.__plBaus || 0) + 1; } }
    }, 5000);
  })();`;
}

// "Chat leve": esconde as mensagens do chat e a barra lateral (o que mais pesa e cresce com o tempo).
// O campo de mensagem, o saldo de pontos e o baú de bônus continuam lá.
const LIGHT_CSS = {
  twitch: `.chat-scrollable-area__message-container, [data-test-selector="chat-scrollable-area__message-container"],
    .side-nav, [data-a-target="side-nav-bar"], [data-a-target="side-nav-bar-collapsed"], .channel-panels, .channel-root__panels,
    .community-highlight-stack__card, .stream-chat-header + div .chat-room__notifications { display: none !important; }`,
  // cuidado: na Kick o bloco principal da página também tem [data-sidebar]; não usar seletores genéricos
  kick: `#chatroom-messages, [data-chat-entry], #sidebar-wrapper { display: none !important; }`,
};
// A página da Twitch vai acumulando memória que só volta quando o processo dela fecha. As lives da mesma plataforma dividem
// um processo, então recarregar uma por uma não adianta: fecham todas juntas e reabrem em seguida (uns 10 s fora do ar).
const RENOVA_CADA = 3 * 3600e3, RENOVA_MIN = 45 * 60e3, renovadaEm = {}, memBase = {}; // memBase: quanto a plataforma gasta já aberta, para medir o que cresceu
const livesOcupadas = () => !!(saldoLendo || rg || boostBusy); // lendo saldo ou resgatando: espera a próxima
async function renovarLives(p) {
  const l = slots[p].filter(s => s.wv);
  if (!l.length) return;
  renovadaEm[p] = Date.now(); delete memBase[p];
  const pid = await window.api.processoDe(l[0].wv.getWebContentsId()).catch(() => 0);
  for (const s of l) { const wv = s.wv; s.wv = null; wv?.remove(); }
  await window.api.processoFechou(pid).catch(() => {});
  for (const s of l) if (slots[p].includes(s) && s.channel && !s.wv) renderSlot(s);
}
async function cuidarDaMemoria() {
  if (livesOcupadas()) return;
  const m = await window.api.metrics().catch(() => null);
  if (!m) return;
  for (const p of PLATFORMS) {
    const l = slots[p].filter(s => s.wv), idade = Date.now() - (renovadaEm[p] ||= Date.now());
    if (!l.length) { delete memBase[p]; continue; }
    if (idade < 4 * 60e3) continue; // ainda abrindo
    const mb = m.pages.filter(x => x.type === 'webview' && x.url.startsWith(p === 'twitch' ? 'www.twitch.tv/' : 'kick.com/')).reduce((t, x) => t + x.mb, 0);
    if (!memBase[p] || memBase[p].n !== l.length) memBase[p] = { n: l.length, mb };
    if (idade < RENOVA_MIN) continue;
    if (idade > RENOVA_CADA || mb > memBase[p].mb * 1.5 + 150) { await renovarLives(p); return; } // uma plataforma por vez
  }
}

async function showMemory() {
  const m = await window.api.metrics();
  const nome = (u) => /twitch\.tv\/(\w+)/.test(u) ? 'Twitch: ' + u.split('/')[1] : /kick\.com\/(\w+)/.test(u) ? 'Kick: ' + u.split('/')[1] : /pokeidle/.test(u) ? 'PokeIdle' : u.startsWith('app/') ? 'Ferramentas: ' + (Object.values(FERRAMENTAS).find(f => u === `app/${f[2]}/`)?.[1] || 'página') : u || 'Outra página';
  const conta = new Map(cfg.settings.pokeAccounts.filter(a => pokeViews[a.id]).map(a => { try { return [pokeViews[a.id].getWebContentsId(), a.name]; } catch { return []; } }));
  const linhas = [...m.pages.filter(p => p.type !== 'remote').sort((a, b) => b.mb - a.mb).map(p => [p.type === 'window' ? 'Z Deck (tela)' : conta.get(p.id) || nome(p.url), p.mb, p.cpu.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '%']), ['Placa de vídeo, rede e outros', m.other.reduce((s, o) => s + o.mb, 0), '']];
  const juntas = m.pages.some(p => p.juntas > 1 && /twitch\.tv|kick\.com/.test(p.url));
  abrirJanela(`<h2>Memória por página</h2><p class="mu sm" style="margin:4px 0 10px">Total: ${tamanho(m.total)}. Menos lives ao mesmo tempo gastam menos.${juntas ? '<br>As lives do mesmo site rodam juntas: o gasto delas é dividido por igual.' : ''}</p><table class="tb"><thead><tr><th>Página</th><th>Memória</th><th>Processador</th></tr></thead><tbody>${linhas.map(([n, mb, c]) => `<tr><td>${escHub(n)}</td><td>${tamanho(mb)}</td><td class="mu">${c}</td></tr>`).join('')}</tbody></table><div class="fx mt"><span class="gr"></span><button class="bt" data-fechar>Fechar</button></div>`, { nome: 'Memória por página' }).querySelector('[data-fechar]').onclick = fecharJanela;
}

// ---------- grade ----------
// as vagas crescem e encolhem sem mexer nas lives que já estão tocando
function ajustarVagas() {
  const grid = $('grid');
  for (const p of PLATFORMS) {
    while (slots[p].length > vagasDe(p)) slots[p].pop().el.remove();
    while (slots[p].length < vagasDe(p)) {
      const el = document.createElement('div');
      el.className = 'slot';
      grid.appendChild(el);
      const slot = { el, wv: null, channel: null, platform: p };
      slots[p].push(slot);
      renderSlot(slot);
    }
  }
  const n = slots.twitch.length + slots.kick.length, col = n <= 1 ? 1 : n <= 4 ? 2 : 3;
  grid.style.gridTemplateColumns = `repeat(${col}, minmax(0, 1fr))`;
  grid.style.gridTemplateRows = `repeat(${Math.max(1, Math.ceil(n / col))}, minmax(0, 1fr))`;
  assign();
  setTimeout(zoomLives, 300);
}
// quadro estreito esconde o chat (e com ele o saldo e o baú): a página precisa "enxergar" uns 640 px
function zoomLives() {
  for (const p of PLATFORMS) for (const s of slots[p]) if (s.wv) try { s.wv.setZoomFactor(Math.max(0.4, Math.min(1, (s.wv.clientWidth || 640) / 640))); } catch { /* ainda carregando */ }
}
window.addEventListener('resize', () => setTimeout(zoomLives, 200));

const LIVE_ESPACO = 7e3;
let proximaLive = 0;
function renderSlot(slot) {
  const { el, channel, platform } = slot;
  el.innerHTML = '';
  slot.wv = null; slot.pedido = null; slot.loadedAt = slot.abertaEm = Date.now();
  const bar = document.createElement('div');
  bar.className = 'barra';
  const label = channel ? `<b>${escHub(channel.name)}</b> <span class="muted num">${fmt(status[key(channel)]?.viewers)}</span>` : '<span class="muted">vazio</span>';
  bar.innerHTML = `${marca(platform)}${label}<span class="grow"></span>`;
  el.appendChild(bar);
  if (!channel) {
    const e = document.createElement('div');
    e.className = 'empty';
    e.textContent = `Nenhum canal da ${platform === 'twitch' ? 'Twitch' : 'Kick'} ao vivo pra este espaço.`;
    el.appendChild(e);
    return;
  }
  const reload = document.createElement('button');
  reload.textContent = 'Recarregar';
  bar.appendChild(reload);
  const wv = document.createElement('webview');
  wv.setAttribute('partition', partition());
  wv.setAttribute('allowpopups', '');
  wv.src = urlOf(channel);
  slot.ganhouEm = null; slot.baus = 0;
  wv.addEventListener('did-attach', () => { try { window.api.fundo(wv.getWebContentsId()); } catch { /* fechou antes */ } }); // antes do primeiro pedido da página
  wv.addEventListener('dom-ready', () => {
    zoomLives();
    wv.setAudioMuted(!!cfg.settings.mutePc);
    wv.executeJavaScript(injectScript(platform)).catch(() => {});
    wv.insertCSS(LIGHT_CSS[platform]).catch(() => {});
  });
  reload.onclick = () => { if (slot.wv === wv) wv.reload(); };
  // página da live quebrou (falta de memória, crash): cria de novo. Recarregar uma página morta fecha o app inteiro
  wv.addEventListener('render-process-gone', () => {
    if (slot.wv !== wv) return;
    slot.wv = null; // ninguém mais mexe na página morta
    setTimeout(() => { if (!slot.wv && slot.channel === channel) renderSlot(slot); }, 3000 + Math.random() * 4000);
  });
  // uma live por vez: abertas juntas, as páginas fariam as atualizações periódicas no mesmo segundo, e o processador saltaria
  const pedido = slot.pedido = {}, espera = Math.max(0, proximaLive - Date.now());
  proximaLive = Date.now() + espera + LIVE_ESPACO;
  const abrir = () => {
    if (slot.pedido !== pedido || !el.isConnected) return; // trocou de canal ou a vaga saiu enquanto esperava
    slot.loadedAt = slot.abertaEm = Date.now();
    el.appendChild(wv);
    slot.wv = wv;
  };
  if (espera) setTimeout(abrir, espera); else abrir();
}

function updateSlotLabels() {
  for (const p of PLATFORMS) for (const s of slots[p]) {
    if (!s.channel) continue;
    const span = s.el.querySelector('.barra .muted');
    if (span) span.textContent = fmt(status[key(s.channel)]?.viewers);
  }
}

// canais que você mandou assistir (ficam na grade até "Parar de assistir"; não sobrevive a fechar o app)
const watching = new Set();
function toggleWatch(c) {
  const k = key(c);
  if (watching.has(k)) watching.delete(k);
  else {
    // no máximo o número de vagas da plataforma: o mais antigo sai
    const same = [...watching].filter(x => x.startsWith(c.platform + ':'));
    if (same.length >= slots[c.platform].length) watching.delete(same[0]);
    watching.add(k);
  }
  assign();
}

function assign() {
  for (const p of PLATFORMS) {
    const live = cfg.channels.filter(c => c.platform === p && !c.paused && status[key(c)]?.live);
    // fixados primeiro; depois quem dá bônus ou quem tem mais saldo (como você escolheu); depois a ordem do jogo
    const bal = (c) => (window.pointsOf && pointsOf(c)?.balance) ?? -1;
    const pri = cfg.settings.priority || 'points', bon = (c) => +!!oficial[key(c)]?.bonus;
    live.sort((a, b) => (descansando(a) - descansando(b)) || (b.pinned - a.pinned) || (pri === 'bonus' ? bon(b) - bon(a) : 0) || (pri !== 'list' ? bal(b) - bal(a) : 0) || (cfg.channels.indexOf(a) - cfg.channels.indexOf(b)));
    // "Assistir": canais escolhidos na mão entram primeiro (mesmo offline), até você parar
    const forced = cfg.channels.filter(c => c.platform === p && watching.has(key(c)));
    const desired = [...forced, ...live.filter(c => !watching.has(key(c)))].slice(0, slots[p].length);
    const desiredKeys = new Set(desired.map(key));
    const kept = new Set();
    for (const s of slots[p]) {
      if (s.channel && desiredKeys.has(key(s.channel))) kept.add(key(s.channel));
      else if (s.channel) { s.channel = null; s.dirty = true; }
    }
    const queue = desired.filter(c => !kept.has(key(c)));
    for (const s of slots[p]) {
      if (!s.channel && queue.length) { s.channel = queue.shift(); s.dirty = true; }
      if (s.dirty) { s.dirty = false; renderSlot(s); }
    }
  }
  updateSlotLabels();
  renderList();
}

// ---------- checagem ----------
async function checkAll() {
  if (checking) return;
  checking = true;
  $('checkNow').disabled = true;
  $('checkNow').innerHTML = ic('loader', 'spinning');
  try {
    await lerOficiais();
    const list = cfg.channels.filter(c => !c.paused).map(c => ({ platform: c.platform, name: c.name }));
    const res = await window.api.check(list);
    for (const [k, v] of Object.entries(res)) {
      // em caso de erro, mantém o último estado conhecido
      const antes = status[k]?.live;
      if (antes === false && v.live) { const c = cfg.channels.find(x => key(x) === k); if (c) ativ('aovivo', c.name, `entrou ao vivo na ${platName(c.platform)}.`); }
      const o = oficial[k]; // sem resposta do site, vale o que o próprio jogo diz
      status[k] = v.error ? { ...(status[k] || {}), ...(o ? { live: o.live, viewers: o.viewers } : {}), error: v.error } : v;
    }
    assign();
    cuidarDaMemoria().catch(() => {});
    if (window.pointsFromSlots) pointsFromSlots().then(renderList).catch(() => {});
    watchdogLives().catch(() => {});
  } finally {
    checking = false;
    $('checkNow').disabled = false;
    $('checkNow').innerHTML = ic('refresh');
  }
}

function restartTimer() {
  clearInterval(timer);
  timer = setInterval(checkAll, cfg.settings.interval * 1000);
}

// ---------- lista ----------
function isOpen(c) {
  return slots[c.platform].some(s => s.channel && key(s.channel) === key(c));
}

function parseChannel(text) {
  const t = text.trim();
  let m = t.match(/twitch\.tv\/([A-Za-z0-9_]+)/i);
  if (m) return { platform: 'twitch', name: m[1] };
  m = t.match(/kick\.com\/([A-Za-z0-9_-]+)/i);
  if (m) return { platform: 'kick', name: m[1] };
  return null;
}

// ---------- quem está logado (Twitch pelo cookie; Kick pela página da live aberta, ou cookie) ----------
async function refreshLogins() {
  let r = { twitch: null, kick: null };
  let leu = true;
  try { r = await window.api.logins('persist:main'); } catch { leu = false; }
  const kickWv = slots.kick.find(s => s.wv && s.channel)?.wv;
  if (r.visitante) r.kick = null;
  else if (kickWv && (!r.kick || r.kick === '?')) {
    const ok = await kickWv.executeJavaScript(`!!document.getElementById('chatroom-footer') && ![...document.querySelectorAll('button, a')].some(b => b.offsetParent && /^(Entrar|Log in|Cadastrar-se|Sign up)$/i.test((b.innerText || '').trim()))`).catch(() => null);
    if (ok != null) r.kick = ok ? (r.kick || '?') : null;
  }
  for (const [p, id] of [['twitch', 'acctTwitch'], ['kick', 'acctKick']]) {
    const box = $(id), who = r[p];
    if (leu) vigiarLogin(p, who);
    box.classList.toggle('ok', !!who);
    box.querySelector('.acct-st').innerHTML = who ? `${ic('check')}conectado${who !== '?' ? ' como <b>' + escHub(who) + '</b>' : ''}` : 'não conectado';
    const b = box.querySelector('button');
    b.textContent = who ? 'Trocar conta' : 'Entrar';
    b.className = who ? 'bt baixo' : 'bt a baixo';
  }
}

function setupChrome() {
  setTimeout(refreshLogins, 20e3);
  setInterval(refreshLogins, 5 * 60e3);
}

// ---------- início ----------
async function init() {
  cfg = await window.api.loadConfig();
  const s = cfg.settings;
  s.secondary = false; // "conta secundária" saiu: várias contas farmando pode dar ban
  setupChrome();
  delete s.economy; delete s.lightChat; // as lives tocam sempre no mínimo: 160p e sem chat
  if (!s.fpsMinimo) { s.fpsMinimo = true; if (!s.fps || s.fps > 30) s.fps = 30; save(); } // quem quiser mais escolhe em Configurações
  if (!s.livesMinimo) { s.livesMinimo = true; if (s.vagas?.twitch > 2) s.vagas.twitch = 2; save(); } // a Twitch só conta pontos em 2
  $('showMem').onclick = $('chipUso').onclick = showMemory;
  for (const id of ['mutePc', 'autoBonus']) {
    $(id).checked = !!s[id];
    $(id).onchange = () => {
      s[id] = $(id).checked; save();
      if (id === 'mutePc') PLATFORMS.forEach(p => slots[p].forEach(sl => sl.wv && sl.wv.setAudioMuted(s.mutePc)));
      else PLATFORMS.forEach(p => slots[p].forEach(sl => sl.channel && renderSlot(sl))); // recarrega com a nova config
    };
  }
  $('priority').value = s.priority || 'points';
  $('priority').onchange = () => { s.priority = $('priority').value; save(); assign(); };
  $('interval').value = String(s.interval);
  $('interval').onchange = () => { s.interval = +$('interval').value; save(); restartTimer(); };
  $('checkNow').onclick = checkAll;
  $('openRedeem').onclick = () => openRedeem(null);
  $('loginTwitch').onclick = () => window.api.login('twitch', partition());
  $('loginKick').onclick = () => window.api.login('kick', partition());
  farmInit();
  ajustarVagas();
  await checkAll();
  restartTimer();
  // ao abrir, os jogos ainda estão carregando: insiste até alguma conta entregar a lista oficial
  const insistir = setInterval(async () => {
    if (!Object.keys(oficial).length) await lerOficiais();
    if (Object.keys(oficial).length) { clearInterval(insistir); checkAll(); }
  }, 5e3);
}

document.addEventListener('DOMContentLoaded', () => init().catch(e => console.error('[início]', e))); // depois de todos os scripts
