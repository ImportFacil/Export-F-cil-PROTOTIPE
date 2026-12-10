// Utilidades compartilhadas: datas no fuso de São Paulo e formatação em pt-BR.
export const FUSO = 'America/Sao_Paulo';
export const DESLOC = '-03:00'; // o Brasil não tem horário de verão desde 2019
export const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab'];

// AAAA-MM-DD a partir dos campos locais da data (toISOString mudaria o dia em fusos a leste de UTC).
export const isoLocal = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const chaveMes = (d) => isoLocal(d).slice(0, 7);
export const mesSeguinte = (d) => new Date(d.getFullYear(), d.getMonth() + 1, 1);
export const mesAnterior = (d) => new Date(d.getFullYear(), d.getMonth() - 1, 1);

// Hora e dia da semana de um instante (timestamp ISO) no horário de São Paulo, independentemente do fuso da máquina.
const partesSP = new Intl.DateTimeFormat('en-US', { timeZone: FUSO, hour: 'numeric', hourCycle: 'h23', weekday: 'short', year: 'numeric', month: '2-digit', day: '2-digit' });
export function instanteSP(iso) {
  const p = Object.fromEntries(partesSP.formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  const dia = { Sun: 'dom', Mon: 'seg', Tue: 'ter', Wed: 'qua', Thu: 'qui', Fri: 'sex', Sat: 'sab' }[p.weekday];
  return { hora: Number(p.hour), diaSemana: dia, data: `${p.year}-${p.month}-${p.day}` };
}

// Normaliza um horário de publicação para "AAAA-MM-DDTHH:MM:SS-03:00". Devolve null se inválido.
export function normalizarHorario(valor) {
  if (typeof valor !== 'string') return null;
  const semZona = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})(?::(\d{2}))?$/.exec(valor);
  if (semZona) return `${semZona[1]}T${semZona[2]}:${semZona[3] ?? '00'}${DESLOC}`;
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(valor)) return null;
  const t = Date.parse(valor);
  if (Number.isNaN(t)) return null;
  const p = new Intl.DateTimeFormat('en-US', { timeZone: FUSO, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(new Date(t));
  const o = Object.fromEntries(p.map((x) => [x.type, x.value]));
  return `${o.year}-${o.month}-${o.day}T${o.hour}:${o.minute}:${o.second}${DESLOC}`;
}

export const fmtNum = (n) => (n == null ? '—' : Number(n).toLocaleString('pt-BR'));
export const fmtPct = (n, casas = 1) => (n == null ? '—' : `${Number(n).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas })}%`);
export const fmtDec = (n, casas = 1) => (n == null ? '—' : Number(n).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas }));
export const dataBR = (iso) => iso.slice(0, 10).split('-').reverse().join('/');
export const nomeMes = (d) => d.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
export const emDiasTexto = (n) => (n === 0 ? 'hoje' : n === 1 ? 'amanhã' : `em ${n} dias`);

// Datas móveis.
export function pascoa(ano) { // algoritmo de Meeus/Jones/Butcher
  const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31), dia = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(ano, mes - 1, dia);
}
export const carnaval = (ano) => { const d = pascoa(ano); d.setDate(d.getDate() - 47); return d; }; // terça-feira
export const blackFriday = (ano) => { const d = new Date(ano, 10, 1); const quarta = (4 - d.getDay() + 7) % 7; d.setDate(1 + quarta + 21 + 1); return d; }; // sexta após a 4ª quinta de novembro
