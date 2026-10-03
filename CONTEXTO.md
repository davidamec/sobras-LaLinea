# CONTEXTO.md — Proyecto Sobras (La Línea)

> Archivo único de contexto: qué es, cómo funciona, cómo se despliega.
> Actualizado: 2026-10-03 (pestaña Proyectos).

## 🪚 ¿Qué es?

Optimizador de cortes de melamina 2D guillotine. El usuario registra sobras (retazos) y tableros, define piezas o muebles a cortar, y el sistema calcula el plan de corte óptimo con un motor propio en JavaScript, genera órdenes de corte imprimibles y lleva el inventario con costos.

## 🏗️ Stack

- **Backend:** Node.js 20 + Express (puerto 3600)
- **DB:** PostgreSQL (contenedor compartido `servicios-postgres-n8n-1`, base `sobras`, usuario `n8n`)
- **Motor de corte:** `src/rectpack-engine.js` — JS puro, Best-Fit + MaxRects guillotine (reemplazó a opcut/Python; el Dockerfile ya no instala Python)
- **Frontend:** HTML/CSS/JS vanilla; vistas móvil y escritorio separadas; PWA (service worker RED-primero desde v2)
- **Seguridad:** helmet + CSP + rate-limit + zod + bcrypt + express-session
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
│   ├── config.js             ← Config global cacheada (kerf=4, recorte, timeout, etiquetas, estrategia, tarifa_dia)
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
│   │   ├── proyectos.js       costo de cada trabajo: Polyboard + insumos + estructuras + mano de obra + transporte
│   │   ├── optimizar.js       POST optimización single-color
│   │   ├── optimizar-colores.js  POST optimización multi-color (grupos por material)
│   │   ├── ordenes.js         órdenes de corte: guardar/confirmar/cancelar + vista imprimible HTML
│   │   ├── etiquetas.js       impresión de etiquetas A4/A5
│   │   ├── sesiones.js        ingreso de sobras en lote
│   │   └── config.js          endpoints de configuración
│   └── public/
│       ├── desktop.html / mobile.html / login.html
│       ├── sw.js              service worker (CACHE 'sobras-v2', red primero)
│       ├── js/  common.js (API client + dibujarPlan SVG) · desktop.js · desktop-colores.js · desktop-proyectos.js
│       │        mobile.js · etiquetas-print.js · orden-imprimir.js (solo dibuja SVGs; el HTML lo genera el servidor)
│       └── css/ style.css (tema, DEL USUARIO — NO TOCAR) · funcional.css (estilos de Claude)
│                orden-imprimir.css (impresión, tema claro) · etiquetas.css · print.css
├── db/  init.sql + migrations/ (001–020, idempotentes; correr con scripts/migrar.sh)
├── scripts/  hash-password.js · migrar.sh
├── extras/   archivos personales sueltos (ignorado por git)
├── docker-compose.yml (producción) · docker-compose.dev.yml (dev local)
├── Dockerfile · Dockerfile.dev (solo Node; dev agrega postgresql-client)
└── CONTEXTO.md (este archivo)
```

## 🧠 Lógica de negocio (resumen)

- **Sobras:** medida bruta + refilado por 4 lados → `largo_util`/`ancho_util`. Código `S`+2 letras color+ID (SPA0001). Costo = área × precio/m². Estados: disponible → reservada (al guardar orden) → utilizada (al confirmar) / disponible (al cancelar).
- **Tableros:** mismos estados que las sobras (migración 019). Reservada al guardar orden → utilizada al confirmar / disponible al cancelar. Los optimizadores solo usan tableros `disponible`.
- **Materiales:** si tienen veta, las piezas no rotan.
- **Muebles:** despiece con 4 cantos por pieza (filo + mm); `cortePieza()` resta cantos para la medida real. Importación Polyboard por posición de columnas. Foto PNG en `public/img/muebles/` (volumen Docker).
- **Paramétricos:** piezas con fórmulas (`Fondo+15`, `Ancho/2-3`) evaluadas server-side en `/api/parametricos/:id/evaluar`.
- **Optimización:** grupos por material → `rectpack-engine.optimizar(sobras, piezas, kerf, estrategia)`. Sobras/tableros con `cantidad` ×N se expanden en copias `id#1`, `id#2`… (cada copia es una hoja); el resto del sistema las mapea al id real. Estrategias: compacto (gastar chicas), expandido (preservar chicas), mixto. Luego `secuenciaPlan()` reconstruye cortes RIP-FIRST con cotas, avisos de seguridad y qué pieza libera cada corte (`c.piezas`).
- **Órdenes:** normal (`datos.plan`) o multi-color (`datos.multi_color:true, datos.planes[]`). Cada plan lleva `sobras_ids` y `tableros_ids` por separado (según `plan.modo`). Órdenes creadas ANTES de la migración 019 guardaban IDs de tableros dentro de `sobras_ids` → cancelarlas y regenerarlas. La vista imprimible (`GET /api/ordenes/:id/imprimir`) la genera el SERVIDOR: sobras a usar → checklist de piezas por mueble con foto y casillas → planos SVG (dibujados por el cliente con `dibujarPlan(plan, div, {light:true})`) → restos. Confirmar/cancelar solo toca las sobras/tableros de ESA orden. El modal de confirmar (`mostrarChecklist` en desktop.js) soporta `datos.plan` y `datos.planes` y envía sobras y tableros por separado.
- **Proyectos (pestaña Proyectos, solo escritorio, migración 020):** costo de insumos de cada trabajo; NO toca el inventario. Total = **Polyboard** (tableros+cantos en un solo valor que da Polyboard) + **herrajes** + **accesorios eléctricos** (ambos de un catálogo de precios de referencia, sin stock) + **estructuras metálicas** (líneas libres del proyecto) + **mano de obra** construcción e instalación (días × tarifa; pasos de 0.5, construcción mínimo 0.5, instalación puede ser 0) + **transporte** (valor fijo). Fórmula en `costos.totalesProyecto()` (el editor la replica en vivo).
  - **Precios congelados:** al agregar un herraje/eléctrico se copian nombre, marca, unidad y precio a `proyecto_items`; el precio se edita solo en el catálogo y los proyectos guardados no cambian. Igual con `tarifa_dia` (se toma de Ajustes al crear el proyecto). `POST /api/proyectos/:id/actualizar-precios` trae los precios y la tarifa actuales. Al guardar, el servidor ignora precios enviados para herrajes/eléctricos y las líneas existentes conservan su id.
  - **Clientes:** cada proyecto pertenece a un cliente (obligatorio). Un cliente con trabajos no se puede borrar. "Datos de facturación" es texto libre.
  - Borrar un insumo del catálogo no afecta a los proyectos (la línea guarda su copia; `insumo_id` queda NULL).
- **Nombres de piezas:** `Mueble 1/2·Pieza` (copia i/N). Los prefijos se usan para agrupar el checklist y buscar la foto (emparejamiento normalizado: sin 🧮, sin `(medidas)`, sin `×N`).
- **Cantos en SVG:** `window.CANTOS_OPT[nombrePieza] = cantos` antes de dibujar.

## ⚠️ Reglas de trabajo

- **NO tocar `src/public/css/style.css`** (tema del usuario). Estilos nuevos van en `funcional.css`.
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

## 🔧 Pendientes

- Proyectos: calcular ganancia/margen y generar cotizaciones automáticas para el cliente (siguiente paso acordado).
- Botón "ejecutar proyecto" que consuma las sobras usadas al cortar (feature pedida).
- Limpieza de ~200 estilos inline menores restantes en desktop.js/html.
- favicon.ico (404 inofensivo en el navegador).
- Mejora del algoritmo de optimización (discusión pendiente).
