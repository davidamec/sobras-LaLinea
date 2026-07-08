# CONTEXTO.md — Proyecto Sobras (La Línea)

## 🪚 ¿Qué es?

Optimizador de cortes de melamina 2D guillotine. El usuario ingresa sobras (retazos de melamina), piezas a cortar, y el sistema calcula el plan de corte óptimo usando **opcut 0.4.16** como motor.

## 🏗️ Stack

- **Backend:** Node.js 20 + Express
- **DB:** PostgreSQL (contenedor compartido `servicios-postgres-n8n-1`)
- **Motor corte:** opcut 0.4.16 (Python/C, invocado por CLI desde Node.js vía spawn)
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
│   ├── opcut.js              ← Puente Node→opcut (forward_greedy)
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
│   │   ├── optimizar.js      ← Endpoint POST que orquesta toda la optimización
│   │   ├── etiquetas.js      ← Impresión de etiquetas A4/A5 con layout configurable
│   │   ├── sesiones.js       ← Ingreso en lote de sobras con conteo de etiquetas
│   │   └── config.js         ← Endpoints CRUD de configuración global
│   └── public/
│       ├── desktop.html / mobile.html / login.html
│       ├── js/
│       │   ├── common.js     ← API client, helpers compartidos
│       │   ├── desktop.js    ← Lógica completa de la vista escritorio (1126 líneas)
│       │   ├── mobile.js     ← Vista móvil adaptada
│       │   ├── etiquetas-print.js ← Ventana de impresión de etiquetas
│       │   └── login.js      ← Lógica de login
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

## 📝 Cambios recientes (2026-07-07)

- Filtros avanzados en inventario: código, color, rango largo/ancho
- Fix editar muebles: parámetros UPDATE + migración columna datos
- Acordeón con piezas editables al cargar muebles en Cortes
- Optimización sobre tableros seleccionados
- Lógica de veta: checkbox Rota invertido → marcado=respeta veta
- SVG escalado por dimensión máxima
- Resumen previo a guardar orden
- Vista de impresión con sobras/piezas/restos

_Última actualización: 2026-07-07 por ClawX_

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
