#!/usr/bin/env node
// Agente de Instagram: coleta, analisa, pesquisa tendências, planeja, gera artes, agenda, publica e escreve relatórios.
//
//   node social/agente/cli.mjs coletar            coleta (Graph API se houver token; senão simulado) e grava dados/painel.json
//   node social/agente/cli.mjs planejar [mes ano] escreve dados/planejamento-<id>-AAAA-MM.json (+ 3 artes por post em artes/) e atualiza o painel
//   node social/agente/cli.mjs agenda             escreve dados/agenda-radar-social.ics e, com credenciais Google, sincroniza o Google Agenda
//   node social/agente/cli.mjs publicar           publica no Instagram os posts aprovados, agendados e no horário (precisa de META_TOKEN)
//   node social/agente/cli.mjs relatorio semanal  escreve relatorios/AAAA-MM-DD-semanal.md
//   node social/agente/cli.mjs relatorio mensal   escreve relatorios/AAAA-MM-mensal.md
//   node social/agente/cli.mjs tudo               coletar + planejar + agenda + relatórios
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
import { planejarMes, aplicarAprovacoes } from './analise/planejamento.mjs';
import { svgDaArte } from './analise/artes.mjs';
import { gerarIcs, googleDisponivel, sincronizarGoogleAgenda } from './integracoes/agenda.mjs';
import { elegiveis, publicacaoDisponivel, publicarPost } from './integracoes/instagram-publicar.mjs';
import { relatorioSemanal, relatorioMensal } from './relatorios.mjs';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const DADOS = join(raiz, 'dados');
const RELATORIOS = join(raiz, 'relatorios');
const URL_PAINEL = 'https://importfacil.github.io/Export-F-cil-PROTOTIPE/social/painel/';

const args = process.argv.slice(2);
const opcoes = Object.fromEntries(args.filter((a) => a.startsWith('--')).map((a) => a.slice(2).split('=')));
const comandos = args.filter((a) => !a.startsWith('--'));
const hoje = opcoes.hoje ? new Date(`${opcoes.hoje}T12:00:00`) : new Date();
const config = JSON.parse(await readFile(join(raiz, 'agente', 'config.json'), 'utf8'));
for (const c of config.contas) c.filiais = config.grupo?.filiais ?? [];

async function lerJson(caminho, padrao = null) {
  try { return JSON.parse(await readFile(caminho, 'utf8')); } catch { return padrao; }
}
const mesDe = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
const proximoMes = (d) => mesDe(new Date(d.getFullYear(), d.getMonth() + 1, 1));
const arquivoPlano = (id, mes) => join(DADOS, `planejamento-${id}-${mes}.json`);

// Lê o planejamento de um mês já com as aprovações da equipe (dados/aprovacoes-<id>-AAAA-MM.json) aplicadas.
async function lerPlano(id, mes) {
  const plano = await lerJson(arquivoPlano(id, mes));
  return plano ? aplicarAprovacoes(plano, await lerJson(join(DADOS, `aprovacoes-${id}-${mes}.json`))) : null;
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
    const planejamento = await lerPlano(conta.id, proximoMes(hoje));
    contas.push({ ...conta, perfil: dados.perfil, fonte: dados.fonte, kpis, concorrentes, tendencias, planejamento });
    console.log(`@${conta.handle}: ${dados.posts.length} posts, ${dados.diario.length} dias, ${dados.concorrentes.length} concorrentes (${dados.fonte})`);
  }
  const painel = {
    geradoEm: hoje.toISOString(), fonte: contas.every((c) => c.fonte === 'instagram-graph') ? 'instagram-graph' : contas.some((c) => c.fonte === 'instagram-graph') ? 'misto' : 'simulado',
    urlPainel: URL_PAINEL, emailRelatorios: config.emailRelatorios, grupo: config.grupo, fluxo: config.publicacao.fluxo, agenda: config.agenda,
    contas,
  };
  await mkdir(DADOS, { recursive: true });
  await writeFile(join(DADOS, 'painel.json'), JSON.stringify(painel, null, 1));
  console.log(`→ ${join(DADOS, 'painel.json')}`);
  return painel;
}

async function planejar(painel, [mes, ano]) {
  await mkdir(DADOS, { recursive: true });
  for (const c of painel.contas) {
    const plano = planejarMes(c, c.kpis, c.tendencias, { mes: mes ? Number(mes) : undefined, ano: ano ? Number(ano) : undefined, artes: config.artes });
    const chaveMes = `${plano.ano}-${String(plano.mes).padStart(2, '0')}`;
    // Não apaga decisões já tomadas pela equipe para o mesmo mês.
    aplicarAprovacoes(plano, await lerJson(join(DADOS, `aprovacoes-${c.id}-${chaveMes}.json`)));
    c.planejamento = plano;
    await writeFile(arquivoPlano(c.id, chaveMes), JSON.stringify(plano, null, 1));
    let artes = 0;
    for (const p of plano.posts) for (const a of p.artes) {
      const destino = join(raiz, a.arquivo);
      await mkdir(dirname(destino), { recursive: true });
      await writeFile(destino, svgDaArte(c, p, a));
      artes++;
    }
    console.log(`@${c.handle}: ${plano.totalPosts} posts planejados para ${plano.mes}/${plano.ano}, ${artes} artes → dados/planejamento-${c.id}-${chaveMes}.json`);
  }
  await writeFile(join(DADOS, 'painel.json'), JSON.stringify(painel, null, 1));
}

async function agenda(painel) {
  const itens = painel.contas.filter((c) => c.planejamento).map((c) => ({ conta: c, plano: c.planejamento }));
  if (!itens.length) { console.log('agenda: nenhum planejamento; rode "planejar" antes.'); return; }
  const { texto, total } = gerarIcs(itens, { agenda: config.agenda, urlPainel: URL_PAINEL, agora: hoje });
  await writeFile(join(DADOS, 'agenda-radar-social.ics'), texto);
  for (const { conta, plano } of itens) {
    const um = gerarIcs([{ conta, plano }], { agenda: config.agenda, urlPainel: URL_PAINEL, agora: hoje });
    await writeFile(join(DADOS, `agenda-${conta.id}-${plano.ano}-${String(plano.mes).padStart(2, '0')}.ics`), um.texto);
  }
  console.log(`→ dados/agenda-radar-social.ics (${total} eventos)`);
  if (googleDisponivel()) {
    const r = await sincronizarGoogleAgenda(itens, { agenda: config.agenda, urlPainel: URL_PAINEL });
    console.log(`Google Agenda: ${r.criados} criados, ${r.atualizados} atualizados, ${r.erros.length} erros`);
    for (const e of r.erros) console.error(`  ${e.post}: ${e.erro}`);
    for (const { conta, plano } of itens) await writeFile(arquivoPlano(conta.id, `${plano.ano}-${String(plano.mes).padStart(2, '0')}`), JSON.stringify(plano, null, 1));
  } else console.log('Google Agenda: sem credenciais (GOOGLE_CLIENT_ID/SECRET/REFRESH_TOKEN); importe o .ics ou configure os segredos.');
}

async function publicar() {
  let publicados = 0;
  for (const conta of config.contas) {
    if (!publicacaoDisponivel(conta)) { console.log(`@${conta.handle}: sem META_TOKEN/IG_USER_ID, nada publicado.`); continue; }
    for (const mes of [mesDe(hoje), proximoMes(hoje)]) {
      const plano = await lerPlano(conta.id, mes);
      if (!plano) continue;
      for (const post of elegiveis(plano, { agora: hoje, janelaMin: config.publicacao.janelaPublicacaoMin })) {
        try { await publicarPost(conta, post); publicados++; console.log(`@${conta.handle}: publicado ${post.id} → ${post.publicacao.permalink}`); }
        catch (e) { console.error(`@${conta.handle}: falha em ${post.id}: ${e.message}`); }
      }
      await writeFile(arquivoPlano(conta.id, mes), JSON.stringify(plano, null, 1));
    }
  }
  console.log(`publicar: ${publicados} post(s) publicado(s)`);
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

const painelAtual = async () => (await lerJson(join(DADOS, 'painel.json'))) ?? (await coletar());
const [comando, ...resto] = comandos;
switch (comando) {
  case 'coletar': await coletar(); break;
  case 'planejar': await planejar(await painelAtual(), resto); break;
  case 'agenda': await agenda(await painelAtual()); break;
  case 'publicar': await publicar(); break;
  case 'relatorio': await relatorio(await painelAtual(), resto[0] ?? 'semanal'); break;
  case 'tudo': { const p = await coletar(); await planejar(p, []); await agenda(p); await relatorio(p, 'semanal'); await relatorio(p, 'mensal'); break; }
  default:
    console.error('Uso: cli.mjs coletar | planejar [mes ano] | agenda | publicar | relatorio semanal|mensal | tudo  [--simulado] [--hoje=AAAA-MM-DD]');
    process.exit(1);
}
