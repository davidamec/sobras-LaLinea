# Despliegue — Sobras (La Línea)

App siguiendo el molde del VPS. Datos concretos de esta app:

| Dato | Valor |
|---|---|
| Subdominio | `sobras.electrodrone.net` (SSL ya creado) |
| Puerto interno | **3600** (libre; usados: 3000, 3200, 3300, 3500, 5678, 8090, 9120) |
| Repo | `https://github.com/davidamec/sobras-LaLinea.git` |
| Base de datos | `sobras` (en `servicios-postgres-n8n-1`, usuario `n8n`) |
| Usuario inicial | David (admin) |
| Contenedor | `sobras`, red `servicios_default` |

El motor de optimización es **opcut (Python)**, instalado dentro de la misma imagen; Node lo invoca por CLI.

---

## Instalación inicial en el VPS (primera vez)

```bash
# 1. Crear la base
docker exec -it servicios-postgres-n8n-1 psql -U n8n -c "CREATE DATABASE sobras;"

# 2. Clonar
cd ~/apps && git clone https://github.com/davidamec/sobras-LaLinea.git sobras && cd sobras

# 3. Construir la imagen (trae Node + Python + opcut)
docker compose build

# 4. Crear el .env (docker compose lo exige para cualquier comando).
#    Se rellena de verdad en el paso 7; por ahora basta con que exista.
cp .env.example .env

# 5. Generar el hash de la contraseña de David y pegarlo en db/init.sql
docker compose run --rm sobras node scripts/hash-password.js "TU_CLAVE_DE_DAVID"
#   -> copia el hash y reemplaza __HASH_DAVID__ en db/init.sql (nano db/init.sql)

# 6. Cargar el esquema
docker exec -i servicios-postgres-n8n-1 psql -U n8n -d sobras < db/init.sql

# 7. Rellenar las variables de entorno reales
nano .env
#   PGPASSWORD = (password real de n8n)
#   SESSION_SECRET = cadena larga aleatoria (ej: openssl rand -hex 32)
#   PGDATABASE=sobras, PGUSER=n8n, PGHOST=servicios-postgres-n8n-1

# 8. Levantar
docker compose up -d --build
docker logs -f sobras   # debe decir "Sobras escuchando en :3600"
```

### Nginx (apuntar el subdominio al puerto 3600)
En el bloque de `sobras.electrodrone.net` (listen 443 ssl), dentro de `location / {}`:
```nginx
location / {
    proxy_pass http://127.0.0.1:3600;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    client_max_body_size 12M;
}
```
```bash
sudo nginx -t && sudo systemctl reload nginx
```

---

## Despliegue de cambios (cada vez)

**En Windows (editar y commitear; pausar OneDrive antes):**
```powershell
git add .
git commit -m "describe el cambio"
git push
```

**En el VPS (solo recibir):**
```bash
cd ~/apps/sobras
git pull
bash scripts/migrar.sh         # si hubo cambios de base
docker compose up -d --build
```

---

## Verificación post-despliegue (checklist)
1. `docker logs sobras` muestra "Sobras escuchando en :3600".
2. `https://sobras.electrodrone.net/login` carga y permite entrar como David.
3. Desde el celular abre la **vista móvil** (registro + inventario); desde la PC la **vista escritorio** (con optimización).
4. Registrar una sobra y verla en el inventario.
5. En escritorio: armar una lista de piezas y pulsar Optimizar -> aparece el plan dibujado.
6. Instalar como PWA (el navegador ofrece "Instalar app").

## Notas
- La BD vive en el Postgres compartido; las sesiones se guardan en la tabla `session`.
- Zona horaria fijada a `America/Guayaquil` en cada conexión.
- Para futuros cambios de esquema: crear `db/migrations/001_*.sql` (idempotente) y correr `scripts/migrar.sh`.
- Validado antes de desplegar: puente Node→opcut (cálculo real), sintaxis de todos los archivos, arranque del servidor, CSP, estáticos y guard de login. La prueba del flujo completo con Postgres se hace aquí con el checklist.
