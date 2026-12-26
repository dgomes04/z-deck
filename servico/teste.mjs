// node servico/teste.mjs: confere o serviço inteiro com um Discord falso
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import w from './worker.js';
const U = '123456789012345678', C = '876543210987654321', B = 'https://z.test';
const env = { APP_ID: '1', DISCORD_TOKEN: 'segredo-do-bot', CHAVE: 'x'.repeat(40), BLOQUEADOS: '' };
let enviados = [], desafio = '', falha = null;
const sha = (t) => createHash('sha256').update(t).digest('base64url'), J = (d, s = 200) => new Response(JSON.stringify(d), { status: s });
globalThis.fetch = async (url, o) => {
  const r = url.replace('https://discord.com/api/v10', '');
  if (r === '/oauth2/token') { const p = new URLSearchParams(o.body); return p.get('code') === 'bom' && sha(p.get('code_verifier')) === desafio && p.get('redirect_uri') === B + '/volta' && !o.headers.Authorization ? J({ access_token: 'acesso' }) : J({ error: '<b>invalid_grant' }, 400); }
  if (r === '/users/@me') { assert.equal(o.headers.Authorization, 'Bearer acesso'); return J({ id: U }); }
  assert.equal(o.headers.Authorization, 'Bot segredo-do-bot');
  if (r === '/users/@me/channels') { assert.equal(JSON.parse(o.body).recipient_id, U); return J({ id: C }); }
  if (r === `/channels/${C}/messages`) { if (falha) return J(falha[1], falha[0]); enviados.push(JSON.parse(o.body)); return J({ id: '1' }); }
  throw new Error('rota inesperada ' + r);
};
const get = (c) => w.fetch(new Request(B + c), env), post = (c, d, k) => w.fetch(new Request(B + c, { method: 'POST', body: JSON.stringify(d), headers: k ? { Authorization: 'Bearer ' + k } : {} }), env);
async function ida(d) { const r = await get('/entrar' + (d ? '?d=' + d : '')); const q = new URL(r.headers.get('location')).searchParams; desafio = q.get('code_challenge'); assert.equal(q.get('integration_type'), '1'); return q.get('state'); }
const alt = (t, i) => t.slice(0, i) + (t[i] === 'A' ? 'B' : 'A') + t.slice(i + 1);
const T = {
  async 'conexão completa e aviso na DM certa'() {
    const seg = randomBytes(32).toString('base64url'), d = sha(seg), r = await get('/volta?code=bom&state=' + await ida(d)), l = new URL(r.headers.get('location'));
    assert.equal(l.origin + l.pathname, 'http://127.0.0.1:47811/discord'); assert.equal(l.searchParams.get('state'), d); assert.equal(enviados.length, 1);
    const bilhete = l.searchParams.get('code');
    assert.equal((await post('/chave', { bilhete, segredo: 'outro' })).status, 400);
    const k = (await (await post('/chave', { bilhete, segredo: seg })).json()).chave; T.k = k; assert.ok(k);
    assert.equal((await post('/avisar', { avisos: [{ tit: 'Shiny @everyone', msg: '[x](http://mau) **oi**', cor: 'shiny' }] }, k)).status, 200);
    const m = enviados[1]; assert.deepEqual(m.allowed_mentions, { parse: [] }); assert.ok(!m.embeds[0].description.includes('[x](')); assert.equal(m.content, undefined);
    assert.equal((await post('/avisar', { avisos: [{}] }, bilhete)).status, 401); // bilhete não serve de chave
    assert.equal((await post('/chave', { bilhete: k, segredo: seg })).status, 400);
  },
  async 'chave falsa, mexida ou ausente não passa'() { for (const x of [undefined, 'a.b', alt(T.k, 5), alt(T.k, T.k.indexOf('.') + 3), T.k + '.x']) assert.equal((await post('/avisar', { avisos: [{ tit: 'x' }] }, x)).status, 401); },
  async 'avisos demais, vazios ou grandes'() { for (const a of [[], Array(11).fill({ tit: 'x' }), 'x', [{ msg: 'x'.repeat(40000) }]]) assert.equal((await post('/avisar', { avisos: a }, T.k)).status, 400); },
  async 'erros do Discord'() {
    falha = [403, { code: 50007 }]; let r = await post('/avisar', { avisos: [{ tit: 'x' }] }, T.k); assert.equal(r.status, 403); assert.equal((await r.json()).codigo, 50007);
    falha = [429, { retry_after: 3 }]; r = await post('/avisar', { avisos: [{ tit: 'x' }] }, T.k); assert.equal(r.status, 429); assert.equal((await r.json()).retry_after, 3);
    falha = [403, { code: 50007 }]; r = await get('/volta?code=bom&state=' + await ida()); assert.match(await r.text(), /50007/);
    r = await get('/volta?code=bom&state=' + await ida(sha('a'))); assert.equal(new URL(r.headers.get('location')).searchParams.get('error'), 'dm'); falha = null;
  },
  async 'teste no navegador, recusa e state inválido'() {
    assert.match(await (await get('/volta?code=bom&state=' + await ida())).text(), /Funcionou/);
    const t = await (await get('/volta?code=ruim&state=' + await ida())).text(); assert.ok(!t.includes('<b>')); assert.match(t, /recusou/);
    assert.match(await (await get('/volta?error=access_denied&state=' + await ida())).text(), /não autorizou/);
    assert.equal((await get('/volta?code=bom&state=a.b')).status, 400); assert.equal((await get('/entrar?d=curto')).status, 400);
  },
  async 'prazo, limite, bloqueio e segredos'() {
    const s = await ida(), n = Date.now; Date.now = () => n() + 601e3; assert.equal((await get('/volta?code=bom&state=' + s)).status, 400); Date.now = n;
    env.LIMITE = { limit: async ({ key }) => ({ success: key !== U }) }; assert.equal((await post('/avisar', { avisos: [{ tit: 'x' }] }, T.k)).status, 429); delete env.LIMITE;
    env.BLOQUEADOS = '1, ' + U; assert.equal((await post('/avisar', { avisos: [{ tit: 'x' }] }, T.k)).status, 401); env.BLOQUEADOS = '';
    const c = env.CHAVE; env.CHAVE = ''; assert.equal((await get('/entrar')).status, 503); env.CHAVE = c; assert.equal((await get('/nada')).status, 404);
  },
};
for (const [n, f] of Object.entries(T)) if (typeof f === 'function') { await f(); console.log('ok', n); }
