// Chocar ovos sozinho: quando há chocadeira livre e ovo na mochila, coloca o de maior prioridade (Shiny, P4, P3, P2).
// Usa a mesma mensagem do botão "Chocar aqui" do jogo, no jogo aberto ou no modo leve, sem abrir a mochila.
// Só usa chocadeira já liberada: aqui não existe compra de chocadeira, de ovo nem de aquecimento.

const OVOS_SEM = 10 * 60e3;    // chocadeira livre e nenhum ovo: olha de novo em 10 min (só lê o que o jogo já mandou)
const OVOS_MAX = 60 * 60e3;    // tudo ocupado: espera a hora de chocar, com uma olhada por hora (você pode aquecer ou liberar outra)
const OVOS_ERRO = 15 * 60e3;   // o jogo recusou: tenta de novo em 15 min
const OVOS_CEDO = 60e3;        // conta ainda carregando
const ovosEstado = {};         // id -> { next, erro, rodando }

// ---------- dentro do jogo ----------
async function pageChocarOvos() {
  const ORDEM = [['shiny', 70094, 'Ovo Shiny'], ['p4', 70093, 'Mystery Egg P4'], ['p3', 70092, 'Mystery Egg P3'], ['p2', 70091, 'Mystery Egg P2']];
  const P = window.__plLeve, eu = () => (P ? P.L.eu : window.__plEu) || null;
  if (!eu()?.items) return { cedo: true };
  const ler = () => {
    const c = eu().chocadeira || {}, total = Math.max(1, Math.min(6, Math.floor(Number(c.total)) || 1));
    const ovos = (Array.isArray(c.ovos) ? c.ovos : []).filter(o => o && Number(o.slot) < total);
    const livres = []; for (let s = 0; s < total; s++) if (!ovos.some(o => Number(o.slot) === s)) livres.push(s);
    return { total, ovos, livres };
  };
  const enviar = (o) => { if (P) return P.enviar(o); if (window.__plWs?.readyState !== 1) return false; window.__plWs.send(JSON.stringify(o)); return true; };
  const postos = [], local = (t) => Number(t) + (Number(window.__plDesvio) || 0); // o jogo usa o relógio do servidor
  let erro = null;
  for (let k = 0; k < 6; k++) {
    const slot = ler().livres[0], ovo = ORDEM.find(([, item]) => Number(eu().items?.[item] || 0) > 0);
    if (slot === undefined || !ovo) break;
    const antes = Date.now(), tinha = Number(eu().items[ovo[1]]);
    if (!enviar({ t: 'chocadeira.colocar', slot, ovo: ovo[0] })) { erro = 'sem conexão com o jogo'; break; }
    let posto = null;
    // confirma pela chocadeira ocupada e pelo ovo que saiu da mochila, antes de pensar no próximo
    for (let i = 0; i < 32 && !posto; i++) {
      await new Promise(r => setTimeout(r, 250));
      const o = eu() && ler().ovos.find(x => Number(x.slot) === slot);
      if (o && Number(eu().items?.[ovo[1]] || 0) < tinha) posto = o;
    }
    if (!posto) { const e = P?.L.ultimoErro; erro = e && e.t >= antes && e.msg ? String(e.msg).slice(0, 80) : 'o jogo não confirmou'; break; }
    postos.push({ nome: ovo[2], slot: slot + 1, fim: local(posto.fim) });
  }
  const f = ler();
  const mochila = ORDEM.reduce((t, [, item]) => t + (Number(eu().items?.[item]) || 0), 0);
  return { postos, erro, mochila, total: f.total, livres: f.livres.length, fim: f.ovos.length ? Math.min(...f.ovos.map(o => local(o.fim))) : null };
}

// ---------- lógica ----------
async function verificarOvos(id) {
  const st = (ovosEstado[id] ||= {}), wv = pokeViews[id];
  if (cfg.settings.autoOvos === false || !wv || st.rodando) return;
  const i = tileInfo[id];
  if (!i || i.login || i.outra || i.reconn) { st.next = Date.now() + OVOS_CEDO; return; }
  st.rodando = true;
  let r;
  try { r = await withLock(wv, () => cfg.settings.autoOvos === false ? { cedo: true } : runIn(wv, pageChocarOvos, null, 60e3)); }
  catch { r = { cedo: true }; }
  finally { st.rodando = false; }
  if (r.cedo) { st.next = Date.now() + OVOS_CEDO; return; }
  st.info = { total: r.total, livres: r.livres, mochila: r.mochila, fim: r.fim, erro: r.erro };
  const quando = (t) => new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  for (const o of r.postos) blog(`${accName(id)}: ${o.nome} na chocadeira ${o.slot}. Choca em ${quando(o.fim)}.`, 'ok', 'conta');
  if (r.erro) {
    if (st.erro !== r.erro) blog(`${accName(id)}: não consegui pôr o ovo para chocar (${r.erro}). Tento de novo em 15 min.`, 'err', 'conta');
    st.erro = r.erro; st.next = Date.now() + OVOS_ERRO;
    return;
  }
  st.erro = null;
  if (r.livres) { st.next = Date.now() + OVOS_SEM; return; }
  // tudo ocupado: volta 1 min depois da hora marcada (o jogo tira o ovo e libera a chocadeira)
  st.next = Math.max(Date.now() + OVOS_CEDO, Math.min((r.fim || 0) + 60e3, Date.now() + OVOS_MAX));
}
function ovosAgora() { for (const id of Object.keys(ovosEstado)) ovosEstado[id].next = 0; } // ligou a chave: confere já

setInterval(() => {
  if (typeof cfg === 'undefined' || !cfg?.settings?.pokeAccounts || window.__plPause || cfg.settings.autoOvos === false) return;
  for (const a of cfg.settings.pokeAccounts) {
    if (!pokeViews[a.id]) { delete ovosEstado[a.id]; continue; }
    const st = (ovosEstado[a.id] ||= { next: Date.now() + 30e3 }); // conta recém-aberta: espera carregar
    if (Date.now() >= (st.next || 0)) verificarOvos(a.id);
  }
}, 5000);
