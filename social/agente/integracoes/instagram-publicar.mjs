// Publicação no Instagram depois da aprovação (Graph API, "content publishing").
// Regra: só publica post com status "agendado", arte escolhida com URL pública e horário já alcançado
// (dentro da janela configurada). Nada é publicado sem a equipe ter aprovado no painel.
const GRAPH = 'https://graph.facebook.com/v21.0';

export const publicacaoDisponivel = (conta, env = process.env) => Boolean(env.META_TOKEN && env[`IG_USER_ID_${conta.id.toUpperCase()}`]);

export function elegiveis(plano, { agora = new Date(), janelaMin = 90 } = {}) {
  return plano.posts.filter((p) => {
    if (p.status !== 'agendado' || !p.arteEscolhida) return false;
    const arte = p.artes?.find((a) => a.opcao === p.arteEscolhida);
    if (!arte?.url) return false;
    const quando = new Date(p.publicacao.agendarPara);
    const atraso = (agora - quando) / 60000;
    return atraso >= 0 && atraso <= janelaMin;
  });
}

async function graph(caminho, { token, metodo = 'GET', corpo = {} } = {}) {
  const url = new URL(`${GRAPH}/${caminho}`);
  const params = { access_token: token, ...corpo };
  const init = metodo === 'GET' ? {} : { method: metodo, headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(params) };
  if (metodo === 'GET') for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const j = await (await fetch(url, init)).json();
  if (j.error) throw new Error(`${caminho}: ${j.error.message}`);
  return j;
}

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

export async function publicarPost(conta, post, { env = process.env } = {}) {
  const token = env.META_TOKEN, igId = env[`IG_USER_ID_${conta.id.toUpperCase()}`];
  const arte = post.artes.find((a) => a.opcao === post.arteEscolhida);
  const legenda = `${post.legenda}\n\n${post.hashtags.join(' ')}`;
  const corpo = post.formato === 'reels'
    ? { media_type: 'REELS', video_url: arte.url, caption: legenda, share_to_feed: 'true' }
    : { image_url: arte.url, caption: legenda };
  const { id: criacao } = await graph(`${igId}/media`, { token, metodo: 'POST', corpo });
  // Vídeo precisa terminar de processar antes do publish.
  for (let tentativa = 0; post.formato === 'reels' && tentativa < 20; tentativa++) {
    const { status_code } = await graph(criacao, { token, corpo: { fields: 'status_code' } });
    if (status_code === 'FINISHED') break;
    if (status_code === 'ERROR') throw new Error('processamento do vídeo falhou');
    await esperar(15000);
  }
  const { id: midia } = await graph(`${igId}/media_publish`, { token, metodo: 'POST', corpo: { creation_id: criacao } });
  const { permalink } = await graph(midia, { token, corpo: { fields: 'permalink' } });
  post.status = 'publicado';
  post.publicacao = { ...post.publicacao, publicadoEm: new Date().toISOString(), idMidia: midia, permalink };
  return post;
}
