// src/app/features/plantations/features/readers/services/esp32-reader-firestore.service.ts

import { Injectable, inject } from '@angular/core';
import { Auth } from '@angular/fire/auth';
import {
    Firestore,
    collection,
    doc,
    setDoc,
    updateDoc,
    deleteDoc,
    getDoc,
    getDocs,
    query,
    where,
    Timestamp,
    CollectionReference,
} from '@angular/fire/firestore';
import { Observable, from, throwError, map } from 'rxjs';
import {
    Esp32Reader,
    Esp32ReaderInput,
    ipToDocId,
    generateDeviceKey,
} from '../models/esp32-reader.model';

/**
 * CRUD da coleção `esp32_reader`. O id do documento é o IP sanitizado
 * (ver ipToDocId). As regras do Firestore exigem `userId` no payload e nas
 * queries (where('userId','==',uid)), igual ao serviço de sensores.
 */
@Injectable({ providedIn: 'root' })
export class Esp32ReaderFirestoreService {
    private readonly firestore = inject(Firestore);
    private readonly auth = inject(Auth);

    private uid(): string {
        const uid = this.auth.currentUser?.uid;
        if (!uid) throw new Error('Usuário não autenticado. Faça login novamente.');
        return uid;
    }

    private col(): CollectionReference {
        return collection(this.firestore, 'esp32_reader');
    }

    /** Todos os leitores do usuário autenticado. */
    getAll(): Observable<Esp32Reader[]> {
        try {
            const q = query(this.col(), where('userId', '==', this.uid()));
            return from(getDocs(q)).pipe(
                map((snap) =>
                    snap.docs.filter((d) => !d.data()['deletedAt']).map((d) => this.toReader(d.id, d.data()))
                )
            );
        } catch (err) {
            return throwError(() => err);
        }
    }

    getById(id: string): Observable<Esp32Reader | null> {
        try {
            const ref = doc(this.firestore, 'esp32_reader', id);
            return from(getDoc(ref)).pipe(
                map((s) => (s.exists() ? this.toReader(s.id, s.data()) : null))
            );
        } catch (err) {
            return throwError(() => err);
        }
    }

    /** Verifica se um IP já está cadastrado (por qualquer usuário: o id é global). */
    existsIp(ipAddress: string): Observable<boolean> {
        try {
            const ref = doc(this.firestore, 'esp32_reader', ipToDocId(ipAddress));
            return from(getDoc(ref)).pipe(map((s) => s.exists()));
        } catch (err) {
            return throwError(() => err);
        }
    }

    /** Cria um leitor. O documento NÃO pode existir previamente (regra !exists). */
    create(input: Esp32ReaderInput): Observable<string> {
        try {
            const uid = this.uid();
            const id = ipToDocId(input.ipAddress);
            const now = Timestamp.now();
            const ref = doc(this.firestore, 'esp32_reader', id);

            const payload = {
                ipAddress: input.ipAddress.trim(),
                name: input.name.trim(),
                readerId: (input.readerId || '').trim(),
                macAddress: (input.macAddress || '').trim(),
                plantationId: input.plantationId || null,
                irrigationId: input.irrigationId || null,
                intervalMinutes: input.intervalMinutes || 60,
                aiServerUrl: (input.aiServerUrl || '').trim(),
                isActive: input.isActive ?? true,
                userId: uid,
                deviceKey: generateDeviceKey(),
                lastReading: null,
                lastReadingValue: null,
                lastReadingConfidence: null,
                lastReadingAt: null,
                lastConsumption: null,
                createdAt: now,
                updatedAt: now,
            };

            return from(setDoc(ref, payload)).pipe(map(() => id));
        } catch (err) {
            return throwError(() => err);
        }
    }

    /** Atualiza um leitor (o IP / id não muda). */
    update(id: string, input: Esp32ReaderInput): Observable<void> {
        try {
            const uid = this.uid();
            const ref = doc(this.firestore, 'esp32_reader', id);
            const payload = {
                name: input.name.trim(),
                readerId: (input.readerId || '').trim(),
                macAddress: (input.macAddress || '').trim(),
                plantationId: input.plantationId || null,
                irrigationId: input.irrigationId || null,
                intervalMinutes: input.intervalMinutes || 60,
                aiServerUrl: (input.aiServerUrl || '').trim(),
                isActive: input.isActive ?? true,
                userId: uid,
                updatedAt: Timestamp.now(),
            };
            return from(updateDoc(ref, payload));
        } catch (err) {
            return throwError(() => err);
        }
    }

    remove(id: string): Observable<void> {
        try {
            const ref = doc(this.firestore, 'esp32_reader', id);
            return from(deleteDoc(ref));
        } catch (err) {
            return throwError(() => err);
        }
    }

    /** Gera uma nova chave secreta (invalida o firmware antigo até re-gravar). */
    regenerateKey(id: string): Observable<string> {
        try {
            const key = generateDeviceKey();
            const ref = doc(this.firestore, 'esp32_reader', id);
            return from(
                updateDoc(ref, {
                    deviceKey: key,
                    userId: this.uid(),
                    updatedAt: Timestamp.now(),
                })
            ).pipe(map(() => key));
        } catch (err) {
            return throwError(() => err);
        }
    }

    private toReader(id: string, data: any): Esp32Reader {
        return {
            id,
            ipAddress: data['ipAddress'] || '',
            name: data['name'] || '',
            readerId: data['readerId'] || '',
            deviceKey: data['deviceKey'] || '',
            macAddress: data['macAddress'] || '',
            plantationId: data['plantationId'] || null,
            irrigationId: data['irrigationId'] || null,
            intervalMinutes: data['intervalMinutes'] ?? 60,
            aiServerUrl: data['aiServerUrl'] || '',
            isActive: data['isActive'] ?? true,
            userId: data['userId'] || '',
            lastReading: data['lastReading'] ?? null,
            lastReadingValue: data['lastReadingValue'] ?? null,
            lastReadingConfidence: data['lastReadingConfidence'] ?? null,
            lastReadingAt: data['lastReadingAt']?.toDate?.() ?? null,
            lastConsumption: data['lastConsumption'] ?? null,
            createdAt: data['createdAt']?.toDate?.() || new Date(),
            updatedAt: data['updatedAt']?.toDate?.() || new Date(),
        };
    }
}
