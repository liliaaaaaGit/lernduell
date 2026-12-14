const TZ = 'Europe/Berlin';
const dayFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
const clockFmt = new Intl.DateTimeFormat('de-DE', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });

// 'YYYY-MM-DD' in Berliner Zeit
export const berlinDay = (date = new Date()) => dayFmt.format(date);
export const clock = (date) => clockFmt.format(new Date(date));

// Reine Datumsrechnung auf 'YYYY-MM-DD' (UTC-basiert, ohne Zeitzonen-Fallen)
const toUTC = (d) => { const [y, m, dd] = d.split('-').map(Number); return Date.UTC(y, m - 1, dd); };
const fromUTC = (t) => new Date(t).toISOString().slice(0, 10);
export const addDays = (d, n) => fromUTC(toUTC(d) + n * 86400000);
export const diffDays = (a, b) => Math.round((toUTC(a) - toUTC(b)) / 86400000);
export const weekday = (d) => (new Date(toUTC(d)).getUTCDay() + 6) % 7; // 0 = Montag
export const mondayOf = (d) => addDays(d, -weekday(d));
export const monthStart = (d) => d.slice(0, 8) + '01';
export const addMonths = (d, n) => {
  const [y, m] = d.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1 + n, 1));
  return fromUTC(t.getTime());
};
export const daysInMonth = (d) => {
  const [y, m] = d.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
};

const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
export const WEEKDAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
export const monthName = (d) => `${MONTHS[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}`;
export const shortDate = (d) => `${Number(d.slice(8, 10))}.${Number(d.slice(5, 7))}.`;

// Dauer hübsch: 1h 25min / 45min / 0min
export const fmtDur = (seconds) => {
  const m = Math.floor((seconds || 0) / 60);
  const h = Math.floor(m / 60);
  if (h === 0) return `${m}min`;
  return m % 60 ? `${h}h ${m % 60}min` : `${h}h`;
};
export const fmtHours = (seconds) => {
  const h = (seconds || 0) / 3600;
  return h >= 10 ? `${Math.round(h)}h` : `${(Math.round(h * 10) / 10).toString().replace('.', ',')}h`;
};
export const fmtClock = (totalSeconds) => {
  const s = Math.max(0, Math.ceil(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${pad(m)}:${pad(sec)}`;
};
