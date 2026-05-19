# Sensors Module (Planned)

This folder defines the bounded context for plantation sensors.

Planned scope:
- Sensor CRUD per plantation.
- Sensor types and calibration metadata.
- Sensor alerts (moisture and operational status).

Notes:
- Keep data-access and UI concerns under this context.
- Consume singleton services from core only when cross-cutting.
