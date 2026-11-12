import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Enrollment, Student } from '../models';
import { Store } from '../store';
import { ageOf, daysText, money, showDate, status } from '../dates';
import { EnrollmentForm } from './enrollment-form';

type Filter = 'Todos' | 'Activo' | 'Vencido';

const blank: Student = {
  id: 0, lastNames: '', firstNames: '', ci: '', birthDate: '', gender: '',
  address: '', phone: '', guardianName: '', guardianPhone: '',
};

@Component({
  selector: 'page-students',
  imports: [FormsModule, EnrollmentForm],
  template: `
    <div class="head">
      <div>
        <h2>Alumnos</h2>
        <p>{{ query() ? rows().length + ' resultados de ' + store.students().length + ' alumnos' : store.students().length + ' alumnos registrados en todos los años' }}</p>
      </div>
      <button (click)="formError.set(''); editing.set({ ...blank })">+ Nuevo alumno</button>
    </div>
    <div class="toolbar">
      <input class="grow" [ngModel]="query()" (ngModelChange)="query.set($event)" placeholder="Buscar por apellido, nombre, CI o N° de tarjeta" />
      <div class="segmented">
        @for (f of filters; track f) {
          <button [class.on]="filter() === f" (click)="filter.set(f)">{{ f === 'Todos' ? 'Todos' : f + 's' }}</button>
        }
      </div>
      <button class="secondary" [disabled]="!selected()" (click)="edit()">Editar</button>
      <button class="danger" [disabled]="!selected()" (click)="remove()">Eliminar</button>
    </div>
    @if (error()) { <div class="error">{{ error() }}</div> }
    <div class="card table-wrap">
      <table>
        <thead>
          <tr><th>Apellidos</th><th>Nombres</th><th>CI</th><th class="num">Edad</th><th>Teléfono</th><th>Tarjeta</th><th>Vence</th><th>Estado</th></tr>
        </thead>
        <tbody>
          @for (r of rows(); track r.s.id) {
            <tr class="pick" [class.sel]="r.s.id === selectedId()" (click)="select(r.s.id)" (dblclick)="edit()">
              <td>{{ r.s.lastNames }}</td><td>{{ r.s.firstNames }}</td><td>{{ r.s.ci }}</td><td class="num">{{ age(r.s.birthDate) }}</td>
              <td>{{ r.s.phone }}</td><td>{{ r.last?.card }}</td><td>{{ show(r.last?.end ?? '') }}</td>
              <td><span class="badge {{ r.status }}">{{ r.status }}</span></td>
            </tr>
          } @empty {
            <tr><td colspan="8" class="empty">No hay alumnos que coincidan.</td></tr>
          }
        </tbody>
      </table>
    </div>

    <div class="section-title">
      <span>{{ selected() ? 'Historial de ' + selected()!.firstNames + ' ' + selected()!.lastNames : 'Historial de inscripciones' }}</span>
      <button [disabled]="!selected()" (click)="enrolling.set(newEnrollment())">+ Nueva inscripción</button>
    </div>
    <div class="card table-wrap">
      <table>
        <thead>
          <tr><th>Tarjeta</th><th>Paquete</th><th>Horario</th><th>Días</th><th>Inicio</th><th>Final</th><th class="num">Total</th><th>Estado</th></tr>
        </thead>
        <tbody>
          @for (e of history(); track e.id) {
            <tr class="pick" (dblclick)="enrolling.set(e)">
              <td>{{ e.card }}</td><td>{{ e.packageName }}</td><td>{{ e.schedule }}</td><td>{{ days(e.days) }}</td>
              <td>{{ show(e.start) }}</td><td>{{ show(e.end) }}</td><td class="num">{{ money(e.total) }}</td>
              <td><span class="badge {{ statusOf(e.end) }}">{{ statusOf(e.end) }}</span></td>
            </tr>
          } @empty {
            <tr><td colspan="8" class="empty">{{ selected() ? 'Este alumno no tiene inscripciones.' : 'Elija un alumno para ver su historial.' }}</td></tr>
          }
        </tbody>
      </table>
    </div>

    @if (editing(); as s) {
      <div class="overlay" (click)="editing.set(null)">
        <form class="modal" (click)="$event.stopPropagation()" (ngSubmit)="saveStudent(s)" (input)="formError.set('')">
          <h3>{{ s.id ? 'Editar alumno' : 'Nuevo alumno' }}</h3>
          <p class="hint">Los campos con * son obligatorios.</p>
          <div class="grid">
            <label class="span3">Apellidos * <input name="ln" [(ngModel)]="s.lastNames" /></label>
            <label class="span3">Nombres * <input name="fn" [(ngModel)]="s.firstNames" /></label>
            <label class="span2">CI <input name="ci" [(ngModel)]="s.ci" /></label>
            <label class="span2">Fecha de nacimiento * <input type="date" name="bd" [(ngModel)]="s.birthDate" /></label>
            <label class="span2">Género
              <select name="g" [(ngModel)]="s.gender">
                <option value="">—</option><option value="M">Masculino</option><option value="F">Femenino</option>
              </select>
            </label>
            <label class="span2">Teléfono <input name="ph" [(ngModel)]="s.phone" /></label>
            <label class="span4">Dirección <input name="ad" [(ngModel)]="s.address" /></label>
            <h4>Si es menor de edad</h4>
            <label class="span4">Nombre del padre, madre o tutor <input name="gn" [(ngModel)]="s.guardianName" /></label>
            <label class="span2">Teléfono del tutor <input name="gp" [(ngModel)]="s.guardianPhone" /></label>
          </div>
          @if (formError()) { <div class="error">{{ formError() }}</div> }
          <div class="actions">
            <button type="button" class="secondary" (click)="editing.set(null)">Cancelar</button>
            <button type="submit">Guardar</button>
          </div>
        </form>
      </div>
    }

    @if (enrolling(); as e) {
      <enrollment-form [enrollment]="e" (closed)="enrolling.set(null)" (saved)="enrolling.set(null)" />
    }
  `,
})
export class Students {
  protected store = inject(Store);
  protected readonly blank = blank;
  protected readonly filters: Filter[] = ['Todos', 'Activo', 'Vencido'];
  protected readonly money = money;
  protected readonly show = showDate;
  protected readonly age = ageOf;
  protected readonly days = daysText;
  protected readonly statusOf = status;

  protected query = signal('');
  protected filter = signal<Filter>('Todos');
  protected selectedId = signal(0);
  protected editing = signal<Student | null>(null);
  protected enrolling = signal<Enrollment | null>(null);
  protected error = signal('');
  protected formError = signal('');

  protected rows = computed(() => {
    const q = this.query(), f = this.filter(), last = this.store.lastByStudent();
    return this.store.students()
      .filter(s => this.store.matches(s.id, q))
      .map(s => ({ s, last: last.get(s.id), status: status(last.get(s.id)?.end ?? '') }))
      .filter(r => f === 'Todos' || r.status === f)
      .sort((a, b) => a.s.lastNames.localeCompare(b.s.lastNames) || a.s.firstNames.localeCompare(b.s.firstNames))
      .slice(0, 500);
  });

  protected selected = computed(() => this.store.students().find(s => s.id === this.selectedId()));
  protected history = computed(() => (this.selectedId() ? this.store.history(this.selectedId()) : []));

  select(id: number) {
    this.selectedId.set(id);
    this.error.set('');
  }

  edit() {
    const s = this.selected();
    if (!s) return;
    this.formError.set('');
    this.editing.set({ ...s });
  }

  newEnrollment(): Enrollment {
    return {
      id: 0, studentId: this.selectedId(), packageId: 0, packageName: '', classes: 0, course: '', level: '', schedule: '',
      days: '', start: '', end: '', price: 0, discount: 0, discountReason: '', total: 0, cash: 0, qr: 0, card: '',
    };
  }

  saveStudent(s: Student): void {
    const clean = (v: string) => v.trim().split(/\s+/).filter(Boolean).join(' ');
    if (!clean(s.lastNames)) return this.formError.set('Escriba los apellidos.');
    if (!clean(s.firstNames)) return this.formError.set('Escriba los nombres.');
    if (!s.birthDate) return this.formError.set('Escriba la fecha de nacimiento.');
    try {
      const saved = this.store.saveStudent({
        ...s, lastNames: clean(s.lastNames), firstNames: clean(s.firstNames), ci: s.ci.trim(),
        phone: s.phone.trim(), address: s.address.trim(), guardianName: clean(s.guardianName), guardianPhone: s.guardianPhone.trim(),
      });
      this.editing.set(null);
      this.formError.set('');
      this.selectedId.set(saved.id);
    } catch (err) {
      this.formError.set((err as Error).message);
    }
  }

  remove() {
    const s = this.selected();
    if (!s || !confirm(`¿Eliminar a ${s.lastNames} ${s.firstNames}?`)) return;
    try {
      this.store.deleteStudent(s.id);
      this.selectedId.set(0);
    } catch (err) {
      this.error.set((err as Error).message);
    }
  }
}
