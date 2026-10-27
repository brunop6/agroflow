# AgroFlow — guia para agentes

Front em Angular 21 (`src/`), backend em Firebase Cloud Functions (`functions/`, Node 24, TypeScript, `firebase-functions` v7 com API v2). Projeto Firebase: `agroflow-c9ffa`.

Na dúvida sobre qualquer requisito, **pergunte ao desenvolvedor em vez de supor**.

## Backend: padrão Controller-Service-Repository (CSR)

Todo código novo do backend segue este padrão. O módulo de referência é [functions/src/weather/](functions/src/weather/).

### Estrutura

```
functions/src/
  index.ts                     # só reexporta as CFs de cada módulo
  shared/                      # apenas o que é usado por mais de um módulo
    constants.ts               # DEFAULT_REGION
    auth.ts                    # requireAuth(request) -> uid
    errors.ts                  # erros de domínio transversais (ex.: ExternalServiceError)
  <modulo>/
    index.ts                   # declara secrets/params, compõe as camadas e configura a CF
    controllers/<dominio>.controller.ts
    services/<dominio>.service.ts
    repositories/<fonte>.repository.ts   # só quando o módulo acessa uma fonte de dados
    models/<dominio>.models.ts           # tipos de domínio, DTOs de entrada/saída, constantes do domínio
```

Um diretório por módulo funcional (ex.: `weather`, `hidrometer`, `report`). Funções relacionadas ao mesmo domínio ficam no mesmo módulo.

### Responsabilidades e dependências

O fluxo é sempre `controller -> service -> repository`. Nenhuma camada pula outra nem importa a camada de cima.

| camada | faz | não faz |
|---|---|---|
| **controller** | auth (`requireAuth`), validação e parse do payload (`unknown` -> DTO tipado), chamada do service, tradução de erros de domínio para `HttpsError`, log de erro | regra de negócio, acesso a dados |
| **service** | regras de negócio: defaults, cálculos, orquestração de um ou mais repositories | nada de transporte (`HttpsError`, `CallableRequest`, `req/res`) |
| **repository** | acesso a **qualquer** fonte de dados: Firestore, Storage, APIs HTTP externas | regra de negócio, `HttpsError`; lança erros de domínio (`ExternalServiceError` etc.) |
| **models** | interfaces, types e constantes do domínio | lógica |
| **index.ts** | `defineSecret`/`defineString`, instancia as classes, `onCall`/`onRequest`/trigger com as opções de runtime | lógica |

### Estilo

- **Classes com injeção via construtor** (`constructor(private readonly x: X) {}`). A composição acontece só no `index.ts` do módulo, instanciada uma vez no escopo do módulo (reaproveitada entre invocações da mesma instância).
- Secrets são lidos só em runtime: passe um provider (`() => SECRET.value()`) para o repository, nunca o valor na carga do módulo.
- Nomenclatura: `WeatherController`, `WeatherService`, `OpenWeatherRepository`; arquivos `weather.controller.ts`, `openWeather.repository.ts`; CF exportada em camelCase com verbo (`getWeatherData`).
- `fetch` nativo do Node 24 para HTTP; não adicionar `node-fetch`, `axios` nem Express.
- Indentação de 4 espaços, aspas duplas, ponto e vírgula (mesmo estilo do resto de `functions/`).
- **Comentários de no máximo 3 linhas**, só quando o código não se explica sozinho. Prefira nomes claros a comentários.
- Mensagens de erro para o usuário em pt-br.

### Tipo de trigger

- **`onCall`** para tudo que o próprio app chama. No front, use `httpsCallable` de `@angular/fire/functions` (o `provideFunctions` já está em `southamerica-east1` no `app.config.ts`).
- **`onRequest`** só quando uma URL é necessária (dispositivos IoT, webhooks de terceiros). **Nunca com Express**: trate método/rota no controller e defina `cors` explicitamente nas opções.
- Triggers do Firestore e agendados (`onDocumentCreated`, `onSchedule`) seguem a mesma estrutura: o `index.ts` repassa o evento ao controller.

### Região

- Toda CF nova usa `region: DEFAULT_REGION` (`southamerica-east1`) explicitamente nas opções.
- **Não** coloque `region` no `setGlobalOptions` de `functions/src/index.ts` enquanto houver funções legadas sem região explícita (`receiveSensorData`, `receiveHidrometerReading`, ainda em `us-central1` e chamadas por dispositivos): isso as moveria de região no próximo deploy e quebraria os dispositivos. Quando todas estiverem migradas, a região pode ir para o global.

### Recursos e instâncias

Toda CF declara explicitamente `memory`, `cpu`, `concurrency`, `minInstances`, `maxInstances` e `timeoutSeconds`, dimensionados para a carga da função. **Proponha os valores e consulte o desenvolvedor antes de fechá-los.** Referência:

| função | perfil | memory | cpu | concurrency | min | max | timeout |
|---|---|---|---|---|---|---|---|
| `getWeatherData` | proxy HTTP leve, I/O-bound, chamadas paralelas | 256MiB | 1 | 80 | 0 | 10 | 30s |

`concurrency > 1` exige `cpu >= 1`. Funções com CPU pesada (ONNX, PDF) tendem a pedir mais memória e `concurrency` baixa.

### Segurança

- Nenhuma chave ou segredo no código ou em arquivo versionado. Use `defineSecret` e liste o secret em `secrets: [...]` da CF.
  - Produção: `firebase functions:secrets:set NOME_DO_SECRET` (cole o valor no prompt).
  - Emulador: `functions/.secret.local` com `NOME_DO_SECRET=valor` (ignorado pelo git via `*.local`).
- `requireAuth` em todo `onCall`, salvo decisão explícita do desenvolvedor de deixar público.
- Dados de usuário sempre filtrados pelo `uid` do token, nunca por um uid vindo do payload.
- Não registre secrets nem payloads sensíveis no `logger`.

### Código legado (fora do padrão)

Ainda não seguem o CSR: `receiveSensorData` (em `functions/src/index.ts`), `hidrometer.ts`, `sensorData.ts`, `trash.ts`, `assistant/` e `report/`. **Migre só quando for pedido.** Ao migrar:

- mantenha o nome exportado da CF (o front e os dispositivos dependem dele);
- mudar a região de uma função chamada por URL (dispositivo/webhook) exige atualizar firmware/URL antes; confirme com o desenvolvedor;
- mova código de acesso a Firestore para `repositories/` e regras para `services/`.

### Comandos

```bash
npm --prefix functions run build                                  # tsc
firebase emulators:start --only functions,auth,firestore          # local (precisa do .secret.local)
firebase deploy --only functions:<nomeDaFuncao>                    # deploy de uma função
```

O backend ainda não tem testes unitários; valide com build e emulador.
