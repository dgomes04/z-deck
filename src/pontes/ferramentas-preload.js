// Ponte das ferramentas (Simulador, Calculadora de poder, Precificador e Comparar) com o app: os Pokémon das suas contas e o anúncio
// que veio do botão "Avaliar" do Mercado. Daqui só sai o texto da ficha,
// no mesmo formato do "Copiar p/ ChatGPT" do jogo.
const { ipcRenderer, contextBridge } = require('electron');

const ORDEM = [['hp', 'HP'], ['atk', 'ATK'], ['def', 'DEF'], ['spAtk', 'SP.ATK'], ['spDef', 'SP.DEF'], ['speed', 'SPD']];
function fichaTexto(p) {
  return [`- Espécie: ${p.especie} (#${p.speciesId})`, `- Nível: ${p.level}`, `- Potência: P${p.potencia}`, `- Qualidade: ${p.quality}`,
    p.nota != null ? `- Nota da Calculadora: ${p.nota} de 10` : null, `- Shiny: ${p.shiny ? 'sim' : 'não'}`,
    p.tmElemental ? `- Z-Move: Z-Move ${p.tmElemental}${p.zmoveInicial ? ' (TM do Inicial)' : ''}` : null, p.tmElemental ? `- Categoria: ${p.tmFisico ? 'Físico' : 'Especial'}` : null, `- TM AoE: ${p.tmAoe ? 'sim' : 'não'}`, '',
    '| Stat | Base da espécie | IV (1–32) | Refino |', '| --- | --- | --- | --- |',
    ...ORDEM.map(([k, r]) => `| ${r} | 0 | ${p.ivs?.[k] ?? ''} | ${p.refino?.[k] ? '+' + p.refino[k] : '0'} |`)].filter(x => x != null).join('\n');
}
// Os Pokémon das contas abertas, cada um com o texto da ficha, que as páginas já sabem ler.
contextBridge.exposeInMainWorld('ZDeckContas', {
  listar: async () => {
    const contas = await ipcRenderer.invoke('ferramentas:pokemons').catch(() => []);
    return (contas || []).map(c => ({ id: c.id, nome: c.nome, pokemons: (c.pokemons || []).map(p => ({ id: p.id, ativo: !!p.ativo, ficha: fichaTexto(p) })) }));
  },
});

// Simulador de PvP: regras do jogo, Pokémon das contas e os pedidos que ele faz pela conexão da conta
contextBridge.exposeInMainWorld('ZDeckPvp', {
  regras: () => ipcRenderer.invoke('pvp:regras').catch(() => null),
  contas: () => ipcRenderer.invoke('ferramentas:pokemons').catch(() => []),
  partidas: () => ipcRenderer.invoke('pvp:partidas').catch(() => []),
  pedir: (id, qual, arg) => ipcRenderer.invoke('pvp:pedir', String(id), String(qual), arg).catch(() => ({ error: 'não deu para ler agora' })),
});

// Precificador: os Pokémon das contas, as vendas e os anúncios parecidos. Só leitura
let aoAnuncio = null;
ipcRenderer.on('ferramentas:anuncio', (_e, a) => aoAnuncio?.(a));
contextBridge.exposeInMainWorld('ZDeckPrecos', {
  contas: () => ipcRenderer.invoke('ferramentas:pokemons').catch(() => []),
  vendas: (id, especie, shiny, denovo) => ipcRenderer.invoke('precos:vendas', String(id), Number(especie), !!shiny, !!denovo).catch(() => ({ error: 'não deu para ler agora' })),
  anuncios: (id, pk) => ipcRenderer.invoke('precos:anuncios', String(id), pk).catch(() => ({ error: 'não deu para ler agora' })),
  especie: (f) => ipcRenderer.invoke('ferramentas:ficha', f).catch(() => null),
  pendente: () => ipcRenderer.invoke('ferramentas:pendente').catch(() => null), // o anúncio do botão "Avaliar" do Mercado
  aoAnuncio: (f) => { aoAnuncio = f; },
});
