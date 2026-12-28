// Avisos no Discord, na DM ou num canal. Não há token nem segredo no app; o que cada caminho devolve fica cifrado neste PC
// (cofre do Windows) e nunca volta pra tela.
//   DM: o usuário autoriza no navegador e o serviço do Z Deck (pasta servico) devolve uma chave que só escreve na DM dele.
//   Canal: o Discord devolve um webhook, um link que só escreve naquele canal (OAuth2 com PKCE, permissão webhook.incoming).
// Quem já usava o bot por mensagem direta continua funcionando.
const { app, ipcMain, net, safeStorage, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const http = require('http');

const TESTE = !app.isPackaged && process.env.PL_DEBUG_PORT && process.env.PL_DISCORD; // endereço falso só na cópia de teste
const API = TESTE || 'https://discord.com/api/v10';
const SERVICO = TESTE ? TESTE + '/servico' : 'https://z-deck-avisos.zdeck-app.workers.dev';
const APP_ID = '1583510478372741213'; // identificação pública do aplicativo do Z Deck no Discord
const PORTA = TESTE ? 47899 : 47811, VOLTA = `http://127.0.0.1:${PORTA}/discord`; // precisa estar igual em OAuth2, Redirects, na página do aplicativo
const ARQ = () => path.join(app.getPath('userData'), 'discord.json');
const CORES = { ok: 0x4fd6a2, err: 0xff6b7d, shiny: 0xffc24b, '': 0x5d7cf0 };
const dorme = (ms) => new Promise(r => setTimeout(r, ms));
const ler = () => { try { return JSON.parse(fs.readFileSync(ARQ(), 'utf8')); } catch { return null; } };
const gravar = (d) => { fs.writeFileSync(ARQ() + '.tmp', JSON.stringify(d)); fs.renameSync(ARQ() + '.tmp', ARQ()); };
const cifra = (t) => safeStorage.encryptString(t).toString('base64'), abre = (t) => safeStorage.decryptString(Buffer.from(t, 'base64'));
function estado() {
  const d = ler();
  if (d?.chave) return { pronto: true, dm: true };
  if (d?.url) return { pronto: true, nome: d.nome, canal: !!(d.servidor && d.canal), marca: !!d.quem, urgente: !!(d.quem && d.urgente) };
  return d?.token && d.canal ? { pronto: true, antigo: true, para: d.para } : { pronto: false };
}

class Falha extends Error { constructor(msg, status) { super(msg); this.status = status; } }
async function pedir(metodo, url, corpo, cab = {}) {
  for (let i = 0; i < 4; i++) {
    let r;
    try {
      r = await net.fetch(url, { method: metodo, signal: AbortSignal.timeout(15e3), body: corpo instanceof URLSearchParams ? corpo.toString() : corpo ? JSON.stringify(corpo) : undefined,
        headers: { 'Content-Type': corpo instanceof URLSearchParams ? 'application/x-www-form-urlencoded' : 'application/json', 'User-Agent': 'DiscordBot (https://www.electronjs.org, 1.0)', ...cab } });
    } catch { if (i === 3) break; await dorme(2000 * (i + 1)); continue; }
    const j = await r.json().catch(() => ({}));
    if (r.ok) return j;
    if (r.status === 429) { await dorme(Math.min(60, Number(j.retry_after) || 5) * 1000 + 200); continue; } // o Discord pediu pra esperar
    if (r.status >= 500 && i < 3) { await dorme(2000 * (i + 1)); continue; }
    throw new Falha(r.status === 404 || r.status === 401 || r.status === 403 ? (url.startsWith(SERVICO) ? 'o Discord não deixou escrever na sua DM. Conecte de novo' : 'o Discord não aceita mais esse canal. Conecte de novo') : `o Discord recusou (erro ${r.status})`, r.status);
  }
  throw new Falha('sem resposta do Discord. Tente daqui a pouco', 0);
}

const ehWebhook = (u) => (TESTE && u.startsWith(API + '/webhooks/')) || /^https:\/\/(?:(?:ptb|canary)\.)?discord(?:app)?\.com\/api\/(?:v\d+\/)?webhooks\/\d{17,20}\/[\w-]{50,100}$/.test(u);
const COFRE = 'O Windows não liberou o cofre de senhas, então não guardei a conexão.';
function largarAntigo(novo) { const d = ler(); if (d?.url && d.meu) { const u = abre(d.url); if (u !== novo) pedir('DELETE', u).catch(() => {}); } } // o webhook que a conexão anterior criou some do canal
function guardar(w, quem, meu) {
  try { largarAntigo(w.url); } catch { /* o cofre não abriu o antigo */ }
  gravar({ url: cifra(w.url), nome: String(w.name || ''), canal: String(w.channel_id || ''), servidor: String(w.guild_id || ''), quem, urgente: !!quem, meu });
  return { ok: true, ...estado() };
}

// espera a volta do navegador neste endereço local, uma única vez. Outra tentativa cancela a anterior
const RECUSA = { dm: 'O Discord não deixou mandar mensagem na sua DM. Libere as mensagens diretas no Discord ou use um canal.', troca: 'O Discord recusou a autorização. Tente de novo.', servico: 'O serviço de avisos do Z Deck está com problema. Tente mais tarde ou use um canal.', bloqueado: 'Esta conta do Discord não pode usar os avisos por DM.' };
let espera = null;
function esperarVolta(state) {
  espera?.({ trocada: true });
  return new Promise((resolve) => {
    let srv = null;
    const fim = (r) => { clearTimeout(to); if (espera === fim) espera = null; srv.close(() => resolve(r)); srv.closeAllConnections?.(); };
    const to = setTimeout(() => fim({ msg: 'A autorização não chegou em 5 minutos. Clique em conectar para tentar de novo.' }), 5 * 60e3);
    srv = http.createServer((req, res) => {
      const u = new URL(req.url, VOLTA);
      if (u.pathname !== '/discord' || u.searchParams.get('state') !== state) { res.statusCode = 404; return res.end(); }
      const code = u.searchParams.get('code'), erro = RECUSA[u.searchParams.get('error')] || 'Você cancelou no Discord.';
      res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.setHeader('Connection', 'close');
      res.end(`<!doctype html><meta charset="utf-8"><title>Z Deck</title><body style="background:#0e1322;color:#f2efe8;font:18px system-ui;display:grid;place-items:center;height:100vh;margin:0"><p>${code ? 'Pronto. Pode fechar esta aba e voltar para o Z Deck.' : erro}</p>`, () => fim(code ? { code } : { msg: erro }));
    });
    srv.on('error', (e) => { clearTimeout(to); if (espera === fim) espera = null; resolve({ msg: e.code === 'EADDRINUSE' ? `A porta ${PORTA} está em uso por outro programa. Tente de novo em 5 minutos ou cole um link de webhook, logo abaixo.` : 'Não consegui esperar a resposta do navegador.' }); });
    espera = fim; srv.listen(PORTA, '127.0.0.1');
  });
}
async function conectarDM() {
  if (!safeStorage.isEncryptionAvailable()) return { ok: false, msg: COFRE };
  const segredo = crypto.randomBytes(48).toString('base64url'), d = crypto.createHash('sha256').update(segredo).digest('base64url');
  const volta = esperarVolta(d), url = SERVICO + '/entrar?d=' + d;
  if (TESTE) global.dcUrlTeste = url; else shell.openExternal(url);
  const r = await volta;
  if (!r.code) return { ok: false, ...r };
  try {
    const { chave } = await pedir('POST', SERVICO + '/chave', { bilhete: r.code, segredo });
    if (!chave) return { ok: false, msg: 'O serviço de avisos não devolveu a conexão. Tente de novo.' };
    try { largarAntigo(); } catch { /* o cofre não abriu o antigo */ }
    gravar({ chave: cifra(chave) });
    return { ok: true, ...estado() };
  } catch (e) { return { ok: false, msg: e.status === 400 ? 'A autorização venceu. Clique em conectar para tentar de novo.' : `Não conectou: ${e.message}.` }; }
}
async function conectar() {
  if (!safeStorage.isEncryptionAvailable()) return { ok: false, msg: COFRE };
  const segredo = crypto.randomBytes(48).toString('base64url'), state = crypto.randomBytes(16).toString('hex');
  const volta = esperarVolta(state);
  const url = 'https://discord.com/oauth2/authorize?' + new URLSearchParams({ client_id: APP_ID, response_type: 'code', redirect_uri: VOLTA, scope: 'webhook.incoming identify', state, code_challenge: crypto.createHash('sha256').update(segredo).digest('base64url'), code_challenge_method: 'S256' });
  if (TESTE) global.dcUrlTeste = url; else shell.openExternal(url);
  const r = await volta;
  if (!r.code) return { ok: false, ...r };
  try {
    const t = await pedir('POST', API + '/oauth2/token', new URLSearchParams({ client_id: APP_ID, grant_type: 'authorization_code', code: r.code, redirect_uri: VOLTA, code_verifier: segredo }));
    if (!t.webhook?.url || !ehWebhook(t.webhook.url)) return { ok: false, msg: 'O Discord não devolveu o canal. Tente de novo.' };
    // nome e foto do Z Deck no canal; se o Discord recusar, a conexão vale do mesmo jeito
    await pedir('PATCH', t.webhook.url, { name: 'Z Deck', avatar: 'data:image/png;base64,' + fs.readFileSync(path.join(__dirname, '..', '..', 'build', 'discord.png')).toString('base64') }).then(() => { t.webhook.name = 'Z Deck'; }).catch(() => {});
    const eu = await pedir('GET', API + '/users/@me', null, { Authorization: 'Bearer ' + t.access_token }).catch(() => null); // só pra poder marcar você; o acesso não é guardado
    return guardar(t.webhook, /^\d{17,20}$/.test(eu?.id) ? eu.id : null, true);
  } catch (e) { return { ok: false, msg: `Não conectou: ${e.status === 400 || e.status === 401 ? 'o Discord recusou a autorização. Use o link de webhook, logo abaixo' : e.message}.` }; }
}
async function porLink(url) {
  url = String(url || '').trim();
  if (!ehWebhook(url)) return { ok: false, msg: 'Isso não parece um link de webhook do Discord. Ele começa com https://discord.com/api/webhooks/.' };
  if (!safeStorage.isEncryptionAvailable()) return { ok: false, msg: COFRE };
  try { return guardar({ ...(await pedir('GET', url)), url }, null, false); }
  catch (e) { return { ok: false, msg: e.status === 404 || e.status === 401 ? 'Esse webhook não existe mais. Crie outro e copie o link.' : `Não conectou: ${e.message}.` }; }
}
async function sair() {
  const d = ler(); fs.rmSync(ARQ(), { force: true });
  if (d?.url && d.meu) await pedir('DELETE', abre(d.url)).catch(() => {}); // o webhook que a conexão criou some do canal; o que você colou fica
  return estado();
}

const limpo = (t, max) => String(t ?? '').slice(0, max).replace(/([\\*_~`|[\]<>#])/g, '\\$1'); // texto de jogador não vira formatação nem link
async function mandar(avisos) {
  const d = ler();
  if (!d || !(d.chave || d.url || (d.token && d.canal))) throw new Falha('o Discord não está conectado', 0);
  for (let i = 0; i < avisos.length; i += 10) { // o Discord aceita até 10 cartões por mensagem
    if (d.chave) { await pedir('POST', SERVICO + '/avisar', { avisos: avisos.slice(i, i + 10).map(({ tit, msg, cor }) => ({ tit, msg, cor })) }, { Authorization: 'Bearer ' + abre(d.chave) }); continue; }
    const parte = avisos.slice(i, i + 10), marcar = d.quem && d.urgente && parte.some(a => a.urgente);
    const msg = { embeds: parte.map(a => ({ title: limpo(a.tit, 120), description: limpo(a.msg, 220), color: CORES[a.cor] ?? CORES[''] })), allowed_mentions: { parse: [], ...(marcar ? { users: [d.quem] } : {}) }, ...(marcar ? { content: `<@${d.quem}>` } : {}) };
    if (d.url) await pedir('POST', abre(d.url), { ...msg, username: 'Z Deck' });
    else await pedir('POST', `${API}/channels/${d.canal}/messages`, msg, { Authorization: 'Bot ' + abre(d.token) });
  }
}
let fila = Promise.resolve(); // uma mensagem por vez, na ordem
function enviar(avisos) {
  const r = fila.then(() => mandar(avisos)).then(() => ({ ok: true }), e => ({ ok: false, msg: e.message }));
  fila = r;
  return r;
}

ipcMain.handle('discord:estado', () => estado());
ipcMain.handle('discord:conectar', (_e, canal) => canal ? conectar() : conectarDM());
ipcMain.handle('discord:webhook', (_e, url) => porLink(url));
ipcMain.handle('discord:sair', () => sair());
ipcMain.handle('discord:urgente', (_e, on) => { const d = ler(); if (d?.quem) gravar({ ...d, urgente: !!on }); return estado(); });
ipcMain.handle('discord:canal', () => { const d = ler(); if (/^\d+$/.test(d?.canal) && /^\d+$/.test(d?.servidor)) shell.openExternal(`https://discord.com/channels/${d.servidor}/${d.canal}`); });
ipcMain.handle('discord:enviar', (_e, avisos) => Array.isArray(avisos) && avisos.length ? enviar(avisos.slice(0, 40)) : { ok: false, msg: 'nada pra enviar' });
