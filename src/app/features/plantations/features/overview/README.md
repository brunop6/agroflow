# Plantation Overview Module

This folder defines the bounded context for plantation operational overview.

Current scope:
- Route pattern: /plantations/:plantationId/overview.
- Orchestration layer for concurrent data loading from plantations and irrigation systems.
- Contextual CTA to irrigation control route: /plantations/:plantationId/irrigation-control.
- Consolidated read-only map with layers:
	- Plantation area polygon (green).
	- Irrigation coverage polygons (blue).
	- Sensor placeholders (red points).
	- Temporal extraction points persisted in localStorage per plantationId (orange points).
- Agronomic parameters panel (name, Kc base, max height, moisture limits and update date).
- Irrigation legend aggregated by irrigation type and system count.

Integration notes:
- Temporal extraction points are restored from local storage key pattern: agroflow:temporal-extraction:{plantationId}.
- Irrigation calculation execution is persisted in Firestore collection users/{uid}/history with:
	- uid
	- plantationId
	- date
	- data[] { irrigationId, irrigationNeeds, effectiveRain }
	- createdAt
	- updatedAt

Backlog for future cycles:
- Persisted sensors with CRUD and data source integration.
- Weather and irrigation analytics overlays.

Notes:
- Keep this module as an orchestration layer over plantations, irrigation systems and weather.
- No persistence logic should live directly in presentation components.
