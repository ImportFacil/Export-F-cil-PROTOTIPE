// Radar de tendências: datas comemorativas dos próximos 60 dias + temas/formatos em alta por segmento.
// No modo simulado os temas vêm de uma base curada aqui. No modo real, a etapa "pesquisar" do workflow
// grava social/dados/tendencias-pesquisa.json (pesquisa na web feita pelo agente), e este módulo o incorpora.
//
// Segmentos: 'seguranca-eletronica' (Modesto: distribuição B2B para instaladores e revendas)
//            'seguranca-perimetral' (Perimetral: segurança patrimonial e de perímetro para o cliente final)

const AMBOS = ['seguranca-eletronica', 'seguranca-perimetral'];
const ELETRONICA = ['seguranca-eletronica'];
const PERIMETRAL = ['seguranca-perimetral'];

const DATAS = [
  { mes: 1, dia: 1, nome: 'Ano Novo', segmentos: AMBOS },
  { mes: 1, dia: 15, nome: 'Volta das férias: casa e comércio vazios', segmentos: PERIMETRAL },
  { mes: 1, dia: 20, nome: 'Planejamento do instalador para o ano', segmentos: ELETRONICA },
  { mes: 2, dia: 14, nome: 'Carnaval: imóvel fechado, perímetro protegido', segmentos: PERIMETRAL },
  { mes: 3, dia: 8, nome: 'Dia da Mulher', segmentos: AMBOS },
  { mes: 3, dia: 15, nome: 'Dia do Consumidor', segmentos: ELETRONICA },
  { mes: 5, dia: 1, nome: 'Dia do Trabalhador', segmentos: AMBOS },
  { mes: 5, dia: 25, nome: 'Dia da Indústria', segmentos: PERIMETRAL },
  { mes: 6, dia: 9, nome: 'Dia do Porteiro', segmentos: PERIMETRAL },
  { mes: 6, dia: 20, nome: 'Dia do Vigilante e da Segurança Privada', segmentos: AMBOS },
  { mes: 7, dia: 15, nome: 'Férias de julho: proteção do patrimônio', segmentos: PERIMETRAL },
  { mes: 7, dia: 16, nome: 'Dia do Comerciante', segmentos: ELETRONICA },
  { mes: 9, dia: 15, nome: 'Dia do Cliente', segmentos: AMBOS },
  { mes: 10, dia: 17, nome: 'Dia do Eletricista', segmentos: ELETRONICA },
  { mes: 11, dia: 27, nome: 'Black Friday', segmentos: AMBOS },
  { mes: 11, dia: 30, nome: 'Dia do Síndico', segmentos: PERIMETRAL },
  { mes: 12, dia: 10, nome: 'Estoque de fim de ano para a revenda', segmentos: ELETRONICA },
  { mes: 12, dia: 20, nome: 'Festas: casa e comércio seguros', segmentos: PERIMETRAL },
  { mes: 12, dia: 25, nome: 'Natal', segmentos: AMBOS },
];

const TEMAS = {
  'seguranca-eletronica': [
    { tema: 'Reels de bancada: configurando a câmera em 60s', formato: 'reels', forca: 'alta', porque: 'Conteúdo técnico curto é o mais salvo por instaladores; mostra domínio do produto.' },
    { tema: 'Carrossel comparativo: qual câmera para cada cenário', formato: 'carrossel', forca: 'alta', porque: 'Comparativos com especificação ajudam a revenda a vender e geram salvamentos.' },
    { tema: 'Unboxing e lançamento de fornecedor (Hikvision, JFL, Garen, Control iD)', formato: 'reels', forca: 'alta', porque: 'Novidade de marca forte traz alcance de não seguidores e marca a distribuidora como primeira a ter.' },
    { tema: 'Bastidores do CD e das filiais: estoque e entrega', formato: 'reels', forca: 'media', porque: 'Prova de disponibilidade e logística, principal argumento B2B.' },
    { tema: 'Treinamento e certificação: agenda do mês', formato: 'carrossel', forca: 'media', porque: 'Convida o instalador a ir à filial e gera leads qualificados.' },
    { tema: 'Erros comuns na instalação (e como evitar)', formato: 'carrossel', forca: 'media', porque: 'Formato "erros" tem alta taxa de comentários e compartilhamento entre técnicos.' },
  ],
  'seguranca-perimetral': [
    { tema: 'Reels "o que a câmera viu" (casos reais, sem identificar pessoas)', formato: 'reels', forca: 'alta', porque: 'Formato de maior retenção do segmento; cuidado com LGPD e imagem de terceiros.' },
    { tema: 'Antes e depois da concertina ou cerca elétrica', formato: 'carrossel', forca: 'alta', porque: 'Prova visual de qualidade; combina com depoimento do síndico ou do dono.' },
    { tema: 'Checklist de segurança para condomínio nas férias', formato: 'carrossel', forca: 'alta', porque: 'Checklists são os posts mais salvos; sazonal em julho e dezembro.' },
    { tema: 'Tecnologia explicada em 30s: cerca, concertina, controle de acesso', formato: 'reels', forca: 'media', porque: 'Reduz a objeção de preço mostrando o valor.' },
    { tema: 'Mitos e verdades sobre cerca elétrica', formato: 'carrossel', forca: 'media', porque: 'Gera comentários e perguntas, que alimentam o próximo conteúdo.' },
    { tema: 'Norma e segurança: o que o síndico precisa saber', formato: 'carrossel', forca: 'media', porque: 'Conteúdo de autoridade para decisor de condomínio e indústria.' },
  ],
};

const HASHTAGS = {
  'seguranca-eletronica': ['#segurancaeletronica', '#cftv', '#instalador', '#distribuidora', '#controledeacesso', '#revenda', '#hikvision', '#automatizador'],
  'seguranca-perimetral': ['#segurancaperimetral', '#concertina', '#cercaeletrica', '#segurancapatrimonial', '#condominioseguro', '#monitoramento24h', '#sindico', '#protecaoperimetral'],
};

export const ehPerimetral = (conta) => conta.segmento === 'seguranca-perimetral';

export function radarTendencias(conta, { hoje = new Date(), pesquisa = null } = {}) {
  const datas = DATAS.filter((d) => d.segmentos.includes(conta.segmento)).map((d) => {
    const ano = d.mes < hoje.getMonth() + 1 || (d.mes === hoje.getMonth() + 1 && d.dia < hoje.getDate()) ? hoje.getFullYear() + 1 : hoje.getFullYear();
    const data = new Date(ano, d.mes - 1, d.dia);
    return { ...d, data: data.toISOString().slice(0, 10), emDias: Math.round((data - hoje) / 86400000) };
  }).filter((d) => d.emDias >= 0 && d.emDias <= 60).sort((a, b) => a.emDias - b.emDias);

  const temas = (pesquisa?.[conta.id]?.temas ?? TEMAS[conta.segmento] ?? TEMAS['seguranca-eletronica']).map((t) => ({
    ...t, ideiaPost: ideia(t, conta),
  }));

  return {
    atualizadoEm: hoje.toISOString(), fonte: pesquisa ? 'pesquisa-web' : 'base-curada',
    datas: datas.map((d) => ({ ...d, ideiaPost: `${d.nome}: ${ehPerimetral(conta) ? 'post de utilidade com dica de segurança para a data' : 'oferta ou kit temático para a revenda e o instalador se anteciparem'}` })),
    temas, hashtags: pesquisa?.[conta.id]?.hashtags ?? HASHTAGS[conta.segmento] ?? HASHTAGS['seguranca-eletronica'],
  };
}

function ideia(t, conta) {
  return `${conta.nome}: ${t.tema.replace(/^Reels |^Carrossel /i, '')} — ${t.formato}, gancho nos 2 primeiros segundos, CTA para o WhatsApp${ehPerimetral(conta) ? '' : ' da filial mais próxima'}.`;
}
