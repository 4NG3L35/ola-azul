import { Component, inject } from '@angular/core';
import { Store } from './store';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { longDate } from './dates';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './app.html',
})
export class App {
  protected readonly store = inject(Store);
  protected readonly today = longDate(new Date());
  protected readonly nav = [
    { path: '/inicio', label: 'Inicio', icon: '◉' },
    { path: '/alumnos', label: 'Alumnos', icon: '☺' },
    { path: '/inscripciones', label: 'Inscripciones', icon: '✎' },
    { path: '/tarjetas', label: 'Tarjetas', icon: '▤' },
    { path: '/reportes', label: 'Reportes', icon: '▥' },
    { path: '/asistente', label: 'Asistente IA', icon: '✦' },
  ];
}
