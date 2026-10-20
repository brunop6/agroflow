/**
 * trash.ts -- Lixeira: apaga de vez o que está lá há mais de DIAS_LIXEIRA dias.
 *
 * "Excluir" no site só marca `deletedAt` no documento. Esta rotina roda 1x por
 * dia e apaga para sempre os itens marcados há mais de 30 dias:
 *   - lavouras            users/{uid}/plantations/{id}   (+ a subcoleção irrigations)
 *   - sistemas de irrigação  .../plantations/{id}/irrigations/{id}
 *   - sensores            sensor/{id}
 *   - medidores de água   esp32_reader/{id}
 *
 * O site também apaga os vencidos ao abrir a lixeira (src/app/core/trash),
 * então o prazo vale mesmo que esta função atrase. Mesmo valor nos dois lados.
 *
 * As consultas em collectionGroup por `deletedAt` precisam do índice de
 * escopo COLLECTION_GROUP declarado em firestore.indexes.json (fieldOverrides).
 */
import { onSchedule } from "firebase-functions/v2/scheduler";
import { getFirestore, Timestamp, type Query } from "firebase-admin/firestore";
import { logger } from "firebase-functions";

export const DIAS_LIXEIRA = 30;

/** Apaga (recursivamente) todos os documentos da consulta. Retorna quantos foram. */
async function apagarTodos(q: Query): Promise<number> {
    const db = getFirestore();
    const snap = await q.get();
    for (const d of snap.docs) {
        // recursiveDelete leva junto as subcoleções (ex.: irrigations de uma lavoura)
        await db.recursiveDelete(d.ref);
    }
    return snap.size;
}

export const purgeTrash = onSchedule(
    { schedule: "every day 03:00", timeZone: "America/Sao_Paulo", region: "southamerica-east1" },
    async () => {
        const db = getFirestore();
        const limite = Timestamp.fromMillis(Date.now() - DIAS_LIXEIRA * 24 * 3600 * 1000);

        const lavouras = await apagarTodos(db.collectionGroup("plantations").where("deletedAt", "<=", limite));
        const irrigacoes = await apagarTodos(db.collectionGroup("irrigations").where("deletedAt", "<=", limite));
        const sensores = await apagarTodos(db.collection("sensor").where("deletedAt", "<=", limite));
        const medidores = await apagarTodos(db.collection("esp32_reader").where("deletedAt", "<=", limite));

        logger.info("purgeTrash: itens apagados de vez", { lavouras, irrigacoes, sensores, medidores });
    }
);
