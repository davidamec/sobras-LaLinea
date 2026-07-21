# CONTEXTO.md — Proyecto Sobras (La Línea)

## 🪚 ¿Qué es?

Optimizador de cortes de melamina 2D guillotine. El usuario ingresa sobras (retazos de melamina), piezas a cortar, y el sistema calcula el plan de corte óptimo usando **opcut 0.4.16** como motor.

## 🏗️ Stack

- **Backend:** Node.js 20 + Express
- **DB:** PostgreSQL (contenedor compartido `servicios-postgres-n8n-1`)
- **Motor corte:** Motor JS propio `rectpack-engine.js` (best-fit + MaxRects guillotine)
- **Frontend:** HTML/CSS/JS vanilla, vista móvil + escritorio separadas
- **Seguridad:** helmet + CSP + rate-limit + zod + bcrypt + express-session
- **Deploy:** Docker Compose → Nginx → `sobras.electrodrone.net:3600`
- **PWA:** Instalable, service worker + manifest

## 📁 Estructura clave

```
sobras/
├── src/
│   ├── index.js              ← Express + helmet + sesiones + rate-limit (puerto 3600)
│   ├── db.js                 ← Pool pg + SET TIME ZONE America/Guayaquil
│   ├── opcut.js              ← Puente Node→opcut (legacy, reemplazado por rectpack-engine.js)
│   ├── rectpack-engine.js     ← Motor JS propio: best-fit + MaxRects + guillotine
│   ├── config.js             ← Config global cacheada (kerf=4, recorte, timeout=60s, etiquetas)
│   ├── costos.js             ← Cálculo de costos/m², medidas útiles post-refilado, códigos SPA0001
│   ├── secuencia.js          ← Reconstrucción RIP-FIRST: cortes al hilo + transversales + reglajes
│   ├── middleware/
│   │   ├── auth.js           ← requireAuth / authOrApiKey (token Bearer)
│   │   └── upload.js         ← Multer 10MB, 10 archivos max
│   ├── routes/
│   │   ├── auth.js           ← Login/logout con bcrypt
│   │   ├── sobras.js         ← CRUD sobras con refilado (4 lados), costos y códigos
│   │   ├── tableros.js       ← Inventario de tableros completos (compras)
│   │   ├── materiales.js     ← Catálogo: marca + color + grosor + veta + precio/m²
│   │   ├── marcas.js         ← Catálogo: precios por proveedor/lugar (marca_precios)
│   │   ├── colores.js        ← Lista de colores del catálogo
│   │   ├── muebles.js        ← Muebles con despiece + importación Polyboard (xlsx/csv)
│   │   ├── optimizar.js      ← Endpoint POST de optimización single-color
│   │   ├── optimizar-colores.js ← Endpoint POST de optimización multi-color
│   │   ├── etiquetas.js      ← Impresión de etiquetas A4/A5 con layout configurable
│   │   ├── sesiones.js       ← Ingreso en lote de sobras con conteo de etiquetas
│   │   └── config.js         ← Endpoints CRUD de configuración global
│   └── public/
│       ├── desktop.html / mobile.html / login.html
│       ├── js/
│       │   ├── common.js     ← API client, helpers compartidos
│       │   ├── desktop.js    ← Lógica completa de la vista escritorio
│       │   ├── desktop-colores.js ← Lógica de Corte en Colores
│       │   ├── mobile.js     ← Vista móvil adaptada
│       │   ├── etiquetas-print.js ← Ventana de impresión de etiquetas
│       │   ├── orden-imprimir.js ← Vista de impresión de órdenes
│       ├── css/              ← base.css, tema.css, funcional.css, etiquetas.css, print.css
│       └── img/              ← logos, favicon
├── db/
│   ├── init.sql              ← Esquema completo + seed usuario David
│   └── migrations/           ← 14 migraciones (001 a 014)
├── scripts/                  ← hash-password.js, migrar.sh
├── docker-compose.yml        ← Producción (red servicios_default)
├── docker-compose.dev.yml    ← Desarrollo local autocontenido
├── Dockerfile                ← node:20-slim + Python + opcut
├── Dockerfile.dev            ← Desarrollo (+ postgresql-client)
└── docker-entrypoint-dev.sh  ← Init: PG + esquema + migraciones + seed usuario
```

---

## 🧠 LÓGICA DE NEGOCIO DETALLADA

### 1. SOBRAS (retazos de melamina)

Cada sobra tiene:
- **material_id** → se desnormaliza color y grosor al guardar
- **largo × ancho** (mm) — medida BRUTA del retazo
- **refilado por 4 lados** (izq/der/sup/inf en mm) → restan del largo/ancho bruto para obtener `largo_util` y `ancho_util`
- **estado:** disponible / bloqueada (manual)
- **código:** S + 2 letras color + ID = ej. SPA0001
- **costo:** área(m²) × precio_m² del material

### 2. MATERIALES

- **Marca** + **Color** + **Grosor** (mm) + **Veta** (sí/no) + **Precio/m²**
- Si tiene veta → las piezas NO rotan (la veta tiene dirección)
- Se cargan en un mapa global (`window.MATERIALES`) para selectores

### 3. MARCAS (proveedores)

- Tabla `marcas` con precios por proveedor: `marca_precios(lugar, precio_m2, notas)`
- Al optimizar se selecciona la marca del material para costear

### 4. MUEBLES (proyectos reutilizables)

#### Creación manual
- Nombre + lista de piezas (despiece)
- Cada pieza: nombre, largo, ancho, cantidad, material, rota (checkbox), **4 cantos** (2 largo + 2 ancho)
- Cada canto: filo (texto) + mm (espesor)
- `cortePieza()` → resta el espesor de cantos para obtener la medida REAL de corte

#### Importación Polyboard (.xlsx/.csv)
- Lee columnas por posición (formato fijo de Polyboard):
  - Col 0: N°, Col 2: mueble, Col 3: pieza, Col 4-5: largo/ancho (cm→mm)
  - Col 6: cant, Col 7: material, Col 8: espesor (cm→mm), Col 9: veta
  - Col 10-17: 4 pares (filo, espesor cm→mm)
  - Pares 1-2 (cols 10-13) = cantos del ANCHO (amarillo)
  - Pares 3-4 (cols 14-17) = cantos del LARGO (verde)
- `mapearMateriales()` → empareja "Marca Color" + grosor con el catálogo
  - Si encuentra → asigna `material_id`
  - Si NO → devuelve `faltan_mapear` para que el usuario los cree

### 5. OPTIMIZACIÓN (el corazón)

#### Flujo completo

```
Usuario selecciona:
  1. Material (color + grosor) → filtra sobras de ESE material
  2. Piezas sueltas (nombre, largo, ancho, cant, rota)
  3. Muebles cargados (opcional, se suman a las piezas sueltas)
     ↓
POST /optimizar { material_id, piezas, kerf }
     ↓
opcut.js::optimizar():
  1. Valida que cada pieza quepa en ALGUNA sobra
  2. Preselección por MEJOR AJUSTE (opcional, si recorte activo)
  3. Invoca opcut calculate --method forward_greedy_native|forward_greedy
  4. Si falla → reintenta con TODAS las sobras
  5. Si timeout → error con sugerencia
     ↓
opcut devuelve JSON con:
  - used: [{panel, item, x, y, rotate}]
  - unused: [{panel, width, height, x, y}]
  - params.panels, params.items
     ↓
secuenciaPlan():
  - Reconstruye cortes RIP-FIRST (al hilo primero, luego transversales)
  - Calcula reglajes: cotas para guía paralela y tope de ingletes
  - Avisos de seguridad: bloques de empuje, barras, mesa extensible
     ↓
Respuesta al frontend:
  - sobras_usadas, colocaciones, restos
  - aprovechamiento_pct
  - secuencia: { sobra_id: { feed, cortes:[{n, eje, tipo, cota, herramienta, seg, avisos}] } }
  - reglajes: { guia:[{cota,veces}], tope:[{cota,veces}] }
```

#### Algoritmo de opcut
- **forward_greedy:** coloca piezas una por una en la mejor posición disponible
- **min_initial_usage=true:** usa la menor cantidad de paneles posible
- **cut_width=kerf:** ancho de sierra (default 4mm)
- **can_rotate:** respeta si la pieza tiene veta (no rota)

#### Recorte (optimización de velocidad)
- Si activo → opcut solo ve las N mejores sobras (mejor ajuste por área sobrante)
- Si inactivo → ve TODAS las sobras (más preciso pero más lento)
- Configurable: `cfg-recorte` (checkbox) + `cfg-recorte-max` (default 60)

### 6. ETIQUETAS

- Se imprimen para las piezas de una sesión de ingreso
- Layout configurable: ancho/alto etiqueta, orientación, columnas, márgenes
- Código de pieza + dimensiones + material + fecha
- Vista previa en pantalla + ventana de impresión dedicada

### 7. SESIONES

- Ingreso en lote: múltiples sobras del mismo material en una sesión
- Conteo automático de etiquetas necesarias
- Las sobras creadas en sesión heredan `sesion_id`

---

## ✅ Estado actual

- **App corriendo en VPS:** `https://sobras.electrodrone.net`
- **Repo GitHub:** `https://github.com/davidamec/sobras-LaLinea.git`
- **Rama:** `main`
- **Entorno dev local:** `docker compose -f docker-compose.dev.yml up -d`
  - App: `http://localhost:3600` (David / sobras_dev)
  - PostgreSQL dev: puerto 5433

## 🔄 Flujo de trabajo

1. Editar código en `~/Dev/Proyectos_Claude/src/`
2. Verificar sintaxis: `node --check archivo.js`
3. Reiniciar Docker local: `docker restart sobras-dev-app`
4. Mostrar diff a David
5. Commit + push a GitHub
6. Deploy en VPS: `git pull && docker compose up -d --build`

## ⚠️ Reglas

- No borrar historial de git (force push)
- Probar cambios en Docker local antes de deploy al VPS
- No tocar `~/.local/share/omarchy/` (solo lectura)
- Archivos de Windows (CRLF) → `.gitattributes` los normaliza

---

## 🔧 Tareas pendientes

- Mejora del algoritmo de optimización (pendiente de discusión)

## 📝 Sesión 2026-07-17 — Corte en Colores + Fixes (ClawX + David)

### 🎨 Funcionalidad nueva: Corte en Colores (multi-color)

Permite optimizar muebles donde distintas piezas son de distintos materiales/colores.

**Archivos nuevos:**
- `src/public/js/desktop-colores.js` — Lógica frontend completa
- `src/routes/optimizar-colores.js` — Endpoint `POST /api/optimizar/colores`

**Archivos modificados:**
- `src/public/desktop.html` — Sub-pestaña "Colores" con selectores de mueble, paramétricos, piezas sueltas
- `src/public/js/desktop.js` — Registro `subOpt='colores'`, `verOrdenColores()`, `renderSubOpt()`
- `src/index.js` — Montaje de ruta `/api/optimizar/colores`
- `src/routes/ordenes.js` — Nuevo endpoint `POST /api/ordenes/colores` + cancelación multi-color
- `src/routes/muebles.js` — Nuevo endpoint `GET /api/muebles/:id`
- `src/public/js/common.js` — `API.mueble(id)`, `API.guardarOrdenColores(d)`

**Flujo:**
1. Usuario carga mueble(s) con colores asignados por pieza
2. También puede cargar paramétricos con colores y piezas sueltas con color
3. Al optimizar → `POST /api/optimizar/colores` recibe grupos de piezas por `material_id`
4. Cada grupo se optimiza por separado usando el motor existente (sobras o tableros nuevos)
5. Resultados se muestran agrupados por color con SVG individual
6. Un solo botón "💾 Guardar orden (N colores)" guarda todo en una orden

### 📦 Órdenes multi-color

- **Endpoint:** `POST /api/ordenes/colores`
- **Estructura:** `datos.multi_color: true` + `datos.planes[]` (array con plan por color)
- **Ver orden:** `verOrdenColores()` — resumen de tableros/sobras + piezas por color + SVG por color + restos
- **Impresión:** Plantilla HTML adaptada con secciones por color, soporta multi-color y normal
- **Cancelar:** Libera sobras de TODOS los planes (usa `d.planes[].sobras_ids`)
- **Flujo normal intacto:** Sin cambios en `guardarOrdenCorte()`, `POST /api/ordenes`, `verOrden()`, impresión normal

### 🐛 Bugs arreglados en esta sesión

1. **API.mueble(id) no existía** → Agregado endpoint `GET /api/muebles/:id` + `API.mueble(id)` en common.js
2. **Select de colores en blanco** en acordeón de paletas → `mkColorSel()` y `mkCantoSel()` aplican color sincrónicamente (sin setTimeout); `refrescarDropdownsPiezas()` re-aplica color después de reconstruir
3. **opt() no definida** en desktop-colores.js → Reemplazada por `mkOpt()` local
4. **API.listarParametricos()** → nombre correcto es `API.parametricos()`
5. **window.MATERIALES no cargado** al abrir pestaña Colores → Se carga automáticamente en `cargarOcMuebles()` y `editarPar()`
6. **usar_tableros not defined** → Variable `usarTableros` (camelCase) vs shorthand `usar_tableros` → `usar_tableros: usarTableros`
7. **Boton ✕ dentro de `<summary>`** (a11y) → Movido fuera del summary
8. **Medidas default de paramétricos** → Se auto-llenan al seleccionar en dropdown de colores
9. **Material en preview de paramétricos** → Columna Material agregada en tabla de preview + `leerPiezasPreview()` incluye `material_id` + `addParPieza()`/`leerParPiezas()` soportan `materialId`
10. **Liberar/Reactivar sobras** → `API.editarSobra()` no existe → `API.patchSobra()`
11. **Cancelar orden multi-color** → No liberaba sobras (faltaba `sobras_ids` en `datos.planes[].sobras_ids`)
12. **Cantidad de muebles** → Al cargar con cantidad >1, ahora multiplica las cantidades de piezas en vez de crear copias del acordeón

### 🎨 Cambios de UI

- **Layout vertical:** Eliminado `grid2`, inputs arriba, plan de corte abajo (en "Nuevo corte" y "Colores")
- **Tablas compactas:** Clase `.tbl-piezas` con fuente 12px, columnas reducidas, checkboxes chicos
- **Acordeones:** CSS para `.mue-cargado table` con fuente 12px y selects compactos
- **Impresión:** Fondo blanco forzado en toda `.oc-page`, incluye elementos multi-color

### 📝 Reglas nuevas a recordar

- **Órdenes multi-color:** `datos.multi_color: true`, `datos.planes[]` con `sobras_ids` incluido en cada plan
- **Cancelación:** Busca `sobras_ids` en `d.sobras_ids` (normal) o `d.planes[].sobras_ids` (multi-color)
- **API.mueble(id)** devuelve un mueble individual con sus piezas (útil para colores)
- **No inventar funciones** — siempre verificar contra common.js (ej: `API.parametricos()`, no `API.listarParametricos()`)
- **CSS impresión:** Usar selectores `[id^="oc-plan-"]` para cubrir divs multi-color (`oc-plan-0`, `oc-plan-1`, etc.)
- **Cantos y colores en SVG:** `dibujarPlan(plan, div, { light: true })` genera SVG con clase `.svg-light`

_Última actualización: 2026-07-21 por ClawX_

---

## 📝 Sesión 2026-07-18 — UI: Fotos en muebles cargados + Labels + Mueble de origen

### 🖼️ Miniaturas más grandes en listas de muebles
- 40×30px → 64×48px → 96×72px centrada con `margin:0 auto`

### 🏷️ Labels fijos en panel de actualización paramétricos
- Reemplazados placeholders por `<label>` fijos arriba de cada input
- "Ancho (frente)", "Fondo (prof.)", "Alto"
- Aplicado en Nuevo corte y Corte en colores

### 🖼️ Foto del mueble a la izquierda de la tabla
- Layout flex: foto (120×90px) a la izquierda, tabla de piezas a la derecha
- Foto centrada verticalmente con `align-items:center`
- Se guarda `foto` en `mueblesCargados` y `ocMueblesCargados`
- Si no hay foto, no se muestra nada

### 🔧 Unificar UI entre Nuevo corte y Corte en colores
- Botón eliminar fuera del `<summary>` en ambos modos (accesibilidad)
- Panel de actualización idéntico visualmente
- Tablas `.tbl-piezas` compactas en ambos
- Eliminar ya no usa botón "×" suelto sino "✕ Eliminar"

### Verificación: kerf en nuevo motor
- El kerf (ancho de sierra) está correctamente integrado en `rectpack-engine.js`
- Se suma a `pw+kerf, ph+kerf` al buscar/colocar espacio
- Flujo: Cliente → endpoint → rectpack-engine.optimizar(sobras, piezas, kerf, estrategia)

---

## 📝 Sesión 2026-07-19 — Piezas con mueble de origen + Resumen utilizadas

### 🏷️ Identificación de mueble en piezas del corte
- Las piezas ahora incluyen el nombre del mueble: `Escritorio 1/2·Lateral`
- Cada copia del mueble se expande por separado con sufijo `1/N`, `2/N`
- Si solo hay 1 copia, no se muestra sufijo: `Escritorio·Lateral`
- Piezas sueltas mantienen su nombre original
- Se quitó la multiplicación `p.cantidad * cant` al cargar muebles (ahora se itera por copia)
- Aplicado en Nuevo corte y Corte en colores

### 📊 Resumen de sobras utilizadas en Costos y Área
- Las sobras con estado `'utilizada'` ya se excluían del cálculo (✅ correcto)
- Nueva sección: "🔸 Ya utilizadas: N sobra(s) — $X.XX" en Costos
- Nueva sección: "🔸 Ya utilizadas: N sobra(s) — X.XX m²" en Área

### 🐛 Fix: medidas paramétricas no se actualizaban
- En Corte en colores: `if (!g('oc-par-ancho').value)` → solo cambiaba si vacío
- En Nuevo corte: mismo bug con `if (!g('o-par-ancho').value)`
- Fix: siempre reemplazar valores al seleccionar otro paramétrico

### 🐛 Fix: Error 400 al optimizar (límite de nombre)
- El schema zod tenía `nombre: z.string().max(60)`
- Con el nuevo formato `Escritorio 1/3·Lateral Izquierdo Superior` se excedía
- Subido a `max(200)` en ambos endpoints (optimizar.js y optimizar-colores.js)

### 🎨 Mensajes de error específicos al optimizar
- En vez de "Sin resultados" genérico, ahora muestra tarjeta por material:
  - "⚠️ Materiales sin solución: Sin marca · Blanco · 18mm → La pieza X no cabe..."
- Los planes exitosos se muestran debajo de las advertencias

---

## 📝 Sesión 2026-07-20 — Fotos en impresión + Filos en colores

### 🖼️ Sección "Muebles a realizar" en impresión de órdenes
- Fotos de cada mueble (120×90px) con nombre debajo, o placeholder "Sin foto"
- Renderizado en servidor para multi-color, en JS para órdenes normales
- `guardarOrdenCorte()` y `guardarOrdenColores()` incluyen `muebles` en `datos`
- Schema de colores actualizado para aceptar `muebles: []`
- ⚠️ Solo funciona en órdenes nuevas (las viejas no tienen `muebles` guardado)

### 🐛 Fix: filos (cantos) no aparecían en Corte en colores
- Faltaba `window.CANTOS_OPT[nombre] = p.cantos` al recolectar piezas en colores
- También faltaba `window.CANTOS_OPT = {}` al inicio de la optimización
- `dibujarCantosPieza()` buscaba en `CANTOS_OPT` y no encontraba nada

---

## 📝 Sesión 2026-07-17 (tarde/noche) — UI, Fotos, Pasteles (sesión perdida)

> ⚠️ Esta sesión se cerró inesperadamente. El trabajo se recuperó de los commits de git.

### 🖼️ Foto de mueble (PNG) — commit `d5dcad5`

Permite subir una foto PNG a cada mueble (normal y paramétrico).

**Archivos modificados:**
- `db/migrations/018_mueble_foto.sql` — Columna `foto` (BYTEA) en `muebles` y `muebles_parametricos`
- `src/routes/muebles.js` — Endpoint `POST /api/muebles/:id/foto` (recibe PNG, guarda en `public/img/muebles/`)
- `src/routes/parametricos.js` — Endpoint `POST /api/parametricos/:id/foto`
- `src/public/desktop.html` — Input file con previsualización en formularios de edición
- `src/public/js/desktop.js` — Miniatura en listas de muebles y paramétricos, handler de carga
- `src/public/js/common.js` — `API.subirFotoMueble(id, file)` y `API.subirFotoParametrico(id, file)`

### 📊 Pasteles en Costos y Área — commits `9b15b6f`, `0622136`, `40dc0fa`

- **Pastel Sobras vs Tableros:** segunda tarjeta en Inventario → Costos y en Inventario → Área mostrando la proporción de valor/área entre sobras y tableros
- **Pasteles separados por material:** el genérico verde vs azul se reemplazó por dos pasteles independientes (sobras por material + tableros por material) usando la paleta de colores real
- **Layout final:** 4 tarjetas en grid2: tabla + pastel total + pastel sobras + pastel tableros, con layout flex de 2 columnas (tabla izquierda, pasteles apilados derecha)

### 🔧 Fixes y mejoras — commit `3ca1dc2`

- **Actualizar medidas de paramétricos conserva configuración:** al cambiar Ancho/Fondo/Alto de un paramétrico cargado, ahora se hace merge — solo se actualizan largo/ancho desde la fórmula, conservando `material_id`, cantos y `puede_rotar` que el usuario ya configuró
- **dotenv** agregado en `index.js`
- **opcut** ahora usa `py -m opcut` en Windows (compatibilidad multiplataforma)

---

### Backup DB

```bash
# Dumpear
docker exec servicios-postgres-n8n-1 pg_dump -U n8n sobras > /tmp/backup.sql
# Copiar al contenedor
docker cp /tmp/backup.sql sobras:/app/src/public/js/backup.txt
# Descargar: https://sobras.electrodrone.net/js/backup.txt
# Limpiar
rm /tmp/backup.sql && docker exec sobras rm /app/src/public/js/backup.txt
```
