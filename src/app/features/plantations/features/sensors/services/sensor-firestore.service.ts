// src/app/features/plantations/features/sensors/services/sensor-firestore.service.ts

import { Injectable, inject } from '@angular/core';
import { Auth } from '@angular/fire/auth';
import {
    Firestore,
    collection,
    doc,
    addDoc,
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
import { Sensor, SensorInput } from '../models/sensor.model';

@Injectable({
    providedIn: 'root',
})
export class SensorFirestoreService {
    private readonly firestore = inject(Firestore);
    private readonly auth = inject(Auth);

    /**
     * Verifica se o usuário está autenticado e retorna o uid
     */
    private checkAuth(): string {
        const uid = this.auth.currentUser?.uid;
        if (!uid) {
            throw new Error('Usuário não autenticado. Faça login novamente.');
        }
        return uid;
    }

    /**
     * Obtém a coleção de sensores para o usuário autenticado
     * NOTA: Usar 'sensor' no singular para corresponder às regras do Firestore
     */
    private getSensorsCollection(): CollectionReference {
        const uid = this.checkAuth();
        // Importante: usar 'sensor' (singular) para corresponder à regra match /sensor/{sensorMAC}
        return collection(this.firestore, 'users', uid, 'sensor');
    }

    /**
     * Busca TODOS os sensores do usuário autenticado
     * A query DEVE incluir where('userId', '==', uid) para passar na regra isOwner()
     */
    getAllUserSensors(): Observable<Sensor[]> {
        try {
            const uid = this.checkAuth();
            const sensorsRef = this.getSensorsCollection();

            // Query obrigatória com where para passar na regra de segurança
            const q = query(sensorsRef, where('userId', '==', uid));

            return from(getDocs(q)).pipe(
                map((snapshot) =>
                    snapshot.docs.map((doc) => this.docToSensor(doc.id, doc.data()))
                )
            );
        } catch (err) {
            return throwError(() => err);
        }
    }

    /**
     * Busca sensores centrais ativos do usuário
     */
    getCentralSensors(): Observable<Sensor[]> {
        try {
            const uid = this.checkAuth();
            const sensorsRef = this.getSensorsCollection();

            // Query com múltiplos filtros para passar nas regras
            const q = query(
                sensorsRef,
                where('userId', '==', uid),
                where('type', '==', 'central'),
                where('isActive', '==', true)
            );

            return from(getDocs(q)).pipe(
                map((snapshot) =>
                    snapshot.docs.map((doc) => this.docToSensor(doc.id, doc.data()))
                )
            );
        } catch (err) {
            return throwError(() => err);
        }
    }

    /**
     * Busca sensores por plantação
     */
    getSensorsByPlantation(plantationId: string): Observable<Sensor[]> {
        try {
            const uid = this.checkAuth();
            const sensorsRef = this.getSensorsCollection();

            const q = query(
                sensorsRef,
                where('userId', '==', uid),
                where('plantationId', '==', plantationId)
            );

            return from(getDocs(q)).pipe(
                map((snapshot) =>
                    snapshot.docs.map((doc) => this.docToSensor(doc.id, doc.data()))
                )
            );
        } catch (err) {
            return throwError(() => err);
        }
    }

    /**
     * Busca um sensor pelo ID
     */
    getSensorById(sensorId: string): Observable<Sensor | null> {
        try {
            const uid = this.checkAuth();
            const docRef = doc(this.firestore, 'users', uid, 'sensor', sensorId);

            return from(getDoc(docRef)).pipe(
                map((snapshot) => {
                    if (!snapshot.exists()) return null;
                    return this.docToSensor(snapshot.id, snapshot.data());
                })
            );
        } catch (err) {
            return throwError(() => err);
        }
    }

    /**
     * Cria um novo sensor
     * Importante: O documento NÃO pode existir previamente (regra !exists)
     * e deve conter userId
     */
    createSensor(input: SensorInput): Observable<string> {
        try {
            const uid = this.checkAuth();
            const sensorsRef = this.getSensorsCollection();
            const now = Timestamp.now();

            // Garantir que o payload contenha userId e todos os campos obrigatórios
            const payload = {
                name: input.name,
                macAddress: input.macAddress,
                type: input.type,
                plantationId: input.plantationId || null,
                parentCentralId: input.parentCentralId || null,
                position: input.position || [],
                isActive: input.isActive ?? true,
                userId: uid, // CRÍTICO: userId deve estar no payload para passar na regra isOwner()
                lastInteraction: input.lastInteraction || now.toDate(),
                createdAt: now,
                updatedAt: now,
            };

            // Usar addDoc para ID automático (Firestore gera ID único)
            // NOTA: Se a regra espera /sensor/{sensorMAC} como ID, use setDoc com MAC como ID
            return from(addDoc(sensorsRef, payload)).pipe(map((docRef) => docRef.id));
        } catch (err) {
            return throwError(() => err);
        }
    }

    /**
     * Atualiza um sensor existente
     */
    updateSensor(sensorId: string, input: SensorInput): Observable<void> {
        try {
            const uid = this.checkAuth();
            const docRef = doc(this.firestore, 'users', uid, 'sensor', sensorId);

            const payload = {
                ...input,
                userId: uid, // Garantir que userId está presente
                updatedAt: Timestamp.now(),
            };

            return from(updateDoc(docRef, payload));
        } catch (err) {
            return throwError(() => err);
        }
    }

    /**
     * Deleta um sensor
     */
    deleteSensor(sensorId: string): Observable<void> {
        try {
            const uid = this.checkAuth();
            const docRef = doc(this.firestore, 'users', uid, 'sensor', sensorId);
            return from(deleteDoc(docRef));
        } catch (err) {
            return throwError(() => err);
        }
    }

    /**
     * Converte documento Firestore para objeto Sensor
     */
    private docToSensor(id: string, data: any): Sensor {
        return {
            id,
            name: data['name'] || '',
            macAddress: data['macAddress'] || '',
            type: data['type'] || 'central',
            plantationId: data['plantationId'] || null,
            parentCentralId: data['parentCentralId'] || null,
            position: data['position'] || [],
            isActive: data['isActive'] ?? true,
            userId: data['userId'] || '',
            lastInteraction: data['lastInteraction']?.toDate() || new Date(),
            createdAt: data['createdAt']?.toDate() || new Date(),
            updatedAt: data['updatedAt']?.toDate() || new Date(),
        };
    }
}