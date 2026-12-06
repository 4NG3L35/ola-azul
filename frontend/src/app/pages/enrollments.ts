import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Enrollment } from '../models';
import { Store } from '../store';
import { money, showDate, statusClass } from '../dates';
import { EnrollmentForm } from './enrollment-form';
import { Confirm } from '../confirm';
import { Icon } from '../icon';

export function payment(cash: number, qr: number) {
  if (cash > 0 && qr > 0) return 'Mixto';
  if (qr > 0) return 'QR';
  if (cash > 0) return 'Efectivo';
  return '—';
}

@Component({
  selector: 'page-enrollments',
  imports: [FormsModule, EnrollmentForm, Icon],
  template: `
    <div class="head">
      <div>
        <h2>Inscripciones</h2>
        <p>{{ query() ? rows().length + ' resultados' : 'Las ' + rows().length + ' más recientes de ' + store.enrollments().length + ' inscripciones' }}</p>
      </div>
      <button (click)="open(0)">+ Nueva inscripción</button>
    </div>
    <div class="toolbar">
      <label class="search grow"><app-icon name="search" />
        <input [ngModel]="query()" (ngModelChange)="query.set($event)" placeholder="Buscar por alumno, CI o N° de tarjeta" />
      </label>
      <button class="secondary" [disabled]="!selectedId()" (click)="open(selectedId())">Editar</button>
      <button class="danger" [disabled]="!selectedId()" (click)="remove()">Eliminar</button>
    </div>
    <div class="card table-wrap tall">
      <table>
        <thead>
          <tr><th>Tarjeta</th><th>Alumno</th><th>Paquete</th><th>Inicio</th><th>Final</th><th class="num">Total</th><th>Pago</th><th>Estado</th></tr>
        </thead>
        <tbody>
          @for (e of rows(); track e.id) {
            <tr class="pick" [class.sel]="e.id === selectedId()" (click)="selectedId.set(e.id)" (dblclick)="open(e.id)">
              <td>{{ e.card }}</td><td>{{ names().get(e.studentId) }}</td><td>{{ e.packageName }}</td>
              <td>{{ show(e.start) }}</td><td>{{ show(e.end) }}</td><td class="num">{{ money(e.total) }}</td>
              <td>{{ pay(e.cash, e.qr) }}</td>
              <td><span class="badge {{ cls(store.status(e)) }}">{{ store.status(e) }}</span></td>
            </tr>
          } @empty {
            <tr><td colspan="8" class="empty">No hay inscripciones que coincidan.</td></tr>
          }
        </tbody>
      </table>
    </div>
    @if (editing(); as e) {
      <enrollment-form [enrollment]="e" (closed)="editing.set(null)" (saved)="onSaved($event)" />
    }
  `,
})
export class Enrollments {
  protected store = inject(Store);
  private confirm = inject(Confirm);
  protected readonly money = money;
  protected readonly show = showDate;
  protected readonly cls = statusClass;
  protected readonly pay = payment;
  protected readonly names = this.store.fullName;

  protected query = signal('');
  protected selectedId = signal(0);
  protected editing = signal<Enrollment | null>(null);

  protected rows = computed(() => {
    const q = this.query();
    return this.store.enrollments()
      .filter(e => this.store.matches(e.studentId, q))
      .sort((a, b) => b.start.localeCompare(a.start) || b.id - a.id)
      .slice(0, 500);
  });

  open(id: number) {
    const found = this.store.enrollments().find(e => e.id === id);
    this.editing.set(found ?? {
      id: 0, studentId: 0, packageId: 0, packageName: '', classes: 0, course: '', level: '', schedule: '',
      days: '', start: '', end: '', price: 0, discount: 0, discountReason: '', total: 0, cash: 0, qr: 0, card: '',
    });
  }

  onSaved(e: Enrollment) {
    this.editing.set(null);
    this.selectedId.set(e.id);
  }

  async remove() {
    const e = this.store.enrollments().find(x => x.id === this.selectedId());
    if (!e || !(await this.confirm.ask('Eliminar inscripción', `¿Eliminar la inscripción de la tarjeta N° ${e.card} (${this.names().get(e.studentId)})? También se borran sus asistencias y novedades.`, 'Eliminar', true))) return;
    this.store.deleteEnrollment(e.id);
    this.selectedId.set(0);
  }
}
