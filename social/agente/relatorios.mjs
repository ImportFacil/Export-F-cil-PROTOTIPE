// Relatórios em Markdown: semanal (3 vitórias, 3 alertas, 3 ações) e mensal (KPIs × meta, evolução, concorrência).
// Números em pt-BR (vírgula decimal), datas dd/mm/aaaa, e as duas réguas de engajamento sempre nomeadas.
import { nomeFormato } from './analise/kpis.mjs';
import { fmtNum, fmtPct, fmtDec, dataBR, nomeMes, mesAnterior, emDiasTexto, isoLocal } from './util.mjs';

const var_ = (v) => (v == null ? '' : v > 0 ? ` (▲ ${fmtPct(v)})` : v < 0 ? ` (▼ ${fmtPct(Math.abs(v))})` : ' (=)');
const varPp = (pp) => (pp == null ? '' : pp > 0 ? ` (▲ ${fmtDec(pp)} p.p.)` : pp < 0 ? ` (▼ ${fmtDec(Math.abs(pp))} p.p.)` : ' (=)');
const meta = (valor, alvo) => (alvo == null ? '' : valor >= alvo ? ' ✅' : ' ⚠️');
const DIA = { dom: 'dom', seg: 'seg', ter: 'ter', qua: 'qua', qui: 'qui', sex: 'sex', sab: 'sáb' };
const aspas = (t) => `"${String(t).replace(/"/g, "'")}"`;

export function relatorioSemanal(painel, data = new Date()) {
  const linhas = [`# Resumo semanal de Instagram — ${data.toLocaleDateString('pt-BR')}`, '', 'Métricas dos últimos 30 dias comparadas aos 30 dias anteriores; melhor post e concorrência nos últimos 90 dias.', ''];
  for (const c of painel.contas) {
    const k = c.kpis, r = k.resumo;
    linhas.push(`## @${c.handle} — ${c.nome}`, '');
    linhas.push(`Seguidores: **${fmtNum(r.seguidores.valor)}** (+${fmtNum(r.novosSeguidores.valor)} em 30 dias) · Alcance 30d: **${fmtNum(r.alcance.valor)}**${var_(r.alcance.variacaoPct)} · Engajamento sobre alcance: **${fmtPct(r.engajamentoPct.valor)}**${varPp(r.engajamentoPct.variacaoPp)}`, '');
    linhas.push('### 3 vitórias', ...k.vitorias.slice(0, 3).map((v) => `- ${v}`), '');
    const proprios = k.alertas.slice(0, 3);
    linhas.push('### 3 alertas', ...(proprios.length ? proprios.map((a) => `- ${a.texto}`) : ['- Nenhum alerta esta semana.']), '');
    const radar = c.concorrentes.alertas.slice(0, 2);
    if (radar.length) linhas.push('### Radar da concorrência', ...radar.map((a) => `- ${a.texto}`), '');
    linhas.push('### 3 ações para a semana', ...acoes(c).map((a) => `- ${a}`), '');
  }
  linhas.push('---', `Gerado automaticamente pelo agente (fonte: ${painel.fonte === 'simulado' ? 'dados simulados' : painel.fonte}). Painel: ${painel.urlPainel ?? 'social/painel/index.html'}`);
  return linhas.join('\n');
}

export function relatorioMensal(painel, data = new Date()) {
  // Cobre os 30 dias anteriores à data. No dia 1º isso é o mês que fechou e o título leva o nome do mês;
  // em qualquer outro dia o título diz a janela real, para não rotular 30 dias quaisquer como um mês.
  const mes = mesAnterior(data);
  const fim = new Date(data); fim.setDate(fim.getDate() - 1);
  const ini = new Date(data); ini.setDate(ini.getDate() - 30);
  const titulo = data.getDate() === 1 ? nomeMes(mes) : `30 dias até ${dataBR(isoLocal(fim))}`;
  const linhas = [`# Relatório mensal de Instagram — ${titulo}`, '', `Janela: ${dataBR(isoLocal(ini))} a ${dataBR(isoLocal(fim))} (30 dias), comparada aos 30 dias anteriores. Formatos, melhor horário e top 5 consideram os últimos 90 dias.`, ''];
  for (const c of painel.contas) {
    const r = c.kpis.resumo;
    linhas.push(`## @${c.handle} — ${c.nome}`, '');
    linhas.push('| KPI | Resultado | 30 dias anteriores | Meta |', '|---|---|---|---|');
    linhas.push(`| Novos seguidores | ${fmtNum(r.novosSeguidores.valor)}${meta(r.novosSeguidores.valor, r.novosSeguidores.meta)} | ${fmtNum(r.novosSeguidores.anterior)} | ${fmtNum(r.novosSeguidores.meta)} |`);
    linhas.push(`| Alcance | ${fmtNum(r.alcance.valor)}${meta(r.alcance.valor, r.alcance.meta)}${var_(r.alcance.variacaoPct)} | ${fmtNum(r.alcance.anterior)} | ${fmtNum(r.alcance.meta)} |`);
    linhas.push(`| Impressões | ${fmtNum(r.impressoes.valor)}${var_(r.impressoes.variacaoPct)} | ${fmtNum(r.impressoes.anterior)} | — |`);
    linhas.push(`| Engajamento sobre alcance | ${fmtPct(r.engajamentoPct.valor)}${meta(r.engajamentoPct.valor, r.engajamentoPct.meta)}${varPp(r.engajamentoPct.variacaoPp)} | ${fmtPct(r.engajamentoPct.anterior)} | ${fmtPct(r.engajamentoPct.meta)} |`);
    linhas.push(`| Visitas ao perfil | ${fmtNum(r.visitasPerfil.valor)}${var_(r.visitasPerfil.variacaoPct)} | ${fmtNum(r.visitasPerfil.anterior)} | — |`);
    linhas.push(`| Salvamentos / compartilhamentos | ${fmtNum(r.salvos.valor)} / ${fmtNum(r.compartilhamentos.valor)} | ${fmtNum(r.salvos.anterior)} / ${fmtNum(r.compartilhamentos.anterior)} | — |`);
    linhas.push(`| Posts publicados | ${r.postsPublicados.valor}${meta(r.postsPublicados.valor, r.postsPublicados.meta)} | ${r.postsPublicados.anterior} | ${r.postsPublicados.meta} |`, '');
    linhas.push('Engajamento sobre alcance = (curtidas + comentários + salvamentos + compartilhamentos) ÷ alcance, média dos posts. É a régua interna; a comparação com concorrentes usa outra régua, explicada abaixo.', '');
    linhas.push('### Desempenho por formato (90 dias)', '| Formato | Engajamento sobre alcance | Alcance médio | Posts |', '|---|---|---|---|');
    for (const f of c.kpis.porFormato) linhas.push(`| ${nomeFormato(f.chave)} | ${fmtPct(f.valor)} | ${fmtNum(f.alcanceMedio)} | ${f.n} |`);
    linhas.push('', `Melhores dias por alcance médio: ${c.kpis.porDia.slice(0, 3).map((d) => `${DIA[d.chave] ?? d.chave} (${d.n} posts)`).join(', ')} · Melhores horários: ${c.kpis.porHora.slice(0, 3).map((h) => `${h.chave}h`).join(', ') || 'ainda sem base suficiente'}`, '');
    linhas.push('### Top 5 posts (90 dias)', ...c.kpis.ranking.slice(0, 5).map((p) => `${p.posicao}. **${p.tema}** (${nomeFormato(p.formato)}, ${DIA[p.diaSemana] ?? p.diaSemana} ${p.hora}h) — ${fmtPct(p.taxaPct)} · alcance ${fmtNum(p.alcance)} · ${p.motivo}`), '');
    const cc = c.concorrentes;
    linhas.push('### Concorrência (90 dias)', `Régua pública, igual para todos: (curtidas + comentários) ÷ seguidores, média por post. Alcance de terceiros não é público.`, '', `Posição em engajamento público: **${cc.posicao}º de ${cc.total}** (sua taxa ${fmtPct(cc.propria.engajamentoPct)} vs média do grupo ${fmtPct(cc.mediaSetor)}).`, '', '| Conta | Seguidores | Posts/semana | Engajamento público | Formato forte |', '|---|---|---|---|---|');
    linhas.push(`| **@${cc.propria.handle}** | ${fmtNum(cc.propria.seguidores)} | ${fmtDec(cc.propria.postsSemana)} | ${fmtPct(cc.propria.engajamentoPct)} | ${nomeFormato(c.kpis.porFormato[0]?.chave) ?? '—'} |`);
    for (const x of cc.lista) linhas.push(`| @${x.handle} | ${fmtNum(x.seguidores)} | ${fmtDec(x.postsSemana)} | ${fmtPct(x.engajamentoPct)} | ${x.formatoTop?.nome ?? '—'} |`);
    if (cc.semDados?.length) linhas.push('', `Sem dados nesta rodada: ${cc.semDados.map((x) => `@${x.handle}`).join(', ')} (perfil privado, não profissional ou erro da API).`);
    linhas.push('', ...cc.licoes.map((l) => `- ${l}`), '');
    const datasProx = c.tendencias.datas.filter((d) => d.data.startsWith(isoLocal(new Date(data.getFullYear(), data.getMonth(), 1)).slice(0, 7)) || d.data > isoLocal(data));
    linhas.push('### Tendências para as próximas semanas', ...datasProx.slice(0, 4).map((d) => `- ${dataBR(d.data)}: ${d.nome} (${emDiasTexto(d.emDias)})`), ...c.tendencias.temas.slice(0, 3).map((t) => `- ${t.tema} (força ${t.forca === 'media' ? 'média' : t.forca})`), '');
  }
  linhas.push('---', `Gerado automaticamente pelo agente (fonte: ${painel.fonte === 'simulado' ? 'dados simulados' : painel.fonte}).`);
  return linhas.join('\n');
}

export function acoes(c) {
  const a = [];
  const f = c.kpis.porFormato[0];
  const horas = c.kpis.porHora.slice(0, 2).map((h) => `${h.chave}h`);
  if (f) a.push(`Publicar pelo menos ${Math.ceil(c.metas.postsSemana / 2)} ${nomeFormato(f.chave).toLowerCase()} esta semana${horas.length ? `, nos horários ${horas.join(' e ')}` : ''}.`);
  const t = c.tendencias.temas[0];
  if (t) a.push(`Testar a tendência ${aspas(t.tema)}.`);
  const d = c.tendencias.datas.find((x) => x.emDias >= 2) ?? c.tendencias.datas[0];
  if (d) a.push(`Preparar o post de ${aspas(d.nome)} (${dataBR(d.data)}, ${emDiasTexto(d.emDias)}).`);
  const alerta = c.concorrentes.alertas[0];
  if (alerta && a.length < 3) a.push(`Estudar o post de @${alerta.concorrente} que estourou e adaptar o tema.`);
  return a.slice(0, 3);
}
