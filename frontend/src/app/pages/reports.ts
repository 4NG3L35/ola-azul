import { Component, computed, inject } from '@angular/core';
import { Store, schedules } from '../store';
import { money, months, status } from '../dates';

@Component({
  selector: 'page-reports',
  template: `
    <div class="head">
      <div>
        <h2>Reportes</h2>
        <p>Ingresos, nadadores activos y registro de cambios.</p>
      </div>
      <button class="secondary" (click)="exportCsv()">Exportar a Excel (CSV)</button>
    </div>

    <div class="kpis">
      <div class="card kpi"><small>Ingresos de {{ cur().label }}</small><b>{{ money(cur().total) }}</b>
        <span [style.color]="diff() >= 0 ? 'var(--green)' : 'var(--red)'">{{ diff() >= 0 ? '▲' : '▼' }} {{ money(abs(diff())) }} frente a {{ prev().label }}</span></div>
      <div class="card kpi"><small>Efectivo</small><b>{{ money(cur().cash) }}</b><span>{{ pct(cur().cash, cur().total) }}% del mes</span></div>
      <div class="card kpi"><small>QR</small><b>{{ money(cur().qr) }}</b><span>{{ pct(cur().qr, cur().total) }}% del mes</span></div>
      <div class="card kpi"><small>Descuentos</small><b>{{ money(cur().discount) }}</b><span>{{ cur().discounted }} inscripciones con descuento</span></div>
    </div>

    <div class="two">
      <div>
        <div class="section-title">
          Ingresos de los últimos 6 meses
          <span class="legend"><span><i style="background: var(--navy)"></i>Efectivo</span><span><i style="background: var(--accent)"></i>QR</span></span>
        </div>
        <div class="card pad">
          <div class="bars">
            @for (m of last6(); track m.key) {
              <div class="bar">
                <b>{{ money(m.total) }}</b>
                <div class="stack" [style.height.%]="(m.total / top()) * 80">
                  <div class="cash" [style.flex]="m.cash"></div>
                  <div class="qr" [style.flex]="m.qr"></div>
                </div>
                {{ m.label }}
              </div>
            }
          </div>
        </div>
      </div>
      <div>
        <div class="section-title">Nadadores activos por horario</div>
        <div class="card pad">
          @for (h of bySchedule(); track h.schedule) {
            <div class="hbar"><span>{{ h.schedule }}</span><div [style.width.%]="(h.count / topSchedule()) * 100"></div><b>{{ h.count }}</b></div>
          }
        </div>
      </div>
    </div>

    <div class="section-title">Registro de cambios</div>
    <div class="card table-wrap">
      <table>
        <thead><tr><th>Fecha y hora</th><th>Acción</th><th>Qué</th><th>Detalle</th></tr></thead>
        <tbody>
          @for (a of store.audit(); track $index) {
            <tr><td>{{ a.at }}</td><td>{{ a.action }}</td><td>{{ a.entity }}</td><td>{{ a.detail }}</td></tr>
          } @empty {
            <tr><td colspan="4" class="empty">Todavía no hay cambios. Cada alta, edición o eliminación queda registrada aquí.</td></tr>
          }
        </tbody>
      </table>
    </div>
  `,
})
export class Reports {
  protected store = inject(Store);
  protected readonly money = money;
  protected readonly abs = Math.abs;

  private byMonth = computed(() => {
    const out = new Map<string, { cash: number; qr: number; discount: number; discounted: number }>();
    for (const e of this.store.enrollments()) {
      const k = e.start.slice(0, 7);
      const m = out.get(k) ?? { cash: 0, qr: 0, discount: 0, discounted: 0 };
      m.cash += e.cash;
      m.qr += e.qr;
      m.discount += e.discount;
      if (e.discount) m.discounted++;
      out.set(k, m);
    }
    return out;
  });

  private month(offset: number) {
    const d = new Date();
    const t = new Date(d.getFullYear(), d.getMonth() - offset, 1);
    const key = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}`;
    const m = this.byMonth().get(key) ?? { cash: 0, qr: 0, discount: 0, discounted: 0 };
    return { key, label: `${months[t.getMonth()]} ${t.getFullYear()}`, ...m, total: m.cash + m.qr };
  }

  protected cur = computed(() => this.month(0));
  protected prev = computed(() => this.month(1));
  protected diff = computed(() => this.cur().total - this.prev().total);
  protected last6 = computed(() => [5, 4, 3, 2, 1, 0].map(i => this.month(i)));
  protected top = computed(() => Math.max(1, ...this.last6().map(m => m.total)));

  protected bySchedule = computed(() => {
    const active = this.store.enrollments().filter(e => status(e.end) === 'Activo');
    return schedules.map(s => ({ schedule: s, count: active.filter(e => e.schedule === s).length }));
  });
  protected topSchedule = computed(() => Math.max(1, ...this.bySchedule().map(h => h.count)));

  pct(n: number, total: number) {
    return total ? Math.round((n / total) * 100) : 0;
  }

  exportCsv() {
    const names = this.store.fullName();
    const head = ['Tarjeta', 'Alumno', 'Paquete', 'Horario', 'Inicio', 'Final', 'Precio', 'Descuento', 'Motivo', 'Total', 'Efectivo', 'QR'];
    const rows = this.store.enrollments().map(e => [e.card, names.get(e.studentId) ?? '', e.packageName, e.schedule, e.start, e.end,
      e.price, e.discount, e.discountReason, e.total, e.cash, e.qr]);
    const csv = [head, ...rows].map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(';')).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
    a.download = 'inscripciones.csv';
    a.click();
    URL.revokeObjectURL(a.href);
  }
}
