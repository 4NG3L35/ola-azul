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

export function easter(year: number): Date {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100;
  const d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month - 1, day);
}

export function holidaysOf(year: number): [string, string][] {
  const fixed = (m: number, d: number, name: string, moveSunday: boolean): [string, string] => {
    let t = new Date(year, m - 1, d);
    if (moveSunday && t.getDay() === 0) t = addDays(t, 1);
    return [iso(t), name];
  };
  const e = easter(year);
  const rel = (n: number, name: string): [string, string] => [iso(addDays(e, n)), name];
  return [
    fixed(1, 1, 'Año Nuevo', false), fixed(1, 22, 'Estado Plurinacional', true),
    rel(-48, 'Carnaval'), rel(-47, 'Carnaval'), rel(-2, 'Viernes Santo'),
    fixed(5, 1, 'Día del Trabajo', true), rel(60, 'Corpus Christi'), fixed(6, 21, 'Año Nuevo Andino', false),
    fixed(8, 6, 'Independencia', true), fixed(9, 14, 'Día de Cochabamba', false),
    fixed(11, 2, 'Todos Santos', true), fixed(12, 25, 'Navidad', false),
  ];
}

export function holidayMap(from: number, to: number): Map<string, string> {
  const out = new Map<string, string>();
  for (let y = from; y <= to; y++) for (const [d, n] of holidaysOf(y)) out.set(d, n);
  return out;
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

export function status(end: string): Status {
  if (!end) return 'Sin inscripción';
  return end >= today() ? 'Activo' : 'Vencido';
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
