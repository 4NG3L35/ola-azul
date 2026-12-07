import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Holiday, Package } from '../models';
import { Store, closureKinds } from '../store';
import { money, showDate, today } from '../dates';
import { Icon } from '../icon';
import { Confirm } from '../confirm';

const weekday = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

@Component({
  selector: 'page-settings',
  imports: [FormsModule, Icon],
  template: `
    <div class="head">
      <div>
        <h2>Configuración</h2>
        <p>{{ tab() === 0 ? 'Precio y clases de cada paquete. Un paquete inactivo ya no aparece al inscribir.' : 'Días que la escuela no atiende: las tarjetas no cuentan esos días y terminan más tarde.' }}</p>
      </div>
    </div>
    <div class="toolbar">
      <nav class="tabs">
        <button [class.on]="tab() === 0" (click)="tab.set(0)">Paquetes</button>
        <button [class.on]="tab() === 1" (click)="tab.set(1)">Feriados y cierres</button>
        <i class="tab-ink" [style.transform]="'translateX(' + tab() * 100 + '%)'"></i>
      </nav>
      <span class="grow"></span>
      @if (tab() === 0) {
        <button (click)="editPkg({ id: 0, name: '', classes: 0, price: 0, daysPerWeek: 3, defaultDays: '', active: 1 })"><app-icon name="plus" /> Paquete</button>
      } @else {
        <label class="year">Año
          <select [ngModel]="year()" (ngModelChange)="year.set(+$event)">
            @for (y of years; track y) { <option [ngValue]="y">{{ y }}</option> }
          </select>
        </label>
        <button (click)="newClosure()"><app-icon name="plus" /> Día cerrado</button>
      }
    </div>

    @if (tab() === 0) {
      <div class="card table-wrap tall" animate.enter="rise-in">
        <table>
          <thead><tr><th>Paquete</th><th class="num">Clases</th><th class="num">Precio</th><th class="num">Días por semana</th><th>Estado</th><th></th></tr></thead>
          <tbody>
            @for (p of store.packages(); track p.id) {
              <tr class="pick" [class.muted-row]="!p.active" (click)="editPkg(p)">
                <td><b>{{ p.name }}</b></td><td class="num">{{ p.classes }}</td><td class="num">{{ money(p.price) }}</td>
                <td class="num">{{ p.daysPerWeek }}</td>
                <td><span class="badge {{ p.active ? 'activo' : 'vencido' }}">{{ p.active ? 'Activo' : 'Inactivo' }}</span></td>
                <td class="num"><app-icon name="pencil" /></td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    } @else {
      <div class="card table-wrap tall" animate.enter="rise-in">
        <table>
          <thead><tr><th>Fecha</th><th>Tipo</th><th>Motivo</th><th></th></tr></thead>
          <tbody>
            @for (h of holidays(); track h.date) {
              <tr animate.enter="row-in" [class.muted-row]="h.date < now">
                <td>{{ day(h.date) }} {{ show(h.date) }}</td>
                <td><span class="badge {{ h.kind === 'Feriado' ? 'congelada' : 'no-volvio' }}">{{ h.kind }}</span></td>
                <td>{{ h.name }}</td>
                <td class="num"><button class="icon-btn danger" title="Quitar" (click)="removeClosure(h)"><app-icon name="trash" [size]="16" /></button></td>
              </tr>
            } @empty {
              <tr><td colspan="4" class="empty">No hay días cerrados en {{ year() }}.</td></tr>
            }
          </tbody>
        </table>
      </div>
    }

    @if (pkg(); as p) {
      <div class="overlay" (click)="pkg.set(null)">
        <form class="modal small" (click)="$event.stopPropagation()" (ngSubmit)="savePkg(p)" (input)="error.set('')">
          <h3>{{ p.id ? 'Editar paquete' : 'Nuevo paquete' }}</h3>
          <p class="hint">Los cambios valen para las inscripciones nuevas; las ya hechas guardan su precio.</p>
          <div class="grid">
            <label class="span6">Nombre * <input name="name" [(ngModel)]="p.name" /></label>
            <label class="span2">Clases * <input type="number" min="1" name="classes" [(ngModel)]="p.classes" /></label>
            <label class="span2">Precio (Bs) * <input type="number" min="1" name="price" [(ngModel)]="p.price" /></label>
            <label class="span2">Días por semana *
              <select name="dpw" [(ngModel)]="p.daysPerWeek">
                @for (d of [1, 2, 3, 4, 5, 6]; track d) { <option [ngValue]="d">{{ d }}</option> }
              </select>
            </label>
            <div class="span6 field">Estado
              <div class="chips">
                <button type="button" class="chip" [class.on]="p.active" (click)="p.active = 1">Activo</button>
                <button type="button" class="chip" [class.on]="!p.active" (click)="p.active = 0">Inactivo</button>
              </div>
            </div>
          </div>
          @if (error()) { <div class="error" animate.enter="shake">{{ error() }}</div> }
          <div class="actions">
            <button type="button" class="secondary" (click)="pkg.set(null)">Cancelar</button>
            <button type="submit"><app-icon name="check" /> Guardar</button>
          </div>
        </form>
      </div>
    }

    @if (closure(); as c) {
      <div class="overlay" (click)="closure.set(null)">
        <form class="modal small" (click)="$event.stopPropagation()" (ngSubmit)="saveClosure(c)" (input)="error.set('')">
          <h3>Agregar día cerrado</h3>
          <p class="hint">Ese día no se cuenta como clase en ninguna tarjeta.</p>
          <div class="grid">
            <div class="span6 field">Tipo *
              <div class="chips">
                @for (k of kinds; track k) {
                  <button type="button" class="chip" [class.on]="c.kind === k" (click)="c.kind = k">{{ k }}</button>
                }
              </div>
            </div>
            <label class="span3">Fecha * <input type="date" name="date" [ngModel]="c.date" (ngModelChange)="c.date = $event; affects.set(store.closureAffects($event))" /></label>
            <label class="span6">Motivo * <input name="name" [(ngModel)]="c.name" [placeholder]="cue(c.kind)" /></label>
          </div>
          <p class="effect">
            {{ affects() ? affects() + ' tarjetas activas tenían clase ese día: terminarán una clase más tarde.' : 'Ninguna tarjeta activa tenía clase ese día.' }}
          </p>
          @if (error()) { <div class="error" animate.enter="shake">{{ error() }}</div> }
          <div class="actions">
            <button type="button" class="secondary" (click)="closure.set(null)">Cancelar</button>
            <button type="submit"><app-icon name="check" /> Guardar</button>
          </div>
        </form>
      </div>
    }

    @if (notice()) {
      <div class="toast" animate.enter="rise-in" animate.leave="fade-out" (click)="notice.set('')">
        <app-icon name="checkCircle" /> {{ notice() }}
      </div>
    }
  `,
})
export class Settings {
  protected store = inject(Store);
  private confirm = inject(Confirm);
  protected readonly money = money;
  protected readonly show = showDate;
  protected readonly kinds = closureKinds;
  protected readonly now = today();
  protected readonly years = Array.from({ length: new Date().getFullYear() + 3 - 2021 }, (_, i) => 2021 + i);

  protected tab = signal(0);
  protected year = signal(new Date().getFullYear());
  protected pkg = signal<Package | null>(null);
  protected closure = signal<Holiday | null>(null);
  protected affects = signal(0);
  protected error = signal('');
  protected notice = signal('');
  private timer = 0;

  protected holidays = computed(() => this.store.holidayList().filter(h => h.date.startsWith(String(this.year()))));

  day(d: string) {
    return weekday[new Date(d + 'T00:00').getDay()];
  }

  cue(kind: string) {
    return kind === 'Feriado' ? 'Ej.: feriado por elecciones' : kind === 'Mantenimiento' ? 'Ej.: limpieza de la piscina' : 'Ej.: falta de agua';
  }

  editPkg(p: Package) {
    this.error.set('');
    this.pkg.set({ ...p });
  }

  savePkg(p: Package) {
    try {
      this.store.savePackage({ ...p, classes: Number(p.classes), price: Number(p.price), daysPerWeek: Number(p.daysPerWeek) });
      this.pkg.set(null);
      this.toast(`Paquete "${p.name.trim()}" guardado.`);
    } catch (err) {
      this.error.set((err as Error).message);
    }
  }

  newClosure() {
    const date = today();
    this.error.set('');
    this.affects.set(this.store.closureAffects(date));
    this.closure.set({ date, name: '', kind: 'Mantenimiento' });
  }

  saveClosure(c: Holiday) {
    try {
      const n = this.store.addHoliday(c.date, c.name, c.kind);
      this.closure.set(null);
      this.year.set(Number(c.date.slice(0, 4)));
      this.toast(n ? `Listo. Se corrió la fecha final de ${n} tarjetas una clase más tarde.` : 'Día cerrado agregado.');
    } catch (err) {
      this.error.set((err as Error).message);
    }
  }

  async removeClosure(h: Holiday) {
    if (!(await this.confirm.ask('Quitar día cerrado', `¿Quitar el ${showDate(h.date)} (${h.name})? Ese día la escuela atenderá normalmente y las tarjetas que tenían clase ese día terminan una clase antes.`, 'Quitar', true))) return;
    const n = this.store.deleteHoliday(h.date);
    this.toast(n ? `Listo. ${n} tarjetas terminan una clase antes.` : 'Día cerrado quitado.');
  }

  private toast(text: string) {
    this.notice.set(text);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.notice.set(''), 3500) as unknown as number;
  }
}
