import { Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Store } from '../store';
import { Icon } from '../icon';
import { showDate, today } from '../dates';

interface Result {
  kind: 'idle' | 'ok' | 'error' | 'undone';
  title: string;
  detail: string;
  note?: string;
  ratio?: number;
  id?: number;
  n: number;
}

@Component({
  selector: 'page-attendance',
  imports: [FormsModule, Icon],
  template: `
    <div class="head">
      <div>
        <h2>Asistencia</h2>
        <p>Escriba el N° de la tarjeta y presione Enter.</p>
      </div>
      <label class="date-pick">
        <app-icon name="calendar" />
        <input type="date" [max]="max" [ngModel]="date()" (ngModelChange)="setDate($event)" />
      </label>
    </div>

    <form class="mark card" (submit)="$event.preventDefault(); mark()">
      <div class="mark-input">
        <app-icon name="card" [size]="26" />
        <input #cardInput name="card" [(ngModel)]="card" inputmode="numeric" autocomplete="off" placeholder="N° de tarjeta" maxlength="8" />
      </div>
      <button class="big" [disabled]="!card.trim()"><app-icon name="check" [size]="22" /> Marcar</button>
    </form>

    @let r = result();
    <div class="result card {{ r.kind }}">
      @for (k of [r.n]; track k) {
        <div class="result-body" [animate.enter]="r.kind === 'error' ? 'shake' : r.kind === 'ok' ? 'pop-in' : 'rise-in'">
          <span class="result-icon">
            <app-icon [name]="r.kind === 'ok' ? 'checkCircle' : r.kind === 'error' ? 'alert' : r.kind === 'undone' ? 'undo' : 'card'" [size]="34" />
          </span>
          <div class="result-text">
            <b>{{ r.title }}</b>
            <span>{{ r.detail }}</span>
            @if (r.note) { <em>{{ r.note }}</em> }
            @if (r.ratio !== undefined) {
              <div class="progress"><i [style.width.%]="r.ratio * 100"></i></div>
            }
          </div>
          @if (r.kind === 'ok') {
            <button class="danger" (click)="undo()"><app-icon name="undo" /> Deshacer</button>
          }
        </div>
      }
    </div>

    <div class="section-title">
      <span>Asistencias {{ date() === max ? 'de hoy' : 'del ' + show(date()) }}: {{ rows().length }}</span>
    </div>
    <div class="card table-wrap">
      <table>
        <thead><tr><th>Hora</th><th>Tarjeta</th><th>Alumno</th><th>Paquete</th><th>Clase</th></tr></thead>
        <tbody>
          @for (a of rows(); track a.id) {
            <tr animate.enter="row-in">
              <td>{{ a.at }}</td><td>{{ a.card }}</td><td>{{ a.name }}</td><td>{{ a.packageName }}</td>
              <td><span class="count">{{ a.number }} de {{ a.classes }}</span></td>
            </tr>
          } @empty {
            <tr><td colspan="5" class="empty">Todavía no hay asistencias marcadas este día.</td></tr>
          }
        </tbody>
      </table>
    </div>
  `,
})
export class Attendance {
  private store = inject(Store);
  private input = viewChild<ElementRef<HTMLInputElement>>('cardInput');
  protected readonly max = today();
  protected readonly show = showDate;
  protected card = '';
  protected date = signal(today());
  protected result = signal<Result>({ kind: 'idle', title: 'Listo para marcar', detail: 'La asistencia se descuenta de las clases del paquete.', n: 0 });
  protected rows = computed(() => (this.store.attendance(), this.store.attendanceOn(this.date())));

  constructor() {
    setTimeout(() => this.input()?.nativeElement.focus());
  }

  setDate(d: string) {
    this.date.set(d && d <= this.max ? d : this.max);
    this.focus();
  }

  mark() {
    const n = this.result().n + 1;
    try {
      const { e, used, id } = this.store.markAttendance(this.card, this.date());
      const left = e.classes - used;
      const note = left === 0 ? 'Última clase: recuérdele renovar.' : e.end === this.date() ? 'Su paquete vence hoy.' : '';
      this.result.set({
        kind: 'ok', title: this.store.fullName().get(e.studentId) ?? '', id, n, note, ratio: used / e.classes,
        detail: `N° ${e.card} · clase ${used} de ${e.classes} · le quedan ${left}`,
      });
    } catch (err) {
      this.result.set({ kind: 'error', title: 'No se marcó', detail: (err as Error).message, n });
    }
    this.card = '';
    this.focus();
  }

  undo() {
    const id = this.result().id;
    if (!id) return;
    this.store.undoAttendance(id);
    this.result.set({ kind: 'undone', title: 'Asistencia deshecha', detail: 'Se quitó la última asistencia.', n: this.result().n + 1 });
    this.focus();
  }

  private focus() {
    setTimeout(() => this.input()?.nativeElement.focus());
  }
}
