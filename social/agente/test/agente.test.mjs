import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { gerarConta } from '../fontes/simulado.mjs';
import { calcularKpis } from '../analise/kpis.mjs';
import { analisarConcorrentes } from '../analise/concorrentes.mjs';
import { radarTendencias } from '../analise/tendencias.mjs';
import { planejarMes } from '../analise/planejamento.mjs';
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

test('o radar só traz datas dos próximos 60 dias', () => {
  const t = radarTendencias(conta, { hoje });
  assert.ok(t.datas.every((d) => d.emDias >= 0 && d.emDias <= 60));
  assert.ok(t.temas.length >= 3 && t.hashtags.length >= 3);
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

test('os relatórios saem em Markdown com as seções esperadas', () => {
  const k = calcularKpis(dados, conta, { hoje });
  const painel = { fonte: 'simulado', contas: [{ ...conta, perfil: dados.perfil, kpis: k, concorrentes: analisarConcorrentes(dados, conta, config.limiares), tendencias: radarTendencias(conta, { hoje }) }] };
  const s = relatorioSemanal(painel, hoje), m = relatorioMensal(painel, hoje);
  for (const secao of ['### 3 vitórias', '### 3 alertas', '### 3 ações']) assert.ok(s.includes(secao), secao);
  for (const secao of ['| KPI |', '### Top 5 posts', '### Concorrência', '### Tendências']) assert.ok(m.includes(secao), secao);
});
