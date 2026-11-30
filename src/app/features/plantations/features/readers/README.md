# Feature: `readers` — Leitores ESP32-CAM de hidrômetro

Cadastro dos dispositivos ESP32-CAM que fotografam o hidrômetro. Mesmo padrão do
módulo `sensors`. Suporta **dois caminhos de ingestão**:

| modo | quem processa a IA | como o leitor se identifica |
|---|---|---|
| **Nuvem** (padrão) | Cloud Function `receiveHidrometerImage` (roda o ONNX com `onnxruntime-node`) | `readerId` + `deviceKey` nos headers `X-Reader-Id` / `X-Reader-Key` |
| **Local** | servidor Python `agroflow_AIHidrometro/server/app.py` na mesma rede | `ipAddress` (IP de origem visto na LAN) |

Na nuvem o IP **não** serve: a function só enxerga o IP público (NAT) do
roteador, compartilhado e dinâmico. Por isso a autenticação é por **chave secreta
por dispositivo** (`deviceKey`, 48 hex), gerada no cadastro e mostrada na tela de
edição para ser gravada no firmware (`READER_KEY`). Leitor não cadastrado, chave
errada ou `isActive:false` → `401/403` antes de rodar o modelo.

## Arquivos

| arquivo | papel |
|---|---|
| `models/esp32-reader.model.ts` | `Esp32Reader`, `Esp32ReaderInput`, `ipToDocId()`, `isValidIpAddress()`, `generateDeviceKey()` |
| `services/esp32-reader-firestore.service.ts` | CRUD de `esp32_reader` + `regenerateKey()` |
| `pages/reader-list/` | lista + busca + excluir; ação "Histórico" por linha |
| `pages/reader-form/` | cadastrar / editar; painel "Credenciais para o firmware" (SERVER_URL, READER_ID, READER_KEY com copiar/regenerar) |
| `pages/reader-history/` | histórico de leituras: KPIs, gráfico (`hf-line-chart`/`hf-bar-chart`, reaproveitados de `features/history`) e tabela, filtráveis por leitor e período |
| `models/hidrometer-reading.model.ts` | `HidrometerReading`, `HidrometerReadingWithDelta` (leitura + consumo calculado no cliente) |
| `services/hidrometer-reading-firestore.service.ts` | leitura (read-only) de `hidrometer_reading`: `listAll()` / `listByReader()` |
| `readers.routes.ts` | rotas `''`, `create`, `history`, `:readerId/edit` |

Rota: `/plantations/readers` (registrada em `plantations.routes.ts`).
Link no cabeçalho: `authenticated-header.component.html` → "Leitores".
Após **criar**, a tela redireciona para a edição (`?created=1`) para o usuário
copiar a chave — ela nunca é reexibida em outro lugar.

### Histórico de Leituras (`readers/history`)

Consome `hidrometer_reading` (só leitura). Para cada leitor, calcula o consumo
por leitura no cliente (`readingValue[i] - readingValue[i-1]`, ignorando
retrocessos) — nada disso é pré-computado no Firestore além de
`esp32_reader.lastConsumption` (só a última). Com um leitor específico
selecionado mostra a curva da leitura bruta (`hf-line-chart`); com "todos os
leitores" mostra o consumo total por dia somado entre leitores
(`hf-bar-chart`). Precisa dos índices compostos em `firestore.indexes.json`
((`userId`,`capturedAt`) e (`userId`,`readerId`,`capturedAt`)) — sem eles a
consulta falha com um link de auto-criação do índice no console do Firebase.

> `app.config.ts` registra `Chart.register(...registerables)` do Chart.js —
> necessário para *qualquer* gráfico da aplicação (inclusive os de
> `features/history`, que já existiam e dependiam disso silenciosamente).

## Coleção Firestore `esp32_reader`

- **id do documento** = IP sanitizado (`192.168.0.55` → `192_168_0_55`)
- campos: `ipAddress`, `name`, `readerId`, `deviceKey`, `macAddress`,
  `plantationId`, `irrigationId`, `intervalMinutes`, `aiServerUrl`, `isActive`,
  `userId`, `createdAt`, `updatedAt`
- telemetria (só a Cloud Function / Admin SDK escreve): `lastReading`,
  `lastReadingValue`, `lastReadingConfidence`, `lastReadingAt`, `lastConsumption`

Regras (`firestore.rules`): dono lê/edita/apaga os seus (o `read` inclui
`deviceKey` — ele precisa para gravar no firmware); `ipAddress` e `createdAt`
imutáveis no update; `deviceKey` pode ser regenerado. `hidrometer_reading` só
entra via Cloud Function.

## Fluxo (modo nuvem)

```
ESP32-CAM --foto JPEG (HTTPS)--> CF receiveHidrometerImage
    valida deviceKey em esp32_reader  ->  jpeg-js (decode/crop/resize) + onnxruntime-node
    -> hidrometer_reading/{id}   (source: "image")
    -> esp32_reader/{ip}.lastReading* + lastConsumption (= valor - lastReadingValue)
```

O modo local continua igual: `server/app.py` (allowlist por IP em
`config/readers.json`, gerado por `server/sync_readers.py`) → CF
`receiveHidrometerReading` (`source: "python-server"`).
