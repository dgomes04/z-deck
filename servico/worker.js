// Avisos do Z Deck na DM do Discord. O token do bot fica só aqui, como segredo da Cloudflare.
// Nada é guardado: cada pessoa recebe uma chave assinada que só manda mensagem para a DM dela mesma.
//   GET  /entrar?d=…  começa a autorização (d = resumo do código secreto do app; sem d, só testa no navegador)
//   GET  /volta       resposta do Discord: manda a DM de boas-vindas e devolve um bilhete de 2 minutos ao app
//   POST /chave       o app troca o bilhete e o código secreto pela chave
//   POST /avisar      { avisos: [{ tit, msg, cor }] } com a chave no cabeçalho
const API = 'https://discord.com/api/v10';
const APP = 'http://127.0.0.1:47811/discord'; // o Z Deck esperando, no PC da própria pessoa
const CORES = { ok: 0x4fd6a2, err: 0xff6b7d, shiny: 0xffc24b };
const te = new TextEncoder();

const b64 = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const deB64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const resumo = async (t) => b64(await crypto.subtle.digest('SHA-256', te.encode(t)));
const chaveDe = (env) => crypto.subtle.importKey('raw', te.encode(env.CHAVE), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
async function assinar(env, tipo, dados, segundos) {
  const p = b64(te.encode(JSON.stringify({ ...dados, tipo, ...(segundos ? { ate: Date.now() + segundos * 1000 } : {}) })));
  return p + '.' + b64(await crypto.subtle.sign('HMAC', await chaveDe(env), te.encode(p)));
}
async function conferir(env, tipo, texto) {
  try {
    const [p, a, x] = String(texto || '').split('.');
    if (!a || x !== undefined || !await crypto.subtle.verify('HMAC', await chaveDe(env), deB64(a), te.encode(p))) return null;
    const d = JSON.parse(new TextDecoder().decode(deB64(p)));
    return d.tipo === tipo && (!d.ate || d.ate > Date.now()) ? d : null;
  } catch { return null; }
}
// código do PKCE: sai do sorteio que vai no state, então não precisa ser guardado
const verificador = async (env, n) => b64(await crypto.subtle.sign('HMAC', await chaveDe(env), te.encode('pkce:' + n)));

const json = (d, status = 200) => new Response(JSON.stringify(d), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const pagina = (t, status = 200) => new Response(`<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Z Deck</title><body style="background:#0e1322;color:#f2efe8;font:18px/1.5 system-ui;display:grid;place-items:center;min-height:100vh;margin:0"><p style="max-width:34em;padding:24px;text-align:center">${t}</p>`,
  { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'" } });
const ir = (url) => new Response(null, { status: 302, headers: { Location: url, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } });

async function discord(env, metodo, rota, corpo, acesso) {
  const form = corpo instanceof URLSearchParams;
  const r = await fetch(API + rota, { method: metodo, body: form ? corpo.toString() : corpo ? JSON.stringify(corpo) : undefined, signal: AbortSignal.timeout(10e3),
    headers: { 'User-Agent': 'DiscordBot (https://github.com/dgomes04/z-deck, 2.0)', 'Content-Type': form ? 'application/x-www-form-urlencoded' : 'application/json', ...(form ? {} : { Authorization: acesso ? 'Bearer ' + acesso : 'Bot ' + env.DISCORD_TOKEN }) } });
  return { ok: r.ok, status: r.status, d: await r.json().catch(() => ({})) };
}
const limpo = (t, max) => String(t ?? '').slice(0, max).replace(/([\\*_~`|[\]<>#])/g, '\\$1'); // texto de jogador não vira formatação nem link
const mensagem = (avisos) => ({ embeds: avisos.map(a => ({ title: limpo(a?.tit, 120) || 'Z Deck', description: limpo(a?.msg, 220), color: CORES[a?.cor] ?? 0x5d7cf0 })), allowed_mentions: { parse: [] } });
const bloqueado = (env, id) => String(env.BLOQUEADOS || '').split(',').some(x => x.trim() === id);
const passa = async (limite, k) => !limite || (await limite.limit({ key: k })).success;

async function entrar(url, env) {
  const d = url.searchParams.get('d') || '';
  if (d && !/^[\w-]{43}$/.test(d)) return pagina('Este link não veio do Z Deck. Clique em conectar no app.', 400);
  const n = b64(crypto.getRandomValues(new Uint8Array(16)));
  return ir('https://discord.com/oauth2/authorize?' + new URLSearchParams({ client_id: env.APP_ID, response_type: 'code', redirect_uri: url.origin + '/volta', scope: 'identify applications.commands', integration_type: '1',
    state: await assinar(env, 'ida', { n, d }, 600), code_challenge: await resumo(await verificador(env, n)), code_challenge_method: 'S256' }));
}

async function volta(url, env) {
  const s = await conferir(env, 'ida', url.searchParams.get('state'));
  if (!s) return pagina('Esta autorização venceu. Volte ao Z Deck e clique em conectar de novo.', 400);
  const fim = (q, texto, status) => s.d ? ir(APP + '?' + new URLSearchParams({ state: s.d, ...q })) : pagina(texto, status);
  const code = url.searchParams.get('code');
  if (!code) return fim({ error: 'negado' }, 'Você não autorizou, então nada foi conectado.');
  const t = await discord(env, 'POST', '/oauth2/token', new URLSearchParams({ client_id: env.APP_ID, grant_type: 'authorization_code', code, redirect_uri: url.origin + '/volta', code_verifier: await verificador(env, s.n) }));
  if (!t.ok) return fim({ error: 'troca' }, `O Discord recusou a autorização (${t.status}, ${limparCodigo(t.d.error)}).`, 502);
  const eu = await discord(env, 'GET', '/users/@me', null, t.d.access_token);
  if (!eu.ok || !/^\d{17,20}$/.test(eu.d.id)) return fim({ error: 'troca' }, 'O Discord não disse quem você é. Tente de novo.', 502);
  if (bloqueado(env, eu.d.id)) return fim({ error: 'bloqueado' }, 'Esta conta não pode usar os avisos.', 403);
  const dm = await discord(env, 'POST', '/users/@me/channels', { recipient_id: eu.d.id });
  const m = dm.ok ? await discord(env, 'POST', `/channels/${dm.d.id}/messages`, mensagem([{ tit: 'Z Deck conectado', msg: 'É por aqui que os avisos vão chegar.', cor: 'ok' }])) : dm;
  if (!m.ok) return fim({ error: m.status === 401 ? 'servico' : 'dm' }, m.status === 401 ? 'O token do bot não foi aceito. Confira o segredo DISCORD_TOKEN.' : `O Discord não deixou mandar a DM (erro ${m.status}, código ${Number(m.d.code) || 0}).`, 502);
  return fim({ code: await assinar(env, 'bilhete', { u: eu.d.id, c: dm.d.id, d: s.d }, 120) }, 'Funcionou. Confira a mensagem do Z Deck na sua DM do Discord.');
}
const limparCodigo = (t) => String(t || '').replace(/[^\w]/g, '').slice(0, 40); // o que vem de fora não entra cru na página

async function corpoDe(req, max) { // recusa corpo grande antes de ler tudo
  if (Number(req.headers.get('content-length')) > max) return null;
  const t = await req.text(); if (t.length > max) return null;
  try { return JSON.parse(t); } catch { return null; }
}
async function chave(req, env) {
  const b = await corpoDe(req, 4096), t = await conferir(env, 'bilhete', b?.bilhete);
  if (!t || !t.d || await resumo(String(b.segredo || '')) !== t.d) return json({ erro: 'bilhete' }, 400);
  return json({ chave: await assinar(env, 'chave', { u: t.u, c: t.c }) });
}
async function avisar(req, env) {
  const k = await conferir(env, 'chave', (req.headers.get('authorization') || '').replace(/^Bearer /, ''));
  if (!k || bloqueado(env, k.u)) return json({ erro: 'chave' }, 401);
  if (!await passa(env.LIMITE, k.u)) return json({ erro: 'limite', retry_after: 30 }, 429);
  const b = await corpoDe(req, 32768);
  if (!Array.isArray(b?.avisos) || !b.avisos.length || b.avisos.length > 10) return json({ erro: 'avisos' }, 400);
  const r = await discord(env, 'POST', `/channels/${k.c}/messages`, mensagem(b.avisos));
  if (r.ok) return json({ ok: true });
  if (r.status === 429) return json({ erro: 'espera', retry_after: Number(r.d.retry_after) || 5 }, 429);
  if (r.status === 403 || r.status === 404) return json({ erro: 'dm', codigo: Number(r.d.code) || 0 }, 403); // tirou o app ou fechou a DM
  return json({ erro: 'discord' }, 502);
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url), rota = req.method + ' ' + url.pathname;
    if (!env.DISCORD_TOKEN || String(env.CHAVE || '').length < 32) return json({ erro: 'faltam os segredos' }, 503);
    try {
      if (rota === 'POST /avisar') return await avisar(req, env);
      if (!['GET /entrar', 'GET /volta', 'POST /chave'].includes(rota)) return json({ erro: 'rota' }, 404);
      if (!await passa(env.LIMITE_IP, req.headers.get('cf-connecting-ip') || '-')) return json({ erro: 'limite', retry_after: 30 }, 429);
      return await (rota === 'GET /entrar' ? entrar(url, env) : rota === 'GET /volta' ? volta(url, env) : chave(req, env));
    } catch { return json({ erro: 'sem resposta do Discord' }, 502); }
  },
};
