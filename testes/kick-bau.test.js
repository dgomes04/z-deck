// Gaveta do baú da Kick por cima da live (docs/testes/kick-bau.md). Rodar: node testes/kick-bau.test.js
const fs = require('fs'), path = require('path'), vm = require('vm');
const t = fs.readFileSync(path.join(__dirname, '..', 'src/app/base/renderer.js'), 'utf8').replace(/\r\n/g, '\n');
const pega = (de) => { const i = t.indexOf(de); return t.slice(i, t.indexOf('\n}', i) + 2); };
const BAU = 'Resgate antes de 21:00 BRT\nDIÁRIO\nPronto para resgatar\nSEMANAL\nReinicia em 1 dia 22 h', PONTOS = 'Pontos do canal\n+15% XP PokeIdle\n900';

// página de mentira: as janelas ficam empilhadas e o Esc fecha só a de cima, como no site
function pagina(janelas, { mexeu = 0, trava = false } = {}) {
  const pilha = janelas.map((j) => (typeof j === 'string' ? { txt: j } : j)), ctx = { esc: 0, setTimeout: (f, ms) => setTimeout(f, ms / 100), Promise, Date, console };
  ctx.window = ctx; ctx.__plMexeu = mexeu; ctx.KeyboardEvent = class { constructor(t, o) { Object.assign(this, o); } };
  ctx.document = { querySelectorAll: () => pilha.map((j) => ({ innerText: j.txt, querySelector: (s) => (/input/.test(s) ? (j.campo ? {} : null) : j.video ? {} : null) })), dispatchEvent: (e) => { if (e.key === 'Escape') { ctx.esc++; if (!trava) pilha.pop(); } } };
  vm.createContext(ctx); vm.runInContext(pega('async function pageFecharBau'), ctx);
  return { ctx, pilha, fecha: (limpar) => ctx.pageFecharBau(limpar) };
}
const T = {
  'fecha sozinha a gaveta do baú pronto': async () => { const p = pagina([BAU]); await p.fecha(false); return p.pilha.length === 0; },
  'fecha também com o baú já resgatado na aba do dia': async () => { const p = pagina(['Reinicia às 21:00 BRT\nDIÁRIO\nSEMANAL']); await p.fecha(false); return p.pilha.length === 0; },
  'reconhece em inglês e em espanhol': async () => { for (const x of ['Claim before 21:00\nReady to claim', 'Diario\nSemanal']) { const p = pagina([x]); await p.fecha(false); if (p.pilha.length) return false; } return true; },
  'reconhece pela arte, em qualquer idioma': async () => { const p = pagina([{ txt: 'デイリー', video: true }]); await p.fecha(false); return p.pilha.length === 0; },
  'sem gaveta, não aperta nada': async () => { const p = pagina([]); await p.fecha(false); await p.fecha(true); return p.ctx.esc === 0; },
  'não fecha se você mexeu na página há pouco': async () => { const p = pagina([BAU], { mexeu: Date.now() - 30e3 }); await p.fecha(false); return p.pilha.length === 1; },
  'fecha 2 min depois do seu último clique': async () => { const p = pagina([BAU], { mexeu: Date.now() - 121e3 }); await p.fecha(false); return p.pilha.length === 0; },
  'sozinha, não mexe em outra janela': async () => { const p = pagina(['Inscreva-se em Canal']); await p.fecha(false); return p.pilha.length === 1; },
  'nunca fecha os pontos do canal': async () => { const p = pagina([PONTOS]); await p.fecha(false); await p.fecha(true); return p.pilha.length === 1 && p.ctx.esc === 0; },
  'baú por cima dos pontos: fecha só o baú': async () => { const p = pagina([PONTOS, BAU]); await p.fecha(false); return p.pilha.length === 1 && p.pilha[0].txt === PONTOS; },
  'antes do resgate, fecha mesmo com clique recente': async () => { const p = pagina([BAU], { mexeu: Date.now() }); const r = await p.fecha(true); return p.pilha.length === 0 && !r.ficou; },
  'antes do resgate, fecha outras janelas empilhadas': async () => { const p = pagina(['Novidades da Kick', BAU]); const r = await p.fecha(true); return p.pilha.length === 0 && !r.ficou; },
  'antes do resgate, não fecha login nem código': async () => { const p = pagina([{ txt: 'Entrar', campo: true }]); await p.fecha(true); return p.pilha.length === 1; },
  'gaveta que não fecha: avisa e não insiste para sempre': async () => { const p = pagina([BAU], { trava: true }); const r = await p.fecha(true); return r.ficou && p.ctx.esc === 4; },
};
const resgate = async (p, resposta) => {
  const usou = [], c = { runJa: async (_w, f) => { usou.push(f.name); if (f.name === 'pageFecharBau') { if (resposta instanceof Error) throw resposta; return resposta; } return { ok: true }; }, pageTwitchPrepare: function pageTwitchPrepare() {}, pageKickPrepare: function pageKickPrepare() {}, console };
  vm.createContext(c); vm.runInContext(pega('async function pageFecharBau') + pega('async function prepararResgate'), c);
  return [await c.prepararResgate({}, p, {}), usou.join()];
};
T['resgate na Kick tira a gaveta antes'] = async () => { const [r, u] = await resgate('kick', { fechou: 1, ficou: false }); return r.ok && u === 'pageFecharBau,pageKickPrepare'; };
T['resgate para e explica se a gaveta ficou'] = async () => { const [r, u] = await resgate('kick', { ficou: true }); return /por cima da live/.test(r.error) && u === 'pageFecharBau'; };
T['resgate segue se a conferência falhar'] = async () => { const [r, u] = await resgate('kick', new Error('prazo')); return r.ok && /pageKickPrepare/.test(u); };
T['resgate na Twitch não muda'] = async () => { const [r, u] = await resgate('twitch', null); return r.ok && u === 'pageTwitchPrepare'; };
T['o código que vai para as páginas é válido'] = async () => {
  const c = { cfg: { settings: {} }, JSON }; vm.createContext(c); vm.runInContext(pega('async function pageFecharBau') + t.slice(t.indexOf('function injectScript'), t.indexOf('// "Chat leve"')), c);
  const [k, w] = ['kick', 'twitch'].map((p) => c.injectScript(p)); new vm.Script(k); new vm.Script(w); return /pageFecharBau/.test(k) && !/pageFecharBau/.test(w);
};
(async () => {
  let ruins = 0;
  for (const [n, f] of Object.entries(T)) { const ok = await f().catch((e) => { console.log(e.message); return false; }); if (!ok) ruins++; console.log(ok ? 'ok    ' : 'FALHOU', n); }
  console.log(ruins ? `${ruins} falharam` : `${Object.keys(T).length} testes passaram`); process.exit(ruins ? 1 : 0);
})();
