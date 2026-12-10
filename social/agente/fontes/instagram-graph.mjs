// Fonte oficial: Instagram Graph API (Meta). Exige conta Profissional ligada a uma Página do Facebook
// e um token de longa duração com os escopos instagram_basic, instagram_manage_insights e pages_read_engagement.
//
// Variáveis de ambiente:
//   META_TOKEN            token de acesso de longa duração (segredo do GitHub)
//   IG_USER_ID_<ID>       id da conta Instagram Business de cada conta do config (ex.: IG_USER_ID_MODESTO)
//
// Devolve o mesmo formato de fontes/simulado.mjs, para que a análise e o painel não saibam de onde vêm os dados.

const API = 'https://graph.facebook.com/v21.0';

async function graph(caminho, params = {}) {
  const url = new URL(`${API}/${caminho}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
  url.searchParams.set('access_token', process.env.META_TOKEN);
  const resposta = await fetch(url);
  const corpo = await resposta.json();
  if (!resposta.ok || corpo.error) throw new Error(`Graph API ${caminho}: ${corpo.error?.message ?? resposta.status}`);
  return corpo;
}

const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab'];
const formatoDe = (m) => (m.media_product_type === 'REELS' ? 'reels' : m.media_type === 'CAROUSEL_ALBUM' ? 'carrossel' : 'foto');

export function disponivel(conta) {
  return Boolean(process.env.META_TOKEN && process.env[`IG_USER_ID_${conta.id.toUpperCase()}`]);
}

export async function coletarConta(conta, { diasHistorico = 90 } = {}) {
  const igId = process.env[`IG_USER_ID_${conta.id.toUpperCase()}`];
  const ate = Math.floor(Date.now() / 1000);
  const desde = ate - diasHistorico * 86400;

  const perfil = await graph(igId, { fields: 'username,name,followers_count,media_count' });

  // Métricas diárias da conta (a API devolve no máximo 30 dias por chamada).
  const diario = [];
  for (let fim = ate; fim > desde; fim -= 30 * 86400) {
    const ini = Math.max(desde, fim - 30 * 86400);
    const r = await graph(`${igId}/insights`, { metric: 'reach,impressions,profile_views,website_clicks,follower_count', period: 'day', since: ini, until: fim });
    const porData = {};
    for (const m of r.data) for (const v of m.values) {
      const data = v.end_time.slice(0, 10);
      porData[data] ??= { data };
      porData[data][{ reach: 'alcance', impressions: 'impressoes', profile_views: 'visitasPerfil', website_clicks: 'cliquesSite', follower_count: 'novosSeguidores' }[m.name]] = v.value;
    }
    diario.push(...Object.values(porData));
  }
  diario.sort((a, b) => a.data.localeCompare(b.data));
  // follower_count é o ganho do dia; reconstruímos o total a partir do valor atual.
  let total = perfil.followers_count;
  for (let i = diario.length - 1; i >= 0; i--) { diario[i].seguidores = total; total -= diario[i].novosSeguidores ?? 0; }

  // Posts e suas métricas.
  const midias = await graph(`${igId}/media`, { fields: 'id,caption,media_type,media_product_type,timestamp,permalink,like_count,comments_count', since: desde, limit: 100 });
  const posts = [];
  for (const m of midias.data) {
    const metricas = formatoDe(m) === 'reels' ? 'reach,plays,saved,shares' : 'reach,impressions,saved,shares';
    const ins = await graph(`${m.id}/insights`, { metric: metricas }).catch(() => ({ data: [] }));
    const v = Object.fromEntries(ins.data.map((x) => [x.name, x.values?.[0]?.value ?? 0]));
    const d = new Date(m.timestamp);
    posts.push({
      id: m.id, data: m.timestamp, diaSemana: DIAS[d.getDay()], hora: d.getHours(), formato: formatoDe(m),
      tema: (m.caption ?? '').split('\n')[0].slice(0, 60), url: m.permalink,
      alcance: v.reach ?? 0, impressoes: v.impressions ?? v.plays ?? 0,
      curtidas: m.like_count ?? 0, comentarios: m.comments_count ?? 0, salvos: v.saved ?? 0, compartilhamentos: v.shares ?? 0,
    });
  }

  // Concorrentes: só dados públicos, via Business Discovery (sem alcance, que a Meta não libera de terceiros).
  const concorrentes = [];
  for (const c of conta.concorrentes) {
    const handle = typeof c === 'string' ? c : c.handle;
    try {
      const r = await graph(igId, { fields: `business_discovery.username(${handle}){username,name,followers_count,media{timestamp,media_type,media_product_type,like_count,comments_count,caption,permalink}}` });
      const bd = r.business_discovery;
      concorrentes.push({
        handle: bd.username, nome: bd.name, cidade: c.cidade, uf: c.uf, seguidores: bd.followers_count,
        posts: (bd.media?.data ?? []).map((m) => ({
          data: m.timestamp.slice(0, 10), formato: formatoDe(m), tema: (m.caption ?? '').split('\n')[0].slice(0, 60),
          curtidas: m.like_count ?? 0, comentarios: m.comments_count ?? 0, url: m.permalink,
        })),
      });
    } catch (e) {
      concorrentes.push({ handle, nome: c.nome ?? handle, cidade: c.cidade, uf: c.uf, seguidores: null, posts: [], erro: e.message });
    }
  }

  return { perfil: { handle: perfil.username, nome: perfil.name, seguidores: perfil.followers_count }, diario, posts, concorrentes, fonte: 'instagram-graph' };
}
