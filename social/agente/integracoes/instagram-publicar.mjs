// Publicação no Instagram depois da aprovação (Graph API, "content publishing").
// Regra: só publica post com status "agendado", arte escolhida com URL pública de imagem JPEG/PNG (ou vídeo MP4
// para Reels), horário já alcançado dentro da janela configurada e ainda não publicado. Nada sai sem aprovação.
// Limite da Meta: 50 publicações por conta a cada 24 h (consultado antes de cada lote).
import { graph } from '../fontes/instagram-graph.mjs';

export const publicacaoDisponivel = (conta, env = process.env) => Boolean(env.META_TOKEN && env[`IG_USER_ID_${conta.id.toUpperCase()}`]);

const URL_IMAGEM = /^https:\/\/.+\.(jpe?g|png)(\?.*)?$/i;
const URL_VIDEO = /^https:\/\/.+\.(mp4|mov)(\?.*)?$/i;
export const arteDoPost = (p) => p.artes?.find((a) => a.opcao === p.arteEscolhida);
// Carrossel: a arte escolhida abre e "slides" (URLs públicas das demais imagens, na própria arte escolhida) completam.
// As outras opções de arte são alternativas que a equipe rejeitou, por isso nunca entram como slide.
export const imagensDoCarrossel = (p) => { const arte = arteDoPost(p); return arte ? [arte.url, ...(arte.slides ?? [])].filter((u) => typeof u === 'string' && URL_IMAGEM.test(u)).slice(0, 10) : []; };
export function motivoInelegivel(p, { agora = new Date(), janelaMin = 90 } = {}) {
  if (p.status === 'publicado' || p.publicacao?.publicadoEm) return 'já publicado';
  if (p.status !== 'agendado') return `status "${p.status}" (precisa estar agendado)`;
  const arte = arteDoPost(p);
  if (!arte) return 'sem arte escolhida';
  if (!arte.url) return 'arte sem URL pública (a Meta baixa o arquivo de uma URL)';
  if (p.formato === 'reels' ? !URL_VIDEO.test(arte.url) : !URL_IMAGEM.test(arte.url)) return `URL da arte precisa ser ${p.formato === 'reels' ? 'MP4/MOV' : 'JPEG/PNG'} (SVG não é aceito)`;
  if (p.formato === 'carrossel' && imagensDoCarrossel(p).length < 2) return 'carrossel precisa de pelo menos 2 imagens: preencha "slides" (URLs JPEG/PNG) na arte escolhida';
  const quando = new Date(p.publicacao.agendarPara);
  if (Number.isNaN(quando.getTime())) return 'horário de publicação inválido';
  const atraso = (agora - quando) / 60000;
  if (atraso < 0) return 'ainda não chegou a hora';
  if (atraso > janelaMin) return `passou da janela de ${janelaMin} min`;
  return null;
}
export const elegiveis = (plano, opcoes = {}) => plano.posts.filter((p) => !motivoInelegivel(p, opcoes));

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

async function aguardarContainer(id, token, { tentativas = 10, intervaloMs = 30000 } = {}) {
  for (let t = 0; t < tentativas; t++) {
    const { status_code } = await graph(id, { fields: 'status_code' }, { token });
    if (status_code === 'FINISHED') return;
    if (status_code === 'ERROR' || status_code === 'EXPIRED') throw new Error(`container ${status_code}`);
    await esperar(intervaloMs);
  }
  throw new Error('container não ficou pronto a tempo');
}

export async function limiteDisponivel(conta, { env = process.env } = {}) {
  const igId = env[`IG_USER_ID_${conta.id.toUpperCase()}`];
  const r = await graph(`${igId}/content_publishing_limit`, { fields: 'quota_usage,config' }, { token: env.META_TOKEN });
  const uso = r.data?.[0];
  return uso ? (uso.config?.quota_total ?? 50) - (uso.quota_usage ?? 0) : 50;
}

export const legendaCompleta = (post) => `${post.legenda}\n\n${post.hashtags.join(' ')}`;

// Antes de publicar, confere na própria conta se o post já saiu (mesma legenda, publicado perto do horário marcado).
// Protege contra a publicação em dobro quando a rodada anterior publicou mas não conseguiu gravar o status no repositório.
export async function jaPublicado(conta, post, { env = process.env, graphFn = graph } = {}) {
  const igId = env[`IG_USER_ID_${conta.id.toUpperCase()}`];
  const marcado = new Date(post.publicacao.agendarPara).getTime();
  const desde = Math.floor(marcado / 1000) - 6 * 3600;
  const r = await graphFn(`${igId}/media`, { fields: 'id,caption,timestamp,permalink', since: desde, limit: 50 }, { token: env.META_TOKEN });
  const legenda = legendaCompleta(post).trim();
  return (r.data ?? []).find((m) => (m.caption ?? '').trim() === legenda) ?? null;
}

export async function publicarPost(conta, post, { env = process.env } = {}) {
  const token = env.META_TOKEN, igId = env[`IG_USER_ID_${conta.id.toUpperCase()}`];
  const arte = arteDoPost(post);
  const legenda = legendaCompleta(post);
  const existente = await jaPublicado(conta, post, { env }).catch(() => null);
  if (existente) {
    post.status = 'publicado';
    post.publicacao = { ...post.publicacao, publicadoEm: existente.timestamp ?? new Date().toISOString(), idMidia: existente.id, permalink: existente.permalink ?? null, observacao: 'já estava publicado; registro recuperado da Meta' };
    return post;
  }
  let criacao;
  if (post.formato === 'reels') {
    ({ id: criacao } = await graph(`${igId}/media`, { media_type: 'REELS', video_url: arte.url, caption: legenda, share_to_feed: 'true' }, { token, metodo: 'POST' }));
    await aguardarContainer(criacao, token);
  } else if (post.formato === 'carrossel') {
    // Carrossel: cada imagem vira um container filho (arte escolhida + "slides" dela).
    const imagens = imagensDoCarrossel(post);
    if (imagens.length < 2) throw new Error('carrossel precisa de pelo menos 2 imagens com URL pública');
    const filhos = [];
    for (const url of imagens) { const { id } = await graph(`${igId}/media`, { image_url: url, is_carousel_item: 'true' }, { token, metodo: 'POST' }); filhos.push(id); }
    ({ id: criacao } = await graph(`${igId}/media`, { media_type: 'CAROUSEL', children: filhos.join(','), caption: legenda }, { token, metodo: 'POST' }));
    await aguardarContainer(criacao, token, { tentativas: 6, intervaloMs: 10000 });
  } else if (post.formato === 'stories') {
    ({ id: criacao } = await graph(`${igId}/media`, { media_type: 'STORIES', image_url: arte.url }, { token, metodo: 'POST' }));
    await aguardarContainer(criacao, token, { tentativas: 6, intervaloMs: 10000 });
  } else {
    ({ id: criacao } = await graph(`${igId}/media`, { image_url: arte.url, caption: legenda }, { token, metodo: 'POST' }));
    await aguardarContainer(criacao, token, { tentativas: 6, intervaloMs: 10000 });
  }
  const { id: midia } = await graph(`${igId}/media_publish`, { creation_id: criacao }, { token, metodo: 'POST' });
  const { permalink } = await graph(midia, { fields: 'permalink' }, { token });
  post.status = 'publicado';
  post.publicacao = { ...post.publicacao, publicadoEm: new Date().toISOString(), idMidia: midia, permalink };
  return post;
}
