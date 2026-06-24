# Proyecto: Uso de Sobras Software

**Fecha:** 24 de junio de 2026
**Estado:** Idea organizada — listo para fase de validación técnica (probar opcut)

---

## 1. Objetivo

Aprovechar el stock de sobras de melamina/MDF (15 mm, varios colores) para fabricar muebles básicos con forma (estanterías, etc.), mediante un software propio que:

1. Registre y mida todas las sobras disponibles (inventario).
2. Reciba una lista de piezas requeridas por diseño y optimice los cortes a partir de las sobras, generando la lista/plan de corte.

Prioridad transversal: **usar solo software gratuito / open source siempre que sea posible.**

---

## 2. El problema técnico

Es el clásico **2D guillotine cutting stock problem** (corte de piezas rectangulares desde tableros con sierra de corte recto de lado a lado).

Aclaración clave: la intuición de "estamos al revés" (de muchas piezas pequeñas salen más piezas, en vez de pocos tableros grandes) **no cambia el problema**. Para el algoritmo es lo mismo: un conjunto de piezas de stock (cada sobra es un panel propio) y un conjunto de piezas requeridas. La diferencia es la *función objetivo*: como el material ya está y es gratis, interesa minimizar desperdicio / usar primero las sobras más chicas y reservar las grandes — eso se controla con parámetros, no reescribiendo el algoritmo.

---

## 3. Decisión de motor: opcut

Se eligió **opcut** (open source, Python) como motor de optimización.

- Soporta cortes tipo **guillotina** (compatible con sierra de banco). 
- Soporta **múltiples paneles de distintos tamaños** (cada sobra = un panel).
- Maneja **kerf** (ancho de sierra) nativamente.
- Exporta planos de corte en **SVG/PDF** (ideal para una interfaz visual).
- Gratis, integrable como librería/CLI con entrada/salida JSON.
- Riesgo a validar: el autor lo marca como "proof of concept"; hay que probar la calidad real.

Red de seguridad: **rectpack** (Apache 2.0, más maduro pero más crudo — habría que añadir kerf y refilado manualmente).

Benchmark de referencia (no integrable): **CutList Optimizer** para comparar la calidad de los resultados.

Descartados: Deepnest/SVGnest (hacen nesting libre, no guillotina); CutGLib y OptiCut (de pago).

---

## 4. Reglas del dominio (negocio)

- **Color:** todas las piezas de un mueble son del mismo color. El optimizador trabaja por color.
- **Refilado:** limpieza del borde de la sobra antes de cortar. Se modela restando unos mm a cada sobra al registrarla (ej. sobra real 300 mm → se trata como 296 mm).
- **Kerf:** lo que consume cada corte de sierra (típico 3–4 mm). Manejado nativamente por opcut.
- **Iteraciones:** manuales, gestionadas por el usuario. El software solo recibe una lista de piezas y un inventario, y devuelve un plan. El usuario decide volver a correrlo con otra lista o prioridades. El software no inventa diseños.

---

## 5. Arquitectura

Backend único en línea como fuente de verdad, con varios clientes que se conectan a él.

```
                    ┌─────────────────────────────┐
                    │   VPS (dominio propio)      │
                    │   Backend Python (FastAPI)  │
                    │     ├── opcut (motor corte) │
                    │     └── API REST            │
                    │   Base de datos             │
                    │     └── inventario de sobras│
                    └─────────────┬───────────────┘
                                  │ (internet, vía dominio)
                 ┌────────────────┴────────────────┐
        ┌────────▼─────────┐            ┌──────────▼──────────┐
        │  VISTA MÓVIL     │            │  VISTA ESCRITORIO   │
        │  (limitada)      │            │  (completa)         │
        │  • registrar sobra│           │  TODO el software:  │
        │  • ver inventario │           │  registro, inventario│
        │  • foto + medidas │           │  lista de piezas,   │
        │                  │            │  iteraciones,       │
        │                  │            │  plan de corte, etc.│
        └──────────────────┘            └─────────────────────┘
```

### Capas
1. **Inventario** — base de datos (SQLite o PostgreSQL) con cada sobra: largo, ancho, color, cantidad, ajuste de refilado, foto opcional.
2. **Motor** — opcut. Recibe inventario + lista de piezas → devuelve plan de corte.
3. **Interfaz** — visual y entendible (diagramas de corte dibujados, no tablas crudas).

### Clientes (una sola app web, dos vistas separadas)
- **Detección por dispositivo:** la app detecta si se accede desde móvil o escritorio y sirve la vista correspondiente automáticamente.
- **Vista móvil:** SOLO registro y visualización de sobras. Simple, pensada para usar de pie en el taller.
- **Vista escritorio:** TODAS las opciones del software (no solo iteraciones y cortes) — registro, inventario, lista de piezas, iteraciones, plan de corte, exportación, configuración, etc.
- Ambas vistas comparten el mismo inventario en línea: lo registrado en el celular aparece al instante en la PC.

### Despliegue
- Código en **GitHub**.
- Push → despliegue automático al **VPS** (GitHub Action o `git pull` + reinicio del servicio).
- Dominio propio apuntando al VPS, detrás de **Nginx** con **HTTPS gratis (Let's Encrypt)**.
- Stack 100% gratuito: Python, FastAPI, SQLite/PostgreSQL, Nginx, Let's Encrypt, GitHub.

---

## 5.bis. Modelo de datos del inventario (Fase 1)

### Idea central
Una pieza de mueble debe coincidir en **color Y grosor** con la sobra (no se mezclan 15 y 18 mm, ni colores). Por eso el optimizador nunca corre sobre todo el inventario: corre sobre el subconjunto filtrado por **(color + grosor + estado Disponible)**.

### Tabla de Sobras
Cada registro = una sobra física (o un grupo de sobras idénticas, vía `cantidad`).

| Campo | Ejemplo | Para qué |
|---|---|---|
| `id` | S-0001 | Identificador único |
| `color` | Blanco / Wengué / Nogal | Filtro de compatibilidad |
| `grosor` | 15 / 18 / 25 mm | Filtro de compatibilidad |
| `largo` × `ancho` | 1200 × 600 mm | Medida real de la sobra |
| `cantidad` | 3 | Sobras idénticas |
| `estado` | Disponible / Reservada / Bloqueada | Grupo de uso (ver abajo) |
| `motivo` | "Proyecto serio", "color descontinuado" | Por qué está reservada/bloqueada |
| `por_refilar` | sí / no | ¿Necesita limpieza de borde antes de cortar? |
| `refilado` | {izq:5, der:0, sup:5, inf:0} | mm a refilar por lado (1, 2 o 4 lados) |
| `largo_util` × `ancho_util` | calculado | Medida neta tras refilado (la que usa el optimizador) |
| `nota_estado` | "golpe esquina inferior" | Golpes, fallas u observaciones |
| `ubicacion` | "Estante A" | Dónde está guardada (opcional) |
| `fecha` / `notas` | — | Libre |

### Estado (separación de grupos de sobras)
- **Disponible** → entra al pool de optimización para muebles de venta rápida (objetivo del proyecto). Único estado que el optimizador puede usar.
- **Reservada** → sobras (normalmente grandes) apartadas para proyectos serios. Visibles y listadas, pero NO usadas en cortes de venta rápida.
- **Bloqueada** → no se debe usar por otra razón (falla grave, color descontinuado, etc.).
- `motivo` acompaña a Reservada/Bloqueada.

### Refilado
- `por_refilar` (sí/no) activa un **menú dedicado** donde se especifica cuánto refilar por lado: izquierda, derecha, superior, inferior (puede ser 1, 2 o los 4 lados, mm independientes por lado).
- A partir de eso se calcula la **medida útil**: `largo_util = largo - (izq + der)`, `ancho_util = ancho - (sup + inf)`. Esa medida neta es la que entra al optimizador; la medida real se conserva como referencia física.
- `nota_estado` queda para golpes/fallas/observaciones (ya no para el lado a refilar, eso lo cubre el menú).
- Fallas grandes → marcar **Bloqueada** o ajustar la medida real al registrar.
- (La foto se descartó por innecesaria.)

### Lista de piezas (entrada del diseño)
Una lista de piezas pertenece siempre a **un color + un grosor**.

| Campo | Ejemplo |
|---|---|
| `color` / `grosor` del diseño | Blanco / 15 mm |
| pieza: `nombre`, `largo`, `ancho`, `cantidad` | lateral, 800×250, 2 |
| `puede_rotar` | sí/no (según veta del color) |

Flujo: lista de piezas → filtra inventario por ese color+grosor y estado **Disponible** → opcut → plan de corte.

### Aprendizajes de Fase 0 (validación de opcut)
- opcut suma el ancho de corte a cada dimensión: una pieza de 800 mm necesita una sobra algo mayor a 800 en esa dirección. Si una pieza no cabe en ninguna sobra, el software debe avisarlo claramente (no fallar en silencio).
- La configuración cambia mucho el resultado: usar `min_initial_usage: true` + método `forward_greedy` como predeterminado (en la prueba metió 7 piezas en 3 sobras / 67.9% vs 6 sobras con otros métodos). Considerar probar varios métodos y quedarse con el mejor.

---

## 5.ter. Interfaz (Fase 3) — COMPLETADA

Frontend servido por el propio backend (FastAPI), con **dos vistas separadas** y **detección por dispositivo** (User-Agent):

- **Vista móvil** (`mobile.html`): solo registro y visualización de sobras. Pestañas "Registrar" / "Inventario", botones grandes, formulario con menú de refilado por lado (izq/der/sup/inf) y estados.
- **Vista escritorio** (`desktop.html`): todas las funciones. Pestaña "Optimizar cortes" (elige color+grosor, arma la lista de piezas, ejecuta opcut y dibuja el plan) + pestaña "Inventario" completa (registro + tabla).
- **Detección**: `GET /` sirve la vista según el dispositivo. Se puede forzar con `?vista=movil` o `?vista=escritorio`.
- **Plan de corte visual**: dibujado en SVG (una sobra por bloque), piezas en azul con nombre y medida, desperdicio en gris punteado. Nada de tablas crudas.

Archivos: `backend/app/static/{style.css, common.js, mobile.html, desktop.html}`.

Probado end-to-end (TestClient): detección móvil/escritorio, estáticos, alta de sobras, optimización con salida dibujable, exclusión de sobras reservadas. ✅

**Nota de entorno:** con OneDrive en pausa, el entorno de prueba veía algunos archivos truncados (problema solo de lectura, no del código real en disco). Al ejecutar en local/VPS con Python normal no ocurre.

---

## 5.quater. PIVOTE de despliegue — adoptar molde VPS (Fase 4)

A partir del archivo de contexto del usuario (PLANTILLA-NUEVA-APP.md), el proyecto adopta su molde probado en el VPS.

### Decisiones
- **Backend → Node.js + Express** (reemplaza FastAPI), endurecido según el molde.
- **opcut** se instala como herramienta Python DENTRO del mismo contenedor Docker; Node lo invoca por CLI pasándole JSON. Un solo contenedor.
- **Base de datos → PostgreSQL** (contenedor compartido `servicios-postgres-n8n-1`, usuario `n8n`, red `servicios_default`). Base nueva: `sobras`.
- **Login**: sí (un solo usuario "David", admin). bcryptjs + express-session + connect-pg-simple.
- **Vistas**: dos separadas (móvil/escritorio) por detección de dispositivo. Se conserva el frontend vanilla ya hecho + dibujo SVG del plan.
- **Seguridad/infra del molde**: helmet+CSP, rate-limit, zod, Docker, Nginx reverse proxy, PWA, migraciones idempotentes, `SET TIME ZONE 'America/Guayaquil'`.
- **Flujo**: editar y commitear en Windows (OneDrive en pausa), `git pull` + build en el VPS.

### Datos de la app
- Subdominio: **sobras.electrodrone.net** (SSL ya creado)
- Puerto interno: **3600** (confirmado libre; usados: 3000, 3200, 3300, 3500, 5678, 8090, 9120)
- Estado Fase 4: **app construida y validada** (puente Node→opcut, sintaxis, arranque, CSP, estáticos, login guard). Falta desplegar en el VPS siguiendo DESPLIEGUE.md.
- Repo: **https://github.com/davidamec/sobras-LaLinea.git**
- Base de datos: **sobras**
- Usuario inicial: **David (admin)**

### Qué se conserva del trabajo previo
- Frontend (mobile.html, desktop.html, common.js, style.css) — vanilla, transferible.
- Modelo de datos (color, grosor, estado, refilado por lado, medida útil) — se traduce a tablas Postgres.
- Lógica del optimizador (envoltura opcut, config forward_greedy + min_initial_usage).

### Qué se reemplaza
- Backend FastAPI → Express.
- SQLite → PostgreSQL.

---

## 6. Próximos pasos

1. **Validar opcut** con un mini-caso real (unas sobras + una lista de piezas de una estantería) para confirmar que la calidad de corte vale la pena.
2. Definir el modelo de datos del inventario.
3. Diseñar el flujo de la interfaz (móvil vs escritorio).
4. Montar el esqueleto del backend + despliegue al VPS.

---

## 7. Decisiones tomadas (resumen)

| Tema | Decisión |
|---|---|
| Motor de optimización | opcut (open source, Python) — rectpack como respaldo |
| Tipo de corte | Guillotina (sierra de banco) |
| Stock | Sobras heterogéneas, una por panel |
| Color | Mismo color por mueble |
| Refilado y kerf | Modelados como ajuste al stock |
| Iteraciones | Manuales, gestionadas por el usuario |
| Arquitectura | Backend único en VPS + base de datos en línea |
| Clientes | Una web, dos vistas separadas por detección de dispositivo |
| Vista móvil | Limitada: registro + visualización de sobras |
| Vista escritorio | Completa: todas las opciones del software |
| Despliegue | GitHub → VPS, HTTPS gratis (Let's Encrypt) |
| Costo | 100% gratuito / open source |
