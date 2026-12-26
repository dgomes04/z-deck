// Gera o catálogo das ferramentas pelos arquivos públicos do jogo: espécies, golpes, evoluções e desenhos.
// Uso: npx electron scripts/catalogo.js [--sprites] [--conferir] [--saida pasta]
//   --sprites   baixa os desenhos que faltam      --conferir  baixa todos e diz quais mudaram no jogo (com --sprites, atualiza esses)
// Não abre conta nenhuma: usa um perfil temporário e a página pública do jogo.
const { app, BrowserWindow } = require('electron'), fs = require('fs'), path = require('path'), os = require('os');
const tem = (a) => process.argv.includes(a), raiz = path.join(__dirname, '..', 'src', 'ferramentas');
const saida = tem('--saida') ? process.argv[process.argv.indexOf('--saida') + 1] : path.join(raiz, 'catalogo'), pastaSprites = path.join(raiz, 'sprites');
app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'zdeck-catalogo-')));

// ---------- dentro da página do jogo ----------
async function lerEspecies() {
  const mod = (n) => import(`/shared/${n}.mjs`), json = (n) => fetch(`/assets/${n}.json`).then(r => r.json());
  const [out, ajustes, golpes, herdar, especiais, megas, mistico, cruzadas, ramos] = await Promise.all(['outland', 'ajustes-especie-espelho', 'golpes-planilhas',
    'herdar-base-outland', 'golpes-especiais', 'megas', 'mistico', 'evolucoes-cruzadas', 'evolucoes-ramificadas'].map(mod));
  const arquivos = await Promise.all(['creatures', 'creatures-novos', 'creatures-outland-novos', 'creatures-formas'].map(json)), revisao = await json('creatures-audit-overrides');
  const lista = arquivos.flatMap(a => a.creatures || []).filter(c => !out.isEspelhoFantasmaPokeId(c.pokeId));
  out.aplicarRemapOutlandLista(lista);
  const achar = (id) => lista.filter(c => c.pokeId === id);
  for (const r of revisao.overrides || []) {
    const c = achar(r.pokeId)[0]; if (!c) continue;
    for (const k of ['baseHp', 'baseAtk', 'baseDef', 'baseSpAtk', 'baseSpDef', 'baseSpeed']) if (typeof r[k] === 'number') c[k] = r[k];
    if (Array.isArray(r.attacks)) c.attacks = r.attacks.map(a => ({ ...a }));
  }
  ajustes.aplicarAjustesTipos(achar); golpes.aplicarGolpesDasPlanilhas(achar); herdar.herdarBaseOutland(lista);
  cruzadas.aplicarEvolucoesEntreGeracoes(lista); cruzadas.aplicarCadeiasTruncadas(lista);
  for (const c of lista) especiais.injetarGolpesEspeciais(c);
  const todas = new Map(lista.map(c => [c.pokeId, c]));
  for (const m of megas.criarEspeciesMega(lista)) todas.set(m.pokeId, m);
  return { ramos: JSON.parse(JSON.stringify(ramos)), lista: [...todas.values()].sort((a, b) => a.pokeId - b.pokeId).map(c => ({
    id: c.pokeId, n: c.name, t: [c.type1, c.type2].filter(Boolean), b: [c.baseHp, c.baseAtk, c.baseDef, c.baseSpAtk, c.baseSpDef, c.baseSpeed],
    m: (c.attacks || []).map(a => [a.name, a.type, a.category === 'SPECIAL' ? 1 : 0, a.power, a.cooldownMs, a.learnLevel || 1]),
    evo: !out.isOutlandPokeId(c.pokeId) && c.evolvesToId ? [c.evolvesToId] : null, lend: mistico.ehLendarioOuMitico(c.pokeId) ? 1 : 0, look: c.looktype, variante: out.isOutlandPokeId(c.pokeId) })) };
}
const lerIndice = () => fetch('/assets/asset-packs/outfits-index.json').then(r => r.json()).then(j => Object.fromEntries(Object.entries(j.outfits).map(([id, o]) => [id, o.name])));
// O primeiro quadro olhando para a frente, recortado no que aparece
async function desenhar(looks) {
  const pack = (p) => p.replace(/^\/assets-packs/, '/assets/asset-packs'), idx = await (window.__idx ??= fetch('/assets/asset-packs/outfits-index.json').then(r => r.json()));
  const um = async (look) => {
    const o = idx.outfits[look]; if (!o) return [look, null];
    const man = await fetch(pack(o.manifest)).then(r => r.json()), paginas = Object.values(man.categories)[0].pages, quadros = {};
    for (const [nome, a] of Object.entries(man.assets)) {
      const p = nome.split('/').pop().replace('.png', ''); if (p.endsWith('_template') || !a.frames[0]) continue;
      const n = p.split('_').map(Number); (quadros[n[3]] ??= [])[n[0] - 1] = a.frames[0];
    }
    const q = ((quadros[3] || Object.values(quadros)[0]) || []).find(Boolean); if (!q) return [look, null];
    const img = await createImageBitmap(await fetch(pack(paginas[q.page ?? 0].image)).then(r => r.blob()));
    const c = new OffscreenCanvas(q.w, q.h), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, q.x, q.y, q.w, q.h, 0, 0, q.w, q.h);
    const d = x.getImageData(0, 0, q.w, q.h).data; let x0 = q.w, y0 = q.h, x1 = -1, y1 = -1;
    for (let i = 0; i < q.w * q.h; i++) if (d[i * 4 + 3] > 8) { const a = i % q.w, b = Math.floor(i / q.w); x0 = Math.min(x0, a); x1 = Math.max(x1, a); y0 = Math.min(y0, b); y1 = Math.max(y1, b); }
    if (x1 < 0) return [look, null];
    const r = new OffscreenCanvas(x1 - x0 + 1, y1 - y0 + 1); r.getContext('2d').drawImage(c, -x0, -y0);
    const bytes = new Uint8Array(await (await r.convertToBlob({ type: 'image/webp', quality: 1 })).arrayBuffer()); let s = ''; for (const b of bytes) s += String.fromCharCode(b);
    return [look, btoa(s)];
  };
  const fila = [...looks], fim = []; // 6 de cada vez, para não pesar no jogo
  await Promise.all(Array.from({ length: 6 }, async () => { while (fila.length) { const l = fila.shift(); fim.push(await um(l).catch(() => [l, null])); } }));
  return fim;
}
// Dois desenhos são o mesmo? Compara o que aparece, sem as margens transparentes
async function mesmos(pares) {
  const ler = async (b64) => {
    const im = await createImageBitmap(new Blob([Uint8Array.from(atob(b64), c => c.charCodeAt(0))])), c = new OffscreenCanvas(im.width, im.height), x = c.getContext('2d'); x.drawImage(im, 0, 0);
    const d = x.getImageData(0, 0, im.width, im.height).data, v = []; let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
    for (let i = 0; i < im.width * im.height; i++) if (d[i * 4 + 3] > 8) { const a = i % im.width, b = Math.floor(i / im.width); x0 = Math.min(x0, a); y0 = Math.min(y0, b); x1 = Math.max(x1, a); y1 = Math.max(y1, b); v.push([a, b, d[i * 4], d[i * 4 + 1], d[i * 4 + 2]]); }
    return { l: x1 - x0 + 1, a: y1 - y0 + 1, v: new Map(v.map(([a, b, ...c]) => [`${a - x0},${b - y0}`, c])) };
  };
  const r = [];
  for (const [look, a, b] of pares) {
    const x = await ler(a), y = await ler(b); let dif = 0;
    for (const [k, c] of x.v) { const o = y.v.get(k); if (!o || Math.max(...c.map((n, i) => Math.abs(n - o[i]))) > 4) dif++; }
    r.push([look, x.l === y.l && x.a === y.a && x.v.size === y.v.size && dif === 0, `${x.l}x${x.a} ${y.l}x${y.a} ${dif}/${x.v.size}`]);
  }
  return r;
}

// ---------- regras nossas ----------
// Desenho de uma espécie: o da numeração nova do jogo (60000 + número); sem ele, o que a própria espécie diz.
// As variantes de Outland (2001 a 2999) usam o da espécie de onde vêm. O shiny acompanha o normal.
function desenhosDe(e, nome, porNome) {
  const base = e.variante ? porNome.get(e.n.split(/[ -]/).slice(1).join(' ').toLowerCase()) ?? e.id : e.id;
  const normal = [60000 + base, e.look].find(l => l > 1 && nome[l]) || 0;
  return [normal, !normal ? 0 : [normal + 10000, normal + 30000, normal + 5000].find(l => normal >= 60000 && /shiny/i.test(nome[l] || '')) || 0];
}
const lerEvolucoes = (ramos) => { const r = new Map(); for (const t of Object.values(ramos)) if (t && typeof t === 'object') for (const [de, v] of Object.entries(t)) if (/^\d+$/.test(de)) for (const p of [].concat(v?.opcoes ?? v?.para ?? v)) { const id = Number(p?.para ?? p?.id ?? p); if (id) r.set(Number(de), [...(r.get(Number(de)) || []), id]); } return r; };

app.whenReady().then(async () => {
  const w = new BrowserWindow({ show: false, webPreferences: { backgroundThrottling: false } });
  try {
    await w.loadURL('https://pokeidle.io/robots.txt').catch(() => {});
    const naPagina = (f, ...a) => w.webContents.executeJavaScript(`(${f})(${a.map(x => JSON.stringify(x)).join(',')})`);
    const { lista, ramos } = await naPagina(lerEspecies), indice = await naPagina(lerIndice);
    if (lista.length < 1000) throw new Error('o jogo devolveu só ' + lista.length + ' espécies');
    if (process.env.VER) fs.writeFileSync(process.env.VER, JSON.stringify({ lista, ramos, indice }));
    const ramo = lerEvolucoes(ramos), ids = new Set(lista.map(e => e.id)), porNome = new Map(lista.filter(e => !e.variante).map(e => [e.n.toLowerCase(), e.id]));
    const especies = lista.map(e => { const evo = [...new Set([...(e.evo || []), ...(e.variante ? [] : ramo.get(e.id) || [])])].filter(i => ids.has(i)); return { id: e.id, n: e.n, t: e.t, b: e.b, m: e.m, evo: evo.length ? evo : null, ...(e.lend ? { lend: 1 } : {}) }; });
    const sprites = Object.fromEntries(lista.map(e => [e.id, desenhosDe(e, indice, porNome)]));
    const topo = '// Gerado por scripts/catalogo.js a partir dos arquivos públicos do jogo. Não editar à mão.\n';
    fs.writeFileSync(path.join(saida, 'especies.js'), `${topo}window.PI_ESPECIES=[\n${especies.map(e => JSON.stringify(e)).join(',\n')}\n];\n`);
    fs.writeFileSync(path.join(saida, 'sprites.js'), `${topo}window.PI_SPRITES=${JSON.stringify(sprites)};\n`);
    console.log(`${especies.length} espécies, ${Object.values(sprites).filter(s => s[0]).length} com desenho, ${Object.values(sprites).filter(s => s[1]).length} com shiny`);
    const usados = [...new Set(Object.values(sprites).flat().filter(Boolean))], arq = (l) => path.join(pastaSprites, l + '.webp'), falta = usados.filter(l => !fs.existsSync(arq(l)));
    console.log(`desenhos: ${usados.length} usados, ${falta.length} faltando`, falta.slice(0, 20).join(' '));
    if (tem('--sprites') || tem('--conferir')) {
      const alvo = tem('--conferir') ? usados : falta, dif = []; let ok = 0, sem = 0;
      for (let i = 0; i < alvo.length; i += 120) {
        const r = await naPagina(desenhar, alvo.slice(i, i + 120)), bons = r.filter(([, b]) => b); sem += r.length - bons.length;
        if (!tem('--conferir')) { for (const [l, b] of bons) fs.writeFileSync(arq(l), Buffer.from(b, 'base64')); ok += bons.length; continue; }
        for (const [l, igual, nota] of await naPagina(mesmos, bons.filter(([l]) => fs.existsSync(arq(l))).map(([l, b]) => [l, b, fs.readFileSync(arq(l)).toString('base64')]))) { if (igual) { ok++; continue; } dif.push(l + ' ' + nota); if (tem('--sprites')) fs.writeFileSync(arq(l), Buffer.from(bons.find(([x]) => x === l)[1], 'base64')); }
      }
      console.log(`${ok} ${tem('--conferir') ? 'iguais' : 'gravados'}, ${dif.length} diferentes, ${sem} sem desenho no jogo`, dif.slice(0, 15).join(' | '));
    }
  } catch (e) { console.error('Falhou:', e.message); process.exitCode = 1; }
  app.exit(process.exitCode || 0);
});
