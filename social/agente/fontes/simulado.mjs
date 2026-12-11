// Fonte de dados simulada: gera 90 dias de métricas plausíveis para cada conta e seus concorrentes.
// Usada enquanto o acesso oficial à Graph API do Instagram não está liberado, e nos testes.
// Determinística: a mesma conta gera sempre os mesmos números (semente a partir do handle).

const FORMATOS = ['reels', 'carrossel', 'foto'];
const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab'];

function semente(texto) {
  let h = 2166136261;
  for (const c of texto) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}

function aleatorio(s) {
  // mulberry32
  let a = s;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const escolher = (r, lista) => lista[Math.floor(r() * lista.length)];
const entre = (r, min, max) => min + r() * (max - min);
const inteiro = (r, min, max) => Math.round(entre(r, min, max));
import { isoLocal as iso } from '../util.mjs';

const TEMAS = {
  'seguranca-eletronica': ['Lançamento Hikvision na bancada', 'Kit CFTV para revenda', 'Dica técnica: cabeamento e conectores', 'Bastidores do CD de Varginha', 'Treinamento certificado para instaladores', 'Controle de acesso Control iD', 'Automatizador Garen: instalação em 60s', 'Caso de cliente: revenda parceira', 'Oferta da semana para instalador', 'Nova filial: visite a loja'],
  'seguranca-perimetral': ['Antes e depois: concertina', 'Cerca elétrica explicada', 'Monitoramento 24h', 'Condomínio seguro nas férias', 'Instalação em indústria', 'Controle de acesso de portaria', 'Dica para o síndico: perímetro', 'Equipe certificada e normas', 'Rede laminada vs concertina', 'Caso de cliente: fazenda protegida'],
};
export const temasDoSegmento = (segmento) => TEMAS[segmento] ?? TEMAS['seguranca-eletronica'];

const pesoFormato = { reels: 1.9, carrossel: 1.35, foto: 1.0 };
const pesoHora = (h) => (h >= 11 && h <= 13 ? 1.25 : h >= 18 && h <= 20 ? 1.4 : h >= 7 && h <= 9 ? 1.05 : 0.8);
const pesoDia = (d) => ({ seg: 0.95, ter: 1.1, qua: 1.15, qui: 1.1, sex: 1.0, sab: 0.85, dom: 0.75 })[d];

// Temas → categoria de referência real (catálogo e banners do site da Modesto), para ilustrar a galeria.
const CATEGORIA_TEMA = [
  [/hikvision|kit cftv|cabeamento|câmera|monitoramento/i, 'cftv'], [/control id|acesso|portaria/i, 'acesso'], [/garen|automatizador/i, 'automatizador'],
  [/concertina|perímetro|perimetro|indústria|condomínio|rede laminada/i, 'perimetro'], [/cerca|fazenda|certificada|normas/i, 'cerca'],
  [/bastidores|filial|treinamento|oferta|natal|ano novo|comemorativ/i, 'institucional'], [/cliente|revenda|alarme/i, 'alarme'],
];
function ilustrar(posts, referencias) {
  if (!referencias?.length) return posts;
  const usados = {};
  for (const p of posts) {
    const cat = (CATEGORIA_TEMA.find(([re]) => re.test(p.tema)) ?? [null, null])[1];
    const candidatos = referencias.filter((r) => r.categoria === cat);
    const lista = candidatos.length ? candidatos : referencias;
    const chave = candidatos.length ? cat : 'todos';
    const r = lista[(usados[chave] = (usados[chave] ?? -1) + 1) % lista.length];
    p.imagem = r.imagem; p.imagemLimpa = r.imagemLimpa ?? null; p.referenciaUrl = r.url; p.referencia = r.titulo ?? r.nome; p.referenciaFonte = r.fonte; p.referenciaTipo = r.tipo;
  }
  return posts;
}

export function gerarConta(conta, { diasHistorico = 90, hoje = new Date(), referencias = null } = {}) {
  const r = aleatorio(semente(conta.handle));
  // Base real da conta (config.perfilPublico.seguidores); o histórico simulado termina perto desse número.
  const alvo = conta.perfilPublico?.seguidores ?? (conta.segmento === 'seguranca-eletronica' ? 4800 : 3100);
  const escala = Math.sqrt(alvo / 4800); // crescimento cresce com a conta, mas menos que proporcionalmente
  const base = Math.round(alvo * 0.94);
  let seguidores = base;
  const diario = [];
  const inicio = new Date(hoje); inicio.setDate(inicio.getDate() - diasHistorico);
  for (let i = 0; i < diasHistorico; i++) {
    const d = new Date(inicio); d.setDate(d.getDate() + i);
    const tendencia = 1 + i / diasHistorico * 0.35; // crescimento ao longo do período
    const novos = inteiro(r, 2, 14) * Math.max(0.4, escala) * (DIAS[d.getDay()] === 'dom' ? 0.5 : 1);
    seguidores += Math.round(novos * tendencia) - Math.round(inteiro(r, 0, 3) * Math.max(0.4, escala));
    const alcance = Math.round(base * entre(r, 0.09, 0.22) * tendencia * pesoDia(DIAS[d.getDay()]));
    diario.push({
      data: iso(d), seguidores, alcance,
      impressoes: Math.round(alcance * entre(r, 1.3, 1.8)),
      visitasPerfil: Math.round(alcance * entre(r, 0.03, 0.07)),
      cliquesSite: Math.round(alcance * entre(r, 0.004, 0.012)),
    });
  }

  const posts = [];
  const totalPosts = Math.round(diasHistorico / 7 * (conta.metas.postsSemana - 0.5));
  for (let i = 0; i < totalPosts; i++) {
    const d = new Date(inicio); d.setDate(d.getDate() + Math.floor(entre(r, 0, diasHistorico)));
    const hora = escolher(r, [8, 9, 11, 12, 13, 15, 17, 18, 19, 20]);
    d.setHours(hora, inteiro(r, 0, 59));
    const formato = escolher(r, FORMATOS);
    const dia = DIAS[d.getDay()];
    const alcance = Math.round(base * entre(r, 0.12, 0.3) * pesoFormato[formato] * pesoHora(hora) * pesoDia(dia) * (r() < 0.07 ? entre(r, 2, 3.5) : 1)); // ~7% dos posts "estouram"
    const curtidas = Math.round(alcance * entre(r, 0.025, 0.055));
    posts.push({
      id: `${conta.id}-${i + 1}`,
      data: d.toISOString(), diaSemana: dia, hora, formato,
      tema: escolher(r, temasDoSegmento(conta.segmento)),
      alcance, impressoes: Math.round(alcance * entre(r, 1.2, 1.6)),
      curtidas, comentarios: Math.round(curtidas * entre(r, 0.04, 0.12)),
      salvos: Math.round(curtidas * (formato === 'carrossel' ? entre(r, 0.25, 0.5) : entre(r, 0.05, 0.18))),
      compartilhamentos: Math.round(curtidas * (formato === 'reels' ? entre(r, 0.15, 0.35) : entre(r, 0.03, 0.1))),
    });
  }
  posts.sort((a, b) => a.data.localeCompare(b.data));

  // O histórico termina exatamente no número real de seguidores informado no config.
  const ajuste = alvo - seguidores;
  for (const d of diario) d.seguidores += ajuste;
  seguidores = alvo;

  const concorrentes = conta.concorrentes.map((c) => {
    const { handle, nome: nomeC } = typeof c === 'string' ? { handle: c } : c;
    const rc = aleatorio(semente(handle));
    const seg = inteiro(rc, 1800, 22000);
    const freq = entre(rc, 1.5, 6);
    const n = Math.round(diasHistorico / 7 * freq);
    const postsC = [];
    for (let i = 0; i < n; i++) {
      const d = new Date(inicio); d.setDate(d.getDate() + Math.floor(entre(rc, 0, diasHistorico)));
      const formato = escolher(rc, FORMATOS);
      const basePost = seg * entre(rc, 0.004, 0.015) * pesoFormato[formato]; // escala comparável à régua pública da conta própria
      const viral = rc() < 0.06 ? entre(rc, 3, 6) : 1;
      const curtidas = Math.round(basePost * viral);
      postsC.push({
        data: iso(d), formato,
        tema: escolher(rc, temasDoSegmento(conta.segmento)),
        curtidas, comentarios: Math.round(curtidas * entre(rc, 0.03, 0.1)),
        url: `https://www.instagram.com/${handle}/`,
      });
    }
    postsC.sort((a, b) => a.data.localeCompare(b.data));
    return { handle, nome: nomeC || handle.replace(/[^a-z]/g, ' ').replace(/\b\w/g, (x) => x.toUpperCase()).trim(), cidade: c.cidade, uf: c.uf, seguidores: seg, posts: postsC };
  });

  ilustrar(posts, referencias);
  return { perfil: { handle: conta.handle, nome: conta.nome, seguidores }, diario, posts, concorrentes, fonte: 'simulado' };
}
