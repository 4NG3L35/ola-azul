import { Component, input, output } from '@angular/core';

export interface UiElement {
  type: string;
  props: Record<string, any>;
  children: string[];
}

export interface UiSpec {
  root: string;
  elements: Record<string, UiElement>;
}

export function label(c: string) {
  const t = c.replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();
  return t === 'qr' ? 'QR' : t.charAt(0).toUpperCase() + t.slice(1);
}

export function value(v: unknown) {
  if (v === null || v === undefined || v === '') return '—';
  if (typeof v === 'number') return v.toLocaleString('es-BO', { maximumFractionDigits: 1 });
  const s = String(v);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s.split('-').reverse().join('/') : s;
}

@Component({
  selector: 'app-render',
  template: `
    @if (spec().elements[id() || spec().root]; as e) {
      @switch (e.type) {
        @case ('Stack') {
          <div class="ui-stack" [class.sm]="e.props['gap'] === 'sm'">
            @for (c of e.children; track c) { <app-render [spec]="spec()" [id]="c" (act)="act.emit($event)" /> }
          </div>
        }
        @case ('Text') { <p [class.muted]="e.props['tone'] === 'muted'">{{ e.props['text'] }}</p> }
        @case ('Metrics') {
          <div class="stats">
            @for (m of e.props['items']; track $index) {
              <div class="stat" animate.enter="rise-in"><small>{{ label(m.label) }}</small><b>{{ m.unit ? m.unit + ' ' : '' }}{{ value(m.value) }}</b></div>
            }
          </div>
        }
        @case ('BarChart') {
          <figure class="ui-bars">
            <figcaption>{{ e.props['title'] }}</figcaption>
            @let top = max(e.props['items']);
            @for (b of e.props['items']; track $index) {
              <div class="bar-row">
                <span class="bar-label">{{ value(b.label) }}</span>
                <span class="bar-track"><i [style.width.%]="top ? (b.value / top) * 100 : 0" [style.animation-delay.ms]="$index * 40"></i></span>
                <b>{{ value(b.value) }}</b>
              </div>
            }
          </figure>
        }
        @case ('Table') {
          @if (e.props['title']) { <h4 class="ui-title">{{ e.props['title'] }}</h4> }
          <div class="result-table">
            <table>
              <thead><tr>@for (c of e.props['columns']; track $index) { <th>{{ label(c) }}</th> }</tr></thead>
              <tbody>
                @for (r of e.props['rows']; track $index) {
                  <tr>@for (v of r; track $index) { <td>{{ value(v) }}</td> }</tr>
                }
              </tbody>
            </table>
          </div>
          @if (e.props['total'] > e.props['rows'].length) { <small class="muted">Mostrando {{ e.props['rows'].length }} de {{ e.props['total'] }} filas.</small> }
        }
        @case ('Action') {
          <button type="button" class="ui-action" (click)="act.emit(e.props)">{{ e.props['label'] }}</button>
        }
        @case ('StudentList') {
          <ul class="ui-students">
            @for (s of e.props['items']; track $index) {
              <li>
                <span class="avatar">{{ initials(s.name) }}</span>
                <span class="who"><b>{{ s.name }}</b><small>{{ s.detail }}</small></span>
                @if (s.status) { <span class="badge {{ badge(s.status) }}">{{ s.status }}</span> }
              </li>
            }
          </ul>
        }
      }
    }
  `,
})
export class Render {
  spec = input.required<UiSpec>();
  id = input<string>('');
  act = output<Record<string, any>>();

  protected readonly label = label;
  protected readonly value = value;

  max(items: { value: number }[]) {
    return Math.max(0, ...items.map((i) => i.value));
  }

  initials(name: string) {
    return name.split(' ').filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  }

  badge(s: string) {
    return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, '-');
  }
}
