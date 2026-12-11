import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { gerarConta } from '../fontes/simulado.mjs';
import { calcularKpis } from '../analise/kpis.mjs';
import { analisarConcorrentes } from '../analise/concorrentes.mjs';
import { radarTendencias } from '../analise/tendencias.mjs';
import { planejarMes, aplicarAprovacoes, mesclarPlanoAnterior } from '../analise/planejamento.mjs';
import { svgDaArte } from '../analise/artes.mjs';
import { gerarIcs } from '../integracoes/agenda.mjs';
import { elegiveis, jaPublicado, legendaCompleta, motivoInelegivel, imagensDoCarrossel } from '../integracoes/instagram-publicar.mjs';
import { relatorioSemanal, relatorioMensal } from '../relatorios.mjs';

const config = JSON.parse(await readFile(new URL('../config.json', import.meta.url), 'utf8'));
const hoje = new Date('2026-12-10T12:00:00');
const conta = config.contas[0];
const dados = gerarConta(conta, { diasHistorico: 90, hoje });

test('a fonte simulada é determinística e cobre 90 dias', () => {
  const outra = gerarConta(conta, { diasHistorico: 90, hoje });
  assert.equal(dados.diario.length, 90);
  assert.deepEqual(dados.posts[0], outra.posts[0]);
  assert.equal(dados.concorrentes.length, conta.concorrentes.length);
});

test('os KPIs trazem resumo, ranking e melhor formato', () => {
  const k = calcularKpis(dados, conta, { hoje });
  assert.ok(k.resumo.alcance.valor > 0);
  assert.equal(k.ranking.length, dados.posts.length);
  assert.equal(k.ranking[0].posicao, 1);
  assert.ok(k.ranking[0].taxaPct >= k.ranking.at(-1).taxaPct);
  assert.ok(['reels', 'carrossel', 'foto'].includes(k.porFormato[0].chave));
  assert.ok(k.mapaDiaHora.every((c) => c.media > 0));
});

test('a análise de concorrentes posiciona a conta e detecta posts fora da curva', () => {
  const c = analisarConcorrentes(dados, conta, config.limiares);
  assert.equal(c.total, conta.concorrentes.length + 1);
  assert.ok(c.posicao >= 1 && c.posicao <= c.total);
  for (const x of c.lista) for (const d of x.destaques) assert.ok(d.vezesMediana >= config.limiares.outlierVezesMediana);
});

test('o radar só traz datas dos próximos 60 dias e calcula as datas móveis', () => {
  const t = radarTendencias(conta, { hoje });
  assert.ok(t.datas.every((d) => d.emDias >= 0 && d.emDias <= 60));
  assert.ok(t.temas.length >= 3 && t.hashtags.length >= 3);
  const bf = radarTendencias(conta, { hoje: new Date('2027-11-01T12:00:00') }).datas.find((d) => d.nome === 'Black Friday');
  assert.equal(bf.data, '2027-11-26');
  const carnaval = radarTendencias(config.contas[1], { hoje: new Date('2027-01-10T12:00:00') }).datas.find((d) => d.nome.startsWith('Carnaval'));
  assert.equal(carnaval.data, '2027-02-09');
});

test('o planejamento respeita a meta de posts por semana, com folga para datas especiais', () => {
  const k = calcularKpis(dados, conta, { hoje });
  const t = radarTendencias(conta, { hoje });
  const p = planejarMes(conta, k, t, { mes: 1, ano: 2027 });
  assert.equal(p.mes, 1);
  assert.ok(p.totalPosts >= conta.metas.postsSemana * 4 && p.totalPosts <= conta.metas.postsSemana * 5 + t.datas.length);
  assert.ok(p.posts.every((x) => x.legenda && x.hashtags.length && x.status === 'proposto'));
  assert.ok(p.posts.every((x) => x.data.startsWith('2027-01-')));
});

test('cada post sai com pelo menos 3 opções de arte, prévia em SVG válida e horário de publicação', () => {
  const k = calcularKpis(dados, conta, { hoje });
  const p = planejarMes(conta, k, radarTendencias(conta, { hoje }), { mes: 1, ano: 2027, artes: config.artes });
  for (const post of p.posts) {
    assert.ok(post.artes.length >= 3);
    assert.equal(new Set(post.artes.map((a) => a.estilo)).size, 3);
    assert.match(post.publicacao.agendarPara, /^2027-01-\d\dT\d\d:00:00-03:00$/);
    for (const a of post.artes) {
      const svg = svgDaArte(conta, post, a);
      assert.ok(svg.startsWith('<svg') && svg.endsWith('</svg>') && svg.includes(`@${conta.handle}`));
      assert.ok(a.arquivo.endsWith(`${post.id}-${a.opcao}.svg`) && a.prompt.length > 40);
    }
  }
});

test('as aprovações do painel mudam status e arte, e só posts agendados com arte publicada ficam elegíveis', () => {
  const k = calcularKpis(dados, conta, { hoje });
  const p = planejarMes(conta, k, radarTendencias(conta, { hoje }), { mes: 1, ano: 2027 });
  const [a, b] = p.posts;
  aplicarAprovacoes(p, { por: 'equipe', exportadoEm: '2026-12-20T10:00:00Z', posts: { [a.id]: { status: 'agendado', arteEscolhida: 2, legenda: 'Legenda revisada' }, [b.id]: { status: 'aprovado' } } });
  assert.equal(a.status, 'agendado'); assert.equal(a.arteEscolhida, 2); assert.equal(a.legenda, 'Legenda revisada'); assert.equal(a.aprovacao.por, 'equipe');
  assert.equal(b.status, 'aprovado');
  const agora = new Date(a.publicacao.agendarPara); agora.setMinutes(agora.getMinutes() + 10);
  assert.equal(elegiveis(p, { agora }).length, 0, 'sem URL pública da arte não publica');
  a.artes[1].url = 'https://exemplo.com/arte.svg';
  assert.equal(elegiveis(p, { agora }).length, 0, 'SVG não é aceito pela Meta');
  a.artes[1].url = a.formato === 'reels' ? 'https://exemplo.com/arte.mp4' : 'https://exemplo.com/arte.jpg';
  assert.deepEqual(elegiveis(p, { agora }).map((x) => x.id), [a.id]);
  // O status nunca volta: uma aprovação antiga dizendo "aprovado" não rebaixa um post agendado, e publicado não muda.
  aplicarAprovacoes(p, { posts: { [a.id]: { status: 'aprovado' } } });
  assert.equal(a.status, 'agendado');
  a.status = 'publicado'; a.publicacao.publicadoEm = '2027-01-01T20:05:00Z';
  aplicarAprovacoes(p, { posts: { [a.id]: { status: 'agendado' } } });
  assert.equal(a.status, 'publicado');
  assert.equal(elegiveis(p, { agora }).length, 0, 'publicado não publica de novo');
  // Horário vazio ou em UTC vindo do painel é normalizado para -03:00 ou ignorado.
  aplicarAprovacoes(p, { posts: { [b.id]: { agendarPara: ':00-03:00' } } });
  assert.match(b.publicacao.agendarPara, /-03:00$/);
  aplicarAprovacoes(p, { posts: { [b.id]: { agendarPara: '2027-01-20T21:00:00Z' } } });
  assert.equal(b.publicacao.agendarPara, '2027-01-20T18:00:00-03:00');
  agora.setHours(agora.getHours() + 3);
  assert.equal(elegiveis(p, { agora, janelaMin: 90 }).length, 0, 'fora da janela não publica');
});

test('regenerar o plano preserva decisões, URLs de arte e publicações do plano anterior', () => {
  const k = calcularKpis(dados, conta, { hoje });
  const t = radarTendencias(conta, { hoje });
  const anterior = planejarMes(conta, k, t, { mes: 1, ano: 2027, hoje });
  anterior.posts[0].status = 'publicado'; anterior.posts[0].publicacao.permalink = 'https://instagram.com/p/x';
  anterior.posts[1].artes[2].url = 'https://exemplo.com/final.jpg'; anterior.posts[1].arteEscolhida = 3; anterior.posts[1].status = 'agendado';
  const novo = mesclarPlanoAnterior(planejarMes(conta, k, t, { mes: 1, ano: 2027, hoje }), anterior);
  assert.equal(novo.posts[0].status, 'publicado'); assert.equal(novo.posts[0].publicacao.permalink, 'https://instagram.com/p/x');
  assert.equal(novo.posts[1].artes[2].url, 'https://exemplo.com/final.jpg'); assert.equal(novo.posts[1].status, 'agendado');
  // Um post aprovado cuja data saiu do plano novo (os "dias bons" mudaram) é mantido; um "proposto" sem par é descartado.
  const semAlguns = planejarMes(conta, k, t, { mes: 1, ano: 2027, hoje });
  const [aprovado, proposto] = semAlguns.posts.splice(2, 2);
  anterior.posts.find((p) => p.id === aprovado.id).status = 'aprovado';
  const mesclado = mesclarPlanoAnterior(semAlguns, anterior);
  assert.ok(mesclado.posts.some((p) => p.id === aprovado.id && p.status === 'aprovado' && p.mantidoDoPlanoAnterior));
  assert.ok(!mesclado.posts.some((p) => p.id === proposto.id));
  assert.equal(mesclado.totalPosts, mesclado.posts.length);
  assert.deepEqual(mesclado.posts.map((p) => p.data), [...mesclado.posts.map((p) => p.data)].sort());
});

test('carrossel usa a arte escolhida e os slides dela, nunca as opções rejeitadas', () => {
  const k = calcularKpis(dados, conta, { hoje });
  const p = planejarMes(conta, k, radarTendencias(conta, { hoje }), { mes: 1, ano: 2027 });
  const post = { ...p.posts[0], formato: 'carrossel', status: 'agendado', arteEscolhida: 1 };
  post.artes = post.artes.map((a) => ({ ...a, url: `https://exemplo.com/opcao-${a.opcao}.jpg` }));
  const agora = new Date(post.publicacao.agendarPara); agora.setMinutes(agora.getMinutes() + 5);
  assert.deepEqual(imagensDoCarrossel(post), ['https://exemplo.com/opcao-1.jpg'], 'as outras opções não entram');
  assert.match(motivoInelegivel(post, { agora }), /slides/);
  post.artes[0].slides = ['https://exemplo.com/slide-2.png', 'https://exemplo.com/nao.svg', 'https://exemplo.com/slide-3.jpg'];
  assert.deepEqual(imagensDoCarrossel(post), ['https://exemplo.com/opcao-1.jpg', 'https://exemplo.com/slide-2.png', 'https://exemplo.com/slide-3.jpg']);
  assert.equal(motivoInelegivel(post, { agora }), null);
});

test('antes de publicar, um post com a mesma legenda já na conta é reconhecido como publicado', async () => {
  const k = calcularKpis(dados, conta, { hoje });
  const p = planejarMes(conta, k, radarTendencias(conta, { hoje }), { mes: 1, ano: 2027 });
  const post = p.posts[0];
  const env = { META_TOKEN: 't', IG_USER_ID_MODESTO: '123' };
  const chamadas = [];
  const graphFn = async (caminho, params) => { chamadas.push({ caminho, params }); return { data: [{ id: 'm1', caption: 'outra coisa' }, { id: 'm2', caption: legendaCompleta(post), permalink: 'https://instagram.com/p/m2', timestamp: '2027-01-01T16:05:00+0000' }] }; };
  const achado = await jaPublicado(conta, post, { env, graphFn });
  assert.equal(achado.id, 'm2');
  assert.equal(chamadas[0].caminho, '123/media');
  assert.ok(chamadas[0].params.since < Math.floor(new Date(post.publicacao.agendarPara) / 1000));
  assert.equal(await jaPublicado(conta, { ...post, legenda: 'inédita' }, { env, graphFn }), null);
});

test('o planejamento usa a data fixada e não quebra sem histórico de formato ou sem temas', () => {
  const k = calcularKpis(dados, conta, { hoje });
  const t = radarTendencias(conta, { hoje: new Date('2026-02-27T12:00:00') });
  const p = planejarMes(conta, k, t, { hoje: new Date('2026-02-27T12:00:00') });
  assert.equal(`${p.ano}-${p.mes}`, '2026-3');
  const vazio = planejarMes(conta, { ...k, porFormato: [], porDia: [], porHora: [] }, { ...t, temas: [] }, { mes: 1, ano: 2027, hoje });
  assert.ok(vazio.posts.length > 0 && vazio.posts.every((x) => x.formato && x.nomeFormato !== 'undefined' && !x.artes[0].prompt.includes('undefined')));
});

test('o .ics traz um evento por post, com fuso de São Paulo e lembretes', () => {
  const k = calcularKpis(dados, conta, { hoje });
  const plano = planejarMes(conta, k, radarTendencias(conta, { hoje }), { mes: 1, ano: 2027 });
  const { texto, total } = gerarIcs([{ conta, plano }], { agenda: config.agenda, urlPainel: 'https://x/', agora: hoje });
  assert.equal(total, plano.totalPosts);
  assert.equal((texto.match(/BEGIN:VEVENT/g) ?? []).length, plano.totalPosts);
  assert.ok(texto.includes('DTSTART;TZID=America/Sao_Paulo:2027') && texto.includes('TRIGGER:-PT1440M'));
  assert.ok(texto.split('\r\n').every((l) => Buffer.byteLength(l) <= 75), 'linhas dobradas em 75 octetos');
  assert.ok(!texto.includes('\uFFFD'), 'emoji inteiro após a dobra');
  const soAprovados = gerarIcs([{ conta, plano }], { apenasAprovados: true, agora: hoje });
  assert.equal(soAprovados.total, 0);
});

test('os relatórios saem em Markdown com as seções esperadas', () => {
  const k = calcularKpis(dados, conta, { hoje });
  const painel = { fonte: 'simulado', contas: [{ ...conta, perfil: dados.perfil, kpis: k, concorrentes: analisarConcorrentes(dados, conta, config.limiares), tendencias: radarTendencias(conta, { hoje }) }] };
  const s = relatorioSemanal(painel, hoje), m = relatorioMensal(painel, hoje);
  for (const secao of ['### 3 vitórias', '### 3 alertas', '### 3 ações']) assert.ok(s.includes(secao), secao);
  for (const secao of ['| KPI |', '### Top 5 posts', '### Concorrência', '### Tendências']) assert.ok(m.includes(secao), secao);
  // O título só leva o nome do mês quando o relatório fecha o mês (dia 1º); em outro dia diz a janela real.
  assert.ok(m.startsWith('# Relatório mensal de Instagram — 30 dias até 09/12/2026'), m.split('\n')[0]);
  assert.ok(relatorioMensal(painel, new Date('2026-12-01T12:00:00')).startsWith('# Relatório mensal de Instagram — novembro de 2026'));
});
