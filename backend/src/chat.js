import { db } from './db.js';

const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
db.function('norm', (v) => norm(String(v ?? '')));
const pad = (n) => String(n).padStart(2, '0');
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const plus = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return iso(d); };
const bs = (n) => 'Bs ' + Number(n ?? 0).toLocaleString('es-BO', { maximumFractionDigits: 2 });
const de = (l) => (l.startsWith('el ') ? 'del ' + l.slice(3) : 'de ' + l);
const months = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

const LAST = `ultima AS (
  SELECT * FROM inscripciones i WHERE NOT EXISTS (
    SELECT 1 FROM inscripciones j WHERE j.studentId = i.studentId AND (j.start > i.start OR (j.start = i.start AND j.id > i.id))))`;

function query(sql, params, reply, columns) {
  const rows = db.prepare(sql).all(...params);
  const shown = params.reduce((s, p) => s.replace('?', typeof p === 'number' ? p : `'${p}'`), sql).replace(/\s+/g, ' ').trim();
  return { reply: typeof reply === 'function' ? reply(rows) : reply, sql: shown, columns: columns ?? (rows[0] ? Object.keys(rows[0]) : []), rows: rows.slice(0, 50).map((r) => Object.values(r)), count: rows.length };
}

function period(t) {
  const now = new Date();
  const y = now.getFullYear();
  if (/\bhoy\b/.test(t)) return { from: iso(now), to: iso(now), label: 'hoy' };
  if (/ayer/.test(t)) return { from: plus(-1), to: plus(-1), label: 'ayer' };
  if (/semana/.test(t)) return { from: plus(-6), to: iso(now), label: 'los últimos 7 días' };
  const mi = months.findIndex((m) => t.includes(m));
  if (mi >= 0) {
    const yy = Number(t.match(/\b(20\d\d)\b/)?.[1] ?? (mi > now.getMonth() ? y - 1 : y));
    return { from: `${yy}-${pad(mi + 1)}-01`, to: `${yy}-${pad(mi + 1)}-31`, label: `${months[mi]} de ${yy}` };
  }
  if (/mes pasado/.test(t)) { const d = new Date(y, now.getMonth() - 1, 1); return { from: iso(d), to: `${iso(d).slice(0, 7)}-31`, label: 'el mes pasado' }; }
  if (/mes/.test(t)) return { from: `${iso(now).slice(0, 7)}-01`, to: `${iso(now).slice(0, 7)}-31`, label: 'este mes' };
  const yr = t.match(/\b(20\d\d)\b/)?.[1] ?? (/ano|gestion/.test(t) ? String(y) : null);
  if (yr) return { from: `${yr}-01-01`, to: `${yr}-12-31`, label: `la gestión ${yr}` };
  return null;
}

function parse(text) {
  const t = norm(text);
  const today = iso(new Date());

  const card = t.match(/tarjeta\s*(?:n(?:ro|umero|°|o)?\.?\s*)?(\d{3,})/);
  if (card) return query(
    `SELECT i.card AS tarjeta, a.lastNames || ' ' || a.firstNames AS alumno, i.packageName AS paquete, i.schedule AS horario, i.start AS inicio, i.end AS fin, CASE WHEN i.end >= ? THEN 'Activo' ELSE 'Vencido' END AS estado
     FROM inscripciones i JOIN alumnos a ON a.id = i.studentId WHERE i.card = ?`,
    [today, card[1]], (r) => (r.length ? `La tarjeta N° ${card[1]} es de ${r[0].alumno}.` : `No hay ninguna inscripción con la tarjeta N° ${card[1]}.`));

  if (/ingreso|recaud|cobr|ganan|ventas|dinero|plata|efectivo|qr/.test(t)) {
    const p = period(t) ?? { from: `${today.slice(0, 7)}-01`, to: `${today.slice(0, 7)}-31`, label: 'este mes' };
    return query(
      `SELECT COUNT(*) AS inscripciones, SUM(total) AS total, SUM(cash) AS efectivo, SUM(qr) AS qr, SUM(discount) AS descuentos
       FROM inscripciones WHERE start BETWEEN ? AND ?`,
      [p.from, p.to], (r) => `Ingresos ${de(p.label)}: ${bs(r[0].total)} en ${r[0].inscripciones} inscripciones (efectivo ${bs(r[0].efectivo)}, QR ${bs(r[0].qr)}).`);
  }

  if (/venc|termin|acab|finaliz/.test(t)) {
    if (/vencid|ya venc/.test(t)) return query(
      `WITH ${LAST} SELECT COUNT(*) AS alumnos FROM ultima WHERE end < ?`, [today], (r) => `Hay ${r[0].alumnos} alumnos con el paquete vencido.`);
    const days = Number(t.match(/(\d+)\s*dias/)?.[1] ?? (/manana/.test(t) ? 1 : /hoy/.test(t) ? 0 : 7));
    return query(
      `WITH ${LAST} SELECT u.card AS tarjeta, a.lastNames || ' ' || a.firstNames AS alumno, u.packageName AS paquete, u.schedule AS horario, u.end AS vence, a.phone AS celular
       FROM ultima u JOIN alumnos a ON a.id = u.studentId WHERE u.end BETWEEN ? AND ? ORDER BY u.end, u.schedule`,
      [today, plus(days)], (r) => (r.length ? `${r.length} alumnos terminan su paquete ${days === 0 ? 'hoy' : `en los próximos ${days} días`}.` : 'Ningún alumno termina su paquete en ese rango.'));
  }

  const hour = t.match(/(?:horario|hora|a las|turno)\s*(?:de\s*)?(?:las\s*)?(\d{1,2})(?::(\d{2}))?/);
  if (hour) {
    const h = `${pad(hour[1])}:${hour[2] ?? '00'}`;
    return query(
      `WITH ${LAST} SELECT a.lastNames || ' ' || a.firstNames AS alumno, u.level AS nivel, u.packageName AS paquete, u.end AS vence
       FROM ultima u JOIN alumnos a ON a.id = u.studentId WHERE u.schedule = ? AND u.end >= ? ORDER BY alumno`,
      [h, today], (r) => `En el horario de las ${h} hay ${r.length} nadadores activos.`);
  }

  if (/activo|nadando|vigente/.test(t) && /horario|por hora|distribu/.test(t) || /nadadores activos/.test(t)) return query(
    `WITH ${LAST} SELECT schedule AS horario, COUNT(*) AS activos FROM ultima WHERE end >= ? GROUP BY schedule ORDER BY schedule`,
    [today], (r) => `Hay ${r.reduce((s, x) => s + x.activos, 0)} nadadores activos repartidos en ${r.length} horarios.`);

  if (/activo|vigente/.test(t)) return query(
    `WITH ${LAST} SELECT COUNT(*) AS activos FROM ultima WHERE end >= ?`, [today], (r) => `Hay ${r[0].activos} alumnos con paquete activo.`);

  if (/cuant|total|numero/.test(t) && /alumno|nadador|estudiante|registrad/.test(t)) return query(
    `SELECT COUNT(*) AS alumnos, SUM(gender = 'F') AS mujeres, SUM(gender = 'M') AS varones, SUM(guardianName <> '') AS menores_con_tutor FROM alumnos`,
    [], (r) => `Hay ${r[0].alumnos} alumnos registrados (${r[0].mujeres} mujeres y ${r[0].varones} varones).`);

  if (/paquete|precio|tarifa|costo|cuanto cuesta/.test(t)) return query(
    `SELECT name AS paquete, classes AS clases, daysPerWeek AS dias_por_semana, price AS precio FROM paquetes ORDER BY price DESC`,
    [], 'Estos son los paquetes y sus precios.');

  if (/descuento/.test(t)) return query(
    `SELECT discountReason AS motivo, COUNT(*) AS inscripciones, SUM(discount) AS total_descontado FROM inscripciones WHERE discount > 0 GROUP BY discountReason`,
    [], (r) => (r.length ? `Se aplicaron descuentos en ${r.reduce((s, x) => s + x.inscripciones, 0)} inscripciones.` : 'No hay descuentos registrados.'));

  if (/nivel/.test(t)) return query(
    `WITH ${LAST} SELECT level AS nivel, COUNT(*) AS activos FROM ultima WHERE end >= ? GROUP BY level ORDER BY activos DESC`,
    [today], 'Nadadores activos por nivel.');

  if (/inscripci|inscrib|nuevo/.test(t)) {
    const p = period(t) ?? { from: `${today.slice(0, 7)}-01`, to: `${today.slice(0, 7)}-31`, label: 'este mes' };
    return query(
      `SELECT i.card AS tarjeta, a.lastNames || ' ' || a.firstNames AS alumno, i.packageName AS paquete, i.schedule AS horario, i.start AS inicio, i.total AS total
       FROM inscripciones i JOIN alumnos a ON a.id = i.studentId WHERE i.start BETWEEN ? AND ? ORDER BY i.start DESC`,
      [p.from, p.to], (r) => `Inscripciones ${de(p.label)}: ${r.length}.`);
  }

  const ci = t.match(/\b(\d{6,9})\b/);
  const name = t.replace(/^(busca(r)?|buscame|encuentra|quien es|datos de|info(rmacion)? de|alumno|alumna|el|la|a)\s+/g, '').replace(/^(el |la |alumno |alumna |a )+/, '').trim();
  if (ci || /busca|quien|datos de|info|alumno|alumna/.test(t)) {
    const words = ci ? [] : name.split(' ').filter((w) => w.length > 2);
    if (ci || words.length) {
      const where = ci ? 'a.ci = ?' : words.map(() => "(norm(a.lastNames || ' ' || a.firstNames || ' ' || a.ci) LIKE ?)").join(' AND ');
      return query(
        `WITH ${LAST} SELECT a.id, a.lastNames || ' ' || a.firstNames AS alumno, a.ci, a.phone AS celular, u.card AS tarjeta, u.schedule AS horario, u.end AS vence, CASE WHEN u.end >= ? THEN 'Activo' WHEN u.end IS NULL THEN 'Sin inscripción' ELSE 'Vencido' END AS estado
         FROM alumnos a LEFT JOIN ultima u ON u.studentId = a.id WHERE ${where} ORDER BY alumno`,
        [today, ...(ci ? [ci[1]] : words.map((w) => `%${w}%`))], (r) => (r.length ? `Encontré ${r.length} alumno(s).` : 'No encontré alumnos con ese dato.'));
    }
  }

  return { reply: 'Puedo responder sobre alumnos, inscripciones, tarjetas, horarios, ingresos, paquetes y vencimientos. Prueba con: "¿cuántos alumnos activos hay?", "ingresos de este mes", "¿quién termina esta semana?", "horario de las 18:00", "tarjeta 7010" o "busca a Rojas".', rows: [], columns: [] };
}

const SCHEMA = `alumnos(id, lastNames, firstNames, ci, birthDate, gender 'M'|'F', address, phone, guardianName, guardianPhone)
paquetes(id, name, classes, price, daysPerWeek, defaultDays)
inscripciones(id, studentId -> alumnos.id, packageId, packageName, classes, course, level 'BASICO'|'MEDIO'|'AVANZADO', schedule 'HH:MM', days, start 'YYYY-MM-DD', end 'YYYY-MM-DD', price, discount, discountReason, total, cash, qr, card)
Un alumno está activo si su inscripción más reciente tiene end >= fecha de hoy.`;

async function askClaude(text) {
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({
      model: 'claude-haiku-5-5',
      max_tokens: 600,
      system: `Eres el asistente de una escuela de natación. Hoy es ${iso(new Date())}. Base SQLite:\n${SCHEMA}\nResponde solo JSON: {"sql":"SELECT ...","reply":"frase corta en español"}. Solo consultas SELECT.`,
      messages: [{ role: 'user', content: text }],
    }),
  });
  const j = await r.json();
  const { sql, reply } = JSON.parse(j.content[0].text.match(/\{[\s\S]*\}/)[0]);
  if (!/^\s*(select|with)\b/i.test(sql) || /;\s*\S/.test(sql)) throw new Error('consulta no permitida');
  return query(sql.replace(/;\s*$/, ''), [], reply);
}

export async function chat(text) {
  if (process.env.ANTHROPIC_API_KEY) {
    try {
      return await askClaude(text);
    } catch {}
  }
  try {
    return parse(text);
  } catch (e) {
    return { reply: 'No pude responder esa pregunta: ' + e.message, rows: [], columns: [] };
  }
}
