// src/app/features/plantations/features/readers/services/hidrometer-reading-firestore.service.ts

import { Injectable, inject } from '@angular/core';
import { Auth } from '@angular/fire/auth';
import {
    Firestore,
    Timestamp,
    collection,
    getDocs,
    limit,
    orderBy,
    query,
    where,
} from '@angular/fire/firestore';
import { Observable, from, map, throwError } from 'rxjs';
import { HidrometerReading } from '../models/hidrometer-reading.model';

/**
 * Leitura da coleção `hidrometer_reading` (só leitura — quem grava são as
 * Cloud Functions `receiveHidrometerImage` / `receiveHidrometerReading`).
 *
 * Requer os índices compostos declarados em `firestore.indexes.json`:
 *   (userId, capturedAt)             -> listAll()
 *   (userId, readerId, capturedAt)   -> listByReader()
 */
@Injectable({ providedIn: 'root' })
export class HidrometerReadingFirestoreService {
    private readonly firestore = inject(Firestore);
    private readonly auth = inject(Auth);

    private uid(): string {
        const uid = this.auth.currentUser?.uid;
        if (!uid) throw new Error('Usuário não autenticado. Faça login novamente.');
        return uid;
    }

    /** Todas as leituras do usuário (todos os leitores), mais recentes primeiro. */
    listAll(opts: { since?: Date; max?: number } = {}): Observable<HidrometerReading[]> {
        return this.run(opts, []);
    }

    /** Leituras de UM leitor específico, mais recentes primeiro. */
    listByReader(readerId: string, opts: { since?: Date; max?: number } = {}): Observable<HidrometerReading[]> {
        return this.run(opts, [where('readerId', '==', readerId)]);
    }

    private run(opts: { since?: Date; max?: number }, extra: ReturnType<typeof where>[]): Observable<HidrometerReading[]> {
        try {
            const uid = this.uid();
            const col = collection(this.firestore, 'hidrometer_reading');
            const clauses = [where('userId', '==', uid), ...extra];
            if (opts.since) {
                clauses.push(where('capturedAt', '>=', Timestamp.fromDate(opts.since)));
            }
            const q = query(
                col,
                ...clauses,
                orderBy('capturedAt', 'desc'),
                limit(opts.max ?? 500)
            );
            return from(getDocs(q)).pipe(
                map((snap) => snap.docs.map((d) => this.toReading(d.id, d.data())))
            );
        } catch (err) {
            return throwError(() => err);
        }
    }

    private toReading(id: string, data: any): HidrometerReading {
        return {
            id,
            userId: data['userId'] || '',
            readerId: data['readerId'] ?? null,
            readerIp: data['readerIp'] ?? null,
            readerMac: data['readerMac'] ?? null,
            plantationId: data['plantationId'] ?? null,
            irrigationId: data['irrigationId'] ?? null,
            reading: data['reading'] || '',
            readingValue: data['readingValue'] ?? null,
            digits: Array.isArray(data['digits']) ? data['digits'] : [],
            confidences: Array.isArray(data['confidences']) ? data['confidences'] : null,
            confidence: data['confidence'] ?? null,
            alert: data['alert'] === true,
            source: data['source'] === 'python-server' ? 'python-server' : 'image',
            event: data['event'] === 'inicio_irrigacao' || data['event'] === 'fim_irrigacao' ? data['event'] : 'periodico',
            irrigationRunId: data['irrigationRunId'] ?? null,
            irrigationLiters: typeof data['irrigationLiters'] === 'number' ? data['irrigationLiters'] : null,
            irrigationMinutes: typeof data['irrigationMinutes'] === 'number' ? data['irrigationMinutes'] : null,
            capturedAt: data['capturedAt']?.toDate?.() ?? new Date(),
            createdAt: data['createdAt']?.toDate?.() ?? new Date(),
        };
    }
}
