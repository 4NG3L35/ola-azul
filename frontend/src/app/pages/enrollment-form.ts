import { Component, ElementRef, OnInit, computed, inject, input, output, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Enrollment, Package, Student } from '../models';
import { Store, levels, schedules } from '../store';
import { ageOf, dayLetters, money, showDate, today } from '../dates';
import { Icon } from '../icon';

type Mode = 'search' | 'chosen' | 'new';
type Pay = 'Efectivo' | 'QR' | 'Mixto';

const blankStudent: Student = {
  id: 0, lastNames: '', firstNames: '', ci: '', birthDate: '', gender: '',
  address: '', phone: '', guardianName: '', guardianPhone: '',
};

export const newEnrollment = (): Enrollment => ({
  id: 0, studentId: 0, packageId: 0, packageName: '', classes: 0, course: '', level: '', schedule: '',
  days: '', start: '', end: '', price: 0, discount: 0, discountReason: '', total: 0, cash: 0, qr: 0, card: '',
});

@Component({
  selector: 'enrollment-form',
  imports: [FormsModule, Icon],
  template: `
    <div class="overlay" (click)="closed.emit()">
      <form class="modal enroll" (click)="$event.stopPropagation()" (ngSubmit)="save()" (input)="error = ''">
        <h3>{{ e.id ? 'Editar inscripción' : 'Inscribir' }}</h3>
        <div class="enroll-cols">
          <section>
            <h4>Alumno</h4>
            @switch (mode()) {
              @case ('search') {
                <div class="col-body" animate.enter="rise-in">
                  <label class="search"><app-icon name="search" />
                    <input #find name="find" [ngModel]="query()" (ngModelChange)="query.set($event)" placeholder="Apellido, nombre o CI" autocomplete="off" />
                  </label>
                  <div class="card table-wrap pick-list">
                    <table>
                      <tbody>
                        @for (s of found(); track s.id) {
                          <tr class="pick" (click)="choose(s.id)">
                            <td>{{ s.lastNames }} {{ s.firstNames }}</td><td class="muted">{{ s.ci }}</td>
                          </tr>
                        } @empty {
                          <tr><td class="empty">No hay alumnos con ese nombre.</td></tr>
                        }
                      </tbody>
                    </table>
                  </div>
                  <button type="button" [class.secondary]="found().length || !query().trim()" (click)="newStudent()">
                    <app-icon name="userPlus" /> Alumno nuevo
                  </button>
                </div>
              }
              @case ('chosen') {
                <div class="col-body" animate.enter="rise-in">
                  <div class="chosen">
                    <span class="avatar">{{ initials() }}</span>
                    <div>
                      <b>{{ chosenName() }}</b>
                      <small>{{ chosenInfo() }}</small>
                    </div>
                  </div>
                  @if (lastNote) { <p class="last-note">{{ lastNote }}</p> }
                  @if (!e.id) {
                    <button type="button" class="ghost" (click)="change()"><app-icon name="back" /> Cambiar alumno</button>
                  }
                </div>
              }
              @case ('new') {
                <div class="col-body grid2" animate.enter="rise-in">
                  <label class="full">Apellidos * <input #first name="ln" [(ngModel)]="s.lastNames" /></label>
                  <label class="full">Nombres * <input name="fn" [(ngModel)]="s.firstNames" /></label>
                  <label>CI <input name="ci" [(ngModel)]="s.ci" /></label>
                  <label>Nacimiento * <input type="date" name="bd" [max]="max" [(ngModel)]="s.birthDate" /></label>
                  <label>Teléfono <input name="ph" [(ngModel)]="s.phone" /></label>
                  <div class="field">Género
                    <div class="chips">
                      @for (g of ['M', 'F']; track g) {
                        <button type="button" class="chip" [class.on]="s.gender === g" (click)="s.gender = s.gender === g ? '' : $any(g)">{{ g }}</button>
                      }
                    </div>
                  </div>
                  <label class="full">Padre, madre o tutor <input name="gn" [(ngModel)]="s.guardianName" /></label>
                  <label>Teléfono del tutor <input name="gp" [(ngModel)]="s.guardianPhone" /></label>
                  <button type="button" class="ghost full" (click)="mode.set('search')"><app-icon name="back" /> Buscar alumno</button>
                </div>
              }
            }
          </section>

          <section>
            <h4>Clases</h4>
            <div class="col-body grid2">
              <label class="full">Paquete *
                <select name="pkg" [(ngModel)]="packageId" (ngModelChange)="setDefaults()">
                  @for (p of options(); track p.id) {
                    <option [ngValue]="p.id">{{ p.name }} · {{ p.classes }} clases · {{ money(p.price) }}</option>
                  }
                </select>
              </label>
              <div class="field full">Días * ({{ pkg.daysPerWeek }} por semana)
                <div class="days">
                  @for (d of [1, 2, 3, 4, 5, 6]; track d) {
                    <button type="button" class="chip day" [class.on]="e.days.includes('' + d)" (click)="toggleDay(d)">{{ letters[d] }}</button>
                  }
                </div>
              </div>
              <label>Horario
                <select name="schedule" [(ngModel)]="e.schedule">
                  @for (h of schedules; track h) { <option>{{ h }}</option> }
                </select>
              </label>
              <label>N° de tarjeta * <input name="card" [(ngModel)]="e.card" inputmode="numeric" /></label>
              <label class="full">Curso <input name="course" [(ngModel)]="e.course" /></label>
              <div class="field full">Nivel
                <div class="chips">
                  @for (l of levels; track l) {
                    <button type="button" class="chip" [class.on]="e.level === l" (click)="e.level = l">{{ levelName(l) }}</button>
                  }
                </div>
              </div>
            </div>
          </section>

          <section>
            <h4>Fechas y pago</h4>
            <div class="col-body grid2">
              <label class="full">Inicio * <input type="date" name="start" [(ngModel)]="e.start" /></label>
              <div class="field">Final <b class="big-value">{{ end ? showDate(end) : '—' }}</b></div>
              <div class="field">Precio <b class="big-value dark">{{ money(pkg.price) }}</b></div>
              <label>Descuento (Bs) <input type="number" min="0" name="discount" [(ngModel)]="e.discount" (ngModelChange)="refill()" /></label>
              <label>Motivo <input name="reason" [(ngModel)]="e.discountReason" placeholder="Ej.: hermanos" /></label>
              <div class="field full">Forma de pago
                <div class="chips">
                  @for (m of pays; track m) {
                    <button type="button" class="chip" [class.on]="pay === m" (click)="setPay(m)">{{ m }}</button>
                  }
                </div>
              </div>
              <label>Efectivo <input type="number" min="0" name="cash" [(ngModel)]="e.cash" (ngModelChange)="e.qr = maxOf(total - e.cash, 0); pay = 'Mixto'" /></label>
              <label>QR <input type="number" min="0" name="qr" [(ngModel)]="e.qr" (ngModelChange)="pay = 'Mixto'" /></label>
            </div>
          </section>
        </div>
        @if (error) { <div class="error" animate.enter="shake">{{ error }}</div> }
        <div class="actions">
          <span class="total-line">
            @if (total < 0) { Revise el descuento }
            @else if (+e.cash + +e.qr === total) { Total {{ money(total) }} · <span class="ok">pagado completo</span> }
            @else if (+e.cash + +e.qr < total) { Total {{ money(total) }} · faltan {{ money(total - e.cash - e.qr) }} }
            @else { Total {{ money(total) }} · sobran {{ money(+e.cash + +e.qr - total) }} }
          </span>
          <button type="button" class="secondary" (click)="closed.emit()">Cancelar</button>
          <button type="submit"><app-icon name="check" /> Guardar</button>
        </div>
      </form>
    </div>
  `,
})
export class EnrollmentForm implements OnInit {
  private store = inject(Store);
  readonly enrollment = input.required<Enrollment>();
  readonly saved = output<Enrollment>();
  readonly closed = output<void>();
  readonly search = input('');
  readonly fresh = input(false);
  private findInput = viewChild<ElementRef<HTMLInputElement>>('find');
  private firstInput = viewChild<ElementRef<HTMLInputElement>>('first');

  protected readonly schedules = schedules;
  protected readonly levels = levels;
  protected readonly letters = dayLetters;
  protected readonly money = money;
  protected readonly showDate = showDate;
  protected readonly max = today();
  protected readonly pays: Pay[] = ['Efectivo', 'QR', 'Mixto'];
  protected readonly maxOf = Math.max;

  protected e!: Enrollment;
  protected s: Student = { ...blankStudent };
  protected packageId = 0;
  protected pay: Pay = 'Efectivo';
  protected error = '';
  protected lastNote = '';
  protected mode = signal<Mode>('search');
  protected query = signal('');
  protected studentId = signal(0);

  protected found = computed(() => this.store.students().filter(s => this.store.matches(s.id, this.query()))
    .sort((a, b) => a.lastNames.localeCompare(b.lastNames) || a.firstNames.localeCompare(b.firstNames)).slice(0, 60));

  protected chosen = computed(() => this.store.students().find(s => s.id === this.studentId()));
  protected chosenName = computed(() => { const s = this.chosen(); return s ? `${s.lastNames} ${s.firstNames}` : ''; });
  protected initials = computed(() => { const s = this.chosen(); return s ? (s.lastNames[0] ?? '') + (s.firstNames[0] ?? '') : ''; });
  protected chosenInfo = computed(() => {
    const s = this.chosen();
    if (!s) return '';
    const age = ageOf(s.birthDate);
    return [s.ci && 'CI ' + s.ci, age && age + ' años', s.phone].filter(Boolean).join(' · ');
  });

  ngOnInit() {
    this.e = { ...this.enrollment() };
    const first = this.store.activePackages()[0] ?? this.store.packages()[0];
    if (this.e.id) {
      this.packageId = this.e.packageId;
      this.pay = this.e.cash > 0 && this.e.qr > 0 ? 'Mixto' : this.e.qr > 0 ? 'QR' : 'Efectivo';
    } else if (this.e.packageId) {
      this.packageId = this.e.packageId;
      this.setNote(this.e.studentId);
      this.refill();
    } else {
      this.packageId = first?.id ?? 0;
      this.e.start = today();
      this.e.course = 'NATACION';
      this.e.level = levels[0];
      this.e.schedule = schedules[0];
      this.e.card = this.store.nextCard();
      this.setDefaults();
    }
    if (this.e.studentId) {
      this.studentId.set(this.e.studentId);
      this.mode.set('chosen');
    } else {
      this.query.set(this.search());
      if (this.fresh()) this.newStudent();
      else setTimeout(() => this.findInput()?.nativeElement.focus());
    }
  }

  protected options(): Package[] {
    return this.store.packages().filter(p => p.active || p.id === this.packageId);
  }

  get pkg(): Package {
    return this.store.packages().find(p => p.id === this.packageId) ?? this.options()[0] ?? { id: 0, name: '', classes: 0, price: 0, daysPerWeek: 1, defaultDays: '', active: 1 };
  }

  get total() {
    return this.pkg.price - (Number(this.e.discount) || 0);
  }

  get end() {
    return this.e.start && this.e.days ? this.store.computeEnd(this.e.start, this.pkg.classes, this.e.days) : '';
  }

  levelName(l: string) {
    return ({ BASICO: 'Básico', MEDIO: 'Medio', AVANZADO: 'Avanzado' } as Record<string, string>)[l] ?? l;
  }

  choose(id: number) {
    this.studentId.set(id);
    this.lastNote = '';
    const last = this.store.lastByStudent().get(id);
    if (last && !this.e.id) {
      const r = this.store.renewal(last);
      this.packageId = this.store.packages().some(p => p.id === r.packageId && p.active) ? r.packageId : this.packageId;
      Object.assign(this.e, { days: this.packageId === r.packageId ? r.days : this.pkg.defaultDays, schedule: r.schedule, level: r.level, course: r.course, start: r.start });
      this.setNote(id);
      this.refill();
    }
    this.mode.set('chosen');
  }

  change() {
    this.studentId.set(0);
    this.lastNote = '';
    this.mode.set('search');
    setTimeout(() => this.findInput()?.nativeElement.focus());
  }

  newStudent() {
    const q = this.query().trim();
    if (q && !this.s.lastNames && !/\d/.test(q)) this.s.lastNames = q;
    this.mode.set('new');
    setTimeout(() => this.firstInput()?.nativeElement.focus());
  }

  private setNote(id: number) {
    const last = this.store.lastByStudent().get(id);
    if (!last) return;
    this.lastNote = `Datos de su última inscripción: N° ${last.card} · ${last.end < today() ? 'venció' : 'vence'} el ${showDate(last.end)}`;
  }

  setDefaults() {
    this.e.days = this.pkg.defaultDays;
    this.e.discount = 0;
    this.e.discountReason = '';
    this.refill();
  }

  refill() {
    const t = Math.max(this.total, 0);
    if (this.pay === 'QR') [this.e.cash, this.e.qr] = [0, t];
    else if (this.pay === 'Efectivo') [this.e.cash, this.e.qr] = [t, 0];
    else this.e.qr = Math.max(t - (Number(this.e.cash) || 0), 0);
  }

  setPay(m: Pay) {
    this.pay = m;
    this.refill();
  }

  toggleDay(d: number) {
    const s = String(d);
    this.e.days = (this.e.days.includes(s) ? this.e.days.replace(s, '') : this.e.days + s).split('').sort().join('');
    this.error = '';
  }

  save(): void {
    const p = this.pkg;
    const e = this.e;
    const disc = Number(e.discount) || 0;
    const cash = Number(e.cash) || 0;
    const qr = Number(e.qr) || 0;
    const card = String(e.card ?? '').trim();
    const why = e.discountReason.trim();
    const clean = (v: string) => v.trim().split(/\s+/).filter(Boolean).join(' ');
    const fail = (m: string) => { this.error = m; };
    const s = this.s;
    if (this.mode() === 'search') return fail('Elija al alumno de la lista o registre uno nuevo.');
    if (this.mode() === 'new') {
      if (!clean(s.lastNames)) return fail('Escriba los apellidos del alumno.');
      if (!clean(s.firstNames)) return fail('Escriba los nombres del alumno.');
      if (!s.birthDate) return fail('Escriba la fecha de nacimiento del alumno.');
      const other = s.ci.trim() && this.store.students().find(o => o.ci === s.ci.trim());
      if (other) return fail(`El CI ${s.ci.trim()} ya está registrado para ${other.lastNames} ${other.firstNames}. Búsquelo en la lista.`);
    }
    if (!p.id) return fail('Elija un paquete.');
    if (e.days.length !== p.daysPerWeek) return fail(`El paquete "${p.name}" es de ${p.daysPerWeek} días por semana. Marque ${p.daysPerWeek} días.`);
    if (!/^\d+$/.test(card) || Number(card) === 0) return fail('Escriba el número de la tarjeta (solo números).');
    const taken = this.store.enrollments().find(o => o.card === card && o.id !== e.id);
    if (taken) return fail(`La tarjeta N° ${card} ya está registrada para ${this.store.fullName().get(taken.studentId)}.`);
    if (!e.start) return fail('Elija la fecha de inicio.');
    if (disc < 0 || disc > p.price) return fail('El descuento debe estar entre 0 y el precio del paquete.');
    if (disc > 0 && !why) return fail('Escriba el motivo del descuento.');
    if (cash < 0 || qr < 0) return fail('Los montos no pueden ser negativos.');
    if (cash + qr !== p.price - disc) return fail(`Efectivo (${money(cash)}) + QR (${money(qr)}) debe ser igual al total (${money(p.price - disc)}).`);
    try {
      let studentId = this.studentId();
      if (this.mode() === 'new') {
        studentId = this.store.saveStudent({
          ...s, lastNames: clean(s.lastNames), firstNames: clean(s.firstNames), ci: s.ci.trim(),
          phone: s.phone.trim(), guardianName: clean(s.guardianName), guardianPhone: s.guardianPhone.trim(),
        }).id;
      }
      this.saved.emit(this.store.saveEnrollment({
        ...e, studentId, packageId: p.id, packageName: p.name, classes: p.classes, price: p.price, card,
        discount: disc, discountReason: why, total: p.price - disc, cash, qr, end: this.end,
        course: e.course.trim().toUpperCase(),
      }));
    } catch (err) {
      fail((err as Error).message);
    }
  }
}
