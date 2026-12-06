import { Component, OnInit, inject, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Enrollment, Package } from '../models';
import { Store, levels, packages, schedules } from '../store';
import { dayLetters, money, showDate, today } from '../dates';

@Component({
  selector: 'enrollment-form',
  imports: [FormsModule],
  template: `
    <div class="overlay" (click)="closed.emit()">
      <form class="modal" (click)="$event.stopPropagation()" (ngSubmit)="save()" (input)="error = ''">
        <h3>{{ e.id ? 'Editar inscripción' : e.packageId ? 'Renovar inscripción' : 'Nueva inscripción' }}</h3>
        <p class="hint">La fecha final se calcula sola contando los días de clase y saltando feriados.</p>
        <div class="grid">
          <label class="span3">Alumno *
            @if (studentLocked) {
              <input [value]="studentName" disabled />
            } @else {
              <input name="find" [(ngModel)]="find" placeholder="Buscar por apellido, nombre o CI" autocomplete="off" />
            }
          </label>
          <label class="span3">Paquete *
            <select name="pkg" [(ngModel)]="packageId" (ngModelChange)="setDefaults()">
              @for (p of packages; track p.id) {
                <option [ngValue]="p.id">{{ p.name }} · {{ p.classes }} clases · {{ money(p.price) }}</option>
              }
            </select>
          </label>
          @if (!studentLocked) {
            <div class="span6 card table-wrap" style="max-height: 150px">
              <table>
                <tbody>
                  @for (s of found; track s.id) {
                    <tr class="pick" [class.sel]="s.id === e.studentId" (click)="e.studentId = s.id">
                      <td>{{ s.lastNames }} {{ s.firstNames }}</td><td>{{ s.ci }}</td>
                    </tr>
                  } @empty {
                    <tr><td class="empty">Sin resultados</td></tr>
                  }
                </tbody>
              </table>
            </div>
          }
          <div class="span4 field">Días de clase * (elija {{ pkg.daysPerWeek }})
            <div class="days">
              @for (d of [1, 2, 3, 4, 5, 6]; track d) {
                <label [class.on]="e.days.includes('' + d)">
                  <input type="checkbox" hidden [checked]="e.days.includes('' + d)" (change)="toggleDay(d)" />{{ letters[d] }}
                </label>
              }
            </div>
          </div>
          <label class="span2">N° de tarjeta *
            <input name="card" [(ngModel)]="e.card" inputmode="numeric" />
          </label>
          <label class="span2">Fecha de inicio *
            <input type="date" name="start" [(ngModel)]="e.start" />
          </label>
          <label class="span2">Fecha final
            <span class="value">{{ end ? showDate(end) : '—' }}</span>
          </label>
          <label class="span2">Horario
            <select name="schedule" [(ngModel)]="e.schedule">
              @for (s of schedules; track s) { <option>{{ s }}</option> }
            </select>
          </label>
          <label class="span2">Curso
            <input name="course" [(ngModel)]="e.course" />
          </label>
          <label class="span2">Nivel
            <select name="level" [(ngModel)]="e.level">
              @for (l of levels; track l) { <option>{{ l }}</option> }
            </select>
          </label>
          <label class="span2">Precio del paquete
            <span class="value">{{ money(pkg.price) }}</span>
          </label>
          <label class="span2">Descuento (Bs)
            <input type="number" min="0" name="discount" [(ngModel)]="e.discount" (ngModelChange)="e.cash = max(total - e.qr, 0)" />
          </label>
          <label class="span4">Motivo del descuento
            <input name="reason" [(ngModel)]="e.discountReason" placeholder="Ej.: hermanos, adulto mayor" />
          </label>
          <label class="span3">Efectivo (Bs)
            <input type="number" min="0" name="cash" [(ngModel)]="e.cash" (ngModelChange)="e.qr = max(total - e.cash, 0)" />
          </label>
          <label class="span3">QR (Bs)
            <input type="number" min="0" name="qr" [(ngModel)]="e.qr" />
          </label>
        </div>
        @if (error) { <div class="error">{{ error }}</div> }
        <div class="actions">
          <span class="msg">
            @if (total < 0) { Revise el descuento }
            @else if (e.cash + e.qr === total) { Total {{ money(total) }} · <span class="ok">pagado completo</span> }
            @else { Total {{ money(total) }} · falta cuadrar {{ money(total - e.cash - e.qr) }} }
          </span>
          <button type="button" class="secondary" (click)="closed.emit()">Cancelar</button>
          <button type="submit">Guardar</button>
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

  protected readonly packages = packages;
  protected readonly schedules = schedules;
  protected readonly levels = levels;
  protected readonly letters = dayLetters;
  protected readonly money = money;
  protected readonly showDate = showDate;
  protected readonly max = Math.max;

  protected e!: Enrollment;
  protected packageId = packages[0].id;
  protected find = '';
  protected error = '';
  protected studentLocked = false;

  ngOnInit() {
    this.e = { ...this.enrollment() };
    this.studentLocked = this.e.studentId > 0 && this.e.id === 0;
    if (this.e.id) {
      this.packageId = this.e.packageId || packages[0].id;
    } else if (this.e.packageId) {
      this.packageId = this.e.packageId;
      this.e.cash = this.total;
      this.e.qr = 0;
    } else {
      this.e.start = today();
      this.e.course = 'NATACION';
      this.e.level = levels[0];
      this.e.schedule = schedules[0];
      this.e.card = this.store.nextCard();
      this.setDefaults();
    }
  }

  get pkg(): Package {
    return packages.find(p => p.id === this.packageId) ?? packages[0];
  }

  get total() {
    return this.pkg.price - (Number(this.e.discount) || 0);
  }

  get end() {
    return this.e.start && this.e.days ? this.store.computeEnd(this.e.start, this.pkg.classes, this.e.days) : '';
  }

  get studentName() {
    return this.store.fullName().get(this.e.studentId) ?? '';
  }

  get found() {
    return this.store.students().filter(s => this.store.matches(s.id, this.find))
      .sort((a, b) => a.lastNames.localeCompare(b.lastNames)).slice(0, 40);
  }

  setDefaults() {
    this.e.days = this.pkg.defaultDays;
    this.e.discount = 0;
    this.e.discountReason = '';
    this.e.cash = this.pkg.price;
    this.e.qr = 0;
  }

  toggleDay(d: number) {
    const s = String(d);
    this.e.days = (this.e.days.includes(s) ? this.e.days.replace(s, '') : this.e.days + s).split('').sort().join('');
  }

  save(): void {
    const p = this.pkg;
    const e = this.e;
    const disc = Number(e.discount) || 0;
    const cash = Number(e.cash) || 0;
    const qr = Number(e.qr) || 0;
    const card = String(e.card ?? '').trim();
    const why = e.discountReason.trim();
    const fail = (m: string) => { this.error = m; };
    if (!e.studentId) return fail('Busque y elija al alumno en la lista.');
    if (e.days.length !== p.daysPerWeek) return fail(`El paquete "${p.name}" es de ${p.daysPerWeek} días por semana. Marque ${p.daysPerWeek} días.`);
    if (!/^\d+$/.test(card) || Number(card) === 0) return fail('Escriba el número de la tarjeta (solo números).');
    if (!e.start) return fail('Elija la fecha de inicio.');
    if (disc < 0 || disc > p.price) return fail('El descuento debe estar entre 0 y el precio del paquete.');
    if (disc > 0 && !why) return fail('Escriba por qué se hace el descuento.');
    if (cash < 0 || qr < 0) return fail('Los montos no pueden ser negativos.');
    if (cash + qr !== p.price - disc) return fail(`Efectivo (${money(cash)}) + QR (${money(qr)}) debe ser igual al total (${money(p.price - disc)}).`);
    try {
      this.saved.emit(this.store.saveEnrollment({
        ...e, packageId: p.id, packageName: p.name, classes: p.classes, price: p.price, card,
        discount: disc, discountReason: why, total: p.price - disc, cash, qr, end: this.end,
        course: e.course.trim().toUpperCase(),
      }));
    } catch (err) {
      fail((err as Error).message);
    }
  }
}
