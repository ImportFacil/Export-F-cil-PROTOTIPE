#!/usr/bin/env node
// Agente de Instagram: coleta, analisa, pesquisa tendências, planeja e escreve relatórios.
//
//   node social/agente/cli.mjs coletar            coleta (Graph API se houver token; senão simulado) e grava dados/painel.json
//   node social/agente/cli.mjs relatorio semanal  escreve relatorios/AAAA-MM-DD-semanal.md
//   node social/agente/cli.mjs relatorio mensal   escreve relatorios/AAAA-MM-mensal.md
//   node social/agente/cli.mjs planejar [mes ano] escreve dados/planejamento-<id>-AAAA-MM.json e atualiza o painel
//   node social/agente/cli.mjs tudo               tudo acima
//
// Opções: --simulado força a fonte simulada; --hoje=AAAA-MM-DD fixa a data (testes).

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gerarConta } from './fontes/simulado.mjs';
import * as graph from './fontes/instagram-graph.mjs';
import { calcularKpis } from './analise/kpis.mjs';
import { analisarConcorrentes } from './analise/concorrentes.mjs';
import { radarTendencias } from './analise/tendencias.mjs';
import { planejarMes } from './analise/planejamento.mjs';
import { relatorioSemanal, relatorioMensal } from './relatorios.mjs';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const DADOS = join(raiz, 'dados');
const RELATORIOS = join(raiz, 'relatorios');

const args = process.argv.slice(2);
const opcoes = Object.fromEntries(args.filter((a) => a.startsWith('--')).map((a) => a.slice(2).split('=')));
const comandos = args.filter((a) => !a.startsWith('--'));
const hoje = opcoes.hoje ? new Date(`${opcoes.hoje}T12:00:00`) : new Date();
const config = JSON.parse(await readFile(join(raiz, 'agente', 'config.json'), 'utf8'));

async function lerJson(caminho, padrao = null) {
  try { return JSON.parse(await readFile(caminho, 'utf8')); } catch { return padrao; }
}

async function coletar() {
  const pesquisa = await lerJson(join(DADOS, 'tendencias-pesquisa.json'));
  const contas = [];
  for (const conta of config.contas) {
    const usarGraph = !('simulado' in opcoes) && graph.disponivel(conta);
    const dados = usarGraph
      ? await graph.coletarConta(conta, { diasHistorico: config.limiares.diasHistorico })
      : gerarConta(conta, { diasHistorico: config.limiares.diasHistorico, hoje });
    const kpis = calcularKpis(dados, conta, { hoje });
    const concorrentes = analisarConcorrentes(dados, conta, config.limiares, { diasHistorico: config.limiares.diasHistorico });
    const tendencias = radarTendencias(conta, { hoje, pesquisa });
    const planejamento = await lerJson(join(DADOS, `planejamento-${conta.id}-${proximoMes(hoje)}.json`));
    contas.push({ ...conta, perfil: dados.perfil, fonte: dados.fonte, kpis, concorrentes, tendencias, planejamento });
    console.log(`@${conta.handle}: ${dados.posts.length} posts, ${dados.diario.length} dias, ${dados.concorrentes.length} concorrentes (${dados.fonte})`);
  }
  const painel = {
    geradoEm: hoje.toISOString(), fonte: contas.every((c) => c.fonte === 'instagram-graph') ? 'instagram-graph' : contas.some((c) => c.fonte === 'instagram-graph') ? 'misto' : 'simulado',
    urlPainel: 'https://importfacil.github.io/Export-F-cil-PROTOTIPE/social/painel/',
    contas,
  };
  await mkdir(DADOS, { recursive: true });
  await writeFile(join(DADOS, 'painel.json'), JSON.stringify(painel, null, 1));
  console.log(`→ ${join(DADOS, 'painel.json')}`);
  return painel;
}

const proximoMes = (d) => { const p = new Date(d.getFullYear(), d.getMonth() + 1, 1); return `${p.getFullYear()}-${String(p.getMonth() + 1).padStart(2, '0')}`; };

async function planejar(painel, [mes, ano]) {
  await mkdir(DADOS, { recursive: true });
  for (const c of painel.contas) {
    const plano = planejarMes(c, c.kpis, c.tendencias, { mes: mes ? Number(mes) : undefined, ano: ano ? Number(ano) : undefined });
    c.planejamento = plano;
    const nome = `planejamento-${c.id}-${plano.ano}-${String(plano.mes).padStart(2, '0')}.json`;
    await writeFile(join(DADOS, nome), JSON.stringify(plano, null, 1));
    console.log(`@${c.handle}: ${plano.totalPosts} posts planejados para ${plano.mes}/${plano.ano} → dados/${nome}`);
  }
  await writeFile(join(DADOS, 'painel.json'), JSON.stringify(painel, null, 1));
}

async function relatorio(painel, tipo) {
  await mkdir(RELATORIOS, { recursive: true });
  const dia = hoje.toISOString().slice(0, 10);
  const nome = tipo === 'mensal' ? `${dia.slice(0, 7)}-mensal.md` : `${dia}-semanal.md`;
  const texto = tipo === 'mensal' ? relatorioMensal(painel, hoje) : relatorioSemanal(painel, hoje);
  await writeFile(join(RELATORIOS, nome), texto);
  await writeFile(join(RELATORIOS, `ultimo-${tipo}.md`), texto);
  console.log(`→ relatorios/${nome}`);
}

const [comando, ...resto] = comandos;
switch (comando) {
  case 'coletar': await coletar(); break;
  case 'planejar': await planejar((await lerJson(join(DADOS, 'painel.json'))) ?? (await coletar()), resto); break;
  case 'relatorio': await relatorio((await lerJson(join(DADOS, 'painel.json'))) ?? (await coletar()), resto[0] ?? 'semanal'); break;
  case 'tudo': { const p = await coletar(); await planejar(p, []); await relatorio(p, 'semanal'); await relatorio(p, 'mensal'); break; }
  default:
    console.error('Uso: cli.mjs coletar | planejar [mes ano] | relatorio semanal|mensal | tudo  [--simulado] [--hoje=AAAA-MM-DD]');
    process.exit(1);
}
