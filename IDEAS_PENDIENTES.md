# Ideas pendientes — para continuar

Las tres ideas anotadas el 24 de junio se implementaron el 25 de junio de 2026. ✅

## 1. Botón de EDITAR en inventarios y catálogo — HECHO
Botón ✎ en cada fila de **Sobras**, **Material** y **Tableros**. Carga el registro en el
formulario (título cambia a "Editar…", botón a "Guardar cambios", aparece "Cancelar edición")
y guarda con el PUT correspondiente.

## 2. Pestaña "Marcas" — HECHO
- Nueva pestaña **Marcas**: crear/editar/borrar marcas.
- Cada marca puede tener varios **lugares/proveedores con precio distinto** (tabla `marca_precios`).
  Clic en la columna de lugares de una marca para gestionar sus precios.
- Al crear/editar un **Material**, la marca se **selecciona** de la lista (ya no se escribe a mano).
- DB: tablas `marcas` y `marca_precios`; `materiales.marca_id` referencia la marca. Migración
  `db/migrations/004_marcas.sql` (idempotente; siembra marcas desde los textos existentes).

## 3. Fecha de registro — HECHO
- La lista de Sobras muestra una columna **Fecha** (de `created_at`).
- La **etiqueta impresa** incluye la fecha de registro.

---
## Posibles mejoras futuras
- Mostrar también la fecha en la lista de Tableros (hoy solo en Sobras y en etiquetas).
- Usar los precios por proveedor de las marcas para comparar costos según dónde se compró.
- Editar marca desde el formulario de Material con un botón rápido "+ nueva marca".
