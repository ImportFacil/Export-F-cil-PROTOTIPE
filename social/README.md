# Insta Painel — agente de Instagram

Agente que acompanha **@modestodistribuidora** (Modesto Distribuidora: segurança eletrônica e acesso digital, distribuição
B2B com 18 filiais em MG, RJ e SP) e **@perimetralseguranca** (Perimetral Segurança, empresa do Grupo Modesto: segurança
patrimonial e perimetral). Coleta métricas, compara com concorrentes do Sudeste, levanta tendências, planeja o mês com
3 opções de arte por post, leva o cronograma ao Google Agenda, publica depois da aprovação e escreve os relatórios.
Tudo em rotinas automáticas, com um painel próprio.

**▶ Painel (protótipo, dados simulados): https://importfacil.github.io/Export-F-cil-PROTOTIPE/social/painel/**

## O que tem nesta pasta

| Pasta | Conteúdo |
| --- | --- |
| `agente/` | O agente em Node (sem dependências). `cli.mjs` é a porta de entrada; `config.json` tem o grupo (filiais), as contas, metas, pilares, concorrentes, e-mail, agenda e regras de publicação; `util.mjs` concentra datas no fuso de São Paulo, formatação pt-BR e datas móveis (Carnaval, Black Friday) |
| `agente/fontes/` | De onde vêm os dados: `instagram-graph.mjs` (API oficial da Meta) e `simulado.mjs` (90 dias plausíveis, para o protótipo e os testes) |
| `agente/analise/` | `kpis.mjs`, `concorrentes.mjs`, `tendencias.mjs`, `planejamento.mjs` (calendário + aprovação) e `artes.mjs` (3 opções de arte por post, com prévia em SVG e briefing) |
| `agente/integracoes/` | `agenda.mjs` (arquivo `.ics` e sincronização com o Google Agenda) e `instagram-publicar.mjs` (publicação pela Graph API só de posts aprovados e agendados) |
| `agente/relatorios.mjs` | Resumo semanal (3 vitórias, 3 alertas, 3 ações) e relatório mensal (KPIs × meta, formatos, top 5, concorrência) |
| `dados/` | Saída do agente: `painel.json` (tudo), `painel-<conta>.json` (um ambiente por conta), `acessos.json` (e-mail e hash de senha de cada conta), `planejamento-<conta>-AAAA-MM.json`, `agenda-*.ics` e, vindos do painel, `aprovacoes-<conta>-AAAA-MM.json` |
| `artes/<conta>/AAAA-MM/` | Prévias das artes (`<post>-1.svg`, `-2`, `-3`), uma por opção |
| `relatorios/` | Relatórios em Markdown, um por data, e `ultimo-semanal.md` / `ultimo-mensal.md` |
| `painel/` | Painel estático (`login.html` + `index.html` + `assets/`), publicado no GitHub Pages. Visual do template **Finance Tracker** (Preline Pro, Tailwind CSS), barra lateral no modelo offcanvas com acordeão (uma sanfona por conta, seções como subitens), a **Visão geral** no modelo **CMS Admin** (cartão de tela inteira com comparativo de 30 dias, melhores posts e coluna lateral de perfil, metas e insights) e o mês do **Calendar App** no cronograma |
| `../.github/workflows/social.yml` | As rotinas agendadas |

## Rodar

```bash
node social/agente/cli.mjs tudo --simulado
```

Depois abra `social/painel/index.html` servido por qualquer servidor estático a partir de `social/`
(por exemplo `npx http-server social`), ou veja no GitHub Pages depois do push.

Comandos: `coletar`, `planejar [mes ano]`, `agenda`, `publicar`, `relatorio semanal`, `relatorio mensal`, `tudo`
(em `tudo`, o relatório mensal só sai no dia 1º ou com `--mensal`; fora do dia 1º o arquivo recebe o sufixo `-parcial`).
Opções: `--simulado` (ignora o token), `--hoje=AAAA-MM-DD` (fixa a data; útil em testes), `--refazer` (regenera um plano que já existe,
preservando status, arte escolhida, URLs de arte e publicações por id de post; um post já aprovado, agendado ou publicado cuja data
saiu do plano novo é mantido). Sem `--refazer`, um plano existente nunca é descartado.
Testes: `node --test social/agente/test/*.test.mjs` (passam em qualquer fuso da máquina).

O painel mostra o mês em curso e o seguinte (quando já planejado), com um seletor de mês no Cronograma.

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
6. **Galeria** — os posts com mais e menos engajamento (feed, Reels e o que mais a conta publicar), em formato de vitrine:
   o campeão e o lanterna em cartão grande, os demais com miniatura, posição, data, taxa (a dos piores riscada contra a média
   da conta), estrelas pela posição no ranking e o motivo. O coração guarda o post como referência para os próximos.
   Até a Graph API trazer a imagem real de cada post (`thumbnail_url`/`media_url`), a galeria usa referências reais e públicas do
   site da Modesto, gravadas em `dados/referencias.json`: 130 produtos do catálogo (CFTV, alarmes, controle de acesso,
   automatizadores, concertinas, cercas elétricas) e os banners de campanha (JFL, automatizador DR Pulse, Perimetral, Natal 2026),
   ligados a cada tema de post. Cada referência é composta como peça de feed na identidade da marca (fundo na cor, a foto
   original do produto com o fundo branco sobre um cartão branco, todo o espaço da imagem em cinza claro, título, @ da conta e CTA na cor da marca; `FUNDO_BRANCO = True` e `FUNDO_CINZA = True` são o padrão) e salva em `social/referencias/`, com uma versão "limpa" para o cartão
   grande; o endereço original de cada imagem fica em `imagemOriginal`. Script de composição: `social/agente/compor-referencias.py`.
7. **Aprovação, agenda e publicação** — no painel a equipe aprova o post, escolhe a arte, ajusta legenda e horário e marca
   como agendado. O botão **Exportar aprovações** gera `aprovacoes-<conta>-AAAA-MM.json`; salvo em `social/dados/` e
   commitado, o agente aplica as decisões, atualiza o Google Agenda e, no horário, publica pela Graph API.
   O botão **Google Agenda (.ics)** baixa o cronograma para importar na agenda; com as credenciais do Google o agente cria
   e atualiza os eventos sozinho (um evento por post, lembretes 1 dia e 1 hora antes).

Fluxo de status de cada post: `proposto → aprovado → arte escolhida → agendado → publicado`. O status só avança (uma aprovação
antiga nunca rebaixa um post, e um post publicado não muda; no painel, "agendado" só pode ser escolhido depois da arte). Nada é
publicado sem passar por `agendado`, ter uma arte escolhida com URL pública em JPEG/PNG (MP4 para Reels; a Meta não aceita SVG),
estar dentro da janela de 90 minutos do horário marcado e ainda não ter sido publicado. Carrossel usa a arte escolhida mais os
`slides` dela (lista de URLs JPEG/PNG na própria arte escolhida, em `planejamento-*.json`); as outras opções de arte são
alternativas rejeitadas e não entram. O painel mostra, no detalhe do post agendado, o motivo pelo qual ele ainda não vai publicar.
O limite da Meta (50 publicações por dia, `limiteDiarioMeta` no config) é consultado antes de cada lote; depois de publicar, o painel
é regravado na hora. Antes de publicar, o agente procura na conta um post com a mesma
legenda perto do horário marcado: se a rodada anterior publicou mas não conseguiu gravar o status, ele só registra, sem publicar
de novo.

No painel, as decisões ficam no navegador até serem enviadas ao agente; o contador do botão mostra só o que ainda diverge do que
o agente já gravou. O modo escuro é opcional: Claro, Escuro ou Automático (segue o sistema), no rodapé da barra lateral e no
cabeçalho do celular.

## Acesso: um ambiente por conta

O painel abre em `login.html`. Cada conta tem e-mail e senha próprios (`config.json` → `acesso`); depois de entrar, o painel carrega
só `dados/painel-<conta>.json` e `relatorios/ultimo-*-<conta>.md`, o menu mostra apenas a própria conta e há o botão **Sair**.
A senha é conferida no navegador contra `dados/acessos.json`: o código é PBKDF2-SHA-256 de `e-mail|senha` com 600 mil iterações e
sal aleatório (`pbkdf2:<iterações>:<sal>:<hash>`); os códigos antigos em SHA-256 simples continuam aceitos até cada senha ser
redefinida (recomendado, porque são muito mais fáceis de adivinhar). "Lembrar de mim" guarda a sessão no aparelho (vem desmarcado).
Para trocar uma senha, rode sem a senha no comando e digite quando pedir (assim ela não fica no histórico do terminal):

```bash
node social/agente/cli.mjs senha modesto
```

Mínimo de 12 caracteres, na página e na linha de comando.

E-mails de acesso: `modesto@radarsocial.app` e `perimetral@radarsocial.app` (trocáveis no `config.json`). As senhas iniciais
foram passadas à equipe em 10/12/2026 e não ficam no repositório.

**Acesso por pessoa.** Além do e-mail de cada conta, `config.json` → `usuarios` cadastra pessoas com e-mail e senha próprios e a
lista de contas que podem abrir. Quem tem mais de uma conta escolhe o painel ao entrar e troca pelo botão **Trocar de conta**;
cada painel continua separado. Para a senha não passar pelo chat nem pelo repositório, a pessoa gera o código em
`painel/definir-senha.html` (SHA-256 de `e-mail|senha`, calculado no navegador) e manda só o código:

```bash
node social/agente/cli.mjs senha pessoa@empresa.com.br --hash=<código> --contas=modesto,perimetral --nome="Nome"
```

`--contas` é obrigatório para uma pessoa nova (sem ele o comando para e avisa). Se o e-mail for o de uma conta
(`modesto@radarsocial.app`, por exemplo), o comando troca a senha dessa conta, igual a `senha modesto ...`.

Como `dados/acessos.json` é publicado com o site, o e-mail cadastrado fica visível e um código de senha curta pode ser
adivinhado: use e-mail da empresa e senha longa (12+ caracteres).

**Limite importante:** o painel é um site estático. O login separa os ambientes e evita acesso casual, mas os arquivos de dados
continuam publicados no endereço do site para quem souber a URL. Para proteção de verdade, o próximo passo é colocar o site
atrás de uma autenticação de hospedagem (por exemplo Cloudflare Access ou um pequeno backend), sem mudar o painel.

## Rotinas (`social.yml`)

| Quando (Brasília) | Tarefa |
| --- | --- |
| Todo dia, 7h23 | `coletar`: atualiza `dados/painel.json` e o painel |
| Segunda, 8h41 | `relatorio semanal` (+ e-mail, se o SMTP estiver configurado) |
| Dia 25, 9h37 | `planejar`: calendário do mês seguinte com as artes, depois `agenda` |
| Dia 1º, 9h19 | `relatorio mensal` (+ e-mail) |
| A cada hora, o dia inteiro | `publicar`: posts aprovados e agendados que chegaram no horário (só faz algo com `META_TOKEN`); antes de publicar, confere na Meta se o post já saiu |
| A cada push de `dados/aprovacoes-*.json` | `tudo`: aplica as decisões da equipe e atualiza a agenda |

O workflow grava a saída no próprio repositório, como o `ncm.yml` faz com a tabela NCM. Também roda à mão em Actions
(escolhendo a tarefa) e a cada push que mude o agente. Cada segredo entra só no passo que precisa dele (os testes e a action de
e-mail não veem o token da Meta nem o do Google) e as actions são fixadas pelo hash do commit.

**Proteção da branch `main`.** Hoje qualquer push direto em `main` roda a rotina com os segredos. O ideal é exigir pull request
com revisão em `main` e guardar os segredos num *Environment* do GitHub com aprovador. Atenção: a rotina grava em `main` com o
token padrão do Actions; com a branch protegida, esse push passa a ser recusado, então a proteção precisa vir junto com uma
exceção para o bot (ruleset com *bypass* para um app/PAT próprio) ou com a rotina gravando numa branch de dados separada.

## Fontes de dados e seus limites

| Dado | Fonte | Observação |
| --- | --- | --- |
| Métricas das próprias contas (alcance, impressões, visitas, seguidores, salvos, compartilhamentos) | Instagram Graph API | Só para **conta Profissional ligada a uma Página do Facebook**, com token de longa duração |
| Concorrentes | Graph API, *Business Discovery* | Só o que é público: seguidores, posts, curtidas, comentários. **Alcance de terceiros não existe** em nenhuma ferramenta; o painel usa (curtidas + comentários) ÷ seguidores para comparar todo mundo na mesma régua |
| Tendências e áudios em alta | Base curada em `tendencias.mjs` | A Meta não libera por API. Fase 3: pesquisa semanal na web gravada em `dados/tendencias-pesquisa.json` (o agente já lê o arquivo se existir) |
| Datas comemorativas | Base em `tendencias.mjs` | Editável; feiras do setor (ISC Brasil, Exposec) entram quando a data do ano for confirmada |
| Filiais e marcas | Site da Modesto (`config.json` → `grupo`) | 18 unidades consultadas em 10/12/2026 |

Até os segredos existirem, o agente usa a fonte simulada e o painel avisa ("dados simulados") no topo.

## Como ligar os dados reais

1. No Meta Business, confirmar que as duas contas são Profissionais e estão ligadas a uma Página; criar um app com os
   escopos `instagram_basic`, `instagram_manage_insights`, `instagram_content_publish`, `pages_show_list`, `pages_read_engagement`
   (e `business_management` se a Página for do Business Manager). Use um **token de Página** (não expira) ou de usuário de sistema;
   o token de usuário de longa duração vence em 60 dias e pararia a coleta. O agente usa a Graph API v24.0 (`META_GRAPH_VERSAO`
   muda isso) e as métricas atuais (`views` no lugar de `impressions`/`plays`; visitas ao perfil e cliques vêm como total do período).
2. Guardar nos segredos do repositório: `META_TOKEN`, `IG_USER_ID_MODESTO`, `IG_USER_ID_PERIMETRAL`.
3. Para o e-mail: `SMTP_SERVIDOR`, `SMTP_USUARIO`, `SMTP_SENHA` (e `EMAIL_RELATORIOS`, se o destino mudar).
4. Para o Google Agenda: criar um projeto no Google Cloud com a Calendar API, um cliente OAuth com o escopo
   `https://www.googleapis.com/auth/calendar.events` e um refresh token da conta que tem a agenda. O app OAuth precisa estar
   publicado ("Em produção"): em modo "Testing" o refresh token vence em 7 dias. Guardar `GOOGLE_CLIENT_ID`,
   `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN` e `GOOGLE_AGENDA_ID` (o id da agenda "Insta Painel"; sem ele, usa a agenda
   principal). Até lá, importe o `.ics` do painel.
5. Para publicar, a arte final precisa de uma URL pública (a Graph API baixa a imagem ou o vídeo de lá): o campo `url` de
   cada opção em `planejamento-*.json`. Fase 3: render automático das artes (Orshot ou Canva) a partir do briefing.
6. Rodar o workflow à mão com a tarefa `tudo`. O painel passa a mostrar "dados oficiais".

## Fases

| Fase | Entrega | Situação |
| --- | --- | --- |
| 1 | Agente, painel com KPIs, ranking e relatórios; fonte simulada | **pronta** |
| 2 | Segmentos, filiais e concorrentes reais; e-mail de destino; 3 artes por post; aprovação no painel; `.ics` e Google Agenda; publicação após aprovação (código pronto, aguarda acessos) | **pronta no código; dados reais dependem dos segredos** |
| 3 | Render automático das artes em JPEG com a identidade visual (Orshot/Canva) e upload para URL pública; pesquisa semanal de tendências na web; aprovações sem passar por commit (formulário ou pequeno backend); datas de feiras do setor (ISC Brasil, Exposec) | próxima |

## Revisão de qualidade

Em 10/12/2026 seis revisores independentes (código do agente, painel, visual claro/escuro, consistência, integrações e análise de
dados) apontaram 80 itens; os relevantes foram corrigidos nesta versão: publicação em dobro, plano do mês perdido entre os dias
1 e 24, regeneração do plano apagando decisões, datas em fuso errado, métricas descontinuadas da Graph API, SVG enviado à Meta,
`.ics` com emoji partido e `;` sem escape, e-mail do workflow sem remetente, KPIs com janelas misturadas, concorrentes sem dados
puxando a média, relatório mensal com o mês errado, detalhe do post fechando a cada clique, cores da conta que não chegavam aos
gráficos, contraste no modo escuro e telas densas no celular.

## Pontos a confirmar

- Modesto: @modestodistribuidora confirmado, 16,2 mil seguidores (a fonte simulada termina nesse número até o token da Meta
  entrar). Perimetral: 1.855 seguidores, informado pela equipe em 10/12/2026 (`config.json` → `perfilPublico`).
- Logos em `painel/assets/img/` (Modesto: só o ícone com o "M"; Perimetral: símbolo e logo em laranja). O painel usa as cores
  de marca (`cor` para a interface, `corMarca` para a cor original; o laranja da Perimetral fica mais escuro nos botões para
  manter contraste com texto branco).
- A Perimetral Segurança não tem site ou página própria encontrada; no site da Modesto aparece como marca das concertinas e
  na linha do tempo (2020). Os pilares e temas foram definidos pela descrição "segurança patrimonial e perimetral".
- Os @ dos concorrentes vieram de busca na web (perfis públicos); conferir antes de ligar a coleta real.
