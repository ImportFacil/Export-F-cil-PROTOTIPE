// Fonte oficial: Instagram Graph API (Meta). Exige conta Profissional ligada a uma Página do Facebook e um token
// com os escopos instagram_basic, instagram_manage_insights, instagram_content_publish (para publicar),
// pages_show_list, pages_read_engagement e, se a Página for administrada pelo Business Manager, business_management.
// Use um token de Página (não expira) ou de usuário de sistema; o token de usuário de longa duração expira em 60 dias.
//
// Variáveis de ambiente:
//   META_TOKEN            token de acesso (segredo do GitHub)
//   IG_USER_ID_<ID>       id da conta Instagram Business de cada conta do config (ex.: IG_USER_ID_MODESTO)
//   META_GRAPH_VERSAO     opcional; padrão v24.0
//
// Devolve o mesmo formato de fontes/simulado.mjs, para que a análise e o painel não saibam de onde vêm os dados.
// Métricas (2025+): "impressions" e "plays" foram descontinuadas; usa-se "views". profile_views e website_clicks
// só existem como total do período (metric_type=total_value), não como série diária.
import { instanteSP } from '../util.mjs';

export const VERSAO = process.env.META_GRAPH_VERSAO ?? 'v24.0';
const API = `https://graph.facebook.com/${VERSAO}`;

export async function graph(caminho, params = {}, { metodo = 'GET', token = process.env.META_TOKEN } = {}) {
  const url = new URL(`${API}/${caminho}`);
  const todos = { ...params, access_token: token };
  let init = {};
  if (metodo === 'GET') for (const [k, v] of Object.entries(todos)) url.searchParams.set(k, String(v));
  else init = { method: metodo, headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(Object.entries(todos).map(([k, v]) => [k, String(v)])) };
  const resposta = await fetch(url, init);
  const texto = await resposta.text();
  let corpo;
  try { corpo = JSON.parse(texto); } catch { throw new Error(`Graph API ${caminho}: resposta não JSON (HTTP ${resposta.status}): ${texto.slice(0, 120)}`); }
  if (!resposta.ok || corpo.error) throw new Error(`Graph API ${caminho}: ${corpo.error?.message ?? resposta.status}`);
  return corpo;
}

const formatoDe = (m) => (m.media_product_type === 'REELS' ? 'reels' : m.media_type === 'CAROUSEL_ALBUM' ? 'carrossel' : 'foto');

export function disponivel(conta) {
  return Boolean(process.env.META_TOKEN && process.env[`IG_USER_ID_${conta.id.toUpperCase()}`]);
}

async function todasAsMidias(igId, desde) {
  const lista = [];
  let proxima = null;
  do {
    const r = proxima ? await (await fetch(proxima)).json()
      : await graph(`${igId}/media`, { fields: 'id,caption,media_type,media_product_type,timestamp,permalink,like_count,comments_count,media_url,thumbnail_url', since: desde, limit: 100 });
    lista.push(...(r.data ?? []));
    proxima = r.paging?.next ?? null;
    if (lista.at(-1) && Math.floor(new Date(lista.at(-1).timestamp) / 1000) < desde) break;
  } while (proxima);
  return lista.filter((m) => Math.floor(new Date(m.timestamp) / 1000) >= desde);
}

export async function coletarConta(conta, { diasHistorico = 90, avisar = console.warn } = {}) {
  const igId = process.env[`IG_USER_ID_${conta.id.toUpperCase()}`];
  const ate = Math.floor(Date.now() / 1000);
  const desde = ate - diasHistorico * 86400;

  const perfil = await graph(igId, { fields: 'username,name,followers_count,media_count' });

  // Série diária (no máximo 30 dias por chamada) + totais do período para as métricas que só existem agregadas.
  // Um só mapa por data para as três janelas: a Meta devolve o dia da borda nas duas chamadas vizinhas, e ele não pode contar em dobro.
  const porData = {};
  let visitasTotal = 0, cliquesTotal = 0, viewsTotal = 0;
  for (let fim = ate, primeira = true; fim > desde; fim = Math.max(desde, fim - 30 * 86400) - 86400, primeira = false) {
    const ini = Math.max(desde, fim - 30 * 86400);
    // follower_count (novos seguidores por dia) só existe para os últimos 30 dias; nas janelas mais antigas pedimos só o alcance.
    let serie;
    try {
      serie = await graph(`${igId}/insights`, { metric: primeira ? 'reach,follower_count' : 'reach', period: 'day', since: ini, until: fim });
    } catch (e) {
      if (!primeira) throw e;
      avisar(`@${conta.handle}: novos seguidores por dia indisponíveis (${e.message}); seguindo só com o alcance.`);
      serie = await graph(`${igId}/insights`, { metric: 'reach', period: 'day', since: ini, until: fim });
    }
    for (const m of serie.data) for (const v of m.values ?? []) {
      const data = v.end_time.slice(0, 10);
      porData[data] ??= { data, alcance: 0, impressoes: 0, visitasPerfil: 0, cliquesSite: 0, novosSeguidores: 0 };
      porData[data][{ reach: 'alcance', follower_count: 'novosSeguidores' }[m.name]] = v.value ?? 0;
    }
    try {
      const totais = await graph(`${igId}/insights`, { metric: 'views,profile_views,website_clicks', period: 'day', metric_type: 'total_value', since: ini, until: fim });
      for (const m of totais.data) {
        const v = m.total_value?.value ?? 0;
        if (m.name === 'views') viewsTotal += v; else if (m.name === 'profile_views') visitasTotal += v; else if (m.name === 'website_clicks') cliquesTotal += v;
      }
    } catch (e) { avisar(`@${conta.handle}: totais do período indisponíveis (${e.message})`); }
  }
  const diario = Object.values(porData).sort((a, b) => a.data.localeCompare(b.data));
  // Os totais do período são distribuídos proporcionalmente ao alcance de cada dia, só para o gráfico e as somas de 30 dias.
  const alcanceTotal = diario.reduce((t, d) => t + d.alcance, 0) || 1;
  for (const d of diario) { const peso = d.alcance / alcanceTotal; d.impressoes = Math.round(viewsTotal * peso); d.visitasPerfil = Math.round(visitasTotal * peso); d.cliquesSite = Math.round(cliquesTotal * peso); }
  // follower_count é o ganho do dia; reconstruímos o total a partir do valor atual.
  let total = perfil.followers_count;
  for (let i = diario.length - 1; i >= 0; i--) { diario[i].seguidores = total; total -= diario[i].novosSeguidores ?? 0; }

  // Posts e suas métricas (hora e dia da semana no horário de São Paulo).
  const posts = [];
  let semInsights = 0;
  for (const m of await todasAsMidias(igId, desde)) {
    let v = {};
    try {
      const ins = await graph(`${m.id}/insights`, { metric: 'reach,views,saved,shares' });
      v = Object.fromEntries(ins.data.map((x) => [x.name, x.values?.[0]?.value ?? 0]));
    } catch (e) { semInsights++; avisar(`@${conta.handle}: sem insights para ${m.permalink} (${e.message})`); }
    const { hora, diaSemana } = instanteSP(m.timestamp);
    posts.push({
      id: m.id, data: m.timestamp, diaSemana, hora, formato: formatoDe(m),
      tema: (m.caption ?? '').split('\n')[0].slice(0, 60), url: m.permalink, imagem: m.thumbnail_url ?? m.media_url ?? null,
      alcance: v.reach ?? 0, impressoes: v.views ?? 0,
      curtidas: m.like_count ?? 0, comentarios: m.comments_count ?? 0, salvos: v.saved ?? 0, compartilhamentos: v.shares ?? 0,
    });
  }
  if (semInsights) avisar(`@${conta.handle}: ${semInsights} post(s) sem métricas; ficam fora das médias.`);

  // Concorrentes: só dados públicos, via Business Discovery (sem alcance, que a Meta não libera de terceiros).
  const concorrentes = [];
  for (const c of conta.concorrentes ?? []) {
    const handle = typeof c === 'string' ? c : c.handle;
    try {
      const r = await graph(igId, { fields: `business_discovery.username(${handle}){username,name,followers_count,media.limit(60){timestamp,media_type,media_product_type,like_count,comments_count,caption,permalink}}` });
      const bd = r.business_discovery;
      concorrentes.push({
        handle: bd.username, nome: c.nome ?? bd.name, cidade: c.cidade, uf: c.uf, seguidores: bd.followers_count,
        posts: (bd.media?.data ?? []).filter((m) => Math.floor(new Date(m.timestamp) / 1000) >= desde).map((m) => ({
          data: m.timestamp.slice(0, 10), formato: formatoDe(m), tema: (m.caption ?? '').split('\n')[0].slice(0, 60),
          curtidas: m.like_count ?? 0, comentarios: m.comments_count ?? 0, url: m.permalink,
        })),
      });
    } catch (e) {
      avisar(`@${conta.handle}: concorrente @${handle} sem dados (${e.message})`);
      concorrentes.push({ handle, nome: c.nome ?? handle, cidade: c.cidade, uf: c.uf, seguidores: null, posts: [], erro: e.message });
    }
  }

  return { perfil: { handle: perfil.username, nome: perfil.name, seguidores: perfil.followers_count }, diario, posts, concorrentes, fonte: 'instagram-graph' };
}
