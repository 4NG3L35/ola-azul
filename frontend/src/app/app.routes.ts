import { Routes } from '@angular/router';
import { Students } from './pages/students';
import { Enrollments } from './pages/enrollments';
import { Cards } from './pages/cards';
import { Reports } from './pages/reports';
import { Assistant } from './pages/assistant';
import { Attendance } from './pages/attendance';
import { Settings } from './pages/settings';

export const routes: Routes = [
  { path: '', redirectTo: 'asistencia', pathMatch: 'full' },
  { path: 'asistencia', component: Attendance, title: 'Asistencia · Ola Azul' },
  { path: 'alumnos', component: Students, title: 'Alumnos · Ola Azul' },
  { path: 'inscripciones', component: Enrollments, title: 'Inscripciones · Ola Azul' },
  { path: 'tarjetas', component: Cards, title: 'Tarjetas · Ola Azul' },
  { path: 'reportes', component: Reports, title: 'Reportes · Ola Azul' },
  { path: 'asistente', component: Assistant, title: 'Asistente IA · Ola Azul' },
  { path: 'configuracion', component: Settings, title: 'Configuración · Ola Azul' },
  { path: '**', redirectTo: 'asistencia' },
];
