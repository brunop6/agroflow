# AgroFlow — guia para agentes

Front em Angular 21 (`src/`), backend em Firebase Cloud Functions (`functions/`, Node 24, TypeScript, `firebase-functions` v7 com API v2). Projeto Firebase: `agroflow-c9ffa`.

Na dúvida sobre qualquer requisito, **pergunte ao desenvolvedor em vez de supor**.

## Backend: padrão Controller-Service-Repository (CSR)

Todo o backend segue este padrão, exceto `receiveSensorData` (ver "Legado"). Módulos de referência: [functions/src/weather/](functions/src/weather/) (callable simples) e [functions/src/report/](functions/src/report/) (orquestra outros contextos).

### Estrutura

```
functions/src/
  index.ts                     # initializeApp, setGlobalOptions, receiveSensorData (legado) e reexports
  shared/                      # apenas o que é usado (ou serve) a mais de um módulo
    constants.ts               # DEFAULT_REGION
    auth.ts                    # requireAuth(request) -> uid
    errors.ts                  # erros de domínio transversais (ex.: ExternalServiceError)
    http.ts                    # tipos HttpRequest/HttpResponse para controllers de onRequest
    onnx.ts                    # require lazy do onnxruntime + cache de sessão por caminho
    assets.ts                  # assetPath/readJsonAsset a partir de functions/assets
  <modulo>/
    index.ts                   # declara secrets/params, compõe as camadas e configura a CF
    controllers/<dominio>.controller.ts
    services/<dominio>.service.ts
    repositories/<fonte>.repository.ts   # só quando o módulo acessa uma fonte de dados
    models/<dominio>.models.ts           # tipos, DTOs, schemas, constantes e erros de domínio
```

### Mapa de contextos

| módulo | CFs | dono de |
|---|---|---|
| `plantations/` | — | `users/{uid}/plantations` |
| `irrigation/` | — | `users/{uid}/history` |
| `sensors/` | `onSensorDataCreated` | `sensor`, `sensor_data` |
| `moisture/` | `moistureForecast` | previsão de umidade (Fase 1 estatística, Fase 2 ONNX) |
| `hidrometer/` | `receiveHidrometerImage`, `receiveHidrometerReading` | `esp32_reader`, `hidrometer_reading`, modelo de dígitos |
| `report/` | `generatePlantationReport` | PDF da lavoura |
| `assistant/` | `agroflowAssistant` | chat Genkit/Gemini, `dev_report`, `support_ticket` |
| `trash/` | `purgeTrash` | limpeza da lixeira |
| `weather/` | `getWeatherData` | proxy do OpenWeather |

Dependências entre contextos (sem ciclos): `moisture → sensors, plantations` · `report → plantations, sensors, irrigation, moisture` · `assistant → plantations, sensors, moisture, hidrometer, irrigation`.

- Um contexto acessa dados de outro **só pelo service do dono**, nunca pelo repository dele.
- Módulo sem CF (ex.: `plantations/`) não tem `index.ts`: quem consome importa as classes e as instancia no próprio `index.ts`.
- Coleção nova ganha um dono; não crie um segundo repository para a mesma coleção em outro contexto.

### Responsabilidades e dependências

O fluxo é sempre `controller -> service -> repository`. Nenhuma camada pula outra nem importa a camada de cima.

| camada | faz | não faz |
|---|---|---|
| **controller** | auth (`requireAuth`), validação e parse do payload (`unknown` -> DTO tipado), chamada do service, tradução de erros de domínio para `HttpsError`/status HTTP, log de erro | regra de negócio, acesso a dados |
| **service** | regras de negócio: defaults, cálculos, orquestração de repositories e de services de outros contextos | nada de transporte (`HttpsError`, `CallableRequest`, `req/res`) |
| **repository** | acesso a **qualquer** fonte de dados: Firestore, Storage, APIs HTTP externas, modelos ONNX | regra de negócio, `HttpsError`; lança erros de domínio (`ExternalServiceError` etc.) |
| **models** | interfaces, types, schemas zod, constantes e classes de erro do domínio | lógica |
| **index.ts** | `defineSecret`/`defineString`, instancia as classes, `onCall`/`onRequest`/trigger com as opções de runtime | lógica |

### Estilo

- **Classes com injeção via construtor** (`constructor(private readonly x: X) {}`). A composição acontece só no `index.ts` de quem expõe a CF, instanciada uma vez no escopo do módulo.
- Repositories chamam `getFirestore()` dentro dos métodos, nunca no construtor (a composição roda na carga do módulo).
- Secrets são lidos só em runtime: passe um provider (`() => SECRET.value()`) para o repository, nunca o valor na carga do módulo.
- Bibliotecas pesadas (`onnxruntime-node`, `pdfkit`) são carregadas com `require` lazy: na carga do módulo estouram o timeout de 10s do analisador do deploy. Para ONNX use `shared/onnx.ts`.
- Caminhos de assets sempre via `shared/assets.ts` (a profundidade em `lib/` muda conforme a pasta).
- Nomenclatura: `WeatherController`, `WeatherService`, `OpenWeatherRepository`; arquivos `weather.controller.ts`, `openWeather.repository.ts`; CF exportada em camelCase com verbo (`getWeatherData`).
- `fetch` nativo do Node 24 para HTTP; não adicionar `node-fetch`, `axios` nem Express.
- Log com `firebase-functions/logger`, não `console`.
- Indentação de 4 espaços, aspas duplas, ponto e vírgula.
- **Comentários de no máximo 3 linhas**, só quando o código não se explica sozinho. Prefira nomes claros a comentários.
- Mensagens de erro para o usuário em pt-br.

### Tipo de trigger

- **`onCall`** para tudo que o próprio app chama, sempre com `invoker: "public"` (o login é checado no código).
- **`onRequest`** só quando uma URL é necessária (dispositivos IoT, webhooks de terceiros). **Nunca com Express**: trate método/rota no controller (tipos de `shared/http.ts`) e defina `cors` explicitamente nas opções (`cors: false` para dispositivos).
- Triggers do Firestore e agendados (`onDocumentCreated`, `onSchedule`) seguem a mesma estrutura: o `index.ts` repassa o evento ao controller.
- **Genkit** (`assistant/`): a instância `ai` e os modelos ficam em `assistant/genkit.ts` (arquivo de configuração, como o `index.ts`). O flow é definido no `index.ts` e delega ao controller; as tools são registradas por um controller (`createTools(ai)`) com schemas e descrições em `models/`; a geração com retry/fallback fica no `GeminiRepository`.

### Front

- Callables só dentro de services (`src/app/core/<dominio>/` ou o `services/` da feature), com `httpsCallable` de `@angular/fire/functions`; componentes injetam o service. Tipos de request/response em `*.interface.ts` ao lado do service.
- O `provideFunctions` já está em `southamerica-east1` no `app.config.ts`.

### Região

- Toda CF usa `region` explícita nas opções: `DEFAULT_REGION` (`southamerica-east1`).
- Exceções atuais em `us-central1`, porque são chamadas por URL fixa:
  - `receiveHidrometerReading`: explícita, chamada pelo servidor Python local;
  - `receiveSensorData`: legado, sem região, herda o default.
- **Não** coloque `region` no `setGlobalOptions` de `functions/src/index.ts` enquanto `receiveSensorData` depender do default: isso a moveria de região no próximo deploy.

### Recursos e instâncias

Toda CF declara explicitamente `memory`, `cpu`, `concurrency`, `minInstances`, `maxInstances` e `timeoutSeconds`, dimensionados para a carga da função. **Proponha os valores e consulte o desenvolvedor antes de fechá-los.** Valores atuais:

| função | perfil | memory | cpu | conc | min | max | timeout |
|---|---|---|---|---|---|---|---|
| `getWeatherData` | proxy HTTP leve, chamadas paralelas | 256MiB | 1 | 80 | 0 | 10 | 30s |
| `receiveHidrometerImage` | JPEG + inferência ONNX | 512MiB | 1 | 4 | 0 | 5 | 60s |
| `receiveHidrometerReading` | gravação leve | 256MiB | 1 | 80 | 0 | 10 | 60s |
| `onSensorDataCreated` | trigger leve, alta frequência | 256MiB | 1 | 80 | 0 | 10 | 60s |
| `purgeTrash` | agendado diário, recursiveDelete | 256MiB | 1 | 1 | 0 | 1 | 300s |
| `moistureForecast` | Firestore + ONNX pequeno | 512MiB | 1 | 8 | 0 | 10 | 60s |
| `generatePlantationReport` | ONNX + PDF | 512MiB | 1 | 4 | 0 | 5 | 60s |
| `agroflowAssistant` | LLM (I/O) + tools com ONNX | 512MiB | 1 | 20 | 0 | 10 | 60s |

`concurrency > 1` exige `cpu >= 1`. Funções com CPU pesada (ONNX, PDF) pedem mais memória e `concurrency` baixa.

### Segurança

- Nenhuma chave ou segredo no código ou em arquivo versionado. Use `defineSecret` e liste o secret em `secrets: [...]` da CF (hoje: `OPENWEATHER_API_KEY`, `GEMINI_API_KEY`).
  - Produção: `firebase functions:secrets:set NOME_DO_SECRET` (cole o valor no prompt).
  - Emulador: `functions/.secret.local` com `NOME_DO_SECRET=valor` (ignorado pelo git via `*.local`).
- `requireAuth` em todo `onCall`, salvo decisão explícita do desenvolvedor de deixar público. Em tools Genkit, o uid vem só de `context.auth`, nunca do schema de entrada.
- Dados de usuário sempre filtrados pelo `uid` do token, nunca por um uid vindo do payload.
- Dispositivos se autenticam por `deviceKey` (comparação com `timingSafeEqual`). `INGEST_KEY`, `HIDRO_CONF_MIN` e `HIDRO_ENHANCE` ainda vêm de `process.env` (opcionais).
- Não registre secrets nem payloads sensíveis no `logger`.

### Legado (fora do padrão)

`receiveSensorData` (em `functions/src/index.ts`, `us-central1`, sem autenticação, grava na coleção `sensors`) ficou fora da migração por decisão do desenvolvedor. **Migre só quando for pedido**:

- mantenha o nome exportado da CF;
- mudar a região de uma função chamada por URL exige atualizar firmware/URL antes; confirme com o desenvolvedor.

### Comandos

```bash
npm --prefix functions run build                                  # tsc
firebase emulators:start --only functions,auth,firestore          # local (precisa do .secret.local)
firebase deploy --only functions:<nomeDaFuncao>                    # deploy de uma função
```

O backend ainda não tem testes unitários; valide com build e emulador. Numa refatoração, compare as saídas da versão anterior com as da nova (mesmos cenários, mesmo emulador).
