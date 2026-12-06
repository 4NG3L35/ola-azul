import { Routes } from '@angular/router';
import { Home } from './pages/home';
import { Students } from './pages/students';
import { Enrollments } from './pages/enrollments';
import { Cards } from './pages/cards';
import { Reports } from './pages/reports';
import { Assistant } from './pages/assistant';
import { Attendance } from './pages/attendance';

export const routes: Routes = [
  { path: '', redirectTo: 'inicio', pathMatch: 'full' },
  { path: 'inicio', component: Home, title: 'Inicio · Ola Azul' },
  { path: 'asistencia', component: Attendance, title: 'Asistencia · Ola Azul' },
  { path: 'alumnos', component: Students, title: 'Alumnos · Ola Azul' },
  { path: 'inscripciones', component: Enrollments, title: 'Inscripciones · Ola Azul' },
  { path: 'tarjetas', component: Cards, title: 'Tarjetas · Ola Azul' },
  { path: 'reportes', component: Reports, title: 'Reportes · Ola Azul' },
  { path: 'asistente', component: Assistant, title: 'Asistente IA · Ola Azul' },
  { path: '**', redirectTo: 'inicio' },
];
