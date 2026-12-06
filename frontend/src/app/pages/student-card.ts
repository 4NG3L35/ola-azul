import { Component, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Enrollment } from '../models';
import { Novelty, Store, absenceReasons } from '../store';
import { Confirm } from '../confirm';
import { Icon } from '../icon';
import { addDays, ageOf, daysText, iso, money, showDate, statusClass, today } from '../dates';
import { EnrollmentForm } from './enrollment-form';

type Dialog = { kind: 'freeze' | 'move'; from: string; to: string; reason: string; note: string; error: string };

@Component({
  selector: 'student-card',
  imports: [FormsModule, Icon, EnrollmentForm],
  template: `
    <div class="drawer-back" (click)="closed.emit()" animate.enter="fade-in" animate.leave="fade-out"></div>
    <aside class="drawer" animate.enter="slide-in" animate.leave="slide-out">
      @if (student(); as s) {
        <header class="drawer-head">
          <div class="avatar">{{ s.firstNames[0] }}{{ s.lastNames[0] }}</div>
          <div class="grow">
            <h3>{{ s.lastNames }} {{ s.firstNames }}</h3>
            <p>{{ info() }}</p>
          </div>
          <button class="icon-btn" title="Editar datos" (click)="edit.emit()"><app-icon name="pencil" /></button>
          <button class="icon-btn danger" title="Eliminar alumno" (click)="removeStudent()"><app-icon name="trash" /></button>
          <button class="icon-btn" title="Cerrar" (click)="closed.emit()"><app-icon name="x" /></button>
        </header>

        @if (error()) { <div class="error" animate.enter="rise-in">{{ error() }}</div> }

        @if (cur(); as e) {
          @let st = store.status(e);
          <section class="ticket" [class]="'ticket ' + cls(st)">
            <div class="ticket-top">
              <div>
                <small>Tarjeta</small>
                <b>N° {{ e.card }}</b>
              </div>
              <span class="badge {{ cls(st) }}">{{ st }}</span>
            </div>
            <p class="ticket-line">{{ e.packageName }} · {{ e.schedule }} · {{ days(e.days) }} · {{ level(e.level) }}</p>
            <p class="ticket-sub">Del {{ show(e.start) }} al {{ show(e.end) }} · {{ money(e.total) }}
              @if (frozen(); as f) { · vuelve el {{ show(f.ret) }} }
            </p>
            <div class="ticket-progress">
              <span>Clase <b>{{ store.used(e) }}</b> de {{ e.classes }}</span>
              <span>le quedan {{ store.remaining(e) }}</span>
            </div>
            <div class="progress big"><i [style.width.%]="(store.used(e) / e.classes) * 100"></i></div>
          </section>

          <div class="ticket-actions">
            <button (click)="enrolling.set(store.renewal(e))"><app-icon name="renew" /> Renovar</button>
            <button class="secondary" [disabled]="st !== 'Activo'" (click)="open('move')"><app-icon name="move" /> Reprogramar</button>
            @if (frozen()) {
              <button class="secondary" (click)="reactivate(e)"><app-icon name="play" /> Reactivar</button>
            } @else {
              <button class="secondary" [disabled]="st === 'Vencido'" (click)="open('freeze')"><app-icon name="pause" /> Congelar</button>
            }
            <span class="grow"></span>
            <button class="icon-btn" title="Editar inscripción" (click)="enrolling.set(e)"><app-icon name="pencil" /></button>
            <button class="icon-btn danger" title="Eliminar inscripción" (click)="removeEnrollment(e)"><app-icon name="trash" /></button>
          </div>
        } @else {
          <section class="ticket empty-ticket">
            <app-icon name="card" [size]="34" />
            <p>Todavía no tiene inscripciones.</p>
            <button (click)="enrolling.set(blank())"><app-icon name="plus" /> Inscribir</button>
          </section>
        }

        <nav class="tabs">
          <button [class.on]="tab() === 0" (click)="tab.set(0)">Historial ({{ history().length }})</button>
          <button [class.on]="tab() === 1" (click)="tab.set(1)">Novedades ({{ news().length }})</button>
          <i class="tab-ink" [style.transform]="'translateX(' + tab() * 100 + '%)'"></i>
        </nav>

        @if (tab() === 0) {
          <div class="card table-wrap drawer-table" animate.enter="rise-in">
            <table>
              <thead><tr><th>Tarjeta</th><th>Paquete</th><th>Horario</th><th>Inicio</th><th>Final</th><th>Clases</th><th class="num">Total</th><th>Estado</th></tr></thead>
              <tbody>
                @for (h of history(); track h.id) {
                  @let hs = store.status(h);
                  <tr class="pick" [class.sel]="h.id === cur()?.id" (click)="curId.set(h.id)">
                    <td>{{ h.card }}</td><td>{{ h.packageName }}</td><td>{{ h.schedule }}</td>
                    <td>{{ show(h.start) }}</td><td>{{ show(h.end) }}</td><td>{{ store.used(h) }} de {{ h.classes }}</td>
                    <td class="num">{{ money(h.total) }}</td><td><span class="badge {{ cls(hs) }}">{{ hs }}</span></td>
                  </tr>
                } @empty {
                  <tr><td colspan="8" class="empty">Sin inscripciones.</td></tr>
                }
              </tbody>
            </table>
          </div>
        } @else {
          <div class="news" animate.enter="rise-in">
            @for (n of news(); track n.key) {
              <article class="news-item" animate.enter="row-in">
                <span class="news-icon" [class.freeze]="n.kind === 'Congelamiento'">
                  <app-icon [name]="n.kind === 'Congelamiento' ? 'pause' : 'move'" />
                </span>
                <div class="grow">
                  <b>{{ n.kind }} <small>· N° {{ n.card }}</small></b>
                  <span>{{ n.detail }}</span>
                  @if (n.note) { <em>Respaldo: {{ n.note }}</em> }
                </div>
                <span class="badge {{ newsClass(n.state) }}">{{ n.state }}</span>
                <button class="icon-btn danger" title="Eliminar" (click)="removeNovelty(n)"><app-icon name="trash" /></button>
              </article>
            } @empty {
              <p class="empty">Sin congelamientos ni reprogramaciones.</p>
            }
          </div>
        }
      }
    </aside>

    @if (dialog(); as d) {
      <div class="overlay" (click)="dialog.set(null)" animate.enter="fade-in" animate.leave="fade-out">
        <form class="modal small" (click)="$event.stopPropagation()" (ngSubmit)="saveDialog(d)" (input)="d.error = ''" animate.enter="pop-in" animate.leave="pop-out">
          <h3>{{ d.kind === 'freeze' ? 'Congelar tarjeta' : 'Reprogramar clase' }}</h3>
          <p class="hint">{{ student()?.lastNames }} {{ student()?.firstNames }} · N° {{ cur()?.card }}</p>
          <div class="grid">
            <label class="span3">{{ d.kind === 'freeze' ? 'Desde *' : 'Faltó el *' }} <input type="date" name="from" [(ngModel)]="d.from" /></label>
            <label class="span3">{{ d.kind === 'freeze' ? 'Vuelve el *' : 'Repone el *' }} <input type="date" name="to" [(ngModel)]="d.to" /></label>
            <div class="field span6">Motivo *
              <div class="chips">
                @for (r of reasons; track r) {
                  <button type="button" class="chip" [class.on]="d.reason === r" (click)="d.reason = r; d.error = ''">{{ r }}</button>
                }
              </div>
            </div>
            <label class="span6">Respaldo <input name="note" [(ngModel)]="d.note" [placeholder]="d.kind === 'freeze' ? 'Ej.: certificado médico' : 'Ej.: foto de la receta'" /></label>
          </div>
          @if (d.error) { <div class="error" animate.enter="shake">{{ d.error }}</div> }
          <div class="actions">
            <button type="button" class="secondary" (click)="dialog.set(null)">Cancelar</button>
            <button type="submit"><app-icon [name]="d.kind === 'freeze' ? 'pause' : 'check'" /> {{ d.kind === 'freeze' ? 'Congelar' : 'Guardar' }}</button>
          </div>
        </form>
      </div>
    }

    @if (enrolling(); as e) {
      <enrollment-form [enrollment]="e" (closed)="enrolling.set(null)" (saved)="saved($event)" />
    }
  `,
})
export class StudentCard {
  protected store = inject(Store);
  private confirm = inject(Confirm);
  readonly studentId = input.required<number>();
  readonly closed = output<void>();
  readonly edit = output<void>();

  protected readonly reasons = absenceReasons;
  protected readonly show = showDate;
  protected readonly money = money;
  protected readonly days = daysText;
  protected readonly cls = statusClass;

  protected tab = signal(0);
  protected curId = signal(0);
  protected error = signal('');
  protected dialog = signal<Dialog | null>(null);
  protected enrolling = signal<Enrollment | null>(null);

  protected student = computed(() => this.store.students().find(s => s.id === this.studentId()));
  protected history = computed(() => (this.store.enrollments(), this.store.history(this.studentId())));
  protected cur = computed<Enrollment | undefined>(() => this.history().find(e => e.id === this.curId()) ?? this.history()[0]);
  protected frozen = computed(() => (this.cur() ? this.store.frozenBy().get(this.cur()!.id) : undefined));
  protected news = computed(() => (this.store.freezes(), this.store.reschedules(), this.store.attendance(), this.store.novelties(this.studentId())));

  protected info = computed(() => {
    const s = this.student();
    if (!s) return '';
    const age = ageOf(s.birthDate);
    return [s.ci && `CI ${s.ci}`, age && `${age} años`, s.phone && `Tel. ${s.phone}`,
      s.guardianName && `Tutor: ${s.guardianName} ${s.guardianPhone}`.trim()].filter(Boolean).join(' · ');
  });

  level(l: string) {
    return ({ BASICO: 'Básico', MEDIO: 'Medio', AVANZADO: 'Avanzado' } as Record<string, string>)[l] ?? l;
  }

  newsClass(state: string) {
    return state === 'Repuesta' || state.startsWith('Volvió') ? 'activo' : state === 'Pendiente' || state === 'Congelada' ? 'congelada' : 'vencido';
  }

  blank(): Enrollment {
    return {
      id: 0, studentId: this.studentId(), packageId: 0, packageName: '', classes: 0, course: '', level: '', schedule: '',
      days: '', start: '', end: '', price: 0, discount: 0, discountReason: '', total: 0, cash: 0, qr: 0, card: '',
    };
  }

  open(kind: 'freeze' | 'move') {
    const t = new Date();
    this.dialog.set({ kind, from: today(), to: iso(kind === 'freeze' ? new Date(t.getFullYear(), t.getMonth() + 1, t.getDate()) : addDays(t, 1)),
      reason: kind === 'freeze' ? absenceReasons[0] : '', note: '', error: '' });
  }

  async saveDialog(d: Dialog) {
    const e = this.cur();
    if (!e) return;
    try {
      if (d.kind === 'freeze') {
        this.store.freeze(e, d.from, d.to, d.reason, d.note);
      } else {
        const n = this.store.reschedules().filter(r => r.enrollmentId === e.id).length;
        if (n >= 2 && !(await this.confirm.ask('Reprogramar otra clase', `Ya tiene ${n} clases reprogramadas (lo normal es hasta 2). ¿Reprogramar otra?`, 'Reprogramar'))) return;
        this.store.addReschedule(e, d.from, d.to, d.reason, d.note);
        this.tab.set(1);
      }
      this.dialog.set(null);
    } catch (err) {
      d.error = (err as Error).message;
      this.dialog.set({ ...d });
    }
  }

  async reactivate(e: Enrollment) {
    if (!(await this.confirm.ask('Reactivar tarjeta', `Le quedan ${this.store.remaining(e)} clases. Nuevo vencimiento: ${showDate(this.store.reactivatedEnd(e))}.`, 'Reactivar desde hoy'))) return;
    try {
      this.store.reactivate(e);
    } catch (err) {
      this.error.set((err as Error).message);
    }
  }

  async removeEnrollment(e: Enrollment) {
    if (!(await this.confirm.ask('Eliminar inscripción', `¿Eliminar la inscripción de la tarjeta N° ${e.card}? También se borran sus asistencias y novedades.`, 'Eliminar', true))) return;
    this.store.deleteEnrollment(e.id);
    this.curId.set(0);
  }

  async removeNovelty(n: Novelty) {
    if (!(await this.confirm.ask(`Eliminar ${n.kind.toLowerCase()}`, `¿Eliminar ${n.kind === 'Congelamiento' ? 'el congelamiento' : 'la reprogramación'} de la tarjeta N° ${n.card}?`, 'Eliminar', true))) return;
    n.remove();
  }

  async removeStudent() {
    const s = this.student();
    if (!s) return;
    if (this.history().length) {
      this.error.set(`No se puede eliminar: tiene ${this.history().length} inscripciones.`);
      return;
    }
    if (!(await this.confirm.ask('Eliminar alumno', `¿Eliminar a ${s.lastNames} ${s.firstNames}?`, 'Eliminar', true))) return;
    this.store.deleteStudent(s.id);
    this.closed.emit();
  }

  saved(e: Enrollment) {
    this.enrolling.set(null);
    this.curId.set(e.id);
    this.tab.set(0);
  }
}
