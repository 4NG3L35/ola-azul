import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Store } from '../store';
import { showDate, statusClass } from '../dates';

@Component({
  selector: 'page-cards',
  imports: [FormsModule],
  template: `
    <div class="head">
      <div>
        <h2>Control de tarjetas</h2>
        <p>Compara las tarjetas físicas entregadas con las registradas en el sistema.</p>
      </div>
    </div>
    <div class="toolbar">
      <label>Desde N° <input type="number" [ngModel]="from()" (ngModelChange)="from.set(+$event)" style="width: 130px" /></label>
      <label>Hasta N° <input type="number" [ngModel]="to()" (ngModelChange)="to.set(+$event)" style="width: 130px" /></label>
      <button class="secondary" (click)="all()">Todas</button>
      <button class="secondary" (click)="lastHundred()">Últimas 100</button>
    </div>
    <div class="kpis">
      <div class="card kpi"><small>Tarjetas en el rango</small><b>{{ size() }}</b><span>del N° {{ from() }} al {{ to() }}</span></div>
      <div class="card kpi"><small>Registradas</small><b>{{ registered().length }}</b><span>con alumno y paquete</span></div>
      <div class="card kpi"><small>Sin registrar</small><b [style.color]="missing().length ? 'var(--red)' : 'var(--green)'">{{ missing().length }}</b><span>entregadas sin inscripción</span></div>
      <div class="card kpi"><small>Activas hoy</small><b>{{ active() }}</b><span>todavía no vencen</span></div>
    </div>

    <div class="two" style="grid-template-columns: 1fr 2fr">
      <div>
        <div class="section-title">Tarjetas sin registrar</div>
        <div class="card pad">
          @if (size() > 5000) {
            <span class="error">El rango es demasiado grande (máximo 5000 tarjetas).</span>
          } @else {
            @for (n of missing(); track n) { <span class="badge Vencido" style="margin: 3px">N° {{ n }}</span> }
            @empty { <span class="ok">Todas las tarjetas del rango están registradas.</span> }
          }
        </div>
      </div>
      <div>
        <div class="section-title">Tarjetas registradas</div>
        <div class="card table-wrap">
          <table>
            <thead><tr><th>N°</th><th>Alumno</th><th>Paquete</th><th>Inicio</th><th>Vence</th><th>Estado</th></tr></thead>
            <tbody>
              @for (e of registered(); track e.id) {
                <tr>
                  <td>{{ e.card }}</td><td>{{ names().get(e.studentId) }}</td><td>{{ e.packageName }}</td>
                  <td>{{ show(e.start) }}</td><td>{{ show(e.end) }}</td>
                  <td><span class="badge {{ cls(store.status(e)) }}">{{ store.status(e) }}</span></td>
                </tr>
              } @empty {
                <tr><td colspan="6" class="empty">Ninguna tarjeta registrada en el rango.</td></tr>
              }
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `,
})
export class Cards {
  protected store = inject(Store);
  protected readonly show = showDate;
  protected readonly cls = statusClass;
  protected readonly names = this.store.fullName;

  private numbers = computed(() => this.store.enrollments().map(e => Number(e.card)).filter(n => n > 0));
  protected from = signal(0);
  protected to = signal(0);

  constructor() {
    effect(() => {
      if (this.numbers().length && untracked(this.to) === 0) untracked(() => this.all());
    });
  }

  all() {
    this.from.set(this.numbers().length ? Math.min(...this.numbers()) : 0);
    this.to.set(Math.max(0, ...this.numbers()));
  }

  lastHundred() {
    const max = Math.max(0, ...this.numbers());
    this.to.set(max);
    this.from.set(Math.max(1, max - 99));
  }

  protected size = computed(() => Math.max(0, this.to() - this.from() + 1));

  protected registered = computed(() => this.store.enrollments()
    .filter(e => +e.card >= this.from() && +e.card <= this.to())
    .sort((a, b) => +b.card - +a.card));

  protected missing = computed(() => {
    if (this.size() > 5000) return [];
    const have = new Set(this.numbers());
    const out: number[] = [];
    for (let n = this.from(); n <= this.to(); n++) if (!have.has(n)) out.push(n);
    return out;
  });

  protected active = computed(() => this.registered().filter(e => this.store.status(e) === 'Activo').length);
}
