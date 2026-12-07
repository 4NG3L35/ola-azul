import { Component, inject } from '@angular/core';
import { Store } from './store';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { longDate } from './dates';
import { Icon } from './icon';
import { ConfirmHost } from './confirm';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Icon, ConfirmHost],
  templateUrl: './app.html',
})
export class App {
  protected readonly store = inject(Store);
  protected readonly today = longDate(new Date());
  protected readonly nav = [
    { path: '/asistencia', label: 'Asistencia', icon: 'checkCircle' },
    { path: '/alumnos', label: 'Alumnos', icon: 'users' },
    { path: '/inscripciones', label: 'Inscripciones', icon: 'clipboard' },
    { path: '/tarjetas', label: 'Tarjetas', icon: 'card' },
    { path: '/reportes', label: 'Reportes', icon: 'chart' },
    { path: '/asistente', label: 'Asistente IA', icon: 'sparkles' },
    { path: '/configuracion', label: 'Configuración', icon: 'settings' },
  ];
}
