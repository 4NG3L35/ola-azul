# Ola Azul

Sistema web de una escuela de natación ficticia: frontend en Angular, backend en Express + SQLite y asistente con IA.

| Carpeta | Contenido |
|---|---|
| `frontend` | Angular 21: inicio, alumnos, inscripciones, tarjetas, reportes y asistente IA |
| `backend` | Express 5 + SQLite (`node:sqlite`): API REST y chatbot |
| `AGENTE_IA.md` | Cómo se desarrolló el proyecto con un agente de IA |

## Ejecutar

Requiere Node.js 22.5 o superior.

```
cd backend
npm install
npm start
```

En otra terminal:

```
cd frontend
npm install
npm start
```

Abrir http://localhost:4200

## API

| Método | Ruta | Descripción |
|---|---|---|
| GET | /api/datos | Alumnos, inscripciones, paquetes y auditoría |
| POST | /api/datos/demo | Carga los datos de ejemplo |
| GET | /api/alumnos | Lista de alumnos |
| PUT | /api/alumnos/:id | Crea o actualiza un alumno |
| DELETE | /api/alumnos/:id | Elimina un alumno sin inscripciones |
| GET | /api/inscripciones | Lista de inscripciones |
| PUT | /api/inscripciones/:id | Crea o actualiza una inscripción |
| DELETE | /api/inscripciones/:id | Elimina una inscripción |
| POST | /api/chat | Pregunta al asistente IA |

## Asistente IA

Ejemplos: "¿Cuántos alumnos activos hay?", "Nadadores activos por horario", "Ingresos de este mes", "¿Quién termina su paquete esta semana?", "Horario de las 18:00", "Tarjeta 7010", "Busca a Rojas", "Paquetes y precios".

Cada respuesta muestra la consulta SQL que se ejecutó. Con la variable `ANTHROPIC_API_KEY` el asistente usa un modelo Claude para convertir la pregunta en SQL; sin ella usa el intérprete local.
