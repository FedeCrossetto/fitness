# TalktoFit 3D Exercises (player web)

Copia de `web/src/player` de https://github.com/cihataykas/talktofit-3d-exercises
versión **v2.2.4** (commit 61230a8e997d0199d31db7978fc77ba22f13c1dd). Licencia MIT (`LICENSE`).
Las máquinas (`data/equipment/gym-*`) vienen de gym3d, también MIT (`gym3d-LICENSE.txt`).
El nombre y el logo de TalktoFit no forman parte de la licencia.

Cambios propios (marcados «Added by Reset Fitness»): en `player/asset.ts`, usar los archivos que la app ya guardó
en el teléfono (`__EXERCISE_3D_FILES__`); en `player/index.ts`, bajar la piel a la par del movimiento, `showWhole` (doble toque = cuerpo
entero), `setOpacity` y `regroup` (pintar otras zonas sobre el cuerpo solo). La zona de cada triángulo del cuerpo
está en `scripts/exercise-3d-embed/zones.json`: es la unión de los grupos musculares de 79 clips.

El visor se compila con `npm run build:exercise-3d`.
