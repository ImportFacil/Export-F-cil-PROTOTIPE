// Planejamento mensal: calendário editorial a partir dos KPIs (melhor formato, dia e hora), pilares e tendências.
// Cada post sai com legenda, hashtags, 3 opções de arte, bloco de aprovação, horário de publicação e evento de agenda.
import { nomeFormato } from './kpis.mjs';
import { opcoesDeArte } from './artes.mjs';
import { isoLocal, DIAS, DESLOC, normalizarHorario } from '../util.mjs';

export const FLUXO = ['proposto', 'aprovado', 'arte escolhida', 'agendado', 'publicado'];
const FORMATOS_PADRAO = ['reels', 'carrossel', 'foto'];

export function planejarMes(conta, kpis, tendencias, { mes, ano, hoje = new Date(), artes = {} } = {}) {
  const alvo = new Date(ano ?? hoje.getFullYear(), mes != null ? mes - 1 : hoje.getMonth() + 1, 1);
  const ultimoDia = new Date(alvo.getFullYear(), alvo.getMonth() + 1, 0).getDate();

  // Mix de formatos: o melhor leva metade, o segundo um terço, o resto para o terceiro. Conta nova sem histórico usa o padrão.
  const ordem = kpis.porFormato.length ? kpis.porFormato.map((f) => f.chave) : FORMATOS_PADRAO;
  // Dias bons: só os que têm pelo menos 2 posts de histórico, para não planejar em cima de um acaso.
  const comHistorico = kpis.porDia.filter((d) => d.n >= 2);
  const candidatos = comHistorico.length >= conta.metas.postsSemana ? comHistorico : kpis.porDia.length ? kpis.porDia : ['ter', 'qua', 'qui', 'sex', 'seg'].map((chave) => ({ chave }));
  const diasBons = candidatos.slice(0, conta.metas.postsSemana).map((d) => d.chave);
  const horaBoa = (i) => Number(kpis.porHora[i % Math.max(1, Math.min(2, kpis.porHora.length))]?.chave ?? 18);
  const temas = tendencias.temas.length ? tendencias.temas : [{ tema: conta.pilares[0], formato: ordem[0] }];

  const datasEspeciais = new Map(tendencias.datas.map((d) => [d.data, d]));
  const posts = [];
  let i = 0;
  for (let dia = 1; dia <= ultimoDia; dia++) {
    const d = new Date(alvo.getFullYear(), alvo.getMonth(), dia);
    const ds = DIAS[d.getDay()];
    const iso = isoLocal(d);
    const especial = datasEspeciais.get(iso);
    if (!diasBons.includes(ds) && !especial) continue;
    const pilar = conta.pilares[i % conta.pilares.length];
    const tendencia = temas[i % temas.length];
    const ehTendencia = !especial && i % 3 === 2;
    const tema = especial ? especial.nome : ehTendencia ? tendencia.tema : pilar;
    // Um post de tendência sai no formato da tendência; os outros seguem o mix pelo desempenho (metade no melhor formato).
    const formato = ehTendencia && FORMATOS_PADRAO.includes(tendencia.formato) ? tendencia.formato
      : i % 6 < 3 ? ordem[0] : i % 6 < 5 ? ordem[1] ?? ordem[0] : ordem[2] ?? ordem[0];
    const hora = horaBoa(i);
    const post = {
      id: `${conta.id}-${iso}`, data: iso, diaSemana: ds, hora, formato, nomeFormato: nomeFormato(formato),
      pilar: especial ? 'Data comemorativa' : ehTendencia ? 'Tendência' : pilar, tema,
      legenda: legenda(conta, tema, formato), hashtags: [...tendencias.hashtags.slice(0, 5), `#${conta.handle}`],
      status: 'proposto', // proposto → aprovado → arte escolhida → agendado → publicado
      aprovacao: { status: 'pendente', por: null, em: null, observacao: '' },
      arteEscolhida: null, // número da opção escolhida pela equipe (1..n)
      publicacao: { agendarPara: `${iso}T${String(hora).padStart(2, '0')}:00:00${DESLOC}`, publicadoEm: null, idMidia: null, permalink: null },
      agenda: { uid: `${conta.id}-${iso}@radar-social`, eventoId: null },
    };
    post.artes = opcoesDeArte(conta, post, artes);
    posts.push(post);
    i++;
  }
  return {
    mes: alvo.getMonth() + 1, ano: alvo.getFullYear(), geradoEm: hoje.toISOString(),
    baseadoEm: { melhorFormato: ordem[0], diasEscolhidos: diasBons, horas: kpis.porHora.slice(0, 2).map((h) => Number(h.chave)), criterio: 'formato por taxa de engajamento; dias e horários por alcance médio (90 dias)' },
    totalPosts: posts.length, posts,
  };
}

function legenda(conta, tema, formato) {
  const gancho = formato === 'reels' ? 'Olha isso 👀' : formato === 'carrossel' ? 'Salva esse post 📌' : 'Hoje tem';
  const filiais = conta.filiais?.length || 18;
  const cta = conta.segmento === 'seguranca-perimetral'
    ? 'Fale com a Perimetral e proteja o que é seu.'
    : `Chama a Modesto da sua cidade no WhatsApp: são ${filiais} filiais em MG, RJ e SP.`;
  return `${gancho}: ${tema}. ${cta}`;
}

// Aplica as decisões da equipe (arquivo dados/aprovacoes-<id>-AAAA-MM.json exportado pelo painel) ao planejamento.
// Regras: o status só avança no fluxo (nunca volta), um post publicado não muda, e o horário é normalizado para -03:00.
export function aplicarAprovacoes(plano, aprovacoes) {
  if (!aprovacoes?.posts) return plano;
  for (const p of plano.posts) {
    const a = aprovacoes.posts[p.id];
    if (!a || p.status === 'publicado') continue;
    if (a.status && FLUXO.indexOf(a.status) > FLUXO.indexOf(p.status) && a.status !== 'publicado') p.status = a.status;
    if (typeof a.legenda === 'string' && a.legenda.trim()) p.legenda = a.legenda;
    if (a.arteEscolhida && p.artes.some((x) => x.opcao === Number(a.arteEscolhida))) p.arteEscolhida = Number(a.arteEscolhida);
    const horario = a.agendarPara ? normalizarHorario(a.agendarPara) : null;
    if (horario) p.publicacao.agendarPara = horario;
    if (p.status !== 'proposto' && p.aprovacao.status !== 'aprovado') p.aprovacao = { status: 'aprovado', por: a.por ?? aprovacoes.por ?? null, em: a.em ?? aprovacoes.exportadoEm ?? null, observacao: a.observacao ?? '' };
  }
  return plano;
}

// Ao regenerar um plano, preserva o que a equipe e o agente já fizeram no plano anterior do mesmo mês (casado por id).
export function mesclarPlanoAnterior(novo, anterior) {
  if (!anterior?.posts) return novo;
  const antigos = new Map(anterior.posts.map((p) => [p.id, p]));
  for (const p of novo.posts) {
    const a = antigos.get(p.id);
    if (!a) continue;
    if (FLUXO.indexOf(a.status) > FLUXO.indexOf(p.status)) p.status = a.status;
    p.aprovacao = a.aprovacao ?? p.aprovacao; p.arteEscolhida = a.arteEscolhida ?? p.arteEscolhida;
    p.publicacao = { ...p.publicacao, ...a.publicacao }; p.agenda = { ...p.agenda, ...a.agenda };
    if (a.legenda) p.legenda = a.legenda;
    for (const arte of p.artes) { const ant = a.artes?.find((x) => x.opcao === arte.opcao); if (ant?.url) arte.url = ant.url; }
  }
  // Um post que a equipe já aprovou, agendou ou que foi publicado nunca desaparece só porque o dia deixou de ser "bom":
  // entra no plano novo como estava (os "dias bons" mudam conforme os dados chegam).
  const novos = new Set(novo.posts.map((p) => p.id));
  const mantidos = anterior.posts.filter((p) => !novos.has(p.id) && FLUXO.indexOf(p.status) > FLUXO.indexOf('proposto'));
  if (mantidos.length) {
    novo.posts.push(...mantidos.map((p) => ({ ...p, mantidoDoPlanoAnterior: true })));
    novo.posts.sort((a, b) => a.data.localeCompare(b.data) || a.publicacao.agendarPara.localeCompare(b.publicacao.agendarPara));
    novo.totalPosts = novo.posts.length;
  }
  return novo;
}
