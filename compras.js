// Repor itens: bola, poção e revive comprados na loja do NPC, só com ouro, quando o estoque da conta chega ao mínimo.
// Só compra o que a automação do próprio jogo usa naquela conta, e nunca mexe no ouro reservado.

const REPOR_TIPOS = ['revive', 'pocao', 'bola']; // ordem da compra: sem revive a farm para
const REPOR_ITENS = { // id do jogo, nome e preço em ouro (o preço que vale é o que o jogo manda ao conectar)
  pocao: [[200, 'Small Potion', 50], [201, 'Great Potion', 150], [202, 'Ultra Potion', 400], [203, 'Hyper Potion', 800], [204, 'Ultimate Potion', 1500]],
  revive: [[205, 'Revive', 600], [206, 'Max Revive', 2500]],
};
const REPOR_PADRAO = { bola: { item: 'Ultra Ball', min: 1500, max: 9999 }, pocao: { item: 'Hyper Potion', min: 50, max: 300 }, revive: { item: 'Max Revive', min: 10, max: 50 } };
const REPOR_GUARDAR = 100000;
const REPOR_ESPERA = 15 * 60e3;       // se a compra falhar, tenta de novo depois de 15 min
const REPOR_ESPERA_POUCO = 60 * 60e3; // ouro curto com itens sobrando: olha de novo em 1 h
const REPOR_ESPERA_OK = 2 * 60e3;     // depois de comprar, dá tempo do estoque atualizar
const reporUltima = {};               // "conta:tipo" -> { t, ok, pouco, erro, avisoEm }
const reporRodando = new Set();

// ajustes: quem já usava a compra de Ultra Ball continua como estava; poção e revive começam desligados
function reporCfg() {
  const s = cfg.settings, tinha = s.autoUltra !== false;
  const r = (s.repor ||= { ligado: tinha, guardar: REPOR_GUARDAR });
  for (const [k, p] of Object.entries(REPOR_PADRAO)) r[k] = { on: k === 'bola' && tinha, ...p, ...r[k] };
  return r;
}
const reporLiga = (tipo) => { const r = reporCfg(); return !!(r.ligado && r[tipo].on); };
function reporLigar(tipo, v) { const r = reporCfg(); r[tipo].on = v; if (v) r.ligado = true; save(); }

// estoque do item escolhido na conta e se a automação do jogo usa ele (null = a conta ainda não informou)
function reporEstoque(i, tipo) {
  if (!i || i.login || i.outra) return null;
  const nome = reporCfg()[tipo].item.toLowerCase();
  if (tipo === 'bola') {
    const b = (i.bolas || []).find(x => String(x.nome).toLowerCase() === nome);
    return b ? { qtd: b.qtd, usa: !!(b.usa && i.autoBola) } : null;
  }
  const auto = tipo === 'revive' ? i.autoRevive : i.autoPocao;
  if (!i.suprimentos || auto == null) return null;
  const l = i.suprimentos.filter(x => x.tipo === tipo), x = l.find(y => y.nome.toLowerCase() === nome);
  return { qtd: x?.qtd || 0, usa: !!(auto && (x?.usa || !l.some(y => y.usa))) }; // nenhum marcado no jogo = ele usa qualquer um
}
// a compra automática vai resolver a falta de bola? (se a última tentativa falhou, não conta)
const reporCuida = (id, i, tipo) => { const e = reporLiga(tipo) && reporEstoque(i, tipo), u = reporUltima[id + ':' + tipo]; return !!(e && e.usa && (!u || u.ok)); };

// ---------- dentro do jogo ----------
// Compra pela conexão da conta, com a mesma mensagem que o botão "Comprar" do Market manda. Não depende da tela:
// funciona com o jogo aberto, no Ultra Economia e no modo leve. Até 9.999 por vez, como no Market.
async function pageComprarLoja({ tipo, id, nome, min, max, guardar, lote }) {
  const P = window.__plLeve, eu = () => (P ? P.L.eu : window.__plEu) || null, loja = window.__plLoja, bola = tipo === 'bola';
  if (!eu() || !loja) return { error: 'a conta ainda está conectando', cedo: true };
  let x = bola ? loja.bolas.find(b => b.nome.toLowerCase() === nome.toLowerCase()) : loja.itens.find(b => b.id === id);
  if (!x && !bola) {
    const j = await fetch('/assets/items.json').then(r => r.json()).catch(() => null), it = (j?.items || []).find(b => b.id === id);
    if (it) x = { id, preco: Number(it.npcPrice) || 0 };
  }
  if (!x || !(x.preco > 0)) return { error: `${nome} não está à venda na loja` };
  const tem = () => Number((bola ? eu()?.balls : eu()?.items)?.[x.id] || 0), tinha = tem();
  if (tinha > min) return { ja: true }; // já foi reposto (por você ou por outra extensão)
  const falta = Math.min(9999, max - tinha), cabe = Math.floor(Math.max(0, Number(eu().gold || 0) - guardar) / x.preco), qtd = Math.min(falta, cabe);
  if (!(falta > 0)) return { ja: true };
  if (!(qtd > 0)) return { error: 'falta ouro', pouco: true, tinha };
  // com itens sobrando, só vale um lote de verdade (não gasta o ouro em compras picadas)
  if (tinha > 0 && qtd < Math.min(lote, Math.ceil(falta / 2))) return { error: `o ouro só dá ${qtd.toLocaleString('pt-BR')}`, pouco: true, tinha };
  const m = { t: 'shop.buy', kind: bola ? 'ball' : 'item', id: x.id, qty: qtd }, antes = Date.now();
  if (P ? !P.enviar(m) : window.__plWs?.readyState !== 1) return { error: 'sem conexão com o jogo' };
  if (!P) window.__plWs.send(JSON.stringify(m));
  // uma compra só: se o jogo não confirmar, não repete aqui (a próxima conferência lê o estoque de novo)
  for (let i = 0; i < 24; i++) { await new Promise(r => setTimeout(r, 250)); if (tem() > tinha) return { ok: true, qtd, tinha, gasto: qtd * x.preco }; }
  const e = window.__plErro;
  return { error: e && e.t >= antes && e.msg ? e.msg : 'o jogo não confirmou a compra' };
}

// ---------- lógica ----------
async function reporConta(id, i) {
  if (!i || i.login || i.outra || reporRodando.has(id) || !reporCfg().ligado) return;
  reporRodando.add(id);
  try { for (const tipo of REPOR_TIPOS) if (reporLiga(tipo)) await reporItem(id, i, tipo); }
  finally { reporRodando.delete(id); }
}
async function reporItem(id, i, tipo) {
  const c = reporCfg()[tipo], e = reporEstoque(i, tipo), k = id + ':' + tipo, u = reporUltima[k], agora = Date.now();
  if (!e || !e.usa || e.qtd > c.min) return;
  const espera = !u ? 0 : u.item !== c.item ? 0 : u.ok ? REPOR_ESPERA_OK : u.pouco ? REPOR_ESPERA_POUCO : REPOR_ESPERA;
  // ouro curto: quando o item zera, volta a olhar de 15 em 15 min
  if (u && agora - u.t < (u.pouco && e.qtd === 0 ? Math.min(espera, REPOR_ESPERA) : espera)) return;
  const wv = pokeViews[id];
  if (!wv) return;
  const novo = reporUltima[k] = { t: agora, ok: false, item: c.item, erro: u?.erro, avisoEm: u?.avisoEm };
  const args = { tipo, id: (REPOR_ITENS[tipo] || []).find(x => x[1] === c.item)?.[0], nome: c.item, min: c.min, max: c.max, guardar: Number(reporCfg().guardar) || 0, lote: 1000 };
  let r;
  // a escolha pode mudar enquanto espera a vez da conta: confere de novo na hora de comprar
  try { r = await withLock(wv, () => reporLiga(tipo) && reporCfg()[tipo].item === c.item ? runIn(wv, pageComprarLoja, args, 30e3) : { ja: true }); }
  catch { r = { error: 'o jogo não respondeu' }; }
  if (r.ja) { novo.ok = true; return; }
  if (r.cedo) { novo.t = agora - REPOR_ESPERA + 60e3; return; } // conectando: tenta em 1 min, sem avisar
  const n = (v) => v.toLocaleString('pt-BR');
  if (r.ok) {
    novo.ok = true; novo.erro = null;
    blog(`${accName(id)}: ${r.tinha > 0 ? `restavam ${n(r.tinha)} ${c.item}s` : `${c.item} acabou`}. Comprei ${n(r.qtd)} por ${n(r.gasto)} de ouro.`, 'ok', 'suprimento');
    if (window.statsCompra) statsCompra(accName(id), c.item, r.qtd);
    return;
  }
  novo.pouco = !!r.pouco; novo.erro = r.error;
  if (u?.erro === r.error && agora - (u.avisoEm || 0) < 6 * 3600e3) return; // o mesmo problema: avisa de novo só depois de 6 h
  novo.avisoEm = agora;
  blog(r.pouco ? `${accName(id)}: ${r.tinha > 0 ? `restam ${n(r.tinha)} ${c.item}s` : `${c.item} acabou`}, mas ${r.error} (guardando ${n(args.guardar)}). Compro quando juntar.`
    : `${accName(id)}: não deu pra comprar ${c.item} (${r.error}). Tento de novo em 15 min.`, r.pouco ? '' : 'err', 'suprimento');
}
window.reporConta = reporConta;
