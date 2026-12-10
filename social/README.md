# Radar Social — agente de Instagram

Agente que acompanha **@distribuidoramodesto** (Modesto Distribuidora: segurança eletrônica e acesso digital, distribuição
B2B com 18 filiais em MG, RJ e SP) e **@perimetralseguranca** (Perimetral Segurança, empresa do Grupo Modesto: segurança
patrimonial e perimetral). Coleta métricas, compara com concorrentes do Sudeste, levanta tendências, planeja o mês com
3 opções de arte por post, leva o cronograma ao Google Agenda, publica depois da aprovação e escreve os relatórios.
Tudo em rotinas automáticas, com um painel próprio.

**▶ Painel (protótipo, dados simulados): https://importfacil.github.io/Export-F-cil-PROTOTIPE/social/painel/**

## O que tem nesta pasta

| Pasta | Conteúdo |
| --- | --- |
| `agente/` | O agente em Node (sem dependências). `cli.mjs` é a porta de entrada; `config.json` tem o grupo (filiais), as contas, metas, pilares, concorrentes, e-mail, agenda e regras de publicação |
| `agente/fontes/` | De onde vêm os dados: `instagram-graph.mjs` (API oficial da Meta) e `simulado.mjs` (90 dias plausíveis, para o protótipo e os testes) |
| `agente/analise/` | `kpis.mjs`, `concorrentes.mjs`, `tendencias.mjs`, `planejamento.mjs` (calendário + aprovação) e `artes.mjs` (3 opções de arte por post, com prévia em SVG e briefing) |
| `agente/integracoes/` | `agenda.mjs` (arquivo `.ics` e sincronização com o Google Agenda) e `instagram-publicar.mjs` (publicação pela Graph API só de posts aprovados e agendados) |
| `agente/relatorios.mjs` | Resumo semanal (3 vitórias, 3 alertas, 3 ações) e relatório mensal (KPIs × meta, formatos, top 5, concorrência) |
| `dados/` | Saída do agente: `painel.json`, `planejamento-<conta>-AAAA-MM.json`, `agenda-*.ics` e, vindos do painel, `aprovacoes-<conta>-AAAA-MM.json` |
| `artes/<conta>/AAAA-MM/` | Prévias das artes (`<post>-1.svg`, `-2`, `-3`), uma por opção |
| `relatorios/` | Relatórios em Markdown, um por data, e `ultimo-semanal.md` / `ultimo-mensal.md` |
| `painel/` | Painel estático (`index.html` + `assets/`), publicado no GitHub Pages. Visual do template **Finance Tracker** (Preline Pro, Tailwind CSS) com o mês do **Calendar App** no cronograma |
| `../.github/workflows/social.yml` | As rotinas agendadas |

## Rodar

```bash
node social/agente/cli.mjs tudo --simulado
```

Depois abra `social/painel/index.html` servido por qualquer servidor estático a partir de `social/`
(por exemplo `npx http-server social`), ou veja no GitHub Pages depois do push.

Comandos: `coletar`, `planejar [mes ano]`, `agenda`, `publicar`, `relatorio semanal`, `relatorio mensal`, `tudo`.
Opções: `--simulado` (ignora o token), `--hoje=AAAA-MM-DD` (fixa a data; útil em testes). Testes: `node --test social/agente/test/*.test.mjs`.

O painel usa o Tailwind já compilado do Preline Pro (`painel/assets/css/main.min.css`), o JS do Preline e o ApexCharts, copiados do
pacote de templates; não há etapa de build. Como o CSS compilado só traz as classes que os templates usam, uma classe nova do Tailwind
que não exista lá não terá efeito: nesses casos o painel usa estilo inline (por exemplo `grid-template-columns` e `aspect-ratio`).

## Os módulos

1. **Desempenho das contas** — seguidores, novos seguidores, alcance, impressões, visitas ao perfil, cliques, salvamentos e
   compartilhamentos nos últimos 30 dias, comparados aos 30 anteriores e à meta. Melhor formato, dia e faixa de horário.
   Ranking de todos os posts dos últimos 90 dias com o motivo de cada posição.
2. **Concorrência** — 7 a 8 contas por marca, escolhidas por pesquisa na web com foco no Sudeste (lista e justificativa no
   `config.json`): frequência, engajamento público, formato forte, mix de formatos, temas das publicações de destaque e
   alerta de post fora da curva (≥ 2,5× a mediana da própria conta).
3. **Radar de tendências** — datas comemorativas dos próximos 60 dias (inclui Dia do Vigilante, do Síndico, do Porteiro,
   do Eletricista e do Comerciante) e temas/formatos em alta por segmento, cada um já traduzido em uma ideia de post, mais hashtags.
4. **Relatórios** — semanal e mensal, em Markdown (ficam no repositório, aparecem no painel e vão por e-mail para
   novosnegocios@distribuidoramodesto.com.br quando o SMTP estiver configurado).
5. **Planejamento e artes** — calendário do mês seguinte com tema, formato, horário, legenda e hashtags por post, montado a
   partir do melhor formato (metade dos posts), dos melhores dias e horários, dos pilares, das tendências e das datas.
   Cada post nasce com **3 opções de arte** (produto em destaque, número grande, cena real), com prévia em SVG e um briefing
   pronto para o designer ou para um gerador de imagem.
6. **Aprovação, agenda e publicação** — no painel a equipe aprova o post, escolhe a arte, ajusta legenda e horário e marca
   como agendado. O botão **Exportar aprovações** gera `aprovacoes-<conta>-AAAA-MM.json`; salvo em `social/dados/` e
   commitado, o agente aplica as decisões, atualiza o Google Agenda e, no horário, publica pela Graph API.
   O botão **Google Agenda (.ics)** baixa o cronograma para importar na agenda; com as credenciais do Google o agente cria
   e atualiza os eventos sozinho (um evento por post, lembretes 1 dia e 1 hora antes).

Fluxo de status de cada post: `proposto → aprovado → arte escolhida → agendado → publicado`. Nada é publicado sem passar por
`agendado`, ter uma arte escolhida com URL pública e estar dentro da janela de 90 minutos do horário marcado.

## Rotinas (`social.yml`)

| Quando (Brasília) | Tarefa |
| --- | --- |
| Todo dia, 7h23 | `coletar`: atualiza `dados/painel.json` e o painel |
| Segunda, 8h41 | `relatorio semanal` (+ e-mail, se o SMTP estiver configurado) |
| Dia 25, 9h37 | `planejar`: calendário do mês seguinte com as artes, depois `agenda` |
| Dia 1º, 9h19 | `relatorio mensal` (+ e-mail) |
| A cada hora, 7h às 20h | `publicar`: posts aprovados e agendados que chegaram no horário (só faz algo com `META_TOKEN`) |
| A cada push de `dados/aprovacoes-*.json` | `tudo`: aplica as decisões da equipe e atualiza a agenda |

O workflow grava a saída no próprio repositório, como o `ncm.yml` faz com a tabela NCM. Também roda à mão em Actions
(escolhendo a tarefa) e a cada push que mude o agente.

## Fontes de dados e seus limites

| Dado | Fonte | Observação |
| --- | --- | --- |
| Métricas das próprias contas (alcance, impressões, visitas, seguidores, salvos, compartilhamentos) | Instagram Graph API | Só para **conta Profissional ligada a uma Página do Facebook**, com token de longa duração |
| Concorrentes | Graph API, *Business Discovery* | Só o que é público: seguidores, posts, curtidas, comentários. **Alcance de terceiros não existe** em nenhuma ferramenta; o painel usa (curtidas + comentários) ÷ seguidores para comparar todo mundo na mesma régua |
| Tendências e áudios em alta | Pesquisa na web pelo agente, gravada em `dados/tendencias-pesquisa.json` | A Meta não libera por API. Enquanto a pesquisa não roda, vale a base curada em `tendencias.mjs` |
| Datas comemorativas | Base em `tendencias.mjs` | Editável; feiras do setor (ISC Brasil, Exposec) entram quando a data do ano for confirmada |
| Filiais e marcas | Site da Modesto (`config.json` → `grupo`) | 18 unidades consultadas em 10/12/2026 |

Até os segredos existirem, o agente usa a fonte simulada e o painel avisa ("dados simulados") no topo.

## Como ligar os dados reais

1. No Meta Business, confirmar que as duas contas são Profissionais e estão ligadas a uma Página; criar um app com os
   escopos `instagram_basic`, `instagram_manage_insights`, `instagram_content_publish`, `pages_read_engagement`; gerar um token de longa duração.
2. Guardar nos segredos do repositório: `META_TOKEN`, `IG_USER_ID_MODESTO`, `IG_USER_ID_PERIMETRAL`.
3. Para o e-mail: `SMTP_SERVIDOR`, `SMTP_USUARIO`, `SMTP_SENHA` (e `EMAIL_RELATORIOS`, se o destino mudar).
4. Para o Google Agenda: criar um projeto no Google Cloud com a Calendar API, um cliente OAuth e um refresh token da conta
   que tem a agenda; guardar `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN` e `GOOGLE_AGENDA_ID`
   (o id da agenda "Radar Social"; sem ele, usa a agenda principal). Até lá, importe o `.ics` do painel.
5. Para publicar, a arte final precisa de uma URL pública (a Graph API baixa a imagem ou o vídeo de lá): o campo `url` de
   cada opção em `planejamento-*.json`. Fase 3: render automático das artes (Orshot ou Canva) a partir do briefing.
6. Rodar o workflow à mão com a tarefa `tudo`. O painel passa a mostrar "dados oficiais".

## Fases

| Fase | Entrega | Situação |
| --- | --- | --- |
| 1 | Agente, painel com KPIs, ranking e relatórios; fonte simulada | **pronta** |
| 2 | Segmentos, filiais e concorrentes reais; e-mail de destino; 3 artes por post; aprovação no painel; `.ics` e Google Agenda; publicação após aprovação (código pronto, aguarda acessos) | **pronta no código; dados reais dependem dos segredos** |
| 3 | Render automático das artes com a identidade visual (Orshot/Canva) e upload para URL pública; pesquisa semanal de tendências na web; aprovações sem passar por commit (formulário ou pequeno backend) | próxima |

## Pontos a confirmar

- O site da Modesto aponta para **instagram.com/modestodistribuidora**, e o pedido cita **@distribuidoramodesto**. O agente
  usa `@distribuidoramodesto`; se o @ oficial for o outro, basta trocar `handle` no `config.json`.
- A Perimetral Segurança não tem site ou página própria encontrada; no site da Modesto aparece como marca das concertinas e
  na linha do tempo (2020). Os pilares e temas foram definidos pela descrição "segurança patrimonial e perimetral".
- Os @ dos concorrentes vieram de busca na web (perfis públicos); conferir antes de ligar a coleta real.
