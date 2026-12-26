// Tela Configurações: uma mesa com seis cartas; cada uma abre a sua página. Todos os controles existem desde o início
// (as automações os procuram pelo id), só ficam escondidos. Aqui moram também os avisos do computador e do Discord.
const ajSel = (id, nome, ops, cls = '') => `<select id="${id}" class="${cls}" aria-label="${nome}">${ops.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select>`;
const ajCarta = (id, icone, tit, txt) => `<label class="tl" data-op="${tit}"><input type="checkbox" id="${id}" aria-label="${tit}"><span class="tli">${ic(icone)}</span><b>${tit}</b><span class="sm">${txt}</span></label>`;
const ajFixa = (icone, tit, txt, ctl, extra = '') => `<div class="tl" data-op="${tit}" ${extra}><span class="tli">${icone.startsWith('m:') ? marca(icone.slice(2)) : ic(icone)}</span><b>${tit}</b><span class="sm">${txt}</span>${ctl}</div>`;

// tipo: [ícone, nome, explicação, computador, Discord] (os dois últimos: como vem de fábrica)
const AVISO_DE = {
  shiny: ['sparkles', 'Shiny capturado', 'No modo leve ou com o jogo aberto.', 1, 1],
  shinyVisto: ['eye', 'Shiny apareceu', 'Antes de saber se foi capturado.', 1, 0],
  drop: ['star', 'Drop raro', 'Boss Token, fragmentos, Osso do Sacrifício e outros.', 1, 1],
  venda: ['coin', 'Venda no mercado', 'Uma conta vendeu um item.', 1, 1],
  dm: ['chat', 'Mensagem privada', 'Outro jogador escreveu para uma conta.', 1, 1],
  parada: ['alert', 'Farm parada ou sem bolas', 'Pokémon desmaiado ou pokebolas no fim.', 1, 1],
  hunt: ['pin', 'Troca de hunt', 'O app mudou a hunt sozinho.', 0, 0],
  login: ['key', 'Login expirado', 'Twitch, Kick ou PokeIdle pediu login.', 1, 1],
  lives: ['play', 'Lives sem dar pontos', 'Nenhuma live da plataforma pontua há 40 min.', 1, 1],
  conta: ['lock', 'Conta parou', 'Caiu, abriu em outro lugar ou pede verificação.', 1, 1],
  voto: ['check', 'Voto liberado', 'Já dá para votar de novo.', 1, 1],
  bonus: ['gift', 'Bônus do jogo', 'Resgatado ou sem pontos para resgatar.', 0, 0],
  resumo: ['chart', 'Resumo do dia', 'Shinies, drops, XP, ouro e pontos numa mensagem só.', 0, 1],
};
const avisoLigado = (tipo, onde) => { const v = cfg.settings.avisos?.[tipo]?.[onde]; return v === undefined ? !!AVISO_DE[tipo]?.[onde === 'pc' ? 3 : 4] : !!v; };
const avisoOnde = (k) => (avisoLigado(k, 'pc') ? 1 : 0) + (avisoLigado(k, 'dc') ? 2 : 0); // 3 nos dois, 1 só computador, 2 só Discord, 0 nenhum
const FAIXAS = [[3, 'Nos dois', 'Computador e Discord'], [1, 'Só no computador', 'Aviso do Windows'], [2, 'Só no Discord', 'Mesmo longe do PC'], [0, 'Só na Atividade', 'Sem avisar']];

// ajustes prontos: [todas em modo leve, leve fora da tela, Ultra, limpar cache], quadros por segundo
const PESOS = {
  Leve: [[1, 1, 1, 1], 15, 'Para PC fraco ou para deixar rodando enquanto joga outra coisa.', 1],
  Equilibrado: [[0, 1, 0, 1], 30, 'Conta fora da tela fica leve, a que você olha fica completa.', 2],
  Bonito: [[0, 0, 0, 1], 60, 'Jogo liso e com todos os efeitos. Pede mais do computador.', 3],
};
const PESO_IDS = ['leveTodas', 'leveFora', 'ultraBtn', 'limparNaRecarga'];
const pesosHtml = () => `<div class="pes" role="group" aria-label="Peso no computador">${Object.entries(PESOS).map(([k, v]) => `<button data-peso="${k}"><span class="pil">${[1, 2, 3].map(n => `<i class="${n <= v[3] ? 'c' : ''}"></i>`).join('')}</span><b>${k}</b><span class="sm">${v[2]}</span></button>`).join('')}</div>`;

// uma linha por automação: nome, como está agora e a chave. Clicar abre o detalhe por conta
const autoLinha = (id, icone, nome, txt, dentro = '<div class="auc num"></div>') => `<div class="au" data-au="${id}" data-op="${nome}"><div class="aul"><button class="aub" aria-expanded="false" aria-controls="aud-${id}"><span class="tli">${ic(icone)}</span><b>${nome}</b><span class="est num"></span>${ic('right')}</button><label class="sw"><input type="checkbox" id="${id}" aria-label="${nome}"><i></i></label></div><div class="aud" id="aud-${id}"><div><div class="aui">${dentro}<p class="mu sm">${txt}</p></div></div></div></div>`;
// Repor itens: uma frase por item ("quando restar X, completar até Y") e o estoque de cada conta
const REPOR_NOMES = { bola: 'Pokébola', pocao: 'Poção', revive: 'Revive' };
const reporHtml = () => Object.entries(REPOR_NOMES).map(([k, n]) => `<div class="rit" data-rt="${k}"><div class="rfr"><select data-rc="item" aria-label="${n}"></select><span>Quando restar</span><input data-rc="min" inputmode="numeric" maxlength="5" aria-label="${n}: repor quando restar"><span>completar até</span><input data-rc="max" inputmode="numeric" maxlength="5" aria-label="${n}: completar até"></div><label class="sw"><input type="checkbox" data-rc="on" aria-label="Repor ${n}"><i></i></label><span class="rcu mu sm num"></span></div>`).join('') +
  '<div class="rfr rgu"><span>Sempre guardar</span><input id="reporGuardar" inputmode="numeric" maxlength="15" aria-label="Ouro que nunca é gasto em cada conta"><span>de ouro em cada conta</span></div><div class="auc num" id="reporContas"></div>';
const reporOpcoes = (k) => k !== 'bola' ? REPOR_ITENS[k].map(([, n, p]) => [n, p]) : Object.values(tileInfo).find(i => i?.loja)?.loja || [];
function pintarRepor() {
  const r = reporCfg(), foco = document.activeElement, por = (e, v) => { if (e !== foco && e.value !== v) e.value = v; };
  $('autoRepor').checked = !!r.ligado;
  for (const k of Object.keys(REPOR_NOMES)) {
    const x = r[k], e = document.querySelector(`[data-rt="${k}"]`), c = (n) => e.querySelector(`[data-rc="${n}"]`), ops = reporOpcoes(k), preco = ops.find(o => o[0] === x.item)?.[1];
    e.classList.toggle('off', !x.on); c('on').checked = x.on;
    if (c('item') !== foco) { pintar(c('item'), (ops.some(o => o[0] === x.item) ? ops : [[x.item], ...ops]).map(([n]) => `<option value="${escHub(n)}">${escHub(n)}</option>`).join('')); por(c('item'), x.item); }
    por(c('min'), fmt(x.min)); por(c('max'), fmt(x.max));
    e.querySelector('.rcu').textContent = preco ? `Cada reposição custa perto de ${fmt((x.max - x.min) * preco)} de ouro por conta.` : '';
  }
  por($('reporGuardar'), fmt(r.guardar));
  pintar($('reporContas'), cfg.settings.pokeAccounts.map(a => `<div><b>${escHub(a.name)}</b>${Object.keys(REPOR_NOMES).map(k => { const e = reporEstoque(tileInfo[a.id], k); return `<span class="sm rln ${!e?.usa ? 'mu' : e.qtd <= r[k].min ? 'warn' : ''}"><span>${escHub(r[k].item)}</span><span>${!e ? '–' : e.usa ? fmt(e.qtd) : 'Não usa'}</span></span>`; }).join('')}</div>`).join(''));
}
function mudarRepor(ev) {
  const r = reporCfg(), e = ev.target, num = (teto) => Math.min(teto, Number(e.value.replace(/\D/g, '')) || 0);
  if (e.id === 'autoRepor') r.ligado = e.checked;
  else if (e.id === 'reporGuardar') { r.guardar = num(1e12); e.value = fmt(r.guardar); }
  else {
    const x = r[e.closest('[data-rt]')?.dataset.rt], c = e.dataset.rc; if (!x) return;
    if (c === 'on') { x.on = e.checked; if (x.on) r.ligado = true; } else if (c === 'item') x.item = e.value;
    else { x[c] = num(9999); if (c === 'min') x.min = Math.min(x.min, 9998); if (x.max <= x.min) { if (c === 'max') x.max = x.min + 1; else x.max = Math.min(9999, x.min + 1); } e.value = fmt(x[c]); }
  }
  save(); pintarAuto();
}
const horaOvo = (t) => new Date(t).toLocaleString('pt-BR', { ...(new Date(t).toDateString() === new Date().toDateString() ? {} : { day: '2-digit', month: '2-digit' }), hour: '2-digit', minute: '2-digit' });
// cada uma devolve [resumo, [[conta, situação, classe]]]
const AUTO = {
  autoRepor(accs) {
    const l = ['bola', 'pocao', 'revive'].filter(reporLiga), baixo = accs.filter(a => l.some(k => { const e = reporEstoque(tileInfo[a.id], k); return e?.usa && e.qtd <= reporCfg()[k].min; })).length;
    return [!l.length ? 'Escolha um item' : baixo ? `Acabando em ${baixo} conta${baixo > 1 ? 's' : ''}` : `${l.length} de 3 itens`, null];
  },
  autoOvos(accs) {
    const l = accs.map(a => [a, ovosEstado[a.id]?.info]), lidas = l.filter(([, o]) => o), fins = lidas.filter(([, o]) => o.fim).map(([, o]) => o.fim), n = lidas.reduce((t, [, o]) => t + o.total - o.livres, 0);
    return [lidas.some(([, o]) => o.erro) ? 'Uma conta não conseguiu' : fins.length ? `Próximo às ${horaOvo(Math.min(...fins))}` : n ? `${n} chocando` : lidas.length ? 'Sem ovo na mochila' : 'Esperando as contas',
      l.map(([a, o]) => { const c = o ? o.total - o.livres : 0; return [a.name, !o ? '–' : o.erro ? `Não deu: ${o.erro}` : c ? `${c} de ${o.total} chocando${o.mochila ? `, ${o.mochila} na mochila` : ''}` : o.mochila ? `${o.mochila} na mochila` : 'Sem ovo', o?.erro ? 'warn' : c ? 'ok' : '']; })];
  },
  ajVoto(accs) {
    const l = accs.map(a => [a, votoInfo[a.id]]), n = l.filter(([, v]) => votoLiberado(v)).length, falta = (v) => v.esperaMs - (Date.now() - v.em), esp = l.filter(([, v]) => v?.ativo && !votoLiberado(v) && falta(v) > 0).map(([, v]) => falta(v));
    return [n ? `Liberado em ${n} conta${n > 1 ? 's' : ''}` : esp.length ? `Próximo em ${horasTxt(Math.min(...esp))}` : 'Esperando as contas', l.map(([a, v]) => [a.name, !v || v.erro ? '–' : !v.ativo ? 'Voto desligado' : votoLiberado(v) ? 'Liberado' : falta(v) > 0 ? `Em ${horasTxt(falta(v))}` : '–', votoLiberado(v) ? 'ok' : ''])];
  },
  ajBau() { const n = Object.values(stats().points || {}).filter(x => x.plat === 'twitch').reduce((t, x) => t + (x.baus || 0), 0); return [n ? `${fmt(n)} hoje` : 'Nenhum hoje', []]; },
};
let autoAberta = null;
function pintarAuto() {
  if (!cfg?.settings?.pokeAccounts) return;
  pintarRepor();
  for (const [id, f] of Object.entries(AUTO)) {
    const e = document.querySelector(`[data-au="${id}"]`); if (!e) return;
    const on = $(id).checked, [txt, contas] = f(cfg.settings.pokeAccounts), ab = autoAberta === id;
    e.classList.toggle('on', on); e.classList.toggle('ab', ab); e.querySelector('.aub').setAttribute('aria-expanded', ab);
    pintar(e.querySelector('.est'), escHub(on ? txt : 'Desligado'));
    if (contas) pintar(e.querySelector('.auc'), contas.map(([n, t, c]) => `<div><b>${escHub(n)}</b><span class="sm ${c || 'mu'}">${escHub(t)}</span></div>`).join(''));
  }
}
const SECOES = {
  peso: ['Peso no computador', pesosHtml() + `<h2 class="mt2">Ajuste fino</h2><p class="mu sm">Mexeu aqui, vira o seu próprio ajuste.</p><div class="tls">` +
    ajFixa('gauge', 'Quadros por segundo', 'O farm não muda.', '<div class="seg baixo" id="fps" role="group" aria-label="Quadros por segundo"><button data-fps="15">15</button><button data-fps="30">30</button><button data-fps="60">60</button><button data-fps="0">Livre</button></div>') +
    ajCarta('leveTodas', 'moon', 'Todas em modo leve', 'Fecha a página do jogo e mantém só a conexão.') + ajCarta('leveFora', 'eye', 'Leve fora da tela', 'Depois de 5 min escondida ou minimizada.') +
    ajCarta('ultraBtn', 'bolt', 'Ultra Economia do jogo', 'Usa o modo do próprio PokeIdle.') + ajCarta('limparNaRecarga', 'trash', 'Limpar cache ao recarregar', 'O login continua.') +
    ajFixa('refresh', 'Recarregar as contas', 'Só as que estão fora da tela, uma por vez.', ajSel('recarregarH', 'Recarregar as contas', [[0, 'Desligado'], [1, 'A cada 1 h'], [2, 'A cada 2 h'], [4, 'A cada 4 h'], [8, 'A cada 8 h'], [12, 'A cada 12 h'], [24, 'A cada 24 h']], 'baixo')) +
    ajFixa('clock', 'Conferir as lives', 'De quanto em quanto tempo.', ajSel('interval', 'Conferir as lives', [[15, 'A cada 15 s'], [30, 'A cada 30 s'], [60, 'A cada 1 min'], [120, 'A cada 2 min']], 'baixo')) + '</div>'],
  avisos: ['Avisos', `<div class="fx wrap" style="margin-bottom:16px"><p class="mu gr">Arraste cada aviso para onde ele deve chegar, ou clique nele para escolher.</p><button class="bt" id="avTeste">Enviar teste</button><span class="fx sm" data-op="Som nos avisos">Com som <label class="sw"><input type="checkbox" id="avisoSom" aria-label="Som nos avisos"><i></i></label></span></div><div class="nota" id="avNota"><span class="gr">O Discord ainda não está conectado. Até lá, nada chega por ele.</span><button class="bt a" data-sec="discord">Conectar</button></div><div id="avFaixas"></div>`],
  sozinho: ['Automações', '<div class="cx aus">' +
    autoLinha('autoRepor', 'box', 'Repor itens', 'Compra na loja do jogo, só com ouro. Só o que a automação do jogo usa em cada conta.', reporHtml()) +
    autoLinha('autoOvos', 'sparkles', 'Chocar ovos', 'Começa pelo Shiny, depois P4, P3 e P2. Nunca compra chocadeira.') +
    autoLinha('ajVoto', 'star', 'Abrir o voto', 'Só abre a janela. O clique em votar é seu.') +
    autoLinha('ajBau', 'chest', 'Pegar baús da Twitch', 'Nas lives que estão tocando.') + '</div>'],
  extensoes: ['Extensões', '<p class="mu">Feitas por outras pessoas da comunidade. O Z Deck só liga nas suas contas.</p><div class="exs" id="extLista"></div>'],
  discord: ['Discord', '<div id="dcLinha"></div>'],
  contas: ['Logins', '<div class="tls">' + ajFixa('cards', 'PokeIdle', '<span id="ajPoke"></span>', '<button class="bt baixo" id="ajVerContas">Ver contas</button>') +
    ajFixa('m:twitch', 'Twitch', '<span class="acct-st">verificando…</span>', '<button class="bt baixo" id="loginTwitch">Entrar</button>', 'id="acctTwitch"') + ajFixa('m:kick', 'Kick', '<span class="acct-st">verificando…</span>', '<button class="bt baixo" id="loginKick">Entrar</button>', 'id="acctKick"') +
    '</div><p class="mu sm mt" style="max-width:75ch">O login fica na sessão de cada site. O Z Deck não guarda senhas. Twitch e Kick avisam que farmar pontos com várias contas pode dar ban por IP.</p>'],
  app: ['O app', '<div class="tls">' + ajCarta('ajAnima', 'sparkles', 'Animações', 'Desligue se o computador for mais fraco.') + ajCarta('ajInicio', 'external', 'Iniciar com o Windows', 'Abre minimizado, perto do relógio.') + ajCarta('mutePc', 'volOff', 'Lives mudas', 'Continuam contando pontos. O som de cada jogo fica na barra da conta.') +
    ajFixa('memory', 'Memória por página', 'Quanto cada conta e cada live gasta.', '<button class="bt baixo" id="showMem">Ver detalhes</button>') + ajFixa('info', 'Versão', '<span id="ajVersao"></span>Projeto da comunidade, sem ligação com o PokeIdle.', '<button class="bt baixo" id="ajNovidades">Ver novidades</button>') +
    ajFixa('star', 'Créditos e licenças', 'De onde vêm os dados, os desenhos e a fonte do app.', '<button class="bt baixo" id="ajLicencas">Ver licenças</button>') + '</div>'],
};
$('cc').innerHTML = `<div data-pag="mesa" class="mc"><section class="cx c7"><div class="fx"><h2 class="gr">Peso no computador</h2><button class="bt" data-sec="peso">Ajuste fino</button></div>${pesosHtml()}</section>
  <button class="abre c5" data-sec="avisos"><h2>Avisos</h2><span class="pil2">${['shiny', 'conta', 'drop'].map((k, i) => `<span style="--k:${i}">${ic(AVISO_DE[k][0])}${AVISO_DE[k][1]}</span>`).join('')}</span><span class="mu" id="mesaAvisos"></span></button>
  <button class="abre c4" data-sec="sozinho"><span class="tli">${ic('bolt')}</span><h2>Automações</h2><span class="mu">Repor itens, chocar ovos, pegar baús</span></button>
  <button class="abre c4" data-sec="discord"><span class="tli" id="mesaDcI">${ic('chat')}</span><h2>Discord</h2><span class="mu" id="mesaDc"></span></button>
  <button class="abre c4" data-sec="contas"><span class="tli">${ic('user')}</span><h2>Logins</h2><span class="mu">PokeIdle, Twitch e Kick</span></button>
  <button class="abre c4" data-sec="extensoes"><span class="tli">${ic('puzzle')}</span><h2>Extensões</h2><span class="mu">/hunt e Rotom Sniper</span></button>
  <button class="abre fina c8" data-sec="app"><span class="tli">${ic('settings')}</span><span class="gr"><h2>O app</h2><span class="mu">Animações, início com o Windows, som, versão e créditos</span></span>${ic('right')}</button></div>` +
  Object.entries(SECOES).map(([k, [, h]]) => `<div data-pag="${k}" hidden>${h}</div>`).join('') + '<div data-pag="achados" class="cx" hidden></div>';

let ajSec = null, dc = { tem: false }, dcMsg = '', avAberto = null;
function pintarPeso() {
  const s = cfg.settings, agora = PESO_IDS.map(id => +$(id).checked), fps = Number(s.fps) || 0;
  const qual = Object.keys(PESOS).find(k => PESOS[k][1] === fps && PESOS[k][0].every((v, i) => v === agora[i]));
  document.querySelectorAll('[data-peso]').forEach(b => { b.classList.toggle('on', b.dataset.peso === qual); b.setAttribute('aria-pressed', b.dataset.peso === qual); });
  document.querySelectorAll('#fps button').forEach(b => b.classList.toggle('on', +b.dataset.fps === fps));
}
function aplicarPeso(nome) {
  const [ligas, fps] = PESOS[nome], s = cfg.settings;
  s.fps = fps; save(); s.pokeAccounts.forEach(leveAjustes);
  // o que mexe nas contas vale sempre, mesmo com a chave já nessa posição: pode ter conta em outro estado
  const [leve, fora, ultra, limpar] = ligas.map(Boolean);
  s.leveFora = fora; s.limparNaRecarga = limpar; save();
  PESO_IDS.forEach((id, i) => { $(id).checked = !!ligas[i]; });
  leveEmTodas(leve).then(hubAtualizar); definirUltra(ultra);
  pintarPeso();
}
function pintarFaixas() {
  const todos = Object.keys(AVISO_DE);
  pintar($('avFaixas'), `<div class="fai">${FAIXAS.map(([o, n, d]) => { const l = todos.filter(k => avisoOnde(k) === o); return `<section data-fx="${o}"><h3>${n} <span class="mu num">${l.length}</span></h3><p class="mu sm">${d}</p>${l.map(k => { const [i, t, txt] = AVISO_DE[k], ab = avAberto === k; return `<div class="ev ${ab ? 'ab' : ''}" draggable="true" data-ev="${k}" data-k="${k}"><button class="evb" aria-expanded="${ab}">${ic(i)}<span>${t}</span></button>${ab ? `<div class="evd"><p class="mu sm">${txt}</p>${k === 'venda' ? ajSel('avVenda', 'Avisar de vendas em', [['todas', 'Gemas e gold'], ['gemas', 'Só gemas'], ['gold', 'Só gold']]) : k === 'resumo' ? ajSel('avHora', 'Hora do resumo', [[23, 'Às 23:00'], [20, 'Às 20:00'], [8, 'Às 8:00, do dia anterior']]) : ''}<p class="sm" style="margin-top:6px">Mandar para</p><div class="evm">${FAIXAS.filter(f => f[0] !== o).map(f => `<button class="tag" data-para="${f[0]}">${f[1]}</button>`).join('')}</div></div>` : ''}</div>`; }).join('')}</section>`; }).join('')}</div>`);
  if ($('avVenda')) $('avVenda').value = cfg.settings.avisoVenda || 'todas';
  if ($('avHora')) $('avHora').value = String(cfg.settings.resumoHora ?? 23);
}
function moverAviso(k, para) { if (!AVISO_DE[k]) return; (cfg.settings.avisos ||= {})[k] = { pc: !!(para & 1), dc: !!(para & 2) }; avAberto = null; save(); troca(() => { pintarFaixas(); pintarAjustes(); }); }
function pintarAjustes() {
  if (!cfg?.settings?.pokeAccounts) return;
  const s = cfg.settings, accs = s.pokeAccounts, dentro = accs.filter(contaBoa).length, n = (b) => Object.keys(AVISO_DE).filter(k => avisoOnde(k) & b).length;
  $('ajPoke').textContent = `${dentro} de ${accs.length} conta${accs.length === 1 ? '' : 's'} conectada${accs.length === 1 ? '' : 's'}`;
  $('ajVoto').checked = s.votoAuto !== false; $('autoOvos').checked = s.autoOvos !== false; $('leveFora').checked = !!s.leveFora; $('limparNaRecarga').checked = s.limparNaRecarga !== false;
  $('avisoSom').checked = s.avisoSom !== false; $('ajAnima').checked = s.animacoes !== false; $('ajBau').checked = !!s.autoBonus;
  $('avNota').hidden = !!dc.pronto; $('mesaAvisos').textContent = `${n(1)} no computador, ${n(2)} no Discord`;
  $('mesaDc').textContent = dc.pronto ? 'Conectado' : 'Conecte com um clique, sem token'; $('mesaDcI').className = 'tli' + (dc.pronto ? ' vale' : ''); $('mesaDcI').innerHTML = ic(dc.pronto ? 'check' : 'chat');
  pintarPeso(); pintarFaixas(); pintarAuto();
}
function mostrarSecao(sec) {
  ajSec = SECOES[sec] ? sec : null; $('cfb').value = '';
  document.querySelectorAll('#cc > [data-pag]').forEach(x => { x.hidden = x.dataset.pag !== (ajSec || 'mesa'); });
  $('cft').innerHTML = ajSec ? `<button class="ib" id="cfv" aria-label="Voltar" title="Voltar">${ic('left')}</button><h1>${SECOES[ajSec][0]}</h1>` : '<h1>Configurações</h1>';
  if ($('cfv')) $('cfv').onclick = () => mostrarSecao(null);
  const pg = document.querySelector(`#cc > [data-pag="${ajSec || 'mesa'}"]`); pg.classList.remove('et'); void pg.offsetWidth; pg.classList.add('et');
  $('ajustes').scrollTop = 0; avAberto = null;
}
async function abrirAjustes(sec) {
  mostrarSecao(sec); pintarAjustes(); lerExtensoes();
  dc = await window.api.discordEstado().catch(() => dc);
  pintarDiscord(); pintarAjustes(); refreshLogins();
  window.api.inicioLer().then(v => { $('ajInicio').checked = !!v; }).catch(() => {});
  window.api.metrics().then(m => { $('ajVersao').textContent = `Z Deck ${m.versao}. `; }).catch(() => {});
}
// busca nas opções
const semAcento = (t) => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const ajOpcoes = () => [...document.querySelectorAll('#cc [data-op]')].map(e => ({ nome: e.dataset.op, sec: e.closest('[data-pag]').dataset.pag, e })).concat(Object.entries(AVISO_DE).map(([k, v]) => ({ nome: 'Aviso: ' + v[1], sec: 'avisos', aviso: k })), [{ nome: 'Conectar o Discord', sec: 'discord' }]);
function irOpcao(o) { mostrarTela('ajustes', o.sec); if (o.aviso) { avAberto = o.aviso; pintarFaixas(); } const e = o.aviso ? document.querySelector(`[data-ev="${o.aviso}"]`) : o.e; if (e) { e.scrollIntoView({ block: 'center' }); (e.querySelector('input, select, button') || e).focus({ preventScroll: true }); } }
function procurarOpcao(q) {
  const pg = document.querySelector('[data-pag="achados"]'); if (!q.trim()) return mostrarSecao(ajSec);
  const l = ajOpcoes().filter(o => semAcento(o.nome).includes(semAcento(q.trim())));
  document.querySelectorAll('#cc > [data-pag]').forEach(x => { x.hidden = x !== pg; });
  pg.replaceChildren(...l.map(o => { const b = document.createElement('button'); b.className = 'ach'; b.innerHTML = `${escHub(o.nome)}<span class="mu sm">${SECOES[o.sec][0]}</span>`; b.onclick = () => irOpcao(o); return b; }));
  if (!l.length) pg.innerHTML = '<p class="mu">Nenhuma opção com esse nome.</p>';
}

// ---------- Discord ----------
function pintarDiscord() {
  const el = $('dcLinha'), outro = `<details class="cx abre-seta" id="dcCanais"${dc.verCanais ? ' open' : ''}><summary><b>Prefiro num canal do meu servidor</b></summary><p class="mu" style="margin:10px 0 14px">Você escolhe o servidor e o canal na página do Discord. O Z Deck só consegue escrever nele.</p><button class="bt" id="dcCanal">Escolher o canal</button>
      <p class="mu sm" style="margin:18px 0 8px">Ou cole um link de webhook. No canal, abra Editar canal, Integrações, Webhooks. Quem tem esse link consegue escrever no canal: não mostre para ninguém.</p><form id="dcForm" class="fx"><input class="gr" id="dcUrl" type="text" placeholder="Link do webhook" aria-label="Link do webhook" autocomplete="off"><button class="bt">Salvar</button></form></details>`;
  const guiado = `<button class="bt ${dc.pronto ? '' : 'a g'}" id="dcAbrir">${dc.esperando === 'dm' ? 'Abrir de novo' : dc.pronto ? 'Receber na DM' : 'Conectar com o Discord'}</button>`;
  el.innerHTML = (dc.pronto ? `<div class="dcc"><span class="tli vale">${ic('check')}</span><h2>${dc.antigo ? 'Conectado pelo bot antigo' : 'Discord conectado'}</h2><p class="mu" id="dcPara"></p><div class="fx wrap" style="justify-content:center;margin-top:18px"><button class="bt a" id="dcTeste">Enviar teste</button>${dc.canal ? '<button class="bt" id="dcVer">Abrir o canal</button>' : ''}${dc.dm ? '' : guiado}<button class="bt" id="dcSair">Desconectar</button></div></div>${dc.marca ? `<div class="tls" style="margin-bottom:14px">${ajCarta('dcUrgente', 'bell', 'Me marcar nos urgentes', 'Conta parada, login expirado e farm parada fazem o Discord tocar.')}</div>` : ''}`
    : `<div class="dcc"><span class="tli">${ic('chat')}</span><h2>Receba os avisos na sua DM</h2><p class="mu" style="max-width:52ch;margin:6px auto 20px">O navegador abre a página do Discord. Clique em Autorizar e volte para cá.</p>${guiado}<p class="mu sm" style="max-width:58ch;margin-top:14px">O Z Deck não lê suas mensagens. Os avisos passam pelo serviço do Z Deck para chegar na sua DM, e ele não guarda nenhum.</p></div>`) + outro + '<p id="dcMsg" class="mt" role="status" style="text-align:center"></p>';
  if ($('dcPara')) $('dcPara').textContent = dc.dm ? 'Os avisos chegam na sua DM, enviados pelo Z Deck.' : dc.antigo ? `As mensagens chegam na DM de ${dc.para}.` : `Os avisos chegam no canal que você escolheu${dc.nome ? `, assinados por ${dc.nome}` : ''}.`; // nomes de fora nunca viram HTML
  $('dcCanais').ontoggle = () => { dc.verCanais = $('dcCanais').open; };
  $('dcMsg').textContent = dcMsg;
  const no = (id, f) => { if ($(id)) $(id).onclick = f; }, fim = (r, ok) => { dcMsg = r.ok ? ok : r.msg; if (r.ok) dc = r; dc.esperando = false; pintarDiscord(); pintarAjustes(); };
  const conectar = (canal) => async () => {
    dcMsg = 'Autorize na página do Discord que abriu no navegador…'; dc.esperando = canal ? 'canal' : 'dm'; pintarDiscord();
    const r = await window.api.discordConectar(canal);
    if (!r.trocada) fim(r, canal ? 'Pronto. Clique em Enviar teste para conferir.' : 'Pronto. Mandei uma mensagem na sua DM.');
  };
  no('dcAbrir', conectar(false)); no('dcCanal', conectar(true));
  no('dcVer', () => window.api.discordCanal());
  no('dcSair', async () => { if (!await perguntar('Desconectar o Discord?', 'Os avisos param de chegar por lá.', 'Desconectar')) return; dc = await window.api.discordSair(); dcMsg = ''; pintarDiscord(); pintarAjustes(); });
  no('dcTeste', async () => { $('dcTeste').disabled = true; $('dcMsg').textContent = 'Enviando…'; const r = await window.api.discordEnviar([{ tit: 'Z Deck conectado', msg: 'É por aqui que os avisos vão chegar.', cor: 'ok' }]); dc = await window.api.discordEstado(); dcMsg = r.ok ? 'Mensagem enviada. Confira no Discord.' : `Não chegou: ${r.msg}.`; pintarDiscord(); pintarAjustes(); });
  if ($('dcUrgente')) { $('dcUrgente').checked = !!dc.urgente; $('dcUrgente').onchange = async () => { dc = await window.api.discordUrgente($('dcUrgente').checked); }; }
  if ($('dcForm')) $('dcForm').onsubmit = async (e) => { e.preventDefault(); const u = $('dcUrl').value; $('dcMsg').textContent = 'Conferindo…'; const r = await window.api.discordWebhook(u); if (r.ok) fim(r, 'Pronto. Clique em Enviar teste para conferir.'); else $('dcMsg').textContent = r.msg; };
}

// ---------- avisos ----------
// tit: o que houve; conta: em qual conta (contas com o mesmo aviso chegam juntas). key e everyMin evitam repetição:
// enquanto o mesmo problema insiste, a espera cresce (30 min, 2 h, 8 h, 12 h). Duas horas de sossego e volta ao começo.
const AVISO_COR = { shiny: 'shiny', shinyVisto: 'shiny', parada: 'err', login: 'err', lives: 'err', conta: 'err', voto: 'ok', bonus: 'ok' };
const avisoLast = {};
let avisoFila = [], avisoTimer = null, dcErro = 0;
function avisar(tipo, tit, msg, { conta = null, key = tit + (conta || ''), everyMin = 30, cor } = {}) {
  if (!cfg?.settings || !AVISO_DE[tipo]) return;
  if (everyMin) {
    const agora = Date.now(), u = avisoLast[key], calmo = u && agora - u.visto > Math.max(2 * 3600e3, 2 * everyMin * 60e3);
    if (u) u.visto = agora;
    if (u && !calmo && agora - u.em < Math.min(12 * 3600e3, everyMin * 60e3 * 4 ** u.n)) return; // não repete o mesmo aviso
    avisoLast[key] = { em: agora, visto: agora, n: u && !calmo ? u.n + 1 : 0 };
  }
  avisoFila.push({ tipo, tit, msg, conta, cor: cor ?? AVISO_COR[tipo] ?? '' });
  avisoTimer ||= setTimeout(soltarAvisos, 5000); // espera um pouco: se as contas caírem juntas, vira um aviso só
}
function juntarAvisos(fila) {
  const g = new Map();
  for (const x of fila) {
    const k = x.conta ? JSON.stringify([x.tipo, x.tit, x.msg]) : Symbol(), y = g.get(k);
    if (!y) g.set(k, { ...x, contas: x.conta ? [x.conta] : [] });
    else if (!y.contas.includes(x.conta)) y.contas.push(x.conta);
    else g.set(Symbol(), { ...x, contas: [x.conta] }); // a mesma conta de novo (duas vendas iguais): são dois avisos
  }
  return [...g.values()].map(({ tipo, tit, msg, cor, contas: c }) => c.length > 1
    ? { tipo, cor, tit: `${tit} em ${c.length} contas`, msg: `${c.slice(0, -1).join(', ')} e ${c.at(-1)}: ${msg}` }
    : { tipo, cor, tit: c.length ? `${tit} em ${c[0]}` : tit, msg });
}
async function soltarAvisos() {
  avisoTimer = null;
  const lista = juntarAvisos(avisoFila); avisoFila = [];
  for (const x of lista) if (avisoLigado(x.tipo, 'pc')) avisoPC(x.tit, x.msg);
  const d = lista.filter(x => avisoLigado(x.tipo, 'dc'));
  if (!d.length || !dc.pronto) return;
  const r = await window.api.discordEnviar(d.map(({ tipo, tit, msg, cor }) => ({ tit, msg, cor, urgente: ['conta', 'login', 'parada'].includes(tipo) }))).catch(() => ({ ok: false, msg: 'erro no app' }));
  if (!r.ok && Date.now() - dcErro > 3600e3) { dcErro = Date.now(); blog(`Discord: não consegui mandar os avisos (${r.msg}).`, 'err', 'sistema'); }
}
function avisoPC(tit, msg) { try { new Notification(tit, { body: msg, silent: cfg.settings.avisoSom === false }); } catch { /* sem permissão de aviso */ } }

// login da Twitch ou da Kick que caiu: só depois de duas leituras seguidas sem conta, pra não avisar à toa
const semLogin = {};
function vigiarLogin(p, quem) {
  const t = (cfg.settings.tinhaLogin ||= {});
  if (quem) { semLogin[p] = 0; if (!t[p]) { t[p] = true; save(); } return; }
  semLogin[p] = (semLogin[p] || 0) + 1;
  if (!t[p] || semLogin[p] < 2) return;
  t[p] = false; save();
  blog(`Login da ${platName(p)} expirou. Entre de novo em Configurações, Logins.`, 'err', 'conta');
  avisar('login', 'Login expirado', `A ${platName(p)} pediu login e o farming parou.`, { key: 'loginp:' + p, everyMin: 60 });
}
// todas as lives de uma plataforma sem ganhar pontos por 40 min
const SEM_PONTOS = 40 * 60e3, livesDesde = {}, livesAvisado = {}, ultimoGanho = {}; // ultimoGanho é da plataforma: uma live que troca não zera a conta
function vigiarPontos(agora = Date.now()) {
  for (const p of PLATFORMS) {
    const l = slots[p].filter(s => s.wv && s.channel);
    if (!l.length || !l.some(s => pointsOf(s.channel))) { livesDesde[p] = 0; continue; }
    const paradas = l.every(s => descansando(s.channel));
    if (!ultimoGanho[p] && !paradas) continue; // nunca pontuou desde que o app abriu: o canal pode não dar pontos
    livesDesde[p] ||= agora;
    if (agora - Math.max(livesDesde[p], ultimoGanho[p] || 0) < SEM_PONTOS) { livesAvisado[p] = false; continue; }
    if (livesAvisado[p]) continue;
    livesAvisado[p] = true;
    blog(`Lives da ${platName(p)} sem ganhar pontos há 40 min.`, 'err', 'sistema');
    avisar('lives', `Lives da ${platName(p)} pararam de dar pontos`, paradas ? 'O vídeo não está rodando. Confira a internet e abra a tela Lives.' : 'Nenhuma pontuou nos últimos 40 min. Confira o login e as lives.', { key: 'semp:' + p, everyMin: 360 });
  }
}

(async function iniciarAjustes() {
  while (typeof cfg === 'undefined' || !cfg?.settings?.pokeAccounts || typeof contaBoa === 'undefined') await new Promise(r => setTimeout(r, 200));
  const s = cfg.settings, liga = (id, f) => { $(id).onchange = () => { f($(id).checked); save(); pintarAjustes(); }; };
  if (s.notify === false) { s.avisos ||= {}; for (const k of Object.keys(AVISO_DE)) s.avisos[k] = { pc: false, dc: avisoLigado(k, 'dc') }; save(); } // a chave geral antiga virou a faixa de cada aviso
  delete s.notify;
  $('cc').onclick = (e) => {
    const au = e.target.closest('.aub'), b = e.target.closest('[data-sec]'), p = e.target.closest('[data-peso]'), para = e.target.closest('[data-para]'), ev = e.target.closest('.evb');
    if (au) { const id = au.closest('.au').dataset.au; autoAberta = autoAberta === id ? null : id; pintarAuto(); }
    else if (b) mostrarSecao(b.dataset.sec); else if (p) aplicarPeso(p.dataset.peso); else if (para) moverAviso(para.closest('[data-ev]').dataset.ev, +para.dataset.para);
    else if (ev) { const k = ev.closest('[data-ev]').dataset.ev; avAberto = avAberto === k ? null : k; pintarFaixas(); }
  };
  $('avFaixas').onchange = (e) => { if (e.target.id === 'avVenda') s.avisoVenda = e.target.value; if (e.target.id === 'avHora') { s.resumoHora = +e.target.value; } save(); };
  const fx = $('avFaixas'), limpa = () => fx.querySelectorAll('.al').forEach(x => x.classList.remove('al'));
  fx.ondragstart = (e) => { const ev = e.target.closest?.('[data-ev]'); if (ev) { e.dataTransfer.setData('text/plain', ev.dataset.ev); e.dataTransfer.effectAllowed = 'move'; } };
  fx.ondragover = (e) => { const f = e.target.closest('[data-fx]'); if (!f) return; e.preventDefault(); if (!f.classList.contains('al')) { limpa(); f.classList.add('al'); } };
  fx.ondrop = (e) => { const f = e.target.closest('[data-fx]'); limpa(); if (f) { e.preventDefault(); moverAviso(e.dataTransfer.getData('text/plain'), +f.dataset.fx); } }; fx.ondragend = limpa;
  $('cc').addEventListener('change', (e) => { if (e.target.closest('.au')) pintarAuto(); });
  setInterval(() => { if (document.body.dataset.tela === 'ajustes' && ajSec === 'sozinho' && !document.hidden) pintarAuto(); }, 3000);
  $('cfb').oninput = () => procurarOpcao($('cfb').value);
  liga('leveFora', v => { s.leveFora = v; }); liga('limparNaRecarga', v => { s.limparNaRecarga = v; }); liga('avisoSom', v => { s.avisoSom = v; });
  liga('ajAnima', v => { s.animacoes = v; document.body.classList.toggle('calmo', !v); });
  liga('autoOvos', v => { s.autoOvos = v; if (v) ovosAgora(); blog(`Chocar ovos sozinho ${v ? 'ligado' : 'desligado'}.`, '', 'sistema'); });
  liga('ajVoto', v => { s.votoAuto = v; renderVotoMenu(); });
  document.querySelector('[data-au="autoRepor"]').onchange = mudarRepor;
  liga('ajBau', v => { $('autoBonus').checked = v; $('autoBonus').onchange(); });
  document.body.classList.toggle('calmo', s.animacoes === false);
  $('ajInicio').onchange = async () => { $('ajInicio').checked = await window.api.inicioDefinir($('ajInicio').checked); };
  $('ajVerContas').onclick = () => mostrarTela('contas');
  $('ajNovidades').onclick = (e) => { e.stopPropagation(); abrirNovidades(); };
  $('ajLicencas').onclick = verLicencas;
  $('avTeste').onclick = () => { avisoPC('Z Deck', 'É assim que os avisos aparecem no computador.'); if (dc.pronto) window.api.discordEnviar([{ tit: 'Teste do Z Deck', msg: 'É assim que os avisos aparecem aqui.', cor: 'ok' }]); };
  dc = await window.api.discordEstado().catch(() => dc);
  pintarDiscord(); pintarAjustes();
  setInterval(vigiarPontos, 5 * 60e3);
})();
