import { Status } from './models';


export const pad = (n: number) => String(n).padStart(2, '0');

export function iso(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function parseIso(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}

export function today(): string {
  return iso(new Date());
}

export function showDate(s: string): string {
  if (!s) return '—';
  const [y, m, d] = s.split('-');
  return `${d}/${m}/${y}`;
}

export function parseDays(s: string): number[] {
  return [...s].filter(r => r >= '0' && r <= '6').map(Number);
}

export function endDate(start: Date, classes: number, days: number[], holidays: Map<string, string>): Date {
  if (classes <= 0 || days.length === 0) return start;
  let d = start, n = 0;
  for (;;) {
    if (days.includes(d.getDay()) && !holidays.has(iso(d))) {
      n++;
      if (n === classes) return d;
    }
    d = addDays(d, 1);
  }
}

export function statusClass(s: Status): string {
  return normalize(s).replace(/ /g, '-');
}

export function ageOf(birth: string): string {
  if (!birth) return '';
  const b = parseIso(birth), n = new Date();
  let a = n.getFullYear() - b.getFullYear();
  if (n.getMonth() < b.getMonth() || (n.getMonth() === b.getMonth() && n.getDate() < b.getDate())) a--;
  return String(a);
}

export const dayLetters = ['D', 'L', 'M', 'X', 'J', 'V', 'S'];

export function daysText(s: string): string {
  return parseDays(s).map(d => dayLetters[d]).join('-');
}

export function money(n: number): string {
  return 'Bs ' + n.toLocaleString('es-BO');
}

export function normalize(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().split(/\s+/).filter(Boolean).join(' ');
}

export const months = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

export function longDate(d: Date): string {
  return d.toLocaleDateString('es-BO', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}
