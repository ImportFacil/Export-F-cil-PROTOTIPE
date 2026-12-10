// Radar de tendências: datas comemorativas dos próximos 60 dias + temas/formatos em alta por segmento.
// Os temas vêm de uma base curada aqui. Fase 3: uma etapa de pesquisa na web gravará
// social/dados/tendencias-pesquisa.json e este módulo passará a usá-lo (o arquivo já é lido se existir).
//
// Segmentos: 'seguranca-eletronica' (Modesto: distribuição B2B para instaladores e revendas)
//            'seguranca-perimetral' (Perimetral: segurança patrimonial e de perímetro para o cliente final)

import { isoLocal, carnaval, blackFriday } from '../util.mjs';

const AMBOS = ['seguranca-eletronica', 'seguranca-perimetral'];
const ELETRONICA = ['seguranca-eletronica'];
const PERIMETRAL = ['seguranca-perimetral'];

const DATAS = [
  { mes: 1, dia: 1, nome: 'Ano Novo', segmentos: AMBOS },
  { mes: 1, dia: 15, nome: 'Volta das férias: casa e comércio vazios', segmentos: PERIMETRAL },
  { mes: 1, dia: 20, nome: 'Planejamento do instalador para o ano', segmentos: ELETRONICA },
  { movel: carnaval, nome: 'Carnaval: imóvel fechado, perímetro protegido', segmentos: PERIMETRAL },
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
  { movel: blackFriday, nome: 'Black Friday', segmentos: AMBOS },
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
  const hojeDia = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
  const datas = DATAS.filter((d) => d.segmentos.includes(conta.segmento)).flatMap((d) => [hoje.getFullYear(), hoje.getFullYear() + 1].map((ano) => {
    const data = d.movel ? d.movel(ano) : new Date(ano, d.mes - 1, d.dia);
    const { movel, ...resto } = d;
    return { ...resto, mes: data.getMonth() + 1, dia: data.getDate(), data: isoLocal(data), emDias: Math.round((data - hojeDia) / 86400000) };
  })).filter((d) => d.emDias >= 0 && d.emDias <= 60).sort((a, b) => a.emDias - b.emDias);

  const daPesquisa = pesquisa?.[conta.id]?.temas;
  const temas = (daPesquisa?.length ? daPesquisa : TEMAS[conta.segmento] ?? TEMAS['seguranca-eletronica']).map((t) => ({
    ...t, ideiaPost: ideia(t, conta),
  }));

  return {
    atualizadoEm: hoje.toISOString(), fonte: pesquisa ? 'pesquisa-web' : 'base-curada',
    datas: datas.map((d) => ({ ...d, ideiaPost: ehPerimetral(conta) ? 'Post de utilidade com uma dica de segurança ligada à data.' : 'Oferta ou kit temático para a revenda e o instalador se anteciparem.' })),
    temas, hashtags: hashtags(conta, pesquisa?.[conta.id]?.hashtags),
  };
}

// Hashtags: as sementes do config primeiro, completadas pela base do segmento (ou pela pesquisa, quando houver).
function hashtags(conta, daPesquisa) {
  const semente = (conta.hashtagsSemente ?? []).map((h) => `#${h.replace(/^#/, '')}`);
  const base = daPesquisa?.length ? daPesquisa : HASHTAGS[conta.segmento] ?? HASHTAGS['seguranca-eletronica'];
  return [...new Set([...semente, ...base])].slice(0, 10);
}

function ideia(t, conta) {
  return `Gancho nos 2 primeiros segundos e CTA para o WhatsApp${ehPerimetral(conta) ? '' : ' da filial mais próxima'}.`;
}
