# Código fuente del sistema

Aquí está el código con el que se arma la app publicada en `../sistema`.

- `js/` y `css/`: la app. `index.template.html`: la página base.
- `sql/base.sql`: la base de datos completa. Se puede ejecutar varias veces en el SQL Editor de Supabase; crea lo que falta y actualiza las funciones.
- `build.py`: arma `../sistema/index.html`. Uso: `python3 build.py`
- `test/`: pruebas de punta a punta con una base local (`npm i` y luego `node e2e.mjs`).
