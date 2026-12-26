// Moldura do app: menu, telas Início e Contas, e o monitor.
// As abas dos jogos e das lives nunca mudam de lugar na página (mover recarregaria): trocar de tela só cobre ou descobre.
const TELAS = ['inicio', 'contas', 'lives', 'ferramentas', 'relatorio', 'atividade', 'ajustes', 'videos'];
let entraTimer = null;
function mostrarTela(t, sec) {
  if (!TELAS.includes(t)) t = 'inicio';
  const antes = document.body.dataset.tela;
  document.body.dataset.tela = t;
  document.querySelectorAll('.tela').forEach(x => { x.classList.toggle('vista', x.id === t); x.classList.remove('entra'); });
  if (t !== antes && $(t)?.classList.contains('tela')) {
    $(t).scrollTop = 0; $(t).classList.add('entra');
    clearTimeout(entraTimer); entraTimer = setTimeout(() => $(t).classList.remove('entra'), 1400); // depois disso, atualizar os números não reinicia nada
  }
  $('topoTit').textContent = { inicio: 'Início', contas: 'Contas', lives: 'Lives', videos: 'Lives', ferramentas: 'Ferramentas', relatorio: 'Relatório', atividade: 'Atividade' }[t] || ''; $('topoTit').hidden = t === 'ajustes'; // Configurações tem o voltar junto do nome
  document.querySelectorAll('#topo .ta').forEach(x => { x.hidden = x.dataset.para !== t; });
  $('poke').classList.toggle('closed', t !== 'contas');
  if (t !== 'contas') setPokeFull(null);
  if (t !== 'lives') window.closeRedeem?.();
  if (t !== 'videos' && t !== 'ajustes') { cfg.settings.tela = t; save(); }
  marcarMenu();
  if (t === 'lives') { renderFarm(); refreshLogins().then(renderFarm); }
  if (t === 'videos') setTimeout(zoomLives, 100);
  if (t === 'ajustes') abrirAjustes(sec);
  if (t === 'relatorio') pintarDia();
  if (t === 'inicio') { $('iniPts').dataset.v = 0; $('pokeCards')._html = null; }
  ferrVista(t === 'ferramentas');
  pintarLog(); hubAtualizar();
  if (t === 'contas') setTimeout(fitAllPokeZoom, 100);
}
function marcarMenu() {
  const t = document.body.dataset.tela === 'videos' ? 'lives' : document.body.dataset.tela;
  document.querySelectorAll('#lado [data-tela]').forEach(b => {
    if (b.dataset.tela !== t) return b.removeAttribute('aria-current');
    b.setAttribute('aria-current', 'page'); $('ind').style.transform = `translateY(${b.offsetTop}px)`; $('ind').style.width = b.offsetWidth + 'px';
  });
}
// contas e lives na barra lateral: visíveis em qualquer tela
function ladoEstado(a) {
  const i = tileInfo[a.id];
  if (a.fechada) return ['fec', 'Fechada']; if (!i) return ['', 'Abrindo'];
  if (problema(i)) return ['mau', i.login ? 'Deslogada' : i.outra ? 'Aberta em outro lugar' : i.desafio ? 'Pede verificação' : 'Farm parada'];
  return i.reconn ? ['rec', 'Reconectando'] : ['bom', i.hunt ? huntCurta(i) : 'Sem hunt'];
}
function pintarLado() {
  carregarSprites();
  pintar($('ladoC'), '<h3>Contas</h3><div>' + cfg.settings.pokeAccounts.map(a => {
    const i = tileInfo[a.id], [c, t] = ladoEstado(a), img = !a.fechada && i?.pkId ? spriteDe(i.pkId, i.pkShiny) : '', n = escHub(a.name);
    return `<button class="lc ${c}" data-k="${a.id}" data-conta="${a.id}" title="${n}: ${escHub(t)}"><span class="pk">${img ? `<img src="${img}" alt="">` : a.fechada ? ic('lock') : escHub(a.name.slice(0, 1).toUpperCase())}<i></i></span><span class="tx"><b>${n}</b><small>${escHub(t)}</small></span></button>`;
  }).join('') + '</div>');
  const l = PLATFORMS.flatMap(p => slots[p]).filter(s => s.channel).map(s => s.channel), pts = ganhoHoje('twitch') + ganhoHoje('kick');
  $('ladoL').hidden = !l.length;
  pintar($('ladoL'), l.length ? `<h3>Tocando</h3><button class="ll" title="${escHub(l.map(c => c.name).join(', '))}: +${fmt(pts)} pontos hoje"><span class="pi">${l.slice(0, l.length > 4 ? 3 : 4).map(avatarHtml).join('')}${l.length > 4 ? `<span class="av">+${l.length - 3}</span>` : ''}</span><span class="tx num"><b>+${curto(pts)}</b><small>pontos hoje</small></span></button>` : '');
}
function abrirConta(id) { abrirFechada(id); cfg.settings.pokeSel = id; cfg.settings.pokeLayout = 'focus'; applyPokeLayout(); mostrarTela('contas'); }

const tamanho = (mb) => mb >= 1024 ? (mb / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 1, minimumFractionDigits: 1 }) + ' GB' : Math.round(mb) + ' MB';
let uso = null; // { contas, twitch, kick, app, total, cpu, porConta }
const contaBoa = (a) => { const i = tileInfo[a.id]; return !!i && !problema(i) && !i.reconn; };
const corPonto = (a) => { const i = tileInfo[a.id]; return a.fechada || !i ? '' : problema(i) ? 'bad' : i.reconn ? 'warn' : 'ok'; };

function hubAtualizar() {
  if (!cfg?.settings?.pokeAccounts) return;
  const accs = cfg.settings.pokeAccounts, tela = document.body.dataset.tela;
  esconderContas();
  $('chipUso').lastElementChild.textContent = uso ? tamanho(uso.total) : '–';
  if (uso) $('chipUso').title = `Z Deck usando ${tamanho(uso.total)} de memória e ${uso.cpu.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}% do processador. Clique para ver por página`;
  for (const a of accs) {
    leveAjustes(a);
    const t = pokeTiles[a.id]; if (!t) continue;
    const s = pokeViews[a.id] ? tempoSessao(a.id) : ''; t.querySelector('.ttime').innerHTML = s ? ic('clock') + s : '';
    t.querySelector('.tmem').textContent = uso?.porConta[a.id] ? tamanho(uso.porConta[a.id]) : '';
  }
  if (tela === 'inicio') pintarInicio();
  if (tela === 'lives') renderFarm();
  renderAbas(); pintarLado();
  $('leveTodas').checked = leveIndo ?? (accs.length > 0 && accs.every(a => leveDe(a) && !a.leveAuto));
  if (tela === 'ajustes') pintarPeso();
}

// ---------- números de cada conta ----------
const tempoSessao = (id) => { const i = tileInfo[id]; return i && !i.login && !i.outra && i.achados?.ms >= 0 && i.lidoEm ? (() => { const s = Math.floor((i.achados.ms + (i.leve || i.hunt ? Date.now() - i.lidoEm : 0)) / 1000), d = (x) => String(x).padStart(2, '0'); return `${d(Math.floor(s / 3600))}:${d(Math.floor(s / 60) % 60)}:${d(s % 60)}`; })() : ''; };
const RAROS = [['bossTokens', 'Boss'], ['fragChave', 'Chave'], ['fragShiny', 'Shiny Stone'], ['fragBicicleta', 'Bike'], ['ossoSacrificio', 'Osso'], ['tmPeca', 'Z-Move'], ['tmPecaAoe', 'TM AoE'], ['fragMega', 'Mega'], ['fragMegaShiny', 'Mega Shiny'], ['ticketMistico', 'Mystic'], ['ticketSafari', 'Safari'], ['fragOvoShiny', 'Ovo Shiny']];
const ganhoHoje = (p, f = 'gained') => Object.values(stats().points || {}).filter(x => x.plat === p).reduce((t, x) => t + (x[f] || 0), 0);
const problema = (i) => !i ? '' : i.login ? 'deslogada' : i.outra ? 'aberta em outro lugar' : i.desafio ? 'o jogo pede uma verificação' : i.parada ? `farm parada: ${i.parada.motivo}` : '';
// "27.300.065/h" do painel do jogo vira número
function porHora(id, nome) {
  const t = tileInfo[id]?.kpis?.find(k => k[0] === nome)?.[2]; if (!t) return null;
  const m = /(-?[\d.,]+)\s*(mil|mi|bi|k|m)?/i.exec(t); if (!m) return null;
  return m[2] ? parseFloat(m[1].replace(/\./g, '').replace(',', '.')) * ({ mil: 1e3, k: 1e3, mi: 1e6, m: 1e6, bi: 1e9 })[m[2].toLowerCase()] : Number(m[1].replace(/[.,]/g, ''));
}
const huntCurta = (i) => i?.hunt ? i.hunt.replace(/ \((\d+)\)$/, '') : 'sem hunt';
function resumoConta(a) {
  const i = tileInfo[a.id], x = i?.achados || {}, mb = uso?.porConta[a.id], pr = problema(i);
  const chips = [...(x.shiniesVistos ? [[x.shiniesVistos, x.shiniesVistos > 1 ? 'shinies vistos' : 'shiny visto', 'eye']] : []), ...(x.shinies ? [[x.shinies, x.shinies > 1 ? 'shinies capturados' : 'shiny capturado', 'sparkles']] : []), ...RAROS.filter(([k]) => x[k] > 0).map(([k, n]) => [x[k], n, 'd:' + k])];
  return { a, i, pr, dot: corPonto(a), chips, t: tempoSessao(a.id), modo: a.fechada ? 'Fechada' : !i ? 'abrindo…' : leveDe(a) ? 'Modo leve' : 'Jogo aberto', mb: mb ? tamanho(mb) : '', linha: a.fechada ? 'Não está farmando.' : !i ? '' : pr || [i.pk ? `${i.pk} nível ${fmt(i.plvl)}` : '', i.hunt ? `caçando ${huntCurta(i)}` : 'sem hunt'].filter(Boolean).join(' · ') };
}

// ---------- Início ----------
let spritesPoke = null;
function carregarSprites() { if (!spritesPoke) { spritesPoke = {}; window.api.sprites().then(v => { spritesPoke = v || {}; $('pokeCards')._html = null; renderPokeCards(); pintarLado(); }); } }
const spriteDe = (id, shiny) => { const s = spritesPoke?.[id]; const x = s && ((shiny && s[1]) || s[0]); return x ? `../ferramentas/sprites/${x}.webp` : ''; };
const FUNDOS = ['#3a4a2c', '#5a3f2a', '#3b2f5e', '#22405c', '#54303f', '#27504a'];
// o que resolve cada problema: [texto do botão, ação]
const RESOLVE = (a) => { const i = tileInfo[a.id]; return a.fechada ? ['Abrir conta', () => abrirFechada(a.id)] : i?.login ? ['Entrar', () => { if (leveDe(a)) leveAbrirPedido(a); abrirConta(a.id); }] : i?.outra ? ['Jogar aqui', () => retomarConta(a.id)] : i?.desafio ? ['Resolver', () => abrirConta(a.id)] : i?.reconn ? ['Reconectar', () => recarregarConta(a.id)] : ['Abrir', () => abrirConta(a.id)]; };
const chipHtml = ([q, n, i]) => `<i>${i.startsWith('d:') ? (cfg.settings.iconesDrop?.[i.slice(2)] ? `<img src="${escHub(cfg.settings.iconesDrop[i.slice(2)])}" alt="">` : '') : ic(i)}<b>${fmt(q)}</b> ${n}</i>`;
function renderPokeCards() {
  if (document.body.dataset.tela !== 'inicio' || !cfg?.settings?.pokeAccounts) return;
  pintar($('pokeCards'), cfg.settings.pokeAccounts.map((a, k) => {
    const r = resumoConta(a), i = r.i, img = i?.pkId ? spriteDe(i.pkId, i.pkShiny) : '', mal = a.fechada || r.pr || i?.reconn, xp = porHora(a.id, 'XP TREINADOR'), ouro = porHora(a.id, 'LUCRO LÍQUIDO');
    return `<div class="ct ${mal ? 'off' : ''}" role="button" tabindex="0" style="--k:${k};--fundo:${FUNDOS[(i?.pkId || k) % FUNDOS.length]}" data-k="${a.id}" data-conta="${a.id}" aria-label="Abrir ${escHub(a.name)}"><span class="fx"><span class="dot ${r.dot}${r.dot === 'ok' ? ' p' : ''}"></span><span class="nome gr">${escHub(a.name)}</span>${cfg.settings.pokeMain === a.id ? `<span class="principal" title="Conta principal">${ic('star')}</span>` : ''}${leveDe(a) ? `<span class="mu" title="Modo leve">${ic('moon')}</span>` : ''}</span>
      <span class="arte">${img ? `<img src="${img}" alt="">` : ic(a.fechada ? 'lock' : 'swords')}</span><span class="sm mu linha">${escHub(a.fechada ? 'Conta fechada' : !i ? 'Abrindo…' : i.pk ? `${i.pk} · ${huntCurta(i)}` : huntCurta(i))}</span>${mal
      ? `<span class="sm ${r.pr ? 'bad' : 'mu'}" style="margin:10px 0 14px">${escHub(a.fechada ? 'Não está farmando. O login continua salvo.' : r.pr ? r.pr[0].toUpperCase() + r.pr.slice(1) + '.' : 'Reconectando sozinha.')}</span><button class="bt a" data-resolve="${a.id}">${RESOLVE(a)[0]}</button>`
      : `<span class="vals num"><span><b>${curto(xp)}</b>XP por hora</span><span><b>${curto(ouro)}</b>ouro por hora</span></span><span class="fx sm mu num" style="margin-bottom:6px"><span class="gr">Nv ${i?.tlvl != null ? fmt(i.tlvl) : '–'}</span>${i?.pct != null ? Math.floor(i.pct * 100) + '%' : ''}</span><span class="bar"><i style="width:${(i?.pct || 0) * 100}%"></i></span>${r.chips.length ? `<span class="chips">${r.chips.map(chipHtml).join('')}</span>` : ''}<span class="sm mu num mini">${[r.t ? `Sessão de ${r.t.replace(/:\d\d$/, '').replace(/^0(\d)/, '$1').replace(':', ' h ')} min` : '', r.mb].filter(Boolean).join(' · ')}</span>`}</div>`;
  }).join(''));
}
// desenho dos itens: quem sabe o endereço é o próprio jogo (modo leve já lê a lista); fica guardado
async function lerIconesDrop() {
  const a = cfg.settings.pokeAccounts.find(x => pokeViews[x.id] && leveLigado(pokeViews[x.id]));
  if (!a) return;
  const m = await pokeViews[a.id].executeJavaScript(`(() => { const P = window.__plLeve; if (!P?.drops) return null; const F = { 70000: '/img/itens/boss-token.png' }, o = {}; for (const d of P.drops()) { const r = F[d.id] || P.L.icones[d.id]; if (r) o[d.campo] = new URL(r.startsWith('/') ? r : '/assets/' + r, 'https://pokeidle.io').href; } return o; })()`).catch(() => null);
  const ok = Object.fromEntries(Object.entries(m || {}).filter(([, u]) => /^https:\/\/pokeidle\.io\/[\w./-]+$/.test(u)));
  if (Object.keys(ok).length) { cfg.settings.iconesDrop = { ...cfg.settings.iconesDrop, ...ok }; save(); renderPokeCards(); }
}
// janelinha flutuante
window.relatorioDados = () => ({ cpu: uso ? uso.cpu.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '%' : '–', ram: uso ? tamanho(uso.total) : '–', tw: fmt(ganhoHoje('twitch')), kk: fmt(ganhoHoje('kick')),
  contas: cfg.settings.pokeAccounts.map(resumoConta).map(r => ({ nome: r.a.name, dot: r.dot, dir: r.t || r.modo, linha: r.linha, chips: r.chips.map(([q, n]) => [n, fmt(q)]) })) });

// o que está esperando você: [ícone, título, texto, botão, ação, urgente]
let pendAcoes = [];
function pendencias() {
  const s = cfg.settings, out = [], nomes = (l) => l.length > 2 ? `${l.length} contas` : l.join(' e ');
  for (const a of s.pokeAccounts) {
    const i = tileInfo[a.id], pr = problema(i); if (a.fechada || !i) continue;
    if (pr) { const [b, f] = RESOLVE(a); out.push(['alert', a.name, pr[0].toUpperCase() + pr.slice(1), b, f, 1]); }
    else { const falta = itensDaConta(a.id).farm.filter(x => x.est === 'zero' && (x.tipo !== 'bola' || /^ultra/i.test(x.nome))); if (falta.length) out.push(['alert', a.name, `Acabou: ${falta.map(x => x.nomeLongo).join(', ')}`, 'Abrir', () => abrirConta(a.id), 1]); }
  }
  for (const p of PLATFORMS) if (s.tinhaLogin?.[p] === false && s.farmar?.[p] !== false) out.push(['key', `Login da ${platName(p)} expirou`, 'As lives não rendem pontos sem ele', 'Entrar', () => $(p === 'twitch' ? 'loginTwitch' : 'loginKick').click(), 1]);
  const votos = s.pokeAccounts.filter(a => !a.fechada && votoLiberado(votoInfo[a.id]));
  if (votos.length) out.push(['star', 'Voto liberado', `Em ${nomes(votos.map(a => a.name))}`, 'Votar', () => abrirVotosLiberados()]);
  for (const p of PLATFORMS) {
    const l = boostState[p]; if (autoDe(p) || !Array.isArray(l) || l.find(x => typeOf(x.name) === 'xp')?.time) continue;
    const c = cfg.channels.filter(c => c.platform === p && pointsOf(c)?.balance >= precoDe(c, 'xp').custo).sort((a, b) => pointsOf(b).balance - pointsOf(a).balance)[0];
    const pr = c && precoDe(c, 'xp');
    if (c) out.push(['gift', `Bônus de XP acabou na ${platName(p)}`, `${fmt(pr.custo)} pontos em ${c.name} renovam por ${pr.h} h`, 'Resgatar', () => openRedeem(c)]);
  }
  return out;
}
function pintarInicio() {
  const accs = cfg.settings.pokeAccounts, abertas = accs.filter(a => !a.fechada), ok = accs.filter(contaBoa).length, probs = accs.filter(a => !a.fechada && problema(tileInfo[a.id]));
  $('iniTitulo').textContent = !abertas.length ? 'Todas as contas estão fechadas.' : !accs.some(a => tileInfo[a.id]) ? 'Abrindo as contas…'
    : probs.length ? `${ok ? `${ok} conta${ok > 1 ? 's' : ''} caçando. ` : ''}${probs.length === 1 ? `${probs[0].name} precisa` : `${probs.length} precisam`} de você.`
    : ok < abertas.length ? `${ok} de ${abertas.length} contas caçando. As outras estão voltando.` : ok === 1 ? 'Tudo rodando. Sua conta está caçando.' : `Tudo rodando. As ${ok} contas estão caçando.`;
  carregarSprites();
  renderPokeCards();
  const pend = pendencias(); pendAcoes = pend.map(x => x[4]);
  pintar($('iniPend'), pend.length ? pend.map(([i, t, d, b, , u], k) => `<div class="li"><span class="icq ${u ? 'bad' : ''}">${ic(i)}</span><span class="gr"><b>${escHub(t)}</b><span class="mu sm" style="display:block">${escHub(d)}</span></span><button class="bt ${u ? 'a' : ''}" data-pend="${k}">${b}</button></div>`).join('') : `<div class="vazio"><span class="icq">${ic('check')}</span>Nada pendente. Pode deixar rodando.</div>`);
  contar($('iniPts'), ganhoHoje('twitch') + ganhoHoje('kick'));
  const tw = farmDias('twitch', 7), kk = farmDias('kick', 7), sem = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  pintar($('iniGrf'), barrasPontos(tw.map((d, k) => ({ rot: k === 6 ? 'hoje' : sem[new Date(d.d + 'T12:00').getDay()], dica: `${d.d.slice(8)}/${d.d.slice(5, 7)}: Twitch +${fmt(d.t)}, Kick +${fmt(kk[k].t)}`, twitch: d.t, kick: kk[k].t }))));
  const h = totaisDoDia(diaDetalhe(0));
  pintar($('iniHoje'), [[h.shinies, h.shinies === 1 ? 'shiny' : 'shinies'], [h.drops, 'drops raros'], [curto(h.ouro), 'ouro'], [h.bonus, 'bônus resgatados']].map(([v, n]) => `<div><b class="big num">${v}</b><span class="mu sm">${n}</span></div>`).join(''));
}
// shiny novo: aviso com o desenho e brilho no cartão da conta
function festaShiny(id, p) {
  toast('sparkles', 'Shiny capturado!', `${accName(id)} pegou ${p.nome}${p.pot ? `, P${p.pot}` : ''}.`, spriteDe(p.esp, true));
  const c = document.querySelector(`#pokeCards [data-conta="${CSS.escape(id)}"]`);
  if (c && !document.hidden) { c.classList.add('shy'); setTimeout(() => c.classList.remove('shy'), 4800); }
}

// ---------- contas na coluna do Foco ----------
function renderAbas() {
  const s = cfg.settings;
  if (document.body.dataset.tela !== 'contas') return;
  pintar($('pokeAbas'), s.pokeAccounts.map(a => { const r = resumoConta(a), i = r.i;
    return `<button class="aba ${s.pokeSel === a.id ? 'on' : ''} ${a.fechada ? 'fech' : ''}" data-conta="${a.id}" data-k="${a.id}" title="Botão direito: mais opções"><span class="fx"><span class="dot ${r.dot}"></span><b class="gr linha">${escHub(a.name)}</b><span class="mu sm num">${r.mb}</span></span><span class="sm linha ${r.pr ? 'bad' : 'mu'}">${escHub(a.fechada ? 'Conta fechada' : r.pr || (i ? huntCurta(i) : 'Abrindo…'))}</span>${i && !r.pr && !a.fechada ? `<span class="vals num"><span><b>${curto(porHora(a.id, 'XP TREINADOR'))}</b>XP por hora</span><span><b>${curto(porHora(a.id, 'CAPTURAS') ?? porHora(a.id, 'LUCRO LÍQUIDO'))}</b>${porHora(a.id, 'CAPTURAS') != null ? 'capturas por hora' : 'ouro por hora'}</span></span>` : ''}</button>`; }).join(''));
}

// ---------- monitor ----------
const monHist = { cpu: [], ram: [] }, cpuUlt = [];
function fio(hist) {
  const max = Math.max(...hist, 1), min = Math.min(...hist);
  return `<svg class="fio" viewBox="0 0 100 34" preserveAspectRatio="none" aria-hidden="true"><polyline points="${hist.map((x, i) => `${(i / Math.max(1, hist.length - 1) * 100).toFixed(1)},${(31 - (max === min ? .5 : (x - min) / (max - min)) * 28).toFixed(1)}`).join(' ')}"/></svg>`;
}
async function medirUso() {
  if (document.hidden) return; // janela na bandeja: nem mede
  const m = await window.api.metrics().catch(() => null);
  if (!m) return;
  const por = new Map(m.pages.map(p => [p.id, p])), mbDe = (wv) => { try { return por.get(wv.getWebContentsId())?.mb || 0; } catch { return 0; } };
  const porConta = Object.fromEntries(cfg.settings.pokeAccounts.map(a => [a.id, pokeViews[a.id] ? mbDe(pokeViews[a.id]) : 0]));
  const contas = Object.values(porConta).reduce((a, b) => a + b, 0), lives = (p) => m.pages.filter(x => x.type === 'webview' && x.url.startsWith(p === 'twitch' ? 'www.twitch.tv/' : 'kick.com/')).reduce((t, x) => t + x.mb, 0), tw = lives('twitch'), kk = lives('kick');
  uso = { porConta, contas, twitch: tw, kick: kk, app: Math.max(0, m.total - contas - tw - kk), total: m.total, cpu: m.cpu };
  cpuUlt.push(m.cpu); if (cpuUlt.length > 4) cpuUlt.shift();
  uso.cpu = m.cpu = cpuUlt.reduce((a, b) => a + b, 0) / cpuUlt.length; // média de uns 20 s
  for (const [k, v] of [['cpu', m.cpu], ['ram', m.total]]) { monHist[k].push(v); if (monHist[k].length > 60) monHist[k].shift(); }
  if (document.body.dataset.tela === 'inicio') {
    $('monCpu').textContent = m.cpu.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '%'; $('monCpuG').innerHTML = fio(monHist.cpu);
    $('monRam').textContent = tamanho(m.total); $('monRamG').innerHTML = fio(monHist.ram);
    $('monRamT').textContent = `memória, de ${(m.ram / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 0 })} GB`;
    const ps = [['Contas', contas, 'var(--text)'], ['Twitch', tw, 'var(--twitch)'], ['Kick', kk, 'var(--kick)'], ['Z Deck', uso.app, '#6b7aa8']];
    pintar($('monPartes'), `<div class="mem">${ps.map(([, v, c]) => `<i style="flex:${Math.max(.001, v / Math.max(1, m.total)).toFixed(3)};background:${c}"></i>`).join('')}</div><div class="leg num">${ps.map(([n, v, c]) => `<span><i style="background:${c}"></i>${n}<b>${tamanho(v)}</b></span>`).join('')}</div>`);
  }
  hubAtualizar();
}
const BLOCOS = [['bonus', 'Bônus de XP'], ['sessao', 'XP por hora'], ['custos', 'Ouro da sessão'], ['shiny', 'Shiny'], ['drops', 'Drops raros'], ['mochila', 'Estoque'], ['conta', 'Níveis e moedas']];

(async function hubInit() {
  while (!cfg || !cfg.settings.pokeAccounts || !Object.keys(pokeTiles).length && cfg.settings.pokeAccounts.length) await sleep(150);
  const s = cfg.settings;
  document.querySelectorAll('#lado [data-tela]').forEach(b => b.onclick = () => mostrarTela(b.dataset.tela));
  document.querySelectorAll('[data-ir]').forEach(b => b.onclick = () => mostrarTela(b.dataset.ir));
  const menuDe = (el) => { el.oncontextmenu = (e) => { const b = e.target.closest('[data-conta]'); if (!b) return; e.preventDefault(); const r = b.getBoundingClientRect(); menuConta(b.dataset.conta, e.clientX || r.left, e.clientY || r.bottom); }; };
  menuDe($('pokeAbas')); menuDe($('pokeCards'));
  $('pokeAbas').onclick = (e) => { const id = e.target.closest('[data-conta]')?.dataset.conta; if (id) { abrirFechada(id); focarConta(id); } };
  const deck = $('pokeCards');
  deck.onclick = (e) => { const r = e.target.closest('[data-resolve]'), b = e.target.closest('[data-conta]'); if (r) return RESOLVE(s.pokeAccounts.find(a => a.id === r.dataset.resolve))[1](); if (b) abrirConta(b.dataset.conta); };
  deck.onkeydown = (e) => { if (e.key === 'Enter' && e.target.matches('.ct')) abrirConta(e.target.dataset.conta); };
  deck.onmousemove = (e) => { const c = e.target.closest('.ct'); if (!c || calmo()) return; const r = c.getBoundingClientRect(); c.style.setProperty('--ry', ((e.clientX - r.left) / r.width - .5) * 12 + 'deg'); c.style.setProperty('--rx', (.5 - (e.clientY - r.top) / r.height) * 10 + 'deg'); };
  $('iniPend').onclick = (e) => { const b = e.target.closest('[data-pend]'); if (b) pendAcoes[+b.dataset.pend]?.(); };
  $('blocosMenu').innerHTML = BLOCOS.map(([k, n]) => `<div class="op"><div>${n}</div><label class="sw"><input type="checkbox" data-k="${k}" aria-label="${n}" ${(s.blocosFora || []).includes(k) ? '' : 'checked'}><i></i></label></div>`).join('') + '<p class="mu sm" style="padding:8px 0">Vale para o painel das contas em modo leve.</p>';
  $('blocosMenu').onchange = () => { s.blocosFora = [...$('blocosMenu').querySelectorAll('input')].filter(x => !x.checked).map(x => x.dataset.k); save(); s.pokeAccounts.forEach(leveAjustes); };
  setInterval(() => { if (document.hidden || document.body.dataset.tela !== 'contas') return; for (const a of s.pokeAccounts) { const t = pokeTiles[a.id]?.querySelector('.ttime'), v = pokeViews[a.id] ? tempoSessao(a.id) : ''; if (t) t.innerHTML = v ? ic('clock') + v : ''; } }, 1000);
  const recolhe = () => { document.body.classList.toggle('lado-fino', !!s.ladoFino); $('ladoRecolher').title = s.ladoFino ? 'Mostrar os nomes' : 'Recolher o menu'; $('ladoRecolher').setAttribute('aria-label', $('ladoRecolher').title); };
  $('ladoC').onclick = (e) => { const b = e.target.closest('[data-conta]'); if (b) abrirConta(b.dataset.conta); };
  $('ladoL').onclick = (e) => { if (e.target.closest('.ll')) mostrarTela('lives'); };
  new ResizeObserver(marcarMenu).observe($('lado')); // o marcador acompanha a altura da janela e o recolher
  $('ladoRecolher').onclick = () => { s.ladoFino = !s.ladoFino; save(); recolhe(); setTimeout(fitAllPokeZoom, 350); };
  recolhe();
  $('leveTodas').onchange = () => leveEmTodas($('leveTodas').checked).then(hubAtualizar);
  $('fps').onclick = (e) => { const b = e.target.closest('[data-fps]'); if (!b) return; s.fps = +b.dataset.fps; save(); pintarPeso(); s.pokeAccounts.forEach(leveAjustes); };
  $('recarregarH').value = String(s.recarregarH || 0);
  $('recarregarH').onchange = () => { s.recarregarH = +$('recarregarH').value; save(); };
  const dorme = () => document.body.classList.toggle('dorme', document.hidden);
  document.addEventListener('visibilitychange', () => { dorme(); if (!document.hidden) medirUso(); }); dorme();
  if (s.tela === 'twitch' || s.tela === 'kick') { s.livesPlat = s.tela; s.tela = 'lives'; } // eram duas telas até a 1.5
  mostrarTela(s.tela || 'inicio');
  addEventListener('resize', marcarMenu);
  medirUso(); setInterval(medirUso, 5e3); setTimeout(lerIconesDrop, 30e3);
})();
