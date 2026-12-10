// Opções de arte para cada post do planejamento: pelo menos 3 variações por post, para a equipe escolher.
// Cada opção traz o texto da peça (título, subtítulo, destaque, CTA), a paleta, o tamanho e um prompt para
// gerar a imagem final em uma ferramenta de design (Fase 3: Orshot, Canva ou gerador de imagem).
// Para o protótipo, svgDaArte() desenha uma prévia em SVG puro, sem dependências, que o painel exibe.

const ESTILOS = {
  produto: { nome: 'Produto em destaque', descricao: 'Bloco de cor da marca, título grande no topo e o produto (ou a instalação) ocupando o centro.' },
  dado: { nome: 'Número grande', descricao: 'Fundo escuro, um dado em destaque (ex.: 18 filiais, 24h) e o tema como apoio.' },
  cena: { nome: 'Cena real', descricao: 'Foto da equipe, da filial ou da obra em tela cheia, com faixa de texto na base.' },
};

const DESTAQUES = {
  'seguranca-eletronica': ['{filiais} filiais', '+30 anos', '+10 marcas', 'MG · RJ · SP', 'Entrega rápida', 'Treinamento grátis'],
  'seguranca-perimetral': ['24h', '100% do perímetro', 'Desde 1994', 'Grupo Modesto', 'Instalação certificada', 'Orçamento em 1 dia'],
};

const CTAS = {
  'seguranca-eletronica': ['Peça na filial mais próxima', 'Chame no WhatsApp', 'Garanta o seu kit', 'Inscreva-se no treinamento'],
  'seguranca-perimetral': ['Peça um orçamento', 'Fale com a Perimetral', 'Proteja o que é seu', 'Agende uma visita'],
};

const PALETAS = {
  modesto: { marca: '#a02226', escuro: '#2e0a0c', claro: '#fdf3f3', acento: '#f5a623', texto: '#ffffff' },
  perimetral: { marca: '#ff914d', escuro: '#2b1a0e', claro: '#fff4ec', acento: '#ffd9bf', texto: '#ffffff' },
};

const semente = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

export function opcoesDeArte(conta, post, { opcoesPorPost = 3, tamanhos = {}, estilos = Object.keys(ESTILOS) } = {}) {
  const base = semente(post.id);
  const seg = conta.segmento in DESTAQUES ? conta.segmento : 'seguranca-eletronica';
  const paleta = PALETAS[conta.id] ?? { marca: conta.cor, escuro: '#111827', claro: '#f8fafc', acento: '#f59e0b', texto: '#ffffff' };
  const tamanho = tamanhos[post.formato] ?? tamanhos.feed ?? '1080x1350';
  const n = Math.max(3, opcoesPorPost);
  return Array.from({ length: n }, (_, i) => {
    const estilo = estilos[i % estilos.length];
    const titulo = tituloCurto(post.tema);
    return {
      opcao: i + 1, estilo, nomeEstilo: ESTILOS[estilo]?.nome ?? estilo, descricao: ESTILOS[estilo]?.descricao ?? '',
      titulo, subtitulo: subtitulo(post, conta),
      destaque: DESTAQUES[seg][(base + i) % DESTAQUES[seg].length].replace('{filiais}', String(conta.filiais?.length || 18)),
      cta: CTAS[seg][(base + i) % CTAS[seg].length],
      paleta, tamanho, formato: post.formato,
      arquivo: `artes/${conta.id}/${post.data.slice(0, 7)}/${post.id}-${i + 1}.svg`,
      prompt: prompt(conta, post, estilo, titulo),
      url: null, // Fase 3: URL pública da imagem final (necessária para publicar via Graph API)
    };
  });
}

const tituloCurto = (tema) => tema.replace(/^(Reels|Carrossel|Stories)\s+/i, '').replace(/\s*\(.*?\)\s*/g, ' ').replace(/:.*$/, '').trim();
const subtitulo = (post, conta) => post.pilar === 'Data comemorativa' ? `${conta.nome} · ${post.nomeFormato}` : `${post.pilar} · ${conta.nome}`;

function prompt(conta, post, estilo, titulo) {
  const cenario = conta.segmento === 'seguranca-perimetral'
    ? 'muro de condomínio ou indústria com concertina e cerca elétrica instaladas, luz do fim de tarde'
    : 'bancada de instalador com câmera de CFTV, DVR e ferramentas, ou prateleira de distribuidora organizada';
  const estiloTxt = { produto: 'produto em primeiro plano, fundo liso na cor da marca', dado: 'composição tipográfica minimalista em fundo escuro', cena: 'fotografia realista em tela cheia, pessoas de costas ou sem rosto identificável' }[estilo];
  return `Peça para Instagram (${post.nomeFormato}) da ${conta.nome}. Tema: "${titulo}". Estilo: ${estiloTxt}. Cenário: ${cenario}. Cores: ${conta.cor} e branco. Sem texto na imagem (o texto entra depois). Sem logotipos de terceiros. Proporção ${post.formato === 'reels' ? '9:16' : '4:5'}.`;
}

// ---------- prévia em SVG ----------
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function quebrar(texto, maxChars) {
  const linhas = []; let atual = '';
  for (const palavra of texto.split(/\s+/)) {
    if ((atual + ' ' + palavra).trim().length > maxChars && atual) { linhas.push(atual); atual = palavra; } else atual = (atual + ' ' + palavra).trim();
  }
  if (atual) linhas.push(atual);
  return linhas.slice(0, 4);
}

const textoMultilinha = (linhas, x, y, tamanho, attrs) => linhas.map((l, i) => `<text x="${x}" y="${y + i * tamanho * 1.15}" font-size="${tamanho}" ${attrs}>${esc(l)}</text>`).join('');

export function svgDaArte(conta, post, arte) {
  const [L, A] = arte.tamanho.split('x').map(Number);
  const p = arte.paleta;
  const fonte = `font-family="Inter, Helvetica, Arial, sans-serif"`;
  const rodape = `<rect x="0" y="${A - 110}" width="${L}" height="110" fill="${p.escuro}"/>
  <text x="60" y="${A - 45}" font-size="34" font-weight="700" fill="#fff" ${fonte}>@${esc(conta.handle)}</text>
  <text x="${L - 60}" y="${A - 45}" font-size="30" fill="${p.acento}" text-anchor="end" ${fonte}>${esc(arte.cta)}</text>`;
  const chip = (txt, x, y, cor) => `<rect x="${x}" y="${y - 44}" rx="22" width="${txt.length * 17 + 48}" height="58" fill="${cor}"/><text x="${x + 24}" y="${y}" font-size="28" font-weight="600" fill="${p.escuro}" ${fonte}>${esc(txt)}</text>`;
  let corpo = '';
  if (arte.estilo === 'produto') {
    const linhas = quebrar(arte.titulo, 18);
    corpo = `<rect width="${L}" height="${A}" fill="${p.marca}"/>
    ${chip(post.nomeFormato + ' · ' + post.pilar, 60, 130, p.claro)}
    ${textoMultilinha(linhas, 60, 260, 92, `font-weight="800" fill="${p.texto}" ${fonte}`)}
    <rect x="140" y="${A * 0.44}" width="${L - 280}" height="${A * 0.36}" rx="36" fill="${p.claro}" opacity="0.95"/>
    <g transform="translate(${L / 2} ${A * 0.62})" fill="none" stroke="${p.marca}" stroke-width="18" stroke-linecap="round" stroke-linejoin="round">
      <rect x="-150" y="-90" width="300" height="180" rx="28"/><circle cx="0" cy="0" r="54"/><circle cx="0" cy="0" r="18" fill="${p.marca}"/><path d="M-150 -40h-50M150 -40h50"/>
    </g>
    <text x="${L / 2}" y="${A * 0.8 - 18}" font-size="30" fill="${p.escuro}" text-anchor="middle" ${fonte}>[ foto do produto / da instalação ]</text>`;
  } else if (arte.estilo === 'dado') {
    const linhas = quebrar(arte.titulo, 24);
    const tamDestaque = Math.min(190, Math.floor((L - 120) / (arte.destaque.length * 0.6)));
    const sub = quebrar(arte.subtitulo, 48);
    corpo = `<rect width="${L}" height="${A}" fill="${p.escuro}"/>
    <circle cx="${L - 120}" cy="160" r="260" fill="${p.marca}" opacity="0.35"/>
    <circle cx="90" cy="${A - 260}" r="200" fill="${p.acento}" opacity="0.18"/>
    <text x="60" y="${A * 0.42}" font-size="${tamDestaque}" font-weight="900" fill="${p.acento}" ${fonte}>${esc(arte.destaque)}</text>
    ${textoMultilinha(linhas, 60, A * 0.42 + 110, 72, `font-weight="700" fill="#fff" ${fonte}`)}
    ${textoMultilinha(sub, 60, A * 0.42 + 110 + linhas.length * 83 + 30, 34, `fill="#cbd5e1" ${fonte}`)}`;
  } else {
    const linhas = quebrar(arte.titulo, 20);
    corpo = `<defs><linearGradient id="foto" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#64748b"/><stop offset="1" stop-color="#1e293b"/></linearGradient>
    <linearGradient id="faixa" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.escuro}" stop-opacity="0"/><stop offset="1" stop-color="${p.escuro}" stop-opacity="0.95"/></linearGradient></defs>
    <rect width="${L}" height="${A}" fill="url(#foto)"/>
    <text x="${L / 2}" y="${A * 0.3}" font-size="32" fill="#e2e8f0" text-anchor="middle" ${fonte}>[ foto real: equipe, filial ou obra ]</text>
    <rect x="0" y="${A * 0.45}" width="${L}" height="${A * 0.55}" fill="url(#faixa)"/>
    <rect x="60" y="${A - 110 - 60 - linhas.length * 100 - 40}" width="16" height="${linhas.length * 100 + 10}" fill="${p.acento}"/>
    ${textoMultilinha(linhas, 100, A - 110 - 60 - (linhas.length - 1) * 100, 86, `font-weight="800" fill="#fff" ${fonte}`)}
    ${chip(post.nomeFormato, 60, 130, p.acento)}`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${L}" height="${A}" viewBox="0 0 ${L} ${A}" role="img" aria-label="${esc(arte.titulo)}">${corpo}${rodape}</svg>`;
}
