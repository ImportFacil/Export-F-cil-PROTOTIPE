// Relatórios em Markdown: semanal (3 vitórias, 3 alertas, 3 ações) e mensal (KPIs × meta, evolução, concorrência).
import { nomeFormato } from './analise/kpis.mjs';

const fmt = (n) => (n == null ? '—' : Number(n).toLocaleString('pt-BR'));
const var_ = (v) => (v == null ? '' : v > 0 ? ` (▲ ${v}%)` : v < 0 ? ` (▼ ${Math.abs(v)}%)` : ' (=)');
const meta = (valor, alvo) => (alvo == null ? '' : valor >= alvo ? ' ✅' : ' ⚠️');

export function relatorioSemanal(painel, data = new Date()) {
  const linhas = [`# Resumo semanal de Instagram — ${data.toLocaleDateString('pt-BR')}`, ''];
  for (const c of painel.contas) {
    const k = c.kpis, r = k.resumo;
    linhas.push(`## @${c.handle} — ${c.nome}`, '');
    linhas.push(`Seguidores: **${fmt(r.seguidores.valor)}**${var_(r.seguidores.variacaoPct)} · Alcance 30d: **${fmt(r.alcance.valor)}**${var_(r.alcance.variacaoPct)} · Engajamento: **${r.engajamentoPct.valor}%**${var_(r.engajamentoPct.variacaoPct)}`, '');
    linhas.push('### 3 vitórias', ...k.vitorias.slice(0, 3).map((v) => `- ${v}`), '');
    const alertas = [...k.alertas, ...c.concorrentes.alertas].slice(0, 3);
    linhas.push('### 3 alertas', ...(alertas.length ? alertas.map((a) => `- ${a.texto}`) : ['- Nenhum alerta esta semana.']), '');
    linhas.push('### 3 ações para a semana', ...acoes(c).map((a) => `- ${a}`), '');
  }
  linhas.push('---', `Gerado automaticamente pelo agente (fonte: ${painel.fonte}). Painel: ${painel.urlPainel ?? 'social/painel/index.html'}`);
  return linhas.join('\n');
}

export function relatorioMensal(painel, data = new Date()) {
  const mesNome = data.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  const linhas = [`# Relatório mensal de Instagram — ${mesNome}`, ''];
  for (const c of painel.contas) {
    const r = c.kpis.resumo;
    linhas.push(`## @${c.handle} — ${c.nome}`, '');
    linhas.push('| KPI | Resultado | Mês anterior | Meta |', '|---|---|---|---|');
    linhas.push(`| Novos seguidores | ${fmt(r.novosSeguidores.valor)}${meta(r.novosSeguidores.valor, r.novosSeguidores.meta)} | ${fmt(r.novosSeguidores.anterior)} | ${fmt(r.novosSeguidores.meta)} |`);
    linhas.push(`| Alcance | ${fmt(r.alcance.valor)}${meta(r.alcance.valor, r.alcance.meta)}${var_(r.alcance.variacaoPct)} | — | ${fmt(r.alcance.meta)} |`);
    linhas.push(`| Impressões | ${fmt(r.impressoes.valor)}${var_(r.impressoes.variacaoPct)} | — | — |`);
    linhas.push(`| Taxa de engajamento | ${r.engajamentoPct.valor}%${meta(r.engajamentoPct.valor, r.engajamentoPct.meta)}${var_(r.engajamentoPct.variacaoPct)} | — | ${r.engajamentoPct.meta}% |`);
    linhas.push(`| Visitas ao perfil | ${fmt(r.visitasPerfil.valor)}${var_(r.visitasPerfil.variacaoPct)} | — | — |`);
    linhas.push(`| Salvamentos / compartilhamentos | ${fmt(r.salvos.valor)} / ${fmt(r.compartilhamentos.valor)} | — | — |`);
    linhas.push(`| Posts publicados | ${r.postsPublicados.valor}${meta(r.postsPublicados.valor, r.postsPublicados.meta)} | — | ${r.postsPublicados.meta} |`, '');
    linhas.push('### Desempenho por formato', '| Formato | Engajamento médio | Alcance médio | Posts |', '|---|---|---|---|');
    for (const f of c.kpis.porFormato) linhas.push(`| ${nomeFormato(f.chave)} | ${f.valor}% | ${fmt(f.alcanceMedio)} | ${f.n} |`);
    linhas.push('', `Melhores dias: ${c.kpis.porDia.slice(0, 3).map((d) => d.chave).join(', ')} · Melhores horários: ${c.kpis.porHora.slice(0, 3).map((h) => `${h.chave}h`).join(', ')}`, '');
    linhas.push('### Top 5 posts', ...c.kpis.ranking.slice(0, 5).map((p) => `${p.posicao}. **${p.tema}** (${nomeFormato(p.formato)}, ${p.diaSemana} ${p.hora}h) — ${p.taxaPct}% · alcance ${fmt(p.alcance)} · ${p.motivo}`), '');
    const cc = c.concorrentes;
    linhas.push('### Concorrência', `Posição em engajamento: **${cc.posicao}º de ${cc.total}** (sua taxa ${cc.propria.engajamentoPct}% × média do grupo ${cc.mediaSetor}%).`, '', '| Conta | Seguidores | Posts/semana | Engajamento | Formato forte |', '|---|---|---|---|---|');
    linhas.push(`| **@${cc.propria.handle}** | ${fmt(cc.propria.seguidores)} | ${cc.propria.postsSemana} | ${cc.propria.engajamentoPct}% | ${nomeFormato(c.kpis.porFormato[0]?.chave)} |`);
    for (const x of cc.lista) linhas.push(`| @${x.handle} | ${fmt(x.seguidores)} | ${x.postsSemana} | ${x.engajamentoPct}% | ${x.formatoTop?.nome ?? '—'} |`);
    linhas.push('', ...cc.licoes.map((l) => `- ${l}`), '');
    linhas.push('### Tendências para o próximo mês', ...c.tendencias.datas.slice(0, 4).map((d) => `- ${d.data}: ${d.nome}`), ...c.tendencias.temas.slice(0, 3).map((t) => `- ${t.tema} (${t.forca})`), '');
  }
  linhas.push('---', `Gerado automaticamente pelo agente (fonte: ${painel.fonte}).`);
  return linhas.join('\n');
}

export function acoes(c) {
  const a = [];
  const f = c.kpis.porFormato[0];
  if (f) a.push(`Publicar pelo menos ${Math.ceil(c.metas.postsSemana / 2)} ${nomeFormato(f.chave).toLowerCase()} esta semana, nos horários ${c.kpis.porHora.slice(0, 2).map((h) => `${h.chave}h`).join(' e ')}.`);
  const t = c.tendencias.temas[0];
  if (t) a.push(`Testar a tendência "${t.tema}".`);
  const d = c.tendencias.datas[0];
  if (d) a.push(`Preparar o post de ${d.nome} (${d.data}, em ${d.emDias} dias).`);
  const alerta = c.concorrentes.alertas[0];
  if (alerta && a.length < 3) a.push(`Estudar o post de @${alerta.concorrente} que estourou e adaptar o tema.`);
  return a.slice(0, 3);
}
