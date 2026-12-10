// Concorrência: só dados públicos (curtidas, comentários, seguidores, frequência). Alcance de terceiros não existe na API.
// Régua comum a todos: engajamento público = (curtidas + comentários) ÷ seguidores, média por post.
import { nomeFormato } from './kpis.mjs';

const mediana = (xs) => { const s = [...xs].sort((a, b) => a - b); const n = s.length; return !n ? 0 : n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };
const media = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const pct = (x) => Math.round(x * 1000) / 10;
const fmtPct = (n) => `${Number(n).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;

export function analisarConcorrentes(dados, conta, limiares, { diasHistorico = 90 } = {}) {
  const engaj = (p) => p.curtidas + p.comentarios;
  const proprios = dados.posts.map((p) => (p.curtidas + p.comentarios) / (dados.perfil.seguidores || 1));
  const erProprio = pct(media(proprios));

  const todos = (dados.concorrentes ?? []).map((c) => {
    const taxas = c.posts.map((p) => engaj(p) / (c.seguidores || 1));
    const med = mediana(c.posts.map(engaj));
    const porFormato = {};
    for (const p of c.posts) { porFormato[p.formato] ??= []; porFormato[p.formato].push(engaj(p) / (c.seguidores || 1)); }
    const formatoTop = Object.entries(porFormato).map(([f, v]) => [f, media(v), v.length]).sort((a, b) => b[1] - a[1])[0];
    const destaques = c.posts
      .filter((p) => med && engaj(p) >= med * limiares.outlierVezesMediana)
      .map((p) => ({ ...p, vezesMediana: Math.round((engaj(p) / med) * 10) / 10 }))
      .sort((a, b) => b.vezesMediana - a.vezesMediana);
    return {
      handle: c.handle, nome: c.nome, cidade: c.cidade, uf: c.uf, seguidores: c.seguidores, erro: c.erro,
      semDados: Boolean(c.erro) || !c.posts.length,
      postsSemana: Math.round((c.posts.length / diasHistorico) * 7 * 10) / 10,
      engajamentoPct: pct(media(taxas)),
      engajamentoMedioPost: Math.round(media(c.posts.map(engaj))),
      formatoTop: formatoTop ? { formato: formatoTop[0], nome: nomeFormato(formatoTop[0]), engajamentoPct: pct(formatoTop[1]), n: formatoTop[2] } : null,
      mixFormatos: Object.fromEntries(Object.entries(porFormato).map(([f, v]) => [f, v.length])),
      destaques: destaques.slice(0, 3),
      temasDestaque: [...new Set(destaques.map((p) => p.tema))].slice(0, 3),
    };
  }).sort((a, b) => b.engajamentoPct - a.engajamentoPct);
  // Quem falhou na coleta (perfil privado, não profissional, erro da API) fica fora da média e da posição.
  const lista = todos.filter((c) => !c.semDados);
  const semDados = todos.filter((c) => c.semDados);

  // Alertas ordenados pelo tamanho do estouro, não pela posição do concorrente.
  const alertas = lista.flatMap((c) => c.destaques.slice(0, 1).map((p) => ({
    nivel: 'info', concorrente: c.handle, vezesMediana: p.vezesMediana,
    texto: `@${c.handle}: ${nomeFormato(p.formato).toLowerCase()} "${p.tema}" teve ${String(p.vezesMediana).replace('.', ',')}× o engajamento habitual da conta.`,
    url: p.url,
  }))).sort((a, b) => b.vezesMediana - a.vezesMediana);

  const mediaSetor = pct(media(lista.map((c) => c.engajamentoPct / 100)));
  const posicao = 1 + lista.filter((c) => c.engajamentoPct > erProprio).length;
  const mixSetor = {};
  for (const c of lista) for (const [f, n] of Object.entries(c.mixFormatos)) mixSetor[f] = (mixSetor[f] ?? 0) + n;
  const totalMix = Object.values(mixSetor).reduce((a, b) => a + b, 0) || 1;

  return {
    propria: { handle: conta.handle, engajamentoPct: erProprio, postsSemana: Math.round((dados.posts.length / diasHistorico) * 7 * 10) / 10, seguidores: dados.perfil.seguidores },
    mediaSetor, posicao, total: lista.length + 1,
    mixSetorPct: Object.fromEntries(Object.entries(mixSetor).map(([f, n]) => [f, Math.round((n / totalMix) * 100)])),
    lista, semDados, alertas,
    licoes: licoes(lista, erProprio, mediaSetor),
  };
}

function licoes(lista, erProprio, mediaSetor) {
  const l = [];
  const top = lista[0];
  if (top?.formatoTop) l.push(`O concorrente mais engajado (@${top.handle}) aposta em ${top.formatoTop.nome.toLowerCase()} (${fmtPct(top.formatoTop.engajamentoPct)} por post).`);
  const temas = [...new Set(lista.flatMap((c) => c.temasDestaque))].slice(0, 3);
  if (temas.length) l.push(`Temas que mais estouraram no setor: ${temas.map((t) => `"${t}"`).join(', ')}.`);
  if (lista.length) l.push(erProprio >= mediaSetor ? `Seu engajamento público (${fmtPct(erProprio)}) está acima da média do grupo (${fmtPct(mediaSetor)}).` : `Seu engajamento público (${fmtPct(erProprio)}) está abaixo da média do grupo (${fmtPct(mediaSetor)}): priorize os formatos e temas acima.`);
  return l;
}
