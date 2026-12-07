import { Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ChatAnswer, Store } from '../store';
import { Icon } from '../icon';
import { Render } from '../json-render';
import { EnrollmentForm, newEnrollment } from './enrollment-form';
import { Enrollment } from '../models';

interface Message {
  from: 'me' | 'bot';
  text: string;
  answer?: ChatAnswer;
  open?: boolean;
  json?: boolean;
}

@Component({
  selector: 'page-assistant',
  imports: [FormsModule, Icon, Render, EnrollmentForm],
  template: `
    <div class="head">
      <div>
        <h2>Asistente IA</h2>
        <p>Pregunte en lenguaje natural. Responde con IA generativa (gemma3 en Ollama) usando los datos del sistema.</p>
      </div>
    </div>

    <div class="card chat">
      <div class="chat-log" #log>
        @for (m of messages(); track $index) {
          <div class="msg" [class.me]="m.from === 'me'" animate.enter="msg-in">
            @if (m.from === 'bot') { <span class="msg-avatar"><app-icon name="bot" /></span> }
            <div class="bubble">
              @if (m.answer?.spec; as spec) {
                <app-render [spec]="spec" (act)="run($event)" />
              } @else {
                <p>{{ m.text }}</p>
              }
              @if (m.answer; as a) {
                @if (!a.spec && a.rows.length) {
                  @if (a.rows.length === 1 && a.columns.length <= 4) {
                    <div class="stats">
                      @for (c of a.columns; track $index) {
                        <div class="stat"><small>{{ label(c) }}</small><b>{{ value(a.rows[0][$index]) }}</b></div>
                      }
                    </div>
                  } @else {
                    <div class="result-table">
                      <table>
                        <thead><tr>@for (c of a.columns; track $index) { <th>{{ label(c) }}</th> }</tr></thead>
                        <tbody>
                          @for (r of a.rows; track $index) {
                            <tr>@for (v of r; track $index) { <td>{{ value(v) }}</td> }</tr>
                          }
                        </tbody>
                      </table>
                    </div>
                    @if ((a.count ?? 0) > a.rows.length) { <small class="muted">Mostrando {{ a.rows.length }} de {{ a.count }} filas.</small> }
                  }
                }
                <div class="msg-meta">
                  @if (a.engine) { <span class="engine"><app-icon name="sparkles" [size]="13" /> {{ a.engine }}</span> }
                  @if (a.ui && a.ui !== 'texto') { <span class="engine ui" [class.alt]="a.ui === 'respaldo'" [title]="a.ui === 'ia' ? 'La IA eligió los componentes del catálogo' : 'Componentes elegidos por reglas fijas'">json-render · {{ a.ui === 'ia' ? 'IA' : 'respaldo' }}</span> }
                  @if (a.sql) {
                    <button class="link" (click)="m.open = !m.open"><app-icon name="code" [size]="14" /> {{ m.open ? 'Ocultar consulta' : 'Ver consulta SQL' }}</button>
                  }
                  @if (a.spec) {
                    <button class="link" (click)="m.json = !m.json"><app-icon name="code" [size]="14" /> {{ m.json ? 'Ocultar spec' : 'Ver spec JSON' }}</button>
                  }
                </div>
                @if (m.open && a.sql) { <pre class="sql" animate.enter="rise-in">{{ a.sql }}</pre> }
                @if (m.json && a.spec) { <pre class="sql" animate.enter="rise-in">{{ pretty(a.spec) }}</pre> }
              }
            </div>
          </div>
        }
        @if (busy()) {
          <div class="msg" animate.enter="msg-in">
            <span class="msg-avatar"><app-icon name="bot" /></span>
            <div class="bubble typing"><i></i><i></i><i></i></div>
          </div>
        }
      </div>

      <div class="chat-foot">
        <div class="chat-chips">
          @for (s of suggestions; track s) {
            <button class="chip" (click)="send(s)" [disabled]="busy()">{{ s }}</button>
          }
        </div>
        <form class="chat-input" (submit)="$event.preventDefault(); send(text)">
          <input name="q" [(ngModel)]="text" placeholder="Escriba su pregunta..." autocomplete="off" />
          <button [disabled]="busy() || !text.trim()" title="Enviar"><app-icon name="send" /></button>
        </form>
      </div>
    </div>
    @if (form(); as f) {
      <enrollment-form [enrollment]="blank" [search]="f.query" [fresh]="f.fresh" (closed)="form.set(null)" (saved)="done($event)" />
    }
  `,
})
export class Assistant {
  private store = inject(Store);
  protected form = signal<{ query: string; fresh: boolean } | null>(null);
  protected blank = newEnrollment();
  private log = viewChild<ElementRef<HTMLDivElement>>('log');

  protected text = '';
  protected busy = signal(false);
  protected messages = signal<Message[]>([
    { from: 'bot', text: 'Hola, soy el asistente de Ola Azul. Puedo responder sobre alumnos, asistencias, inscripciones, tarjetas, horarios, ingresos, paquetes y vencimientos.' },
  ]);
  protected suggestions = [
    '¿Cuántos alumnos activos hay?',
    'Nadadores activos por horario',
    'Asistencias de hoy',
    'Ingresos de este mes',
    '¿Quién termina su paquete esta semana?',
    'Horario de las 18:00',
    'Tarjeta 7010',
    'Busca a Rojas',
    'Tarjetas congeladas',
    'Paquetes y precios',
  ];

  async send(q: string) {
    q = q.trim();
    if (!q || this.busy()) return;
    this.text = '';
    this.messages.update(m => [...m, { from: 'me', text: q }]);
    this.busy.set(true);
    this.scroll();
    try {
      const answer = await this.store.ask(q);
      this.messages.update(m => [...m, { from: 'bot', text: answer.reply, answer }]);
      if (answer.open) this.run(answer.open);
    } catch (e) {
      this.messages.update(m => [...m, { from: 'bot', text: (e as Error).message }]);
    } finally {
      this.busy.set(false);
      this.scroll();
    }
  }

  label(c: string) {
    const t = c.replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();
    return t === 'qr' ? 'QR' : t.charAt(0).toUpperCase() + t.slice(1);
  }

  value(v: unknown) {
    if (v === null || v === undefined || v === '') return '—';
    if (typeof v === 'number') return v.toLocaleString('es-BO', { maximumFractionDigits: 1 });
    const s = String(v);
    return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s.split('-').reverse().join('/') : s;
  }

  run(a: Record<string, any>) {
    if (a['action'] === 'inscribir') { this.blank = newEnrollment(); this.form.set({ query: a['query'] ?? '', fresh: !!a['fresh'] }); }
  }

  done(e: Enrollment) {
    this.form.set(null);
    const name = this.store.fullName().get(e.studentId) ?? 'El alumno';
    this.messages.update(m => [...m, { from: 'bot', text: `Listo: ${name} quedó inscrito con la tarjeta N° ${e.card}, horario ${e.schedule}, paquete ${e.packageName}.` }]);
    this.scroll();
  }

  pretty(spec: unknown) {
    return JSON.stringify(spec, null, 2);
  }

  private scroll() {
    setTimeout(() => {
      const el = this.log()?.nativeElement;
      if (el) el.scrollTop = el.scrollHeight;
    });
  }
}
