# Обработка моделей машин

Нужен Python 3 + numpy, scipy, Pillow.

* `glbinfo.py file.glb` — лицензия (из метаданных Sketchfab), число треугольников, материалы.
* `build_car.py spec.json` — для моделей, где колёса слиты с днищем (пример: vaz2107.json).
* `build2.py spec.json` — для остальных: колёса по именам узлов (`wheelMatch`) или по геометрии
  (`wheelCenters`), масштаб, поворот осей, выкидывание салона, облегчение до `targetTris`
  (примеры: volga, s63, camry, niva, lc).
* `decimate.py` — облегчатель (QEM). `python3 decimate.py` — самотест.
* `render.py model.glb out.png --wheels` — быстрый рендер для проверки (колёса подсвечиваются).

Готовые .glb кладутся в `assets/cars/`, параметры машины — в `src/config.js`.
Машины с `nonCommercial: true` в платной сборке (`python3 mobile/build.py --paid`) скрываются.
