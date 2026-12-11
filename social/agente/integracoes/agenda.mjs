// Agenda: leva o cronograma para o Google Agenda.
//  1) Sempre: gera um arquivo .ics (um evento por post) que pode ser importado/assinado no Google Agenda.
//  2) Se houver credenciais (GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REFRESH_TOKEN e, opcionalmente,
//     GOOGLE_AGENDA_ID), sincroniza direto pela Calendar API v3, criando ou atualizando cada evento
//     (idempotente: o post é identificado por extendedProperties.private.radarId).

const TZ = 'America/Sao_Paulo';

const dobrar = (linha) => { // RFC 5545: linhas de até 75 octetos, sem partir um caractere (emoji incluído)
  const partes = []; let atual = '', bytes = 0;
  for (const ch of linha) { // itera por code point
    const b = Buffer.byteLength(ch);
    if (bytes + b > 73) { partes.push(atual); atual = ' '; bytes = 1; }
    atual += ch; bytes += b;
  }
  partes.push(atual); return partes.join('\r\n');
};
const escIcs = (s) => String(s ?? '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const compacto = (iso) => iso.replace(/[-:]/g, '').replace(/\.\d{3}/, ''); // 2027-01-05T18:00:00 → 20270105T180000
const localDe = (agendarPara) => agendarPara.slice(0, 19); // descarta o deslocamento; a hora já é local de SP
const somarMin = (local, min) => { const d = new Date(`${local}Z`); d.setUTCMinutes(d.getUTCMinutes() + min); return d.toISOString().slice(0, 19); };

export function resumoEvento(conta, post) {
  return `[${conta.nome.split(' ')[0]}] ${post.nomeFormato}: ${post.tema}`;
}

export function descricaoEvento(conta, post, urlPainel) {
  const arte = post.arteEscolhida ? `Arte escolhida: opção ${post.arteEscolhida}` : `Artes: ${post.artes?.length ?? 0} opções aguardando escolha`;
  return [`Conta: @${conta.handle}`, `Status: ${post.status}`, `Pilar: ${post.pilar}`, '', post.legenda, '', post.hashtags.join(' '), '', arte, `Painel: ${urlPainel}#cronograma`].join('\n');
}

export function gerarIcs(itens, { agenda = {}, urlPainel = '', apenasAprovados = false, agora = new Date() } = {}) {
  const duracao = agenda.duracaoMin ?? 30;
  const linhas = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Insta Painel//Grupo Modesto//PT', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    `X-WR-CALNAME:${escIcs(agenda.nomeCalendario ?? 'Insta Painel')}`, `X-WR-TIMEZONE:${TZ}`,
    'BEGIN:VTIMEZONE', `TZID:${TZ}`, 'BEGIN:STANDARD', 'DTSTART:19700101T000000', 'TZOFFSETFROM:-0300', 'TZOFFSETTO:-0300', 'TZNAME:-03', 'END:STANDARD', 'END:VTIMEZONE'];
  let total = 0;
  for (const { conta, plano } of itens) {
    for (const post of plano.posts) {
      if (apenasAprovados && post.status === 'proposto') continue;
      const inicio = localDe(post.publicacao.agendarPara);
      linhas.push('BEGIN:VEVENT', `UID:${post.agenda.uid}`, `DTSTAMP:${compacto(agora.toISOString()).replace(/Z$/, '')}Z`,
        `DTSTART;TZID=${TZ}:${compacto(inicio)}`, `DTEND;TZID=${TZ}:${compacto(somarMin(inicio, duracao))}`,
        `SUMMARY:${escIcs(resumoEvento(conta, post))}`, `DESCRIPTION:${escIcs(descricaoEvento(conta, post, urlPainel))}`,
        `CATEGORIES:${escIcs(conta.nome)},Instagram,${escIcs(post.status)}`, `STATUS:${post.status === 'proposto' ? 'TENTATIVE' : 'CONFIRMED'}`);
      for (const min of agenda.lembretesMin ?? [60]) linhas.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${escIcs('Publicar: ' + post.tema)}`, `TRIGGER:-PT${min}M`, 'END:VALARM');
      linhas.push('END:VEVENT');
      total++;
    }
  }
  linhas.push('END:VCALENDAR');
  return { texto: linhas.map(dobrar).join('\r\n') + '\r\n', total };
}

// ---------- Google Calendar API ----------
export const googleDisponivel = (env = process.env) => Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET && env.GOOGLE_REFRESH_TOKEN);

async function tokenGoogle(env) {
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, refresh_token: env.GOOGLE_REFRESH_TOKEN, grant_type: 'refresh_token' }),
  });
  const j = await r.json();
  if (j.error === 'invalid_grant') throw new Error('Google OAuth: refresh token inválido ou expirado. Se o app OAuth está em "Testing", o token vence em 7 dias: publique o app e gere outro token.');
  if (!j.access_token) throw new Error(`Google OAuth: ${j.error_description ?? j.error ?? r.status}`);
  return j.access_token;
}

export async function sincronizarGoogleAgenda(itens, { agenda = {}, urlPainel = '', env = process.env, fetchFn = fetch } = {}) {
  const token = await tokenGoogle(env);
  const calendario = encodeURIComponent(env.GOOGLE_AGENDA_ID || 'primary');
  const base = `https://www.googleapis.com/calendar/v3/calendars/${calendario}/events`;
  const cab = { authorization: `Bearer ${token}`, 'content-type': 'application/json' };
  const resultado = { criados: 0, atualizados: 0, erros: [] };
  for (const { conta, plano } of itens) {
    for (const post of plano.posts) {
      const inicio = localDe(post.publicacao.agendarPara);
      const corpo = {
        summary: resumoEvento(conta, post), description: descricaoEvento(conta, post, urlPainel),
        start: { dateTime: inicio, timeZone: TZ }, end: { dateTime: somarMin(inicio, agenda.duracaoMin ?? 30), timeZone: TZ },
        colorId: conta.id === 'perimetral' ? '3' : '9', status: post.status === 'proposto' ? 'tentative' : 'confirmed',
        reminders: { useDefault: false, overrides: (agenda.lembretesMin ?? [60]).map((m) => ({ method: 'popup', minutes: m })) },
        extendedProperties: { private: { radarId: post.id, conta: conta.id, status: post.status } },
      };
      try {
        // Se a busca falhar (Google indisponível, token recusado), não dá para saber se o evento existe: pula, em vez de criar um duplicado.
        const rb = await fetchFn(`${base}?privateExtendedProperty=${encodeURIComponent('radarId=' + post.id)}&maxResults=1`, { headers: cab });
        const busca = await rb.json();
        if (!rb.ok) throw new Error(`busca do evento: ${busca.error?.message ?? rb.status}`);
        const existente = busca.items?.[0];
        const r = await fetchFn(existente ? `${base}/${existente.id}` : base, { method: existente ? 'PATCH' : 'POST', headers: cab, body: JSON.stringify(corpo) });
        const j = await r.json();
        if (!r.ok) throw new Error(j.error?.message ?? r.status);
        post.agenda.eventoId = j.id;
        resultado[existente ? 'atualizados' : 'criados']++;
      } catch (e) { resultado.erros.push({ post: post.id, erro: e.message }); }
    }
  }
  return resultado;
}
