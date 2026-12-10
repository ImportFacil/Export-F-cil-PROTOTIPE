// KPIs da própria conta: alcance, engajamento, crescimento, melhor formato/dia/hora e ranking de posts.

const soma = (lista, f) => lista.reduce((t, x) => t + f(x), 0);
const media = (lista, f) => (lista.length ? soma(lista, f) / lista.length : 0);
const pct = (x) => Math.round(x * 1000) / 10;
export const engajamentoPost = (p) => p.curtidas + p.comentarios + p.salvos + p.compartilhamentos;
export const taxaEngajamento = (p) => (p.alcance ? engajamentoPost(p) / p.alcance : 0);

function agrupar(lista, chave) {
  const g = {};
  for (const x of lista) (g[chave(x)] ??= []).push(x);
  return g;
}

function melhor(grupos, f) {
  return Object.entries(grupos)
    .map(([k, v]) => ({ chave: k, valor: f(v), n: v.length }))
    .filter((x) => x.n >= 2)
    .sort((a, b) => b.valor - a.valor);
}

export function calcularKpis(dados, conta, { hoje = new Date() } = {}) {
  const { diario, posts } = dados;
  const corte = (dias) => { const d = new Date(hoje); d.setDate(d.getDate() - dias); return d.toISOString(); };
  const ult30 = diario.filter((d) => d.data >= corte(30).slice(0, 10));
  const ant30 = diario.filter((d) => d.data >= corte(60).slice(0, 10) && d.data < corte(30).slice(0, 10));
  const posts30 = posts.filter((p) => p.data >= corte(30));
  const postsAnt = posts.filter((p) => p.data >= corte(60) && p.data < corte(30));

  const variacao = (a, b) => (b ? Math.round(((a - b) / b) * 1000) / 10 : null);
  const alcance30 = soma(ult30, (d) => d.alcance);
  const alcanceAnt = soma(ant30, (d) => d.alcance);
  const segInicio = ult30[0]?.seguidores ?? 0, segFim = ult30.at(-1)?.seguidores ?? 0;
  const segAntInicio = ant30[0]?.seguidores ?? 0, segAntFim = ant30.at(-1)?.seguidores ?? 0;
  const er30 = media(posts30, taxaEngajamento), erAnt = media(postsAnt, taxaEngajamento);

  const m = conta.metas;
  const resumo = {
    seguidores: { valor: segFim, variacaoPct: variacao(segFim, segInicio) },
    novosSeguidores: { valor: segFim - segInicio, anterior: segAntFim - segAntInicio, meta: m.seguidoresMes },
    alcance: { valor: alcance30, variacaoPct: variacao(alcance30, alcanceAnt), meta: m.alcanceMes },
    impressoes: { valor: soma(ult30, (d) => d.impressoes), variacaoPct: variacao(soma(ult30, (d) => d.impressoes), soma(ant30, (d) => d.impressoes)) },
    engajamentoPct: { valor: pct(er30), variacaoPct: variacao(er30, erAnt), meta: m.engajamentoPct },
    visitasPerfil: { valor: soma(ult30, (d) => d.visitasPerfil), variacaoPct: variacao(soma(ult30, (d) => d.visitasPerfil), soma(ant30, (d) => d.visitasPerfil)) },
    cliquesSite: { valor: soma(ult30, (d) => d.cliquesSite) },
    salvos: { valor: soma(posts30, (p) => p.salvos) },
    compartilhamentos: { valor: soma(posts30, (p) => p.compartilhamentos) },
    postsPublicados: { valor: posts30.length, metaSemana: m.postsSemana, meta: Math.round(m.postsSemana * 30 / 7) },
  };

  const porFormato = melhor(agrupar(posts, (p) => p.formato), (v) => media(v, taxaEngajamento))
    .map((x) => ({ ...x, alcanceMedio: Math.round(media(posts.filter((p) => p.formato === x.chave), (p) => p.alcance)), valor: pct(x.valor) }));
  const porDia = Object.entries(agrupar(posts, (p) => p.diaSemana))
    .map(([k, v]) => ({ chave: k, valor: Math.round(media(v, (p) => p.alcance)), n: v.length }))
    .sort((a, b) => b.valor - a.valor); // todos os dias, mesmo com um só post: o painel mostra e o planejamento pondera pelo n
  const porHora = melhor(agrupar(posts, (p) => p.hora), (v) => media(v, (p) => p.alcance)).map((x) => ({ ...x, valor: Math.round(x.valor) }));

  // Mapa dia × faixa de hora, para o painel.
  const faixas = ['06-09', '10-13', '14-17', '18-21'];
  const faixa = (h) => faixas[Math.min(3, Math.max(0, Math.floor((h - 6) / 4)))];
  const mapa = {};
  for (const p of posts) {
    const k = `${p.diaSemana}|${faixa(p.hora)}`;
    mapa[k] ??= { dia: p.diaSemana, faixa: faixa(p.hora), total: 0, n: 0 };
    mapa[k].total += p.alcance; mapa[k].n++;
  }
  const mapaDiaHora = Object.values(mapa).map((c) => ({ ...c, media: Math.round(c.total / c.n) }));

  const ranking = [...posts].sort((a, b) => taxaEngajamento(b) - taxaEngajamento(a)).map((p, i) => ({
    ...p, posicao: i + 1, engajamento: engajamentoPost(p), taxaPct: pct(taxaEngajamento(p)),
    motivo: motivo(p, porFormato, porHora, posts),
  }));

  const alertas = [];
  if (resumo.alcance.variacaoPct !== null && resumo.alcance.variacaoPct <= -20) alertas.push({ nivel: 'serio', texto: `Alcance caiu ${Math.abs(resumo.alcance.variacaoPct)}% nos últimos 30 dias.` });
  if (resumo.engajamentoPct.valor < m.engajamentoPct) alertas.push({ nivel: 'atencao', texto: `Engajamento de ${resumo.engajamentoPct.valor}% abaixo da meta de ${m.engajamentoPct}%.` });
  if (posts30.length < resumo.postsPublicados.meta) alertas.push({ nivel: 'atencao', texto: `${posts30.length} posts em 30 dias; a meta é ${resumo.postsPublicados.meta} (${m.postsSemana}/semana).` });
  if (resumo.novosSeguidores.valor < m.seguidoresMes) alertas.push({ nivel: 'atencao', texto: `+${resumo.novosSeguidores.valor} seguidores no mês; meta de +${m.seguidoresMes}.` });

  const vitorias = [];
  if (porFormato[0]) vitorias.push(`${nomeFormato(porFormato[0].chave)} é o formato que mais engaja (${porFormato[0].valor}%).`);
  if (resumo.alcance.variacaoPct > 0) vitorias.push(`Alcance subiu ${resumo.alcance.variacaoPct}% em relação aos 30 dias anteriores.`);
  if (ranking[0]) vitorias.push(`Melhor post: "${ranking[0].tema}" com ${ranking[0].taxaPct}% de engajamento.`);
  if (resumo.novosSeguidores.valor > resumo.novosSeguidores.anterior) vitorias.push(`Ganho de seguidores acelerou: +${resumo.novosSeguidores.valor} contra +${resumo.novosSeguidores.anterior} no mês anterior.`);

  return { resumo, porFormato, porDia, porHora, mapaDiaHora, ranking, alertas, vitorias: vitorias.slice(0, 3), serieDiaria: diario };
}

export const nomeFormato = (f) => ({ reels: 'Reels', carrossel: 'Carrossel', foto: 'Foto' })[f] ?? f;

function motivo(p, porFormato, porHora, todos) {
  const partes = [];
  if (porFormato[0]?.chave === p.formato) partes.push(`formato forte (${nomeFormato(p.formato)})`);
  if (porHora.slice(0, 3).some((h) => Number(h.chave) === p.hora)) partes.push(`horário bom (${p.hora}h)`);
  const mediaSalvos = media(todos, (x) => x.salvos);
  if (p.salvos > mediaSalvos * 1.5) partes.push('muitos salvamentos');
  const mediaComp = media(todos, (x) => x.compartilhamentos);
  if (p.compartilhamentos > mediaComp * 1.5) partes.push('muito compartilhado');
  if (!partes.length) partes.push(taxaEngajamento(p) < media(todos, taxaEngajamento) ? 'abaixo da média da conta' : 'na média da conta');
  return partes.join(', ');
}
