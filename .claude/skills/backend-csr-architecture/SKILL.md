---
name: backend-csr-architecture
description: Padrão de arquitetura de backend TypeScript (Firebase Cloud Functions v2, adaptável a Express/Node) em camadas Controller-Service-Repository (CSR), com módulos organizados como bounded contexts do DDD, composition root por módulo, pasta shared/ transversal e regras de interdependência entre módulos e camadas. Use sempre que for criar, mover ou revisar uma function/endpoint/trigger, controller, service, repository, model ou módulo de backend; ao decidir em que camada ou módulo uma lógica deve ficar; ao fazer um módulo consumir outro; ou ao refatorar a estrutura de functions/src.
---

# Backend CSR por bounded contexts

Cada pasta de `src/` (exceto `shared/`) é um **módulo = bounded context**. Dentro do módulo, o
código é dividido em três camadas com responsabilidade única e dependência em um só sentido:

```
Controller  ──►  Service  ──►  Repository  ──►  (Firestore, APIs externas, arquivos, modelos de IA)
     │              │               │
     └──────────────┴───────────────┴──►  Models (tipos, constantes, erros de domínio)
```

Aplique estas regras ao gerar código novo e ao revisar código existente. Se o código atual violar
uma regra, não replique a violação: siga a regra e aponte a divergência ao usuário.

## 1. Estrutura de `src/`

```
functions/
├── assets/                          # arquivos que vão no deploy (modelos, JSON de configuração)
└── src/
    ├── index.ts                     # bootstrap global + reexport das functions de cada módulo
    ├── shared/                      # infraestrutura transversal SEM domínio
    │   ├── auth.ts                  # requireAuth(request) -> uid
    │   ├── errors.ts                # erros de infraestrutura (ExternalServiceError)
    │   ├── http.ts                  # tipos HttpRequest/HttpResponse
    │   ├── constants.ts             # DEFAULT_REGION e afins
    │   └── <infra>.ts               # loaders de assets, runtimes pesados (lazy), etc.
    └── <modulo>/                    # bounded context
        ├── index.ts                 # composition root + declaração das functions (só se expõe algo)
        ├── controllers/<entidade>.controller.ts
        ├── services/<entidade>.service.ts
        ├── repositories/<fonte>.repository.ts
        ├── models/<entidade>.models.ts
        └── <config>.ts              # opcional: configuração de SDK do módulo (ex.: genkit.ts)
```

### 1.1 `src/index.ts`

Só três coisas: inicializar o SDK, opções globais e reexportar as functions de cada módulo.
Nenhuma lógica, nenhum handler declarado aqui.

```ts
import { setGlobalOptions } from "firebase-functions";
import * as admin from "firebase-admin";

admin.initializeApp();
setGlobalOptions({ maxInstances: 10 });

export { getWeatherData } from "./weather";
export { purgeTrash } from "./trash";
```

### 1.2 Dois tipos de módulo

| Tipo                  | Tem `index.ts`? | Tem `controllers/`? | Exemplo                                         |
|-----------------------|:---------------:|:-------------------:|-------------------------------------------------|
| **Módulo de entrada** | sim             | sim                 | `weather/`, `trash/`, `report/` (expõem functions) |
| **Módulo de domínio** | não             | não                 | `plantations/`, `irrigation/` (só services/repositories/models, consumidos por outros módulos) |

Um módulo de domínio vira módulo de entrada no dia em que ganhar uma function própria: aí recebe
`index.ts` e `controllers/`.

## 2. Responsabilidade de cada camada

### 2.1 `index.ts` do módulo — composition root

- **Monta o grafo de dependências manualmente** (`new Controller(new Service(new Repository()))`),
  uma vez, no escopo do módulo (reaproveitado entre invocações quentes).
- **Declara cada function** (`onCall`, `onRequest`, `onSchedule`, `onDocumentCreated`,
  `onCallGenkit`...) com opções de runtime **explícitas**: `region`, `memory`, `cpu`,
  `concurrency`, `minInstances`, `maxInstances`, `timeoutSeconds` (+ `secrets`, `invoker`, `cors`
  quando aplicável).
- O handler é **uma linha** que delega ao controller: `(request) => controller.metodo(request)`.
- Declara secrets (`defineSecret`) e lê variáveis de ambiente, injetando-os como **providers**
  (`() => SECRET.value()`), porque secrets só podem ser lidos em runtime, não na carga do módulo.
- Desvios do padrão (outra região, mais memória) ganham um comentário de uma linha com o motivo.
- É o **único lugar** onde um módulo pode instanciar repositories de outro módulo (para construir
  os services desse outro módulo que ele consome).

### 2.2 Controller — adaptador de transporte

Faz: autenticação (`requireAuth`), parsing e validação da entrada (`unknown` → tipo do model),
chamada ao service, tradução de erros de domínio/infra em erros de transporte (`HttpsError`,
status HTTP), e mapeamento do resultado para o DTO de resposta (ex.: `Date` → ISO string,
`Buffer` → base64).

Não faz: acesso a banco ou API externa, regra de negócio, cálculo.

- Um método público por function/trigger; validações em métodos `private parse<X>Request` e
  type guards `private is<X>(value): value is T`.
- Recebe a request "crua" do framework (`CallableRequest<unknown>`, `HttpRequest/HttpResponse`,
  `FirestoreEvent`) — ninguém abaixo do controller conhece esses tipos.
- Triggers (Firestore, agendados) também têm controller: ele extrai os dados do evento e chama o
  service; logs de resultado ficam aqui.

### 2.3 Service — regras de negócio

Faz: regra de negócio, orquestração entre repositories e outros services, projeção de
`Record` (formato armazenado) para `Summary`/resultado (formato público), filtros de domínio
(ex.: ignorar itens com `deletedAt`).

Não faz: conhecer HTTP/callable (`HttpsError`, `req`, `res`, status code), montar queries de
banco, chamar `fetch`.

- Sinaliza falhas lançando **erros de domínio** definidos em `models/` (ex.:
  `PlantationNotFoundError`), que o controller traduz.
- Pode usar tipos de valor do SDK de dados (ex.: `Timestamp`, `FieldValue`) para montar dados,
  mas a escrita/leitura é sempre via repository.
- Parâmetros de configuração (limiares, flags) chegam pelo construtor, injetados no `index.ts`.

### 2.4 Repository — acesso a dados e fontes externas

Faz: queries/escritas no banco, chamadas HTTP a APIs externas, leitura de arquivos/modelos
(ONNX, JSON em `assets/`), chamadas a LLMs. Converte o documento cru em `Record` tipado
(`private toRecord(doc)`), com defaults explícitos para campos ausentes.

Não faz: regra de negócio, filtros de domínio, decisões.

- **Nomeado pela fonte**, não pela regra: `plantation.repository.ts` (coleção),
  `openWeather.repository.ts` (API), `gemini.repository.ts` (LLM), `digitModel.repository.ts`
  (modelo de IA).
- Métodos com verbos de dados: `findById`, `findAllByUser`, `findRecentBySensor`, `save`,
  `update`, `deleteExpired<X>`, `fetch<X>`.
- Falha de fonte externa → lança `ExternalServiceError(source, status, cause)` de `shared/errors`.
- Caminho da coleção encapsulado em um `private collection(...)`.
- Comentário quando a query depende de índice composto (`firestore.indexes.json`).

### 2.5 Models — contratos do módulo

Um arquivo `<entidade>.models.ts` por agregado, contendo:

- `<X>Request` (entrada validada do controller), `<X>Response` (saída do controller);
- `<X>Record` (formato do repository, com campos internos como `deletedAt`) e `<X>Summary`
  (projeção pública exposta pelo service);
- `<X>Query` (parâmetros de chamada a fonte externa);
- constantes de domínio (`as const` + tipo derivado: `type Block = (typeof BLOCKS)[number]`);
- classes de erro de domínio (`class <X>Error extends Error`, com `this.name` definido).

Models não importam services, repositories nem controllers. Podem importar models de outros
módulos (composição de tipos).

## 3. Regras de interdependência

### 3.1 Dentro do módulo

| De \ Para      | controllers | services | repositories | models | shared |
|----------------|:-----------:|:--------:|:------------:|:------:|:------:|
| **index.ts**   | ✅          | ✅       | ✅           | ✅     | ✅     |
| **controller** | ❌          | ✅       | ❌           | ✅     | ✅     |
| **service**    | ❌          | ✅       | ✅           | ✅     | ✅     |
| **repository** | ❌          | ❌       | ❌           | ✅     | ✅     |
| **models**     | ❌          | ❌       | ❌           | ✅     | ❌ (exceto tipos) |

- Controller nunca pula o service para chegar ao repository.
- Um service pode compor outros services do mesmo módulo (ex.: `MoistureForecastService` usa
  `StatisticalForecastService` e `TrainedForecastService`).

### 3.2 Entre módulos

1. **A API pública de um módulo é o seu `services/` (e os `models/` que esses services expõem).**
2. Controllers e services de A podem depender de **services** e **models** de B.
3. **Proibido** importar `controllers/` ou `repositories/` de outro módulo — exceto no `index.ts`
   (composition root), que instancia os repositories de B só para construir os services de B.
4. **Grafo acíclico entre módulos.** Ex. válido: `report → moisture → sensors, plantations`. Se B
   precisar de A e A já depende de B, extraia a parte comum para um módulo de domínio novo.
5. **Módulos de domínio** (sem `index.ts`) são o destino natural de lógica consumida por vários
   módulos de entrada.
6. Preferir **Summary** a **Record** na fronteira: o service consumidor recebe a projeção pública,
   não o documento interno.

### 3.3 `shared/`

1. Só infraestrutura sem conceito de domínio: autenticação de request, erros de infraestrutura,
   tipos de transporte, constantes de deploy (região), loaders de assets e de runtimes pesados.
2. `shared` **nunca** importa de módulos.
3. Algo de domínio usado por vários módulos **não vai para `shared`**: vira um módulo de domínio.
4. Dependências pesadas (ex.: `onnxruntime-node`) são carregadas sob demanda (`require` dentro da
   função + cache), porque carregar na inicialização estoura o timeout do analisador de deploy.

### 3.4 Exceções aceitas

- **Logging diagnóstico** (`firebase-functions/logger`) em service/repository é permitido para
  registrar fallback ou degradação (ex.: modelo de IA indisponível → usa estatística). Erros de
  request continuam sendo logados no controller.
- **Arquivo de configuração na raiz do módulo** (ex.: `assistant/genkit.ts`) para instanciar o SDK
  do módulo (cliente de LLM, modelos e fallbacks), compartilhado entre `index.ts`, controllers e
  repositories daquele módulo.
- **Controller de ferramentas** (ex.: `AssistantToolsController`): quando o "transporte" é um
  agente/LLM chamando tools, o controller adapta cada tool para um service, podendo consumir
  services de vários módulos — continua proibido tocar repositories de outros módulos.
- **Região diferente da padrão** quando um cliente externo legado depende da URL — sempre com
  comentário.

## 4. Nomenclatura e estilo

- Arquivos: `camelCase.<camada>.ts` — `sensorData.controller.ts`, `moistureForecast.service.ts`,
  `esp32Reader.repository.ts`, `hidrometer.models.ts` (models no plural).
- Classes: `PascalCase` + sufixo (`WeatherController`, `WeatherService`, `OpenWeatherRepository`).
- Functions exportadas: `camelCase` com verbo (`getWeatherData`, `generatePlantationReport`,
  `receiveHidrometerImage`, `purgeTrash`) ou `on<Evento>` para triggers (`onSensorDataCreated`).
- Injeção por construtor com `private readonly`; nada de singletons globais além do composition root.
- Mensagens de erro para o usuário no idioma do produto; mensagens técnicas de log em texto curto
  com prefixo do nome da function (`"getWeatherData: falha na fonte externa"`).
- Comentários só para o **porquê** (restrição de plataforma, decisão não óbvia), nunca o quê.

## 5. Adaptação para outros runtimes

O padrão não depende do Firebase. Em Express/Fastify/Nest:

- `index.ts` do módulo → arquivo de rotas/router do módulo + composition root;
- `CallableRequest`/`HttpsError` → `Request`/`Response` e um mapeador de erro → status no controller;
- `requireAuth` em `shared/` → middleware ou helper equivalente;
- Repositories trocam `firebase-admin` pelo ORM/cliente do banco; services e models não mudam.

## 6. Checklist ao criar ou revisar código

1. A lógica está na camada certa? (validação/erro HTTP → controller; regra → service; I/O → repository)
2. Algum service conhece `HttpsError`, `req/res` ou status code? Algum controller faz query?
3. Imports entre módulos só para `services/`/`models/` (fora do `index.ts`)?
4. O grafo entre módulos continua acíclico?
5. A function nova tem todas as opções de runtime explícitas e handler de uma linha?
6. Secrets/env injetados como provider/parâmetro pelo `index.ts`?
7. Erros de domínio definidos em `models/` e traduzidos no controller?
8. Function nova reexportada em `src/index.ts` e documentada no README do backend?
9. Rode o verificador de camadas (seção 7).

## 7. Verificador automático

`scripts/check-layers.mjs` (Node 18+, sem dependências) analisa os imports de `src/`:

```bash
node .claude/skills/backend-csr-architecture/scripts/check-layers.mjs [caminho/para/functions/src]
```

- `ERROR`: violação da tabela 3.1, import de controller/repository de outro módulo fora do
  `index.ts`, `shared` importando módulo, `HttpsError`/tipos de transporte em service ou
  repository, ciclo entre módulos.
- `WARN`: controller importando SDK de dados (`firebase-admin/firestore`) diretamente.
- Sai com código 1 se houver `ERROR`.

Modelos de código para cada camada estão em [references/templates.md](references/templates.md).
