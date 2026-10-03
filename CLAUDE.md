# Proyecto Sobras (La Línea)

Lee **CONTEXTO.md** antes de empezar: ahí está la arquitectura, la lógica de negocio, las reglas de trabajo (p. ej. NO tocar `src/public/css/style.css`) y el flujo de despliegue.

- Responde en español.
- La app se despliega en un VPS con Docker (ver CONTEXTO.md → Despliegue); desde un entorno en la nube no hay acceso al VPS ni a la base de datos: edita, verifica con `node --check`, haz commit y push, y entrega al usuario los comandos para el VPS.
- Al terminar cambios relevantes, actualiza CONTEXTO.md.
- **Sesiones en la nube → VPS:** la sesión guarda los cambios en su propia rama `claude/...`, NO en `main`, y en el VPS un `git pull` normal no los trae. Al terminar, entrega al usuario estos comandos con el nombre EXACTO de la rama de la sesión (forma confirmada por el usuario):
  ```bash
  cd ~/apps/sobras
  git pull origin <rama-claude-de-esta-sesión>
  bash scripts/migrar.sh          # solo si hubo migraciones nuevas
  docker compose up -d --build
  docker logs --tail 5 sobras     # debe terminar en "Sobras escuchando en :3600"
  ```
- **Antes de empezar**, revisa si hay ramas `claude/...` con commits que no están en `main` (`git fetch origin && git log --oneline origin/main..origin/claude/<rama>`): el VPS pudo haberlas aplicado así, y el trabajo nuevo debe partir de ellas para no perderlas. Ej.: la pestaña Proyectos (migración 020) se aplicó desde la rama `claude/festive-dijkstra-ej1jdr`.
