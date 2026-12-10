// Planejamento mensal: calendário editorial a partir dos KPIs (melhor formato, dia e hora), pilares e tendências.
// Cada post sai com legenda, hashtags, 3 opções de arte, bloco de aprovação, horário de publicação e evento de agenda.
import { nomeFormato } from './kpis.mjs';
import { opcoesDeArte } from './artes.mjs';

const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab'];
export const FLUXO = ['proposto', 'aprovado', 'arte escolhida', 'agendado', 'publicado'];

export function planejarMes(conta, kpis, tendencias, { mes, ano, artes = {}, fuso = '-03:00' } = {}) {
  const hoje = new Date();
  const alvo = new Date(ano ?? hoje.getFullYear(), mes != null ? mes - 1 : hoje.getMonth() + 1, 1);
  const ultimoDia = new Date(alvo.getFullYear(), alvo.getMonth() + 1, 0).getDate();

  // Mix de formatos: o melhor leva metade, o segundo um terço, o resto para o terceiro. Mínimo de um de cada.
  const ordem = kpis.porFormato.map((f) => f.chave);
  // Dias bons: só os que têm pelo menos 2 posts de histórico, para não planejar em cima de um acaso.
  const comHistorico = kpis.porDia.filter((d) => d.n >= 2);
  const diasBons = (comHistorico.length >= conta.metas.postsSemana ? comHistorico : kpis.porDia).slice(0, conta.metas.postsSemana).map((d) => d.chave);
  const horaBoa = (i) => Number(kpis.porHora[i % Math.min(2, kpis.porHora.length)]?.chave ?? 18);

  const datasEspeciais = new Map(tendencias.datas.map((d) => [d.data, d]));
  const posts = [];
  let i = 0;
  for (let dia = 1; dia <= ultimoDia; dia++) {
    const d = new Date(alvo.getFullYear(), alvo.getMonth(), dia);
    const ds = DIAS[d.getDay()];
    const iso = d.toISOString().slice(0, 10);
    const especial = datasEspeciais.get(iso);
    if (!diasBons.includes(ds) && !especial) continue;
    const pilar = conta.pilares[i % conta.pilares.length];
    const tendencia = tendencias.temas[i % tendencias.temas.length];
    const ehTendencia = !especial && i % 3 === 2;
    const tema = especial ? especial.nome : ehTendencia ? tendencia.tema : pilar;
    // Um post de tendência sai no formato da tendência; os outros seguem o mix pelo desempenho (metade no melhor formato).
    const formato = ehTendencia && ['reels', 'carrossel', 'foto'].includes(tendencia.formato) ? tendencia.formato
      : i % 6 < 3 ? ordem[0] : i % 6 < 5 ? ordem[1] ?? ordem[0] : ordem[2] ?? ordem[0];
    const hora = horaBoa(i);
    const post = {
      id: `${conta.id}-${iso}`, data: iso, diaSemana: ds, hora, formato, nomeFormato: nomeFormato(formato),
      pilar: especial ? 'Data comemorativa' : ehTendencia ? 'Tendência' : pilar, tema,
      legenda: legenda(conta, tema, formato), hashtags: [...tendencias.hashtags.slice(0, 5), `#${conta.handle}`],
      status: 'proposto', // proposto → aprovado → arte escolhida → agendado → publicado
      aprovacao: { status: 'pendente', por: null, em: null, observacao: '' },
      arteEscolhida: null, // número da opção escolhida pela equipe (1..n)
      publicacao: { agendarPara: `${iso}T${String(hora).padStart(2, '0')}:00:00${fuso}`, publicadoEm: null, idMidia: null, permalink: null },
      agenda: { uid: `${conta.id}-${iso}@radar-social`, eventoId: null },
    };
    post.artes = opcoesDeArte(conta, post, artes);
    posts.push(post);
    i++;
  }
  return {
    mes: alvo.getMonth() + 1, ano: alvo.getFullYear(), geradoEm: hoje.toISOString(),
    baseadoEm: { melhorFormato: ordem[0], diasEscolhidos: diasBons, horas: kpis.porHora.slice(0, 2).map((h) => Number(h.chave)) },
    totalPosts: posts.length, posts,
  };
}

function legenda(conta, tema, formato) {
  const gancho = formato === 'reels' ? 'Olha isso 👀' : formato === 'carrossel' ? 'Salva esse post 📌' : 'Hoje tem';
  const cta = conta.segmento === 'seguranca-perimetral'
    ? 'Fale com a Perimetral e proteja o que é seu.'
    : `Chama a Modesto da sua cidade no WhatsApp: são ${conta.filiais?.length ?? 18} filiais em MG, RJ e SP.`;
  return `${gancho}: ${tema}. ${cta}`;
}

// Aplica as decisões da equipe (arquivo dados/aprovacoes-<id>-AAAA-MM.json exportado pelo painel) ao planejamento.
export function aplicarAprovacoes(plano, aprovacoes) {
  if (!aprovacoes?.posts) return plano;
  for (const p of plano.posts) {
    const a = aprovacoes.posts[p.id];
    if (!a) continue;
    if (a.status && FLUXO.includes(a.status)) p.status = a.status;
    if (a.legenda) p.legenda = a.legenda;
    if (a.arteEscolhida) p.arteEscolhida = Number(a.arteEscolhida);
    if (a.agendarPara) p.publicacao.agendarPara = a.agendarPara;
    if (p.status !== 'proposto') p.aprovacao = { status: 'aprovado', por: a.por ?? aprovacoes.por ?? null, em: a.em ?? aprovacoes.exportadoEm ?? null, observacao: a.observacao ?? '' };
  }
  return plano;
}
