# CONTEXTO.md — Proyecto Sobras (La Línea)

> Archivo único de contexto: qué es, cómo funciona, cómo se despliega.
> Actualizado: 2026-11-03 (Proyectos → Registro de trabajos: cobrado por mes con ganancia, notas y fotos; también en el móvil).

## 🪚 ¿Qué es?

Optimizador de cortes de melamina 2D guillotine. El usuario registra sobras (retazos) y tableros, define piezas o muebles a cortar, y el sistema calcula el plan de corte óptimo con un motor propio en JavaScript, genera órdenes de corte imprimibles y lleva el inventario con costos.

## 🏗️ Stack

- **Backend:** Node.js 20 + Express (puerto 3600)
- **DB:** PostgreSQL (contenedor compartido `servicios-postgres-n8n-1`, base `sobras`, usuario `n8n`)
- **Motor de corte:** `src/rectpack-engine.js` — JS puro, Best-Fit + MaxRects guillotine (reemplazó a opcut/Python; el Dockerfile ya no instala Python)
- **Frontend:** HTML/CSS/JS vanilla; vistas móvil y escritorio separadas (`/` elige por user-agent; `/?vista=escritorio` o `/?vista=movil` fuerzan una); PWA (service worker RED-primero desde v2)
- **Seguridad:** helmet + CSP + rate-limit + zod + bcrypt + express-session
- **Editor de texto de cotizaciones:** Quill 2 (BSD-3), servido desde `node_modules` en `/vendor/quill` (la CSP solo permite 'self'); el HTML se limpia con `sanitize-html` (MIT) antes de guardarlo
- **Deploy:** Docker Compose → Nginx → `https://sobras.electrodrone.net` (interno :3600)

## 📁 Estructura

```
sobras/
├── src/
│   ├── index.js              ← Express + helmet + sesiones + rate-limit
│   ├── db.js                 ← Pool pg + SET TIME ZONE America/Guayaquil
│   ├── rectpack-engine.js    ← Motor de corte (Best-Fit + MaxRects, JS puro)
│   ├── secuencia.js          ← Secuencia RIP-FIRST: cortes numerados, reglajes, piezas liberadas
│   ├── costos.js             ← Costos/m², medida útil tras refilado, códigos SPA0001, totales de proyectos
│   ├── imagenes.js           ← Guardar/borrar imágenes base64 en public/img/<carpeta>/ (catálogo, logo, fotos de cotización)
│   ├── html-seguro.js        ← limpiarHtml(): deja solo el formato del editor (negrita, listas, alineación, color)
│   ├── cotizacion-html.js    ← Vista imprimible de la cotización (HTML del servidor)
│   ├── config.js             ← Config global cacheada (kerf=4, recorte, timeout, etiquetas, estrategia) + de Proyectos (tarifa_dia, iva_pct, ganancia_pct, RUBROS)
│   ├── middleware/            auth.js (requireAuth con originalUrl) · upload.js (multer)
│   ├── routes/
│   │   ├── auth.js            login/logout bcrypt
│   │   ├── sobras.js          CRUD sobras + refilado 4 lados + estados (disponible/reservada/utilizada/bloqueada)
│   │   ├── tableros.js        inventario de tableros completos + estados (disponible/reservada/utilizada/bloqueada)
│   │   ├── materiales.js      marca + color + grosor + veta + precio/m²
│   │   ├── marcas.js          proveedores y precios (marca_precios)
│   │   ├── colores.js         catálogo de colores
│   │   ├── muebles.js         muebles con despiece + importación Polyboard + foto PNG
│   │   ├── parametricos.js    muebles paramétricos (fórmulas Ancho/Fondo/Alto) + foto + /evaluar
│   │   ├── clientes.js        clientes (datos + facturación texto libre) + historial de trabajos
│   │   ├── insumos.js         catálogo de herrajes/eléctricos (precio de referencia + foto en img/insumos/)
│   │   ├── proyectos.js       costo de cada trabajo (varios muebles): Polyboard + insumos + estructuras + mano de obra + transporte; cotización (número, fotos, imprimir); registro (cobrado, notas, fotos del trabajo)
│   │   ├── optimizar.js       POST optimización single-color
│   │   ├── optimizar-colores.js  POST optimización multi-color (grupos por material)
│   │   ├── ordenes.js         órdenes de corte: guardar/confirmar/cancelar + vista imprimible HTML
│   │   ├── etiquetas.js       impresión de etiquetas A4/A5
│   │   ├── sesiones.js        ingreso de sobras en lote
│   │   └── config.js          endpoints de configuración
│   └── public/
│       ├── desktop.html / mobile.html / login.html
│       ├── sw.js              service worker (CACHE 'sobras-v2', red primero)
│       ├── js/  common.js (API client + dibujarPlan SVG + funciones compartidas escritorio/móvil) · desktop.js · desktop-colores.js · desktop-proyectos.js
│       │        mobile.js (vista del taller) · etiquetas-print.js · orden-imprimir.js (solo dibuja SVGs; el HTML lo genera el servidor)
│       │        cotizacion-imprimir.js (botón Imprimir de la cotización) · registro-trabajos.js (window.RT: Registro de trabajos, escritorio y móvil)
│       └── css/ style.css (tema, DEL USUARIO — NO TOCAR) · funcional.css (estilos de Claude)
│                orden-imprimir.css (impresión, tema claro) · cotizacion.css (cotización A4) · etiquetas.css · print.css
├── db/  init.sql + migrations/ (001–028, idempotentes; correr con scripts/migrar.sh)
├── scripts/  hash-password.js · migrar.sh
├── extras/   archivos personales sueltos (ignorado por git)
├── docker-compose.yml (producción) · docker-compose.dev.yml (dev local)
├── Dockerfile · Dockerfile.dev (solo Node; dev agrega postgresql-client)
└── CONTEXTO.md (este archivo)
```

## 🧠 Lógica de negocio (resumen)

- **Sobras:** medida bruta + refilado por 4 lados → `largo_util`/`ancho_util`. Código `S`+2 letras color+ID (SPA0001). Costo = área × precio/m². Estados: disponible → reservada (al guardar orden) → utilizada (al confirmar) / disponible (al cancelar). La lista de Inventario → Sobras (escritorio y móvil) NO muestra las utilizadas (tienen su subpestaña Utilizadas).
  - **Registrar uso** (3er modo junto a Ingreso libre / Sesión de ingreso): buscar sobras por código, color, material o medida ("600x400" en cualquier orden) y marcarlas como utilizadas (pide confirmación), reservarlas o liberarlas. `POST /api/sobras/:id/uso` {estado, cantidad}: si la sobra tiene varias piezas y se cambia solo una parte, se separa en una fila nueva (nuevo código) con esa cantidad y el nuevo estado.
  - Migración 027: quita la restricción vieja `chk_estado` (de la 002, solo disponible/bloqueada) que la 016 nunca eliminó; la validación queda en `sobras_estado_check`.
- **Tableros:** mismos estados que las sobras (migración 019). Reservada al guardar orden → utilizada al confirmar / disponible al cancelar. Los optimizadores solo usan tableros `disponible`. Inventario → Costos/Área (y el Resumen del móvil) NO suman sobras ni tableros utilizados.
- **Materiales:** si tienen veta, las piezas no rotan.
- **Muebles:** despiece con 4 cantos por pieza (filo + mm); `cortePieza()` resta cantos para la medida real. Importación Polyboard por posición de columnas. Foto PNG en `public/img/muebles/` (volumen Docker).
- **Paramétricos:** piezas con fórmulas (`Fondo+15`, `Ancho/2-3`) evaluadas server-side en `/api/parametricos/:id/evaluar`.
- **Optimización:** grupos por material → `rectpack-engine.optimizar(sobras, piezas, kerf, estrategia)`. Sobras/tableros con `cantidad` ×N se expanden en copias `id#1`, `id#2`… (cada copia es una hoja); el resto del sistema las mapea al id real. Estrategias: compacto (gastar chicas), expandido (preservar chicas), mixto. Luego `secuenciaPlan()` reconstruye cortes RIP-FIRST con cotas, avisos de seguridad y qué pieza libera cada corte (`c.piezas`).
- **Órdenes:** normal (`datos.plan`) o multi-color (`datos.multi_color:true, datos.planes[]`). Cada plan lleva `sobras_ids` y `tableros_ids` por separado (según `plan.modo`). Órdenes creadas ANTES de la migración 019 guardaban IDs de tableros dentro de `sobras_ids` → cancelarlas y regenerarlas. La vista imprimible (`GET /api/ordenes/:id/imprimir`) la genera el SERVIDOR: sobras a usar → checklist de piezas por mueble con foto y casillas → planos SVG (dibujados por el cliente con `dibujarPlan(plan, div, {light:true})`) → restos. Confirmar/cancelar solo toca las sobras/tableros de ESA orden. El modal de confirmar (`mostrarChecklist(ordenId, alConfirmar)` en common.js, lo usan escritorio y móvil) soporta `datos.plan` y `datos.planes` y envía sobras y tableros por separado.
- **Vista móvil (mobile.html + mobile.js, `<body class="movil">`):** barra inferior con 5 secciones. **Ingreso** = Ingreso libre o Sesión de ingreso (lista de sesiones, nueva/abrir/reabrir/borrar, contador de etiquetas y hojas, tablas de la sesión con editar/borrar, imprimir etiquetas, cerrar); el toast dice el código creado (SPA0012). **Uso** = Registrar uso (mismo buscador y endpoint que escritorio). **Sobras** = Inventario (sin utilizadas; buscar, filtrar, editar, borrar con confirmación, etiquetas de las últimas, "Mostrar más" de 30 en 30) y Utilizadas (reactivar). **Tableros** = registrar (con "medida completa"), editar, borrar, buscar; por defecto sin utilizados. **Más** = Órdenes de corte (ver vista imprimible, confirmar corte con el modal compartido, cancelar; se CREAN solo en escritorio), Resumen del inventario por material (valor y m²), Proyectos (consulta + cotización —si no tiene número se asigna, igual que al imprimir en escritorio— + «📒 Registro»: panel a pantalla completa con la tarjeta del registro; el botón atrás del celular lo cierra) y Registro (lo cobrado por año/mes y las tarjetas de los trabajos de un mes). Editar una sobra abre el formulario de Ingreso aparte y al guardar vuelve a donde estaba. Recuerda en `localStorage` (claves `sobras-m-*`) la sección, el modo, la sesión abierta y el último material. Un 401 de la API lleva al login. Optimización, muebles, materiales, marcas y la edición de proyectos quedan en escritorio: la sección Más tiene "Abrir versión de escritorio" y el escritorio muestra "📱 Móvil" en pantallas táctiles o angostas para volver.
  - **Compartido en common.js** (no duplicar): `usoCoincide(s, q)` (buscador de Registrar uso, también para tableros), `registrarUso(s, estado, n)` (confirmación + `API.usoSobra` + toast), `mostrarChecklist(ordenId, alConfirmar)`, `API.sobra(id)`, `cargarImagen` / `imagenAJpeg` / `reducirFoto` (reducir fotos antes de subirlas). Registro de trabajos: `window.RT` en registro-trabajos.js.
- **Proyectos (pestaña Proyectos, migraciones 020–026 y 028; en el móvil solo consulta, cotización y registro):** costo, ganancia e IVA de cada trabajo; NO toca el inventario. Subpestañas: Proyectos · 📒 Registro de trabajos · Clientes · Herrajes · Eléctricos · ⚙️ Ajustes. Es la vista INTERNA (costos y ganancia); lo que ve el cliente es la cotización (pestaña 📄 Cotización del proyecto).
  - **Varios muebles por proyecto** (`proyecto_muebles`, migración 022): en el editor son pestañas tipo hojas de Excel (📊 Resumen · un mueble por pestaña · + Mueble; duplicar/quitar mueble). **Por mueble:** Polyboard, herrajes, eléctricos, estructuras, días de construcción (mínimo 0.5 POR MUEBLE) e instalación, transporte. **Global del proyecto:** cliente, % de ganancia por rubro, IVA y tarifa. Las líneas (`proyecto_items`) tienen `mueble_id`. Totales del proyecto = suma de los de sus muebles (`costos.sumarTotales`). Al duplicar un mueble, sus líneas viajan con `copia_de` para conservar el precio congelado. Las columnas de costo que quedaron en `proyectos` (costo_polyboard, dias_*, transporte, *_con_iva) están OBSOLETAS (la 022 las copió a un primer mueble).
  - **Costo de cada mueble (todo SIN IVA**: el IVA de compras vuelve como crédito tributario**)** = **Polyboard** (tableros+cantos, un solo valor; viene CON IVA → ÷ (1+IVA), casilla `polyboard_con_iva`) + **herrajes** + **accesorios eléctricos** (catálogo de precios de referencia, guardados sin IVA; al cargar se puede escribir el precio de factura con IVA y se divide) + **estructuras metálicas** (líneas libres; casilla `estructuras_con_iva`) + **mano de obra** construcción e instalación (días × tarifa; pasos de 0.5, construcción mínimo 0.5, instalación puede ser 0) + **transporte**. Quitar IVA es ÷ 1.15, NO × 0.85.
  - **Ganancia por rubro** = costo del rubro × su % (`proyectos.ganancia_pct` jsonb; rubros en `config.RUBROS`). Subtotal = costo + ganancia; IVA sobre el subtotal; total con IVA. También `margen_pct` (% real sobre el precio sin IVA: 30% sobre costo = 23.08% del precio). Fórmula en `costos.totalesMueble()` + `sumarTotales()`; el editor la replica en vivo (`proTotalesMueble` / `proSumarTotales`).
  - **Precio final negociado** (`proyectos.precio_final`, CON IVA, migración 023; NULL = no hay): se escribe en el panel del total. Se le quita el IVA (÷ 1+IVA) y la diferencia de subtotal con el calculado se suma (o resta) a la ganancia: ej. calculado $790 → cobrado $850 = +$60, de los que $7.83 son IVA y +$52.17 ganancia. `costos.conPrecioFinal` → `totales.final` {total, subtotal, iva, ganancia, ajuste, margen_pct, negociado}. Listas de proyectos y clientes usan `totales.final` (lo cobrado); si el precio final deja pérdida se muestra en rojo.
  - **Cotización para el cliente** (migración 024; pestaña **📄 Cotización** del proyecto): un bloque por mueble con **foto** (una; `proyecto_muebles.cot_foto`, en `public/img/cotizaciones/`, se sube al guardar), **descripción** con el editor Quill (`cot_descripcion`, HTML limpio) y **precio CON IVA** (`cot_precio`; vacío = sugerido: total del mueble o reparto proporcional del precio final negociado, `costos.preciosCotizacion`). Total = suma de precios; subtotal = total ÷ (1+IVA). **Tiempo de entrega** y **condiciones de pago** (HTML) por proyecto (`proyectos.cot_tiempo_entrega/cot_condiciones`), propuestos desde Ajustes. **Número** automático (`cot_numero_seq`) que se asigna la primera vez que se imprime (`POST /api/proyectos/:id/cotizacion/numero`). Vista imprimible `GET /api/proyectos/:id/cotizacion/imprimir` (generada en el servidor por `cotizacion-html.js`; NO muestra costos, Polyboard, días ni ganancia; se guarda como PDF desde el navegador). Antes de imprimir el editor siempre guarda.
  - **Control de calidad del despiece** (migraciones 025–026; pestaña **✅ Control n/m** del proyecto): **UNO POR PROYECTO** (todos los muebles juntos): casillas de revisión (`proyectos.qc_checks` = { id del punto: 'YYYY-MM-DD' }), observaciones (`proyectos.qc_notas`) y **archivos del despiece** de respaldo (`proyecto_archivos`, ligados al proyecto; cualquier formato, máx 10 MB, varios). Los archivos se suben al momento (el proyecto debe estar guardado; `POST /api/proyectos/:id/archivos?nombre=…`, cuerpo binario) a `public/uploads/despieces/` (volumen de Docker, NO estático) y se descargan con sesión por `GET /api/proyectos/archivos/:id`; se borran del disco al quitar el archivo o el proyecto (quitar un mueble NO los borra). Los puntos se definen en Ajustes (`config.qc_items` = [{id, texto}] en orden; por defecto 7: formas principales, prioridades en armado, medidas principales, fondos y voladizos, distancias en cajones y puertas, filos, colores de material y de cantos). Avance `costos.avanceQc` → `p.qc` {hechos, total}; la lista de proyectos muestra "control n/m" o "✓ despiece revisado". `proyecto_muebles.qc_checks/qc_notas` (de la 025) quedaron OBSOLETAS: la 026 pasó al proyecto los puntos marcados en TODOS sus muebles y juntó las observaciones.
  - **Registro de trabajos** (migración 028): casilla **«culminado y cobrado»** = `proyectos.cobrado_fecha` (NULL = no; el mes de esa fecha es donde se contabiliza). Se marca en la columna **Cobrado** de la lista de proyectos (fecha de hoy), en la hoja **📒 Registro** del editor o en la tarjeta del trabajo (ahí se cambia la fecha). **Lo cobrado = precio final del proyecto** (`totales.final`: el negociado o, si no hay, el calculado), CON IVA; la ganancia es la de ese precio final. La subpestaña **📒 Registro de trabajos** muestra por año una tabla de 12 meses (trabajos, cobrado c/IVA, IVA, sin IVA, costo, ganancia, margen = ganancia/precio sin IVA) con el total del año; clic en un mes filtra la lista de trabajos. Cada trabajo tiene una tarjeta (`RT.tarjeta` en registro-trabajos.js, la misma en escritorio y móvil) con la fecha de cobro, **notas del trabajo realizado** (`proyectos.registro_notas`, se guardan solas al dejar de escribir) y **fotos** (`proyecto_fotos`: varias, máx 100 por proyecto; el navegador las reduce a 1600 px JPEG + miniatura de 360 px). Todo se guarda AL MOMENTO por `PUT /api/proyectos/:id/registro` {cobrado_fecha?, registro_notas?} y `POST /api/proyectos/:id/fotos` {foto, mini}, NO con «Guardar» del editor (el PUT del proyecto no toca estos campos). Las fotos van a `public/uploads/trabajos/` (volumen de Docker, NO estático: son de casas de clientes) y se ven con sesión por `GET /api/proyectos/fotos/:id[?mini=1]` (caché privada de 7 días; no cuentan para el rate-limit de la API); se borran del disco al quitarlas o al borrar el proyecto. Visor a pantalla completa (‹ ›, deslizar, Esc).
  - **Proyectos → ⚙️ Ajustes** (claves en tabla config): `tarifa_dia` ($25), `iva_pct` (15), `ganancia_pct` (30% en cada rubro). Tarjeta **Cotizaciones**: encabezado de la empresa (`cot_empresa_nombre/ruc/direccion/telefono/correo`), logo (`cot_logo`, en `public/img/empresa/`, `POST/DELETE /api/config/logo`), `cot_tiempo_entrega` y `cot_condiciones` por defecto. Tarjeta **Control de calidad del despiece**: lista de puntos editable (agregar, quitar, reordenar). Se copian a cada proyecto nuevo; en el proyecto se ajustan los % (según el cliente). La tarifa ya NO está en los Ajustes generales.
  - **Congelado:** al agregar un herraje/eléctrico se copian nombre, marca, unidad y precio a `proyecto_items`; el precio se edita solo en el catálogo y los proyectos guardados no cambian. Igual con `tarifa_dia` e `iva_pct`. `POST /api/proyectos/:id/actualizar-precios` trae precios del catálogo, tarifa e IVA actuales (los % de ganancia no se tocan). Al guardar, el servidor ignora precios enviados para herrajes/eléctricos y las líneas existentes conservan su id.
  - **Clientes:** cada proyecto pertenece a un cliente (obligatorio). Un cliente con trabajos no se puede borrar. "Datos de facturación" es texto libre.
  - Borrar un insumo del catálogo no afecta a los proyectos (la línea guarda su copia; `insumo_id` queda NULL).
- **Nombres de piezas:** `Mueble 1/2·Pieza` (copia i/N). Los prefijos se usan para agrupar el checklist y buscar la foto (emparejamiento normalizado: sin 🧮, sin `(medidas)`, sin `×N`).
- **Cantos en SVG:** `window.CANTOS_OPT[nombrePieza] = cantos` antes de dibujar.

## ⚠️ Reglas de trabajo

- **NO tocar `src/public/css/style.css`** (tema del usuario). Estilos nuevos van en `funcional.css` (los del móvil con prefijo `m-` o bajo `.movil`).
- No inventar funciones de API: verificar contra `common.js` (ej: `API.parametricos()`, `API.patchSobra()`).
- Cambios de esquema: nueva migración `db/migrations/NNN_*.sql` idempotente.
- No borrar historial de git (nada de force push).
- Escapar HTML server-side con `esc()` en ordenes.js.
- El service worker es red-primero; al cambiar su estrategia, subir la versión de `CACHE`.

## 🚀 Despliegue

**VPS:** app en `~/apps/sobras`, contenedor `sobras`, red `servicios_default`, Nginx proxy a 127.0.0.1:3600 (`client_max_body_size 12M`). Volúmenes: `./src/public/img` y `./src/public/uploads` (ahí viven las fotos — sobreviven rebuilds).

**Flujo de cada cambio:**
1. Editar en Windows (carpeta OneDrive del proyecto).
2. `node --check archivo.js` para sintaxis.
3. Commit + push:
   ```powershell
   git add <archivos>
   git commit -m "mensaje"
   git push        # ¡no olvidar! (si el VPS no ve cambios, suele ser esto)
   ```
4. En el VPS:
   ```bash
   cd ~/apps/sobras
   git pull
   bash scripts/migrar.sh          # solo si hubo migraciones nuevas
   docker compose up -d --build
   docker logs --tail 5 sobras     # debe decir "Sobras escuchando en :3600"
   ```
5. Navegador: F5 (el SW red-primero ya no retiene versiones viejas).

**Cambios hechos desde una sesión de Claude en la nube:** quedan en una rama `claude/...`, no en `main`, así que en el paso 4 el `git pull` va con el nombre de esa rama: `git pull origin claude/<rama>` (el resto igual). Así se aplicó la pestaña Proyectos (rama `claude/festive-dijkstra-ej1jdr`).

**Instalación desde cero:** crear base `sobras` en el Postgres compartido, clonar el repo, `cp .env.example .env` (PGHOST=servicios-postgres-n8n-1, PGUSER=n8n, PGPASSWORD real, PGDATABASE=sobras, SESSION_SECRET aleatorio), generar hash con `scripts/hash-password.js` y pegarlo en `db/init.sql`, cargar `init.sql` en la base, `docker compose up -d --build`.

**Dev local (necesita Docker instalado):** `docker compose -f docker-compose.dev.yml up -d` → http://localhost:3600 (David / sobras_dev). En la PC Windows actual NO hay Docker; se prueba directo en el VPS.

**Backup DB:**
```bash
docker exec servicios-postgres-n8n-1 pg_dump -U n8n sobras > backup.sql
```
**Backup de archivos** (el `pg_dump` NO los incluye): despieces subidos, fotos de los trabajos realizados (`uploads/trabajos`), fotos de muebles/catálogo/cotizaciones y logo.
```bash
tar czf archivos-sobras.tgz -C ~/apps/sobras/src/public uploads img
```

## 🔧 Pendientes

- Proyectos: **gastos generales** (luz, arriendo, discos, lija, cola…) como % aparte; por ahora los cubre la ganancia.
- Botón "ejecutar proyecto" que consuma las sobras usadas al cortar (feature pedida).
- Limpieza de ~200 estilos inline menores restantes en desktop.js/html.
- favicon.ico (404 inofensivo en el navegador).
- Mejora del algoritmo de optimización (discusión pendiente).
