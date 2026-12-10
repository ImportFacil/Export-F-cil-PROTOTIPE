# Radar Social — agente de Instagram

Agente que acompanha **@distribuidoramodesto** e **@perimetralseguranca**: coleta métricas, compara com concorrentes,
levanta tendências, planeja o mês e escreve os relatórios. Tudo em rotinas automáticas, com um painel próprio.

**▶ Painel (protótipo, dados simulados): https://importfacil.github.io/Export-F-cil-PROTOTIPE/social/painel/**

## O que tem nesta pasta

| Pasta | Conteúdo |
| --- | --- |
| `agente/` | O agente em Node (sem dependências). `cli.mjs` é a porta de entrada; `config.json` tem as contas, metas, pilares e concorrentes |
| `agente/fontes/` | De onde vêm os dados: `instagram-graph.mjs` (API oficial da Meta) e `simulado.mjs` (90 dias plausíveis, para o protótipo e os testes) |
| `agente/analise/` | `kpis.mjs` (alcance, engajamento, melhor formato/dia/hora, ranking), `concorrentes.mjs`, `tendencias.mjs`, `planejamento.mjs` |
| `agente/relatorios.mjs` | Resumo semanal (3 vitórias, 3 alertas, 3 ações) e relatório mensal (KPIs × meta, formatos, top 5, concorrência) |
| `dados/` | Saída do agente: `painel.json` (o que o painel lê) e `planejamento-<conta>-AAAA-MM.json` |
| `relatorios/` | Relatórios em Markdown, um por data, e `ultimo-semanal.md` / `ultimo-mensal.md` |
| `painel/` | Painel estático (`index.html` + `assets/`), publicado no GitHub Pages junto com o resto do repositório. Visual do template **Finance Tracker** (Preline Pro, Tailwind CSS) com o mês do **Calendar App** no cronograma |
| `../.github/workflows/social.yml` | As rotinas agendadas |

## Rodar

```bash
node social/agente/cli.mjs tudo --simulado
```

Depois abra `social/painel/index.html` servido por qualquer servidor estático a partir de `social/`
(por exemplo `npx http-server social`), ou veja no GitHub Pages depois do push.

O painel usa o Tailwind já compilado do Preline Pro (`painel/assets/css/main.min.css`), o JS do Preline e o ApexCharts, copiados do
pacote de templates; não há etapa de build. Como o CSS compilado só traz as classes que os templates usam, uma classe nova do Tailwind
que não exista lá não terá efeito: nesses casos o painel usa estilo inline (por exemplo `grid-template-columns`).

Comandos: `coletar`, `planejar [mes ano]`, `relatorio semanal`, `relatorio mensal`, `tudo`.
Opções: `--simulado` (ignora o token), `--hoje=AAAA-MM-DD` (fixa a data; útil em testes). Testes: `node --test social/agente/test/*.test.mjs`.

## Os cinco módulos

1. **Desempenho das contas** — seguidores, novos seguidores, alcance, impressões, visitas ao perfil, cliques, salvamentos e
   compartilhamentos nos últimos 30 dias, comparados aos 30 anteriores e à meta. Melhor formato, dia e faixa de horário.
   Ranking de todos os posts dos últimos 90 dias com o motivo de cada posição.
2. **Concorrência** — 5 contas por marca (editáveis no `config.json`): frequência, engajamento público, formato forte, mix de
   formatos, temas das publicações de destaque e alerta de post fora da curva (≥ 2,5× a mediana da própria conta).
3. **Radar de tendências** — datas comemorativas dos próximos 60 dias e temas/formatos em alta por segmento, cada um já
   traduzido em uma ideia de post para a marca, mais hashtags recomendadas.
4. **Relatórios** — semanal e mensal, em Markdown (ficam no repositório, aparecem no painel e podem ir por e-mail).
5. **Planejamento** — calendário do mês seguinte com tema, formato, horário, legenda e hashtags por post, montado a partir do
   melhor formato (metade dos posts), dos melhores dias e horários, dos pilares da marca, das tendências e das datas.
   No painel cada post tem status (proposto → aprovado → arte pronta → agendado → publicado) e botão de copiar a legenda.

## Rotinas (`social.yml`)

| Quando (Brasília) | Tarefa |
| --- | --- |
| Todo dia, 7h23 | `coletar`: atualiza `dados/painel.json` e o painel |
| Segunda, 8h41 | `relatorio semanal` (+ e-mail, se o SMTP estiver configurado) |
| Dia 25, 9h37 | `planejar`: calendário do mês seguinte, para aprovação no painel |
| Dia 1º, 9h19 | `relatorio mensal` (+ e-mail) |

O workflow grava a saída no próprio repositório, como o `ncm.yml` faz com a tabela NCM. Também roda à mão em Actions
(escolhendo a tarefa) e a cada push que mude o agente.

## Fontes de dados e seus limites

| Dado | Fonte | Observação |
| --- | --- | --- |
| Métricas das próprias contas (alcance, impressões, visitas, seguidores, salvos, compartilhamentos) | Instagram Graph API | Só para **conta Profissional ligada a uma Página do Facebook**, com token de longa duração |
| Concorrentes | Graph API, *Business Discovery* | Só o que é público: seguidores, posts, curtidas, comentários. **Alcance de terceiros não existe** em nenhuma ferramenta; o painel usa (curtidas + comentários) ÷ seguidores para comparar todo mundo na mesma régua |
| Tendências e áudios em alta | Pesquisa na web pelo agente, gravada em `dados/tendencias-pesquisa.json` | A Meta não libera por API. Enquanto a pesquisa não roda, vale a base curada em `tendencias.mjs` |
| Datas comemorativas | Base em `tendencias.mjs` | Editável |

Até os segredos existirem, o agente usa a fonte simulada e o painel avisa ("dados simulados") no topo.

## Como ligar os dados reais

1. No Meta Business, confirmar que as duas contas são Profissionais e estão ligadas a uma Página; criar um app com os
   escopos `instagram_basic`, `instagram_manage_insights`, `pages_read_engagement`; gerar um token de longa duração.
2. Guardar nos segredos do repositório: `META_TOKEN`, `IG_USER_ID_MODESTO`, `IG_USER_ID_PERIMETRAL`.
3. Para o e-mail: `SMTP_SERVIDOR`, `SMTP_USUARIO`, `SMTP_SENHA`, `EMAIL_RELATORIOS`.
4. Rodar o workflow à mão com a tarefa `tudo`. O painel passa a mostrar "dados oficiais".

## Fases

| Fase | Entrega | Situação |
| --- | --- | --- |
| 1 | Agente, painel com KPIs, ranking e relatórios; fonte simulada | **pronta (este protótipo)** |
| 2 | Dados reais pela Graph API; pesquisa semanal de tendências na web; e-mail dos relatórios | precisa dos acessos acima |
| 3 | Cronograma no Google Agenda; artes no Canva/Orshot a partir do planejamento; agendamento dos posts após aprovação | depois da fase 2 |

## Decisões em aberto

- Segmento exato e região de cada marca (ajusta pilares, temas e datas no `config.json` e em `tendencias.mjs`).
- Os @ reais dos concorrentes (os do `config.json` são exemplos).
- E-mail de destino dos relatórios e se o cronograma vai para o Google Agenda.
- Se o agente só planeja e cria as artes ou também agenda a publicação depois da aprovação.
