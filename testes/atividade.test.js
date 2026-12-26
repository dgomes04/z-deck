// Limpar a Atividade (docs/testes/limpar-atividade.md). Rodar: node testes/atividade.test.js
const fs = require('fs'), path = require('path'), vm = require('vm');
const DIA = 864e5, AGORA = Date.now();
async function abrir({ itens, ocultos = ['bau', 'aovivo'], lido = true }) {
  let gravado = null; const els = {}, espera = [];
  const el = () => { const f = {}; return { dataset: {}, hidden: true, innerHTML: '', textContent: '', querySelector: (s) => (f[s] ||= el()) }; };
  const c = { console, Set, Map, Date, Promise, Object, String, Math, cfg: { settings: { atvOcultos: ocultos } }, fmt: String, ic: () => '', escHub: String, save() {}, avisar() {}, pintar: (e, h) => { e.innerHTML = h; }, requestAnimationFrame: (f) => f(),
    $: (i) => (els[i] ||= el()), document: { body: { dataset: { tela: 'atividade' } }, hidden: false }, addEventListener() {}, setTimeout: (f, ms) => { const t = { f, ms }; espera.push(t); return t; }, clearTimeout: (t) => { const i = espera.indexOf(t); if (i >= 0) espera.splice(i, 1); },
    BOOSTS: { xp: { label: 'XP', cost: 300 } }, platName: (p) => p === 'twitch' ? 'Twitch' : 'Kick',
    api: { historicoLer: async () => itens, historicoGravar: async (l) => { gravado = JSON.parse(JSON.stringify(l)); } } };
  c.window = c;
  vm.runInNewContext(['src/app/historico/atividade.js', 'src/app/historico/espera.js'].map((f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8')).join('\n') + '\nwindow.T={limparLog,desfazerLimpar,pintarLimpar,setupLogFilter,ativ,lerLog,logItens,aba:(g)=>{atvGrupo=g;}};', c);
  c.T.setupLogFilter(); if (lido) await c.T.lerLog();
  return { ...c.T, els, msgs: () => c.T.logItens.map((x) => x.msg).join(), disco: () => gravado && gravado.map((x) => x.msg).join(), passa: () => espera.splice(0).forEach((t) => t.f()), menu: () => { c.T.pintarLimpar(); return els.atvLimparOps.innerHTML; } };
}
const a = (msg, k, dias = 0) => ({ t: AGORA - dias * DIA - 1000, k, tit: '', msg, cor: '' });
const base = () => [a('v1', 'hunt', 20), a('v2', 'bau', 8), a('h1', 'hunt', 6), a('r1', 'resgate', 2), a('b1', 'bau', 1), a('c1', 'conta'), a('s1', 'sistema')];
let ok = 0, ruim = 0; const teste = async (n, f) => { try { await f(); ok++; } catch (e) { ruim++; console.log('FALHOU', n, e.message); } };
const igual = (x, y) => { if (x !== y) throw new Error(`esperava ${y}, veio ${x}`); };
(async () => {
  await teste('1 mais antigos que 7 dias', async () => { const x = await abrir({ itens: base() }); igual(x.limparLog('velhos'), 2); igual(x.msgs(), 'h1,r1,b1,c1,s1'); igual(x.disco(), x.msgs()); });
  await teste('2 só a aba, sem os ocultos', async () => { const x = await abrir({ itens: base() }); x.aba('farming'); igual(x.limparLog('aba'), 1); igual(x.msgs(), 'v1,v2,h1,b1,c1,s1'); });
  await teste('3 aba com nada oculto', async () => { const x = await abrir({ itens: base(), ocultos: [] }); x.aba('farming'); igual(x.limparLog('aba'), 3); });
  await teste('4 tudo, com os ocultos', async () => { const x = await abrir({ itens: base() }); igual(x.limparLog('tudo'), 7); igual(x.msgs(), ''); igual(x.disco(), ''); });
  await teste('5 desfazer devolve na ordem e grava', async () => { const x = await abrir({ itens: base() }); const m = x.msgs(); x.aba('jogos'); x.limparLog('aba'); x.desfazerLimpar(); igual(x.msgs(), m); igual(x.disco(), m); igual(x.els.atvDesf.hidden, true); });
  await teste('6 aviso novo durante os 10 s fica', async () => { const x = await abrir({ itens: base() }); x.limparLog('tudo'); x.ativ('hunt', '', 'novo'); x.desfazerLimpar(); igual(x.msgs(), 'v1,v2,h1,r1,b1,c1,s1,novo'); });
  await teste('7 passou o prazo: não desfaz', async () => { const x = await abrir({ itens: base() }); x.limparLog('tudo'); x.passa(); igual(x.els.atvDesf.hidden, true); x.desfazerLimpar(); igual(x.msgs(), ''); });
  await teste('8 duas limpezas: desfaz a última', async () => { const x = await abrir({ itens: base() }); x.limparLog('velhos'); x.limparLog('tudo'); x.desfazerLimpar(); igual(x.msgs(), 'h1,r1,b1,c1,s1'); });
  await teste('9 desfazer duas vezes não duplica', async () => { const x = await abrir({ itens: base() }); x.limparLog('tudo'); x.desfazerLimpar(); x.desfazerLimpar(); igual(x.logItens.length, 7); });
  await teste('10 lista vazia: opções apagadas e nada acontece', async () => { const x = await abrir({ itens: [] }); igual((x.menu().match(/disabled/g) || []).length, 2); igual(x.limparLog('tudo'), 0); });
  await teste('11 antes de ler o arquivo não apaga nem grava', async () => { const x = await abrir({ itens: base(), lido: false }); x.ativ('hunt', '', 'cedo'); igual(x.limparLog('tudo'), 0); igual(x.disco(), null); });
  await teste('12 o menu conta certo e só mostra a aba fora de Tudo', async () => { const x = await abrir({ itens: base() }); igual(/data-k="aba"/.test(x.menu()), false); x.aba('farming'); const m = x.menu(); igual([...m.matchAll(/num">(\d+)</g)].map((y) => y[1]).join(), '2,1,7'); igual(/ocultos/.test(m), true); });
  await teste('13 reabrir depois de limpar: não volta', async () => { const x = await abrir({ itens: base() }); x.limparLog('velhos'); const y = await abrir({ itens: x.logItens.slice() }); igual(y.msgs(), 'h1,r1,b1,c1,s1'); });
  await teste('14 lista cheia (3.000)', async () => { const x = await abrir({ itens: Array.from({ length: 3000 }, (_, i) => a('n' + i, 'hunt', (3000 - i) / 100)) }); const m = x.msgs(); x.limparLog('tudo'); x.desfazerLimpar(); igual(x.msgs(), m); });
  console.log(`${ok} de ${ok + ruim} passaram`); process.exit(ruim ? 1 : 0);
})();
