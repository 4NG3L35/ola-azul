import { Injectable, computed, signal } from '@angular/core';
import { Attendance, AuditEntry, Enrollment, Freeze, Holiday, Package, Reschedule, Status, Student } from './models';
import { addDays, endDate, iso, normalize, parseDays, pad, showDate, today } from './dates';
import { UiSpec } from './json-render';

const API = '/api';

export const schedules = ['06:00', '07:00', '08:00', '09:00', '10:00', '15:00', '16:00', '17:00', '18:00', '19:00', '20:00'];
export const levels = ['BASICO', 'MEDIO', 'AVANZADO'];
export const absenceReasons = ['Salud', 'Viaje de trabajo', 'Estudio', 'Deporte', 'Otro'];
export const closureKinds = ['Feriado', 'Mantenimiento', 'Otro cierre'];

export interface Novelty {
  key: string;
  date: string;
  card: string;
  kind: 'Congelamiento' | 'Reprogramación';
  detail: string;
  state: string;
  note: string;
  remove: () => void;
}

export interface AttendanceRow {
  id: number;
  at: string;
  card: string;
  name: string;
  packageName: string;
  number: number;
  classes: number;
}

export interface ChatAnswer {
  reply: string;
  sql?: string;
  columns: string[];
  rows: unknown[][];
  count?: number;
  engine?: string;
  spec?: UiSpec;
  ui?: 'ia' | 'respaldo' | 'texto' | 'accion';
  open?: Record<string, any>;
}

interface Data {
  packages?: Package[];
  holidays?: Holiday[];
  students: Student[];
  enrollments: Enrollment[];
  attendance: Attendance[];
  freezes: Freeze[];
  reschedules: Reschedule[];
  audit: AuditEntry[];
}

@Injectable({ providedIn: 'root' })
export class Store {
  readonly packages = signal<Package[]>([]);
  readonly holidayList = signal<Holiday[]>([]);
  readonly holidays = computed(() => new Map(this.holidayList().map(h => [h.date, h.name])));
  readonly activePackages = computed(() => this.packages().filter(p => p.active));
  readonly students = signal<Student[]>([]);
  readonly enrollments = signal<Enrollment[]>([]);
  readonly attendance = signal<Attendance[]>([]);
  readonly freezes = signal<Freeze[]>([]);
  readonly reschedules = signal<Reschedule[]>([]);
  readonly audit = signal<AuditEntry[]>([]);

  readonly usedBy = computed(() => {
    const out = new Map<number, number>();
    for (const a of this.attendance()) out.set(a.enrollmentId, (out.get(a.enrollmentId) ?? 0) + 1);
    return out;
  });

  readonly frozenBy = computed(() => new Map(this.freezes().filter(f => !f.reactivated).map(f => [f.enrollmentId, f])));

  readonly fullName = computed(() => new Map(this.students().map(s => [s.id, `${s.lastNames} ${s.firstNames}`])));

  readonly lastByStudent = computed(() => {
    const out = new Map<number, Enrollment>();
    for (const e of this.enrollments()) {
      const cur = out.get(e.studentId);
      if (!cur || e.start > cur.start || (e.start === cur.start && e.id > cur.id)) out.set(e.studentId, e);
    }
    return out;
  });

  readonly searchIndex = computed(() => {
    const cards = new Map<number, string[]>();
    for (const e of this.enrollments()) cards.set(e.studentId, [...(cards.get(e.studentId) ?? []), e.card]);
    return new Map(this.students().map(s => [s.id, {
      text: normalize(`${s.lastNames} ${s.firstNames} ${s.ci} ${s.guardianName}`),
      cards: cards.get(s.id) ?? [],
    }]));
  });

  readonly online = signal(false);
  readonly error = signal('');

  constructor() {
    this.load();
  }

  async load() {
    try {
      const data = await this.request<Data>('GET', '/datos');
      this.packages.set(data.packages ?? []);
      this.holidayList.set(data.holidays ?? []);
      if (!data.students.length) return this.reset();
      this.students.set(data.students);
      this.apply(data);
      this.online.set(true);
    } catch {
      this.online.set(false);
      this.error.set('No hay conexión con el servidor. Inicie el backend en el puerto 3000.');
    }
  }

  private async request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const r = await fetch(API + path, {
      method,
      headers: { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error ?? 'Error del servidor');
    return data as T;
  }

  private sync(method: string, path: string, body?: unknown) {
    this.request(method, path, body)
      .then(() => this.error.set(''))
      .catch(e => {
        this.error.set(e.message);
        this.load();
      });
  }

  matches(studentId: number, q: string): boolean {
    const idx = this.searchIndex().get(studentId);
    if (!idx) return false;
    return normalize(q).split(' ').filter(Boolean)
      .every(t => idx.text.includes(t) || idx.cards.some(c => c.startsWith(t)));
  }

  private apply(d: Data) {
    this.students.set(d.students);
    this.enrollments.set(d.enrollments);
    this.attendance.set(d.attendance ?? []);
    this.freezes.set(d.freezes ?? []);
    this.reschedules.set(d.reschedules ?? []);
    this.audit.set(d.audit ?? []);
  }

  used(e: Enrollment) {
    return this.usedBy().get(e.id) ?? 0;
  }

  remaining(e: Enrollment) {
    return Math.max(0, e.classes - this.used(e));
  }

  status(e?: Enrollment): Status {
    if (!e) return 'Sin inscripción';
    const f = this.frozenBy().get(e.id), t = today();
    if (f) return f.ret < t ? 'No volvió' : 'Congelada';
    if (e.end < t) return 'Vencido';
    if (this.used(e) >= e.classes) return 'Completado';
    return 'Activo';
  }

  studentStatus(id: number) {
    return this.status(this.lastByStudent().get(id));
  }

  nextCard() {
    return String(Math.max(0, ...this.enrollments().map(e => Number(e.card) || 0)) + 1);
  }

  renewal(last: Enrollment): Enrollment {
    const start = last.end >= today() ? iso(addDays(new Date(last.end + 'T00:00'), 1)) : today();
    return { ...last, id: 0, start, end: '', card: this.nextCard(), cash: 0, qr: 0, total: 0 };
  }

  private nextId(list: { id: number }[]) {
    return Math.max(0, ...list.map(x => x.id)) + 1;
  }

  private byCard(card: string, date: string) {
    return this.enrollments().filter(e => e.card === card && e.start <= date)
      .sort((a, b) => b.start.localeCompare(a.start) || b.id - a.id)[0];
  }

  markAttendance(card: string, date: string): { e: Enrollment; used: number; id: number } {
    card = card.trim();
    if (!card) throw new Error('Escriba el número de la tarjeta.');
    if (date > today()) throw new Error('No se puede marcar asistencia en una fecha futura.');
    const e = this.byCard(card, date);
    if (!e) throw new Error(`No hay ninguna inscripción con la tarjeta N° ${card}.`);
    const name = this.fullName().get(e.studentId) ?? '';
    const f = this.frozenBy().get(e.id);
    if (f) throw new Error(`La tarjeta N° ${card} de ${name} está congelada (vuelve el ${showDate(f.ret)}). Reactívela primero.`);
    if (date > e.end) throw new Error(`La tarjeta N° ${card} de ${name} venció el ${showDate(e.end)}.`);
    if (this.attendance().some(a => a.enrollmentId === e.id && a.date === date)) throw new Error(`${name} ya tiene marcada la asistencia del ${showDate(date)}.`);
    if (this.used(e) >= e.classes) throw new Error(`${name} ya usó sus ${e.classes} clases.`);
    const now = new Date();
    const a: Attendance = { id: this.nextId(this.attendance()), enrollmentId: e.id, date, at: `${pad(now.getHours())}:${pad(now.getMinutes())}` };
    this.attendance.update(list => [...list, a]);
    this.sync('PUT', `/asistencias/${a.id}`, a);
    this.log('crear', 'asistencia', `tarjeta ${card} de ${name}: ${date}`);
    return { e, used: this.used(e), id: a.id };
  }

  undoAttendance(id: number) {
    this.attendance.update(list => list.filter(a => a.id !== id));
    this.sync('DELETE', `/asistencias/${id}`);
  }

  attendanceOn(date: string): AttendanceRow[] {
    const byId = new Map(this.enrollments().map(e => [e.id, e]));
    return this.attendance().filter(a => a.date === date).map(a => {
      const e = byId.get(a.enrollmentId)!;
      const number = this.attendance().filter(x => x.enrollmentId === a.enrollmentId && x.date <= date).length;
      return { id: a.id, at: a.at, card: e?.card ?? '', name: this.fullName().get(e?.studentId) ?? '', packageName: e?.packageName ?? '', number, classes: e?.classes ?? 0 };
    }).sort((a, b) => b.at.localeCompare(a.at) || b.id - a.id);
  }

  freeze(e: Enrollment, start: string, ret: string, reason: string, note: string) {
    if (this.frozenBy().has(e.id)) throw new Error('Esta tarjeta ya está congelada.');
    if (!reason) throw new Error('Elija el motivo.');
    if (!start || !ret) throw new Error('Elija las dos fechas.');
    if (ret <= start) throw new Error('La fecha de regreso debe ser después del inicio.');
    const f: Freeze = { id: this.nextId(this.freezes()), enrollmentId: e.id, start, ret, reason, note: note.trim(), reactivated: '' };
    this.freezes.update(list => [...list, f]);
    this.sync('PUT', `/congelamientos/${f.id}`, f);
    this.log('crear', 'congelamiento', `tarjeta ${e.card}: ${start} a ${ret} (${reason})`);
  }

  reactivatedEnd(e: Enrollment) {
    return this.remaining(e) === 0 ? today() : this.computeEnd(today(), this.remaining(e), e.days);
  }

  reactivate(e: Enrollment): string {
    const f = this.frozenBy().get(e.id);
    if (!f) throw new Error('Esta tarjeta no está congelada.');
    const end = this.reactivatedEnd(e);
    const nf = { ...f, reactivated: today() };
    this.freezes.update(list => list.map(x => (x.id === f.id ? nf : x)));
    this.sync('PUT', `/congelamientos/${f.id}`, nf);
    this.saveEnrollment({ ...e, end });
    return end;
  }

  rescheduleStatus(r: Reschedule) {
    if (this.attendance().some(a => a.enrollmentId === r.enrollmentId && a.date === r.agreed)) return 'Repuesta';
    return r.agreed < today() ? 'Perdida' : 'Pendiente';
  }

  addReschedule(e: Enrollment, missed: string, agreed: string, reason: string, note: string) {
    if (!reason) throw new Error('Elija el motivo.');
    if (!missed || !agreed) throw new Error('Elija las dos fechas.');
    if (agreed > e.end) throw new Error(`La fecha de reposición no puede pasar del vencimiento (${showDate(e.end)}).`);
    if (agreed < missed) throw new Error('La fecha de reposición debe ser después de la falta.');
    if (missed < e.start) throw new Error('La falta debe ser después del inicio del paquete.');
    const r: Reschedule = { id: this.nextId(this.reschedules()), enrollmentId: e.id, missed, agreed, reason, note: note.trim() };
    this.reschedules.update(list => [...list, r]);
    this.sync('PUT', `/reprogramaciones/${r.id}`, r);
    this.log('crear', 'reprogramación', `tarjeta ${e.card}: faltó ${missed}, repone ${agreed} (${reason})`);
  }

  novelties(studentId: number): Novelty[] {
    const es = new Map(this.enrollments().filter(e => e.studentId === studentId).map(e => [e.id, e]));
    const out: Novelty[] = [];
    for (const f of this.freezes()) {
      const e = es.get(f.enrollmentId);
      if (!e) continue;
      const state = f.reactivated ? `Volvió el ${showDate(f.reactivated)}` : f.ret < today() ? 'No volvió' : 'Congelada';
      out.push({ key: 'f' + f.id, date: f.start, card: e.card, kind: 'Congelamiento', detail: `Del ${showDate(f.start)} al ${showDate(f.ret)} · ${f.reason}`, state, note: f.note,
        remove: () => { this.freezes.update(l => l.filter(x => x.id !== f.id)); this.sync('DELETE', `/congelamientos/${f.id}`); } });
    }
    for (const r of this.reschedules()) {
      const e = es.get(r.enrollmentId);
      if (!e) continue;
      out.push({ key: 'r' + r.id, date: r.missed, card: e.card, kind: 'Reprogramación', detail: `Faltó el ${showDate(r.missed)} · repone el ${showDate(r.agreed)} · ${r.reason}`,
        state: this.rescheduleStatus(r), note: r.note,
        remove: () => { this.reschedules.update(l => l.filter(x => x.id !== r.id)); this.sync('DELETE', `/reprogramaciones/${r.id}`); } });
    }
    return out.sort((a, b) => b.date.localeCompare(a.date));
  }

  history(studentId: number): Enrollment[] {
    return this.enrollments().filter(e => e.studentId === studentId)
      .sort((a, b) => b.start.localeCompare(a.start) || b.id - a.id);
  }

  computeEnd(start: string, classes: number, days: string): string {
    const [y, m, d] = start.split('-').map(Number);
    return iso(endDate(new Date(y, m - 1, d), classes, parseDays(days), this.holidays()));
  }

  savePackage(p: Package): Package {
    const name = p.name.trim().split(/\s+/).filter(Boolean).join(' ');
    if (!name) throw new Error('Escriba el nombre del paquete.');
    if (!(p.classes > 0) || !(p.price > 0)) throw new Error('Las clases y el precio deben ser números mayores a cero.');
    if (this.packages().some(o => o.id !== p.id && normalize(o.name) === normalize(name))) throw new Error(`Ya existe un paquete llamado "${name}".`);
    const old = this.packages().find(o => o.id === p.id);
    const defaultDays = old && old.daysPerWeek === p.daysPerWeek ? old.defaultDays : '123456'.slice(0, p.daysPerWeek);
    const n: Package = { ...p, name, defaultDays, id: p.id || this.nextId(this.packages()), active: p.active ? 1 : 0 };
    this.packages.update(list => (old ? list.map(o => (o.id === n.id ? n : o)) : [...list, n]));
    this.sync('PUT', `/paquetes/${n.id}`, n);
    this.log(old ? 'editar' : 'crear', 'paquete', `${n.name}: ${n.classes} clases, Bs ${n.price}`);
    return n;
  }

  private cardsOn(date: string) {
    const wd = String(new Date(date + 'T00:00').getDay());
    return this.enrollments().filter(e => e.start <= date && e.end >= date && e.days.includes(wd)
      && !this.frozenBy().has(e.id) && this.used(e) < e.classes);
  }

  closureAffects(date: string) {
    return this.holidays().has(date) ? 0 : this.cardsOn(date).length;
  }

  private moveEnd(e: Enrollment, step: 1 | -1) {
    const days = parseDays(e.days), hol = this.holidays();
    let d = addDays(new Date(e.end + 'T00:00'), step);
    while (!days.includes(d.getDay()) || hol.has(iso(d))) d = addDays(d, step);
    this.saveEnrollment({ ...e, end: iso(d) });
  }

  addHoliday(date: string, name: string, kind: string): number {
    name = name.trim();
    if (!date) throw new Error('Elija la fecha.');
    if (!name) throw new Error('Escriba el motivo del cierre.');
    if (!closureKinds.includes(kind)) throw new Error('Elija el tipo de cierre.');
    const cards = this.closureAffects(date) ? this.cardsOn(date) : [];
    const h: Holiday = { date, name, kind };
    this.holidayList.update(list => [...list.filter(x => x.date !== date), h].sort((a, b) => a.date.localeCompare(b.date)));
    this.sync('PUT', `/feriados/${date}`, h);
    this.log('crear', 'feriado', `${date}: ${name} (${kind})`);
    cards.forEach(e => this.moveEnd(e, 1));
    return cards.length;
  }

  deleteHoliday(date: string): number {
    const h = this.holidayList().find(x => x.date === date);
    if (!h) return 0;
    this.holidayList.update(list => list.filter(x => x.date !== date));
    this.sync('DELETE', `/feriados/${date}`);
    this.log('eliminar', 'feriado', `${date}: ${h.name}`);
    const wd = String(new Date(date + 'T00:00').getDay());
    const cards = this.enrollments().filter(e => e.start <= date && e.end > date && e.days.includes(wd) && !this.frozenBy().has(e.id));
    cards.forEach(e => this.moveEnd(e, -1));
    return cards.length;
  }

  saveStudent(s: Student): Student {
    if (s.ci) {
      const other = this.students().find(o => o.ci === s.ci && o.id !== s.id);
      if (other) throw new Error(`El CI ${s.ci} ya está registrado para ${other.lastNames} ${other.firstNames}.`);
    }
    const isNew = s.id === 0;
    if (isNew) {
      s = { ...s, id: Math.max(0, ...this.students().map(x => x.id)) + 1 };
      this.students.update(list => [...list, s]);
    } else {
      this.students.update(list => list.map(x => (x.id === s.id ? s : x)));
    }
    this.sync('PUT', `/alumnos/${s.id}`, s);
    this.log(isNew ? 'crear' : 'editar', 'alumno', `${s.lastNames} ${s.firstNames}`);
    return s;
  }

  deleteStudent(id: number) {
    const n = this.enrollments().filter(e => e.studentId === id).length;
    if (n > 0) throw new Error(`Este alumno tiene ${n} inscripciones. Elimine primero sus inscripciones.`);
    this.log('eliminar', 'alumno', this.fullName().get(id) ?? '');
    this.students.update(list => list.filter(s => s.id !== id));
    this.sync('DELETE', `/alumnos/${id}`);
  }

  saveEnrollment(e: Enrollment): Enrollment {
    if (e.card) {
      const other = this.enrollments().find(o => o.card === e.card && o.id !== e.id);
      if (other) throw new Error(`La tarjeta N° ${e.card} ya está registrada para ${this.fullName().get(other.studentId)}.`);
    }
    const isNew = e.id === 0;
    if (isNew) {
      e = { ...e, id: Math.max(0, ...this.enrollments().map(x => x.id)) + 1 };
      this.enrollments.update(list => [...list, e]);
    } else {
      this.enrollments.update(list => list.map(x => (x.id === e.id ? e : x)));
    }
    this.sync('PUT', `/inscripciones/${e.id}`, e);
    this.log(isNew ? 'crear' : 'editar', 'inscripción',
      `tarjeta ${e.card}, ${e.packageName}, Bs ${e.total} (efectivo ${e.cash}, QR ${e.qr})`);
    return e;
  }

  deleteEnrollment(id: number) {
    const e = this.enrollments().find(x => x.id === id);
    if (!e) return;
    this.log('eliminar', 'inscripción', `tarjeta ${e.card} de ${this.fullName().get(e.studentId)}`);
    this.enrollments.update(list => list.filter(x => x.id !== id));
    this.attendance.update(list => list.filter(x => x.enrollmentId !== id));
    this.freezes.update(list => list.filter(x => x.enrollmentId !== id));
    this.reschedules.update(list => list.filter(x => x.enrollmentId !== id));
    this.sync('DELETE', `/inscripciones/${id}`);
  }

  async reset() {
    const d = this.seed();
    try {
      await this.request('POST', '/datos/demo', d);
      this.apply(d);
      this.online.set(true);
      this.error.set('');
    } catch {
      this.online.set(false);
      this.error.set('No hay conexión con el servidor. Inicie el backend en el puerto 3000.');
    }
  }

  ask(mensaje: string) {
    return this.request<ChatAnswer>('POST', '/chat', { mensaje });
  }

  private log(action: string, entity: string, detail: string) {
    const at = new Date().toLocaleString('es-BO');
    this.audit.update(list => [{ at, action, entity, detail }, ...list].slice(0, 300));
  }

  private seed(): Data {
    let state = 11;
    const rnd = (n: number) => {
      state = (state + 0x6d2b79f5) | 0;
      let t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * n);
    };
    const pick = <T>(a: T[]) => a[rnd(a.length)];
    const lastNames = ['Rojas', 'Vargas', 'Mamani', 'Quispe', 'Flores', 'Gutiérrez', 'Fernández', 'López', 'Peña', 'Torrez',
      'Choque', 'Mercado', 'Salazar', 'Céspedes', 'Zurita', 'Orellana', 'Montaño', 'Villarroel', 'Antezana', 'Camacho'];
    const male = ['Diego', 'Mateo', 'Lucas', 'Santiago', 'Joaquín', 'Rodrigo', 'Andrés', 'Mauricio', 'Jorge', 'Sebastián'];
    const female = ['Valeria', 'Camila', 'Sofía', 'Daniela', 'Lucía', 'Mariana', 'Gabriela', 'Andrea', 'Paola', 'Ximena'];
    const streets = ['Calle Los Pinos', 'Av. Central', 'Calle Las Flores', 'Av. del Lago', 'Calle Sol', 'Calle Río Azul'];

    const now = new Date();
    const holidays = this.holidays();
    const packages = this.activePackages();
    const students: Student[] = [];
    const pending: Enrollment[] = [];
    for (let i = 1; i <= 140; i++) {
      const ln = `${pick(lastNames)} ${pick(lastNames)}`;
      const isF = rnd(2) === 0;
      const fn = isF ? pick(female) : pick(male);
      const age = 4 + rnd(70);
      const birth = new Date(now.getFullYear() - age, rnd(12), 1 + rnd(28));
      const minor = age < 18;
      students.push({
        id: i, lastNames: ln, firstNames: fn,
        ci: age >= 12 || rnd(3) === 0 ? String(3000000 + rnd(12000000)) : '',
        birthDate: iso(birth), gender: isF ? 'F' : 'M',
        address: `${pick(streets)} N° ${100 + rnd(1900)}`,
        phone: String(60000000 + rnd(19999999)),
        guardianName: minor ? `${pick(['María', 'Carmen', 'Rosa', 'Juan', 'Carlos', 'Luis'])} ${ln.split(' ')[0]}` : '',
        guardianPhone: minor ? String(60000000 + rnd(19999999)) : '',
      });
      const schedule = pick(schedules);
      const add = (start: Date): Date => {
        const p = pick(packages);
        const days = parseDays(p.defaultDays);
        while (!days.includes(start.getDay())) start = addDays(start, 1);
        const end = endDate(start, p.classes, days, holidays);
        const discount = rnd(12) === 0 ? 50 : 0;
        const total = p.price - discount;
        let cash = total, qr = 0;
        const pay = rnd(4);
        if (pay === 0) [cash, qr] = [0, total];
        if (pay === 1) [cash, qr] = [Math.floor(total / 2), total - Math.floor(total / 2)];
        pending.push({
          id: 0, studentId: i, packageId: p.id, packageName: p.name, classes: p.classes, course: 'NATACION',
          level: pick(levels), schedule, days: p.defaultDays, start: iso(start), end: iso(end), price: p.price,
          discount, discountReason: discount ? 'Hermanos' : '', total, cash, qr, card: '',
        });
        return end;
      };
      let start = new Date(2025, rnd(18), 1 + rnd(27));
      while (start <= now) {
        const end = add(start);
        start = addDays(end, 1 + rnd(4) * rnd(40));
      }
    }
    pending.sort((a, b) => a.start.localeCompare(b.start));
    let card = 7000;
    const enrollments = pending.map((e, n) => {
      card += rnd(30) === 0 ? 2 : 1;
      return { ...e, id: n + 1, card: String(card) };
    });
    const attendance: Attendance[] = [];
    const freezes: Freeze[] = [];
    const reschedules: Reschedule[] = [];
    const t = today();
    const hour = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
    const latest = new Map<number, Enrollment>();
    for (const e of enrollments) latest.set(e.studentId, e);
    const frozen = new Map<number, string>();
    let k = 0;
    for (const e of latest.values()) {
      if (e.end < t || e.start > t) continue;
      if (k % 23 === 3) frozen.set(e.id, iso(addDays(now, -2 - rnd(6))));
      k++;
    }
    for (const e of enrollments) {
      const days = parseDays(e.days);
      const stop = frozen.get(e.id) ?? t;
      let d = new Date(e.start + 'T00:00'), n = 0;
      while (n < e.classes && iso(d) <= e.end && iso(d) <= stop) {
        const day = iso(d);
        if (days.includes(d.getDay()) && !holidays.has(day) && (day < t || e.schedule <= hour) && day !== stop && rnd(10) > 0) {
          const at = `${e.schedule.slice(0, 2)}:${pad(rnd(15))}`;
          attendance.push({ id: attendance.length + 1, enrollmentId: e.id, date: day, at });
          n++;
        }
        d = addDays(d, 1);
      }
    }
    let i = 0;
    for (const [id, start] of frozen) {
      const ret = i % 3 === 2 ? iso(addDays(now, -1)) : iso(addDays(now, 7 + rnd(20)));
      freezes.push({ id: ++i, enrollmentId: id, start, ret, reason: pick(absenceReasons), note: rnd(2) ? 'Certificado médico' : '', reactivated: '' });
    }
    for (const e of enrollments) {
      if (rnd(14) !== 0 || e.start > t) continue;
      const missed = iso(addDays(new Date(e.start + 'T00:00'), 2 + rnd(5)));
      const agreed = iso(addDays(new Date(missed + 'T00:00'), 2 + rnd(4)));
      if (agreed > e.end) continue;
      reschedules.push({ id: reschedules.length + 1, enrollmentId: e.id, missed, agreed, reason: pick(absenceReasons), note: '' });
    }
    return { students, enrollments, attendance, freezes, reschedules, audit: [] };
  }
}
