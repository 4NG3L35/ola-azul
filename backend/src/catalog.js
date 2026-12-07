import { defineCatalog, defineSchema, nestedToFlat } from '@json-render/core';
import { z } from 'zod';

const schema = defineSchema((s) => ({
  spec: s.object({
    root: s.string(),
    elements: s.record(s.object({
      type: s.ref('catalog.components'),
      props: s.propsOf('catalog.components'),
      children: s.array(s.string()),
    })),
  }),
  catalog: s.object({
    components: s.map({ props: s.zod(), description: s.string() }),
    actions: s.map({ description: s.string() }),
  }),
}), {
  promptTemplate: ({ catalog: c, componentNames, options, formatZodType }) => [
    options.system,
    'Componentes disponibles (no uses otros):',
    ...componentNames.filter((n) => n !== 'Action').map((n) => `- ${n} ${formatZodType(c.components[n].props)}: ${c.components[n].description}`),
    'Reglas:',
    ...(options.customRules ?? []).map((r) => `- ${r}`),
  ].join('\n'),
});

const cell = z.union([z.string(), z.number(), z.null()]);

export const catalog = defineCatalog(schema, {
  components: {
    Stack: { props: z.object({ gap: z.enum(['sm', 'md']).default('md') }), description: 'Contenedor vertical. Siempre es la raíz y agrupa los demás componentes.' },
    Text: { props: z.object({ text: z.string(), tone: z.enum(['normal', 'muted']).default('normal') }), description: 'Frase de respuesta en español.' },
    Metrics: {
      props: z.object({ items: z.array(z.object({ label: z.string(), column: z.string(), unit: z.string().nullish() })).min(1).max(4) }),
      description: 'Cifras sueltas de la primera fila. column es el nombre exacto de una columna del resultado; unit puede ser "Bs" o null.',
    },
    Table: { props: z.object({ title: z.string().nullish(), columns: z.array(z.string()).min(1) }), description: 'Listado de filas. columns son nombres exactos de columnas del resultado, en el orden a mostrar.' },
    BarChart: {
      props: z.object({ title: z.string(), label: z.string(), value: z.string() }),
      description: 'Barras para comparar entre 2 y 12 filas. label es la columna de texto y value la columna numérica.',
    },
    StudentList: {
      props: z.object({ name: z.string(), detail: z.array(z.string()), status: z.string().nullish() }),
      description: 'Lista de alumnos. name es la columna con el nombre, detail columnas secundarias y status la columna de estado.',
    },
    Action: {
      props: z.object({ label: z.string(), action: z.enum(['inscribir', 'ir']), route: z.string().nullish(), query: z.string().nullish(), fresh: z.boolean().nullish() }),
      description: 'Botón que abre un formulario o una pantalla del sistema. Solo lo arma el sistema, no la IA.',
    },
  },
  actions: {},
});

export const UI_PROMPT = catalog.prompt({
  system: 'Eres el diseñador de respuestas del asistente de Ola Azul, una escuela de natación. Recibes una pregunta, la frase de respuesta y las columnas y filas de una consulta. Devuelves solo un árbol JSON de componentes. Ejemplo: {"type":"Stack","props":{"gap":"md"},"children":[{"type":"Text","props":{"text":"respuesta"},"children":[]},{"type":"BarChart","props":{"title":"Alumnos por horario","label":"horario","value":"activos"},"children":[]},{"type":"Table","props":{"columns":["horario","activos"]},"children":[]}]}',
  customRules: [
    'La raíz es un Stack y su primer hijo es un Text con la frase recibida tal cual.',
    'Nunca escribas cifras ni filas: los componentes solo nombran columnas del resultado y el sistema copia los valores reales.',
    'Usa Metrics si hay una sola fila; BarChart (más una Table) para comparar entre 2 y 12 filas con una columna numérica; StudentList si las filas son alumnos; Table en los demás casos.',
    'Usa solo nombres de columnas que existen en el resultado. Solo el Stack tiene children; los demás llevan children vacío.',
  ],
});

const num = (v) => typeof v === 'number';
const money = (c) => (/total|efectivo|^qr$|ingreso|precio|monto|descuento|cash|price|pago/i.test(c) ? 'Bs' : null);
const show = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v.split('-').reverse().join('/') : v);

export function fill(spec, r) {
  const col = (c) => r.columns.indexOf(c);
  const ok = (cs) => cs.every((c) => col(c) >= 0);
  const n = r.rows.length;
  const leaves = [];
  const walk = (id, depth) => {
    const e = spec.elements[id];
    if (!e || depth > 4) return;
    if (e.type === 'Stack') e.children.forEach((c) => walk(c, depth + 1));
    else leaves.push(e);
  };
  walk(spec.root, 0);
  const seen = new Set();
  const kept = [];
  for (const e of leaves) {
    const p = e.props;
    if (seen.has(e.type)) continue;
    let props = null;
    if (e.type === 'Text') props = p;
    else if (e.type === 'Metrics' && n === 1 && ok(p.items.map((i) => i.column))) props = { items: p.items.map((i) => ({ label: i.label, value: r.rows[0][col(i.column)], unit: money(i.column) })) };
    else if (e.type === 'Table' && n > 1 && ok(p.columns)) props = { title: p.title ?? null, columns: p.columns, rows: r.rows.map((x) => p.columns.map((c) => x[col(c)])), total: r.count };
    else if (e.type === 'BarChart' && n >= 2 && n <= 12 && ok([p.label, p.value]) && r.rows.every((x) => num(x[col(p.value)]) || x[col(p.value)] === null)) props = { title: p.title, items: r.rows.map((x) => ({ label: String(x[col(p.label)] ?? '—'), value: x[col(p.value)] ?? 0 })) };
    else if (e.type === 'StudentList' && n && ok([p.name, ...p.detail, ...(p.status ? [p.status] : [])])) props = { items: r.rows.map((x) => ({ name: String(x[col(p.name)] ?? ''), detail: p.detail.map((c) => show(x[col(c)])).filter((v) => v !== null && v !== '').join(' · '), status: p.status ? x[col(p.status)] : null })) };
    if (!props) continue;
    seen.add(e.type);
    kept.push({ type: e.type, props, children: [] });
  }
  if (n && !kept.some((e) => e.type !== 'Text')) throw new Error('sin componentes de datos');
  const elements = { r: { type: 'Stack', props: { gap: 'md' }, children: [] } };
  kept.forEach((e, i) => { elements[`e${i}`] = e; elements.r.children.push(`e${i}`); });
  return { root: 'r', elements };
}

export function fallback(reply, r) {
  const el = { t: { type: 'Text', props: { text: reply, tone: 'normal' }, children: [] } };
  const kids = ['t'];
  const n = r.rows.length;
  const nums = r.columns.filter((c, i) => r.rows.every((x) => num(x[i]) || x[i] === null) && !/^(id|ci|tarjeta|card)$/i.test(c));
  const texts = r.columns.filter((c, i) => r.rows.every((x) => typeof x[i] === 'string' || x[i] === null));
  if (n === 1 && r.columns.length <= 4) {
    el.m = { type: 'Metrics', props: { items: r.columns.map((c, i) => ({ label: c, value: r.rows[0][i], unit: money(c) })) }, children: [] };
    kids.push('m');
  } else if (n >= 2 && n <= 12 && nums.length && texts.length) {
    const ti = r.columns.indexOf(texts[0]);
    const vi = r.columns.indexOf(nums[0]);
    el.b = { type: 'BarChart', props: { title: nums[0], items: r.rows.map((x) => ({ label: String(x[ti] ?? '—'), value: x[vi] ?? 0 })) }, children: [] };
    kids.push('b');
  }
  const shown = r.columns.filter((c) => c !== 'id');
  const pick = (x, cs) => cs.map((c) => x[r.columns.indexOf(c)]);
  if (n && r.columns.includes('alumno')) {
    const detail = shown.filter((c) => c !== 'alumno' && c !== 'estado');
    el.s = { type: 'StudentList', props: { items: r.rows.map((x) => ({ name: String(pick(x, ['alumno'])[0] ?? ''), detail: pick(x, detail).map(show).filter((v) => v !== null && v !== '').join(' · '), status: r.columns.includes('estado') ? pick(x, ['estado'])[0] : null })) }, children: [] };
    kids.push('s');
  } else if (n && !(n === 1 && r.columns.length <= 4)) {
    el.x = { type: 'Table', props: { title: null, columns: shown, rows: r.rows.map((x) => pick(x, shown)), total: r.count }, children: [] };
    kids.push('x');
  }
  el.r = { type: 'Stack', props: { gap: 'md' }, children: kids };
  return { root: 'r', elements: el };
}

export function toSpec(out) {
  return out && typeof out.type === 'string' ? nestedToFlat(out) : out;
}
