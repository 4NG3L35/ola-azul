import express from 'express';
import cors from 'cors';
import { attendanceFields, closureKinds, db, enrollmentFields, freezeFields, holidayFields, log, packageFields, rescheduleFields, studentFields, transaction, upsert } from './db.js';
import { chat } from './chat.js';

const app = express();
app.use(cors());
app.use(express.json({ limit: '10mb' }));

const fullName = (id) => {
  const s = db.prepare('SELECT lastNames, firstNames FROM alumnos WHERE id = ?').get(id);
  return s ? `${s.lastNames} ${s.firstNames}` : '';
};

app.get('/api/datos', (req, res) => {
  res.json({
    students: db.prepare('SELECT * FROM alumnos ORDER BY id').all(),
    enrollments: db.prepare('SELECT * FROM inscripciones ORDER BY id').all(),
    packages: db.prepare('SELECT * FROM paquetes ORDER BY id').all(),
    holidays: db.prepare('SELECT * FROM feriados ORDER BY date').all(),
    attendance: db.prepare('SELECT * FROM asistencias ORDER BY id').all(),
    freezes: db.prepare('SELECT * FROM congelamientos ORDER BY id').all(),
    reschedules: db.prepare('SELECT * FROM reprogramaciones ORDER BY id').all(),
    audit: db.prepare('SELECT at, action, entity, detail FROM auditoria ORDER BY id DESC LIMIT 300').all(),
  });
});

app.post('/api/datos/demo', (req, res) => {
  const { students = [], enrollments = [], attendance = [], freezes = [], reschedules = [] } = req.body ?? {};
  transaction(() => {
    db.exec('DELETE FROM asistencias; DELETE FROM congelamientos; DELETE FROM reprogramaciones; DELETE FROM inscripciones; DELETE FROM alumnos; DELETE FROM auditoria');
    students.forEach((s) => upsert('alumnos', studentFields, s));
    enrollments.forEach((e) => upsert('inscripciones', enrollmentFields, e));
    attendance.forEach((a) => upsert('asistencias', attendanceFields, a));
    freezes.forEach((f) => upsert('congelamientos', freezeFields, f));
    reschedules.forEach((r) => upsert('reprogramaciones', rescheduleFields, r));
  });
  res.json({ students: students.length, enrollments: enrollments.length, attendance: attendance.length });
});

app.get('/api/alumnos', (req, res) => res.json(db.prepare('SELECT * FROM alumnos ORDER BY lastNames, firstNames').all()));

app.put('/api/alumnos/:id', (req, res) => {
  const s = { ...req.body, id: Number(req.params.id) };
  if (!s.lastNames?.trim() || !s.firstNames?.trim()) return res.status(400).json({ error: 'Apellidos y nombres son obligatorios.' });
  const other = s.ci && db.prepare('SELECT * FROM alumnos WHERE ci = ? AND id <> ?').get(s.ci, s.id);
  if (other) return res.status(409).json({ error: `El CI ${s.ci} ya está registrado para ${other.lastNames} ${other.firstNames}.` });
  const isNew = !db.prepare('SELECT 1 FROM alumnos WHERE id = ?').get(s.id);
  upsert('alumnos', studentFields, s);
  log(isNew ? 'crear' : 'editar', 'alumno', `${s.lastNames} ${s.firstNames}`);
  res.json(s);
});

app.delete('/api/alumnos/:id', (req, res) => {
  const n = db.prepare('SELECT COUNT(*) n FROM inscripciones WHERE studentId = ?').get(req.params.id).n;
  if (n > 0) return res.status(409).json({ error: `Este alumno tiene ${n} inscripciones. Elimine primero sus inscripciones.` });
  log('eliminar', 'alumno', fullName(req.params.id));
  db.prepare('DELETE FROM alumnos WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

app.put('/api/paquetes/:id', (req, res) => {
  const p = { ...req.body, id: Number(req.params.id), name: String(req.body?.name ?? '').trim().split(/\s+/).filter(Boolean).join(' ') };
  if (!p.name) return res.status(400).json({ error: 'Escriba el nombre del paquete.' });
  if (!(p.classes > 0) || !(p.price > 0)) return res.status(400).json({ error: 'Las clases y el precio deben ser mayores a cero.' });
  if (!(p.daysPerWeek >= 1 && p.daysPerWeek <= 6)) return res.status(400).json({ error: 'Los días por semana van de 1 a 6.' });
  if (db.prepare('SELECT 1 FROM paquetes WHERE lower(name) = lower(?) AND id <> ?').get(p.name, p.id)) return res.status(409).json({ error: `Ya existe un paquete llamado "${p.name}".` });
  const isNew = !db.prepare('SELECT 1 FROM paquetes WHERE id = ?').get(p.id);
  upsert('paquetes', packageFields, { ...p, active: p.active ? 1 : 0 });
  log(isNew ? 'crear' : 'editar', 'paquete', `${p.name}: ${p.classes} clases, Bs ${p.price}${p.active ? '' : ' (inactivo)'}`);
  res.json(p);
});

app.put('/api/feriados/:date', (req, res) => {
  const h = { date: req.params.date, name: String(req.body?.name ?? '').trim(), kind: req.body?.kind };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(h.date)) return res.status(400).json({ error: 'La fecha no es válida.' });
  if (!h.name) return res.status(400).json({ error: 'Escriba el motivo del cierre.' });
  if (!closureKinds.includes(h.kind)) return res.status(400).json({ error: 'Elija el tipo de cierre.' });
  upsert('feriados', holidayFields, h);
  log('crear', 'feriado', `${h.date}: ${h.name} (${h.kind})`);
  res.json(h);
});

app.delete('/api/feriados/:date', (req, res) => {
  const h = db.prepare('SELECT * FROM feriados WHERE date = ?').get(req.params.date);
  if (!h) return res.status(404).json({ error: 'Ese día no está cerrado.' });
  db.prepare('DELETE FROM feriados WHERE date = ?').run(h.date);
  log('eliminar', 'feriado', `${h.date}: ${h.name}`);
  res.json({ ok: true });
});

app.get('/api/inscripciones', (req, res) => res.json(db.prepare('SELECT * FROM inscripciones ORDER BY start DESC, id DESC').all()));

app.put('/api/inscripciones/:id', (req, res) => {
  const e = { ...req.body, id: Number(req.params.id) };
  if (!db.prepare('SELECT 1 FROM alumnos WHERE id = ?').get(e.studentId)) return res.status(400).json({ error: 'El alumno no existe.' });
  const other = e.card && db.prepare('SELECT * FROM inscripciones WHERE card = ? AND id <> ?').get(e.card, e.id);
  if (other) return res.status(409).json({ error: `La tarjeta N° ${e.card} ya está registrada para ${fullName(other.studentId)}.` });
  const isNew = !db.prepare('SELECT 1 FROM inscripciones WHERE id = ?').get(e.id);
  upsert('inscripciones', enrollmentFields, e);
  log(isNew ? 'crear' : 'editar', 'inscripción', `tarjeta ${e.card}, ${e.packageName}, Bs ${e.total} (efectivo ${e.cash}, QR ${e.qr})`);
  res.json(e);
});

app.delete('/api/inscripciones/:id', (req, res) => {
  const e = db.prepare('SELECT * FROM inscripciones WHERE id = ?').get(req.params.id);
  if (!e) return res.status(404).json({ error: 'La inscripción no existe.' });
  transaction(() => {
    for (const t of ['asistencias', 'congelamientos', 'reprogramaciones']) db.prepare(`DELETE FROM ${t} WHERE enrollmentId = ?`).run(e.id);
    db.prepare('DELETE FROM inscripciones WHERE id = ?').run(e.id);
    log('eliminar', 'inscripción', `tarjeta ${e.card} de ${fullName(e.studentId)}`);
  });
  res.json({ ok: true });
});

const cardOf = (id) => db.prepare('SELECT card, studentId FROM inscripciones WHERE id = ?').get(id);

function resource(path, table, fields, check, describe) {
  app.put(`/api/${path}/:id`, (req, res) => {
    const row = { ...req.body, id: Number(req.params.id) };
    const e = cardOf(row.enrollmentId);
    if (!e) return res.status(400).json({ error: 'La inscripción no existe.' });
    const error = check(row);
    if (error) return res.status(409).json({ error });
    const isNew = !db.prepare(`SELECT 1 FROM ${table} WHERE id = ?`).get(row.id);
    upsert(table, fields, row);
    log(isNew ? 'crear' : 'editar', describe.entity, `tarjeta ${e.card} de ${fullName(e.studentId)}: ${describe.detail(row)}`);
    res.json(row);
  });
  app.delete(`/api/${path}/:id`, (req, res) => {
    const row = db.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(req.params.id);
    if (!row) return res.status(404).json({ error: 'El registro no existe.' });
    const e = cardOf(row.enrollmentId);
    db.prepare(`DELETE FROM ${table} WHERE id = ?`).run(row.id);
    log('eliminar', describe.entity, `tarjeta ${e?.card} de ${fullName(e?.studentId)}: ${describe.detail(row)}`);
    res.json({ ok: true });
  });
}

resource('asistencias', 'asistencias', attendanceFields,
  (a) => (db.prepare('SELECT 1 FROM asistencias WHERE enrollmentId = ? AND date = ? AND id <> ?').get(a.enrollmentId, a.date, a.id) ? 'La asistencia de ese día ya está marcada.' : ''),
  { entity: 'asistencia', detail: (a) => a.date });
resource('congelamientos', 'congelamientos', freezeFields,
  (f) => (!f.reason ? 'Elija el motivo.' : f.ret <= f.start ? 'La fecha de regreso debe ser después del inicio.' : ''),
  { entity: 'congelamiento', detail: (f) => `${f.start} a ${f.ret} (${f.reason})${f.reactivated ? `, volvió el ${f.reactivated}` : ''}` });
resource('reprogramaciones', 'reprogramaciones', rescheduleFields,
  (r) => (!r.reason ? 'Elija el motivo.' : r.agreed < r.missed ? 'La fecha de reposición debe ser después de la falta.' : ''),
  { entity: 'reprogramación', detail: (r) => `faltó ${r.missed}, repone ${r.agreed} (${r.reason})` });

app.post('/api/chat', async (req, res) => {
  const text = String(req.body?.mensaje ?? '').trim();
  if (!text) return res.status(400).json({ error: 'Escribe una pregunta.' });
  res.json(await chat(text));
});

app.listen(3000, () => console.log('Ola Azul backend en http://localhost:3000'));
