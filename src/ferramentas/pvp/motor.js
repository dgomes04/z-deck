// Simulador de PvP do Z Deck. Cálculo próprio, a partir das regras que o jogo publica (atributos, dano, alcance, recargas e
// passivas) e do que foi medido em lutas do Treino (ritmo, alvo, golpe e movimento). Roda na página, num Worker e no Node.
(function (raiz) {
  const PASSO = 250, ANDAR = 500, LIMITE = 10 * 60e3, INVESTIDA = 30, COLUNAS = 30;
  const CASAS = [], LIVRE = new Set();
  for (const [cy, de, ate] of [[13, 12, 17], [14, 11, 18], [15, 11, 18], [16, 13, 16], [17, 13, 16]]) for (let cx = de; cx <= ate; cx++) CASAS.push([cx, cy]);
  const chave = (x, y) => y * COLUNAS + x;
  for (const [x, y] of CASAS) { LIVRE.add(chave(x, y)); LIVRE.add(chave(29 - x, 25 - y)); }
  const dist = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
  const nivelPvp = (l) => (l <= 150 ? l : Math.round(150 * (l / 150) ** 0.45));

  // Quem ataca bate mais rápido conforme o IV de velocidade (medido): de 1 s para 0,75 s, e a Investida de 2 s para 1,75 s.
  const ritmo = (iv) => (iv >= 15 ? 750 : 1000);
  const ritmoInvestida = (iv, chuva) => (chuva ? (iv >= 15 ? 1750 : 2000) : iv >= 27 ? 1750 : 2000);

  // Cada lado: até 5 de { nome, nv, hp, atk, def, spAtk, spDef, iv, tipos, alc, apoio, casa, desconto, passiva,
  //   golpes: [{ n, t, pw, cat, cd, z, area }] }. efeito(tipoDoGolpe, tiposDoAlvo) devolve o multiplicador.
  function preparar(lado, outro, efeito, PASSIVAS) {
    return lado.map((u) => {
      const p = u.passiva ? PASSIVAS[u.passiva] : null;
      const porAlvo = outro.map((a) => {
        const lista = [...u.golpes, { n: 'Investida', t: u.tipos[0], pw: INVESTIDA, cat: 'PHYSICAL', inv: true }].map((k) => {
          const s = k.cat === 'SPECIAL';
          return (((2 * u.nv) / 5 + 2) * k.pw * (s ? u.spAtk : u.atk) / Math.max(1, s ? a.spDef : a.def) / 50 + 2) * (u.tipos.includes(k.t) ? 1.5 : 1) * efeito(k.t, a.tipos);
        });
        // do golpe que mais tira vida para o que menos tira: é a ordem em que o jogo escolhe
        const ordem = u.golpes.map((_, i) => i).filter((i) => lista[i] > 0).sort((x, y) => lista[y] - lista[x]);
        return { dano: lista, ordem };
      });
      return { u, p, porAlvo, ciclo: u.golpes.filter((k) => !k.z).length };
    });
  }

  // Caminho mais curto até uma casa de onde alcanço o alvo, sem atravessar ninguém. Devolve a próxima casa, ou null.
  function proximoPasso(u, alc, alvo, cheias) {
    const ini = chave(u.x, u.y), pai = new Map([[ini, -1]]), fila = [[u.x, u.y]], frente = u.g ? 1 : -1, sx = Math.sign(alvo.x - u.x) || 1;
    const ordem = [[0, frente], [sx, 0], [-sx, 0], [0, -frente]];
    let melhor = null, md = dist(u.x, u.y, alvo.x, alvo.y);
    for (let i = 0; i < fila.length; i++) {
      const [x, y] = fila[i], d = dist(x, y, alvo.x, alvo.y);
      if (d < md) { md = d; melhor = chave(x, y); if (d <= alc) break; }
      for (const [dx, dy] of ordem) { const k = chave(x + dx, y + dy); if (!LIVRE.has(k) || cheias.has(k) || pai.has(k)) continue; pai.set(k, chave(x, y)); fila.push([x + dx, y + dy]); }
    }
    if (melhor == null) return null;
    let k = melhor; while (pai.get(k) !== ini) k = pai.get(k);
    return [k % COLUNAS, Math.floor(k / COLUNAS)];
  }

  function lutar(pa, pb, sorte = Math.random) {
    const nova = (pre, g, i) => {
      const [x, y] = CASAS[pre.u.casa];
      return { ...pre, g, i, x: g ? 29 - x : x, y: g ? 25 - y : y, hp: pre.u.hp * 1, max: pre.u.hp, agir: 750 + Math.floor(sorte() * 4) * PASSO, andar: ANDAR, inv: 0, livre: new Array(pre.u.golpes.length).fill(0), usados: new Set(), alvo: null,
        mult: 1, defesa: 1, chuva: false, menos: 1, dig: false, conf: null, gelo: 0, medo: 0, para: 0, quebra: 0, dots: [], cura: true, dano: 0, recebido: 0, abates: 0, caiu: null, feito: new Array(pre.u.golpes.length + 1).fill(0) };
    };
    const A = pa.map((p, i) => nova(p, 0, i)), B = pb.map((p, i) => nova(p, 1, i)), lados = [A, B], todos = [], comeca = sorte() < 0.5 ? 0 : 1;
    for (let i = 0; i < 5; i++) for (const l of [lados[comeca], lados[1 - comeca]]) if (l[i]) todos.push(l[i]);
    const vivo = (u) => u.hp > 0, inimigos = (u) => lados[1 - u.g].filter(vivo), ocupada = (x, y) => todos.some((o) => o.hp > 0 && o.x === x && o.y === y);
    const vivos = [A.length, B.length], cheias = new Set();
    const apoio = (o) => o.u.apoio;
    let t = 0;

    function tirar(de, para, v, idx) {
      if (para.hp <= 0) return;
      const real = Math.min(para.hp, Math.max(0, Math.round(v)));
      para.hp -= real; para.recebido += real;
      if (de) { de.dano += real; if (idx != null) de.feito[idx] += real; }
      if (para.hp <= 0) { para.hp = 0; para.caiu = t; vivos[para.g]--; if (de && de.g !== para.g) de.abates++; return; }
      if (para.hp <= para.max * 0.5) curar(para);
    }
    // Recover: quando ele ou um aliado cai a metade da vida, cura o mais ferido
    function curar(ferido) {
      for (const c of lados[ferido.g]) {
        if (c.hp <= 0 || c.p?.id !== 'recover' || !c.cura || (c !== ferido && !apoio(ferido))) continue;
        const quem = lados[ferido.g].filter((o) => vivo(o) && apoio(o)).sort((a, b) => a.hp / a.max - b.hp / b.max)[0];
        if (!quem) continue;
        c.cura = false; quem.hp = Math.min(quem.max, quem.hp + quem.max * c.p.cura);
      }
    }
    const maisPerto = (u, manter) => {
      const l = lados[1 - u.g]; let m = 99, n = 0, tem = false, um = null;
      for (let i = 0; i < l.length; i++) { const o = l[i]; if (o.hp <= 0) continue; const dx = Math.abs(u.x - o.x), dy = Math.abs(u.y - o.y), d = dx > dy ? dx : dy; if (d < m) { m = d; n = 1; um = o; tem = o === u.alvo; } else if (d === m) { n++; if (o === u.alvo) tem = true; } }
      if (n < 2) return um;
      if (manter && tem) return u.alvo;
      let k = Math.floor(sorte() * n);
      for (let i = 0; i < l.length; i++) { const o = l[i]; if (o.hp > 0 && dist(u.x, u.y, o.x, o.y) === m && k-- === 0) return o; }
    };
    const aoAlcance = (u) => { const l = lados[1 - u.g], a = u.u.alc; for (let i = 0; i < l.length; i++) { const o = l[i]; if (o.hp > 0 && Math.abs(u.x - o.x) <= a && Math.abs(u.y - o.y) <= a) return true; } return false; };
    const defesaDe = (o) => o.defesa * (o.quebra > t ? 0.8 : 1);

    function passiva(u, alvo) {
      const p = u.p; if (!p || !alvo) return;
      if (p.id === 'dig') { u.dig = true; return; }
      if (p.id === 'charm') { let l = null, m = -1; for (const o of inimigos(u)) { const d = dist(u.x, u.y, o.x, o.y); if (d > m) { m = d; l = o; } } alvo = l; }
      if (!alvo || alvo.hp <= 0) return;
      if (p.id === 'burn' || p.id === 'poison' || p.id === 'leech_seed') { alvo.dots = alvo.dots.filter((d) => d.id !== p.id); alvo.dots.push({ id: p.id, de: u, prox: t + 1000, fim: t + p.durMs, v: p.porSeg * alvo.max, curado: 0 }); }
      else if (p.id === 'freeze') { alvo.gelo = t + p.durMs; parar(alvo, p.durMs); }
      else if (p.id === 'fear') { alvo.medo = t + p.durMs; parar(alvo, p.durMs); }
      else if (p.id === 'paralyze') { alvo.para = t + p.durMs; atrasar(alvo, p.atrasoMs); }
      else if (p.id === 'confusion') alvo.conf = u;
      else if (p.id === 'rock_smash') alvo.quebra = t + p.durMs;
      else if (p.id === 'assurance') tirar(u, alvo, p.dano * alvo.max + p.faltando * (alvo.max - alvo.hp));
      else if (p.id === 'whirlwind') { const s = alvo.g ? -1 : 1; while (LIVRE.has(chave(alvo.x, alvo.y + s)) && !ocupada(alvo.x, alvo.y + s)) alvo.y += s; tirar(u, alvo, p.dano * alvo.max); }
      else if (p.id === 'charm') {
        const c = CASAS.map(([x, y]) => (alvo.g ? [29 - x, 25 - y] : [x, y])).filter(([x, y]) => !ocupada(x, y)).sort((a, b) => (alvo.g ? b[1] - a[1] : a[1] - b[1]) || Math.abs(a[0] - alvo.x) - Math.abs(b[0] - alvo.x))[0];
        if (c) { alvo.x = c[0]; alvo.y = c[1]; }
        tirar(u, alvo, p.dano * alvo.max);
      }
    }
    function atrasar(o, ms) { for (let i = 0; i < o.livre.length; i++) if (o.livre[i] > t) o.livre[i] += ms; }
    function parar(o, ms) { atrasar(o, ms); if (o.inv > t) o.inv += ms; }

    function golpear(u, alvo, idx) {
      const inv = idx === u.u.golpes.length, k = inv ? null : u.u.golpes[idx], rnd = 0.85 + sorte() * 0.15;
      if (u.para > t && sorte() < 0.25) return;
      let quem = alvo, base = u.porAlvo[alvo.i].dano[idx];
      const conf = u.conf && !inv && !k.z && k.pw <= 600 ? u.conf : null;
      if (conf) {
        u.conf = null;
        quem = lados[u.g].filter((o) => o !== u && vivo(o)).sort((a, b) => dist(u.x, u.y, a.x, a.y) - dist(u.x, u.y, b.x, b.y))[0] || u;
        const s = k.cat === 'SPECIAL';
        base = (((2 * u.u.nv) / 5 + 2) * k.pw * (s ? u.u.spAtk : u.u.atk) / Math.max(1, s ? quem.u.spDef : quem.u.def) / 50 + 2) * (u.u.tipos.includes(k.t) ? 1.5 : 1) * motor.efeito(k.t, quem.u.tipos);
      }
      if (quem.dig && !inv && !k.z && k.pw === 600) { quem.dig = false; return; }
      const bater = (o, b) => {
        const v = b * rnd * u.mult * (o.g !== u.g ? o.menos : 1) / defesaDe(o) * (o.gelo > t && !(k && k.z) ? 1.2 : 1), antes = o.hp;
        tirar(conf || u, o, v, conf ? null : idx);
        if (o.p?.id === 'rocky_helmet' && o.g !== u.g) tirar(o, u, Math.min(v, antes) * o.p.devolve);
      };
      bater(quem, base);
      if (k && k.area && !conf) { const o = inimigos(u).filter((z) => z !== quem && dist(z.x, z.y, quem.x, quem.y) <= 1).slice(0, k.area - 1); for (const z of o) bater(z, u.porAlvo[z.i].dano[idx]); }
    }

    // reforços do começo
    for (const u of todos) {
      const p = u.p, time = lados[u.g]; if (!p) continue;
      if (p.id === 'swarm') u.mult *= 1 + Math.min(p.teto, p.dano + p.porInseto * time.filter((o) => o !== u && o.u.tipos.includes('BUG')).length);
      else if (p.id === 'rain_dance') { for (const o of time) if (!o.chuva && (o === u || apoio(o))) { o.chuva = true; o.mult *= 1 + p.dano; } }
      else if (p.id === 'iron_defense') u.defesa *= 1 + p.defesa;
      else if (p.id === 'intimidate') { if (time.filter((o) => o.u.tipos.includes('DRAGON')).length === 1) for (const o of time) o.menos = 0.9; }
    }
    t = PASSO;
    for (const u of todos) if (u.p && u.p.gatilho === 'ciclo') passiva(u, maisPerto(u));

    for (t = ANDAR; t <= LIMITE && vivos[0] && vivos[1]; t += PASSO) {
      for (let q = 0; q < todos.length; q++) {
        const u = todos[q]; if (!u.dots.length) continue;
        for (const d of u.dots) if (u.hp > 0 && d.prox <= t) { d.prox += 1000; const antes = u.hp; tirar(d.de, u, d.v); if (d.id === 'leech_seed' && d.de.hp > 0) { const c = Math.min(antes - u.hp, d.de.max * 0.15 - d.curado); if (c > 0) { d.curado += c; d.de.hp = Math.min(d.de.max, d.de.hp + c); } } }
        u.dots = u.dots.filter((d) => d.prox <= d.fim);
      }
      if (!vivos[0] || !vivos[1]) break;
      // cada um na sua vez: ou ataca, ou anda
      for (let q = 0; q < todos.length; q++) {
        const u = todos[q];
        if (u.hp <= 0 || u.gelo > t || !vivos[1 - u.g]) continue;
        if (u.medo > t) {
          const s = u.g ? -1 : 1;
          if (t >= u.andar && LIVRE.has(chave(u.x, u.y + s)) && !ocupada(u.x, u.y + s)) { u.y += s; u.andar = t + ANDAR; }
          continue;
        }
        // ainda recarregando, e sem poder andar ou já ao alcance de alguém: nada a fazer neste passo
        if (t < u.agir && (t < u.andar || aoAlcance(u))) continue;
        const o = maisPerto(u, true);
        if (dist(u.x, u.y, o.x, o.y) > u.u.alc) {
          if (t < u.andar) continue;
          cheias.clear(); for (const z of todos) if (z.hp > 0 && z !== u) cheias.add(chave(z.x, z.y));
          const c = proximoPasso(u, u.u.alc, o, cheias);
          if (c) { u.x = c[0]; u.y = c[1]; u.andar = t + ANDAR; }
          continue;
        }
        if (t < u.agir) continue;
        u.alvo = o;
        const ordem = u.porAlvo[o.i].ordem; let idx = null; for (let i = 0; i < ordem.length; i++) if (u.livre[ordem[i]] <= t) { idx = ordem[i]; break; }
        if (idx == null) { if (u.inv > t) continue; idx = u.u.golpes.length; u.inv = t + ritmoInvestida(u.u.iv, u.chuva); }
        else u.livre[idx] = t + u.u.golpes[idx].cd * u.u.desconto * (u.chuva ? 0.9 : 1) * (u.para > t ? 1.3 : 1);
        u.agir = t + ritmo(u.u.iv);
        golpear(u, o, idx);
        if (idx < u.u.golpes.length && !u.u.golpes[idx].z) {
          u.usados.add(idx);
          if (u.usados.size >= u.ciclo) { u.usados.clear(); u.cura = true; if (u.p && u.p.gatilho === 'ciclo' && u.hp > 0) passiva(u, o.hp > 0 ? o : maisPerto(u)); }
        }
      }
    }
    const vida = (l) => l.reduce((s, u) => s + u.hp, 0) / l.reduce((s, u) => s + u.max, 0);
    const venceu = !vivos[1] ? true : !vivos[0] ? false : vida(A) >= vida(B);
    return { venceu, t, a: A, b: B };
  }

  const motor = {
    PASSO, LIMITE, CASAS, nivelPvp, preparar, proximoPasso, chave, lutar, efeito: null,
    // muitas lutas iguais, mudando só a sorte
    simular(a, b, n, { efeito, passivas }, sorte = Math.random) {
      motor.efeito = efeito;
      const pa = preparar(a, b, efeito, passivas), pb = preparar(b, a, efeito, passivas), zero = (l) => l.map(() => ({ dano: 0, recebido: 0, abates: 0, caiu: 0, quando: 0 }));
      const r = { n, vitorias: 0, tempo: 0, a: zero(a), b: zero(b) };
      for (let i = 0; i < n; i++) {
        const l = lutar(pa, pb, sorte);
        if (l.venceu) r.vitorias++; r.tempo += l.t;
        for (const k of ['a', 'b']) l[k].forEach((u, j) => { const s = r[k][j]; s.dano += u.dano; s.recebido += u.recebido; s.abates += u.abates; if (u.caiu != null) { s.caiu++; s.quando += u.caiu; } });
      }
      r.tempo /= n; r.chance = r.vitorias / n;
      for (const k of ['a', 'b']) for (const s of r[k]) { s.dano /= n; s.recebido /= n; s.abates /= n; s.quando = s.caiu ? s.quando / s.caiu : null; s.caiu /= n; }
      return r;
    },
  };
  // Muitas formações contra os mesmos adversários: prepara cada par de times uma vez e só troca as casas.
  // times: meus times; advs: [{ l: time, casas: [formações possíveis dele] }]. A semente fixa faz a resposta se repetir.
  motor.grupo = ({ times, advs }, { efeito, passivas }) => {
    const pronto = new Map(), por = (pre, casas) => pre.map((p, i) => ({ ...p, u: { ...p.u, casa: casas[i] } }));
    const par = (t, k) => { const c = t * 1000 + k; let v = pronto.get(c); if (!v) { const b = preparar(advs[k].l, times[t], efeito, passivas); pronto.set(c, v = [preparar(times[t], advs[k].l, efeito, passivas), advs[k].casas.map((x) => por(b, x))]); } return v; };
    return (fs, quais, vars, n) => {
      motor.efeito = efeito;
      return fs.map(({ t = 0, casas }) => quais.map((k) => {
        const [a, bs] = par(t, k), pa = por(a, casas); let s = (k + 1) * 7919, ok = 0;
        const sorte = () => { s = (s + 0x6D2B79F5) | 0; let x = Math.imul(s ^ (s >>> 15), 1 | s); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
        for (const v of vars) for (let i = 0; i < n; i++) if (lutar(pa, bs[v % bs.length], sorte).venceu) ok++;
        return ok / (vars.length * n);
      }));
    };
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = motor; else raiz.PvpMotor = motor;
})(typeof self !== 'undefined' ? self : globalThis);
