#!/usr/bin/env node
// Agente de Instagram: coleta, analisa, pesquisa tendências, planeja, gera artes, agenda, publica e escreve relatórios.
//
//   node social/agente/cli.mjs coletar            coleta (Graph API se houver token; senão simulado) e grava dados/painel.json
//   node social/agente/cli.mjs planejar [mes ano] escreve dados/planejamento-<id>-AAAA-MM.json (+ 3 artes por post em artes/) e atualiza o painel
//                                                  um plano já existente é mantido (decisões da equipe preservadas); --refazer regenera e mescla
//   node social/agente/cli.mjs agenda             escreve dados/agenda-radar-social.ics e dados/agenda-<id>-AAAA-MM.ics; com credenciais Google, sincroniza o Google Agenda
//   node social/agente/cli.mjs publicar           publica no Instagram os posts aprovados, agendados e no horário (precisa de META_TOKEN e IG_USER_ID_*)
//   node social/agente/cli.mjs relatorio semanal  escreve relatorios/AAAA-MM-DD-semanal.md
//   node social/agente/cli.mjs relatorio mensal   escreve relatorios/AAAA-MM-mensal.md (mês que fechou)
//   node social/agente/cli.mjs senha <conta|e-mail> [nova]  troca ou cria a senha de acesso ao painel (sem a senha no comando, pede no terminal; grava só o hash)
//   node social/agente/cli.mjs senha <conta|e-mail> --hash=<sha256>  grava um hash gerado em painel/definir-senha.html
//   node social/agente/cli.mjs tudo               coletar + planejar + agenda + relatórios
//
// Opções: --simulado força a fonte simulada; --hoje=AAAA-MM-DD fixa a data (testes); --refazer regenera o plano do mês; --mensal força o relatório mensal em "tudo".

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gerarConta } from './fontes/simulado.mjs';
import * as graph from './fontes/instagram-graph.mjs';
import { calcularKpis } from './analise/kpis.mjs';
import { analisarConcorrentes } from './analise/concorrentes.mjs';
import { radarTendencias } from './analise/tendencias.mjs';
import { planejarMes, aplicarAprovacoes, mesclarPlanoAnterior } from './analise/planejamento.mjs';
import { svgDaArte } from './analise/artes.mjs';
import { gerarIcs, googleDisponivel, sincronizarGoogleAgenda } from './integracoes/agenda.mjs';
import { elegiveis, motivoInelegivel, publicacaoDisponivel, publicarPost, limiteDisponivel } from './integracoes/instagram-publicar.mjs';
import { relatorioSemanal, relatorioMensal } from './relatorios.mjs';
import { isoLocal, chaveMes, mesSeguinte, mesAnterior } from './util.mjs';
import { createHash, pbkdf2Sync, randomBytes } from 'node:crypto';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';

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
const gravarJson = (caminho, dados) => writeFile(caminho, JSON.stringify(dados, null, 1));
const mesAtual = () => chaveMes(hoje);
const proximoMes = () => chaveMes(mesSeguinte(hoje));
const arquivoPlano = (id, mes) => join(DADOS, `planejamento-${id}-${mes}.json`);

// Lê o planejamento de um mês já com as aprovações da equipe (dados/aprovacoes-<id>-AAAA-MM.json) aplicadas.
async function lerPlano(id, mes) {
  const plano = await lerJson(arquivoPlano(id, mes));
  return plano ? aplicarAprovacoes(plano, await lerJson(join(DADOS, `aprovacoes-${id}-${mes}.json`))) : null;
}

async function coletar() {
  const pesquisa = await lerJson(join(DADOS, 'tendencias-pesquisa.json'));
  const referencias = await lerJson(join(DADOS, 'referencias.json'));
  const contas = [];
  for (const conta of config.contas) {
    const usarGraph = !('simulado' in opcoes) && graph.disponivel(conta);
    const dados = usarGraph
      ? await graph.coletarConta(conta, { diasHistorico: config.limiares.diasHistorico })
      : gerarConta(conta, { diasHistorico: config.limiares.diasHistorico, hoje, referencias: referencias?.[conta.id] });
    const kpis = calcularKpis(dados, conta, { hoje, limiares: config.limiares });
    const concorrentes = analisarConcorrentes(dados, conta, config.limiares, { diasHistorico: config.limiares.diasHistorico });
    const tendencias = radarTendencias(conta, { hoje, pesquisa });
    // O painel recebe o mês em curso e o seguinte (o que existir); "planejamento" aponta para o mais próximo de hoje.
    const planejamentos = (await Promise.all([mesAtual(), proximoMes()].map((m) => lerPlano(conta.id, m)))).filter(Boolean);
    const { acesso, ...contaPublica } = conta; // o hash de senha fica só em acessos.json
    contas.push({ ...contaPublica, perfil: dados.perfil, fonte: dados.fonte, kpis, concorrentes, tendencias, planejamentos, planejamento: planejamentos[0] ?? null });
    console.log(`@${conta.handle}: ${dados.posts.length} posts, ${dados.diario.length} dias, ${dados.concorrentes.length} concorrentes (${dados.fonte})`);
  }
  const painel = {
    geradoEm: hoje.toISOString(), fonte: contas.every((c) => c.fonte === 'instagram-graph') ? 'instagram-graph' : contas.some((c) => c.fonte === 'instagram-graph') ? 'misto' : 'simulado',
    // O endereço de e-mail fica só no config.json; o painel (público) recebe apenas se há envio ou não.
    urlPainel: URL_PAINEL, relatoriosPorEmail: Boolean(config.emailRelatorios), grupo: config.grupo, fluxo: config.publicacao.fluxo, agenda: config.agenda, publicacao: { janelaPublicacaoMin: config.publicacao.janelaPublicacaoMin }, referenciasObs: referencias?.observacao ?? null,
    contas,
  };
  await mkdir(DADOS, { recursive: true });
  await gravarPainel(painel);
  console.log(`→ ${join(DADOS, 'painel.json')} (+ painel-<conta>.json e acessos.json)`);
  return painel;
}

// Um arquivo por conta (ambiente separado no painel) e o cadastro de acessos, sem o resto do config.
async function gravarPainel(painel) {
  await gravarJson(join(DADOS, 'painel.json'), painel);
  for (const c of painel.contas) await gravarJson(join(DADOS, `painel-${c.id}.json`), { ...painel, contas: [c] });
  await gravarJson(join(DADOS, 'acessos.json'), {
    contas: config.contas.map((c) => ({ id: c.id, nome: c.nome, handle: c.handle, logo: c.logo?.icone ?? null, email: c.acesso?.email ?? '', senhaHash: c.acesso?.senhaHash ?? '' })),
    // Pessoas com acesso próprio (e-mail e senha individuais) a uma ou mais contas; quem tem mais de uma escolhe o painel ao entrar.
    usuarios: (config.usuarios ?? []).map((u) => ({ nome: u.nome, email: u.email, senhaHash: u.senhaHash, contas: u.contas })),
  });
}

// Código de senha: PBKDF2-SHA-256 com sal aleatório ("pbkdf2:<iterações>:<sal>:<hash>"). O SHA-256 simples antigo
// (64 hex) continua aceito pelo login até cada senha ser redefinida; o painel/definir-senha.html gera o formato novo.
export const PBKDF2_ITERACOES = 600000;
export const SENHA_MINIMA = 12;
export const HASH_VALIDO = /^([0-9a-f]{64}|pbkdf2:\d{4,8}:[0-9a-f]{16,64}:[0-9a-f]{64})$/i;
const hashSenha = (email, senha) => { const sal = randomBytes(16).toString('hex'); return `pbkdf2:${PBKDF2_ITERACOES}:${sal}:${pbkdf2Sync(`${email.toLowerCase()}|${senha}`, Buffer.from(sal, 'hex'), PBKDF2_ITERACOES, 32, 'sha256').toString('hex')}`; };
const sha256Antigo = (email, senha) => createHash('sha256').update(`${email.toLowerCase()}|${senha}`).digest('hex');
// Pergunta a senha no terminal sem ecoar (não fica no histórico do shell, como ficaria um argumento).
async function perguntarSenha(rotulo) {
  const mudo = new Writable({ write(_c, _e, cb) { cb(); } });
  const rl = createInterface({ input: process.stdin, output: mudo, terminal: true });
  process.stderr.write(rotulo);
  try { return await rl.question(''); } finally { rl.close(); process.stderr.write('\n'); }
}
const gravarConfig = () => writeFile(join(raiz, 'agente', 'config.json'), JSON.stringify({ ...config, contas: config.contas.map(({ filiais, ...c }) => c) }, null, 2) + '\n');

// senha <conta|e-mail> <nova senha>            troca (ou cria, para um e-mail) a senha e grava só o hash
// senha <conta|e-mail> --hash=<sha256>         grava um hash gerado fora (painel/definir-senha.html), sem a senha passar por aqui
// Opções para um e-mail novo: --contas=modesto,perimetral  --nome="Nome da pessoa"
async function senha([alvo, ...resto]) {
  let nova = resto.filter((r) => !r.startsWith('--')).join(' ');
  const hashPronto = opcoes.hash ? String(opcoes.hash).toLowerCase() : null;
  const uso = () => { console.error(`Uso: cli.mjs senha <modesto|perimetral|e-mail> [nova senha] | --hash=<código de painel/definir-senha.html> [--contas=modesto,perimetral (obrigatório para pessoa nova)] [--nome="..."]\nSem a senha no comando, ela é pedida no terminal (recomendado: não fica no histórico). Mínimo: ${SENHA_MINIMA} caracteres.`); process.exit(1); };
  if (!alvo || (hashPronto && !HASH_VALIDO.test(hashPronto))) uso();
  if (!hashPronto && !nova) {
    if (!process.stdin.isTTY) uso();
    nova = await perguntarSenha(`Nova senha de ${alvo} (não aparece ao digitar): `);
    if (nova !== await perguntarSenha('Repita a senha: ')) { console.error('As duas senhas não são iguais.'); process.exit(1); }
  } else if (!hashPronto) console.error('Aviso: a senha passada como argumento fica no histórico do terminal; prefira rodar sem ela e digitar quando pedir.');
  if (!hashPronto && nova.length < SENHA_MINIMA) { console.error(`Use uma senha com ${SENHA_MINIMA} ou mais caracteres.`); process.exit(1); }
  const quando = `Senha trocada em ${isoLocal(new Date())}`;
  // Um e-mail que é o acesso de uma conta (ex.: modesto@radarsocial.app) troca a senha dessa conta, não cria uma pessoa.
  const contaPeloEmail = alvo.includes('@') ? config.contas.find((c) => c.acesso?.email?.toLowerCase() === alvo.toLowerCase()) : null;
  if (alvo.includes('@') && !contaPeloEmail) {
    const email = alvo.toLowerCase();
    config.usuarios ??= [];
    let u = config.usuarios.find((x) => x.email.toLowerCase() === email);
    if (!u && !opcoes.contas) { console.error(`${email} ainda não tem acesso. Para criar, diga a quais contas: --contas=${config.contas.map((c) => c.id).join(',')} (uma ou mais) [--nome="..."]`); process.exit(1); }
    const contas = opcoes.contas ? String(opcoes.contas).split(',').map((c) => c.trim()).filter(Boolean) : u.contas;
    const invalida = contas.find((c) => !config.contas.some((x) => x.id === c));
    if (invalida || !contas.length) { console.error(`Conta desconhecida ou vazia: ${invalida ?? '(nenhuma)'} (use ${config.contas.map((c) => c.id).join(', ')})`); process.exit(1); }
    if (!u) { u = { nome: opcoes.nome ?? email, email, contas, senhaHash: '' }; config.usuarios.push(u); }
    Object.assign(u, { nome: opcoes.nome ?? u.nome, contas, senhaHash: hashPronto ?? hashSenha(email, nova), observacao: quando });
    await gravarConfig();
    const painel = await lerJson(join(DADOS, 'painel.json'));
    if (painel) await gravarPainel(painel);
    console.log(`Acesso de ${u.nome} <${email}> atualizado (contas: ${contas.join(', ')}).`);
    return;
  }
  const conta = contaPeloEmail ?? config.contas.find((c) => c.id === alvo);
  if (!conta) { console.error(`Conta desconhecida: ${alvo} (use ${config.contas.map((c) => c.id).join(', ')} ou um e-mail)`); process.exit(1); }
  const email = conta.acesso?.email ?? `${alvo}@radarsocial.app`;
  conta.acesso = { ...(conta.acesso ?? {}), email, senhaHash: hashPronto ?? hashSenha(email, nova), observacao: quando };
  await gravarConfig();
  const painel = await lerJson(join(DADOS, 'painel.json'));
  if (painel) await gravarPainel(painel);
  console.log(`Senha de @${conta.handle} atualizada (e-mail de acesso: ${email}).`);
}


async function gravarArtes(c, plano) {
  let n = 0;
  for (const p of plano.posts) for (const a of p.artes) {
    const destino = join(raiz, a.arquivo);
    await mkdir(dirname(destino), { recursive: true });
    await writeFile(destino, svgDaArte(c, p, a));
    n++;
  }
  return n;
}

async function planejar(painel, [mes, ano]) {
  await mkdir(DADOS, { recursive: true });
  for (const c of painel.contas) {
    const novo = planejarMes(c, c.kpis, c.tendencias, { mes: mes ? Number(mes) : undefined, ano: ano ? Number(ano) : undefined, hoje, artes: config.artes });
    const chave = `${novo.ano}-${String(novo.mes).padStart(2, '0')}`;
    const existente = await lerJson(arquivoPlano(c.id, chave));
    let plano;
    if (existente && !('refazer' in opcoes)) {
      plano = existente; // nunca descarta um plano em andamento sem pedido explícito
      console.log(`@${c.handle}: plano de ${novo.mes}/${novo.ano} já existe (${existente.totalPosts} posts); mantido. Use --refazer para regenerar.`);
    } else {
      plano = mesclarPlanoAnterior(novo, existente);
    }
    aplicarAprovacoes(plano, await lerJson(join(DADOS, `aprovacoes-${c.id}-${chave}.json`)));
    await gravarJson(arquivoPlano(c.id, chave), plano);
    const artes = await gravarArtes(c, plano);
    c.planejamentos = (await Promise.all([mesAtual(), proximoMes()].map((m) => lerPlano(c.id, m)))).filter(Boolean);
    c.planejamento = c.planejamentos[0] ?? plano;
    console.log(`@${c.handle}: ${plano.totalPosts} posts para ${plano.mes}/${plano.ano}, ${artes} artes → dados/planejamento-${c.id}-${chave}.json`);
  }
  await gravarPainel(painel);
}

async function agenda() {
  // Sempre a partir do disco (com aprovações), nunca de uma cópia possivelmente desatualizada do painel.json.
  const itens = [];
  for (const conta of config.contas) for (const m of [mesAtual(), proximoMes()]) {
    const plano = await lerPlano(conta.id, m);
    if (plano) itens.push({ conta, plano, mes: m });
  }
  if (!itens.length) { console.log('agenda: nenhum planejamento; rode "planejar" antes.'); return; }
  const { texto, total } = gerarIcs(itens, { agenda: config.agenda, urlPainel: URL_PAINEL, agora: hoje });
  await writeFile(join(DADOS, 'agenda-radar-social.ics'), texto);
  for (const it of itens) await writeFile(join(DADOS, `agenda-${it.conta.id}-${it.mes}.ics`), gerarIcs([it], { agenda: config.agenda, urlPainel: URL_PAINEL, agora: hoje }).texto);
  console.log(`→ dados/agenda-radar-social.ics (${total} eventos)`);
  if (googleDisponivel()) {
    const r = await sincronizarGoogleAgenda(itens, { agenda: config.agenda, urlPainel: URL_PAINEL });
    console.log(`Google Agenda: ${r.criados} criados, ${r.atualizados} atualizados, ${r.erros.length} erros`);
    for (const e of r.erros) console.error(`  ${e.post}: ${e.erro}`);
    for (const it of itens) await gravarJson(arquivoPlano(it.conta.id, it.mes), it.plano);
  } else console.log('Google Agenda: sem credenciais (GOOGLE_CLIENT_ID/SECRET/REFRESH_TOKEN); importe o .ics ou configure os segredos.');
}

async function publicar() {
  let publicados = 0;
  for (const conta of config.contas) {
    if (!publicacaoDisponivel(conta)) { console.log(`@${conta.handle}: sem META_TOKEN/IG_USER_ID, nada publicado.`); continue; }
    const limitePadrao = config.publicacao?.limiteDiarioMeta ?? 50;
    let cota = await limiteDisponivel(conta).catch((e) => { console.error(`@${conta.handle}: não consegui consultar a cota diária da Meta (${e.message}); assumindo ${limitePadrao}.`); return limitePadrao; });
    for (const mes of [mesAtual(), proximoMes()]) {
      const plano = await lerPlano(conta.id, mes);
      if (!plano) continue;
      for (const post of elegiveis(plano, { agora: hoje, janelaMin: config.publicacao.janelaPublicacaoMin })) {
        if (cota <= 0) { console.error(`@${conta.handle}: cota diária da Meta esgotada; ${post.id} fica para a próxima rodada.`); break; }
        try { await publicarPost(conta, post); publicados++; cota--; console.log(`@${conta.handle}: publicado ${post.id} → ${post.publicacao.permalink}`); }
        catch (e) { console.error(`@${conta.handle}: falha em ${post.id}: ${e.message}`); }
      }
      for (const p of plano.posts.filter((p) => p.status === 'agendado')) { const m = motivoInelegivel(p, { agora: hoje, janelaMin: config.publicacao.janelaPublicacaoMin }); if (m && !/ainda não|já publicado/.test(m)) console.log(`@${conta.handle}: ${p.id} não publicado: ${m}`); }
      await gravarJson(arquivoPlano(conta.id, mes), plano);
    }
  }
  console.log(`publicar: ${publicados} post(s) publicado(s)`);
  if (publicados) await atualizarPlanosNoPainel(); // o painel mostra "publicado" na hora, sem esperar a coleta do dia seguinte
}

// Reescreve só os planejamentos dentro de painel.json / painel-<conta>.json, a partir dos planos no disco.
async function atualizarPlanosNoPainel() {
  const painel = await lerJson(join(DADOS, 'painel.json'));
  if (!painel) return;
  for (const c of painel.contas) {
    c.planejamentos = (await Promise.all([mesAtual(), proximoMes()].map((m) => lerPlano(c.id, m)))).filter(Boolean);
    c.planejamento = c.planejamentos[0] ?? null;
  }
  await gravarPainel(painel);
}

async function relatorio(painel, tipo) {
  await mkdir(RELATORIOS, { recursive: true });
  const nome = tipo === 'mensal' ? (hoje.getDate() === 1 ? `${chaveMes(mesAnterior(hoje))}-mensal.md` : `${isoLocal(hoje)}-mensal-parcial.md`) : `${isoLocal(hoje)}-semanal.md`;
  const texto = tipo === 'mensal' ? relatorioMensal(painel, hoje) : relatorioSemanal(painel, hoje);
  await writeFile(join(RELATORIOS, nome), texto);
  await writeFile(join(RELATORIOS, `ultimo-${tipo}.md`), texto);
  // Uma versão por conta, para o ambiente separado de cada uma no painel.
  for (const c of painel.contas) { const so = { ...painel, contas: [c] }; await writeFile(join(RELATORIOS, `ultimo-${tipo}-${c.id}.md`), tipo === 'mensal' ? relatorioMensal(so, hoje) : relatorioSemanal(so, hoje)); }
  console.log(`→ relatorios/${nome}`);
}

const painelAtual = async () => (await lerJson(join(DADOS, 'painel.json'))) ?? (await coletar());
const [comando, ...resto] = comandos;
switch (comando) {
  case 'coletar': await coletar(); break;
  case 'planejar': await planejar(await painelAtual(), resto); break;
  case 'agenda': await agenda(); break;
  case 'publicar': await publicar(); break;
  case 'relatorio': await relatorio(await painelAtual(), resto[0] ?? 'semanal'); break;
  case 'senha': await senha(resto); break;
  case 'tudo': {
    const p = await coletar(); await planejar(p, []); await agenda(); await relatorio(p, 'semanal');
    // O mensal fecha o mês anterior: só sai no dia 1º (a rotina do dia 1º o chama direto) ou quando pedido com --mensal.
    if (hoje.getDate() === 1 || 'mensal' in opcoes) await relatorio(p, 'mensal'); else console.log('relatorio mensal: só no dia 1º (ou com --mensal).');
    break;
  }
  default:
    console.error('Uso: cli.mjs coletar | planejar [mes ano] | agenda | publicar | relatorio semanal|mensal | senha <conta|e-mail> <nova>|--hash=... | tudo  [--simulado] [--hoje=AAAA-MM-DD] [--refazer]');
    process.exit(1);
}
