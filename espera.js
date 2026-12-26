// Espera por pontos na Atividade: cada bônus que não pôde ser renovado ocupa uma linha só, que se atualiza no lugar até
// renovar. Fica num item comum da lista, com o campo esp: { id: 'kick:xp', desde, alvo, reserva, canais: { nome: saldo },
// precos: { nome: de quanto precisa }, hist: [{ t, c, s }], fim, sub }. (docs/plano-testes-espera-pontos.md)
const ESP_HIST = 300, ESP_FOLGA = 3 * 3600e3;
const espTit = (p, k) => `${BOOSTS[k].label} na ${platName(p)}`;
const espAberta = (id) => logItens.find(x => x.esp && x.esp.id === id && !x.esp.fim);
const espDur = (ms) => { const m = Math.max(1, Math.round(ms / 60e3)), h = Math.floor(m / 60), d = Math.floor(h / 24); return d ? `${d}d ${h % 24}h` : h ? `${h}h${m % 60 ? ` ${m % 60}min` : ''}` : `${m}min`; };
const espMudou = () => { logSalvar ||= setTimeout(guardarLog, 1000); renderLog(); };
const ESP_MSG = { pontos: 'esperando pontos', live: 'esperando uma live abrir', canal: 'esperando um canal liberar' };

function espSaldos(e, saldos, t = Date.now()) {
  for (const { c, s, a } of saldos) { if (a) (e.precos ||= {})[c] = a; if (e.canais[c] !== s) e.hist.push({ t, c, s }); e.canais[c] = s; }
  if (e.hist.length > ESP_HIST) e.hist.splice(0, e.hist.length - ESP_HIST);
}
// não deu para renovar agora: abre a linha da espera ou atualiza a que já existe. Devolve true quando é uma espera nova
function esperar(p, k, { motivo = 'pontos', saldos = [], alvo, reserva = 0 }) {
  const id = `${p}:${k}`, agora = Date.now(); let x = espAberta(id); const nova = !x;
  if (nova) logItens.push(x = { t: agora, k: 'resgate', tit: espTit(p, k), msg: '', cor: '', esp: { id, desde: agora, canais: {}, hist: [] } });
  if (nova || saldos.length || motivo !== 'live' && motivo !== 'descanso') x.msg = ESP_MSG[motivo] || ESP_MSG.canal; // sem novidade na rodada, a linha continua como estava
  Object.assign(x.esp, { alvo, reserva }); espSaldos(x.esp, saldos, agora); espMudou();
  return nova;
}
function espFechar(x, msg, sub, cor = '', sobe = false) {
  x.msg = msg; x.cor = cor; Object.assign(x.esp, { fim: Date.now(), sub });
  if (sobe) { logItens.splice(logItens.indexOf(x), 1); x.t = x.esp.fim; logItens.push(x); } // aconteceu agora: vai para o topo
  espMudou();
}
// resgatou. conferido: o saldo já provou; senão, espera o jogo mostrar o bônus (bonusConferido)
function bonusResgatado(p, k, { canal, horas = 1, custo, conferido = false }) {
  const id = `${p}:${k}`; let x = espAberta(id); const espera = x && `esperou ${espDur(Date.now() - x.esp.desde)}`;
  if (!x) logItens.push(x = { t: Date.now(), k: 'resgate', tit: espTit(p, k), msg: '', cor: '', esp: { id, desde: Date.now(), canais: {}, hist: [] } });
  Object.assign(x.esp, { canal, horas, conf: conferido });
  espFechar(x, conferido ? `renovado por ${horas}h em ${canal}` : `resgatado em ${canal}, conferindo no jogo`, [`${fmt(custo)} pontos`, espera].filter(Boolean).join(' · '), 'ok', true);
}
function bonusConferido(p, k, deu) { // devolve false se a linha já não existe (você limpou a lista)
  const x = logItens.findLast(y => y.esp?.id === `${p}:${k}` && y.esp.fim && y.esp.conf === false);
  if (!x) return false;
  x.esp.conf = true; x.cor = deu ? 'ok' : 'err';
  x.msg = deu ? `renovado por ${x.esp.horas}h em ${x.esp.canal}` : `não apareceu no jogo depois do resgate em ${x.esp.canal}`;
  if (!deu) x.esp.sub += ' · esse canal descansa 30 min';
  espMudou(); return true;
}
// fecha as esperas que perderam o sentido. estado(p, k): 'ativo', 'desligado', 'outland' ou null (continua esperando)
function esperasRever(estado) {
  for (const x of logItens.filter(y => y.esp && !y.esp.fim)) {
    const [p, k] = x.esp.id.split(':'), e = BOOSTS[k] ? estado(p, k) : 'desligado';
    if (e === 'ativo') espFechar(x, 'ativo de novo', `esperou ${espDur(Date.now() - x.esp.desde)}`, 'ok', true);
    else if (e) espFechar(x, 'parou de esperar', e === 'outland' ? 'a conta principal está na Outland' : 'a renovação deste bônus está desligada');
  }
}
// uma espera só por bônus: duas aparecem quando o arquivo é lido depois da primeira conferência ou ao desfazer o Limpar
function juntarEsperas() {
  const vistas = new Map(), fora = new Set();
  for (const x of logItens) {
    if (!x.esp || x.esp.fim) continue;
    const a = vistas.get(x.esp.id); if (!a) { vistas.set(x.esp.id, x); continue; }
    a.msg = x.msg; a.esp.alvo = x.esp.alvo ?? a.esp.alvo; a.esp.reserva = x.esp.reserva ?? a.esp.reserva;
    if (x.esp.precos) a.esp.precos = { ...a.esp.precos, ...x.esp.precos };
    for (const h of x.esp.hist) if (h.e) a.esp.hist.push(h); else espSaldos(a.esp, [h], h.t);
    fora.add(x);
  }
  if (fora.size) { const fica = logItens.filter(x => !fora.has(x)); logItens.length = 0; logItens.push(...fica); }
}
// o app fechou entre o resgate e a conferência: não dá mais para saber, então diz só que resgatou
function conferenciasPerdidas() { for (const x of logItens) if (x.esp?.fim && x.esp.conf === false) { x.esp.conf = true; x.msg = `resgatado em ${x.esp.canal}`; } }
// repetições gravadas antes desta tela: "Poucos pontos" e "nenhum canal conseguiu resgatar" viram uma linha por espera
function esperasAntigas() {
  const chaves = Object.keys(BOOSTS), bonus = (n) => chaves.find(k => BOOSTS[k].label === n), saida = [], abertas = new Map(); let pend = [], achou = false;
  const solta = (p) => { saida.push(...pend.filter(x => !p || x.p === p).map(x => x.x)); pend = p ? pend.filter(x => x.p !== p) : []; };
  const fecha = (id) => { const e = abertas.get(id); if (!e) return; abertas.delete(id); if (Date.now() - e.ult < ESP_FOLGA) return; Object.assign(e.x.esp, { fim: e.ult, sub: `por ${espDur(e.ult - e.x.esp.desde)}` }); e.x.msg = 'ficou esperando pontos'; };
  for (const x of logItens) {
    if (x.esp || x.k !== 'resgate') { saida.push(x); continue; }
    const canal = /^(.+) \((Twitch|Kick)(?:, aba escondida)?\)$/.exec(x.tit || ''), pouco = canal && /^(Poucos pontos|Botão de pontos não encontrado)(?:.*saldo (\d+))?/i.exec(x.msg);
    if (pouco) { pend.push({ x, p: canal[2].toLowerCase(), c: canal[1], s: pouco[2] == null ? null : +pouco[2] }); continue; }
    const fim = !x.tit && /^(.+) acabou na (Twitch|Kick) e nenhum canal conseguiu resgatar/.exec(x.msg), k = fim && bonus(fim[1]);
    if (k) {
      const p = fim[2].toLowerCase(), id = `${p}:${k}`; let e = abertas.get(id); achou = true;
      if (e && x.t - e.ult > ESP_FOLGA) { fecha(id); e = null; }
      if (!e) { e = { x: { t: x.t, k: 'resgate', tit: espTit(p, k), msg: ESP_MSG.pontos, cor: '', esp: { id, desde: x.t, alvo: BOOSTS[k].cost, reserva: 0, canais: {}, hist: [] } } }; abertas.set(id, e); saida.push(e.x); }
      e.ult = x.t;
      for (const y of pend.filter(y => y.p === p && x.t - y.x.t < 10 * 60e3)) { if (y.s == null) e.x.esp.hist.push({ t: y.x.t, c: y.c, e: y.x.msg }); else if (e.x.esp.canais[y.c] !== y.s) { e.x.esp.hist.push({ t: y.x.t, c: y.c, s: y.s }); e.x.esp.canais[y.c] = y.s; } }
      pend = pend.filter(y => y.p !== p); continue;
    }
    const deu = !x.tit && /^Resgatei (.+?) (\d+)h em (.+) \((Twitch|Kick)(?:, aba escondida)?\) por ([\d.]+) pontos/.exec(x.msg), kd = deu && bonus(deu[1]);
    if (kd) {
      const p = deu[4].toLowerCase(), id = `${p}:${kd}`, e = abertas.get(id); solta(p);
      if (e && x.t - e.ult < ESP_FOLGA) {
        abertas.delete(id); saida.splice(saida.indexOf(e.x), 1);
        Object.assign(e.x, { t: x.t, msg: `resgatado em ${deu[3]}`, cor: 'ok' }); Object.assign(e.x.esp, { fim: x.t, conf: true, canal: deu[3], horas: +deu[2], sub: `${deu[5]} pontos · esperou ${espDur(x.t - e.x.esp.desde)}` });
        saida.push(e.x); continue;
      }
    }
    saida.push(x);
  }
  for (const id of [...abertas.keys()]) fecha(id);
  solta();
  if (!achou) return;
  // as que ficaram sem espera voltam para o lugar delas
  saida.sort((a, b) => a.t - b.t); logItens.length = 0; logItens.push(...saida);
}

function linhaEspera(x, hora) {
  const e = x.esp, id = `e-${e.id}-${e.desde}`, ab = logAbertos.has(id), cs = Object.entries(e.canais).sort((a, b) => b[1] - a[1]), de = (t) => logDia(t) === logDia(x.t) ? hora(t) : `${new Date(t).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} ${hora(t)}`;
  const sub = e.fim ? e.sub : [...cs.slice(0, 3).map(([c, s]) => `${c} tem ${fmt(s)}${e.precos?.[c] || e.alvo ? ` de ${fmt(e.precos?.[c] || e.alvo)}` : ''}`), cs.length > 3 ? `e mais ${cs.length - 3}` : '', e.reserva ? `guardando ${fmt(e.reserva)}` : ''].filter(Boolean).join(' · ');
  const cls = x.cor === 'err' ? 'err' : x.cor === 'ok' ? 'ok' : e.fim ? '' : 'esp', h = ab ? e.hist.slice(-40).reverse() : [];
  return `<div class="atv" data-k="${id}"><div class="li"><span class="icq ${cls}" title="${TIPOS[x.k].n}">${ic(TIPOS[x.k].ic)}</span><span class="gr"><b>${escHub(x.tit)}</b> ${escHub(x.msg)}${sub ? `<span class="mu sm sub">${escHub(sub)}</span>` : ''}</span>${e.hist.length ? `<button class="bt" data-rep="${id}" aria-expanded="${ab}">${ab ? 'Ocultar' : 'Ver saldos'}</button>` : ''}<time class="mu sm num">${e.fim ? '' : 'desde '}${hora(x.t)}</time></div>${e.hist.length ? `<div class="rep ${ab ? 'ab' : ''}"><div>${h.map(y => `<p class="sm mu"><span class="num">${de(y.t)}</span> ${escHub(y.c)}: ${y.e ? escHub(y.e) : `${fmt(y.s)} pontos`}</p>`).join('')}${ab && e.hist.length > 40 ? `<p class="sm mu">e mais ${e.hist.length - 40}</p>` : ''}</div></div>` : ''}</div>`;
}
