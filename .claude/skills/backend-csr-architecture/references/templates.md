# Templates — Backend CSR

Substitua `<modulo>`, `<Entity>`, `<entity>`, `<Source>` pelos nomes reais.

## `shared/` mínimo

```ts
// shared/constants.ts
export const DEFAULT_REGION = "southamerica-east1";
```

```ts
// shared/auth.ts
import { CallableRequest, HttpsError } from "firebase-functions/v2/https";

export function requireAuth(request: CallableRequest<unknown>): string {
    const uid = request.auth?.uid;
    if (!uid) throw new HttpsError("unauthenticated", "Faça login novamente.");
    return uid;
}
```

```ts
// shared/errors.ts
export class ExternalServiceError extends Error {
    constructor(readonly source: string, readonly status?: number, readonly cause?: unknown) {
        super(`${source} respondeu com falha${status ? ` (HTTP ${status})` : ""}`);
        this.name = "ExternalServiceError";
    }
}
```

```ts
// shared/http.ts
import { onRequest, Request } from "firebase-functions/v2/https";

export type HttpRequest = Request;
export type HttpResponse = Parameters<Parameters<typeof onRequest>[0]>[1];
```

## Models — `<modulo>/models/<entity>.models.ts`

```ts
export const <ENTITY>_STATUSES = ["active", "archived"] as const;
export type <Entity>Status = (typeof <ENTITY>_STATUSES)[number];

/** Entrada já validada pelo controller. */
export interface Get<Entity>Request {
    <entity>Id: string;
}

/** Formato armazenado (repository). */
export interface <Entity>Record {
    id: string;
    name: string;
    status: <Entity>Status;
    updatedAt: Date | null;
    deletedAt: unknown;
}

/** Projeção pública (service -> controller / outros módulos). */
export type <Entity>Summary = Omit<<Entity>Record, "deletedAt">;

/** Saída do controller (serializável). */
export interface Get<Entity>Response {
    id: string;
    name: string;
    status: <Entity>Status;
    updatedAt: string | null;
}

export class <Entity>NotFoundError extends Error {
    constructor() {
        super("<Entity> não encontrado.");
        this.name = "<Entity>NotFoundError";
    }
}
```

## Repository (Firestore) — `<modulo>/repositories/<entity>.repository.ts`

```ts
import { DocumentSnapshot, getFirestore } from "firebase-admin/firestore";
import { <Entity>Record } from "../models/<entity>.models";

export class <Entity>Repository {
    async findById(uid: string, id: string): Promise<<Entity>Record | null> {
        const doc = await this.collection(uid).doc(id).get();
        return doc.exists ? this.toRecord(doc) : null;
    }

    async findAllByUser(uid: string): Promise<<Entity>Record[]> {
        const snap = await this.collection(uid).get();
        return snap.docs.map((d) => this.toRecord(d));
    }

    private collection(uid: string) {
        return getFirestore().collection("users").doc(uid).collection("<entities>");
    }

    private toRecord(doc: DocumentSnapshot): <Entity>Record {
        const v = doc.data() ?? {};
        return {
            id: doc.id,
            name: v.name ?? "",
            status: v.status ?? "active",
            updatedAt: v.updatedAt?.toDate?.() ?? null,
            deletedAt: v.deletedAt,
        };
    }
}
```

## Repository (API externa) — `<modulo>/repositories/<source>.repository.ts`

```ts
import { ExternalServiceError } from "../../shared/errors";
import { <Source>Query, <Source>Response } from "../models/<entity>.models";

const BASE_URL = "https://api.exemplo.com/v1/recurso";
const SOURCE = "<Source>";

export class <Source>Repository {
    // Provider em vez do valor: o secret só pode ser lido em runtime, não na carga do módulo.
    constructor(private readonly getApiKey: () => string) {}

    async fetch<Resource>(query: <Source>Query): Promise<<Source>Response> {
        const params = new URLSearchParams({ ...query, appid: this.getApiKey() });

        let response: Response;
        try {
            response = await fetch(`${BASE_URL}?${params}`);
        } catch (error) {
            throw new ExternalServiceError(SOURCE, undefined, error);
        }
        if (!response.ok) throw new ExternalServiceError(SOURCE, response.status);
        return (await response.json()) as <Source>Response;
    }
}
```

## Service — `<modulo>/services/<entity>.service.ts`

```ts
import { OtherService } from "../../<outro-modulo>/services/other.service"; // API pública de outro módulo
import { <Entity>NotFoundError, <Entity>Record, <Entity>Summary } from "../models/<entity>.models";
import { <Entity>Repository } from "../repositories/<entity>.repository";

export class <Entity>Service {
    constructor(
        private readonly <entity>Repository: <Entity>Repository,
        private readonly otherService: OtherService
    ) {}

    async get<Entity>(uid: string, id: string): Promise<<Entity>Summary> {
        const record = await this.<entity>Repository.findById(uid, id);
        if (!record || record.deletedAt) throw new <Entity>NotFoundError();
        return this.toSummary(record);
    }

    private toSummary({ deletedAt: _deletedAt, ...summary }: <Entity>Record): <Entity>Summary {
        return summary;
    }
}
```

## Controller (callable) — `<modulo>/controllers/<entity>.controller.ts`

```ts
import * as logger from "firebase-functions/logger";
import { CallableRequest, HttpsError } from "firebase-functions/v2/https";
import { requireAuth } from "../../shared/auth";
import { ExternalServiceError } from "../../shared/errors";
import { <Entity>NotFoundError, Get<Entity>Request, Get<Entity>Response } from "../models/<entity>.models";
import { <Entity>Service } from "../services/<entity>.service";

export class <Entity>Controller {
    constructor(private readonly <entity>Service: <Entity>Service) {}

    async get<Entity>(request: CallableRequest<unknown>): Promise<Get<Entity>Response> {
        const uid = requireAuth(request);
        const { <entity>Id } = this.parseGet<Entity>Request(request.data);

        try {
            const e = await this.<entity>Service.get<Entity>(uid, <entity>Id);
            return { id: e.id, name: e.name, status: e.status, updatedAt: e.updatedAt?.toISOString() ?? null };
        } catch (error) {
            if (error instanceof <Entity>NotFoundError) throw new HttpsError("not-found", error.message);
            if (error instanceof ExternalServiceError) {
                logger.error("get<Entity>: falha na fonte externa", { source: error.source, status: error.status });
                throw new HttpsError("unavailable", "Serviço indisponível no momento.");
            }
            throw error;
        }
    }

    private parseGet<Entity>Request(data: unknown): Get<Entity>Request {
        const { <entity>Id } = (data ?? {}) as Record<string, unknown>;
        if (typeof <entity>Id !== "string" || !<entity>Id) {
            throw new HttpsError("invalid-argument", "<entity>Id é obrigatório.");
        }
        return { <entity>Id };
    }
}
```

## Controller (HTTP) — erros mapeados para status

```ts
import * as logger from "firebase-functions/logger";
import { HttpRequest, HttpResponse } from "../../shared/http";
import { <Entity>RejectedError } from "../models/<entity>.models";
import { <Entity>Service } from "../services/<entity>.service";

export class <Entity>HttpController {
    constructor(private readonly <entity>Service: <Entity>Service) {}

    async receive(req: HttpRequest, res: HttpResponse): Promise<void> {
        if (req.method !== "POST") {
            res.status(405).json({ error: "Método não permitido" });
            return;
        }
        const key = String(req.get("X-Api-Key") || "").trim();
        if (!key) {
            res.status(401).json({ error: "falta o header X-Api-Key" });
            return;
        }
        try {
            const out = await this.<entity>Service.ingest({ key, body: req.body });
            res.status(200).json(out);
        } catch (error) {
            if (error instanceof <Entity>RejectedError) {
                res.status(403).json({ error: error.message });
                return;
            }
            logger.error("receive<Entity>:", error);
            res.status(500).json({ error: "erro interno" });
        }
    }
}
```

## Controller (trigger Firestore)

```ts
import { FirestoreEvent, QueryDocumentSnapshot } from "firebase-functions/v2/firestore";
import { <Entity>IngestionService } from "../services/<entity>Ingestion.service";

export class <Entity>EventController {
    constructor(private readonly ingestionService: <Entity>IngestionService) {}

    async onCreated(event: FirestoreEvent<QueryDocumentSnapshot | undefined>): Promise<void> {
        const snap = event.data;
        if (!snap) return;
        await this.ingestionService.handleCreated({ id: snap.id, data: snap.data(), time: event.time });
    }
}
```

## Composition root — `<modulo>/index.ts`

```ts
import { defineSecret } from "firebase-functions/params";
import { onCall } from "firebase-functions/v2/https";
import { OtherRepository } from "../<outro-modulo>/repositories/other.repository"; // só aqui é permitido
import { OtherService } from "../<outro-modulo>/services/other.service";
import { DEFAULT_REGION } from "../shared/constants";
import { <Entity>Controller } from "./controllers/<entity>.controller";
import { <Entity>Repository } from "./repositories/<entity>.repository";
import { <Entity>Service } from "./services/<entity>.service";

const API_KEY = defineSecret("<MODULO>_API_KEY");

const <entity>Controller = new <Entity>Controller(
    new <Entity>Service(new <Entity>Repository(), new OtherService(new OtherRepository()))
);

export const get<Entity> = onCall(
    {
        region: DEFAULT_REGION,
        invoker: "public", // login checado no controller; sem isso o Cloud Run barra com 403 sem CORS
        secrets: [API_KEY],
        memory: "256MiB",
        cpu: 1,
        concurrency: 80,
        minInstances: 0,
        maxInstances: 10,
        timeoutSeconds: 30,
    },
    (request) => <entity>Controller.get<Entity>(request)
);
```

## Função agendada

```ts
export const purge<Entity> = onSchedule(
    {
        schedule: "every day 03:00",
        timeZone: "America/Sao_Paulo",
        region: DEFAULT_REGION,
        memory: "256MiB",
        cpu: 1,
        concurrency: 1,
        minInstances: 0,
        maxInstances: 1,
        timeoutSeconds: 300,
    },
    () => <entity>Controller.purge()
);
```
