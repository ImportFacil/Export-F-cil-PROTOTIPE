// KPIs da própria conta: alcance, engajamento, crescimento, melhor formato/dia/hora e ranking de posts.
// Janelas: "30 dias" = últimos 30 dias contra os 30 anteriores; formato/dia/hora/ranking usam todo o histórico (90 dias).
import { isoLocal } from '../util.mjs';

const soma = (lista, f) => lista.reduce((t, x) => t + f(x), 0);
const media = (lista, f) => (lista.length ? soma(lista, f) / lista.length : 0);
const pct = (x) => Math.round(x * 1000) / 10;
export const engajamentoPost = (p) => p.curtidas + p.comentarios + p.salvos + p.compartilhamentos;
export const taxaEngajamento = (p) => (p.alcance ? engajamentoPost(p) / p.alcance : 0);
// Posts sem alcance (insights indisponíveis) não entram em médias nem no ranking, para não puxar a taxa para baixo.
const comAlcance = (posts) => posts.filter((p) => p.alcance > 0);

function agrupar(lista, chave) {
  const g = {};
  for (const x of lista) (g[chave(x)] ??= []).push(x);
  return g;
}

function melhor(grupos, f, minimo = 2) {
  return Object.entries(grupos)
    .map(([k, v]) => ({ chave: k, valor: f(v), n: v.length }))
    .filter((x) => x.n >= minimo)
    .sort((a, b) => b.valor - a.valor);
}

export const FAIXAS = ['06-09', '10-13', '14-17', '18-21', '22-05'];
export const faixaHora = (h) => (h >= 6 && h <= 21 ? FAIXAS[Math.floor((h - 6) / 4)] : '22-05');

export function calcularKpis(dados, conta, { hoje = new Date(), limiares = {} } = {}) {
  const { diario } = dados;
  const posts = dados.posts;
  const corte = (dias) => { const d = new Date(hoje); d.setDate(d.getDate() - dias); return isoLocal(d); };
  const diaDe = (p) => p.data.slice(0, 10);
  const ult30 = diario.filter((d) => d.data >= corte(30));
  const ant30 = diario.filter((d) => d.data >= corte(60) && d.data < corte(30));
  const posts30 = posts.filter((p) => diaDe(p) >= corte(30));
  const postsAnt = posts.filter((p) => diaDe(p) >= corte(60) && diaDe(p) < corte(30));

  const variacao = (a, b) => (b ? Math.round(((a - b) / b) * 1000) / 10 : null);
  const alcance30 = soma(ult30, (d) => d.alcance);
  const alcanceAnt = soma(ant30, (d) => d.alcance);
  // Base do crescimento: o saldo do dia anterior ao início da janela, para contar 30 dias cheios.
  const idx30 = diario.indexOf(ult30[0]), idxAnt = diario.indexOf(ant30[0]);
  const segBase = (idx30 > 0 ? diario[idx30 - 1] : ult30[0])?.seguidores ?? 0, segFim = ult30.at(-1)?.seguidores ?? 0;
  const segAntBase = (idxAnt > 0 ? diario[idxAnt - 1] : ant30[0])?.seguidores ?? 0, segAntFim = ant30.at(-1)?.seguidores ?? 0;
  const er30 = media(comAlcance(posts30), taxaEngajamento), erAnt = media(comAlcance(postsAnt), taxaEngajamento);
  const impr30 = soma(ult30, (d) => d.impressoes), imprAnt = soma(ant30, (d) => d.impressoes);
  const vis30 = soma(ult30, (d) => d.visitasPerfil), visAnt = soma(ant30, (d) => d.visitasPerfil);

  const m = conta.metas;
  const resumo = {
    seguidores: { valor: segFim, variacaoPct: variacao(segFim, segBase), anterior: segBase, nota: 'crescimento dentro dos 30 dias' },
    novosSeguidores: { valor: segFim - segBase, anterior: segAntFim - segAntBase, meta: m.seguidoresMes },
    alcance: { valor: alcance30, anterior: alcanceAnt, variacaoPct: variacao(alcance30, alcanceAnt), meta: m.alcanceMes },
    impressoes: { valor: impr30, anterior: imprAnt, variacaoPct: variacao(impr30, imprAnt) },
    // Taxa sobre alcance (curtidas + comentários + salvos + compartilhamentos ÷ alcance), média simples dos posts com insights.
    engajamentoPct: { valor: pct(er30), anterior: pct(erAnt), variacaoPct: variacao(er30, erAnt), variacaoPp: Math.round((er30 - erAnt) * 1000) / 10, meta: m.engajamentoPct },
    visitasPerfil: { valor: vis30, anterior: visAnt, variacaoPct: variacao(vis30, visAnt) },
    cliquesSite: { valor: soma(ult30, (d) => d.cliquesSite), anterior: soma(ant30, (d) => d.cliquesSite) },
    salvos: { valor: soma(posts30, (p) => p.salvos), anterior: soma(postsAnt, (p) => p.salvos) },
    compartilhamentos: { valor: soma(posts30, (p) => p.compartilhamentos), anterior: soma(postsAnt, (p) => p.compartilhamentos) },
    postsPublicados: { valor: posts30.length, anterior: postsAnt.length, metaSemana: m.postsSemana, meta: Math.round(m.postsSemana * 30 / 7) },
    semInsights: posts.length - comAlcance(posts).length,
  };

  const validos = comAlcance(posts);
  // Formato: por taxa de engajamento. Dia e hora: por alcance médio (critério declarado no painel e no relatório).
  const porFormato = melhor(agrupar(validos, (p) => p.formato), (v) => media(v, taxaEngajamento))
    .map((x) => ({ ...x, alcanceMedio: Math.round(media(validos.filter((p) => p.formato === x.chave), (p) => p.alcance)), valor: pct(x.valor), criterio: 'taxa de engajamento' }));
  const porDia = Object.entries(agrupar(validos, (p) => p.diaSemana))
    .map(([k, v]) => ({ chave: k, valor: Math.round(media(v, (p) => p.alcance)), n: v.length, criterio: 'alcance médio' }))
    .sort((a, b) => b.valor - a.valor); // todos os dias, mesmo com um só post: o painel mostra e o planejamento pondera pelo n
  const porHora = melhor(agrupar(validos, (p) => p.hora), (v) => media(v, (p) => p.alcance), 3).map((x) => ({ ...x, valor: Math.round(x.valor), criterio: 'alcance médio' }));

  // Mapa dia × faixa de hora, para o painel.
  const mapa = {};
  for (const p of validos) {
    const k = `${p.diaSemana}|${faixaHora(p.hora)}`;
    mapa[k] ??= { dia: p.diaSemana, faixa: faixaHora(p.hora), total: 0, n: 0 };
    mapa[k].total += p.alcance; mapa[k].n++;
  }
  const mapaDiaHora = Object.values(mapa).map((c) => ({ ...c, media: Math.round(c.total / c.n) }));

  const mediaConta = media(validos, taxaEngajamento);
  const ranking = [...validos].sort((a, b) => taxaEngajamento(b) - taxaEngajamento(a)).map((p, i, todos) => ({
    ...p, posicao: i + 1, engajamento: engajamentoPost(p), taxaPct: pct(taxaEngajamento(p)),
    motivo: motivo(p, i < todos.length / 2, porFormato, porHora, validos, mediaConta),
  }));

  const limiteQueda = limiares.quedaAlcanceAlertaPct ?? -20;
  const alertas = [];
  if (resumo.alcance.variacaoPct !== null && resumo.alcance.variacaoPct <= limiteQueda) alertas.push({ nivel: 'serio', texto: `Alcance caiu ${fmtPct(Math.abs(resumo.alcance.variacaoPct))} em relação aos 30 dias anteriores.` });
  if (resumo.engajamentoPct.variacaoPct !== null && resumo.engajamentoPct.variacaoPct <= limiteQueda / 2) alertas.push({ nivel: 'atencao', texto: `Engajamento caiu de ${fmtPct(resumo.engajamentoPct.anterior)} para ${fmtPct(resumo.engajamentoPct.valor)} (${fmtPct(Math.abs(resumo.engajamentoPct.variacaoPct))} a menos).` });
  if (resumo.engajamentoPct.valor < m.engajamentoPct) alertas.push({ nivel: 'atencao', texto: `Engajamento de ${fmtPct(resumo.engajamentoPct.valor)} abaixo da meta de ${fmtPct(m.engajamentoPct)}.` });
  if (posts30.length < resumo.postsPublicados.meta) alertas.push({ nivel: 'atencao', texto: `${posts30.length} posts em 30 dias; a meta é ${resumo.postsPublicados.meta} (${m.postsSemana}/semana).` });
  if (resumo.novosSeguidores.valor < m.seguidoresMes) alertas.push({ nivel: 'atencao', texto: `+${resumo.novosSeguidores.valor} seguidores em 30 dias; meta de +${m.seguidoresMes}.` });
  if (resumo.semInsights) alertas.push({ nivel: 'atencao', texto: `${resumo.semInsights} post(s) sem métricas de alcance ficaram fora das médias.` });

  const vitorias = [];
  if (porFormato[0]) vitorias.push(`${nomeFormato(porFormato[0].chave)} é o formato que mais engaja (${fmtPct(porFormato[0].valor)}).`);
  if (resumo.alcance.variacaoPct > 0) vitorias.push(`Alcance subiu ${fmtPct(resumo.alcance.variacaoPct)} em relação aos 30 dias anteriores.`);
  if (ranking[0]) vitorias.push(`Melhor post dos últimos 90 dias: "${ranking[0].tema}", com ${fmtPct(ranking[0].taxaPct)} de engajamento.`);
  if (resumo.novosSeguidores.valor > resumo.novosSeguidores.anterior) vitorias.push(`Ganho de seguidores acelerou: +${resumo.novosSeguidores.valor} contra +${resumo.novosSeguidores.anterior} nos 30 dias anteriores.`);
  if (resumo.engajamentoPct.variacaoPct > 0) vitorias.push(`Engajamento subiu de ${fmtPct(resumo.engajamentoPct.anterior)} para ${fmtPct(resumo.engajamentoPct.valor)}.`);

  return { resumo, porFormato, porDia, porHora, mapaDiaHora, ranking, alertas, vitorias: vitorias.slice(0, 3), serieDiaria: diario };
}

export const nomeFormato = (f) => ({ reels: 'Reels', carrossel: 'Carrossel', foto: 'Foto', stories: 'Stories' })[f] ?? f;
const fmtPct = (n) => `${Number(n).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;

function motivo(p, metadeDeCima, porFormato, porHora, todos, mediaConta) {
  const taxa = taxaEngajamento(p);
  const mediaFormato = media(todos.filter((x) => x.formato === p.formato), taxaEngajamento);
  const pontos = [];
  if (porFormato[0]?.chave === p.formato) pontos.push(`formato forte (${nomeFormato(p.formato)})`);
  if (porHora.slice(0, 3).some((h) => Number(h.chave) === p.hora)) pontos.push(`horário bom (${p.hora}h)`);
  if (p.salvos > media(todos, (x) => x.salvos) * 1.5) pontos.push('muitos salvamentos');
  if (p.compartilhamentos > media(todos, (x) => x.compartilhamentos) * 1.5) pontos.push('muito compartilhado');
  if (metadeDeCima) return pontos.length ? pontos.join(', ') : taxa >= mediaConta ? 'acima da média da conta' : 'na média da conta';
  // Metade de baixo: o motivo explica o que faltou, mesmo quando o formato ou o horário eram bons.
  const abaixo = taxa < mediaFormato ? `abaixo da média de ${nomeFormato(p.formato).toLowerCase()} (${fmtPct(pct(mediaFormato))})` : 'abaixo da média da conta';
  return pontos.length ? `${abaixo} apesar de ${pontos.join(' e ')}` : abaixo;
}
