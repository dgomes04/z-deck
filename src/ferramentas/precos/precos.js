// Tela do Precificador. Só lê o Mercado depois de um clique seu, e quem anuncia é sempre você, no jogo.
const $ = (i) => document.getElementById(i), f = (n, c = 0) => n.toLocaleString('pt-BR', { maximumFractionDigits: c }), esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const API = window.ZDeckPrecos, C = window.Precos, FILA = 7, LOTE = 12;
const guarda = { ler: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, por: (k, v) => { try { localStorage.setItem(k, v); } catch { /* cheio */ } } };
let contas = [], conta = null, pk = null, anuncio = null, R = null, opcao = 'bom', vista = 'um', vez = 0, vezT = 0, quantos = LOTE, somados = null, todasVendas = false;
const contas_ = new Map(); // conta|pokémon -> resultado, enquanto a página está aberta
const desenho = (p) => { const s = window.PI_SPRITES?.[p.speciesId], a = s && ((p.shiny && s[1]) || s[0]); return a ? `../sprites/${a}.webp` : ''; };
const img = (p) => { const s = desenho(p); return s ? `<img src="${esc(s)}" alt="">` : '<span></span>'; };
const extras = (p) => [p.shiny && 'Shiny', p.tmElemental && 'Z-Move', p.tmAoe && 'AoE'].filter(Boolean);
const MOTIVO = { nivel: 'O Mercado só aceita este Pokémon a partir do nível 50.', nota: 'O Mercado não aceita este Pokémon: a nota mínima para anunciar é 3,5.' };
const ha = (t) => { const m = Math.max(0, Date.now() - t) / 6e4; return m < 1 ? 'agora' : m < 60 ? `há ${Math.floor(m)} min` : m < 1440 ? `há ${Math.floor(m / 60)} h` : m < 2880 ? 'ontem' : `há ${Math.floor(m / 1440)} dias`; };
const avisar = (t) => { $('aviso').textContent = t; $('aviso').hidden = !t; if (t) $('um').hidden = $('todos').hidden = true; else ver(vista); };
const meus = () => conta?.pokemons || [];

// vendas + anúncios + conta, de um Pokémon. Guarda por 5 minutos
async function avaliar(id, p, denovo) {
  const k = `${id}|${p.id ?? 'an'}|${p.speciesId}|${p.level}|${p.quality}|${p.shiny ? 1 : 0}|${p.tmElemental || ''}|${p.tmAoe ? 1 : 0}|${Object.values(p.ivs || {})}|${Object.values(p.refino || {})}|${p.nota ?? ''}`, g = contas_.get(k);
  if (g && !denovo && Date.now() - g.lido < 5 * 6e4) return g;
  const v = await API.vendas(id, p.speciesId, p.shiny, denovo); if (v.error) return { error: v.error };
  const a = await API.anuncios(id, p); if (a.error) return { error: a.error };
  const r = { ...C.precificar(a.alvo, v.linhas, (a.anuncios || []).filter((x) => x.id !== p.anuncioId)), alvo: a.alvo, motivo: a.motivo, semAnuncios: !a.anuncios, corte: v.corte, velho: v.velho, em: v.em, lido: Date.now() };
  contas_.set(k, r); return r;
}

// ---------- avaliar um ----------
function pintarFila() {
  const l = meus().slice(0, FILA); if (pk && !anuncio && !l.includes(pk)) l.splice(FILA - 1, 1, pk);
  $('fila').innerHTML = l.map((p) => `<button data-i="${meus().indexOf(p)}" aria-pressed="${p === pk}" title="${esc(p.especie)}, nível ${f(p.level)}">${img(p)}<span>${esc(p.especie)}</span></button>`).join('') + (meus().length > l.length ? `<button class="out" id="outro" aria-expanded="${!$('busca').hidden}">Outro Pokémon</button>` : '') + `<button class="out" id="abreColar" aria-expanded="${!$('colar').hidden}">Colar ficha</button>`;
}
function pintarBusca() {
  const q = $('bq').value.trim().toLowerCase(), l = meus().filter((p) => `${p.especie} ${p.nome}`.toLowerCase().includes(q));
  $('gd').innerHTML = l.slice(0, 120).map((p) => `<button data-i="${meus().indexOf(p)}">${img(p)}<span>${esc(p.especie)}</span><span class="mu">nível ${f(p.level)}</span></button>`).join('') || '<p class="vaz">Nenhum Pokémon com esse nome.</p>';
}
function nenhum() { // nada escolhido: a tela espera o clique
  vez++; pk = anuncio = R = null; $('busca').hidden = $('colar').hidden = $('aval').hidden = $('duas').hidden = true; $('esc').hidden = false; pintarFila();
}
async function escolher(p, an = null, denovo = false) {
  const minha = ++vez; pk = p; anuncio = an; R = null; opcao = 'bom'; todasVendas = false; $('busca').hidden = $('colar').hidden = $('esc').hidden = true; $('aval').hidden = false; pintarFila();
  const s = desenho(p); $('im').hidden = !s; if (s) $('im').src = s; $('nm').textContent = p.especie;
  $('at').textContent = [`Nível ${f(p.level)}`, `P${p.potencia}`, ...extras(p)].join(', ');
  $('an').textContent = 'Lendo as vendas no Mercado…'; $('aval').classList.add('lendo');
  $('px').hidden = $('com').hidden = $('pq').hidden = $('tres').hidden = $('pouco').hidden = $('anun').hidden = $('duas').hidden = true;
  const r = await avaliar(conta.id, p, denovo); if (minha !== vez) return;
  $('aval').classList.remove('lendo');
  if (r.error) { $('an').textContent = ''; $('pouco').hidden = false; $('pouco').innerHTML = `<b>Não deu para ler o Mercado</b><br><span class="mu">Motivo: ${esc(r.error)}.</span> <button class="lk" id="denovo">Tentar de novo</button>`; return; }
  R = r; pintar();
}
function pintar() {
  const r = R, n = r.usa.length, a = r.alvo;
  $('at').textContent = [`Nível ${f(pk.level)}`, a.nota != null && `nota ${f(a.nota, 1)}`, `P${pk.potencia}`, ...extras(pk)].filter(Boolean).join(', ');
  $('an').textContent = `${r.poucas ? r.todas.length ? 'Poucas vendas parecidas' : 'Nenhuma venda' : `${f(n)} vendas parecidas`} ${r.corte ? `entre ${f(r.todas.length)} vendas lidas` : 'nos últimos 30 dias'}${r.velho ? `, lidas ${ha(r.em)}` : ''}`;
  $('px').hidden = r.preco == null; $('com').hidden = !r.todas.length; $('duas').hidden = !r.todas.length && !r.ads.length;
  const motivo = (!anuncio || anuncio.colada) && MOTIVO[r.motivo], txt = r.preco == null
    ? r.todas.length ? ['Sem vendas parecidas', 'Esta espécie vendeu, mas nenhuma venda chega perto da sua para dar um preço confiável. Veja abaixo as que existem.'] : ['Ninguém vendeu esta espécie em Gemas', `Não há vendas nos últimos 30 dias${pk.shiny ? ' do Shiny' : ''} para servir de base.`]
    : r.poucas ? ['Poucas vendas parecidas', `Só ${n} ${n > 1 ? 'servem' : 'serve'} de base. O preço é um ponto de partida: comece por ele e baixe se ninguém comprar.`] : null;
  $('pouco').hidden = !motivo && !txt; $('pouco').innerHTML = [motivo && `<b>${motivo}</b>`, txt && `<b>${txt[0]}</b><br><span class="mu">${txt[1]}</span>`].filter(Boolean).join('<br>');
  if (r.todas.length) regua();
  listas(); pedir();
}
function regua() {
  const r = R, usa = new Set(r.usa), v = r.todas.map((x) => x.p).sort((a, b) => a - b), q = (k) => v[Math.min(v.length - 1, Math.floor(v.length * k))];
  let lo = Math.min(q(.03), r.usa.length ? Math.min(...r.usa.map((x) => x.p)) : Infinity), hi = Math.max(q(.97), r.usa.length ? Math.max(...r.usa.map((x) => x.p)) : 0);
  if (hi / lo < 1.5) { lo *= .8; hi *= 1.25; }
  // preços de 10 a 10.000 na mesma régua: a distância vira proporção
  const lg = hi / lo > 8, A = lg ? Math.log(lo) : lo, B = lg ? Math.log(hi) : hi, x = (p) => Math.max(1, Math.min(99, 3 + ((lg ? Math.log(p) : p) - A) / (B - A) * 94)); r.x = x;
  const pilha = {}; let h = r.preco == null ? '' : `<div class="faixa" style="left:${x(r.de)}%;width:${Math.max(1, x(r.ate) - x(r.de))}%"><span>mais comum</span></div>`; h += '<div class="eixo"></div>';
  for (const s of [...r.usa, ...r.todas.filter((y) => !usa.has(y))]) { const c = Math.round(x(s.p) / 1.7) * 1.7, y = pilha[c] = (pilha[c] || 0) + 1; if (y <= 6) h += `<i class="${usa.has(s) ? 'p' : ''}" style="left:${c}%;bottom:${22 + y * 12}px" title="${f(s.p)} Gemas, ${ha(s.em)}"></i>`; }
  for (const t of [.08, .36, .64, .92]) { const u = A + (t * 100 - 3) / 94 * (B - A); h += `<span class="tq" style="left:${t * 100}%">${f(C.redondo(lg ? Math.exp(u) : u))}</span>`; }
  $('reg').innerHTML = h + (r.preco == null ? '' : '<div class="meu" id="meu"></div>');
}
const linha = (t, s, p) => `<div class="l"><span><b>${esc(t)}</b><br><span class="mu sm">${esc(s)}</span></span><span><b>${f(p)}</b><br><span class="mu sm">Gemas</span></span></div>`;
function listas() {
  const r = R, l = r.todas.filter((v) => Number.isFinite(v.d));
  $('vs').innerHTML = l.slice(0, todasVendas ? 100 : 5).map((v) => linha(C.diferenca(r.alvo, v), `vendido ${ha(v.em)}`, v.p)).join('') || '<p class="vaz">Nenhuma venda nos últimos 30 dias.</p>';
  $('vt').hidden = l.length <= 5; $('vt').textContent = todasVendas ? 'Ver menos' : l.length > 100 ? 'Ver as 100 mais parecidas' : 'Ver todas';
  $('av').innerHTML = r.ads.slice(0, 4).map((a) => linha(C.diferenca(r.alvo, a), `de ${a.vend || 'outro jogador'}`, a.p)).join('') || `<p class="vaz">${r.semAnuncios ? 'Não deu para ler os anúncios agora.' : 'Nenhum parecido à venda agora.'}</p>`;
}
const NOMES = { rapido: ['Vender rápido', 'abaixo da maioria das vendas parecidas'], bom: ['Preço bom', 'o equilíbrio entre valor e rapidez'], pressa: ['Sem pressa', 'pode demorar para vender'] };
function pedir() {
  const r = R; $('pq').hidden = r.preco == null; $('tres').hidden = r.opcoes.length < 2; pintarAnuncio();
  if (r.preco == null) return;
  const v = r.opcoes.find((o) => o[0] === opcao)?.[1] ?? r.preco, n = r.usa.length, ac = r.usa.filter((x) => x.p >= v).length;
  $('rt').textContent = anuncio && !anuncio.colada ? 'Preço bom' : MOTIVO[r.motivo] ? 'Valeria' : r.poucas ? 'Comece por' : 'Anuncie por'; if (anuncio && !anuncio.colada && opcao !== 'bom') $('rt').textContent = NOMES[opcao][0];
  $('pr').innerHTML = `${f(v)} <small>Gemas</small>`; $('cp').textContent = 'Copiar preço'; $('cp').dataset.v = v; $('meu').style.left = r.x(v) + '%'; $('meu').dataset.t = f(v);
  const base = r.poucas ? n > 1 ? `é o meio das ${n} vendas mais próximas do seu` : 'é o valor da única venda próxima do seu' : `${ac} de ${n} parecidos venderam por ${f(v)} ou mais`;
  const ads = r.semAnuncios ? '. Os anúncios de agora não puderam ser lidos' : r.barato == null ? ', e nenhum parecido está à venda agora' : `, e o mais barato à venda agora está por ${f(r.barato)}${anuncio && !anuncio.colada ? '' : v < r.barato ? ', então o seu aparece antes' : v === r.barato ? ', o mesmo preço' : ', então o seu aparece depois'}`;
  $('pq').innerHTML = `<b>Por que esse preço:</b> <span class="mu">${base}${ads}.</span>`;
  $('tres').innerHTML = r.opcoes.map(([k, p]) => `<button data-e="${k}" aria-pressed="${k === opcao}"><span class="sm">${NOMES[k][0]}</span><b>${f(p)}</b><span class="mu sm">${NOMES[k][1]}</span></button>`).join('');
}
// anúncio que veio do botão "Avaliar" do Mercado
function pintarAnuncio() {
  $('anun').hidden = !anuncio; if (!anuncio) return;
  if (anuncio.colada) { $('anun').innerHTML = '<b>Ficha colada do jogo</b><button class="bt" id="fecharAn">Ver os meus</button>'; return; }
  const gemas = anuncio.moeda !== 'gold', p = Number(anuncio.preco); let t = '';
  if (!gemas) t = 'O Precificador só compara preços em Gemas.';
  else if (R?.preco != null) { const d = p / R.preco - 1, pc = Math.round(Math.abs(d) * 100); t = d <= -.1 ? `<b class="ok">${pc}% abaixo do preço bom</b>` : d < .1 ? '<b>No preço bom</b>' : `<b class="no">${pc}% acima do preço bom</b>`; }
  $('anun').innerHTML = `<span class="mu">Anúncio de ${esc(anuncio.vendedor || 'outro jogador')} por</span><b>${f(p)} ${gemas ? 'Gemas' : 'de ouro'}</b><span>${t}</span><button class="bt" id="fecharAn">Ver os meus</button>`;
}

// ---------- quanto valem os meus ----------
async function avaliarTodos(ler = true) { // sem ler: só a lista, à espera do botão
  const minha = ++vezT, id = conta.id, l = meus().slice(0, quantos), pronto = new Map(); somados = null; $('ler').hidden = ler; $('tn').hidden = !ler;
  const pinta = (fim) => {
    const da = (r) => r && r.preco != null && !MOTIVO[r.motivo], com = [...pronto.values()].filter(da);
    $('tn').textContent = f(com.reduce((s, r) => s + r.preco, 0));
    $('tt').textContent = !ler ? `Veja o preço de ${l.length > 1 ? `${l.length} Pokémon` : 'um Pokémon'} desta conta de uma vez. Leva alguns segundos por Pokémon.` : fim ? `Gemas, somando o preço para anunciar de ${com.length} Pokémon desta conta` : `Gemas até agora. Avaliando ${pronto.size + 1} de ${l.length}…`;
    $('mais').hidden = !fim || !ler || meus().length <= quantos;
    $('ts').innerHTML = l.map((p) => { const r = pronto.get(p); return `<button class="r" data-i="${meus().indexOf(p)}">${img(p)}<span><b>${esc(p.especie)}</b><br><span class="mu sm">nível ${f(p.level)}${r?.alvo?.nota != null ? `, nota ${f(r.alvo.nota, 1)}` : ''}</span></span><span class="mu sm x">${extras(p).join(', ')}</span><span class="mu sm x">${!r ? '' : r.error ? esc(r.error) : MOTIVO[r.motivo] ? 'o Mercado não aceita' : r.preco == null ? 'sem vendas parecidas' : r.poucas ? 'poucas vendas parecidas' : `de ${f(r.de)} a ${f(r.ate)}`}</span><span class="d">${!r ? ler ? '<span class="mu sm">lendo</span>' : '' : !da(r) ? '<span class="mu">–</span>' : `<b>${f(r.preco)}</b><br><span class="mu sm">${r.poucas ? 'comece por' : 'anuncie por'}</span>`}</span></button>`; }).join('');
  };
  if (!ler) { $('ler').textContent = l.length > 1 ? `Avaliar estes ${l.length}` : 'Avaliar'; return pinta(true); }
  let ruins = 0;
  for (const p of l) { pinta(false); const r = await avaliar(id, p); if (minha !== vezT || vista !== 'todos') return; pronto.set(p, r); ruins = r.error ? ruins + 1 : 0; if (ruins >= 3) { for (const q of l) if (!pronto.has(q)) pronto.set(q, { error: r.error }); break; } } // a conta caiu: não insiste
  pinta(true); somados = id;
}

// ---------- telas e contas ----------
function ver(v) { vista = v; $('um').hidden = v !== 'um'; $('todos').hidden = v !== 'todos'; [...$('seg').children].forEach((x) => x.setAttribute('aria-pressed', x.dataset.v === v)); if (v !== 'todos') vezT++; else if (somados !== conta?.id) avaliarTodos(false); }
function usarConta(c) {
  conta = c; quantos = LOTE; [...$('contas').children].forEach((x) => x.setAttribute('aria-pressed', x.dataset.id === c.id)); guarda.por('precos.conta', c.id);
  $('bq').value = ''; nenhum(); if (vista === 'todos') avaliarTodos(false);
}
async function receber(a) { // anúncio do Mercado
  if (!a?.ficha || !conta) return;
  const p = await API.especie({ ...a.ficha, id: undefined }); if (!p) return;
  p.anuncioId = a.id; if (vista !== 'um') ver('um'); escolher(p, a);
}
// ficha de qualquer Pokémon, colada do jogo
let vezC = 0;
async function lerColada() {
  const t = $('ct').value.trim(), minha = ++vezC; $('ce').textContent = t ? '' : 'Cole a ficha primeiro.'; if (!t) return;
  const r = C.daFicha(window.lerFicha(t), t); if (r.erro) { $('ce').textContent = r.erro; return; }
  const p = await API.especie(r.p); if (minha !== vezC || $('colar').hidden) return;
  if (!p) { $('ce').textContent = `Não conheço a espécie "${r.p.especieNome || '#' + r.p.speciesId}".`; return; }
  $('ct').value = ''; escolher(p, { colada: true });
}
const clique = (el, fn) => { $(el).onclick = (e) => { const b = e.target.closest('button'); if (b) fn(b); }; };
clique('seg', (b) => { if ($('aviso').hidden) ver(b.dataset.v); });
clique('contas', (b) => usarConta(contas.find((c) => c.id === b.dataset.id)));
clique('fila', (b) => { if (b.id === 'abreColar') { $('busca').hidden = true; $('colar').hidden = !$('colar').hidden; pintarFila(); $($('colar').hidden ? 'abreColar' : 'ct').focus(); return; } if (b.id !== 'outro') return escolher(meus()[+b.dataset.i]); $('colar').hidden = true; $('busca').hidden = !$('busca').hidden; pintarFila(); $('outro').focus(); if (!$('busca').hidden) { pintarBusca(); $('bq').focus(); } });
clique('gd', (b) => escolher(meus()[+b.dataset.i])); $('bq').oninput = pintarBusca;
clique('tres', (b) => { opcao = b.dataset.e; pedir(); });
clique('ts', (b) => { ver('um'); escolher(meus()[+b.dataset.i]); });
clique('pouco', (b) => { if (b.id === 'denovo') escolher(pk, anuncio, true); });
clique('anun', (b) => { if (b.id === 'fecharAn') nenhum(); });
$('ct').oninput = () => { vezC++; $('ce').textContent = ''; }; $('cv').onclick = lerColada; $('ler').onclick = () => avaliarTodos();
$('vt').onclick = () => { todasVendas = !todasVendas; listas(); };
$('mais').onclick = () => { quantos += LOTE; avaliarTodos(); };
$('cp').onclick = async () => { try { await navigator.clipboard.writeText($('cp').dataset.v); $('cp').textContent = 'Copiado'; } catch { $('cp').textContent = 'Não deu para copiar'; } };
async function comecar() {
  if (!API) return avisar('Abra esta página pelo Z Deck.');
  contas = (await API.contas()).filter((c) => c.pokemons.length);
  if (!contas.length) return avisar('Nenhuma conta do PokeIdle está aberta e logada. Entre em uma na tela Contas e volte aqui.');
  $('contas').innerHTML = contas.map((c) => `<button data-id="${esc(c.id)}" aria-pressed="false">${esc(c.nome)}</button>`).join(''); $('contas').hidden = contas.length < 2;
  const a = await API.pendente(); avisar(''); usarConta(contas.find((c) => c.id === guarda.ler('precos.conta')) || contas[0]);
  if (a?.ficha) await receber(a);
  API.aoAnuncio(receber);
}
comecar();
