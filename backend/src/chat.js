import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { db } from './db.js';
import { UI_PROMPT, catalog, fallback, fill, toSpec } from './catalog.js';

const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
db.function('norm', (v) => norm(String(v ?? '')));
const pad = (n) => String(n).padStart(2, '0');
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const plus = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return iso(d); };
const bs = (n) => 'Bs ' + Number(n ?? 0).toLocaleString('es-BO', { maximumFractionDigits: 2 });
const de = (l) => (l.startsWith('el ') ? 'del ' + l.slice(3) : 'de ' + l);
const months = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

const LAST = `ultima AS (
  SELECT i.*, (SELECT COUNT(*) FROM asistencias s WHERE s.enrollmentId = i.id) AS usadas,
    EXISTS (SELECT 1 FROM congelamientos c WHERE c.enrollmentId = i.id AND c.reactivated = '') AS congelada
  FROM inscripciones i WHERE NOT EXISTS (
    SELECT 1 FROM inscripciones j WHERE j.studentId = i.studentId AND (j.start > i.start OR (j.start = i.start AND j.id > i.id))))`;
const ACTIVE = (u) => `${u}end >= ? AND ${u}congelada = 0 AND ${u}usadas < ${u}classes`;
const STATE = (u) => `CASE WHEN ${u}congelada = 1 THEN 'Congelada' WHEN ${u}end < ? THEN 'Vencido' WHEN ${u}usadas >= ${u}classes THEN 'Completado' ELSE 'Activo' END`;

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

  if (/asisti|asistencia|marcaron|vinieron|llegaron/.test(t)) {
    const p = period(t) ?? { from: today, to: today, label: 'hoy' };
    return query(
      `SELECT s.date AS fecha, s.at AS hora, i.card AS tarjeta, a.lastNames || ' ' || a.firstNames AS alumno, i.schedule AS horario
       FROM asistencias s JOIN inscripciones i ON i.id = s.enrollmentId JOIN alumnos a ON a.id = i.studentId WHERE s.date BETWEEN ? AND ? ORDER BY s.date DESC, s.at DESC`,
      [p.from, p.to], (r) => `Asistencias ${de(p.label)}: ${r.length}.`);
  }

  if (/reprogram|repone|reposicion/.test(t)) {
    const pend = /pendiente/.test(t);
    return query(
      `SELECT * FROM (SELECT i.card AS tarjeta, a.lastNames || ' ' || a.firstNames AS alumno, r.missed AS falto, r.agreed AS repone, r.reason AS motivo,
         CASE WHEN EXISTS (SELECT 1 FROM asistencias s WHERE s.enrollmentId = r.enrollmentId AND s.date = r.agreed) THEN 'Repuesta' WHEN r.agreed < ? THEN 'Perdida' ELSE 'Pendiente' END AS estado
       FROM reprogramaciones r JOIN inscripciones i ON i.id = r.enrollmentId JOIN alumnos a ON a.id = i.studentId) WHERE ${pend ? "estado = 'Pendiente'" : '1'} ORDER BY repone DESC`,
      [today], (r) => (pend ? `Hay ${r.length} reprogramaciones pendientes.` : `Hay ${r.length} reprogramaciones registradas.`));
  }

  if (/congelad/.test(t)) return query(
    `SELECT i.card AS tarjeta, a.lastNames || ' ' || a.firstNames AS alumno, c.start AS desde, c.ret AS vuelve, c.reason AS motivo
     FROM congelamientos c JOIN inscripciones i ON i.id = c.enrollmentId JOIN alumnos a ON a.id = i.studentId WHERE c.reactivated = '' ORDER BY c.ret`,
    [], (r) => `Hay ${r.length} tarjetas congeladas.`);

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
       FROM ultima u JOIN alumnos a ON a.id = u.studentId WHERE u.schedule = ? AND ${ACTIVE('u.')} ORDER BY alumno`,
      [h, today], (r) => `En el horario de las ${h} hay ${r.length} nadadores activos.`);
  }

  if (/\bnin[oa]s?\b|menores|adolescente|adulto|jovenes|edades|grupo de edad/.test(t)) {
    const age = `(CAST(substr('${today}', 1, 4) AS INTEGER) - CAST(substr(a.birthDate, 1, 4) AS INTEGER) - (substr('${today}', 6, 5) < substr(a.birthDate, 6, 5)))`;
    const groups = 'SUM(edad < 12) AS "niños", SUM(edad BETWEEN 12 AND 17) AS adolescentes, SUM(edad >= 18) AS adultos';
    const from = `FROM (SELECT u.schedule, ${age} AS edad FROM ultima u JOIN alumnos a ON a.id = u.studentId WHERE ${ACTIVE('u.')})`;
    if (/horario|hora|turno/.test(t)) return query(
      `WITH ${LAST} SELECT schedule AS horario, ${groups} ${from} GROUP BY schedule ORDER BY schedule`, [today], (r) => {
        const key = /adolescente/.test(t) ? 'adolescentes' : /adulto/.test(t) ? 'adultos' : 'niños';
        const name = { 'niños': 'niños (menores de 12 años)', adolescentes: 'adolescentes (12 a 17 años)', adultos: 'adultos' }[key];
        const none = r.filter((x) => !x[key]).map((x) => x.horario);
        return `Hay ${name} activos en ${r.length - none.length} de los ${r.length} horarios${none.length ? `; no hay en ${none.join(', ')}` : ''}. Detalle: ${r.map((x) => `${x.horario}: ${x[key]}`).join(', ')}.`;
      });
    return query(`WITH ${LAST} SELECT ${groups} ${from}`, [today],
      (r) => `Entre los alumnos activos hay ${r[0]['niños'] ?? 0} niños (menores de 12 años), ${r[0].adolescentes ?? 0} adolescentes (12 a 17) y ${r[0].adultos ?? 0} adultos.`);
  }

  if (/activo|nadando|vigente/.test(t) && /horario|por hora|distribu/.test(t) || /nadadores activos/.test(t)) return query(
    `WITH ${LAST} SELECT schedule AS horario, COUNT(*) AS activos FROM ultima WHERE ${ACTIVE('')} GROUP BY schedule ORDER BY schedule`,
    [today], (r) => `Hay ${r.reduce((s, x) => s + x.activos, 0)} nadadores activos repartidos en ${r.length} horarios.`);

  if (/activo|vigente/.test(t)) return query(
    `WITH ${LAST} SELECT COUNT(*) AS activos FROM ultima WHERE ${ACTIVE('')}`, [today], (r) => `Hay ${r[0].activos} alumnos con paquete activo.`);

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
    `WITH ${LAST} SELECT level AS nivel, COUNT(*) AS activos FROM ultima WHERE ${ACTIVE('')} GROUP BY level ORDER BY activos DESC`,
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
        `WITH ${LAST} SELECT a.id, a.lastNames || ' ' || a.firstNames AS alumno, a.ci, a.phone AS celular, u.card AS tarjeta, u.schedule AS horario, u.end AS vence, CASE WHEN u.end IS NULL THEN 'Sin inscripción' ELSE ${STATE('u.')} END AS estado
         FROM alumnos a LEFT JOIN ultima u ON u.studentId = a.id WHERE ${where} ORDER BY alumno`,
        [today, ...(ci ? [ci[1]] : words.map((w) => `%${w}%`))], (r) => (r.length ? `Encontré ${r.length} alumno(s).` : 'No encontré alumnos con ese dato.'));
    }
  }

  return { help: true, reply: 'Puedo responder sobre alumnos, asistencias, inscripciones, tarjetas congeladas, horarios, ingresos, paquetes y vencimientos. Prueba con: "¿cuántos alumnos activos hay?", "ingresos de este mes", "¿quién termina esta semana?", "horario de las 18:00", "tarjeta 7010" o "busca a Rojas".', rows: [], columns: [] };
}

const SCHEMA = `alumnos(id, lastNames, firstNames, ci, birthDate, gender 'M'|'F', address, phone, guardianName, guardianPhone)
paquetes(id, name, classes, price, daysPerWeek, defaultDays, active 1|0)
feriados(date 'YYYY-MM-DD', name, kind 'Feriado'|'Mantenimiento'|'Otro cierre') días que la escuela no atiende
inscripciones(id, studentId -> alumnos.id, packageId, packageName, classes, course, level 'BASICO'|'MEDIO'|'AVANZADO', schedule 'HH:MM', days, start 'YYYY-MM-DD', end 'YYYY-MM-DD', price, discount, discountReason, total, cash, qr, card)
asistencias(id, enrollmentId -> inscripciones.id, date 'YYYY-MM-DD', at 'HH:MM')
congelamientos(id, enrollmentId -> inscripciones.id, start, ret, reason, note, reactivated '' si sigue congelada)
reprogramaciones(id, enrollmentId -> inscripciones.id, missed, agreed, reason, note)
Clases usadas de una inscripción = cantidad de asistencias. Un alumno está activo si su inscripción más reciente tiene end >= hoy, no está congelada y le quedan clases.`;

const OLLAMA = process.env.OLLAMA_URL ?? 'http://localhost:11434';
const MODEL = process.env.OLLAMA_MODEL ?? 'gemma3';
const ro = new DatabaseSync(fileURLToPath(new URL('../olaazul.db', import.meta.url)), { readOnly: true });
ro.function('norm', (v) => norm(String(v ?? '')));

async function gemma(system, user, json, temperature = 0) {
  const r = await fetch(`${OLLAMA}/api/chat`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ model: MODEL, stream: false, format: json ? 'json' : undefined, options: { temperature }, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] }),
    signal: AbortSignal.timeout(90000),
  });
  if (!r.ok) throw new Error(`Ollama ${r.status}`);
  return (await r.json()).message.content.trim();
}

const SQL_PROMPT = () => `Eres el asistente de Ola Azul, una escuela de natación. Hoy es ${iso(new Date())}. Base SQLite:
${SCHEMA}
Si la pregunta necesita datos, responde {"sql":"SELECT ..."} con una sola consulta SELECT de SQLite. Pon alias en español a cada columna del SELECT (packageName AS paquete) y une alumnos para mostrar nombres (a.lastNames || ' ' || a.firstNames AS alumno). Para contar alumnos usa COUNT(DISTINCT a.id). Ventas, ingresos y paquetes vendidos salen de inscripciones (packageName, total, cash, qr). Es SQLite: para fechas usa substr(date, 1, 4) o strftime('%Y-%m', date) y date('now','localtime'); no uses DATE_PART, EXTRACT, YEAR() ni CURRENT_DATE. Asistencias, congelamientos y reprogramaciones se unen con inscripciones por enrollmentId = i.id, y de ahí con alumnos por i.studentId. Para buscar texto usa norm(columna) LIKE '%palabra%' en minúsculas y sin tildes. El horario de clase es inscripciones.schedule ('HH:MM'); asistencias no tiene horario. La edad se calcula con alumnos.birthDate ('YYYY-MM-DD').
Si es un saludo o una pregunta general sin datos, responde {"sql":null,"reply":"respuesta corta en español"}.
Ejemplos:
"¿cuántos alumnos hay?" -> {"sql":"SELECT COUNT(*) AS alumnos FROM alumnos"}
"alumnos activos" -> {"sql":"WITH ${LAST.replace(/\s+/g, ' ').replace(/"/g, "'")} SELECT COUNT(*) AS activos FROM ultima WHERE end >= date('now','localtime') AND congelada = 0 AND usadas < classes"}
"alumno con más asistencias en 2026" -> {"sql":"SELECT a.lastNames || ' ' || a.firstNames AS alumno, COUNT(*) AS asistencias FROM asistencias s JOIN inscripciones i ON i.id = s.enrollmentId JOIN alumnos a ON a.id = i.studentId WHERE substr(s.date, 1, 4) = '2026' GROUP BY a.id ORDER BY asistencias DESC LIMIT 5"}
"alumnos menores de 18 por horario" -> {"sql":"SELECT i.schedule AS horario, COUNT(DISTINCT a.id) AS menores FROM inscripciones i JOIN alumnos a ON a.id = i.studentId WHERE i.end >= date('now','localtime') AND a.birthDate > date('now','localtime','-18 years') GROUP BY i.schedule ORDER BY i.schedule"}
"ingresos de marzo de 2026" -> {"sql":"SELECT SUM(total) AS total, SUM(cash) AS efectivo, SUM(qr) AS qr FROM inscripciones WHERE start BETWEEN '2026-03-01' AND '2026-03-31'"}
Responde solo JSON.`;

const REPLY_PROMPT = 'Eres el asistente de Ola Azul, una escuela de natación. Con la pregunta y el resultado de la consulta, responde en español en una o dos frases, con las cifras exactas del resultado. Montos en Bs; redondea los decimales a uno. Si hay un dato verificado, respétalo tal cual. Un valor null equivale a 0. Si la pregunta pide un cálculo que no está hecho en las filas, no lo calcules: describe lo que muestran. No inventes datos ni menciones SQL.';

async function phrase(text, r) {
  const sample = JSON.stringify(r.rows.slice(0, 20).map((v) => Object.fromEntries(r.columns.map((c, i) => [c, v[i]]))));
  return gemma(REPLY_PROMPT, `Pregunta: ${text}\n${r.fact ? `Dato verificado: ${r.fact}\n` : ''}Filas (${r.count} en total): ${sample}`, false);
}

async function design(text, r) {
  if (!r.rows.length) return { spec: null, ui: 'texto' };
  try {
    const sample = JSON.stringify(r.rows.slice(0, 8));
    const user = `Pregunta: ${text}\nColumnas: ${JSON.stringify(r.columns)}\nFilas (${r.count} en total, muestra): ${sample}`;
    const out = JSON.parse((await gemma(UI_PROMPT, user, true)).match(/\{[\s\S]*\}/)[0]);
    const v = catalog.validate(toSpec(out));
    if (!v.success) throw new Error('spec inválido');
    return { spec: fill(v.data, r), ui: 'ia' };
  } catch {
    return { spec: null, ui: 'respaldo' };
  }
}

function withSpec(res, d = { spec: null, ui: 'respaldo' }) {
  const spec = d.spec ?? fallback(res.reply, res);
  if (spec.elements[spec.root].type !== 'Stack') {
    spec.elements.raiz = { type: 'Stack', props: { gap: 'md' }, children: [spec.root] };
    spec.root = 'raiz';
  }
  const top = spec.elements[spec.root];
  const first = spec.elements[top.children[0]];
  if (first?.type === 'Text') first.props = { ...first.props, text: res.reply };
  else {
    spec.elements.respuesta = { type: 'Text', props: { text: res.reply, tone: 'normal' }, children: [] };
    top.children.unshift('respuesta');
  }
  return { ...res, spec, ui: d.spec ? d.ui : res.rows.length ? 'respaldo' : 'texto' };
}

async function askAI(text) {
  let prompt = text;
  for (let i = 0; i < 2; i++) {
    const out = JSON.parse((await gemma(SQL_PROMPT(), prompt, true, i * 0.4)).match(/\{[\s\S]*\}/)[0]);
    if (!out.sql) {
      if (!out.reply) throw new Error('sin respuesta');
      return { reply: out.reply, rows: [], columns: [], engine: MODEL };
    }
    const sql = String(out.sql).trim().replace(/;\s*$/, '');
    if (!/^(select|with)\b/i.test(sql) || sql.includes(';')) throw new Error('consulta no permitida');
    let rows;
    try {
      rows = ro.prepare(sql).all();
    } catch (e) {
      prompt = `${text}\nLa consulta ${sql} falló con: ${e.message}. Corrígela.`;
      continue;
    }
    const r = { sql, columns: rows[0] ? Object.keys(rows[0]) : [], rows: rows.slice(0, 50).map((x) => Object.values(x)), count: rows.length };
    const [reply, d] = await Promise.all([phrase(text, r), design(text, r)]);
    return withSpec({ ...r, reply, engine: MODEL }, d);
  }
  throw new Error('consulta inválida');
}

const GENERIC = /^(una?|el|la|al|nuev[oa]s?|persona|alumn[oa]s?|nadador[a]?|ni[nñ][oa]|alguien|estudiante|cliente|otr[oa]|para|clases?|natacion|a|de|en)$/;

function action(text) {
  const t = norm(text);
  if (!/\b(inscribir\w*|inscribe\w*|inscribamos|registrar\w*|registra|matricular\w*|dar de alta|agregar|anadir|nuevo alumno|alumno nuevo|nueva alumna|alumna nueva|nueva inscripcion)\b/.test(t)) return null;
  if (/\b(cuant\w*|cuales|quien(es)?|lista\w*|ingresos?|total|cuando|se inscribi\w*|inscritos|reporte)\b/.test(t)) return null;
  const words = text.replace(/[¿?¡!.,]/g, ' ').split(/\s+/).filter(Boolean);
  const at = words.findIndex((w) => /^(inscribir|inscribe|inscribirlo|inscribirla|registrar|registra|matricular|agregar|añadir|anadir)$/i.test(norm(w)));
  const tail = at >= 0 ? words.slice(at + 1).filter((w) => !GENERIC.test(norm(w))) : [];
  const name = tail.length && tail.every((w) => /^[a-záéíóúñü]+$/i.test(w)) ? tail.join(' ') : '';
  const found = name ? db.prepare("SELECT COUNT(*) AS n FROM alumnos WHERE norm(lastNames || ' ' || firstNames || ' ' || lastNames) LIKE ?").get(`%${norm(name)}%`).n : 0;
  const reply = name
    ? found ? `Abrí el formulario de inscripción buscando a "${name}": elige al alumno de la lista y completa el paquete, horario y pago.` : `"${name}" no está registrado. Abrí el formulario de inscripción con un alumno nuevo: completa sus datos, el paquete, el horario y el pago.`
    : 'Abrí el formulario de inscripción con un alumno nuevo. Si la persona ya estuvo antes, usa "Buscar alumno" para traer sus datos.';
  const fresh = !name || !found;
  const spec = { root: 'r', elements: {
    r: { type: 'Stack', props: { gap: 'md' }, children: ['t', 'a'] },
    t: { type: 'Text', props: { text: reply, tone: 'normal' }, children: [] },
    a: { type: 'Action', props: { label: 'Abrir formulario de inscripción', action: 'inscribir', query: name, fresh }, children: [] },
  } };
  return { reply, rows: [], columns: [], engine: 'intérprete', spec, ui: 'accion', open: { action: 'inscribir', query: name, fresh } };
}

export async function chat(text) {
  const act = action(text);
  if (act) return act;
  let local;
  try {
    local = /\b(mas|menos|mayor|menor|promedio|mejor|peor|porcentaje|compara\w*|ranking|top)\b/.test(norm(text)) ? { help: true, rows: [], columns: [] } : parse(text);
  } catch (e) {
    local = { reply: 'No pude responder esa pregunta: ' + e.message, rows: [], columns: [] };
  }
  if (!local.help) {
    const [reply, d] = await Promise.all([phrase(text, { ...local, fact: local.reply }).catch(() => null), design(text, local)]);
    return withSpec(reply ? { ...local, reply, engine: `${MODEL} + intérprete` } : { ...local, engine: 'intérprete' }, d);
  }
  try {
    return withSpec(await askAI(text));
  } catch {
    const help = parse('?');
    return withSpec({ ...help, reply: 'No pude responder esa pregunta. ' + help.reply, help: undefined, engine: 'intérprete' });
  }
}
