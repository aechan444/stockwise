// Currency and date formatting in one place. Change LOCALE/CURRENCY to localize the whole app.
const LOCALE = 'en-PH';
const CURRENCY = 'PHP';

const moneyFmt = new Intl.NumberFormat(LOCALE, { style: 'currency', currency: CURRENCY });
const moneyCompactFmt = new Intl.NumberFormat(LOCALE, {
  style: 'currency',
  currency: CURRENCY,
  notation: 'compact',
  maximumFractionDigits: 1,
});
const numberFmt = new Intl.NumberFormat(LOCALE);

export const money = (n) => moneyFmt.format(n ?? 0);
export const moneyCompact = (n) => moneyCompactFmt.format(n ?? 0);
export const number = (n) => numberFmt.format(n ?? 0);
export const percent = (n, digits = 0) => `${(n ?? 0).toFixed(digits)}%`;

/** API timestamps are local "YYYY-MM-DD HH:MM:SS" strings. */
export const parseDateTime = (s) => new Date(s.replace(' ', 'T'));
export const parseDay = (s) => new Date(`${s}T00:00:00`);

export const dateTime = (s) =>
  parseDateTime(s).toLocaleString(LOCALE, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
export const dayShort = (s) => parseDay(s).toLocaleDateString(LOCALE, { month: 'short', day: 'numeric' });
export const weekday = (s) => parseDay(s).toLocaleDateString(LOCALE, { weekday: 'short' });
export const dayMedium = (s) => parseDay(s).toLocaleDateString(LOCALE, { month: 'short', day: 'numeric', year: 'numeric' });
export const dayLong =(s) => parseDay(s).toLocaleDateString(LOCALE, { month: 'long', day: 'numeric', year: 'numeric' });

export function timeAgo(s) {
  if (!s) return 'Never';
  const seconds = Math.round((Date.now() - parseDateTime(s).getTime()) / 1000);
  if (seconds < 60) return 'Just now';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hr ago`;
  const days = Math.round(hours / 24);
  return days === 1 ? 'Yesterday' : `${days} days ago`;
}

/** Local YYYY-MM-DD for a Date. */
export function isoDate(d = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function daysAgo(n) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return isoDate(d);
}
