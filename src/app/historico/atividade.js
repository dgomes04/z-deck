// Atividade: tudo o que aconteceu, guardado no PC (3.000 avisos ou 60 dias). Você escolhe o que aparece; o que fica
// oculto continua gravado, então volta se você marcar de novo.
const TIPOS = {
  resgate: { n: 'Resgates', g: 'farming', ic: 'gift' }, bau: { n: 'Baús', g: 'farming', ic: 'chest' }, aovivo: { n: 'Canais ao vivo', g: 'farming', ic: 'play' }, meta: { n: 'Metas de pontos', g: 'farming', ic: 'target', fixo: true },
  shiny: { n: 'Shiny', g: 'jogos', ic: 'sparkles' }, drop: { n: 'Drops raros', g: 'jogos', ic: 'star' }, desmaiado: { n: 'Pokémon desmaiado', g: 'jogos', ic: 'alert' }, suprimento: { n: 'Bolas e poções', g: 'jogos', ic: 'cards' },
  venda: { n: 'Vendas', g: 'jogos', ic: 'coin' }, dm: { n: 'Mensagens privadas', g: 'jogos', ic: 'chat' }, hunt: { n: 'Trocas de hunt', g: 'jogos', ic: 'pin' }, voto: { n: 'Votos', g: 'jogos', ic: 'star' },
  conta: { n: 'Contas', g: 'contas', ic: 'lock', fixo: true }, sistema: { n: 'App', g: 'app', ic: 'settings', fixo: true },
};
const GRUPOS = [['tudo', 'Tudo'], ['farming', 'Farming'], ['jogos', 'Jogos'], ['contas', 'Contas'], ['app', 'App']];
const SEM_GRUPO = ['shiny', 'drop', 'venda', 'dm', 'resgate']; // cada um desses importa: nunca vira "N vezes"
const LOG_MAX = 3000, LOG_DIAS = 60, LOG_PAGINA = 100;
const logItens = []; // do mais antigo pro mais novo: { t, k, tit, msg, cor }
let logLido = false, logMostra = LOG_PAGINA, logSalvar = null, atvGrupo = 'tudo';

// aviso escrito como frase ("Conta: o que houve"): descobre o tipo e separa o título
function tipoDoTexto(msg, tipo) {
  if (tipo === 'boost') return 'resgate';
  if (/shiny/i.test(msg) && tipo !== 'sistema') return 'shiny';
  if (/farm PARADA|voltou a lutar|desmaiad/i.test(msg)) return 'desmaiado';
  if (/pokebola|ultra ?ball/i.test(msg)) return 'suprimento';
  if (/\bvoto\b/i.test(msg)) return 'voto';
  if (tipo) return TIPOS[tipo] ? tipo : 'sistema';
  if (/resgat|boost|pontos|acabou na|conferido|saldo/i.test(msg)) return 'resgate';
  if (/hunt|→|mapa/i.test(msg)) return 'hunt';
  if (/login|aberta em outro|recarreg|travou|caiu|parou de responder|reconect|principal|conta/i.test(msg)) return 'conta';
  return 'sistema';
}
function partes(msg) { const m = String(msg).replace(/^✨\s*/, '').match(/^([^:.]{2,60}): (.+)$/s); return m ? [m[1], m[2][0].toUpperCase() + m[2].slice(1)] : ['', String(msg)]; }
function ativ(k, tit, msg, cor = '', t = Date.now()) {
  logItens.push({ t, k, tit, msg, cor });
  logSalvar ||= setTimeout(guardarLog, 1000);
  renderLog();
}
function blog(msg, cor = '', tipo = null) { const [tit, txt] = partes(msg); ativ(tipoDoTexto(msg, tipo), tit, txt, cor); }

function guardarLog() {
  clearTimeout(logSalvar); logSalvar = null;
  if (!logLido) return; // antes de ler o arquivo, não grava por cima dele
  if (logItens.length > LOG_MAX) logItens.splice(0, logItens.length - LOG_MAX);
  window.api.historicoGravar(logItens).catch(() => {});
}
window.addEventListener('pagehide', guardarLog);
async function lerLog() {
  const v = await window.api.historicoLer().catch(() => []);
  logItens.unshift(...v.filter(x => x && x.t > Date.now() - LOG_DIAS * 864e5).map(x => {
    if (x.k && TIPOS[x.k]) return x;
    const [tit, msg] = partes(x.msg); return { t: x.t, k: tipoDoTexto(x.msg, x.tipo), tit, msg, cor: x.cor }; // formato da 1.3.0
  }));
  esperasAntigas(); juntarEsperas(); conferenciasPerdidas();
  logLido = true; guardarLog(); renderLog();
}

const ocultos = () => cfg.settings.atvOcultos ||= ['bau', 'aovivo'];
const logVisivel = (x) => TIPOS[x.k]?.fixo || !ocultos().includes(x.k);
const logNovos = () => { if (cfg.settings.atvNumero === false) return 0; const v = cfg.settings.atvVisto ||= Date.now(); return logItens.filter(x => x.t > v && x.k !== 'sistema' && logVisivel(x)).length; };
const logDia = (t) => { const d = new Date(t).toDateString(); return d === new Date().toDateString() ? 'Hoje' : d === new Date(Date.now() - 864e5).toDateString() ? 'Ontem' : new Date(t).toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit' }); };
const naTelaAtv = () => document.body.dataset.tela === 'atividade' && !document.hidden;

let logAgendado = false;
function renderLog() { if (logAgendado) return; logAgendado = true; requestAnimationFrame(() => { logAgendado = false; pintarLog(); }); }
function pintarLog() {
  if (!cfg?.settings) return;
  if (naTelaAtv()) cfg.settings.atvVisto = Date.now();
  const n = logNovos(); $('pokeBadge').textContent = n ? (n > 99 ? '99+' : n) : '';
  if (document.body.dataset.tela !== 'atividade') return;
  const vis = logItens.filter(logVisivel), conta = (g) => g === 'tudo' ? vis.length : vis.filter(x => TIPOS[x.k].g === g).length;
  pintar($('atvAbas'), GRUPOS.map(([g, n]) => `<button data-g="${g}" class="${g === atvGrupo ? 'on' : ''}" aria-pressed="${g === atvGrupo}">${n} <span class="mu num">${fmt(conta(g))}</span></button>`).join(''));
  const lista = vis.filter(x => atvGrupo === 'tudo' || TIPOS[x.k].g === atvGrupo).reverse(), corte = lista.slice(0, logMostra);
  // avisos iguais do mesmo dia viram uma linha só, com quantas vezes aconteceu
  const dias = [], hora = (t) => new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  let grupos = null;
  for (const x of corte) {
    const d = logDia(x.t); if (d !== dias.at(-1)?.d) { dias.push({ d, l: [] }); grupos = new Map(); }
    const k = `${x.k}|${x.msg.replace(/[\d.,]+/g, '#')}`, g = !SEM_GRUPO.includes(x.k) && grupos.get(k);
    if (g) { g.push(x); continue; }
    const novo = [x]; grupos.set(k, novo); dias.at(-1).l.push(novo);
  }
  const linha = (g) => {
    if (g[0].esp) return linhaEspera(g[0], hora);
    const x = g[0], T = TIPOS[x.k], id = `${x.t}-${x.k}`, tits = [...new Set(g.map(y => y.tit).filter(Boolean))], cls = x.k === 'shiny' || x.k === 'drop' ? 'dest' : x.cor === 'err' ? 'err' : '';
    return `<div class="atv" data-k="${id}"><div class="li"><span class="icq ${cls}" title="${T.n}">${ic(T.ic)}</span><span class="gr">${tits.length ? `<b>${tits.length > 1 ? `${tits.length} ${T.g === 'farming' ? 'canais' : 'contas'}` : escHub(tits[0])}</b> ` : ''}${escHub(x.msg)}</span>${g.length > 1 ? `<button class="bt" data-rep="${id}" aria-expanded="${logAbertos.has(id)}">${g.length} vezes</button>` : ''}<time class="mu sm num">${hora(x.t)}</time></div>${g.length > 1 ? `<div class="rep ${logAbertos.has(id) ? 'ab' : ''}"><div>${logAbertos.has(id) ? g.slice(0, 40).map(y => `<p class="sm mu"><span class="num">${hora(y.t)}</span> ${escHub(y.tit)}${y.tit ? ': ' : ''}${escHub(y.msg)}</p>`).join('') + (g.length > 40 ? `<p class="sm mu">e mais ${g.length - 40}</p>` : '') : ''}</div></div>` : ''}</div>`;
  };
  pintar($('atvLista'), dias.map(d => `<h2>${d.d[0].toUpperCase() + d.d.slice(1)}</h2><div class="cx">${d.l.map(linha).join('')}</div>`).join('') || '<div class="cx mt"><p class="mu" style="padding:14px 0">Nada por aqui ainda. O que as contas e as lives fizerem aparece nesta lista e fica por 60 dias.</p></div>');
  $('logMais').hidden = lista.length <= logMostra; $('logMais').textContent = `Mostrar mais antigos (${fmt(lista.length - logMostra)})`;
}
const logAbertos = new Set();

// Limpar: só mexe nesta lista (o Relatório guarda os números separados). Dá para desfazer por 10 s.
const LIMPAR_DIAS = 7, LIMPAR_DESFAZER = 10e3;
let logApagados = null, logDesfazer = null;
const limparQuais = (q, agora = Date.now()) => logItens.filter(x => q === 'velhos' ? x.t < agora - LIMPAR_DIAS * 864e5 : q === 'aba' ? logVisivel(x) && TIPOS[x.k]?.g === atvGrupo : q === 'tudo');
function pintarLimpar() {
  const ops = [['velhos', `Mais antigos que ${LIMPAR_DIAS} dias`], ...(atvGrupo === 'tudo' ? [] : [['aba', `Só ${GRUPOS.find(g => g[0] === atvGrupo)[1]}`]]), ['tudo', 'Tudo']];
  $('atvLimparOps').innerHTML = ops.map(([k, n]) => { const t = logLido ? limparQuais(k).length : 0; return `<button class="lmp" data-k="${k}" ${t ? '' : 'disabled'}>${n}<span class="mu num">${fmt(t)}</span></button>`; }).join('') + `<p class="mu sm">Só apaga os avisos desta tela${ocultos().length ? ', com os que estão ocultos em "O que aparece"' : ''}. O Relatório continua igual.</p>`;
}
function limparLog(q) {
  const fora = new Set(logLido ? limparQuais(q) : []);
  if (!fora.size) return 0;
  const fica = logItens.filter(x => !fora.has(x));
  logApagados = [...fora]; logItens.length = 0; logItens.push(...fica); logMostra = LOG_PAGINA; guardarLog();
  $('atvDesf').querySelector('span').textContent = fora.size === 1 ? '1 aviso apagado' : `${fmt(fora.size)} avisos apagados`;
  $('atvDesf').hidden = false; clearTimeout(logDesfazer);
  logDesfazer = setTimeout(() => { logApagados = null; $('atvDesf').hidden = true; }, LIMPAR_DESFAZER);
  pintarLog();
  return fora.size;
}
function desfazerLimpar() { // os avisos que chegaram depois continuam
  if (!logApagados) return;
  const l = [...logApagados, ...logItens].sort((a, b) => a.t - b.t);
  clearTimeout(logDesfazer); logApagados = null; logItens.length = 0; logItens.push(...l); juntarEsperas(); guardarLog();
  $('atvDesf').hidden = true; pintarLog();
}
function setupLogFilter() {
  $('atvAbas').onclick = (e) => { const b = e.target.closest('[data-g]'); if (!b) return; atvGrupo = b.dataset.g; logMostra = LOG_PAGINA; pintarLog(); };
  $('logMais').onclick = () => { logMostra += LOG_PAGINA * 2; pintarLog(); };
  $('atvLista').onclick = (e) => { const b = e.target.closest('[data-rep]'); if (!b) return; const id = b.dataset.rep; logAbertos.has(id) ? logAbertos.delete(id) : logAbertos.add(id); pintarLog(); };
  $('atvTipos').innerHTML = Object.entries(TIPOS).filter(([, v]) => !v.fixo).map(([k, v]) => `<div class="op"><div>${v.n}</div><label class="sw"><input type="checkbox" data-k="${k}" aria-label="${v.n}" ${ocultos().includes(k) ? '' : 'checked'}><i></i></label></div>`).join('');
  $('atvTipos').onchange = (e) => { const k = e.target.dataset.k; cfg.settings.atvOcultos = e.target.checked ? ocultos().filter(x => x !== k) : [...ocultos(), k]; save(); pintarLog(); };
  $('atvLimpar').ontoggle = () => { if ($('atvLimpar').open) pintarLimpar(); };
  $('atvLimparOps').onclick = (e) => { const b = e.target.closest('[data-k]'); if (!b) return; $('atvLimpar').open = false; limparLog(b.dataset.k); };
  $('atvDesf').querySelector('button').onclick = desfazerLimpar;
  $('atvNumero').checked = cfg.settings.atvNumero !== false;
  $('atvNumero').onchange = () => { cfg.settings.atvNumero = $('atvNumero').checked; save(); pintarLog(); };
  renderLog();
}

// avisos que chegam pela conexão do jogo (com o jogo aberto ou no modo leve)
const NOME_RARO = { 70000: 'Boss Token', 70011: 'Fragmento de Chave', 70012: 'Fragmento de Shiny Stone', 70013: 'Fragmento de Bicicleta', 70014: 'Fragmento de Mega', 70015: 'Fragmento de Mega Shiny', 70017: 'Fragmento de Ovo Shiny', 70018: 'Osso do Sacrifício', 70090: 'Mystic Ticket', 70095: 'Safari Ticket', 59194: 'Fragmento de Z-Move', 40530: 'Peça de TM AoE' };
function avisoDoJogo(a, x) {
  if (x.k === 'pvp') { window.api.pvpPartida(a.id, x.p, x.gravacao); return; }
  if (x.k === 'venda') {
    ativ('venda', `Venda no mercado em ${a.name}`, `${x.descricao} vendido por ${fmt(Number(x.valor))} ${x.moeda === 'orb' ? 'gemas' : 'coins'}.`, 'ok');
    const so = cfg.settings.avisoVenda || 'todas';
    if (so === 'todas' || (so === 'gemas') === (x.moeda === 'orb')) avisar('venda', 'Venda no mercado', `${x.descricao} vendido por ${fmt(Number(x.valor))} ${x.moeda === 'orb' ? 'gemas' : 'coins'}.`, { conta: a.name, everyMin: 0 });
  } else if (x.k === 'drop') {
    ativ('drop', `Drop raro em ${a.name}`, `${x.qtd}× ${NOME_RARO[x.id] || x.nome}.`, 'ok');
    avisar('drop', 'Drop raro', `${x.qtd}× ${NOME_RARO[x.id] || x.nome}.`, { conta: a.name, everyMin: 0 });
  } else if (x.k === 'dm') { ativ('dm', `${x.de} para ${a.name}`, x.texto || 'Nova mensagem.'); avisar('dm', `Mensagem privada para ${a.name}`, `${x.de}: ${x.texto || 'nova mensagem'}`, { everyMin: 0 }); }
}
