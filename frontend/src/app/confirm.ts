import { Component, Injectable, inject, signal } from '@angular/core';
import { Icon } from './icon';

interface Ask {
  title: string;
  text: string;
  ok: string;
  danger: boolean;
  done: (v: boolean) => void;
}

@Injectable({ providedIn: 'root' })
export class Confirm {
  readonly current = signal<Ask | null>(null);

  ask(title: string, text: string, ok = 'Aceptar', danger = false): Promise<boolean> {
    return new Promise(done => this.current.set({ title, text, ok, danger, done }));
  }

  close(v: boolean) {
    this.current()?.done(v);
    this.current.set(null);
  }
}

@Component({
  selector: 'app-confirm',
  imports: [Icon],
  template: `
    @if (c.current(); as a) {
      <div class="overlay" (click)="c.close(false)" animate.leave="fade-out">
        <div class="modal small" (click)="$event.stopPropagation()" role="alertdialog" animate.leave="pop-out">
          <div class="confirm-head" [class.danger]="a.danger">
            <app-icon [name]="a.danger ? 'alert' : 'checkCircle'" [size]="26" />
            <h3>{{ a.title }}</h3>
          </div>
          <p class="confirm-text">{{ a.text }}</p>
          <div class="actions">
            <button type="button" class="secondary" (click)="c.close(false)">Cancelar</button>
            <button type="button" [class.danger-solid]="a.danger" (click)="c.close(true)">{{ a.ok }}</button>
          </div>
        </div>
      </div>
    }
  `,
  host: { '(document:keydown.escape)': 'c.current() && c.close(false)' },
})
export class ConfirmHost {
  protected c = inject(Confirm);
}
