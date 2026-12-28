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

Новые изменения схемы реализуются отдельной чистой функцией `migrateVnToVn+1` и тестируются на реальном fixture предыдущей версии.
