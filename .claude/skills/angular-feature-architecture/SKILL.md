---
name: angular-feature-architecture
description: Padrão de arquitetura de frontend Angular (standalone, 17+) organizado por features como bounded contexts do DDD em src/app, com core/, shared/ e features/ aninháveis e regras de interdependência entre módulos. Use sempre que for criar, mover, renomear ou revisar uma feature, página, componente, service, model, pipe, guard ou arquivo de rotas em um projeto Angular; ao decidir onde um arquivo deve morar (core vs shared vs feature vs subfeature); ao adicionar um import entre features; ou ao refatorar a estrutura de pastas de src/app.
---

# Arquitetura Angular por features (bounded contexts)

Cada pasta em `src/app/features/` é um **bounded context**: um pedaço do domínio com linguagem,
modelos, dados e telas próprios. O objetivo é que cada contexto possa ser entendido, testado,
carregado (lazy loading) e alterado sem quebrar os demais. `core/` e `shared/` existem só para o que
é genuinamente transversal.

Aplique estas regras ao gerar código novo e ao revisar código existente. Quando o código atual do
projeto violar uma regra, não replique a violação: siga a regra e aponte a divergência ao usuário.

## 1. Visão geral de `src/app`

```
src/app/
├── app.ts | app.html | app.scss      # componente raiz (só monta layout + <router-outlet>)
├── app.config.ts                     # providers globais (router, http, firebase, etc.)
├── app.routes.ts                     # rotas de topo: 1 entrada por feature, sempre lazy
├── core/                             # singletons transversais (sem componentes)
├── shared/                           # UI reutilizável e utilitários puros (sem estado de domínio)
└── features/                         # bounded contexts
    ├── <feature-a>/
    └── <feature-b>/
        └── features/                 # subcontextos aninhados (mesma estrutura, recursiva)
            └── <subfeature>/
```

## 2. Direção das dependências (interdependência de módulos)

```
app.*  ──►  features  ──►  shared  ──►  core  ──►  (bibliotecas externas)
                 │                        ▲
                 └────────────────────────┘
```

| De \ Para           | core | shared | mesma feature | ancestral (pai/avô) | subfeature filha | outra feature / irmã |
|---------------------|:----:|:------:|:-------------:|:-------------------:|:----------------:|:--------------------:|
| **app.\***          | ✅   | ✅     | só via rotas lazy | —               | —                | —                    |
| **core**            | ✅   | ❌     | ❌            | —                   | —                | ❌ (ver exceção 4.3) |
| **shared**          | ✅   | ✅     | ❌            | —                   | —                | ❌                   |
| **feature**         | ✅   | ✅     | ✅            | ✅ services/models  | só via rotas lazy | ⚠️ só services/models |

Regras derivadas:

1. **Nada aponta para cima na pilha.** `core` não conhece `shared` nem `features`; `shared` não
   conhece `features`.
2. **Filho pode depender do pai, pai não depende do filho.** Uma subfeature pode importar
   `models/` e `services/` de qualquer ancestral. O pai só referencia o filho pelo arquivo de rotas
   (`loadChildren`/`loadComponent`), nunca por import estático.
3. **Entre contextos que não são ancestrais (irmãos ou features de topo distintas), só se importa a
   "API pública": `services/` e `models/`.** Nunca `pages/`, `components/`, `pipes/` de outro
   contexto. Precisou de um componente de outra feature? Ele não pertence àquela feature: mova-o
   para `shared/`.
4. **O grafo entre features deve ser acíclico.** Se A importa de B, B não pode importar de A (nem
   indiretamente). Ciclo indica fronteira mal desenhada: extraia a parte comum.
5. **Regra de promoção** (quando um artefato é usado fora do seu contexto):
   - usado por 2+ subfeatures irmãs → promova para `services/` ou `models/` do **pai comum**;
   - usado por 2+ features de topo e é dado/estado/regra → promova para `core/<capacidade>/`;
   - usado por 2+ features e é UI (componente, pipe, diretiva) → promova para `shared/`.
   Um único consumidor externo é tolerado (⚠️), mas registre a dependência no README da feature
   consumidora.

## 3. Estrutura padrão de uma feature

```
features/<feature>/
├── README.md                     # contrato do bounded context (ver 3.4)
├── <feature>.routes.ts           # export const <FEATURE>_ROUTES: Routes
├── pages/                        # componentes ROTEÁVEIS (1 pasta por tela)
│   └── <page>/
│       ├── <page>.page.ts        # class <Page>Page
│       ├── <page>.page.html
│       ├── <page>.page.scss      # opcional
│       └── <page>.page.spec.ts
├── components/                   # componentes NÃO roteáveis, privados da feature
│   └── <comp>/
│       ├── <comp>.component.ts   # class <Comp>Component
│       ├── <comp>.component.html
│       └── <comp>.component.scss
├── services/                     # acesso a dados + regras do contexto
│   ├── <entity>.service.ts
│   └── <entity>.service.spec.ts
├── models/                       # interfaces, types, DTOs de entrada, helpers puros do domínio
│   └── <entity>.model.ts
├── pipes/ | directives/ | guards/   # opcionais, privados da feature
└── features/                     # subcontextos (ver seção 5)
    └── <subfeature>/             # mesma estrutura desta árvore
```

Só crie as pastas que forem usadas. Não crie pastas vazias "por padrão".

### 3.1 Responsabilidade de cada pasta

| Pasta         | Contém                                                                 | Não contém                                         |
|---------------|------------------------------------------------------------------------|----------------------------------------------------|
| `pages/`      | Componentes ligados a rota; orquestram services, leem params da rota, montam a tela com `components/` | Acesso direto a banco/HTTP quando existe um service para isso; regras de negócio reutilizáveis |
| `components/` | Blocos de UI da feature, guiados por `input()`/`output()`               | Injeção de `ActivatedRoute`; chamadas a backend    |
| `services/`   | CRUD, chamadas HTTP/Firebase, cache em signals, cálculos do domínio    | Manipulação de DOM, lógica de template             |
| `models/`     | `interface`, `type`, `const` de domínio, DTOs (`Create<X>Input`, `Update<X>Input`), funções puras sobre o modelo | Classes com estado, `@Injectable`                  |
| `pipes/`      | Formatação pura usada nos templates da feature                         | Pipes usados por várias features (→ `shared/`)     |

### 3.2 Nomenclatura

- Pastas e arquivos em `kebab-case`: `<nome>.<tipo>.ts` — tipos: `page`, `component`, `service`,
  `model`, `pipe`, `directive`, `guard`, `routes`, `interface` (contratos em `core/`).
- Classes em `PascalCase` com sufixo do tipo: `SensorListPage`, `OverviewMapComponent`,
  `PlantationService`, `AreaUnitPipe`, `authGuard` (guards funcionais em `camelCase`).
- Rotas exportadas como `UPPER_SNAKE_CASE`: `PLANTATIONS_ROUTES`, `SENSORS_ROUTES`.
- Selector com o prefixo do projeto (`app-`): `app-sensor-list`.
- Testes `*.spec.ts` ao lado do arquivo testado.

### 3.3 Convenções de código obrigatórias

- **Standalone** sempre (sem `NgModule`); declare `imports: [...]` no próprio componente.
- `changeDetection: ChangeDetectionStrategy.OnPush` em todo componente/página.
- Injeção com `inject()` em campos `private readonly`, não via construtor.
- Estado com **signals**: `signal` privado + exposição `asReadonly()`; derivados com `computed`.
  Entradas e saídas com `input()`, `input.required()`, `output()`.
- Services de feature e de core: `@Injectable({ providedIn: 'root' })` (singleton, tree-shakable).
  Use `providers: [...]` no componente só quando o estado precisar morrer junto com a tela.
- Lazy loading em toda rota: `loadComponent` para página única, `loadChildren` para feature com
  arquivo de rotas. Nunca importe página de feature estaticamente em `app.routes.ts`.
- Guards ficam em `core/auth/` e são aplicados nas rotas de topo (`canActivate`).

### 3.4 README.md da feature

Todo bounded context com mais de uma página ou com services próprios tem um `README.md` curto:

```markdown
# Feature: `<nome>` — <frase do propósito>

Escopo: o que este contexto faz (e o que explicitamente NÃO faz).
Rotas: /caminho, /caminho/:id/edit (registradas em <pai>.routes.ts).
Dados: coleções/endpoints que lê e escreve.
Depende de: <outra-feature>/services/x.service (motivo) · core/<capacidade>.
Notas: decisões e restrições do contexto.
```

### 3.5 Variante plana (feature mínima)

Uma feature com **uma única página e sem services/models próprios** pode ser plana:

```
features/profile/
├── profile.page.ts
├── profile.page.html
└── profile.page.scss
```

Agrupadores de telas pequenas e independentes (ex.: `features/auth/sign-in/`, `features/auth/sign-up/`)
também podem omitir `pages/`. Assim que a feature ganhar a 2ª página, um service ou um model próprio,
migre para a estrutura completa da seção 3.

## 4. `core/` — singletons transversais

```
core/
├── index.ts                    # barrel que reexporta as capacidades públicas
├── auth/                       # auth.service, auth-session.service, *.guard.ts
├── models/                     # modelos globais (ex.: user.model.ts)
├── ui/                         # serviços de UI globais: toast, confirm, theme, registro de páginas
└── <capacidade>/               # capacidade de domínio transversal (ex.: weather, irrigation)
    ├── index.ts                # API pública da capacidade
    ├── <capacidade>.service.ts
    ├── <capacidade>.interface.ts
    ├── <capacidade>.service.spec.ts
    └── README.md               # quando a regra de negócio não for óbvia
```

### 4.1 Regras

1. **O que vai para `core`:** services `providedIn: 'root'` usados por 2+ features ou pelo shell
   (autenticação, sessão, notificações, tema, toast/confirm), guards, interceptors, modelos globais
   e capacidades de domínio sem dono único (ex.: cálculo agronômico, clima, previsão).
2. **`core` não tem componentes.** Qualquer coisa com template vai para `shared/`. Serviços de UI
   (toast, confirm) ficam em `core/ui/`; os componentes que os renderizam ficam em `shared/`.
3. **Cada capacidade tem um `index.ts`** exportando só o que é público (`export { X }`,
   `export type { Y }`). Consumidores importam do índice da capacidade (`core/weather`), não de
   arquivos internos.
4. **Contratos de dados de `core` usam o sufixo `.interface.ts`**; dentro de features usa-se `.model.ts`.
5. `core` não importa `shared` nem `features`.

### 4.2 Exceções aceitas em `core`

- **Configuração global de UI** (ex.: `core/ui/paginas.ts`: registro de telas com rota, ícone e cor)
  mora em `core/ui/` mesmo sendo "de UI": é estado/configuração singleton, não um componente.
- **Guards sem index.ts próprio:** `core/auth/` pode ser consumido arquivo a arquivo pelas rotas.

### 4.3 Exceção controlada: agregadores do shell

Um service global que consolida dados de vários contextos para o shell (ex.: central de
notificações) é o único caso tolerado de `core → features`, e só quando:

- importa apenas `services/` e `models/` das features, nunca páginas/componentes;
- nenhuma das features consumidas importa esse agregador de volta (evita ciclo);
- a dependência está documentada no topo do arquivo.

Prefira a alternativa limpa: definir em `core` uma interface/token (porta) e deixar cada feature
fornecer sua implementação, ou mover o agregador para uma feature própria consumida pelo shell.

## 5. `shared/` — UI reutilizável

```
shared/
├── components/
│   ├── <comp>/
│   │   ├── <comp>.component.ts | .html | .scss
│   │   └── <comp>.models.ts       # tipos do contrato do componente (inputs/outputs)
│   └── shell/                      # grupo coeso de layout: sidebar, topbar, toasts, dialogs
├── pipes/
├── directives/
└── utils/                          # funções puras sem dependência de Angular
```

### 5.1 Regras

1. **Só o que é usado (ou nasceu para ser usado) por 2+ features** ou pelo layout da aplicação.
2. **Componentes de `shared` são agnósticos ao domínio de uma feature:** recebem dados por
   `input()`, emitem eventos por `output()`, não conhecem rotas de features nem services de features.
3. `shared` pode injetar services de `core` (tema, auth, toast) e importar outros itens de `shared`.
4. `shared` nunca importa de `features/`.
5. Tipos do contrato de um componente compartilhado ficam ao lado dele (`map.models.ts`), não em
   `core/models`.

### 5.2 Exceções aceitas em `shared`

- **Pasta de grupo (`shell/`)**: vários componentes e um service de estado de layout
  (`shell-state.service.ts`) na mesma pasta, porque formam uma unidade coesa de layout.
- **Widget autocontido**: um componente global (ex.: assistente/chat flutuante) pode ter service e
  model próprios na sua pasta, desde que esse service só seja usado pelo widget. Se outra feature
  precisar do service, mova-o para `core/`.
- **Layouts de aplicação** (ex.: `authenticated-layout`) ficam em `shared/components/` e são usados
  por `app.ts`.

## 6. Aninhamento de features (subcontextos)

### 6.1 Quando aninhar

Crie `features/<pai>/features/<filho>/` quando **todas** forem verdadeiras:

- o filho é um subdomínio do pai (ex.: `plantations` → `sensors`, `irrigations`, `overview`);
- suas rotas vivem sob o caminho do pai (`/plantations/sensors`, `/plantations/:plantationId/overview`);
- ele depende dos models/services do pai (ex.: precisa de `Plantation`/`PlantationService`).

Se o candidato a filho faz sentido sozinho, tem rota própria de topo ou é consumido por várias
features de topo, ele é uma **feature de topo**, não um filho.

### 6.2 Como funciona

```
features/plantations/
├── plantations.routes.ts               # registra pages do pai E lazy-loads dos filhos
├── components/plantations-layout/      # layout com <router-outlet> compartilhado pelos filhos
├── pages/ (list, create, edit)
├── services/plantation.service.ts      # usado pelos filhos
├── models/plantation.model.ts          # usado pelos filhos
└── features/
    ├── sensors/      → sensors.routes.ts   (SENSORS_ROUTES)
    ├── overview/     → overview.routes.ts  (OVERVIEW_ROUTES)
    └── irrigations/  → pages/ + services/  (sem routes próprio: registrado no pai)
```

1. **Registro de rotas:** o pai registra cada filho no seu `*.routes.ts`. Filho com várias rotas tem
   o próprio arquivo de rotas e entra via `loadChildren`; filho com uma ou duas páginas pode entrar
   direto via `loadComponent` apontando para `./features/<filho>/pages/...`.
2. **Layout do pai:** se os filhos compartilham moldura (sidebar, abas), o pai declara um componente
   de layout em `components/` como `component` da rota raiz e os filhos como `children`.
3. **Parâmetros:** o pai define o segmento de identidade (`:plantationId`) e o filho o lê via rota;
   o filho não redefine a identidade do pai.
4. **Dependências:** filho → ancestrais (services/models) ✅; filho → irmão só services/models ⚠️
   (aplicar a regra de promoção); pai → filho só pelas rotas ❌ para imports estáticos.
5. **Profundidade máxima recomendada: 2 níveis** (`features/a/features/b`). Mais que isso indica que
   `a` deveria ser dividido em features de topo.
6. **Compatibilidade de URLs antigas** fica como `redirectTo` no final do arquivo de rotas do pai.

## 7. Checklist ao criar ou revisar código

1. O arquivo está no contexto certo? (seções 3, 4, 5 e 6.1)
2. Os imports respeitam a tabela da seção 2? Algum import atravessa feature para `pages/` ou
   `components/`?
3. Algo agora tem 2+ consumidores e deve ser promovido? (regra de promoção)
4. A rota nova é lazy e está registrada no arquivo de rotas do pai correto?
5. Componente standalone + OnPush + `inject()` + signals?
6. README da feature atualizado (rotas, dados, dependências)?
7. Rode o verificador de fronteiras (seção 8) e trate os erros.

## 8. Verificador automático de fronteiras

A skill inclui `scripts/check-boundaries.mjs` (Node 18+, sem dependências), que analisa os imports
relativos de `src/app` e reporta violações das regras da seção 2:

```bash
node .claude/skills/angular-feature-architecture/scripts/check-boundaries.mjs [caminho/para/src/app]
```

- `ERROR`: core→shared/features, shared→features, import de `pages/`/`components/`/`pipes/` de
  outro contexto, pai importando filho fora do arquivo de rotas, ciclo entre features.
- `WARN`: consumo de `services/`/`models/` de contexto não-ancestral (candidato à promoção).
- Sai com código 1 se houver `ERROR` (pode ir para CI ou hook de pre-commit).
- Limitação: considera apenas imports relativos. Se o projeto usa aliases do `tsconfig`
  (`@app/...`), ajuste o mapa `ALIASES` no topo do script.

Modelos de código para cada tipo de arquivo estão em [references/templates.md](references/templates.md).
