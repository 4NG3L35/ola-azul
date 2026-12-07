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

INSERT INTO paquetes VALUES (1, 'Intensivo', 20, 280, 5, '12345', 1);
INSERT INTO paquetes VALUES (2, 'Regular', 12, 220, 3, '135', 1);
INSERT INTO paquetes VALUES (3, 'Básico', 8, 160, 2, '24', 1);
INSERT INTO paquetes VALUES (4, 'Fin de semana', 4, 90, 1, '6', 1);

INSERT INTO feriados VALUES ('2026-01-01', 'Año Nuevo', 'Feriado');
INSERT INTO feriados VALUES ('2026-01-22', 'Estado Plurinacional', 'Feriado');
INSERT INTO feriados VALUES ('2026-02-16', 'Carnaval', 'Feriado');
INSERT INTO feriados VALUES ('2026-02-17', 'Carnaval', 'Feriado');
INSERT INTO feriados VALUES ('2026-04-03', 'Viernes Santo', 'Feriado');
INSERT INTO feriados VALUES ('2026-05-01', 'Día del Trabajo', 'Feriado');
INSERT INTO feriados VALUES ('2026-06-04', 'Corpus Christi', 'Feriado');
INSERT INTO feriados VALUES ('2026-06-21', 'Año Nuevo Andino', 'Feriado');
INSERT INTO feriados VALUES ('2026-08-06', 'Independencia', 'Feriado');
INSERT INTO feriados VALUES ('2026-09-14', 'Día de Cochabamba', 'Feriado');
INSERT INTO feriados VALUES ('2026-11-02', 'Todos Santos', 'Feriado');
INSERT INTO feriados VALUES ('2026-12-25', 'Navidad', 'Feriado');
INSERT INTO feriados VALUES ('2027-01-01', 'Año Nuevo', 'Feriado');
INSERT INTO feriados VALUES ('2027-01-22', 'Estado Plurinacional', 'Feriado');
INSERT INTO feriados VALUES ('2027-02-08', 'Carnaval', 'Feriado');
INSERT INTO feriados VALUES ('2027-02-09', 'Carnaval', 'Feriado');
INSERT INTO feriados VALUES ('2027-03-26', 'Viernes Santo', 'Feriado');
INSERT INTO feriados VALUES ('2027-05-01', 'Día del Trabajo', 'Feriado');
INSERT INTO feriados VALUES ('2027-05-27', 'Corpus Christi', 'Feriado');
INSERT INTO feriados VALUES ('2027-06-21', 'Año Nuevo Andino', 'Feriado');
INSERT INTO feriados VALUES ('2027-08-06', 'Independencia', 'Feriado');
INSERT INTO feriados VALUES ('2027-09-14', 'Día de Cochabamba', 'Feriado');
INSERT INTO feriados VALUES ('2027-11-02', 'Todos Santos', 'Feriado');
INSERT INTO feriados VALUES ('2027-12-25', 'Navidad', 'Feriado');
