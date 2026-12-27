// Extensão /hunt, da comunidade: o Z Deck baixa da loja oficial do Chrome, confere a assinatura e guarda
// uma cópia em %APPDATA%. Se a pessoa já usa a extensão no Brave, Chrome ou Edge, a versão mais nova das duas é a que vale.
const { app, net } = require('electron');
const fs = require('fs'), path = require('path'), crypto = require('crypto'), zlib = require('zlib');

const IDS = { hunt: 'mhnplloljgchpfpcpbhmcokmnefodjnh' };
const MAX = 40e6; // ela nem chega perto disso
const raiz = () => path.join(app.getPath('userData'), 'extensoes');
const LOJA = (id, resposta) => `https://clients2.google.com/service/update2/crx?response=${resposta}&prodversion=${process.versions.chrome}&acceptformat=crx3&x=id%3D${id}%26uc`;

// o que a pessoa escolheu: { fora: { hunt: true }, sem: ['poke-2'] } (removidas, e contas sem a /hunt)
function estado() { try { const e = JSON.parse(fs.readFileSync(path.join(raiz(), 'estado.json'), 'utf8')); return { fora: e.fora || {}, sem: Array.isArray(e.sem) ? e.sem : [] }; } catch { return { fora: {}, sem: [] }; } }
function gravar(e) { fs.mkdirSync(raiz(), { recursive: true }); fs.writeFileSync(path.join(raiz(), 'estado.json'), JSON.stringify(e)); }

const num = (v) => String(v).split(/[._]/).map(n => parseInt(n, 10) || 0);
const compara = (a, b) => { const x = num(a), y = num(b); for (let i = 0; i < 4; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); return 0; };
const versoes = (pasta, nossa) => { try { return fs.readdirSync(pasta).filter(v => /^\d/.test(v) && fs.existsSync(path.join(pasta, v, 'manifest.json'))).map(v => ({ v, dir: path.join(pasta, v), nossa })); } catch { return []; } };

function achar(k) {
  if (estado().fora[k]) return null;
  const id = IDS[k], local = process.env.LOCALAPPDATA || '', l = versoes(path.join(raiz(), id), true);
  for (const b of ['BraveSoftware\\Brave-Browser\\User Data', 'Google\\Chrome\\User Data', 'Microsoft\\Edge\\User Data']) {
    let perfis = [];
    try { perfis = fs.readdirSync(path.join(local, b)); } catch { continue; }
    for (const p of perfis) l.push(...versoes(path.join(local, b, p, 'Extensions', id), false));
  }
  return l.sort((a, b) => compara(b.v, a.v) || b.nossa - a.nossa)[0] || null;
}
function icone(k) {
  try {
    const { dir } = achar(k), ics = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8')).icons || {}, t = Object.keys(ics).map(Number).sort((a, b) => a - b);
    const arq = path.resolve(dir, './' + ics[t.find(x => x >= 48) || t.at(-1)]);
    return arq.startsWith(dir + path.sep) && /\.png$/i.test(arq) ? 'data:image/png;base64,' + fs.readFileSync(arq).toString('base64') : null;
  } catch { return null; }
}
const lista = () => Object.fromEntries(Object.keys(IDS).map(k => { const f = achar(k); return [k, f ? { versao: f.v.split('_')[0], nossa: f.nossa, icone: icone(k), sem: estado().sem } : null]; }));

// ---------- pacote da loja (CRX3) ----------
// campos de um protobuf simples: [[número, bytes]]
function campos(b) {
  const r = []; let p = 0;
  const varint = () => { let v = 0, m = 1, x; do { if (p >= b.length) throw new Error('pacote cortado'); x = b[p++]; v += (x & 127) * m; m *= 128; } while (x & 128); return v; };
  while (p < b.length) { const t = varint(), tipo = t % 8; if (tipo !== 2) throw new Error('formato desconhecido'); const n = varint(); if (p + n > b.length) throw new Error('pacote cortado'); r.push([Math.floor(t / 8), b.subarray(p, p + n)]); p += n; }
  return r;
}
// Confere que o pacote foi assinado pela chave dona daquele id (é o que o Chrome faz) e devolve o zip e a chave.
function abrirCrx(b, id) {
  if (b.length < 16 || b.toString('latin1', 0, 4) !== 'Cr24' || b.readUInt32LE(4) !== 3) throw new Error('a loja não mandou um pacote válido');
  const tam = b.readUInt32LE(8);
  if (12 + tam >= b.length) throw new Error('pacote cortado');
  const cab = campos(b.subarray(12, 12 + tam)), zip = b.subarray(12 + tam), dados = cab.find(c => c[0] === 10000)?.[1];
  if (!dados) throw new Error('pacote sem assinatura');
  const n = Buffer.alloc(4); n.writeUInt32LE(dados.length);
  const letras = (h) => h.subarray(0, 16).toString('hex').replace(/./g, c => String.fromCharCode(97 + parseInt(c, 16)));
  const crxId = campos(dados).find(c => c[0] === 1)?.[1];
  if (!crxId || letras(crxId) !== id) throw new Error('o pacote é de outra extensão');
  for (const [campo, prova] of cab) {
    if (campo !== 2 && campo !== 3) continue; // 2 = RSA, 3 = ECDSA
    const p = campos(prova), chave = p.find(c => c[0] === 1)?.[1], assin = p.find(c => c[0] === 2)?.[1];
    if (!chave || !assin || letras(crypto.createHash('sha256').update(chave).digest()) !== id) continue;
    const v = crypto.createVerify('sha256');
    for (const x of [Buffer.from('CRX3 SignedData\0', 'latin1'), n, dados, zip]) v.update(x);
    if (v.verify({ key: Buffer.from(chave), format: 'der', type: 'spki' }, assin)) return { zip, chave: Buffer.from(chave).toString('base64') };
  }
  throw new Error('a assinatura do pacote não confere');
}
function abrirZip(z) {
  let f = z.length - 22;
  while (f >= 0 && z.readUInt32LE(f) !== 0x06054b50) f--;
  if (f < 0) throw new Error('pacote corrompido');
  const arqs = [], total = z.readUInt16LE(f + 10); let p = z.readUInt32LE(f + 16), soma = 0;
  for (let i = 0; i < total; i++) {
    if (z.readUInt32LE(p) !== 0x02014b50) throw new Error('pacote corrompido');
    const metodo = z.readUInt16LE(p + 10), comp = z.readUInt32LE(p + 20), real = z.readUInt32LE(p + 24), nn = z.readUInt16LE(p + 28), ini = z.readUInt32LE(p + 42);
    const nome = z.toString('utf8', p + 46, p + 46 + nn);
    p += 46 + nn + z.readUInt16LE(p + 30) + z.readUInt16LE(p + 32);
    if (nome.endsWith('/') || nome.startsWith('_metadata/')) continue;
    // nada de caminho que saia da pasta
    if (/^[\\/]|[:\\\0]/.test(nome) || nome.split('/').includes('..')) throw new Error('pacote com caminho estranho');
    if ((soma += real) > MAX * 2) throw new Error('pacote grande demais');
    const d = ini + 30 + z.readUInt16LE(ini + 26) + z.readUInt16LE(ini + 28), bruto = z.subarray(d, d + comp);
    if (metodo !== 0 && metodo !== 8) throw new Error('pacote corrompido');
    arqs.push([nome, metodo ? zlib.inflateRawSync(bruto, { maxOutputLength: Math.max(1, real) }) : bruto]);
  }
  return arqs;
}

async function pegar(url) {
  const r = await net.fetch(url, { signal: AbortSignal.timeout(60e3), credentials: 'omit' });
  if (r.status !== 200) throw new Error(`a loja respondeu ${r.status}`);
  if (Number(r.headers.get('content-length')) > MAX) throw new Error('pacote grande demais');
  const b = Buffer.from(await r.arrayBuffer());
  if (b.length > MAX) throw new Error('pacote grande demais');
  return b;
}
async function baixar(k) {
  const id = IDS[k], { zip, chave } = abrirCrx(await pegar(LOJA(id, 'redirect')), id), arqs = abrirZip(zip);
  const man = JSON.parse(arqs.find(a => a[0] === 'manifest.json')[1].toString('utf8').replace(/^\ufeff/, ''));
  if (!/^\d+(\.\d+){0,3}$/.test(man.version)) throw new Error('versão estranha no pacote');
  man.key = chave; // mantém o id da loja quando o app carrega a pasta
  const pasta = path.join(raiz(), id), tmp = path.join(pasta, 'tmp-' + process.pid), fim = path.join(pasta, man.version);
  fs.rmSync(tmp, { recursive: true, force: true });
  for (const [nome, dados] of arqs) {
    const arq = path.join(tmp, nome);
    fs.mkdirSync(path.dirname(arq), { recursive: true });
    fs.writeFileSync(arq, nome === 'manifest.json' ? JSON.stringify(man) : dados);
  }
  if (fs.existsSync(path.join(fim, 'manifest.json'))) fs.rmSync(tmp, { recursive: true, force: true }); // esta versão já está aqui
  else { fs.rmSync(fim, { recursive: true, force: true }); fs.renameSync(tmp, fim); }
  return man.version;
}
async function adicionar(k) {
  if (!Object.hasOwn(IDS, k)) return { error: 'extensão desconhecida' };
  const e = estado(), volta = !!e.fora[k];
  let erro = null;
  try { await baixar(k); } catch (x) { erro = x.name === 'TimeoutError' ? 'a loja demorou demais' : /^net::/.test(x.message) ? 'sem internet ou a loja não respondeu' : x.message; }
  if (volta) { delete e.fora[k]; gravar(e); }
  if (achar(k)) return { ok: true }; // a cópia do navegador também serve
  if (volta) { e.fora[k] = true; gravar(e); }
  return { error: erro || 'não consegui adicionar' };
}
function remover(k) {
  if (!Object.hasOwn(IDS, k)) return false;
  const e = estado(); e.fora[k] = true; gravar(e); // a do navegador fica lá, só deixa de ser usada aqui
  try { fs.rmSync(path.join(raiz(), IDS[k]), { recursive: true, force: true }); } catch { /* arquivo em uso: sai na próxima abertura */ }
  return true;
}
function huntNaConta(conta, on) { if (!/^poke(-\d+)?$/.test(conta)) return false; const e = estado(); e.sem = e.sem.filter(x => x !== conta); if (!on) e.sem.push(conta); gravar(e); return true; }
// ao abrir o app: tira versões antigas (nenhuma está em uso ainda). Depois, uma vez por dia, vê se há versão nova; ela vale na próxima abertura
function arrumar() {
  // extensões que o app não usa mais: a cópia, a marca de removida e o que elas guardaram dentro de cada conta
  const sobra = (n) => /^[a-p]{32}$/.test(n) && !Object.values(IDS).includes(n), ler = (d) => { try { return fs.readdirSync(d); } catch { return []; } }, some = (...p) => { try { fs.rmSync(path.join(...p), { recursive: true, force: true }); } catch { /* em uso: fica para a próxima */ } };
  for (const n of ler(raiz())) if (sobra(n)) some(raiz(), n);
  const e = estado(), velhas = Object.keys(e.fora).filter((k) => !IDS[k]); if (velhas.length) { for (const k of velhas) delete e.fora[k]; gravar(e); }
  const contas = path.join(app.getPath('userData'), 'Partitions');
  for (const c of ler(contas)) if (/^poke(-\d+)?$/.test(c)) {
    for (const g of ['Local Extension Settings', 'Sync Extension Settings', 'Managed Extension Settings']) for (const n of ler(path.join(contas, c, g))) if (sobra(n)) some(contas, c, g, n);
    for (const n of ler(path.join(contas, c, 'IndexedDB'))) if (/^chrome-extension_([a-p]{32})_/.test(n) && sobra(n.slice(17, 49))) some(contas, c, 'IndexedDB', n);
  }
  for (const [k, id] of Object.entries(IDS)) {
    const pasta = path.join(raiz(), id), l = versoes(pasta, true).sort((a, b) => compara(b.v, a.v));
    try { for (const n of fs.readdirSync(pasta)) if (estado().fora[k] || n !== l[0]?.v) fs.rmSync(path.join(pasta, n), { recursive: true, force: true }); } catch { /* sem cópia */ }
  }
}
async function atualizar() {
  const novas = [];
  for (const [k, id] of Object.entries(IDS)) {
    const nossa = versoes(path.join(raiz(), id), true).sort((a, b) => compara(b.v, a.v))[0];
    if (!nossa || estado().fora[k]) continue;
    try {
      const v = (await pegar(LOJA(id, 'updatecheck'))).toString('utf8').match(/<updatecheck[^>]*\sversion="([\d.]+)"/)?.[1];
      if (v && compara(v, nossa.v) > 0) novas.push([k, await baixar(k)]);
    } catch { /* sem internet: tenta amanhã */ }
  }
  return novas;
}
module.exports = { IDS, achar, icone, lista, adicionar, remover, huntNaConta, estado, arrumar, atualizar, abrirCrx, abrirZip };
