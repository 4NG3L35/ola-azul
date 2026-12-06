import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Store } from '../store';
import { addDays, iso, money, showDate, today } from '../dates';
import { payment } from './enrollments';

@Component({
  selector: 'page-home',
  imports: [RouterLink],
  template: `
    <div class="head">
      <div>
        <h2>Bienvenido</h2>
        <p>Resumen del día de la escuela de natación.</p>
      </div>
      <div class="toolbar" style="margin: 0">
        <a routerLink="/alumnos"><button class="secondary">Buscar alumno</button></a>
        <a routerLink="/inscripciones"><button>+ Nueva inscripción</button></a>
      </div>
    </div>

    <div class="kpis">
      <div class="card kpi"><small>Alumnos registrados</small><b>{{ store.students().length }}</b><span>en todos los años</span></div>
      <div class="card kpi"><small>Nadadores activos</small><b>{{ active() }}</b><span>con paquete vigente hoy</span></div>
      <div class="card kpi"><small>Inscripciones del mes</small><b>{{ monthEnrollments().length }}</b><span>desde el 01 de este mes</span></div>
      <div class="card kpi"><small>Ingresos del mes</small><b>{{ money(monthIncome()) }}</b><span>efectivo + QR</span></div>
    </div>

    <div class="two">
      <div>
        <div class="section-title">Clases de hoy por horario</div>
        <div class="card table-wrap">
          <table>
            <thead><tr><th>Horario</th><th class="num">Nadadores</th></tr></thead>
            <tbody>
              @for (h of todayClasses(); track h[0]) {
                <tr><td>{{ h[0] }}</td><td class="num">{{ h[1] }}</td></tr>
              } @empty {
                <tr><td colspan="2" class="empty">{{ holiday() ? 'Hoy es feriado (' + holiday() + '): la escuela está cerrada.' : 'No hay clases hoy.' }}</td></tr>
              }
            </tbody>
          </table>
        </div>
      </div>
      <div>
        <div class="section-title">Últimas inscripciones</div>
        <div class="card table-wrap">
          <table>
            <thead><tr><th>Tarjeta</th><th>Alumno</th><th>Inicio</th><th class="num">Total</th><th>Pago</th></tr></thead>
            <tbody>
              @for (e of recent(); track e.id) {
                <tr><td>{{ e.card }}</td><td>{{ names().get(e.studentId) }}</td><td>{{ show(e.start) }}</td>
                  <td class="num">{{ money(e.total) }}</td><td>{{ pay(e.cash, e.qr) }}</td></tr>
              }
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <div class="section-title">Próximos feriados (la escuela cierra)</div>
    <div class="card pad">
      @for (h of nextHolidays(); track h[0]) {
        <span class="badge warn" style="margin: 3px">{{ show(h[0]) }} · {{ h[1] }}</span>
      }
    </div>
  `,
})
export class Home {
  protected store = inject(Store);
  protected readonly money = money;
  protected readonly show = showDate;
  protected readonly pay = payment;
  protected readonly names = this.store.fullName;

  private month = today().slice(0, 7);
  protected active = computed(() => [...this.store.lastByStudent().values()].filter(e => this.store.status(e) === 'Activo').length);
  protected monthEnrollments = computed(() => this.store.enrollments().filter(e => e.start.startsWith(this.month)));
  protected monthIncome = computed(() => this.monthEnrollments().reduce((s, e) => s + e.cash + e.qr, 0));
  protected recent = computed(() => [...this.store.enrollments()].sort((a, b) => b.id - a.id).slice(0, 8));
  protected holiday = computed(() => this.store.holidays.get(today()) ?? '');

  protected todayClasses = computed(() => {
    if (this.holiday()) return [];
    const t = today(), dow = String(new Date().getDay());
    const count = new Map<string, number>();
    for (const e of this.store.enrollments()) {
      if (e.start <= t && e.end >= t && e.days.includes(dow) && !this.store.frozenBy().has(e.id)) count.set(e.schedule, (count.get(e.schedule) ?? 0) + 1);
    }
    return [...count].sort((a, b) => a[0].localeCompare(b[0]));
  });

  protected nextHolidays = computed(() => {
    const out: [string, string][] = [];
    for (let i = 0; i < 400 && out.length < 6; i++) {
      const d = iso(addDays(new Date(), i));
      const h = this.store.holidays.get(d);
      if (h) out.push([d, h]);
    }
    return out;
  });
}
