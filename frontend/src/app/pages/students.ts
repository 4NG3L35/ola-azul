import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Enrollment, Student } from '../models';
import { Store } from '../store';
import { ageOf, showDate, statusClass } from '../dates';
import { Icon } from '../icon';
import { StudentCard } from './student-card';
import { EnrollmentForm, newEnrollment } from './enrollment-form';

type Filter = 'Todos' | 'Activo' | 'Congelada' | 'Vencido';

@Component({
  selector: 'page-students',
  imports: [FormsModule, Icon, StudentCard, EnrollmentForm],
  template: `
    <div class="head">
      <div>
        <h2>Alumnos</h2>
        <p>{{ query() ? rows().length + ' resultados de ' + store.students().length + ' alumnos' : store.students().length + ' alumnos registrados en todos los años' }}</p>
      </div>
      <button (click)="enrolling.set(true)"><app-icon name="plus" /> Inscribir</button>
    </div>
    <div class="toolbar">
      <label class="search grow"><app-icon name="search" />
        <input [ngModel]="query()" (ngModelChange)="query.set($event)" placeholder="Buscar por apellido, nombre, CI o N° de tarjeta" />
      </label>
      <div class="segmented">
        @for (f of filters; track f) {
          <button [class.on]="filter() === f" (click)="filter.set(f)">{{ f === 'Todos' ? 'Todos' : f === 'Congelada' ? 'Congelados' : f + 's' }}</button>
        }
      </div>
    </div>
    <div class="card table-wrap tall">
      <table>
        <thead>
          <tr><th>Apellidos</th><th>Nombres</th><th>CI</th><th class="num">Edad</th><th>Teléfono</th><th>Tarjeta</th><th>Vence</th><th>Estado</th></tr>
        </thead>
        <tbody>
          @for (r of rows(); track r.s.id) {
            <tr class="pick" [class.sel]="r.s.id === selectedId()" (click)="selectedId.set(r.s.id)">
              <td>{{ r.s.lastNames }}</td><td>{{ r.s.firstNames }}</td><td>{{ r.s.ci }}</td><td class="num">{{ age(r.s.birthDate) }}</td>
              <td>{{ r.s.phone }}</td><td>{{ r.last?.card }}</td><td>{{ show(r.last?.end ?? '') }}</td>
              <td><span class="badge {{ cls(r.status) }}">{{ r.status }}</span></td>
            </tr>
          } @empty {
            <tr><td colspan="8" class="empty">No hay alumnos que coincidan.</td></tr>
          }
        </tbody>
      </table>
    </div>

    @if (selectedId()) {
      <student-card [studentId]="selectedId()" (closed)="selectedId.set(0)" (edit)="edit()" />
    }

    @if (enrolling()) {
      <enrollment-form [enrollment]="blankEnrollment" (closed)="enrolling.set(false)" (saved)="enrolled($event)" />
    }

    @if (editing(); as s) {
      <div class="overlay" (click)="editing.set(null)">
        <form class="modal" (click)="$event.stopPropagation()" (ngSubmit)="saveStudent(s)" (input)="formError.set('')">
          <h3>Editar alumno</h3>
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

  `,
})
export class Students {
  protected store = inject(Store);
  protected readonly blankEnrollment = newEnrollment();
  protected readonly filters: Filter[] = ['Todos', 'Activo', 'Congelada', 'Vencido'];
  protected readonly show = showDate;
  protected readonly age = ageOf;
  protected readonly cls = statusClass;

  protected query = signal('');
  protected filter = signal<Filter>('Todos');
  protected selectedId = signal(0);
  protected editing = signal<Student | null>(null);
  protected enrolling = signal(false);
  protected formError = signal('');

  protected rows = computed(() => {
    const q = this.query(), f = this.filter(), last = this.store.lastByStudent();
    return this.store.students()
      .filter(s => this.store.matches(s.id, q))
      .map(s => ({ s, last: last.get(s.id), status: this.store.status(last.get(s.id)) }))
      .filter(r => f === 'Todos' || r.status === f)
      .sort((a, b) => a.s.lastNames.localeCompare(b.s.lastNames) || a.s.firstNames.localeCompare(b.s.firstNames))
      .slice(0, 500);
  });

  protected selected = computed(() => this.store.students().find(s => s.id === this.selectedId()));

  enrolled(e: Enrollment) {
    this.enrolling.set(false);
    this.query.set('');
    this.filter.set('Todos');
    this.selectedId.set(e.studentId);
  }

  edit() {
    const s = this.selected();
    if (!s) return;
    this.formError.set('');
    this.editing.set({ ...s });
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
}
