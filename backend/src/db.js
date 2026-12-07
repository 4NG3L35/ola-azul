import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

export const db = new DatabaseSync(fileURLToPath(new URL('../olaazul.db', import.meta.url)));

db.exec(`
CREATE TABLE IF NOT EXISTS alumnos (
  id INTEGER PRIMARY KEY,
  lastNames TEXT NOT NULL,
  firstNames TEXT NOT NULL,
  ci TEXT NOT NULL DEFAULT '',
  birthDate TEXT NOT NULL DEFAULT '',
  gender TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  guardianName TEXT NOT NULL DEFAULT '',
  guardianPhone TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS paquetes (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  classes INTEGER NOT NULL,
  price REAL NOT NULL,
  daysPerWeek INTEGER NOT NULL,
  defaultDays TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS feriados (
  date TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'Feriado'
);
CREATE TABLE IF NOT EXISTS inscripciones (
  id INTEGER PRIMARY KEY,
  studentId INTEGER NOT NULL REFERENCES alumnos(id),
  packageId INTEGER NOT NULL,
  packageName TEXT NOT NULL,
  classes INTEGER NOT NULL,
  course TEXT NOT NULL,
  level TEXT NOT NULL,
  schedule TEXT NOT NULL,
  days TEXT NOT NULL,
  start TEXT NOT NULL,
  end TEXT NOT NULL,
  price REAL NOT NULL,
  discount REAL NOT NULL DEFAULT 0,
  discountReason TEXT NOT NULL DEFAULT '',
  total REAL NOT NULL,
  cash REAL NOT NULL DEFAULT 0,
  qr REAL NOT NULL DEFAULT 0,
  card TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS asistencias (
  id INTEGER PRIMARY KEY,
  enrollmentId INTEGER NOT NULL REFERENCES inscripciones(id),
  date TEXT NOT NULL,
  at TEXT NOT NULL,
  UNIQUE (enrollmentId, date)
);
CREATE TABLE IF NOT EXISTS congelamientos (
  id INTEGER PRIMARY KEY,
  enrollmentId INTEGER NOT NULL REFERENCES inscripciones(id),
  start TEXT NOT NULL,
  ret TEXT NOT NULL,
  reason TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  reactivated TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS reprogramaciones (
  id INTEGER PRIMARY KEY,
  enrollmentId INTEGER NOT NULL REFERENCES inscripciones(id),
  missed TEXT NOT NULL,
  agreed TEXT NOT NULL,
  reason TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS auditoria (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL,
  action TEXT NOT NULL,
  entity TEXT NOT NULL,
  detail TEXT NOT NULL
);
`);

if (!db.prepare('SELECT 1 FROM pragma_table_info(?) WHERE name = ?').get('paquetes', 'active')) {
  db.exec('ALTER TABLE paquetes ADD COLUMN active INTEGER NOT NULL DEFAULT 1');
}

if (db.prepare('SELECT COUNT(*) n FROM paquetes').get().n === 0) {
  const ins = db.prepare('INSERT INTO paquetes (id, name, classes, price, daysPerWeek, defaultDays) VALUES (?, ?, ?, ?, ?, ?)');
  [
    [1, 'Intensivo', 20, 280, 5, '12345'],
    [2, 'Regular', 12, 220, 3, '135'],
    [3, 'Básico', 8, 160, 2, '24'],
    [4, 'Fin de semana', 4, 90, 1, '6'],
  ].forEach((p) => ins.run(...p));
}

const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const plus = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

function easter(year) {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  return new Date(year, Math.floor((h + l - 7 * m + 114) / 31) - 1, ((h + l - 7 * m + 114) % 31) + 1);
}

export function holidaysOf(year) {
  const fixed = (m, d, name, moveSunday) => {
    const t = new Date(year, m - 1, d);
    return [iso(moveSunday && t.getDay() === 0 ? plus(t, 1) : t), name];
  };
  const e = easter(year);
  const rel = (n, name) => [iso(plus(e, n)), name];
  return [
    fixed(1, 1, 'Año Nuevo', false), fixed(1, 22, 'Estado Plurinacional', true),
    rel(-48, 'Carnaval'), rel(-47, 'Carnaval'), rel(-2, 'Viernes Santo'),
    fixed(5, 1, 'Día del Trabajo', true), rel(60, 'Corpus Christi'), fixed(6, 21, 'Año Nuevo Andino', false),
    fixed(8, 6, 'Independencia', true), fixed(9, 14, 'Día de Cochabamba', false),
    fixed(11, 2, 'Todos Santos', true), fixed(12, 25, 'Navidad', false),
  ];
}

if (db.prepare('SELECT COUNT(*) n FROM feriados').get().n === 0) {
  const ins = db.prepare('INSERT OR IGNORE INTO feriados (date, name, kind) VALUES (?, ?, ?)');
  for (let y = 2021; y <= new Date().getFullYear() + 2; y++) holidaysOf(y).forEach(([d, n]) => ins.run(d, n, 'Feriado'));
}

export const studentFields = ['id', 'lastNames', 'firstNames', 'ci', 'birthDate', 'gender', 'address', 'phone', 'guardianName', 'guardianPhone'];
export const enrollmentFields = ['id', 'studentId', 'packageId', 'packageName', 'classes', 'course', 'level', 'schedule', 'days', 'start', 'end', 'price', 'discount', 'discountReason', 'total', 'cash', 'qr', 'card'];

export const packageFields = ['id', 'name', 'classes', 'price', 'daysPerWeek', 'defaultDays', 'active'];
export const holidayFields = ['date', 'name', 'kind'];
export const closureKinds = ['Feriado', 'Mantenimiento', 'Otro cierre'];

export const attendanceFields = ['id', 'enrollmentId', 'date', 'at'];
export const freezeFields = ['id', 'enrollmentId', 'start', 'ret', 'reason', 'note', 'reactivated'];
export const rescheduleFields = ['id', 'enrollmentId', 'missed', 'agreed', 'reason', 'note'];

export const upsert = (table, fields, row) =>
  db.prepare(`INSERT OR REPLACE INTO ${table} (${fields}) VALUES (${fields.map(() => '?')})`).run(...fields.map((f) => row[f] ?? ''));

export function log(action, entity, detail) {
  db.prepare('INSERT INTO auditoria (at, action, entity, detail) VALUES (?, ?, ?, ?)').run(new Date().toLocaleString('es-BO'), action, entity, detail);
}

export function transaction(fn) {
  db.exec('BEGIN');
  try {
    fn();
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}
