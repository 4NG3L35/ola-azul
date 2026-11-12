import express from 'express';
import cors from 'cors';
import { db, enrollmentFields, log, studentFields, transaction, upsert } from './db.js';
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
    audit: db.prepare('SELECT at, action, entity, detail FROM auditoria ORDER BY id DESC LIMIT 300').all(),
  });
});

app.post('/api/datos/demo', (req, res) => {
  const { students = [], enrollments = [] } = req.body ?? {};
  transaction(() => {
    db.exec('DELETE FROM inscripciones; DELETE FROM alumnos; DELETE FROM auditoria');
    students.forEach((s) => upsert('alumnos', studentFields, s));
    enrollments.forEach((e) => upsert('inscripciones', enrollmentFields, e));
  });
  res.json({ students: students.length, enrollments: enrollments.length });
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
  log('eliminar', 'inscripción', `tarjeta ${e.card} de ${fullName(e.studentId)}`);
  db.prepare('DELETE FROM inscripciones WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

app.post('/api/chat', async (req, res) => {
  const text = String(req.body?.mensaje ?? '').trim();
  if (!text) return res.status(400).json({ error: 'Escribe una pregunta.' });
  res.json(await chat(text));
});

app.listen(3000, () => console.log('Ola Azul backend en http://localhost:3000'));
