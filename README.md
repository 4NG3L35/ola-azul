# Ola Azul

Sistema web de una escuela de natación ficticia: frontend en Angular, backend en Express + SQLite y asistente con IA.

| Carpeta | Contenido |
|---|---|
| `frontend` | Angular 21: asistencia, alumnos con ficha, inscripciones, tarjetas, reportes, asistente IA y configuración |
| `backend` | Express 5 + SQLite (`node:sqlite`): API REST y chatbot |
| `backend/database.sql` | Esquema de la base de datos |
| `AGENTE_IA.md` | Cómo se desarrolló el proyecto con un agente de IA |

## Ejecutar

Requiere Node.js 22.5 o superior y [Ollama](https://ollama.com) con el modelo gemma3 (`ollama pull gemma3`).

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
| GET | /api/datos | Alumnos, inscripciones, paquetes, feriados, asistencias, congelamientos, reprogramaciones y auditoría |
| POST | /api/datos/demo | Carga los datos de ejemplo |
| GET | /api/alumnos | Lista de alumnos |
| PUT | /api/alumnos/:id | Crea o actualiza un alumno |
| DELETE | /api/alumnos/:id | Elimina un alumno sin inscripciones |
| GET | /api/inscripciones | Lista de inscripciones |
| PUT | /api/inscripciones/:id | Crea o actualiza una inscripción |
| DELETE | /api/inscripciones/:id | Elimina una inscripción con sus asistencias y novedades |
| PUT | /api/paquetes/:id | Crea o edita un paquete (nombre, clases, precio, días por semana, activo) |
| PUT | /api/feriados/:fecha | Agrega un día cerrado (feriado, mantenimiento u otro cierre) |
| DELETE | /api/feriados/:fecha | Quita un día cerrado |
| PUT | /api/asistencias/:id | Marca una asistencia (una por día y tarjeta) |
| DELETE | /api/asistencias/:id | Deshace una asistencia |
| PUT | /api/congelamientos/:id | Congela o reactiva una tarjeta |
| DELETE | /api/congelamientos/:id | Elimina un congelamiento |
| PUT | /api/reprogramaciones/:id | Registra una clase reprogramada |
| DELETE | /api/reprogramaciones/:id | Elimina una reprogramación |
| POST | /api/chat | Pregunta al asistente IA |

## Asistente IA

Ejemplos: "¿Cuántos alumnos activos hay?", "Asistencias de hoy", "Tarjetas congeladas", "Reprogramaciones pendientes", "Nadadores activos por horario", "¿En todos los horarios hay niños?", "Ingresos de este mes", "¿Quién termina su paquete esta semana?", "Horario de las 18:00", "Tarjeta 7010", "Busca a Rojas", "Paquetes y precios".

El chatbot usa IA generativa con gemma3 en Ollama (`OLLAMA_URL` y `OLLAMA_MODEL` son opcionales). Las preguntas frecuentes las resuelve un intérprete con consultas SQL fijas y gemma3 redacta la respuesta; las demás preguntas, como "¿qué paquete se vende más?", las convierte gemma3 en SQL de solo lectura. Si Ollama no está disponible, responde el intérprete. Cada respuesta muestra el motor que respondió y la consulta SQL. La parte visual de la respuesta usa json-render de Vercel (`@json-render/core`): gemma3 elige componentes de un catálogo cerrado (cifras, tabla, barras, lista de alumnos), el backend los valida y les pone los datos reales, y el frontend los dibuja con un renderer propio (`json-render.ts`). Si gemma3 falla, el spec se arma con reglas fijas.
