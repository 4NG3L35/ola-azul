# Agente de IA – Desarrollo del front end de Ola Azul con Angular

## 1. Datos generales

| Campo | Detalle |
|---|---|
| Proyecto | Ola Azul Angular – front end de "Ola Azul", una escuela de natación ficticia |
| Proyecto base | Sistema de escritorio en Go + Windigo + SQLite (proyecto principal del estudiante) |
| Materia | Programación Gráfica y Multimedia I – 6.º semestre, Ingeniería de Sistemas, UNIFRANZ |
| Estudiante | Luis Angel Hurtado Sanchez |
| Agente de IA | Claude Code (Anthropic), modelo Claude Opus 5.5 |
| Tipo de agente | Agente de programación autónomo en la terminal: lee archivos, escribe código, ejecuta comandos y revisa el resultado |
| Framework generado | Angular 21 (componentes standalone, signals, zoneless, control flow `@if` / `@for`) |

## 2. Objetivo del agente

Construir el front end web del sistema en Angular, a partir del proyecto principal que ya existe en Go, conservando la misma lógica y el mismo estilo visual, para que el personal de recepción y la administración puedan:

- Buscar alumnos de cualquier año por apellido, nombre, CI o N° de tarjeta.
- Registrar alumnos e inscripciones por paquetes de clases.
- Calcular la fecha final del paquete contando los días de clase y saltando los feriados de Bolivia y Cochabamba.
- Registrar pagos mixtos (efectivo + QR) y descuentos con motivo.
- Hacer el control cruzado de tarjetas físicas entregadas contra las registradas.
- Ver reportes de ingresos, nadadores activos por horario y el registro de cambios.

## 3. Rol e instrucciones dadas al agente

**Rol:** desarrollador front end que traduce un sistema de escritorio existente a una aplicación web con Angular.

**Instrucción principal (prompt del estudiante):**

> Entra a Multimedia, entra a H3 y crea un proyecto con el nombre de ola-azul-angular y haz el proyecto sobre eso. Si quieres saber más del proyecto, ve a Universidad; ahí está el proyecto principal en Go. En Multimedia haremos otro con Angular.

**Reglas que siguió el agente:**

1. Leer primero el código Go antes de escribir código.
2. Respetar la lógica de Go: cálculo de feriados, validaciones y mensajes.
3. Código mínimo: sin comentarios, identificadores en inglés, textos de la interfaz en español y sin archivos extra.
4. No usar ningún dato real del cliente: alumnos, personal, precios, paquetes y direcciones son inventados.
5. Comprobar que el proyecto compile y revisar cada pantalla con capturas antes de entregar.

## 4. Herramientas que usó el agente

| Herramienta | Uso |
|---|---|
| Lectura de archivos | Leer el código Go (`db.go`, `dates.go`, `students.go`, `enrollments.go`, `main.go`, `theme.go`) |
| Terminal (Bash / PowerShell) | Crear el proyecto con Angular CLI, compilar con `ng build` y levantar `ng serve` |
| Escritura y edición de archivos | Crear los componentes, el servicio de datos, las rutas y los estilos |
| Chrome headless (CDP) | Abrir la aplicación, llenar formularios, pulsar botones y sacar capturas para revisar el resultado |

## 5. Flujo de trabajo del agente

```
Analizar proyecto Go ──► Diseñar estructura Angular ──► Portar lógica ──► Crear pantallas
        ▲                                                                      │
        └──────────── Corregir ◄── Revisar capturas ◄── Compilar y probar ◄───┘
```

1. **Análisis.** Leyó el código Go para entender el modelo de datos: alumnos, paquetes, inscripciones, feriados y auditoría.
2. **Creación del proyecto.** Detectó que Node 22.14 no alcanza para Angular 22 (pide 22.22 o superior) y usó Angular 21, compatible con la versión instalada.
3. **Port de la lógica.** Tradujo de Go a TypeScript:
   - `dates.go` → `dates.ts`: cálculo de la Pascua, feriados móviles (Carnaval, Viernes Santo, Corpus Christi), traslado del feriado del domingo al lunes y cálculo de la fecha final.
   - `db.go` → `store.ts`: servicio con *signals* que guarda en `localStorage`, valida CI y N° de tarjeta repetidos, registra cada cambio en la auditoría y genera datos de ejemplo inventados (nombres, CI, teléfonos, direcciones, paquetes y precios ficticios).
4. **Pantallas.** Creó un componente por pantalla con el mismo menú lateral y la misma paleta de colores de la versión de escritorio.
5. **Pruebas.** Compiló con `ng build`, levantó el servidor y con Chrome headless llenó el formulario de inscripción con errores a propósito (descuento sin motivo, tarjeta repetida) y luego con datos correctos, para verificar los mensajes, el cálculo automático de efectivo/QR y el guardado.
6. **Correcciones.** Con las capturas corrigió detalles: etiquetas anidadas en el formulario, mayúsculas de la fecha del menú, rango de tarjetas, datos de ejemplo poco realistas por mes y mensajes de error que no se borraban al escribir.

## 6. Resultado: estructura del front end

```
ola-azul-angular/
├── AGENTE_IA.md                 ← este documento
└── src/
    ├── index.html
    ├── styles.css               ← paleta y estilos (mismos colores que theme.go)
    └── app/
        ├── app.ts / app.html    ← menú lateral + router-outlet
        ├── app.routes.ts        ← rutas de las 5 pantallas
        ├── models.ts            ← Student, Package, Enrollment, AuditEntry
        ├── dates.ts             ← feriados, Pascua, fecha final, formatos
        ├── store.ts             ← servicio de datos con signals + localStorage
        └── pages/
            ├── students.ts          ← Alumnos: búsqueda, filtro Activos/Vencidos, historial, formulario
            ├── enrollments.ts       ← Inscripciones: listado, búsqueda, editar y eliminar
            ├── enrollment-form.ts   ← Formulario de inscripción (compartido)
            ├── cards.ts             ← Control cruzado de tarjetas
            └── reports.ts           ← Ingresos, activos por horario, auditoría, exportar CSV
```

| Pantalla | Qué hace |
|---|---|
| Alumnos | Búsqueda sin tildes por apellido, nombre, CI o tarjeta; filtro Todos/Activos/Vencidos; historial del alumno; alta, edición y eliminación |
| Inscripciones | Las inscripciones más recientes, búsqueda, edición y eliminación |
| Formulario de inscripción | Paquete, días de clase, fecha final automática con feriados, descuento con motivo obligatorio, efectivo + QR que se cuadran solos |
| Tarjetas | Rango de números, tarjetas entregadas sin registrar, tarjetas registradas con su estado |
| Reportes | Ingresos del mes y comparación con el anterior, efectivo vs. QR (gráfico de 6 meses), activos por horario, registro de cambios y exportación a Excel (CSV) |

## 7. Equivalencia con el proyecto principal en Go

| Go (escritorio) | Angular (web) |
|---|---|
| Windigo (Win32) | Componentes standalone de Angular |
| SQLite | SQLite en el backend Express (`node:sqlite`) |
| Tabla `audit` | Tabla `auditoria` del backend |
| `endDate()` y `holidaysOf()` | Las mismas funciones en `dates.ts` |
| Ventanas modales | `@if` con un *overlay* |
| Pantalla "Próximamente" (Tarjetas, Reportes) | Pantallas terminadas en la versión web |

## 8. Cómo ejecutar

Backend (puerto 3000):

```bash
cd backend
npm install
npm start
```

Frontend (puerto 4200, en otra terminal):

```bash
cd frontend
npm install
npm start
```

Abrir `http://localhost:4200`. Si la base está vacía, el frontend crea los datos de ejemplo y los guarda en el servidor.

## 9. Limitaciones y supervisión humana

- Todos los datos son ficticios, incluido el nombre de la escuela ("Ola Azul"). Por confidencialidad no se usó ninguna información entregada por el cliente (alumnos, personal, precios, tarifas ni documentos).
- El asistente solo hace consultas de lectura (`SELECT`); no modifica datos.
- El estudiante revisó y aprobó el resultado; el agente propone y ejecuta, pero las decisiones del negocio las toma el estudiante con el cliente.

## 10. Hito 4: backend y asistente IA

**Instrucción del estudiante:** completar el proyecto procesual con frontend, backend y un chatbot con IA.

| Parte | Qué hizo el agente |
|---|---|
| Backend | API REST con Express 5 y SQLite: tablas `alumnos`, `paquetes`, `inscripciones` y `auditoria`. Valida en el servidor el CI repetido, la tarjeta repetida y que no se borre un alumno con inscripciones. Cada cambio queda en la auditoría. |
| Frontend | El servicio `Store` dejó `localStorage`: carga los datos desde `/api/datos` y envía cada alta, edición o baja al servidor. Muestra si el servidor está conectado y los errores que devuelve. |
| Asistente IA | Pantalla nueva "Asistente IA". El usuario pregunta en lenguaje natural, el backend interpreta la intención, arma la consulta SQL, la ejecuta y devuelve la respuesta con la tabla y el SQL usado. Si se define `ANTHROPIC_API_KEY`, la pregunta la traduce a SQL un modelo Claude; sin clave, funciona con el intérprete local. |

Preguntas que entiende el asistente: alumnos activos, activos por horario o nivel, ingresos de hoy, de la semana, del mes o de un mes por nombre, quién termina su paquete en los próximos días, alumnos de un horario, dueño de una tarjeta, búsqueda por nombre o CI, paquetes y precios, descuentos e inscripciones de un periodo.

**Pruebas que hizo el agente:** respuestas del asistente con 16 preguntas distintas, validaciones del backend (CI repetido y alumno con inscripciones devuelven 409) y revisión de las pantallas con capturas en Chrome sin interfaz.

## 11. Hito 5: chatbot con IA generativa

**Instrucción del estudiante:** preparar la Evaluación Procesual, que pide un chatbot con IA generativa y el esquema de la base de datos en el repositorio.

| Parte | Qué hizo el agente |
|---|---|
| Chatbot | Cambió la API de pago por gemma3 en Ollama, que corre en la computadora y no tiene costo. Primero lo probó solo con gemma3 y vio que inventaba cifras, así que lo dejó híbrido: las preguntas frecuentes usan las consultas SQL fijas del intérprete y gemma3 redacta la respuesta con esos datos; las preguntas nuevas las convierte gemma3 en SQL, que se ejecuta en una conexión de solo lectura y se corrige una vez si falla. |
| Frontend | Cada respuesta muestra el motor que respondió (gemma3, gemma3 + intérprete o intérprete). |
| Base de datos | `backend/database.sql` con el esquema completo y los paquetes. Se regeneraron los datos de ejemplo para que coincidan con la fecha actual. |

**Pruebas que hizo el agente:** 20 preguntas comparando la respuesta con el resultado de la consulta (por ejemplo, ingresos del mes, alumnos activos, paquete más vendido, horario con más inscripciones y promedio de edad), y revisión de la pantalla del asistente con capturas en Chrome sin interfaz.

## 12. Flujo de asistencia y ficha del alumno

**Instrucción del estudiante:** el historial de alumnos estaba en la versión antigua; había que llevar a la web el flujo actual del sistema de escritorio (asistencia y ficha del alumno), mejorar el diseño y agregar animaciones.

| Parte | Qué hizo el agente |
|---|---|
| Asistencia | Pantalla nueva: se escribe el N° de tarjeta y se presiona Enter. Descuenta una clase del paquete y muestra "clase N de M · le quedan X" con barra de progreso. No marca si la tarjeta está congelada, vencida, sin clases o ya marcada ese día, ni en una fecha futura. Permite deshacer la última y lista las asistencias del día. |
| Ficha del alumno | Al elegir un alumno se abre un panel lateral con la tarjeta actual, su estado (Activo, Completado, Congelada, No volvió, Vencido), el avance de clases y las acciones Renovar, Reprogramar, Congelar/Reactivar, editar y eliminar. Tiene las pestañas Historial (todas sus tarjetas, con clases usadas) y Novedades (congelamientos y reprogramaciones con su estado). |
| Reglas | Reactivar recalcula el vencimiento con las clases que le quedan desde hoy, saltando feriados. Una reprogramación queda Repuesta si asistió el día acordado, Perdida si ese día pasó y Pendiente si no. Renovar llena el formulario con la última inscripción y empieza el día siguiente al vencimiento. |
| Backend | Tablas `asistencias`, `congelamientos` y `reprogramaciones`, sus rutas REST con validación y registro en la auditoría; al borrar una inscripción se borran sus asistencias y novedades. |
| Chatbot | Cuenta como activos solo a los que no están congelados y tienen clases; entiende asistencias, tarjetas congeladas y reprogramaciones, y gemma3 conoce las tablas nuevas. |
| Diseño | Íconos SVG propios en el menú y los botones, diálogo de confirmación propio en lugar del del navegador, chat con burbujas, tarjetas de cifras, tabla con encabezados legibles y SQL que se muestra solo si se pide. Animaciones: transición entre pantallas, panel que entra desde la derecha, ventanas que aparecen con escala, filas nuevas resaltadas, resultado de asistencia con rebote o sacudida si hay error, y "escribiendo..." en el chat. Se respetan las preferencias de movimiento reducido del sistema. |

**Pruebas que hizo el agente:** en Chrome sin interfaz marcó asistencias (correcta, repetida y en tarjeta congelada), congeló, reactivó, reprogramó y renovó desde la ficha, y revisó con capturas todas las pantallas. Probó el chatbot con preguntas nuevas sobre asistencias, congelamientos y reprogramaciones.

## 13. Inscribir desde Alumnos y Configuración

**Instrucción del estudiante:** la inscripción debía ser igual que en el flujo del sistema de escritorio: desde Alumnos se presiona Inscribir y ahí mismo se elige o se registra al alumno. La pantalla Inicio no corresponde a ese flujo y faltaba la Configuración.

| Parte | Qué hizo el agente |
|---|---|
| Inscribir | Un solo formulario en tres columnas: Alumno, Clases, y Fechas y pago. En Alumno se busca por apellido, nombre o CI; si no existe, "Alumno nuevo" muestra sus datos en la misma ventana. Al elegir un alumno que ya tuvo una tarjeta, se llenan los datos de su última inscripción y se muestra su N° y vencimiento. Días y nivel se eligen con botones; la forma de pago (Efectivo, QR o Mixto) cuadra los montos sola. Al guardar se crea el alumno (si es nuevo) y la inscripción, y se abre su ficha. Lo usan Alumnos, Inscripciones y la ficha (Renovar). |
| Inicio | Se quitó. El sistema abre en Asistencia, que es lo primero que se usa en la recepción. |
| Configuración | Pestañas Paquetes y Feriados y cierres. Los paquetes se crean y editan (nombre, clases, precio, días por semana, activo o inactivo); uno inactivo no aparece al inscribir. Los feriados nacionales están en la tabla `feriados` y se pueden agregar días cerrados por mantenimiento u otro motivo: antes de guardar avisa cuántas tarjetas activas tenían clase ese día, y al guardar su fecha final se corre una clase. Quitar un día cerrado las devuelve una clase antes. |
| Backend | Columna `active` en `paquetes`, tabla `feriados` cargada con los feriados de 2021 en adelante, rutas `PUT /api/paquetes/:id`, `PUT` y `DELETE /api/feriados/:fecha`, y el chatbot conoce la tabla nueva. |

**Pruebas que hizo el agente:** en Chrome sin interfaz inscribió a un alumno existente (se llenaron los datos de su última tarjeta) y a uno nuevo con pago mixto; verificó el aviso cuando no se elige alumno; editó un paquete; agregó un día cerrado (25 tarjetas corrieron su fecha final) y lo quitó (volvieron a su fecha). Los datos de prueba se borraron al terminar.

**Corrección del chatbot (edades):** a la pregunta "¿en todos los horarios hay niños?" gemma3 generaba SQL con columnas que no existen (buscaba el horario en asistencias) y el chat solo mostraba la ayuda. El agente agregó al intérprete la consulta de alumnos activos por grupo de edad (niños menores de 12, adolescentes de 12 a 17 y adultos), general o por horario; indicó en el prompt de gemma3 dónde están el horario y la fecha de nacimiento, con un ejemplo; y cuando ninguna ruta puede responder, el mensaje empieza con "No pude responder esa pregunta".

## 14. Respuestas con json-render

**Instrucción del estudiante:** usar json-render de Vercel en el asistente IA, para que la IA arme la respuesta visual y no solo el texto.

| Parte | Qué hizo el agente |
|---|---|
| Catálogo | `backend/src/catalog.js` define con `@json-render/core` y Zod los únicos componentes permitidos: `Stack`, `Text`, `Metrics`, `Table`, `BarChart` y `StudentList`. `catalog.prompt()` arma las instrucciones de gemma3 con una plantilla corta y `catalog.validate()` revisa lo que devuelve. |
| Generación | En paralelo con la redacción de la frase, gemma3 recibe la pregunta, las columnas y una muestra de filas, y elige qué componentes mostrar. Devuelve un árbol que `nestedToFlat` convierte al spec plano de json-render. Los componentes solo nombran columnas: el backend copia las cifras reales del resultado SQL, así la IA no puede inventar números. |
| Respaldo | Si el spec no valida, usa columnas que no existen o Ollama no responde, el backend arma el spec con reglas fijas según la forma del resultado (una fila: cifras; de 2 a 12 filas con una columna numérica: barras y tabla; alumnos: lista con estado). |
| Frontend | Vercel no publica un renderer para Angular, por eso `frontend/src/app/json-render.ts` es un renderer propio y recursivo que solo dibuja los componentes del catálogo. Cada respuesta muestra si los componentes los eligió la IA o el respaldo, y el botón "Ver spec JSON". |

**Pruebas que hizo el agente:** ocho preguntas por la API (activos, nadadores por horario, ingresos del mes, búsqueda por apellido, niños por horario, paquete más vendido, paquetes y precios, saludo): todas devolvieron un spec válido, seis elegidos por la IA y dos por el respaldo, con las cifras iguales a las del SQL. En Chrome sin interfaz se revisaron las barras, las cifras y la lista de alumnos.
