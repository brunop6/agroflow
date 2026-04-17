# Plantation Overview Module (Planned)

This folder defines the bounded context for plantation operational overview.

Planned scope:
- Spatial overview (boundary, irrigation coverage, sensors, weather grid points).
- Gross vs. net irrigation need comparison.
- Active irrigation system runtime estimation.

Notes:
- Keep this module as an orchestration layer over plantations, irrigation-systems and weather.
- No persistence logic should live directly in presentation components.
