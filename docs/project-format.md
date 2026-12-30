# Формат проекта v2

```json
{
  "type": "cabphp-project",
  "version": 2,
  "appVersion": "2.0.0",
  "exportedAt": "2026-08-19T00:00:00.000Z",
  "data": {
    "projectName": "Проект",
    "modules": []
  }
}
```

- `data` содержит состояние проекта и допускает дополнительные поля для forward-compatible round-trip на уровне document layer.
- Импорт поддерживает v1 envelope с полем `state` и прежнее raw-state без envelope.
- Версия выше поддерживаемой вызывает `FUTURE_VERSION`; текущие данные не перезаписываются.
- Некорректный JSON вызывает `INVALID_JSON`.
- Browser adapter создаёт backup исходной legacy-строки до записи мигрированного документа.
- Для ящиков значение `type: "rear300"` означает вариант «300 мм» и поддерживается DTC/Grass. Старые значения `low`, `medium`, `high` сохраняют прежнюю семантику; неизвестное значение безопасно нормализуется в `low`.
- `data.nesting.groupingMode` принимает `off`, `pairs` или `auto`; `maxGroupMembers` применяется только к `auto` и безопасно ограничивается диапазоном 2–12. Отсутствующие legacy-поля мигрируют в `off` и максимум 4.
- `data.nesting.exportLayers` хранит независимые флаги `sheetBoundary`, `externalContours`, `separationLines`, `individualContours`, `drilling`, `labels`. Legacy state получает безопасные defaults: лист, внешний контур, разделительные линии и сверление включены; индивидуальные контуры и подписи выключены.
- Необязательное поле модуля `sectionShelves` хранит полки в частях между перегородками: ключ — номер части слева с нуля, значение — `{ count, marks_mm?, modes? }`. Без `marks_mm` полки стоят поровну. `marks_mm` отмеряются от верхнего торца боковины до центра отверстия (5 мм ниже полки), `modes` — 1 или 3 отверстия. Без перегородок поле не сохраняется. Необязательное `sectionWidths_mm` — ширина частей в свету слева направо, `null` означает долю остатка; хотя бы одна часть всегда `null`. `drawerSection` — номер части с нуля, в которой стоят ящики, их направляющие и фасады; если в модуле есть перегородка и ящики, а поля нет, экспорт на ЧПУ останавливается.
- Необязательное `combina.fronts` — правила фасадов составного шкафа: `gap_mm`, `side_mm`, `top_mm`, `bottom_mm`, материал `outer` `{ name, thickness_mm, cut }` и `inner` `{ mode: "body" | "outer" | "own", name, thickness_mm, cut }`. Нет поля — мастер фасадов не запускали. Поле модуля `front` — `{ kind: "doors" | "drawers" | "mixed" | "joined", doors?, hinge? }`; высоты ящичных фасадов хранит `facadeScheme`. В `combina.trim` необязательные `left` и `right` — `{ type: "ear" | "return" | "panel" | "none", size_mm?, thickness_mm? }`, `top: false` — без карниза. Без `left` и `right` действует прежняя общая ширина `side_mm`.

Новые изменения схемы реализуются отдельной чистой функцией `migrateVnToVn+1` и тестируются на реальном fixture предыдущей версии.
