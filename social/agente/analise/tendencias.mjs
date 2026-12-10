// Radar de tendências: datas comemorativas dos próximos 60 dias + temas/formatos em alta por segmento.
// No modo simulado os temas vêm de uma base curada aqui. No modo real, a etapa "pesquisar" do workflow
// grava social/dados/tendencias-pesquisa.json (pesquisa na web feita pelo agente), e este módulo o incorpora.

const DATAS = [
  { mes: 1, dia: 1, nome: 'Ano Novo', segmentos: ['distribuicao', 'seguranca'] },
  { mes: 1, dia: 15, nome: 'Volta das férias: casa vazia?', segmentos: ['seguranca'] },
  { mes: 2, dia: 14, nome: 'Carnaval (temporada)', segmentos: ['distribuicao', 'seguranca'] },
  { mes: 3, dia: 8, nome: 'Dia da Mulher', segmentos: ['distribuicao', 'seguranca'] },
  { mes: 3, dia: 15, nome: 'Dia do Consumidor', segmentos: ['distribuicao'] },
  { mes: 4, dia: 20, nome: 'Páscoa (temporada)', segmentos: ['distribuicao'] },
  { mes: 5, dia: 1, nome: 'Dia do Trabalhador', segmentos: ['distribuicao', 'seguranca'] },
  { mes: 5, dia: 10, nome: 'Dia das Mães', segmentos: ['distribuicao'] },
  { mes: 6, dia: 12, nome: 'Dia dos Namorados', segmentos: ['distribuicao'] },
  { mes: 6, dia: 24, nome: 'Festas juninas', segmentos: ['distribuicao'] },
  { mes: 7, dia: 15, nome: 'Férias de julho: proteção da casa', segmentos: ['seguranca'] },
  { mes: 8, dia: 10, nome: 'Dia dos Pais', segmentos: ['distribuicao'] },
  { mes: 9, dia: 15, nome: 'Dia do Cliente', segmentos: ['distribuicao', 'seguranca'] },
  { mes: 10, dia: 12, nome: 'Dia das Crianças', segmentos: ['distribuicao'] },
  { mes: 10, dia: 20, nome: 'Dia do Vigilante (20/06) e Semana da Segurança', segmentos: ['seguranca'] },
  { mes: 11, dia: 27, nome: 'Black Friday', segmentos: ['distribuicao', 'seguranca'] },
  { mes: 12, dia: 10, nome: 'Compras de fim de ano', segmentos: ['distribuicao'] },
  { mes: 12, dia: 20, nome: 'Festas: casa e comércio seguros', segmentos: ['seguranca'] },
  { mes: 12, dia: 25, nome: 'Natal', segmentos: ['distribuicao', 'seguranca'] },
];

const TEMAS = {
  distribuicao: [
    { tema: 'Bastidores do estoque em Reels de 15s', formato: 'reels', forca: 'alta', porque: 'Conteúdo de "como funciona por dentro" segue entre os mais salvos no B2B.' },
    { tema: 'Carrossel "quanto rende cada caixa" para o varejista', formato: 'carrossel', forca: 'alta', porque: 'Educação com número concreto gera salvamento e compartilhamento entre lojistas.' },
    { tema: 'Antes e depois da gôndola do cliente', formato: 'reels', forca: 'media', porque: 'Prova social visual; funciona melhor com o cliente aparecendo.' },
    { tema: 'Lista de preços da semana em Stories com enquete', formato: 'stories', forca: 'media', porque: 'Enquete sobe a retenção e dá leitura de demanda.' },
    { tema: 'Reels com áudio em alta mostrando a rota de entrega', formato: 'reels', forca: 'media', porque: 'Áudios em alta aumentam a distribuição para não seguidores.' },
  ],
  seguranca: [
    { tema: 'Reels "o que a câmera viu" (casos reais, sem identificar pessoas)', formato: 'reels', forca: 'alta', porque: 'Formato de maior retenção do segmento; cuidado com LGPD e imagem de terceiros.' },
    { tema: 'Carrossel de checklist de segurança para férias', formato: 'carrossel', forca: 'alta', porque: 'Checklists são os posts mais salvos; sazonal em julho e dezembro.' },
    { tema: 'Tecnologia explicada em 30s: câmera com IA, cerca, controle de acesso', formato: 'reels', forca: 'media', porque: 'Reduz a objeção de preço mostrando o valor.' },
    { tema: 'Antes e depois da instalação', formato: 'carrossel', forca: 'media', porque: 'Prova de qualidade; combina com depoimento do cliente.' },
    { tema: 'Mitos e verdades sobre alarmes monitorados', formato: 'carrossel', forca: 'media', porque: 'Gera comentários e perguntas, que alimentam o próximo conteúdo.' },
  ],
};

const HASHTAGS = {
  distribuicao: ['#atacado', '#distribuidora', '#varejo', '#revenda', '#atacarejo', '#lojista', '#comercio'],
  seguranca: ['#segurancaeletronica', '#cftv', '#cercaeletrica', '#alarmemonitorado', '#monitoramento24h', '#controledeacesso', '#casasegura'],
};

export function radarTendencias(conta, { hoje = new Date(), pesquisa = null } = {}) {
  const em60 = new Date(hoje); em60.setDate(em60.getDate() + 60);
  const datas = DATAS.filter((d) => d.segmentos.includes(conta.segmento)).map((d) => {
    const ano = d.mes < hoje.getMonth() + 1 || (d.mes === hoje.getMonth() + 1 && d.dia < hoje.getDate()) ? hoje.getFullYear() + 1 : hoje.getFullYear();
    const data = new Date(ano, d.mes - 1, d.dia);
    return { ...d, data: data.toISOString().slice(0, 10), emDias: Math.round((data - hoje) / 86400000) };
  }).filter((d) => d.emDias >= 0 && d.emDias <= 60).sort((a, b) => a.emDias - b.emDias);

  const temas = (pesquisa?.[conta.id]?.temas ?? TEMAS[conta.segmento]).map((t) => ({
    ...t, ideiaPost: ideia(t, conta),
  }));

  return {
    atualizadoEm: hoje.toISOString(), fonte: pesquisa ? 'pesquisa-web' : 'base-curada',
    datas: datas.map((d) => ({ ...d, ideiaPost: `${d.nome}: ${conta.segmento === 'seguranca' ? 'post de utilidade com dica de segurança para a data' : 'oferta ou combo temático para o varejista se antecipar'}` })),
    temas, hashtags: pesquisa?.[conta.id]?.hashtags ?? HASHTAGS[conta.segmento],
  };
}

function ideia(t, conta) {
  return `${conta.nome}: ${t.tema.replace(/^Reels |^Carrossel /i, '')} — ${t.formato}, gancho nos 2 primeiros segundos, CTA para o WhatsApp.`;
}
