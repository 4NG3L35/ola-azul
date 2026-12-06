import { Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ChatAnswer, Store } from '../store';

interface Message {
  from: 'me' | 'bot';
  text: string;
  answer?: ChatAnswer;
}

@Component({
  selector: 'page-assistant',
  imports: [FormsModule],
  template: `
    <div class="head">
      <div>
        <h2>Asistente IA</h2>
        <p>Pregunte en lenguaje natural; el asistente usa IA generativa (gemma3 con Ollama) y consulta la base de datos del servidor.</p>
      </div>
    </div>

    <div class="card chat">
      <div class="chat-log" #log>
        @for (m of messages(); track $index) {
          <div class="bubble" [class.me]="m.from === 'me'">
            <p>{{ m.text }}</p>
            @if (m.answer?.engine) {
              <small class="engine">{{ m.answer!.engine }}</small>
            }
            @if (m.answer?.sql) {
              <code>{{ m.answer!.sql }}</code>
            }
            @if (m.answer?.rows?.length) {
              <div class="table-wrap">
                <table>
                  <thead><tr>@for (c of m.answer!.columns; track c) { <th>{{ c }}</th> }</tr></thead>
                  <tbody>
                    @for (r of m.answer!.rows; track $index) {
                      <tr>@for (v of r; track $index) { <td>{{ v ?? '—' }}</td> }</tr>
                    }
                  </tbody>
                </table>
              </div>
              @if ((m.answer!.count ?? 0) > m.answer!.rows.length) {
                <small>Mostrando {{ m.answer!.rows.length }} de {{ m.answer!.count }} filas.</small>
              }
            }
          </div>
        }
        @if (busy()) {
          <div class="bubble typing"><p>Consultando...</p></div>
        }
      </div>

      <div class="chat-chips">
        @for (s of suggestions; track s) {
          <button class="secondary" (click)="send(s)" [disabled]="busy()">{{ s }}</button>
        }
      </div>

      <form class="chat-input" (submit)="$event.preventDefault(); send(text)">
        <input name="q" [(ngModel)]="text" placeholder="Escriba su pregunta..." autocomplete="off" />
        <button [disabled]="busy() || !text.trim()">Enviar</button>
      </form>
    </div>
  `,
})
export class Assistant {
  private store = inject(Store);
  private log = viewChild<ElementRef<HTMLDivElement>>('log');

  protected text = '';
  protected busy = signal(false);
  protected messages = signal<Message[]>([
    { from: 'bot', text: 'Hola, soy el asistente de Ola Azul. Puedo responder sobre alumnos, inscripciones, tarjetas, horarios, ingresos, paquetes y vencimientos.' },
  ]);
  protected suggestions = [
    '¿Cuántos alumnos activos hay?',
    'Nadadores activos por horario',
    'Ingresos de este mes',
    '¿Quién termina su paquete esta semana?',
    'Horario de las 18:00',
    'Tarjeta 7010',
    'Busca a Rojas',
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
    } catch (e) {
      this.messages.update(m => [...m, { from: 'bot', text: (e as Error).message }]);
    } finally {
      this.busy.set(false);
      this.scroll();
    }
  }

  private scroll() {
    setTimeout(() => {
      const el = this.log()?.nativeElement;
      if (el) el.scrollTop = el.scrollHeight;
    });
  }
}
