// Aba PokeIdle: lê o tempo dos boosts no jogo e resgata automaticamente nas lives da grade.

const BOOSTS = {
  xp:      { label: 'XP',          cost: 300,  kick: 200, title: 'Bônus +15% XP PokeIdle',       match: /XP/i },
  capture: { label: 'Captura',     cost: 500,  title: 'Bônus de +15% Capture Boost',  match: /Capture/i },
  lure:    { label: 'Shiny Boost', cost: 1000, title: 'Bônus de +15% Shiny Boost', antigo: 'Bônus de +15% Secret Lure', match: /Shiny|Lure/i },
};
const custoComum = (p, k) => (p === 'kick' && BOOSTS[k].kick) || BOOSTS[k].cost; // preço de costume, enquanto o do canal não foi lido
const CHECK_MIN = 5;          // conferir a cada 5 min
const ATTEMPT_WAIT = 8 * 60e3; // depois de resgatar, espera o PokeIdle atualizar
const CHANNEL_BLOCK = 30 * 60e3;
const RENOVAR = 15 * 60;      // segundos: com 15 min ou menos restando, o boost já pode ser resgatado de novo

let pokeWv = null, boostState = { twitch: null, kick: null, at: null }, boostBusy = false, boostTimer = null;
const attempts = {};  // 'twitch:xp' -> { at, channelKey }
const blocked = {};   // channelKey -> até quando
const travados = {};  // 'twitch:xp:channelKey' -> até quando (o canal travou só esse boost)
const livre = (p, k, c) => !(blocked[key(c)] > Date.now()) && !(travados[p + ':' + k + ':' + key(c)] > Date.now());

const sleep = (ms) => new Promise(r => setTimeout(r, ms));
// roda uma função dentro do jogo. Com prazo: se a página recarregar no meio, a resposta nunca volta,
// e sem prazo a automação (e a trava daquela conta) ficaria parada pra sempre.
const RUN_PRAZO = 150e3;
const runIn = (wv, fn, arg, prazo = RUN_PRAZO) => Promise.race([
  wv.executeJavaScript(`(${fn.toString()})(${JSON.stringify(arg ?? null)})`),
  new Promise((_, rej) => setTimeout(() => rej(new Error('o jogo não respondeu a tempo')), prazo)),
]);
// o mesmo, para as páginas da Twitch e da Kick: não espera o carregamento terminar
const runJa = (wv, fn, arg, prazo = RUN_PRAZO) => Promise.race([
  (async () => window.api.rodarNaPagina(wv.getWebContentsId(), `(${fn.toString()})(${JSON.stringify(arg ?? null)})`))(),
  new Promise((_, rej) => setTimeout(() => rej(new Error('a página não respondeu a tempo')), prazo)),
]);
const platName = (p) => p === 'twitch' ? 'Twitch' : 'Kick';

// ---------- funções que rodam dentro das páginas ----------

// PokeIdle: abre "Bônus Twitch" / "Bônus na Kick", lê os boosts e fecha
async function pageReadBoosts() {
  const wait = (ms) => new Promise(r => setTimeout(r, ms));
  const close = async (modal) => {
    const x = [...modal.querySelectorAll('button, [role=button]')].find(b => /^[✕×xX]$/.test((b.innerText || '').trim()) || /fech|close/i.test(b.className + (b.getAttribute('aria-label') || '')));
    if (x) x.click();
    for (const t of [document, window]) t.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, bubbles: true }));
    for (let i = 0; i < 10 && modal.isConnected && modal.offsetParent; i++) await wait(150);
  };
  const out = {};
  // o botão da barra lateral muda de cara ("Bônus na Kick" / "Kick ao vivo · assista"); acha pelo jeito mais tolerante:
  // classe da plataforma (.twitch/.kick ou .tw-ativo/.kk-ativo) e, se não achar, pelo texto
  const achaBotao = (p) => {
    const bs = [...document.querySelectorAll('button')];
    return bs.find(b => b.classList.contains(p === 'twitch' ? 'tw-ativo' : 'kk-ativo'))
      || bs.find(b => b.classList.contains('tr-ativo') && b.classList.contains(p))
      || bs.find(b => b.offsetParent && (b.innerText || '').length < 40 && (p === 'twitch' ? /twitch/i : /kick/i).test(b.innerText || '') && /b[ôo]nus|ao vivo|assist/i.test(b.innerText || ''));
  };
  const visiveis = () => [...document.querySelectorAll('.vt-modal')].filter(m => m.offsetParent && m.querySelector('.kk-rec'));
  for (const [p, modalSel] of [['twitch', '.vt-modal.tw-modal'], ['kick', '.vt-modal.kk-modal']]) {
    const btn = achaBotao(p);
    if (!btn) { out[p] = { error: 'botão de bônus não encontrado (está logado no PokeIdle?)' }; continue; }
    let modal = document.querySelector(modalSel);
    if (!modal || !modal.offsetParent) btn.click();
    // aceita a janela da plataforma pela classe; se a classe mudou, a única janela de bônus visível
    const pega = () => { const m = document.querySelector(modalSel); if (m && m.offsetParent && m.querySelector('.kk-rec')) return m; const v = visiveis(); return v.length === 1 ? v[0] : null; };
    for (let i = 0; i < 25 && !(modal = pega()); i++) await wait(200);
    if (!modal) { out[p] = { error: 'janela de bônus não abriu' }; continue; }
    await wait(600); // deixa os tempos atualizarem
    out[p] = [...modal.querySelectorAll('.kk-rec')].map(e => {
      const estado = (e.querySelector('.kk-rec-estado')?.innerText || '').trim();
      return {
        name: (e.querySelector('.kk-rec-nome')?.innerText || '').trim(),
        active: e.classList.contains('ativo'),
        // ativo mostra "7h 4m"; inativo mostra "1H POR RESGATE"
        time: e.classList.contains('ativo') && !/resgate/i.test(estado) && /\d+\s*[hms]/i.test(estado) ? estado : null,
      };
    });
    await close(modal);
  }
  return out;
}

// Twitch, fase 1: abre o mercado, acha a recompensa, abre a tela de confirmação
async function pageTwitchPrepare({ title, cost, opcoes }) {
  const wait = (ms) => new Promise(r => setTimeout(r, ms));
  const sumBtn = document.querySelector('[data-test-selector="community-points-summary"] button');
  if (!sumBtn) return { error: 'botão de pontos não encontrado (logado na Twitch?)' };
  const num = (t) => { // "1.000", "1,000", "1,5 mil", "1.5K", "1,2 mi": o site muda o formato com o idioma
    const m = /^([\d.,]+)\s*(mil|mi|k|m)?$/i.exec(String(t || '').trim());
    if (!m) return null;
    const x = m[2] ? (/^(mi|m)$/i.test(m[2]) ? 1e6 : 1e3) : 1;
    const n = x > 1 ? parseFloat(m[1].replace(/,/g, '.')) : parseInt(m[1].replace(/[.,]/g, ''), 10);
    return isNaN(n) ? null : Math.round(n * x);
  };
  const balEl = document.querySelector('[data-test-selector="copo-balance-string"]'); // pontos (o outro número é bits)
  const nums = (balEl ? balEl.innerText : (sumBtn.innerText || '')).split('\n').map(t => t.trim()).filter(Boolean).map(num).filter(n => n != null);
  const balance = nums.length ? Math.max(...nums) : null;
  if (balance != null && balance < cost) return { error: 'poucos pontos', balance };
  const aberto = () => document.querySelector('[class*="reward-center__content"]');
  const itens = () => [...document.querySelectorAll('[class*="rewardListItem"]')];
  // o botão alterna: clicar de novo antes de o mercado desenhar (PC ou internet lentos) fecha o que acabou de abrir
  const abrirLista = async () => {
    for (let t = 0; t < 3 && !itens().length; t++) {
      if (!aberto()) sumBtn.click();
      for (let i = 0; i < 75 && !itens().length; i++) await wait(200);
    }
    for (let n = -1; n !== itens().length;) { n = itens().length; await wait(500); } // a lista pode chegar em partes
    return itens().length > 0;
  };
  const limpo = (t) => t.replace(/\s+/g, ' ').trim().toLowerCase();
  // preço que aparece no cartão (o canal pode cobrar diferente de 300/h)
  const precoDo = (el) => {
    return el.innerText.split('\n').map(num).find(n => n != null) ?? null;
  };
  // por que o Twitch travou o botão (espera, limite por live, recompensa pausada, pede texto…)
  const motivoDe = (pop) => {
    if (!pop) return '';
    if (pop.querySelector('textarea, input[type="text"]')) return 'a recompensa pede um texto';
    const ls = pop.innerText.split('\n').map(t => t.trim()).filter(Boolean);
    return ls.find(t => /espera|cooldown|limite|limit|dispon[íi]vel|esgot|pausad|paused|indispon|aguard|novamente|again|\d+:\d\d/i.test(t)) || '';
  };
  if (!await abrirLista()) {
    const viu = (aberto()?.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 90);
    if (aberto()) sumBtn.click();
    return { error: viu ? `o mercado abriu sem a lista (mostrou: "${viu}")` : 'o mercado de pontos não abriu a tempo', balance };
  }
  // 1h se o canal tiver; senão os pacotes (3h, 5h, 10h) que o saldo paga, do menor pro maior.
  // Se um vier com o botão travado, tenta o próximo.
  let achou = false, algumPago = false;
  const motivos = [];
  for (const o of opcoes) {
    if (!itens().length) await abrirLista();
    const item = itens().find(e => e.innerText.split('\n').some(t => limpo(t) === limpo(o.t)));
    if (!item) continue;
    achou = true;
    const preco = precoDo(item) ?? o.c;
    if (balance != null && balance < preco) continue;
    algumPago = true;
    (item.querySelector('button') || item).click();
    let pop = null, confirm = null;
    for (let i = 0; i < 40 && !(confirm && (!confirm.disabled || i > 12)); i++) { // travado: confere por uns 3 s antes de desistir
      await wait(250);
      pop = aberto();
      confirm = pop && [...pop.querySelectorAll('button')].filter(b => !b.closest('[class*="rewardListItem"]'))
        .find(b => /resgat|redeem|trocar|canjear|unlock|desbloque/i.test(b.innerText) || num(b.innerText) === preco);
      if (!confirm && motivoDe(pop) && !itens().length && i > 12) break;
    }
    if (confirm && !confirm.disabled) {
      window.__plConfirm = confirm;
      return { ok: true, balance, confirmText: confirm.innerText.trim(), horas: o.h, custo: preco };
    }
    motivos.push(`${o.h}h: ${confirm ? (motivoDe(pop) || 'botão desativado') : 'botão de confirmar não encontrado'}`);
    // volta pra lista: fecha e abre o mercado de novo
    if (aberto()) sumBtn.click();
    await wait(600);
  }
  if (aberto()) sumBtn.click();
  if (!achou) return { error: 'recompensa não encontrada neste canal', balance };
  if (!algumPago) return { error: 'poucos pontos para os pacotes deste canal', balance };
  return { error: 'resgate travado pelo canal (' + motivos.join('; ') + ')', travado: true, balance };
}

// Kick, fase 1
async function pageKickPrepare({ title, cost, opcoes }) {
  const wait = (ms) => new Promise(r => setTimeout(r, ms));
  const findPanel = () => {
    const h = [...document.querySelectorAll('*')].find(e => e.children.length === 0 && /^(pontos do canal|channel points|puntos del canal)$/i.test(e.textContent.trim()) && e.offsetParent);
    let p = h; for (let i = 0; i < 4 && p; i++) p = p.parentElement;
    return p;
  };
  // botão de pontos: primeiro botão numérico no canto inferior direito (perto do chat)
  // mesmo jeito da leitura de saldo: a fileira numérica mais de baixo, o da esquerda é o saldo
  const nums = [...document.querySelectorAll('button')]
    .filter(x => /^[\d.,]+\s*(mil|mi|k|m)?$/i.test((x.innerText || '').trim()) && x.getBoundingClientRect().width)
    .map(x => ({ x, r: x.getBoundingClientRect() }));
  const bottom = nums.length ? Math.max(...nums.map(n => n.r.top)) : 0;
  const ptsBtn = nums.filter(n => Math.abs(n.r.top - bottom) < 10).sort((a, c) => a.r.left - c.r.left)[0]?.x;
  if (!ptsBtn) return { error: 'botão de pontos não encontrado (logado na Kick?)' };
  const num = (t) => { // "1.000", "1,000", "1,5 mil", "1.5K", "1,2 mi": o site muda o formato com o idioma
    const m = /^([\d.,]+)\s*(mil|mi|k|m)?$/i.exec(String(t || '').trim());
    if (!m) return null;
    const x = m[2] ? (/^(mi|m)$/i.test(m[2]) ? 1e6 : 1e3) : 1;
    const n = x > 1 ? parseFloat(m[1].replace(/,/g, '.')) : parseInt(m[1].replace(/[.,]/g, ''), 10);
    return isNaN(n) ? null : Math.round(n * x);
  };
  const balance = num(ptsBtn.innerText) ?? NaN;
  if (!isNaN(balance) && balance < cost) return { error: 'poucos pontos', balance };
  let panel = findPanel();
  if (!panel) ptsBtn.click();
  // preço que aparece no cartão: o canal define (ex.: 3h por 600, não 3 × 300)
  const precoDo = (el) => {
    return el.innerText.split('\n').map(num).find(n => n != null) ?? null;
  };
  // 1h se o canal tiver; senão o menor pacote (3h, 5h, 10h) que o saldo paga
  const limpo = (t) => t.replace(/\s+/g, ' ').trim().toLowerCase();
  let item, escolha, achou = false;
  for (let i = 0, vistos = 0; i < 100 && !item && vistos < 10; i++) { // até 20 s; com a lista na tela, 2 s bastam
    await wait(200);
    panel = findPanel();
    const lista = [...(panel || document).querySelectorAll('button')].filter(b => b.offsetParent); // sem achar o painel pelo nome, o título da recompensa basta
    for (const o of opcoes) {
      const el = lista.find(b => b.innerText.split('\n').some(x => limpo(x) === limpo(o.t)));
      if (!el) continue;
      achou = true;
      const preco = precoDo(el) ?? o.c;
      if (isNaN(balance) || balance >= preco) { item = el; escolha = { ...o, c: preco }; break; }
    }
    if (panel && lista.some(b => b.innerText.includes('\n') && precoDo(b) != null)) vistos++;
  }
  if (!item) { ptsBtn.click(); return { error: achou ? 'poucos pontos para os pacotes deste canal' : 'recompensa não encontrada neste canal', balance }; }
  cost = escolha.c;
  const before = new Set(document.querySelectorAll('button'));
  item.click();
  const costTxt = cost.toLocaleString('pt-BR');
  let confirm = null;
  for (let i = 0; i < 40 && !(confirm && (!confirm.disabled || i > 12)); i++) {
    await wait(250);
    confirm = [...document.querySelectorAll('button')].filter(b => b.offsetParent && b !== item && !(before.has(b) && b.innerText.includes('\n')))
      .find(b => /resgat|redeem|confirm|trocar|canjear/i.test(b.innerText) || (!before.has(b) && [costTxt, cost.toLocaleString('en-US'), String(cost)].some(x => b.innerText.includes(x))));
  }
  if (!confirm) { ptsBtn.click(); return { error: 'botão de confirmar não encontrado', balance }; }
  if (confirm.disabled) { ptsBtn.click(); return { error: 'resgate travado pelo canal (botão desativado)', travado: true, balance }; }
  window.__plConfirm = confirm;
  window.__plClose = () => { if (findPanel()) ptsBtn.click(); };
  return { ok: true, balance, confirmText: confirm.innerText.trim(), horas: escolha.h, custo: escolha.c };
}

// fase 2 (as duas plataformas): clica em confirmar ou cancela
async function pageCommit(doIt) {
  const wait = (ms) => new Promise(r => setTimeout(r, ms));
  const btn = window.__plConfirm;
  window.__plConfirm = null;
  let motivo = '';
  // o site avisa o erro num textinho: só conta o que apareceu depois do clique
  const erros = () => [...document.querySelectorAll('p, span, div, h1, h2, h3, h4, li')].filter(e => !e.children.length && e.offsetParent &&
    /algo deu errado|something went wrong|n[ãa]o pode resgatar|cannot redeem|can't redeem|n[ãa]o tem pontos|insufficient|temporariamente pausado|temporarily paused/i.test(e.textContent));
  if (doIt && btn && btn.isConnected && !btn.disabled) {
    const antes = new Set(erros());
    btn.click();
    for (let i = 0; i < 10 && !motivo; i++) { await wait(250); motivo = erros().find(e => !antes.has(e))?.textContent.trim().slice(0, 160) || ''; }
    if (motivo) motivo = 'o site respondeu "' + motivo + '"';
  }
  else if (doIt) motivo = !btn ? 'a tela da recompensa não estava mais aberta' : !btn.isConnected ? 'a tela da recompensa fechou (a live recarregou?)' : 'o botão ficou desativado';
  const msg = (document.querySelector('[class*="reward-center__content"]')?.innerText || '').split('\n').slice(0, 4).join(' ');
  if (motivo) { if (window.__plClose) { window.__plClose(); window.__plClose = null; } return { clicked: false, motivo, msg }; }
  // fecha o mercado
  const tw = document.querySelector('[data-test-selector="community-points-summary"] button');
  if (tw && document.querySelector('[class*="reward-center__content"]')) tw.click();
  if (window.__plClose) { window.__plClose(); window.__plClose = null; }
  return { clicked: !!(doIt && btn), msg };
}

// ---------- lógica ----------

function parseTime(t) {
  if (!t) return 0;
  let s = 0;
  for (const [, n, u] of t.matchAll(/(\d+)\s*([hms])/gi)) s += +n * ({ h: 3600, m: 60, s: 1 })[u.toLowerCase()];
  return s;
}

function typeOf(name) {
  return Object.keys(BOOSTS).find(k => BOOSTS[k].match.test(name));
}

function askConfirm(text) {
  return new Promise((resolve) => {
    $('confirmText').textContent = text;
    $('confirmBox').hidden = false;
    const done = (v) => { $('confirmBox').hidden = true; clearTimeout(to); resolve(v); };
    const to = setTimeout(() => done(false), 120e3);
    $('confirmYes').onclick = () => done(true);
    $('confirmNo').onclick = () => done(false);
  });
}

// boosts de live da conta: vêm nos dados que o jogo já mandou (nada é aberto nem clicado)
function pageBoostsEu() {
  const e = window.__plEu;
  if (!e) return null;
  const agora = Date.now() - (window.__plDesvio || 0);
  const tempo = (ms) => { const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return h ? `${h}h ${m}m` : `${m}m ${s % 60}s`; };
  const de = (p) => { if (!p) return { error: 'desligado no jogo' }; if (!(p.vinculado ?? !!p.login)) return { error: 'conta não vinculada no PokeIdle' };
    return [['xp', 'XP'], ['captura', 'Capture Boost'], ['shiny', 'Shiny Boost']].map(([k, name]) => { const r = Number(p.bonus?.[k] || 0) - agora; return { name, time: r > 0 ? tempo(r) : null }; }); };
  return { twitch: de(e.twitch), kick: de(e.kick) };
}
async function readBoosts(manual = false) {
  if (!pokeWv) return false;
  const wv = pokeWv;
  let r = await runIn(wv, pageBoostsEu, null, 15e3).catch(() => null);
  // sem os dados, só a conferência pedida por você abre a tela de bônus do jogo
  if (!r && manual && !leveLigado(wv)) r = await withLock(wv, () => withDesktop(wv, () => runIn(wv, pageReadBoosts))).catch(() => null);
  boostState = r ? { ...r, at: new Date() } : { twitch: { error: 'a conta principal ainda não carregou' }, kick: { error: 'a conta principal ainda não carregou' }, at: new Date() };
  renderBoostTable();
  return !!r;
}

// a mesma falha no mesmo canal aparece uma vez só (volta a avisar depois de 12 h ou de um resgate)
const ditos = new Map();
function umaVez(p, k, msg, cor = 'err') { const id = `${p}:${k}|${msg.replace(/(?<![\p{L}\d_])[\d.,:]+/gu, '#')}`; if (Date.now() - (ditos.get(id) || 0) < 12 * 3600e3) return; ditos.set(id, Date.now()); blog(msg, cor, 'boost'); }
const esqueceDitos = (p, k) => { for (const id of ditos.keys()) if (id.startsWith(`${p}:${k}|`)) ditos.delete(id); };

// lê o saldo antes de abrir a recompensa. Página ainda carregando (ou deslogada) não mostra saldo: devolve null
const SALDO_ESPERA = 10e3, SEM_SALDO_MAX = 3, semSaldo = {};
async function saldoAgora(wv, p) {
  for (const fim = Date.now() + SALDO_ESPERA; ;) { const b = await runJa(wv, pageReadPoints, p, 8e3).catch(() => null); if (b != null || Date.now() >= fim) return b; await sleep(1500); }
}

// cada canal define o próprio preço (XP por 200, 300…). A lista vem da própria página, sem clicar em nada, e vale 1 h.
// cfg.precos: { canal: { at, xp: { 1: 200, 3: 600 }, … } } (horas -> pontos)
const PRECO_VALE = 3600e3;
const titulosDe = (k) => [1, 3, 5, 10].flatMap(h => [BOOSTS[k].title, BOOSTS[k].antigo].filter(Boolean).map(t => ({ h, t: h === 1 ? t : `${t} (${h}h)` }))); // 1h e os pacotes; alguns canais têm o nome antigo
function guardarPrecos(c, lista) {
  const limpo = (t) => String(t || '').replace(/\s+/g, ' ').trim().toLowerCase(), o = { at: Date.now() };
  for (const k of Object.keys(BOOSTS)) for (const { h, t } of titulosDe(k)) {
    const r = lista.find(x => x && !x.bits && x.ligada !== false && limpo(x.title) === limpo(t) && x.cost > 0);
    if (r) (o[k] ||= {})[h] ??= r.cost;
  }
  (cfg.precos ||= {})[key(c)] = o; save();
}
async function lerPrecos(wv, c) {
  if (Date.now() - (cfg.precos?.[key(c)]?.at || 0) < PRECO_VALE) return;
  const lista = await (c.platform === 'twitch' ? runJa(wv, pageTwitchRewards, null, 8e3) : runJa(wv, pageKickRewards, c.name.toLowerCase(), 8e3)).catch(() => null);
  if (Array.isArray(lista) && lista.length) guardarPrecos(c, lista); // não leu: continua com o último preço conhecido
}
// o menor preço que renova esse bônus no canal: { h, custo }. Sem preço conhecido, o de costume
function precoDe(c, k) {
  const l = Object.entries(cfg.precos?.[key(c)]?.[k] || {}).map(([h, custo]) => ({ h: +h, custo })).sort((a, b) => a.custo - b.custo || a.h - b.h);
  return l[0] || { h: 1, custo: custoComum(c.platform, k) };
}

// tenta resgatar numa página de canal já carregada. Retorna 'done' (resgatou ou você cancelou) ou 'skip' (tenta outro).
// v junta o que foi visto na rodada: { saldos: [{ c, s }], erro }
async function redeemOn(wv, channel, p, k, where, v) {
  const b = BOOSTS[k], ch = channel.name;
  let r;
  const guardados = cfg.precos?.[key(channel)]?.[k] || {}, opcoes = titulosDe(k).map(o => ({ ...o, c: guardados[o.h] ?? b.cost * o.h }));
  try { r = await prepararResgate(wv, p, { title: b.title, cost: Math.min(b.cost, precoDe(channel, k).custo), opcoes }); } // quem decide é o preço que está no cartão
  catch (e) { r = { error: 'a página não respondeu' }; }
  if (r.balance != null && window.setPoints) { setPoints(channel, r.balance); save(); }
  if (r.error) {
    // canal travou esse boost (espera, limite por live…): deixa ele de lado por 30 min só pra esse boost
    if (r.travado) travados[p + ':' + k + ':' + key(channel)] = Date.now() + CHANNEL_BLOCK;
    if (/^poucos pontos/.test(r.error)) { // faltar ponto não é erro: vai para a linha da espera
      if (/pacotes/.test(r.error) && cfg.precos?.[key(channel)]) cfg.precos[key(channel)].at = 0; // o preço subiu: lê de novo
      if (r.balance != null && !v.saldos.some(x => x.c === ch)) v.saldos.push({ c: ch, s: r.balance });
      if (/pacotes/.test(r.error)) travados[p + ':' + k + ':' + key(channel)] = Date.now() + CHANNEL_BLOCK; // só vende pacotes maiores
      return 'skip';
    }
    v.erro++;
    umaVez(p, k, `${ch} (${platName(p)}${where}): ${r.error}${r.balance != null ? ` · saldo ${r.balance}` : ''}${r.travado ? ' · tento de novo em 30 min' : ''}`);
    return 'skip';
  }
  const horas = r.horas || 1, custo = r.custo || b.cost, reserva = Number(cfg.settings.boost.reserva) || 0;
  if (reserva && r.balance != null && r.balance - custo < reserva) { // pontos guardados pra sorteio
    await runJa(wv, pageCommit, false).catch(() => {});
    travados[p + ':' + k + ':' + key(channel)] = Date.now() + CHANNEL_BLOCK;
    return 'skip';
  }
  const text = `Resgatar ${b.label} ${horas}h (${custo} pontos) no canal ${ch} da ${platName(p)}${where}? Saldo: ${r.balance ?? '?'}`;
  const ok = cfg.settings.boost.confirm ? await askConfirm(text) : true;
  const res = await runJa(wv, pageCommit, ok).catch(() => ({ clicked: false, motivo: 'a página não respondeu' }));
  if (!ok) { umaVez(p, k, `Resgate de ${b.label} em ${ch} cancelado.`, ''); attempts[p + ':' + k] = { at: Date.now(), channelKey: null }; return 'done'; }
  if (res.clicked) {
    esqueceDitos(p, k); bonusResgatado(p, k, { canal: ch, horas, custo });
    avisar('bonus', 'Bônus resgatado', `${b.label} ${horas}h em ${ch} (${platName(p)}) por ${custo} pontos.`, { everyMin: 0 });
    if (window.statsBoost) statsBoost(b.label, ch, p, custo);
    attempts[p + ':' + k] = { at: Date.now(), channelKey: key(channel), channel: ch };
    if (r.balance != null && window.setPoints) { setPoints(channel, r.balance - custo); save(); renderList(); }
    return 'done';
  }
  const recusou = /o site respondeu/.test(res.motivo); // o clique saiu e o site recusou: dá um tempo nesse canal
  if (recusou) travados[p + ':' + k + ':' + key(channel)] = Date.now() + CHANNEL_BLOCK;
  v.erro++;
  umaVez(p, k, `Não consegui resgatar em ${ch}${res.motivo ? ': ' + res.motivo : ''}. ${recusou ? 'Tento de novo em 30 min.' : 'Nenhum ponto foi gasto.'}`);
  return 'skip';
}

async function tryRedeem(p, k) {
  const b = BOOSTS[k], reserva = Number(cfg.settings.boost.reserva) || 0, v = { saldos: [], erro: 0 };
  // 1º: as lives abertas na grade
  const abertas = slots[p].filter(s => s.channel && s.wv), cands = abertas.filter(s => livre(p, k, s.channel)); let carregando = false;
  for (const s of cands) {
    const id = key(s.channel), saldo = await saldoAgora(s.wv, p);
    if (saldo == null) { // tenta de novo na próxima, em silêncio; se continuar, vai pelo outro jeito, que diz o motivo
      semSaldo[id] = (semSaldo[id] || 0) + 1; if (semSaldo[id] < SEM_SALDO_MAX) { carregando = true; continue; }
    } else {
      delete semSaldo[id]; await lerPrecos(s.wv, s.channel);
      const alvo = precoDe(s.channel, k).custo + reserva; v.saldos.push({ c: s.channel.name, s: saldo, a: alvo }); if (window.setPoints) { setPoints(s.channel, saldo); save(); }
      if (saldo < alvo) continue;
    }
    if (await redeemOn(s.wv, s.channel, p, k, '', v) === 'done') return;
  }
  // 2º: qualquer outro canal da lista com saldo suficiente (mesmo offline), numa aba escondida
  if (await tryRedeemElsewhere(p, k, v)) return;
  if (carregando && !v.erro && !v.saldos.length) return; // as páginas ainda não mostraram nada: não dá para dizer que faltam pontos
  const motivo = v.erro ? 'canal' : v.saldos.length ? 'pontos' : abertas.length ? 'descanso' : 'live';
  if (!esperar(p, k, { motivo, saldos: v.saldos, alvo: custoComum(p, k) + reserva, reserva })) return; // já estava esperando: a linha foi atualizada, sem outro aviso
  avisar('bonus', motivo === 'pontos' ? 'Bônus sem pontos' : 'Bônus sem renovar', `${b.label} acabou na ${platName(p)} e ${motivo === 'pontos' ? 'nenhum canal tem pontos suficientes' : 'nenhum canal conseguiu renovar'}. Continuo tentando.`, { key: 'nopts:' + p + k, everyMin: 60, cor: 'err' });
}

async function tryRedeemElsewhere(p, k, v) {
  const open = new Set(slots[p].filter(s => s.channel).map(s => key(s.channel)));
  const cands = cfg.channels
    .filter(c => c.platform === p && !open.has(key(c)) && livre(p, k, c))
    .map(c => ({ c, bal: window.pointsOf ? pointsOf(c)?.balance : null }))
    .filter(x => x.bal != null && x.bal >= precoDe(x.c, k).custo + (Number(cfg.settings.boost.reserva) || 0))
    .sort((x, y) => y.bal - x.bal)
    .slice(0, 5);
  if (!cands.length) return false;
  const wv = makeScanner('redeemHidden');
  try {
    await new Promise(r => { wv.addEventListener('dom-ready', r, { once: true }); wv.src = 'about:blank'; });
    for (const { c } of cands) {
      await Promise.race([wv.loadURL(urlOf(c)).catch(() => { /* redireciona mas carrega */ }), sleep(20e3)]);
      // espera a página montar o saldo antes de abrir o mercado
      let ready = null;
      for (let i = 0; i < 14 && ready == null; i++) {
        await sleep(1500);
        ready = await runJa(wv, pageReadPoints, p, 8e3).catch(() => null);
      }
      if (ready == null) { v.erro++; umaVez(p, k, `${c.name} (${platName(p)}): a página não carregou o saldo.`); continue; }
      await lerPrecos(wv, c); if (ready < precoDe(c, k).custo + (Number(cfg.settings.boost.reserva) || 0)) { setPoints(c, ready); save(); continue; }
      if (await redeemOn(wv, c, p, k, ', aba escondida', v) === 'done') return true;
    }
    return false;
  } finally {
    document.getElementById('redeemHidden')?.remove();
  }
}

// fecha as esperas de bônus que voltaram por fora ou que você desligou
const naOutland = () => !!tileInfo[cfg.settings.pokeMain]?.outland;
function reverEsperas() {
  esperasRever((p, k) => {
    if (!autoDe(p) || !cfg.settings.boost[k]) return 'desligado';
    const list = boostState[p]; if (!Array.isArray(list)) return null; // a conta principal ainda não carregou
    if (list.find(x => typeOf(x.name) === k && parseTime(x.time) > RENOVAR)) return 'ativo';
    return k !== 'xp' && naOutland() ? 'outland' : null;
  });
}

let outlandAvisado = false;
async function boostCycle(manual = false) {
  if (boostBusy || (window.__plPause && !manual)) return;
  if (!manual && !PLATFORMS.some(autoDe)) return; // desligado: não confere, não abre nada e não gasta pontos
  boostBusy = true;
  $('bCheck').disabled = true;
  try {
    await readBoosts(manual);
    reverEsperas();
    const s = cfg.settings.boost;
    for (const p of ['twitch', 'kick']) {
      const list = boostState[p];
      if (!Array.isArray(list)) continue;
      // confere resgates anteriores
      for (const k of Object.keys(BOOSTS)) {
        const a = attempts[p + ':' + k];
        if (!a || !a.channelKey) continue;
        // conta como resgatado só se passou dos 15 min (o resgate soma ao tempo que ainda restava)
        const active = list.find(x => typeOf(x.name) === k && parseTime(x.time) > RENOVAR);
        if (active) { if (!bonusConferido(p, k, true)) blog(`${BOOSTS[k].label} na ${platName(p)} ativo: ${active.time}.`, 'ok'); delete attempts[p + ':' + k]; }
        else if (Date.now() - a.at > ATTEMPT_WAIT) {
          if (!bonusConferido(p, k, false)) blog(`O resgate em ${a.channel} não apareceu no PokeIdle. Pausando esse canal por 30 min.`, 'err');
          blocked[a.channelKey] = Date.now() + CHANNEL_BLOCK;
          delete attempts[p + ':' + k];
        }
      }
      if (!autoDe(p)) continue;
      // na Outland não rola shiny e os drops não dependem de captura: Shiny e Captura seriam pontos jogados fora
      const outland = naOutland();
      if (outland && !outlandAvisado) { outlandAvisado = true; blog('Principal na Outland: pulando Shiny Boost e Captura (lá eles não rendem nada). Só o XP continua.', '', 'boost'); }
      if (!outland) outlandAvisado = false;
      // acabados e marcados, do mais barato pro mais caro
      const expired = Object.keys(BOOSTS)
        .filter(k => s[k] && !list.find(x => typeOf(x.name) === k && parseTime(x.time) > RENOVAR)) // acabou ou faltam 15 min
        .filter(k => !(outland && (k === 'lure' || k === 'capture')))
        .filter(k => !(attempts[p + ':' + k] && Date.now() - attempts[p + ':' + k].at < ATTEMPT_WAIT))
        .sort((a, b) => BOOSTS[a].cost - BOOSTS[b].cost);
      if (expired.length) await tryRedeem(p, expired[0]); // um por rodada
    }
  } finally {
    boostBusy = false;
    $('bCheck').disabled = false;
  }
}

// Hub: até 4 contas do PokeIdle, cada uma com sessão própria (persist:<id>), com o navegador
// padrão (sem trocar o user agent) pra verificação da Cloudflare funcionar normalmente.
// A conta principal é a que tem Twitch/Kick vinculadas: é dela que o resgate lê os boosts.
const MAX_ACCOUNTS = 4;
const pokeViews = {}; // id -> webview
let pokePreloadUrl = null, huntExtInfo = null;

// uma automação por vez em cada aba do jogo (boost e hunt não se atropelam)
const wvLocks = new Map();
function withLock(wv, fn) {
  const prev = wvLocks.get(wv) || Promise.resolve();
  const usar = async () => { // enquanto uma automação usa a conta, a página volta a ser desenhada de verdade
    const t = wv.closest?.('.ptile');
    t?.classList.add('usando');
    try { return await fn(); } finally { t?.classList.remove('usando'); }
  };
  const next = prev.then(usar, usar);
  wvLocks.set(wv, next.catch(() => {}));
  return next;
}

// info de cada conta, lida de dentro do jogo (usa o "estado" que a /hunt escuta; senão, a tela)
async function pageTileInfo() {
  const LEVE = window.__plLeve ? window.__plLeve.resumo() : null; // modo leve: os números da sessão vêm da conexão
  const vis = (e) => e && e.offsetParent;
  const PIH = window.__pokeidleHunt;
  if (PIH && PIH.on && !window.__plEuHook) { window.__plEuHook = true; PIH.on('estado', (e) => { window.__plEu = e; if (e?.servidorAgora) window.__plDesvio = Date.now() - e.servidorAgora; }); }
  // lista de hunts do "welcome" (slug -> área), pra saber se a hunt atual é da Outland
  if (PIH && PIH.on && !window.__plWelHook) {
    window.__plWelHook = true;
    PIH.on('welcome', (m) => {
      const areas = {};
      const walk = (o, d) => {
        if (!o || typeof o !== 'object' || d > 4) return;
        if (Array.isArray(o)) { for (const h of o) if (h && h.slug && h.area) areas[h.slug] = h.area; else walk(h, d + 1); return; }
        for (const k of Object.keys(o)) walk(o[k], d + 1);
      };
      walk(m, 0);
      window.__plAreas = areas;
      const hunts = {}; // slug -> nome e nível (pra mostrar a hunt mesmo com o jogo em Ultra)
      for (const h of (Array.isArray(m.hunts) ? m.hunts : [])) if (h && h.slug) hunts[h.slug] = { nome: h.nome || h.name || h.titulo || null, nivel: h.nivel ?? h.level ?? null };
      window.__plHunts = hunts;
      if (Array.isArray(m.catalogoBolas)) window.__plBolas = m.catalogoBolas.map(b => ({ id: b.id, nome: b.nome || b.name || ('Bola ' + b.id) }));
    });
  }
  const eu = window.__plEu || {};
  const area = eu.huntSlug && window.__plAreas ? window.__plAreas[eu.huntSlug] || null : null;
  const pk = (eu.pokemons || []).find(p => p.id === eu.activeId);
  // uma passada só pelos textos da página: primeiro o texto, e só no que interessa a pergunta "está visível?", que é a cara
  const LOGAR = /^LOGAR$/i, OUTRA = /desconecta a outra sess|sess[ãa]o foi pausada|conta aberta em outro/i, RECONN = /reconectando|conex[ãa]o perdida/i, HUNT = /^.+ · nível \d+$/, HORA = /^\d+:\d{2}:\d{2}$/;
  const folhas = [], tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = tw.nextNode(), ant = null; n; n = tw.nextNode()) {
    const e = n.parentElement;
    if (!e || e === ant || e === document.body || e.children.length) continue;
    ant = e;
    const t = e.textContent, c = t.trim();
    if ((LOGAR.test(c) || HUNT.test(c) || HORA.test(c) || OUTRA.test(t) || RECONN.test(t)) && vis(e)) folhas.push(e);
  }
  const leafs = () => folhas;
  const huntLeaf = leafs().find(e => HUNT.test(e.textContent.trim()));
  const ultra = document.documentElement.classList.contains('modo-ultra');
  const uLinha = (k) => { const el = document.querySelector(`#ultra [data-u="${k}"]`); return el ? [el.querySelector('b')?.textContent || '', el.querySelector('small')?.textContent || ''] : null; };
  const huntUltra = (() => { const h = eu.huntSlug && window.__plHunts?.[eu.huntSlug]; return h && h.nome ? `${h.nome}${h.nivel != null ? ` (${h.nivel})` : ''}` : null; })();
  const card = document.getElementById('ativo-card');
  const pkTxt = card && card.innerText.match(/^\s*(\S+)[\s\S]*?Nv\s*(\d+)/);
  const login = !!leafs().find(e => LOGAR.test(e.textContent.trim()));
  const outra = !!leafs().find(e => OUTRA.test(e.textContent));
  const reconn = !!leafs().find(e => RECONN.test(e.textContent));
  const firstNum = (o, ks) => { for (const k of ks) if (o && typeof o[k] === 'number') return o[k]; return null; };
  // "Achados · hunt": contadores de shiny vistos / capturados (o número some quando é zero)
  const shinySlot = (re) => {
    const s = [...document.querySelectorAll('.eco-slot-shiny')].find(e => re.test(e.title || e.getAttribute('aria-label') || e.innerText));
    if (!s) return null;
    const n = parseInt((s.innerText.match(/\d+/) || ['0'])[0], 10);
    return isNaN(n) ? 0 : n;
  };
  // painel da sessão: "XP TREINADOR / 90.024.282 / 27.300.065/h", "LUCRO LÍQUIDO / ...", "ABATES", "CAPTURAS"
  const kpis = [...document.querySelectorAll('.eco-kpi')].map(k => k.innerText.split('\n').map(x => x.trim()).filter(Boolean)).filter(k => k.length);
  // tempo da sessão: "3:18:30 caçando" (não confundir com o relógio do evento, que também é h:mm:ss)
  const sess = leafs().find(e => HORA.test(e.textContent.trim()) && /ca[çc]ando/i.test(e.parentElement?.innerText || ''));
  if (ultra) { // no Ultra a tela do jogo some: os números vêm da caixa dele
    const x = [['XP TREINADOR', 'xpTreinador'], ['XP POKEMON', 'xpPokemon'], ['LUCRO LÍQUIDO', 'gold']].map(([r, k]) => { const v = uLinha(k); return v ? [r, ...v] : null; }).filter(Boolean);
    kpis.splice(0, kpis.length, ...x);
  }
  return {
    ultra,
    kpis,
    session: sess ? sess.textContent.trim() : null,
    shinySeen: ultra ? Number(document.querySelector('#ultra [data-u="shiniesVistos"]')?.textContent.replace(/\D/g, '') || 0) : shinySlot(/vistos/i),
    shinyCaught: ultra ? Number(document.querySelector('#ultra [data-u="shinies"]')?.textContent.replace(/\D/g, '') || 0) : shinySlot(/capturados|pegos/i),
    tx: firstNum(eu, ['xp', 'exp', 'experiencia', 'xpTotal']),
    px: firstNum(pk, ['xp', 'exp', 'experiencia', 'xpTotal']),
    reconn,
    trainer: eu.nome || eu.username || eu.name || null,
    tlvl: eu.level ?? eu.nivel ?? eu.lvl ?? null,
    pct: eu.xpProximo > eu.xpNivel ? Math.max(0, Math.min(1, ((eu.xp ?? 0) - eu.xpNivel) / (eu.xpProximo - eu.xpNivel))) : null, // quanto falta pro próximo nível
    pkId: pk?.speciesId ?? null, pkShiny: !!pk?.shiny,
    // contadores da sessão (o jogo e o modo leve gravam no mesmo lugar)
    achados: (() => { try { return eu.nick ? JSON.parse(localStorage.getItem('sessao-hunt:' + eu.nick.toLowerCase()) || 'null') : null; } catch { return null; } })(),
    pk: pk ? pk.nome : (pkTxt ? pkTxt[1] : null),
    plvl: pk ? pk.level : (pkTxt ? +pkTxt[2] : null),
    hunt: huntLeaf ? huntLeaf.textContent.trim().replace(/ · nível (\d+)$/, ' ($1)') : huntUltra,
    login, outra,
    area, outland: area === 'outland',
    // pokémon em campo e o estoque que a automação usa pra levantar ele (só leitura; nada é comprado)
    hp: pk && typeof pk.hp === 'number' ? pk.hp : null,
    hpMax: pk && typeof pk.maxHp === 'number' ? pk.maxHp : null,
    noCentro: !!eu.noCentro,
    revives: eu.items ? ((eu.automation?.reviveIds?.length ? eu.automation.reviveIds : [205, 206]).reduce((t, k) => t + Number(eu.items[k] || 0), 0)) : null,
    pocoes: eu.items ? ((eu.automation?.potionIds?.length ? eu.automation.potionIds : [200, 201, 202, 203, 204, 207]).reduce((t, k) => t + Number(eu.items[k] || 0), 0)) : null,
    // pokebolas: quantas tem de cada uma e quais a automação de captura usa (sem bola, a captura para)
    bolas: eu.balls ? (window.__plBolas || Object.keys(eu.balls).map(id => ({ id: +id, nome: 'Bola ' + id }))).map(b => ({
      id: b.id, nome: b.nome, qtd: Number(eu.balls[b.id] || 0), usa: (eu.automation?.ballIds || []).includes(b.id),
    })) : null,
    loja: window.__plLoja?.bolas.filter(b => b.preco > 0).map(b => [b.nome, b.preco]) || null,
    autoBola: eu.automation ? !!(eu.automation.autoBallSemParar || eu.automation.autoBallAteCapturar || eu.automation.autoBall) : null,
    // revives e poções, um por um (quantos tem e se a automação usa)
    suprimentos: eu.items ? [[205, 'Revive', 'revive'], [206, 'Max Revive', 'revive'], [200, 'Small Potion', 'pocao'], [201, 'Great Potion', 'pocao'],
      [202, 'Ultra Potion', 'pocao'], [203, 'Hyper Potion', 'pocao'], [204, 'Ultimate Potion', 'pocao'], [70070, 'Golden Potion', 'pocao'], [207, 'Medicine', 'pocao']]
      .map(([id, nome, tipo]) => ({ id, nome, tipo, qtd: Number(eu.items[id] || 0),
        usa: (tipo === 'revive' ? eu.automation?.reviveIds : eu.automation?.potionIds)?.includes(id) || false }))
      .filter(x => x.qtd > 0 || x.usa) : null,
    autoRevive: eu.automation ? !!eu.automation.autoRevive : null,
    autoPocao: eu.automation ? !!eu.automation.autoPotion : null,
    gold: typeof eu.gold === 'number' ? eu.gold : null,
    orbs: typeof eu.orbs === 'number' ? eu.orbs : null,
    diamonds: typeof eu.diamonds === 'number' ? eu.diamonds : null,
    // o que vale gema no Mercado: tokens, fragmentos e tickets (ids do jogo)
    items: eu.items ? Object.fromEntries([70000, 70011, 70013, 70012, 70014, 70015, 70017, 70090, 70095, 40530, 59194]
      .map(k => [k, Number(eu.items[k] || 0)])) : null,
    // pedras de evolução (vendem no Mercado, em ouro)
    pedras: eu.items ? Object.fromEntries([2, 23, 28, 31, 40, 45, 49, 53, 66, 71, 76, 87, 106, 109, 133, 139, 142, 209]
      .map(k => [k, Number(eu.items[k] || 0)]).filter(([, n]) => n > 0)) : null,
    casas: Array.isArray(eu.casa?.lista) ? eu.casa.lista.map(c => ({ id: c.id, rar: c.raridade || null, anunciada: !!c.anunciada })) : null,
    bikes: Array.isArray(eu.bicicleta?.lista) ? eu.bicicleta.lista.map(c => ({ id: c.id, rar: c.raridade || null, anunciada: !!c.anunciada })) : null,
    // shinies da conta: quantos tem e os mais recentes
    shinyTotal: Array.isArray(eu.pokemons) ? eu.pokemons.filter(p => p.shiny).length : null,
    shinyRecentes: Array.isArray(eu.pokemons) ? eu.pokemons.filter(p => p.shiny).sort((a, b) => (b.id || 0) - (a.id || 0)).slice(0, 6)
      .map(p => ({ id: p.id, esp: p.speciesId ?? null, nome: p.nome || p.name || '?', nivel: p.level ?? null, pot: p.potencia ?? null })) : null,
    ...(LEVE || {}),
  };
}

const tileInfo = {}; // id -> último info

// recuperação: página travada/sem resposta ou "reconectando" por mais de 2 min = recarrega.
// "aberta em outro lugar" e "faça login" só avisam (recarregar roubaria a sessão de onde você abriu).
const pokeHealthState = {};
const POKE_DEAD_RELOAD = 2 * 60e3;
function pokeHealth(id, wv, i) {
  const h = (pokeHealthState[id] ||= {});
  const name = accName(id);
  const bad = !i || i.reconn;
  if (bad) h.since ||= Date.now(); else h.since = null;
  // conta aberta em outro lugar (celular, outro PC): o app NÃO recarrega sozinho, senão tomaria a conta
  // de volta e derrubaria quem está jogando lá. Só volta quando você pedir (⟳ no quadro ou "Voltar a jogar no PC").
  if (i?.outra) h.emOutroLugar = true;
  else if (i && i.hunt && !i.reconn) h.emOutroLugar = false;
  if (h.since && !h.emOutroLugar && Date.now() - h.since > POKE_DEAD_RELOAD) {
    h.since = null;
    blog(`${name}: o jogo ${i ? 'ficou reconectando' : 'parou de responder'} por 2 min. Recarregando.`, 'err');
    avisar('conta', 'Conta caiu', 'O jogo travou e foi recarregado.', { conta: name, key: 'dead:' + id });
    wv.reload();
  }
  if (i?.outra && !h.outra) { blog(`${name}: aberta em outro lugar. Clique ⟳ no quadro pra voltar a jogar aqui.`, 'err'); avisar('conta', 'Conta parou', 'aberta em outro lugar (outro navegador ou aparelho). Recarregue quando quiser voltar.', { conta: name, key: 'outra:' + id }); }
  if (i?.login && !h.login) avisar('login', 'Login expirado', 'o PokeIdle está na tela de login.', { conta: name, key: 'login:' + id });
  h.outra = !!i?.outra; h.login = !!i?.login;
  shinyCheck(id, i);
}

// volta a jogar no PC uma conta que foi aberta em outro lugar (botão do Início ou ⟳ do quadro)
function pageJogarAqui() {
  if (window.__plLeve) { window.__plLeve.voltarAqui(); return true; }
  const b = [...document.querySelectorAll('button, [role=button], a')].find(x => x.offsetParent && /^\s*jogar aqui\s*$/i.test(x.innerText || ''));
  if (b) { b.click(); return true; }
  return false;
}
// muda o jeito de escolher a hunt de uma conta (quadro da conta e primeira abertura usam esta mesma função)
// modo: off · xp · ouro · shiny · outland · topcatch · pokemon (com o nome em alvo)
window.mudarHunt = function (id, modo, alvo) {
  const a = cfg.settings.pokeAccounts.find(x => x.id === id);
  if (!a) return { ok: false, msg: 'conta não encontrada' };
  if (!['off', 'xp', 'ouro', 'shiny', 'outland', 'topcatch', 'pokemon'].includes(modo)) return { ok: false, msg: 'modo inválido' };
  if (modo === 'pokemon') {
    const nome = String(alvo ?? '').replace(/[^\p{L}\p{N} .'’:-]/gu, '').trim().slice(0, 40);
    if (!nome && !a.alvo) return { ok: false, msg: 'digite o nome do Pokémon' };
    if (nome) a.alvo = nome;
  }
  const mudou = a.focus !== modo || modo === 'pokemon';
  a.focus = modo; save();
  if (mudou && typeof huntState !== 'undefined' && huntState[id]) { huntState[id].pending = null; huntState[id].ultima = null; huntState[id].tc = null; huntState[id].falhas = 0; }
  pintarHunt(a);
  blog(`${a.name}: hunt ${modo === 'off' ? 'manual' : modo === 'pokemon' ? `farmando ${a.alvo}` : modo === 'topcatch' ? 'no Top Catch, um por vez a partir de Kanto' : modo === 'outland' ? 'na maior Outland liberada, na hunt com mais XP/h' : 'automática por ' + modo}.`, '', 'hunt');
  if (modo !== 'off' && window.huntCheckAccount) window.huntCheckAccount(id, true); // não espera: a troca pode levar um minuto
  renderPokeCards();
  return { ok: true };
};

window.retomarConta = async function (id) {
  const wv = pokeViews[id];
  if (!wv) return { ok: false, msg: 'conta não está aberta no app' };
  if (pokeHealthState[id]) { pokeHealthState[id].emOutroLugar = false; pokeHealthState[id].since = null; }
  let clicou = false;
  try { clicou = await runIn(wv, pageJogarAqui, null, 10e3); } catch { /* recarrega abaixo */ }
  if (!clicou) { try { wv.reload(); } catch { wv.src = urlDaConta(cfg.settings.pokeAccounts.find(a => pokeViews[a.id] === wv) || {}); } }
  blog(`${accName(id)}: voltou a jogar no PC${clicou ? '' : ' (jogo recarregado)'}.`, 'ok', 'conta');
  return { ok: true };
};

// alerta de shiny: os contadores do jogo subiram (zeram ao trocar de hunt, então só conta aumento)
const shinyLast = {};
function shinyCheck(id, i) {
  if (!i || i.login || i.outra) return;
  const prev = shinyLast[id];
  const cur = { seen: i.shinySeen, caught: i.shinyCaught, hunt: i.hunt, ultra: i.leve ? 'leve' : !!i.ultra };
  shinyLast[id] = cur;
  if (!prev || prev.ultra !== cur.ultra) return; // primeira leitura, ou trocou entre normal e Ultra (contadores diferentes): só guarda
  const name = accName(id), onde = i.hunt ? ` em ${i.hunt}` : '';
  if (cur.caught != null && prev.caught != null && cur.caught > prev.caught) {
    const n = cur.caught - prev.caught;
    blog(`✨ ${name}: ${n > 1 ? n + ' shinies capturados' : 'SHINY CAPTURADO'}${onde}!`, 'ok');
    avisar('shiny', n > 1 ? `${n} shinies capturados` : 'Shiny capturado', i.hunt ? `Na hunt de ${i.hunt}.` : 'Veja na conta.', { conta: name, everyMin: 0 });
    if (window.statsShiny) statsShiny(name, i.hunt, 'capturado', n);
  } else if (cur.seen != null && prev.seen != null && cur.seen > prev.seen) {
    const n = cur.seen - prev.seen;
    blog(`✨ ${name}: ${n > 1 ? n + ' shinies apareceram' : 'apareceu um SHINY'}${onde}!`, 'ok');
    avisar('shinyVisto', n > 1 ? `${n} shinies apareceram` : 'Shiny apareceu', i.hunt ? `Na hunt de ${i.hunt}.` : 'Veja na conta.', { conta: name, everyMin: 0 });
    if (window.statsShiny) statsShiny(name, i.hunt, 'visto', n);
  }
}
// farm parada: pokémon em campo desmaiado por mais de 1 min (normalmente acabou revive/poção). Só avisa.
const PARADA_APOS = 60e3;
const mortoDesde = {};
function farmParada(id, i) {
  if (!i || i.login || i.outra || i.hp == null) { delete mortoDesde[id]; return null; }
  if (i.hp > 0) {
    if (mortoDesde[id]?.avisado) blog(`${accName(id)}: o pokémon voltou a lutar. Farm rodando de novo.`, 'ok', 'conta');
    delete mortoDesde[id];
    return null;
  }
  const m = (mortoDesde[id] ||= { t: Date.now() });
  if (Date.now() - m.t < PARADA_APOS) return null;
  const faltam = [i.revives === 0 ? 'revives' : null, i.pocoes === 0 ? 'poções' : null].filter(Boolean);
  const motivo = faltam.length ? `sem ${faltam.join(' e ')}` : 'pokémon desmaiado';
  if (!m.avisado) {
    m.avisado = true;
    blog(`${accName(id)}: farm PARADA. O pokémon em campo morreu e está ${motivo}. Compre ${faltam.length ? faltam.join('/') : 'revive/poção'} no Market do jogo.`, 'err', 'conta');
    avisar('parada', 'Farm parada', motivo + '.', { conta: accName(id) });
  }
  return { desde: m.t, motivo };
}
// pokebolas da captura automática acabaram: só avisa (o app não compra nada)
const bolasAvisadas = {};
function avisoBolas(id, i) {
  if (!i.bolas || !i.autoBola || i.login || i.outra) return;
  const usadas = i.bolas.filter(b => b.usa);
  const total = (usadas.length ? usadas : i.bolas).reduce((t, b) => t + b.qtd, 0);
  if (total === 0 && reporCuida(id, i, 'bola')) return; // a compra automática resolve
  if (total === 0 && !bolasAvisadas[id]) {
    bolasAvisadas[id] = true;
    const nomes = (usadas.length ? usadas : i.bolas).map(b => b.nome).join(', ');
    blog(`${accName(id)}: acabaram as pokebolas da captura automática (${nomes}). A captura parou; compre no Market do jogo.`, 'err', 'conta');
    avisar('parada', 'Acabaram as pokebolas', 'a captura automática parou.', { conta: accName(id) });
  } else if (total > 0) bolasAvisadas[id] = false;
}
async function refreshTileInfo() {
  for (const [id, wv] of Object.entries(pokeViews)) {
    let i;
    try { i = await runIn(wv, pageTileInfo); } catch { i = null; }
    if (pokeViews[id] !== wv) continue; // a conta foi fechada no meio da leitura
    if (i) i.parada = farmParada(id, i);
    if (i) avisoBolas(id, i);
    if (i && window.reporConta) reporConta(id, i); // roda sozinha (tem trava por conta)
    if (i) i.lidoEm = Date.now();
    tileInfo[id] = i;
    pokeHealth(id, wv, i);
    if (i && window.statsAccount) statsAccount(id, i);
    if (i && !i.login && !i.outra && window.statsShinyNovos) statsShinyNovos(id, i);
    const tile = wv.closest('.ptile');
    if (!tile) continue;
    const el = tile.querySelector('.tinfo');
    if (!i) el.textContent = 'carregando…';
    else if (i.login) el.innerHTML = `<span class="pc-warn">${ic('lock')}deslogada</span>`;
    else if (i.outra) el.innerHTML = `<span class="pc-warn">${ic('alert')}aberta em outro lugar</span>`;
    else if (i.parada) el.innerHTML = `<span class="pc-warn">${ic('alert')}farm parada: ${i.parada.motivo}</span>`;
    else el.innerHTML = [i.tlvl != null ? `treinador ${fmt(i.tlvl)}` : '', i.pk ? `${i.pk} Nv ${fmt(i.plvl)}` : '', i.hunt ? `${ic('pin')}${i.hunt}` : '',
      // sempre visível: shinies vistos/pegos; "—" = o bloco "Achados · Hunt" não foi encontrado nessa conta
      `<span class="shn">${ic('sparkles')}${(i.shinySeen == null && i.shinyCaught == null) ? '—' : `${i.shinySeen || 0}/${i.shinyCaught || 0}`}</span>`].filter(Boolean).join('<span class="sep">·</span>');
    el.title = el.textContent + (i && !i.login && !i.outra ? '  (estrela = shinies vistos/pegos nessa hunt)' : '');
    tile.querySelector('.sdot').className = 'sdot ' + (!i ? '' : i.login || i.outra || i.parada ? 'bad' : i.reconn ? 'warn' : 'ok');
  }
  renderPokeChips();
  renderPokeCards();
}

// ↻ confere a hunt da conta na hora
async function checkNowAccount(id) {
  const a = cfg.settings.pokeAccounts.find(x => x.id === id);
  if (!a.focus || a.focus === 'off') blog(`${a.name}: a hunt está no manual. Escolha XP, Ouro, Shiny, Outland, Top Catch ou um Pokémon no menu da conta.`, '', 'hunt');
  else await window.huntCheckAccount(id, true);
  await refreshTileInfo();
}

// layout: 'grid' (2×2), 'main3' (uma grande + as outras do lado), 'focus' (só a selecionada)
function applyPokeLayout() {
  const s = cfg.settings, accs = s.pokeAccounts, view = $('pokeView');
  if (!accs.find(a => a.id === s.pokeSel)) s.pokeSel = s.pokeMain;
  if (!['cols', 'grid', 'focus'].includes(s.pokeLayout)) s.pokeLayout = 'cols'; // Cards virou a tela Início
  const layout = s.pokeLayout, n = accs.length;
  view.dataset.lay = layout;
  for (const a of accs) { const c = pokeTiles[a.id]?.classList; c?.toggle('solo', layout === 'focus' && a.id === s.pokeSel); c?.toggle('sel', layout !== 'focus' && a.id === s.pokeSel); }
  view.style.gridTemplateColumns = layout === 'focus' ? `repeat(${n || 1}, minmax(0, 1fr))` : `repeat(${layout === 'grid' ? Math.min(2, n || 1) : n || 1}, minmax(270px, 1fr))`;
  view.style.gridTemplateRows = layout === 'grid' && n > 2 ? '1fr 1fr' : '1fr';
  renderPokeChips();
  if (window.hubAtualizar) hubAtualizar();
  setTimeout(fitAllPokeZoom, 150);
}

function renderPokeChips() {
  const s = cfg.settings, box = $('pokeChips');
  if (!box) return;
  if (window.renderAbas) renderAbas();
  box.innerHTML = [['cols', 'cols', 'Colunas'], ['grid', 'grid', 'Grade'], ['focus', 'focus', 'Foco']]
    .map(([k, i, l]) => `<button data-lay="${k}" class="${s.pokeLayout === k ? 'on' : ''}">${ic(i)}${l}</button>`).join('');
  box.querySelectorAll('[data-lay]').forEach(b => b.onclick = () => { s.pokeLayout = b.dataset.lay; save(); applyPokeLayout(); });
}

// tela cheia: o quadro cobre a janela inteira e a janela entra em tela cheia
function setPokeFull(tile) {
  document.querySelectorAll('.ptile.full').forEach(t => t.classList.remove('full'));
  if (tile) tile.classList.add('full');
  window.api.fullscreen(!!tile);
  setTimeout(fitAllPokeZoom, 300);
}
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && document.querySelector('.ptile.full')) setPokeFull(null); });

const pokeTiles = {}; // id -> quadro da conta (existe mesmo com a conta fechada; pokeViews só tem as abertas)
let rotomIcone = null;
function buildPokeHub() {
  const accs = cfg.settings.pokeAccounts;
  const view = $('pokeView');
  // remove as que saíram
  for (const id of Object.keys(pokeTiles)) if (!accs.find(a => a.id === id)) { pokeTiles[id].remove(); delete pokeTiles[id]; delete pokeViews[id]; }
  accs.forEach((a, n) => {
    const tile = pokeTiles[a.id] ||= criarQuadro(a);
    if (!a.fechada && !pokeViews[a.id]) criarJogo(a, tile);
    tile.classList.toggle('fechada', !!a.fechada);
    if (view.children[n] !== tile) view.insertBefore(tile, view.children[n] || null); // só mexe se a ordem mudou: mover um quadro recarrega o jogo dele
    const isMain = cfg.settings.pokeMain === a.id;
    tile.classList.toggle('main', isMain);
    tile.querySelector('.star').innerHTML = isMain ? ic('star') : '';
    tile.querySelector('[data-a=snipe]').classList.toggle('on', !!a.snipe);
    pintarHunt(a); pokeSom(a); pintarLeve(a);
  });
  pokeWv = pokeViews[cfg.settings.pokeMain] || null;
  $('pokeAdd').hidden = accs.length >= MAX_ACCOUNTS; // já tem 4 contas (o máximo do jogo): some
  applyPokeLayout();
}

// ---------- o quadro de cada conta: a barra com os controles e, embaixo, o jogo ----------
function criarQuadro(a) {
  const tile = document.createElement('div');
  tile.className = 'ptile';
  const bt = (k, icn, tit, cls = '') => `<button class="iconbtn sm ${cls}" data-a="${k}" title="${tit}" aria-label="${tit}">${ic(icn)}</button>`;
  tile.innerHTML = `<div class="tbar"><span class="sdot"></span><span class="star"></span><input title="Nome da conta (clique pra renomear)"><span class="ubadge">ULTRA</span><span class="tinfo">carregando…</span>
    <button class="fullExit" data-a="fullx" title="Sair da tela cheia (Esc)">Sair da tela cheia</button><span class="ttime" title="Tempo da sessão"></span><span class="tmem" title="Memória desta conta"></span>${bt('mais', 'dots', 'Mais opções')}<span class="quebra"></span>
    <span class="hsel" title="Troca automática de hunt">${ic('pin')}<select data-a="focus" aria-label="Troca automática de hunt">
      <option value="off">Hunt manual</option><option value="xp">Mais XP</option><option value="ouro">Mais ouro</option><option value="shiny">Shiny</option><option value="outland">Outland</option><option value="topcatch">Top Catch</option><option value="pokemon">Um Pokémon…</option><option value="outro" hidden>Trocar Pokémon…</option></select>
      <span class="halvo" hidden><input data-a="alvo" placeholder="Larvitar" maxlength="40" aria-label="Pokémon que esta conta vai farmar"><button data-a="alvook" class="accent">Farmar</button></span></span>
    ${bt('conferir', 'huntver', 'Conferir a hunt agora', 'so-foco')}
    <span class="zoom so-foco">${bt('zmenos', 'minus', 'Diminuir')}<button class="zt" data-a="znormal" title="Voltar a 100%">100%</button>${bt('zmais', 'plus', 'Aumentar')}</span>
    <button class="iconbtn sm rotom" data-a="snipe" title="Abrir o Rotom Sniper desta conta" aria-label="Abrir o Rotom Sniper desta conta">${rotomIcone ? `<img src="${rotomIcone}" alt="">` : ic('target')}</button>
    <button class="iconbtn sm som" data-a="som"></button><button class="iconbtn sm leve" data-a="leve"></button>
    ${bt('reload', 'refresh', 'Recarregar', 'so-foco')}${bt('full', 'fullscreen', 'Tela cheia')}</div>
    <div class="fech"><b>Conta fechada</b><span>Não está farmando. O login continua salvo.</span><button data-a="abrir" class="accent">Abrir conta</button></div>`;
  const q = (k) => tile.querySelector(`[data-a=${k}]`), sel = q('focus'), alvoInp = q('alvo'), caixa = tile.querySelector('.halvo'), inp = tile.querySelector('input');
  // hunt: escolher "Pokémon" abre o campo por cima do jogo; só vale quando confirmar
  const abrirAlvo = () => { caixa.hidden = false; alvoInp.value = a.alvo || ''; alvoInp.focus(); alvoInp.select(); };
  const confirmar = () => { const r = mudarHunt(a.id, 'pokemon', alvoInp.value); if (!r.ok) { blog(`${a.name}: ${r.msg}.`, 'err', 'hunt'); alvoInp.focus(); } else caixa.hidden = true; };
  sel.onchange = () => { if (sel.value === 'outro' || (sel.value === 'pokemon' && !a.alvo)) return abrirAlvo(); caixa.hidden = true; mudarHunt(a.id, sel.value, a.alvo); };
  alvoInp.onkeydown = (e) => { if (e.key === 'Enter') confirmar(); if (e.key === 'Escape') { e.stopPropagation(); caixa.hidden = true; pintarHunt(a); } };
  q('alvook').onclick = confirmar;
  caixa.addEventListener('focusout', () => setTimeout(() => { if (!caixa.contains(document.activeElement)) { caixa.hidden = true; pintarHunt(a); } }, 150));
  inp.value = a.name;
  inp.onchange = () => { a.name = inp.value.trim() || a.name; inp.value = a.name; save(); renderPokeChips(); hubAtualizar(); renderPokeCards(); };
  inp.onkeydown = (e) => { if (e.key === 'Enter') inp.blur(); if (e.key === 'Escape') { inp.value = a.name; inp.blur(); } };
  q('mais').onclick = (e) => { const r = e.currentTarget.getBoundingClientRect(); menuConta(a.id, r.right - 215, r.bottom + 4); };
  q('conferir').onclick = () => checkNowAccount(a.id);
  q('reload').onclick = () => recarregarConta(a.id);
  q('snipe').onclick = () => openSnipe(a.id);
  q('full').onclick = () => setPokeFull(tile.classList.contains('full') ? null : tile);
  q('fullx').onclick = () => setPokeFull(null);
  q('leve').onclick = () => escolherLeve(a, !leveDe(a));
  q('som').onclick = () => { a.som = !pokeSomLigado(a); save(); pokeSom(a); };
  q('abrir').onclick = () => abrirFechada(a.id);
  const zoom = (z) => { a.zoom = Math.max(50, Math.min(150, z)); q('znormal').textContent = a.zoom + '%'; save(); if (pokeViews[a.id]) fitPokeZoom(pokeViews[a.id]); };
  q('znormal').textContent = (a.zoom || 100) + '%';
  q('zmenos').onclick = () => zoom((a.zoom || 100) - 10); q('zmais').onclick = () => zoom((a.zoom || 100) + 10); q('znormal').onclick = () => zoom(100);
  // mexer na barra de uma conta põe ela em foco
  tile.querySelector('.tbar').addEventListener('mousedown', () => { if (cfg.settings.pokeSel !== a.id) focarConta(a.id); });
  tile.querySelector('.tbar').addEventListener('contextmenu', (e) => { if (e.target.closest('input')) return; e.preventDefault(); menuConta(a.id, e.clientX, e.clientY); });
  return tile;
}
function pintarHunt(a) {
  const tile = pokeTiles[a.id], sel = tile?.querySelector('[data-a=focus]');
  if (!sel) return;
  const noPk = a.focus === 'pokemon' && a.alvo;
  sel.querySelector('[value=pokemon]').textContent = noPk ? 'Só ' + a.alvo : 'Um Pokémon…';
  sel.querySelector('[value=outro]').hidden = !noPk;
  sel.value = a.focus || 'off';
}
function criarJogo(a, tile) {
  const wv = document.createElement('webview');
  wv.setAttribute('partition', 'persist:' + a.id);
  wv.setAttribute('allowpopups', ''); // sem isso o link nem chega no main (que manda pro navegador do PC)
  if (pokePreloadUrl) wv.setAttribute('preload', pokePreloadUrl); // injeta a /hunt
  wv.src = urlDaConta(a);
  wv.addEventListener('dom-ready', () => {
    leveAoCarregar(a, wv);
    pokeSom(a);
    fitPokeZoom(wv);
    if (huntExtInfo?.css && !leveLigado(wv)) wv.insertCSS(huntExtInfo.css).catch(() => {});
  });
  // botão "Avaliar" num anúncio do Mercado: abre o Avaliador com aquele anúncio
  wv.addEventListener('ipc-message', (ev) => {
    if (ev.channel === 'avaliar' && ev.args?.[0]) abrirFerramenta('precificador', ev.args[0]);
    if (ev.channel === 'jogo-aviso' && ev.args?.[0]) avisoDoJogo(a, ev.args[0]);
    if (ev.channel === 'leve-abrir') leveAbrirPedido(a);
    if (ev.channel === 'leve-desafio') leveDesafio(a);
  });
  // a página do jogo quebrou (falta de memória, crash): cria de novo. Recarregar uma página morta fecha o app inteiro
  wv.addEventListener('render-process-gone', () => {
    if (pokeViews[a.id] !== wv) return; // foi fechada por você
    blog(`${a.name}: a página do jogo caiu. Abrindo de novo.`, 'err');
    delete pokeViews[a.id]; delete tileInfo[a.id];
    if (pokeWv === wv) pokeWv = null;
    setTimeout(() => {
      wv.remove();
      if (a.fechada || pokeViews[a.id] || !pokeTiles[a.id]) return;
      criarJogo(a, tile);
      if (cfg.settings.pokeMain === a.id) pokeWv = pokeViews[a.id];
      applyPokeLayout();
    }, 3000);
  });
  tile.querySelector('.tinfo').textContent = 'carregando…';
  tile.appendChild(wv);
  pokeViews[a.id] = wv;
}
// × da aba: encerra a página e limpa só o cache. Login, configurações e contadores da sessão ficam.
async function fecharConta(id) {
  const a = cfg.settings.pokeAccounts.find(x => x.id === id), wv = pokeViews[id];
  if (!a || a.fechada) return;
  const tile = pokeTiles[id];
  if (tile.classList.contains('full')) setPokeFull(null);
  a.fechada = true; a.leveVolta = false; save();
  delete pokeViews[id]; wv?.remove();
  for (const m of [tileInfo, pokeHealthState, mortoDesde, carregadaEm, shinyLast]) delete m[id];
  if (typeof huntState !== 'undefined') delete huntState[id];
  if (uso) delete uso.porConta[id];
  tile.querySelector('.sdot').className = 'sdot'; tile.querySelector('.tinfo').textContent = ''; tile.querySelector('.ttime').textContent = '';
  buildPokeHub(); renderPokeCards();
  blog(`${a.name}: conta fechada. Ela para de farmar até você abrir de novo.`, '', 'conta');
  await sleep(1500); // a página termina de sair antes de limpar
  if (a.fechada) await window.api.limparCache('persist:' + id).catch(() => {});
}
function abrirFechada(id) {
  const a = cfg.settings.pokeAccounts.find(x => x.id === id);
  if (!a?.fechada) return;
  a.fechada = false; save();
  buildPokeHub(); renderPokeCards();
  blog(`${a.name}: conta aberta de novo.`, '', 'conta');
  setTimeout(refreshTileInfo, 8e3);
}
function recarregarConta(id) { if (pokeHealthState[id]) pokeHealthState[id].emOutroLugar = false; reloadPoke(id); }
function focarConta(id) { cfg.settings.pokeSel = id; save(); applyPokeLayout(); }
async function tirarConta(a) {
  if (cfg.settings.pokeAccounts.length === 1) { toast('alert', 'Não deu para tirar', 'Precisa ter pelo menos uma conta.'); return; }
  if (!await perguntar(`Tirar ${a.name} do Z Deck?`, 'O login dela fica salvo se você adicionar de novo.', 'Tirar conta')) return;
  cfg.settings.pokeAccounts = cfg.settings.pokeAccounts.filter(x => x.id !== a.id);
  if (cfg.settings.pokeMain === a.id) cfg.settings.pokeMain = cfg.settings.pokeAccounts[0].id;
  save(); buildPokeHub();
}
// botão direito na aba (ou na barra da conta): o que se usa de vez em quando
function menuConta(id, x, y) {
  document.getElementById('menuConta')?.remove();
  const a = cfg.settings.pokeAccounts.find(c => c.id === id), m = document.createElement('div');
  if (!a) return;
  m.id = 'menuConta'; m.className = 'menuF';
  const it = (icn, txt, fn, cls = '') => { const bt = document.createElement('button'); bt.className = cls; bt.innerHTML = ic(icn) + txt; bt.onclick = () => { m.remove(); fn(); }; m.append(bt); };
  if (a.fechada) it('play', 'Abrir conta', () => abrirFechada(id));
  else {
    it('refresh', 'Recarregar', () => recarregarConta(id));
    it('huntver', 'Conferir a hunt agora', () => checkNowAccount(id));
    if (tileInfo[id]?.login) it('key', 'Login em janela', () => window.api.login('pokeidle', 'persist:' + id));
  }
  if (!a.fechada) it('user', 'Votar', () => abrirVoto(id));
  it('pencil', 'Renomear', () => { focarConta(id); mostrarTela('contas'); setTimeout(() => { const inp = pokeTiles[id].querySelector('input'); inp.focus(); inp.select(); }, 60); });
  if (cfg.settings.pokeMain !== id) it('star', 'Tornar principal', () => { cfg.settings.pokeMain = id; save(); buildPokeHub(); blog(`Conta principal agora é ${a.name}.`); });
  if (a.snipe) it('x', 'Desligar o Rotom', () => stopSnipe(id));
  if (!a.fechada) it('x', 'Fechar conta', () => fecharConta(id));
  it('trash', 'Tirar do hub', () => tirarConta(a), 'danger');
  document.body.append(m);
  m.style.left = Math.max(8, Math.min(innerWidth - m.offsetWidth - 8, x)) + 'px'; m.style.top = Math.max(8, Math.min(innerHeight - m.offsetHeight - 8, y)) + 'px';
  m.querySelector('button').focus();
  const sair = (e) => { if (e.type === 'keydown' && e.key !== 'Escape') return; if (e.type === 'mousedown' && m.contains(e.target)) return; m.remove(); for (const t of ['mousedown', 'keydown', 'blur']) window.removeEventListener(t, sair, true); };
  setTimeout(() => { for (const t of ['mousedown', 'keydown', 'blur']) window.addEventListener(t, sair, true); }, 0);
}

// som de cada conta: o botão da barra manda; quem nunca clicou segue o "Mudo no PC"
function pokeSomLigado(a) { return a.som === undefined ? !cfg.settings.mutePc : !!a.som; }
function pokeSom(a) {
  const wv = pokeViews[a.id], on = pokeSomLigado(a);
  try { wv?.setAudioMuted(!on); } catch { /* webview ainda não pronta: o dom-ready aplica */ }
  const b = pokeTiles[a.id]?.querySelector('[data-a=som]');
  if (b) { b.innerHTML = ic(on ? 'vol' : 'volOff'); b.classList.toggle('on', on); b.title = on ? 'Som ligado nesta conta (clique pra deixar mudo)' : 'Conta muda (clique pra ligar o som)'; }
}

// ---------- comparador: os Pokémon de cada conta, com os dados que a ficha pede ----------
function pagePokemons() {
  const eu = window.__plEu || {};
  return (eu.pokemons || []).filter(p => p && p.speciesId).map(p => ({
    id: p.id, nome: p.apelido || p.nome || p.name || ('#' + p.speciesId), speciesId: p.speciesId, level: p.level,
    potencia: p.potencia, quality: p.quality, shiny: !!p.shiny, ivs: p.ivs || null, refino: p.refino || {},
    tmElemental: typeof p.tmElemental === 'string' ? p.tmElemental : null, tmAoe: !!p.tmAoe, tmFisico: p.tmFisico === true, zmoveInicial: p.zmoveInicial === true, nota: typeof p.nota === 'number' ? p.nota : null, ativo: p.id === eu.activeId,
  }));
}
window.listarPokemons = async function () {
  const out = [];
  for (const a of cfg.settings.pokeAccounts) {
    const wv = pokeViews[a.id];
    let pokemons = [];
    if (wv) { try { pokemons = await runIn(wv, pagePokemons); } catch { pokemons = []; } }
    pokemons.sort((x, y) => (y.ativo - x.ativo) || (y.level || 0) - (x.level || 0));
    out.push({ id: a.id, nome: a.name, pokemons });
  }
  return out;
};

// ---------- Rotom Sniper ----------
// Abre o Cockpit da extensão na conta escolhida. Na primeira vez liga a extensão naquela conta e
// recarrega o jogo (ela precisa entrar junto com a página). Fica ligada nas próximas aberturas do app.
function reloadPoke(id) {
  const wv = pokeViews[id];
  if (!wv) return;
  try { wv.reload(); } catch { wv.src = urlDaConta(cfg.settings.pokeAccounts.find(a => pokeViews[a.id] === wv) || {}); } // ainda carregando: começa de novo
}
async function openSnipe(id) {
  const a = cfg.settings.pokeAccounts.find(x => x.id === id);
  if (!a) return;
  const r = await window.api.snipeOpen('persist:' + id, a.name);
  if (r.falta) return mostrarTela('ajustes', 'extensoes');
  if (r.error) { blog(`${a.name}: ${r.error}.`, 'err', 'sistema'); toast('alert', a.name, r.error); return; }
  if (!a.snipe) { a.snipe = true; save(); buildPokeHub(); }
  if (r.loadedNow) {
    reloadPoke(id);
    blog(`${a.name}: Rotom Sniper ${r.version} ligado. Recarreguei o jogo pra extensão entrar.`, 'ok', 'conta');
  }
}
async function stopSnipe(id) {
  const a = cfg.settings.pokeAccounts.find(x => x.id === id);
  if (!a || !await perguntar(`Desligar o Rotom Sniper em ${a.name}?`, 'O jogo recarrega e o snipe para.', 'Desligar')) return;
  await window.api.snipeDisable('persist:' + id);
  a.snipe = false; save(); buildPokeHub();
  reloadPoke(id);
  blog(`${a.name}: Rotom Sniper desligado.`, 'ok', 'conta');
}
// Quadro pequeno faz o jogo trocar pro layout de celular (botões no Menu, sem a barra lateral
// e sem o /hunt). Reduz o zoom pra página "enxergar" pelo menos 1400 px de largura.
// Fica no tamanho normal (layout menor, como o jogo escolhe). Só durante a leitura da /hunt e dos
// bônus, que somem nesse layout, o zoom diminui por alguns segundos e depois volta.
const POKE_MIN_CSS_WIDTH = 1400;
const desktopUsers = new Map(); // wv -> quantas automações pediram o layout de computador
const zoomDaConta = (wv) => cfg.settings.pokeLayout === 'focus' ? (contaDe(wv)?.zoom || 100) / 100 : 1; // os botões − e + valem no Foco
function fitPokeZoom(wv) {
  const z = leveLigado(wv) ? zoomDaConta(wv) : desktopUsers.get(wv) ? Math.max(0.35, Math.min(1, (wv.clientWidth || 600) / POKE_MIN_CSS_WIDTH)) : Math.max(0.5, Math.min(1, (wv.clientWidth || 600) / 380)) * zoomDaConta(wv); // coluna estreita: o jogo precisa de uns 380 px
  try { if (Math.abs(wv.getZoomFactor() - z) > 0.01) wv.setZoomFactor(z); } catch { /* ainda carregando */ }
}
async function withDesktop(wv, fn) {
  return comTelaDoJogo(wv, () => withDesktopNormal(wv, fn)); // modo leve: abre o jogo só pra isso; Ultra: mostra a tela só agora
}
async function withDesktopNormal(wv, fn) {
  desktopUsers.set(wv, (desktopUsers.get(wv) || 0) + 1);
  fitPokeZoom(wv);
  await sleep(1200); // o jogo refaz o layout
  try { return await fn(); }
  finally {
    desktopUsers.set(wv, desktopUsers.get(wv) - 1);
    fitPokeZoom(wv);
  }
}
function fitAllPokeZoom() { Object.values(pokeViews).forEach(fitPokeZoom); }
window.addEventListener('resize', () => setTimeout(fitAllPokeZoom, 100));

function addPokeAccount() {
  const accs = cfg.settings.pokeAccounts;
  if (accs.length >= MAX_ACCOUNTS) return;
  // reaproveita ids poke-2..4 pra manter logins antigos
  const used = new Set(accs.map(a => a.id));
  const id = ['poke', 'poke-2', 'poke-3', 'poke-4'].find(x => !used.has(x));
  accs.push({ id, name: 'Conta ' + (accs.length + 1) });
  save(); buildPokeHub();
  blog(`Conta adicionada. Faça login nela no quadro novo.`);
}

(async function boostInit() {
  while (!cfg) await sleep(100);
  setupLogFilter();
  await lerLog();
  if (location.search.includes('nopoke')) { cfg.settings.pokeAccounts = []; return; } // modo de teste
  cfg.settings.boost ||= { xp: true, capture: false, lure: false, auto: false, confirm: true };
  const s = cfg.settings.boost;
  for (const [id, k] of [['bXp', 'xp'], ['bCapture', 'capture'], ['bLure', 'lure'], ['bConfirm', 'confirm']]) {
    $(id).checked = !!s[k];
    $(id).onchange = () => {
      s[k] = $(id).checked; save(); renderBoostTable();
    };
  }
  $('bCheck').onclick = () => boostCycle(true);
  $('pokeAdd').onclick = addPokeAccount;
  cfg.settings.pokeAccounts ||= [{ id: 'poke', name: 'Principal' }]; // 'poke' = login que você já fez
  cfg.settings.pokeMain ||= cfg.settings.pokeAccounts[0].id;
  $('mutePc').addEventListener('change', () => cfg.settings.pokeAccounts.forEach(pokeSom));
  try {
    pokePreloadUrl = (await window.api.paths()).pokePreload;
    huntExtInfo = await window.api.huntExtInfo();
    rotomIcone = await window.api.rotomIcone();
  } catch { /* segue sem a /hunt */ }
  leveRetomar();
  buildPokeHub();
  setInterval(refreshTileInfo, 15e3);
  setTimeout(refreshTileInfo, 8e3);
  if (huntExtInfo?.error && cfg.settings.pokeAccounts.some(a => a.focus && a.focus !== 'off')) blog('Troca automática de hunt indisponível: ' + huntExtInfo.error + '.', 'err');
  renderBoostTable();
  setTimeout(() => boostCycle(), 45e3); // espera o jogo e as lives carregarem
  // com o resgate desligado, só lê os tempos que o jogo já mandou (não abre nada nem gasta pontos)
  boostTimer = setInterval(() => { if (PLATFORMS.some(autoDe)) boostCycle(); else if (!boostBusy) { reverEsperas(); readBoosts(); } }, CHECK_MIN * 60e3);
  setTimeout(() => { if (!PLATFORMS.some(autoDe)) readBoosts(); }, 45e3);
})();
