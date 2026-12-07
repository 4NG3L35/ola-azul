# 0001 - Respuestas del asistente IA con json-render

Estado: aprobado e implementado (07/12/2026)

## Objetivo

Que el asistente IA responda con interfaz generada (generative UI) usando json-render de Vercel: la IA no solo redacta texto, también decide qué componentes mostrar (cifras, tabla, barras, lista) a partir de un catálogo cerrado. Ningún componente fuera del catálogo llega a la pantalla.

## Decisión técnica

- `@json-render/core` 0.23 (oficial, Vercel Labs) + `zod` 4 en el backend.
- Vercel no publica renderer para Angular. El paquete de la comunidad `@ng-render/angular` 0.1.0 apunta a core ^0.7 y está sin mantenimiento, por eso no se usa. El frontend tiene un renderer propio, pequeño, que solo conoce los componentes del catálogo.
- No se cambia el frontend a React ni Vue.

## Catálogo (backend/src/catalog.js)

Formato de spec plano de json-render: `{ root, elements: { id: { type, props, children } } }`.

| Componente | Props | Uso |
|---|---|---|
| `Stack` | `gap: 'sm' \| 'md'` | contenedor vertical; raíz del spec |
| `Text` | `text`, `tone: 'normal' \| 'muted'` | frase de respuesta |
| `Metrics` | `items: { label, value, unit? }[]` (1 a 4) | cifras sueltas (total, activos, ingresos) |
| `Table` | `columns: string[]`, `rows: (string\|number\|null)[][]`, `total?` | listados |
| `BarChart` | `title`, `items: { label, value }[]` (2 a 12) | comparaciones por horario, paquete, mes |
| `StudentList` | `items: { name, detail, status }[]` | alumnos con estado; `status` usa los badges existentes (activo, vencido, congelada, no-volvio) |

`catalog.prompt()` genera las instrucciones del sistema; `catalog.validate(spec)` valida la respuesta.

## Flujo

1. Se mantiene todo lo actual: intérprete local (`parse`) y text-to-SQL con gemma3 producen `{ reply, sql, columns, rows, count, engine }`.
2. Nuevo paso `compose(pregunta, resultado)`: gemma3 recibe el prompt del catálogo, la pregunta, la frase y una muestra de filas (máx. 20), y devuelve un spec JSON.
3. Los valores numéricos del spec se toman de las filas reales: el backend rellena `Table.rows` y `Metrics.value` desde el resultado SQL por nombre de columna; la IA elige componentes, títulos y columnas, no inventa cifras.
4. Si el spec no valida o gemma3 falla, `fallbackSpec(resultado)` lo arma de forma determinista: 1 fila y hasta 4 columnas -> `Metrics`; 2 a 12 filas con una columna de texto y una numérica -> `BarChart` + `Table`; resto -> `Table`. Siempre con `Text` arriba.
5. La respuesta de `POST /api/chat` agrega `spec` y `ui: 'ia' | 'respaldo'`. Los campos actuales se conservan.

## Frontend

- `frontend/src/app/json-render.ts`: componente `<app-render [spec]>` recursivo con `@switch` por `type`, un bloque por componente del catálogo; tipo desconocido no se dibuja.
- `pages/assistant.ts`: si la respuesta trae `spec`, lo dibuja en vez de los stats/tabla actuales. Se mantienen el chip del motor, "Ver consulta SQL" y se agrega "Ver spec JSON" (útil para la presentación).
- Barras en CSS/SVG simple con los colores de Ola Azul, sin librerías nuevas. Animación de entrada con `animate.enter`.
- `models.ts`: tipo `UiSpec`.

## Archivos

- Nuevos: `backend/src/catalog.js`, `frontend/src/app/json-render.ts`.
- Cambian: `backend/src/chat.js`, `backend/package.json`, `frontend/src/app/pages/assistant.ts`, `frontend/src/app/models.ts`, `frontend/src/app/store.ts` (tipo), `frontend/src/styles.css`, `README.md`, `AGENTE_IA.md`.
- No se tocan: base de datos, demás páginas, endpoints distintos de `/api/chat`.

## Coherencia con el informe

Funcionalidad nueva sobre el chatbot del Hito 5 (asistente IA con gemma3). El documento procesual ya fue entregado, por eso no se modifica en este PR. Se documenta en `AGENTE_IA.md` (sección nueva "14. Respuestas con json-render") y en `README.md`. Si se decide reflejarlo en el documento, va en un cambio aparte con respaldo previo del .docx.

## Cómo se prueba

- Backend: script de preguntas (`¿cuántos alumnos activos hay?`, `nadadores activos por horario`, `ingresos de este mes`, `busca a Rojas`, `¿en todos los horarios hay niños?`, una pregunta analítica con "más") y comprobar que cada respuesta trae `spec` válido con `catalog.validate`, y que las cifras del spec coinciden con `rows`.
- Respaldo: con Ollama apagado, cada pregunta local sigue respondiendo con `ui: 'respaldo'`.
- Frontend: capturas con Chrome headless (CDP) del chat con cada tipo de componente; `ng build` sin errores.

## DoD

- `npm install` y arranque limpios en backend y frontend; `ng build` sin errores ni advertencias nuevas.
- Toda respuesta del chat trae un spec válido (IA o respaldo); ninguna cifra del spec difiere del resultado SQL.
- Sin emojis, sin popups nativos, datos ficticios.
- README y AGENTE_IA actualizados.
- Entra por PR a `main`.
