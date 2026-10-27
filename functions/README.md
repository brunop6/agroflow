# Cloud Functions — AgroFlow

## Funções

| função | região | o que faz |
|---|---|---|
| `receiveSensorData` | us-central1 | ingestão de telemetria de umidade (legado) |
| `receiveHidrometerReading` | us-central1 | recebe a **leitura já pronta** (JSON) do servidor Python local e grava |
| `receiveHidrometerImage` | southamerica-east1 | recebe a **foto JPEG** do ESP32-CAM, **roda a IA aqui** (`onnxruntime-node` + `jpeg-js`) e grava. Não precisa de servidor Python. |
| `getWeatherData` | southamerica-east1 | callable autenticado; `{ lat, lon, exclude? }` → resposta do OpenWeather One Call 3.0 (`metric`, `pt_br`). Secret `OPENWEATHER_API_KEY`. Padrão CSR, ver [`../CLAUDE.md`](../CLAUDE.md). |

`hidrometer.ts` concentra as duas de hidrômetro. O modelo e a configuração ficam
em [`assets/`](assets/): `digitnet_hidrometro.onnx`, `regions.json`, `meta.json`
(cópias de `agroflow_AIHidrometro/export/hidrometro_ia/`). Eles vão junto no
deploy (não estão no `ignore` do `firebase.json`).

## `receiveHidrometerImage`

```
POST  https://southamerica-east1-<projeto>.cloudfunctions.net/receiveHidrometerImage
Headers:  Content-Type: image/jpeg
          X-Reader-Key: <deviceKey do leitor>      (obrigatório — identifica E autentica)
          X-Reader-Id:  <readerId>                 (opcional — conferência extra)
Body:     bytes do JPEG
```

Resposta `200`:
```json
{ "leitura": "72904,3", "digitos": [7,2,9,0,4,3],
  "confiancas": [0.90,0.98,...], "confianca_min": 0.90,
  "alerta": false, "valor": 72904.3, "consumo": 904.3, "id": "<doc id>" }
```
`401` sem chave · `403` chave inválida / leitor inativo / readerId divergente ·
`400` sem imagem. `GET` na mesma URL devolve um health check.

Escreve `hidrometer_reading/{auto}` (`source:"image"`) e atualiza
`esp32_reader/{ip}` (`lastReading*`, `lastConsumption`).

Variáveis de ambiente opcionais: `HIDRO_CONF_MIN` (limiar de alerta, 0.8),
`HIDRO_ENHANCE=1` (realce min-max por janela), `INGEST_KEY` (protege
`receiveHidrometerReading`).

## Rodar local

```bash
npm install
npm run build
firebase emulators:start --only functions,firestore
# curl -X POST -H "Content-Type: image/jpeg" -H "X-Reader-Key: <key>" \
#   --data-binary @foto.jpg \
#   http://127.0.0.1:5001/<projeto>/southamerica-east1/receiveHidrometerImage
```

## Deploy

```bash
npm run deploy      # firebase deploy --only functions
```
`onnxruntime-node` traz binário pré-compilado para linux-x64 (via postinstall) —
o build das Functions (Node 24, linux) resolve sozinho.
