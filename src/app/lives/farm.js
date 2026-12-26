// Tela Lives: os canais oficiais do PokeIdle, pontos, baús e bônus. As lives tocam de verdade, em 160p, por baixo das
// telas; "Ver as lives" mostra os vídeos. A lista de canais vem do próprio jogo e não se edita.
const farmPlat = () => cfg.settings.livesPlat === 'kick' ? 'kick' : 'twitch';
const vagasDe = (p) => cfg.settings.farmar?.[p] === false ? 0 : Math.max(1, Math.min(4, Number(cfg.settings.vagas?.[p]) || cfg.settings.perPlatform || 2));
const autoDe = (p) => { const b = cfg.settings.boost; return b.plat ? !!b.plat[p] : !!b.auto; }; // conferir e resgatar sozinho
const GANHO_JANELA = 11 * 60e3; // as duas plataformas pagam a cada 5 min

// ---------- lista oficial, lida de uma conta que esteja no jogo ----------
const oficial = {}; // chave -> { bonus, live, viewers }
function pageOficiais() {
  const e = window.__plEu; if (!e) return null;
  const de = (l, k) => Array.isArray(l) ? l.filter(x => x && x[k]).map(x => ({ id: String(x[k]), nome: String(x.nome || x[k]), live: !!x.aoVivo, bonus: !!x.ativo, viewers: Number(x.espectadores) || 0 })) : null;
  return { twitch: de(e.twitch?.oficiais, 'login'), kick: de(e.kick?.oficiais, 'slug') };
}
async function lerOficiais() {
  if (!Object.keys(pokeViews).length) return false;
  let o = null;
  for (const wv of new Set([pokeWv, ...Object.values(pokeViews)])) { if (!wv) continue; o = await runIn(wv, pageOficiais, null, 4e3).catch(() => null); if (o?.twitch?.length || o?.kick?.length) break; }
  return aplicarOficiais(o);
}
function aplicarOficiais(o) {
  let mudou = false;
  for (const p of PLATFORMS) {
    const l = (o?.[p] || []).filter(x => /^[\w-]{1,40}$/.test(x.id)); if (!l.length) continue;
    const meus = cfg.channels.filter(c => c.platform === p), novos = l.map(x => meus.find(c => c.name.toLowerCase() === x.id.toLowerCase()) || { platform: p, name: x.nome.toLowerCase() === x.id.toLowerCase() ? x.nome : x.id, paused: false, pinned: false });
    for (const x of l) oficial[p + ':' + x.id.toLowerCase()] = x;
    if (novos.length !== meus.length || novos.some(c => !meus.includes(c))) { cfg.channels = [...cfg.channels.filter(c => c.platform !== p), ...novos]; mudou = true; }
    (cfg.oficiais ||= {})[p] = Date.now();
  }
  if (mudou) save();
  return mudou;
}

const avatares = {}; // chave -> dataURL ('' = sem foto)
async function pedirAvatar(c) {
  const k = key(c);
  if (avatares[k] !== undefined) return;
  avatares[k] = '';
  const v = await window.api.avatar(c.platform, c.name).catch(() => null);
  if (v) { avatares[k] = v; if (document.body.dataset.tela === 'lives') renderFarm(); }
}
const avatarHtml = (c) => { const k = key(c); pedirAvatar(c); return `<span class="av" ${avatares[k] ? `style="background-image:url(${avatares[k]})"` : ''}>${avatares[k] ? '' : escHub(c.name.slice(0, 2))}${slotDe(c) ? `<span class="sdot ok"></span>` : ''}</span>`; };

const slotDe = (c) => slots[c.platform].find(s => s.channel && key(s.channel) === key(c));
function estadoCanal(c) {
  const st = status[key(c)], s = slotDe(c);
  if (s) {
    const novo = Date.now() - (s.abertaEm || 0) < GANHO_JANELA;
    return s.ganhouEm && Date.now() - s.ganhouEm < GANHO_JANELA ? ['ok', 'Tocando, ganhando pontos'] : novo ? ['', 'Tocando, esperando os primeiros pontos'] : ['warn', 'Tocando, sem ganhar pontos'];
  }
  if (c.paused) return ['', 'Pausado por você'];
  return st?.live ? ['', 'Ao vivo, na fila'] : ['', st ? 'Offline' : 'Verificando'];
}
const ptsHoje = (c) => stats().points?.[key(c)] || {};

// histórico de pontos por dia (os dias fechados + hoje)
function farmDias(p, n) {
  const por = new Map((cfg.hist || []).filter(h => h.pts).map(h => [h.day, h.pts[p] || {}]));
  const hoje = {}; for (const x of Object.values(stats().points || {})) if (x.plat === p && x.gained > 0) hoje[x.name] = x.gained;
  por.set(stats().day, hoje);
  return Array.from({ length: n }, (_, i) => { const d = new Date(Date.now() - (n - 1 - i) * 864e5).toLocaleDateString('sv-SE'), c = por.get(d) || {}; return { d, c, t: Object.values(c).reduce((a, b) => a + b, 0) }; });
}

function linhaCanal(c) {
  const [cls, txt] = estadoCanal(c), h = ptsHoje(c), pt = pointsOf(c), k = escHub(key(c)), st = status[key(c)], n = escHub(c.name), vivo = slotDe(c) || st?.live, gaveta = gavetaResgate(c);
  return `<div class="can ${vivo ? '' : 'off'} ${gaveta ? 'ab' : ''}" data-canal="${k}" data-k="${k}">${avatarHtml(c)}
    <div style="min-width:0"><span class="fx" style="gap:7px"><b>${n}</b>${c.pinned ? `<span class="warn" title="Fixado">${ic('star')}</span>` : ''}</span><div class="sm ${cls || 'mu'}">${txt}${h.baus ? `<span class="mu"> · ${h.baus} baú${h.baus > 1 ? 's' : ''} hoje</span>` : ''}</div></div>
    <div class="pts num"><b>${saldoLendo === key(c) ? '<span class="mu sm">lendo</span>' : pt?.balance != null ? fmt(pt.balance) : '–'}</b>${h.gained > 0 ? `<small class="ok">+${fmt(h.gained)}</small>` : ''}</div>
    <span class="fx" style="gap:4px"><button class="ib" data-a="resgatar" aria-expanded="${!!gaveta}" title="Resgatar pontos" aria-label="Resgatar em ${n}">${ic('gift')}</button><button class="ib" data-a="mais" title="Mais opções" aria-label="Mais opções de ${n}">${ic('dots')}</button></span>${gaveta}</div>`;
}

const haQuanto = (t) => { const m = Math.floor((Date.now() - t) / 60e3); return m < 1 ? 'agora' : m < 60 ? `há ${m} min` : m < 1440 ? `há ${Math.floor(m / 60)} h` : `há ${Math.floor(m / 1440)} dia${m < 2880 ? '' : 's'}`; };
function renderFarm() {
  if (!cfg?.settings?.boost || document.body.dataset.tela !== 'lives') return;
  const p = farmPlat(), s = cfg.settings, meus = cfg.channels.filter(c => c.platform === p), tocando = meus.filter(slotDe), vivos = meus.filter(c => !slotDe(c) && !c.paused && status[key(c)]?.live), off = meus.filter(c => !tocando.includes(c) && !vivos.includes(c));
  $('farm').dataset.p = p;
  document.querySelectorAll('#farmPlats button').forEach(b => { b.classList.toggle('on', b.dataset.p === p); b.setAttribute('aria-pressed', b.dataset.p === p); });
  $('farmOn').checked = s.farmar?.[p] !== false; $('farmBoost').checked = autoDe(p); $('farmReserva').value = String(s.boost.reserva || 0);
  document.querySelectorAll('#farmVagas button').forEach(b => b.classList.toggle('on', +b.dataset.n === (vagasDe(p) || Number(s.vagas?.[p]) || 2)));
  $('farmVagasT').textContent = p === 'twitch' ? 'A Twitch só conta pontos em 2.' : 'Cada uma gasta um pouco de memória.';
  $('farmLista0').textContent = cfg.oficiais?.[p] ? `Atualizada pelo jogo ${haQuanto(cfg.oficiais[p])}` : meus.length ? 'Ainda não atualizada: precisa de uma conta dentro do jogo' : '';
  const st = $(p === 'twitch' ? 'acctTwitch' : 'acctKick').querySelector('.acct-st').textContent, logado = $(p === 'twitch' ? 'acctTwitch' : 'acctKick').classList.contains('ok');
  $('farmConta').textContent = logado ? 'Conta: ' + (st.replace(/^conectado( como )?/, '') || 'conectada') : `Sem conta da ${platName(p)}`; $('farmLogin').textContent = logado ? 'Trocar conta' : 'Entrar'; $('farmLogin').classList.toggle('a', !logado);
  const av = p === 'twitch' && vagasDe(p) > 2 ? 'A Twitch só conta pontos em 2 lives por conta ao mesmo tempo. As outras rendem só o baú e gastam memória.' : '';
  $('farmAviso').hidden = !av; $('farmAviso').textContent = av;
  pintar($('farmLista'), [...tocando, ...vivos].map(linhaCanal).join('') + (meus.length && !tocando.length && !vivos.length ? `<p class="mu" style="padding:14px 0">Nenhum canal oficial da ${platName(p)} está ao vivo agora.</p>` : '') + (off.length ? `<details class="offs"><summary>Mostrar ${off.length} offline</summary>${off.map(linhaCanal).join('')}</details>` : '') || '<p class="mu" style="padding:14px 0">A lista chega sozinha quando uma conta entrar no jogo.</p>');
  // hoje, histórico e canais
  const hoje = Object.values(stats().points || {}).filter(x => x.plat === p), soma = (f) => hoje.reduce((t, x) => t + (x[f] || 0), 0), min = Math.round((stats().assistido?.[p] || 0) / 60);
  pintar($('farmHoje'), `<div class="duo num" style="border-top:1px solid var(--line);padding-top:14px">${[['+' + fmt(soma('gained')), 'pontos hoje'], [min >= 60 ? `${Math.floor(min / 60)} h ${min % 60} min` : `${min} min`, 'assistidos'], ...(p === 'twitch' ? [[fmt(soma('baus')), 'baús']] : []), [`${tocando.length} de ${vagasDe(p)}`, 'tocando' + (uso?.[p] ? `, ${tamanho(uso[p])}` : '')]].map(([a, b]) => `<div><b style="display:block;font-size:17px">${a}</b><span class="mu sm">${b}</span></div>`).join('')}</div>`);
  const dias = Number(s.farmDias) || 30, hs = farmDias(p, dias), total = hs.reduce((t, x) => t + x.t, 0), melhor = hs.reduce((a, b) => b.t > a.t ? b : a), dm = (d) => d.slice(8) + '/' + d.slice(5, 7);
  document.querySelectorAll('#farmPeriodo button').forEach(b => b.classList.toggle('on', +b.dataset.d === dias));
  $('farmTotal').textContent = '+' + fmt(total); $('farmMelhor').textContent = melhor.t ? `Melhor dia: ${dm(melhor.d)}, +${fmt(melhor.t)}` : `Nos últimos ${dias} dias`;
  $('farmBarras').classList.toggle('muitos', dias > 10); pintar($('farmBarras'), barrasPontos(hs.map(x => ({ dica: `${dm(x.d)}: +${fmt(x.t)}`, [p]: x.t, rot: dias > 10 ? null : dm(x.d) }))));
  const can = {}; for (const x of hs) for (const [k, v] of Object.entries(x.c)) can[k] = (can[k] || 0) + v;
  const top = Object.entries(can).sort((a, b) => b[1] - a[1]).slice(0, 6);
  pintar($('farmCanais'), top.length ? top.map(([k, v]) => `<div class="fc num">${avatarHtml({ platform: p, name: k })}<span>${escHub(k)}</span><b>${fmt(v)}</b><span class="bar"><i style="width:${v / top[0][1] * 100}%"></i></span></div>`).join('') : '<p class="mu sm">Os pontos por canal aparecem conforme as lives rendem.</p>');
  const bs = boostState[p];
  for (const k of Object.keys(BOOSTS)) {
    const r = Array.isArray(bs) && bs.find(x => typeOf(x.name) === k), e = document.querySelector(`[data-tempo=${k}]`), sg = r?.time ? parseTime(r.time) : 0;
    e.textContent = !Array.isArray(bs) ? '–' : r?.time || 'Inativo'; e.classList.toggle('mu', !sg);
    pintar(document.querySelector(`[data-bar=${k}]`), sg ? `<div class="bar" style="margin-top:6px"><i style="width:${Math.min(100, sg / 36)}%"></i></div>` : '');
  }
  $('farmBonus').textContent = Array.isArray(bs) ? `Lido às ${boostState.at.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })} na conta principal` : bs?.error ? bs.error[0].toUpperCase() + bs.error.slice(1) : 'Ainda não conferido';
}
const renderList = () => { renderFarm(); };
const renderBoostTable = () => renderFarm();

function menuCanal(c, btn) {
  document.getElementById('menuCanal')?.remove();
  const w = watching.has(key(c)), m = document.createElement('div');
  m.id = 'menuCanal'; m.className = 'menuF';
  const it = (icn, txt, fn) => { const b = document.createElement('button'); b.innerHTML = ic(icn) + escHub(txt); b.onclick = () => { m.remove(); fn(); renderFarm(); }; m.append(b); };
  it(w ? 'x' : 'play', w ? 'Voltar a escolher sozinho' : 'Tocar agora', () => toggleWatch(c));
  it('star', c.pinned ? 'Desafixar' : 'Fixar (toca primeiro)', () => { c.pinned = !c.pinned; save(); assign(); });
  it(c.paused ? 'play' : 'pause', c.paused ? 'Voltar a farmar aqui' : 'Não farmar aqui', () => { c.paused = !c.paused; save(); assign(); if (!c.paused) checkAll(); });
  document.body.append(m);
  const r = btn.getBoundingClientRect(); m.style.left = Math.max(8, r.right - m.offsetWidth) + 'px'; m.style.top = Math.min(innerHeight - m.offsetHeight - 8, r.bottom + 4) + 'px';
  setTimeout(() => document.addEventListener('click', () => m.remove(), { once: true }), 0);
}
function farmInit() {
  const s = cfg.settings;
  s.boost ||= { xp: true, capture: false, lure: false, auto: false, confirm: true };
  $('farmPlats').onclick = (e) => { const b = e.target.closest('[data-p]'); if (b) { closeRedeem(); s.livesPlat = b.dataset.p; save(); renderFarm(); } };
  $('farmOn').onchange = () => { (s.farmar ||= {})[farmPlat()] = $('farmOn').checked; save(); ajustarVagas(); };
  $('farmVagas').onclick = (e) => { const b = e.target.closest('[data-n]'); if (!b) return; (s.vagas ||= {})[farmPlat()] = +b.dataset.n; save(); ajustarVagas(); };
  $('farmBoost').onchange = () => {
    s.boost.plat ||= { twitch: !!s.boost.auto, kick: !!s.boost.auto };
    s.boost.plat[farmPlat()] = $('farmBoost').checked; s.boost.auto = s.boost.plat.twitch || s.boost.plat.kick; save();
    blog(`${platName(farmPlat())}: conferência e resgate automático de bônus ${$('farmBoost').checked ? 'ligados' : 'desligados'}.`, '', 'boost');
    if ($('farmBoost').checked) boostCycle(); else reverEsperas();
  };
  $('farmReserva').onchange = () => { s.boost.reserva = +$('farmReserva').value; save(); };
  $('farmVarrer').checked = s.varrer !== false;
  $('farmVarrer').onchange = () => { s.varrer = $('farmVarrer').checked; save(); };
  $('farmPeriodo').onclick = (e) => { const b = e.target.closest('[data-d]'); if (b) { s.farmDias = +b.dataset.d; save(); renderFarm(); } };
  document.querySelectorAll('[data-ver-lives]').forEach(b => b.onclick = () => mostrarTela('videos'));
  $('livesVoltar').onclick = () => mostrarTela('lives');
  $('farmLogin').onclick = () => $(farmPlat() === 'twitch' ? 'loginTwitch' : 'loginKick').click();
  $('farmLista').onclick = (e) => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    const c = cfg.channels.find(x => key(x) === b.closest('[data-canal]').dataset.canal); if (!c) return;
    if (b.dataset.a === 'resgatar') b.closest('.can').classList.contains('ab') ? closeRedeem() : openRedeem(c);
    if (b.dataset.a === 'mais') menuCanal(c, b);
  };
}
